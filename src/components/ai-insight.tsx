"use client";
import { useState } from "react";
import { Loader2, Plus, Sparkles } from "lucide-react";
import { Button, cn } from "./ui";
import { Markdown } from "./markdown";
import { useApp, useScopedTrades, useScopedAccounts } from "@/lib/store";
import { errorMessage, fetchWithTimeout } from "@/lib/http";
import { buildSnapshot } from "@/lib/ai/context";
import { localInsight } from "@/lib/ai/local";

/** Insight da Vaelor AI que cita trades concretos; o trader pode adicioná-lo ao plano. */
export function AiInsight({ className }: { className?: string }) {
  const trades = useScopedTrades();
  const accounts = useScopedAccounts();
  const plan = useApp((s) => s.plan);
  const journal = useApp((s) => s.journal);
  const savePlan = useApp((s) => s.savePlan);
  const useAiCredit = useApp((s) => s.useAiCredit);
  const toast = useApp((s) => s.toast);
  const [text, setText] = useState<string | null>(null);
  const [engine, setEngine] = useState<string>("local");
  const [busy, setBusy] = useState(false);

  const shown = text ?? localInsight(buildSnapshot({ trades, accounts, plan, journal }));

  const generate = async () => {
    setBusy(true);
    try {
      const res = await fetchWithTimeout("/api/ai/insight", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ snapshot: buildSnapshot({ trades, accounts, plan, journal }) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      if (data.engine === "claude") useAiCredit(2);
      setText(data.text);
      setEngine(data.engine);
    } catch (e) {
      toast({ tone: "erro", title: "Insight indisponível", body: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  };

  // extrai a última "ação"/"regra" do texto para adicionar ao plano
  const action = (() => {
    const m = shown.match(/\*\*(?:Ação|Regra)[^*]*\*\*:?\s*([^\n]+)/i) ?? shown.match(/(?:regra|ação)[^:]*:\s*([^\n]+)/i);
    return m?.[1]?.replace(/\*\*/g, "").trim();
  })();

  return (
    <div className={cn(className)}>
      <div className="text-sm leading-relaxed text-n-800">
        <Markdown text={shown} />
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button size="sm" variant="secondary" onClick={generate} disabled={busy || !trades.length}>
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />} Gerar insight com IA
        </Button>
        {action && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              if (plan.rules.includes(action)) return;
              savePlan({ ...plan, rules: [...plan.rules, action] });
              toast({ tone: "sucesso", title: "Regra adicionada ao plano", body: action });
            }}
          >
            <Plus size={14} /> Adicionar ao plano
          </Button>
        )}
        <span className="ml-auto text-[11px] text-n-500">{text ? (engine === "claude" ? "Vaelor AI · Claude" : "Motor local") : "Resumo automático"}</span>
      </div>
    </div>
  );
}
