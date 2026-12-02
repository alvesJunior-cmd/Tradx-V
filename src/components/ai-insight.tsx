"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Plus, RefreshCw, Sparkles } from "lucide-react";
import { Button, cn } from "./ui";
import { Markdown } from "./markdown";
import { useApp, useScopedTrades, useScopedAccounts } from "@/lib/store";
import { errorMessage, fetchWithTimeout } from "@/lib/http";
import { buildSnapshot, type TraderSnapshot } from "@/lib/ai/context";
import { INSIGHT_FOCUSES, localFocusInsight, type InsightFocus } from "@/lib/ai/local";
import { creditsFor } from "@/lib/plans";

/** O cartão atualiza-se sozinho a cada 2 minutos, alternando o foco. */
export const INSIGHT_INTERVAL_MS = 120_000;
const CACHE_KEY = "tradx-insight-cache";
const CACHE_MAX = 12;

type Cached = { key: string; text: string; at: number };
const readCache = (): Cached[] => {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) ?? "[]") as Cached[];
  } catch {
    return [];
  }
};
const writeCache = (c: Cached) => {
  const list = [c, ...readCache().filter((x) => x.key !== c.key)].slice(0, CACHE_MAX);
  localStorage.setItem(CACHE_KEY, JSON.stringify(list));
};

/** Estado da Vaelor AI no servidor (Claude ligado ou motor local), pedido uma vez por sessão. */
let statusPromise: Promise<{ claude: boolean }> | null = null;
export function useAiStatus() {
  const [claude, setClaude] = useState<boolean | null>(null);
  useEffect(() => {
    statusPromise ??= fetch("/api/ai/status").then((r) => r.json()).catch(() => ({ claude: false }));
    statusPromise.then((s) => setClaude(Boolean(s.claude)));
  }, []);
  return claude;
}

const ago = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min`;
};

/**
 * Insight da Vaelor AI. A cada 2 minutos refaz a análise com os dados mais recentes e roda o foco
 * (resumo → estratégias → psicologia → risco → desempenho). Com o Claude ligado, só gasta créditos
 * quando os dados mudam para esse foco; o resto vem da cache ou do motor local (sem custo).
 */
export function AiInsight({ className }: { className?: string }) {
  const trades = useScopedTrades();
  const accounts = useScopedAccounts();
  const plan = useApp((s) => s.plan);
  const journal = useApp((s) => s.journal);
  const savePlan = useApp((s) => s.savePlan);
  const useAiCredit = useApp((s) => s.useAiCredit);
  const profile = useApp((s) => s.profile);
  const toast = useApp((s) => s.toast);
  const claudeOn = useAiStatus();

  const [focusIdx, setFocusIdx] = useState(0);
  const [text, setText] = useState<string | null>(null);
  const [engine, setEngine] = useState<"local" | "claude">("local");
  const [updatedAt, setUpdatedAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  // o resumo dos dados é calculado logo depois da 1.ª pintura (com milhares de trades é o
  // cálculo mais pesado do dashboard); até lá o cartão mostra "A analisar…"
  const [snapshot, setSnapshot] = useState<TraderSnapshot | null>(null);
  useEffect(() => {
    const id = setTimeout(() => setSnapshot(buildSnapshot({ trades, accounts, plan, journal })), 0);
    return () => clearTimeout(id);
  }, [trades, accounts, plan, journal]);
  /** Muda quando há dados novos: só então vale a pena gastar créditos de IA. */
  const fingerprint = useMemo(() => {
    const last = trades.reduce((m, t) => (t.closedAt > m ? t.closedAt : m), "");
    const pnl = trades.reduce((s, t) => s + t.pnl, 0).toFixed(2);
    return [trades.length, last, pnl, journal.length, plan.rules.length, plan.checklist.length, accounts.map((a) => a.id).join(",")].join("|");
  }, [trades, journal, plan, accounts]);

  const focus: InsightFocus = INSIGHT_FOCUSES[focusIdx].id;
  const creditsLeft = creditsFor(profile.tier) - profile.aiCreditsUsed;

  const show = useCallback(
    async (idx: number, opts: { manual?: boolean; auto?: boolean } = {}) => {
      if (busyRef.current || !snapshot) return;
      const f = INSIGHT_FOCUSES[idx].id;
      const key = `${fingerprint}::${f}`;
      setFocusIdx(idx);
      const cached = readCache().find((c) => c.key === key);
      // 1) Claude já analisou estes dados neste foco: reutiliza (sem custo)
      if (cached && !opts.manual) {
        setText(cached.text);
        setEngine("claude");
        setUpdatedAt(Date.now());
        return;
      }
      // 2) Claude ligado e há créditos: análise nova quando os dados mudam ou a pedido.
      //    A rotação automática nunca gasta créditos (usa a cache ou o motor local).
      if (!opts.auto && claudeOn && trades.length && creditsLeft >= 2) {
        busyRef.current = true;
        setBusy(true);
        try {
          const res = await fetchWithTimeout("/api/ai/insight", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ snapshot, focus: f }),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error);
          setText(data.text);
          setEngine(data.engine);
          if (data.engine === "claude") {
            useAiCredit(2);
            writeCache({ key, text: data.text, at: Date.now() });
          }
          setUpdatedAt(Date.now());
          return;
        } catch (e) {
          if (opts.manual) toast({ tone: "aviso", title: "Vaelor AI indisponível — a usar o motor local", body: errorMessage(e) });
        } finally {
          busyRef.current = false;
          setBusy(false);
        }
      } else if (opts.manual && claudeOn && creditsLeft < 2) {
        toast({ tone: "aviso", title: "Sem créditos de IA este mês", body: "O insight continua a atualizar-se com o motor local." });
      }
      // 3) motor local: análise focada, recalculada com os dados atuais (sem custo)
      setText(localFocusInsight(snapshot, f));
      setEngine("local");
      setUpdatedAt(Date.now());
    },
    [fingerprint, claudeOn, trades.length, creditsLeft, snapshot, useAiCredit, toast],
  );

  // primeira análise quando se sabe se o Claude está ligado; refaz se os dados mudarem
  const showRef = useRef(show);
  showRef.current = show;
  const focusRef = useRef(focusIdx);
  focusRef.current = focusIdx;
  const ready = snapshot !== null;
  useEffect(() => {
    if (claudeOn === null || !ready) return;
    void showRef.current(focusRef.current);
  }, [claudeOn, fingerprint, ready]);

  // a cada 2 minutos: próximo foco (pausa com o separador escondido)
  useEffect(() => {
    const id = setInterval(() => {
      setNow(Date.now());
      if (document.hidden || busyRef.current) return;
      if (Date.now() - updatedAtRef.current >= INSIGHT_INTERVAL_MS)
        void showRef.current((focusRef.current + 1) % INSIGHT_FOCUSES.length, { auto: true });
    }, 1000);
    return () => clearInterval(id);
  }, []);
  const updatedAtRef = useRef(updatedAt);
  updatedAtRef.current = updatedAt;

  const shown = text ?? (snapshot ? localFocusInsight(snapshot, focus) : "_A analisar os teus dados…_");
  // extrai a "Ação"/"Regra" do texto para adicionar ao plano
  const action = (() => {
    const m = shown.match(/\*\*(?:Ação|Regra)[^*]*\*\*:?\s*([^\n]+)/i) ?? shown.match(/(?:regra|ação)[^:]*:\s*([^\n]+)/i);
    return m?.[1]?.replace(/\*\*/g, "").trim();
  })();
  const next = Math.max(0, INSIGHT_INTERVAL_MS - (now - updatedAt));
  const mm = Math.floor(next / 60000);
  const ss = String(Math.floor((next % 60000) / 1000)).padStart(2, "0");

  return (
    <div className={cn(className)}>
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        {INSIGHT_FOCUSES.map((f, i) => (
          <button
            key={f.id}
            onClick={() => void show(i, { auto: true })}
            disabled={busy}
            className={cn(
              "rounded-full border px-2.5 py-0.5 text-[11px] transition",
              i === focusIdx ? "border-n-700 bg-n-800 text-black" : "border-n-300 text-n-600 hover:border-n-500 hover:text-n-900",
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className={cn("min-h-32 text-sm leading-relaxed text-n-800 transition-opacity", busy && "opacity-50")} aria-live="polite">
        <Markdown text={shown} />
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button size="sm" variant="secondary" onClick={() => void show(focusIdx, { manual: true })} disabled={busy || !trades.length}>
          {busy ? <Loader2 size={14} className="animate-spin" /> : claudeOn ? <Sparkles size={14} /> : <RefreshCw size={14} />}
          {claudeOn ? "Gerar com Vaelor AI" : "Atualizar agora"}
        </Button>
        {action && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              if (plan.rules.includes(action)) return toast({ tone: "info", title: "Esta regra já está no plano" });
              savePlan({ ...plan, rules: [...plan.rules, action] });
              toast({ tone: "sucesso", title: "Regra adicionada ao plano", body: action });
            }}
          >
            <Plus size={14} /> Adicionar ao plano
          </Button>
        )}
      </div>
      <p className="mt-3 flex flex-wrap items-center gap-x-2 text-[11px] text-n-500">
        <span className={cn("inline-flex items-center gap-1.5", engine === "claude" ? "text-n-900" : "")}>
          <span className={cn("h-1.5 w-1.5 rounded-full", engine === "claude" ? "bg-n-950" : "bg-n-500")} />
          {engine === "claude" ? "Vaelor AI · Claude" : claudeOn === false ? "Motor local (Claude por ligar)" : "Motor local"}
        </span>
        <span>· atualizado há {ago(now - updatedAt)}</span>
        <span className="tnum">· próximo foco em {mm}:{ss}</span>
      </p>
    </div>
  );
}
