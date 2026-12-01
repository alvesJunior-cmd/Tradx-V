"use client";
import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { Button, Field, Input, Modal, Scale5, Segmented, Select, Textarea, cn } from "./ui";
import { ShotSlot, usePasteImage, type ShotEdit } from "./shots";
import { useApp } from "@/lib/store";
import { planViolations, statusOf } from "@/lib/metrics";
import { money, uid } from "@/lib/format";
import { compressImage, deleteShot, saveShot } from "@/lib/shots";
import { STRATEGIES, STRATEGY_BY_ID, inSilverBullet, killZoneOf, type StrategyId } from "@/lib/strategies";
import type { Trade, TradeShots, TradeStage } from "@/lib/types";

const toLocal = (iso: string) => {
  const d = new Date(iso);
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 16);
};
const fromLocal = (v: string) => new Date(v).toISOString();

const STAGES: { value: TradeStage; label: string }[] = [
  { value: "pendente", label: "Pendente" },
  { value: "ativo", label: "Ativo" },
  { value: "fechado", label: "Fechado" },
];
const STAGE_HELP: Record<TradeStage, string> = {
  pendente: "Analisaste e deixaste a ordem. Quando for acionada, marca como ativo.",
  ativo: "A ordem foi acionada e o trade está a correr. Fecha-o quando souberes o resultado.",
  fechado: "Trade terminado: entra no diário, calendário e Vaelor Score.",
};

export function TradeFormModal() {
  const open = useApp((s) => s.tradeFormOpen);
  const editId = useApp((s) => s.editingTradeId);
  const preset = useApp((s) => s.tradeFormPreset);
  const close = useApp((s) => s.closeTradeForm);
  const trades = useApp((s) => s.trades);
  const positions = useApp((s) => s.positions);
  const accounts = useApp((s) => s.accounts);
  const plan = useApp((s) => s.plan);
  const mode = useApp((s) => s.mode);
  const addTrades = useApp((s) => s.addTrades);
  const updateTrade = useApp((s) => s.updateTrade);
  const upsertPosition = useApp((s) => s.upsertPosition);
  const closePosition = useApp((s) => s.closePosition);
  const toast = useApp((s) => s.toast);
  const activeAccountId = useApp((s) => s.activeAccountId);

  const editing = trades.find((t) => t.id === editId) ?? positions.find((t) => t.id === editId);
  const editingClosed = Boolean(editing && (editing.stage ?? "fechado") === "fechado");
  const blank = (): Trade => {
    const now = new Date();
    return {
      id: uid(),
      accountId: activeAccountId !== "all" ? activeAccountId : accounts[0]?.id ?? "",
      symbol: plan.allowedSymbols[0] ?? "XAUUSD",
      direction: "buy",
      stage: "fechado",
      entry: 0,
      exit: 0,
      lots: 0.1,
      risk: 0,
      pnl: 0,
      openedAt: new Date(now.getTime() - 3600_000).toISOString(),
      closedAt: now.toISOString(),
      setup: "",
      tags: [],
      notes: "",
      state: { emotion: 3, focus: 3, confidence: 3, checklistDone: false },
      source: "manual",
    };
  };
  const [t, setT] = useState<Trade>(blank);
  const [checked, setChecked] = useState<string[]>([]);
  const [tagText, setTagText] = useState("");
  const [shotEdits, setShotEdits] = useState<{ before: ShotEdit; after: ShotEdit }>({ before: undefined, after: undefined });
  const [pasteTarget, setPasteTarget] = useState<"before" | "after">("before");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    const base: Trade = { ...(editing ?? blank()), ...(preset ?? {}) };
    const now = new Date().toISOString();
    if (!base.stage) base.stage = "fechado";
    // a fechar uma posição aberta: o fecho é agora
    if (base.stage === "fechado" && editing && (editing.stage ?? "fechado") !== "fechado") base.closedAt = now;
    // uma ordem nova fica com a hora da análise
    if (!editing && base.stage !== "fechado") base.openedAt = base.closedAt = now;
    setT(base);
    setChecked(base.state?.checklistDone ? plan.checklist.map((c) => c.id) : []);
    setTagText(base.tags.join(", "));
    setShotEdits({ before: undefined, after: undefined });
    setPasteTarget(base.stage === "fechado" && base.shots?.before ? "after" : "before");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editId]);

  const stage = t.stage ?? "fechado";
  const isOpen = stage !== "fechado";
  const set = <K extends keyof Trade>(k: K, v: Trade[K]) => setT((p) => ({ ...p, [k]: v }));
  const setState = (k: "emotion" | "focus" | "confidence", v: number) =>
    setT((p) => ({ ...p, state: { ...(p.state ?? { emotion: 3, focus: 3, confidence: 3, checklistDone: false }), [k]: v } }));
  const setStage = (s: TradeStage) => {
    setT((p) => {
      const now = new Date().toISOString();
      if (s === "fechado") return { ...p, stage: s, closedAt: new Date(p.closedAt) > new Date(p.openedAt) ? p.closedAt : now };
      return { ...p, stage: s };
    });
    if (s === "fechado" && (t.shots?.before || shotEdits.before)) setPasteTarget("after");
  };

  const pickShot = (slot: "before" | "after", b: Blob | null) => setShotEdits((p) => ({ ...p, [slot]: b }));
  usePasteImage(open, async (f) => {
    try {
      pickShot(pasteTarget, await compressImage(f));
      toast({ tone: "sucesso", title: `Screenshot colado em “${pasteTarget === "before" ? "Antes" : "Depois"}”` });
    } catch (e) {
      toast({ tone: "erro", title: "Imagem inválida", body: (e as Error).message });
    }
  });

  const allChecked = plan.checklist.length > 0 && checked.length === plan.checklist.length;
  const draft: Trade = useMemo(
    () => ({
      ...t,
      ...(isOpen ? { exit: 0, pnl: 0, closedAt: t.openedAt } : {}),
      tags: tagText.split(",").map((x) => x.trim()).filter(Boolean),
      state: t.state ? { ...t.state, checklistDone: allChecked } : undefined,
    }),
    [t, isOpen, tagText, allChecked],
  );
  const violations = useMemo(
    () => (draft.accountId ? planViolations(draft, [...trades.filter((x) => x.id !== draft.id), draft], plan, accounts) : []),
    [draft, trades, plan, accounts],
  );
  const acc = accounts.find((a) => a.id === t.accountId);
  const valid = Boolean(
    t.accountId && t.symbol && t.entry > 0 && (isOpen || (t.exit > 0 && new Date(t.closedAt) >= new Date(t.openedAt))),
  );
  const plannedRR =
    t.entry > 0 && t.stopLoss && t.takeProfit && t.stopLoss !== t.entry
      ? Math.abs(t.takeProfit - t.entry) / Math.abs(t.entry - t.stopLoss)
      : null;

  /** Envia as imagens novas e apaga as substituídas. */
  const commitShots = async (): Promise<TradeShots | undefined> => {
    const old = editing?.shots ?? {};
    const out: TradeShots = { ...old };
    for (const k of ["before", "after"] as const) {
      const e = shotEdits[k];
      if (e === undefined) continue;
      out[k] = e ? await saveShot(e, mode) : undefined;
      if (old[k]) void deleteShot(old[k]);
    }
    return out.before || out.after ? out : undefined;
  };

  const save = async () => {
    if (!valid || busy) return;
    setBusy(true);
    try {
      const final: Trade = { ...draft, stage, shots: await commitShots() };
      const wasPosition = positions.some((p) => p.id === final.id);
      if (isOpen) upsertPosition(final);
      else if (wasPosition) closePosition(final);
      else if (editing) updateTrade(final);
      else addTrades([final]);
      toast({
        tone: violations.length ? "aviso" : "sucesso",
        title:
          stage === "pendente"
            ? editing ? "Ordem pendente atualizada" : "Ordem pendente registada"
            : stage === "ativo"
              ? editing ? "Trade ativo atualizado" : "Trade ativo registado"
              : editing && !wasPosition ? "Trade atualizado" : `${statusOf(final.pnl)} registado`,
        body: violations.length ? `${violations.length} regra(s) do plano quebrada(s).` : "Dentro do plano. Boa execução.",
      });
      close();
    } catch (e) {
      toast({ tone: "erro", title: "Não foi possível guardar", body: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  if (!accounts.length && open)
    return (
      <Modal open onClose={close} title="Registar trade" size="sm">
        <p className="text-sm text-n-600">Cria primeiro uma conta em <b>Contas e prop rules</b> para registar operações.</p>
      </Modal>
    );

  const title = editing
    ? editingClosed ? "Editar trade" : preset?.stage === "fechado" ? "Fechar trade" : "Editar posição"
    : "Registar trade";

  return (
    <Modal
      open={open}
      onClose={close}
      title={title}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={close}>Cancelar</Button>
          <Button variant="primary" onClick={save} disabled={!valid || busy}>
            {busy ? "A guardar…" : editing ? (preset?.stage === "fechado" ? "Fechar trade" : "Guardar") : stage === "fechado" ? "Registar trade" : "Registar ordem"}
          </Button>
        </>
      }
    >
      {!editingClosed && (
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <Segmented value={stage} options={STAGES} onChange={setStage} size="md" />
          <p className="text-xs text-n-500">{STAGE_HELP[stage]}</p>
        </div>
      )}

      <div className="mb-4 grid grid-cols-2 gap-3">
        <ShotSlot
          label="Antes — análise"
          hint="O gráfico quando decidiste entrar"
          current={t.shots?.before}
          edit={shotEdits.before}
          active={pasteTarget === "before"}
          onActivate={() => setPasteTarget("before")}
          onChange={(b) => pickShot("before", b)}
          onError={(m) => toast({ tone: "erro", title: "Imagem inválida", body: m })}
        />
        <ShotSlot
          label="Depois — resultado"
          hint={isOpen ? "Adiciona quando o trade fechar" : "O gráfico no fecho"}
          current={t.shots?.after}
          edit={shotEdits.after}
          active={pasteTarget === "after"}
          onActivate={() => setPasteTarget("after")}
          onChange={(b) => pickShot("after", b)}
          onError={(m) => toast({ tone: "erro", title: "Imagem inválida", body: m })}
        />
      </div>

      <StrategyPicker
        strategy={t.strategy}
        concepts={t.concepts ?? []}
        openedAt={t.openedAt}
        onChange={(strategy, concepts) => setT((p) => ({ ...p, strategy, concepts: concepts.length ? concepts : undefined }))}
      />

      <div className="grid gap-4 md:grid-cols-[1fr_17rem]">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Field label="Conta" className="col-span-2 sm:col-span-1">
            <Select value={t.accountId} onChange={(e) => set("accountId", e.target.value)}>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </Select>
          </Field>
          <Field label="Ativo">
            <Input list="symbols" value={t.symbol} onChange={(e) => set("symbol", e.target.value.toUpperCase())} />
            <datalist id="symbols">
              {["XAUUSD", "EURUSD", "GBPUSD", "USDJPY", "NAS100", "US30", "GER40", ...plan.allowedSymbols].filter((v, i, a) => a.indexOf(v) === i).map((s) => <option key={s} value={s} />)}
            </datalist>
          </Field>
          <Field label="Direção">
            <Select value={t.direction} onChange={(e) => set("direction", e.target.value as Trade["direction"])}>
              <option value="buy">Compra</option>
              <option value="sell">Venda</option>
            </Select>
          </Field>
          <Field label="Entrada"><Input type="number" step="any" value={t.entry || ""} onChange={(e) => set("entry", Number(e.target.value))} /></Field>
          <Field label="Stop loss"><Input type="number" step="any" value={t.stopLoss || ""} onChange={(e) => set("stopLoss", e.target.value ? Number(e.target.value) : undefined)} /></Field>
          <Field label="Take profit" hint={plannedRR ? `1:${plannedRR.toFixed(1)}` : undefined}>
            <Input type="number" step="any" value={t.takeProfit || ""} onChange={(e) => set("takeProfit", e.target.value ? Number(e.target.value) : undefined)} />
          </Field>
          <Field label="Lote"><Input type="number" step="0.01" value={t.lots || ""} onChange={(e) => set("lots", Number(e.target.value))} /></Field>
          <Field label="Risco" hint={acc ? `${((t.risk / acc.initialBalance) * 100 || 0).toFixed(2)}%` : undefined}>
            <Input type="number" step="any" value={t.risk || ""} onChange={(e) => set("risk", Number(e.target.value))} placeholder="Valor até ao stop" />
          </Field>
          <Field label="Setup"><Input value={t.setup ?? ""} onChange={(e) => set("setup", e.target.value)} placeholder="Pullback, Rompimento…" /></Field>
          {!isOpen && (
            <>
              <Field label="Saída"><Input type="number" step="any" value={t.exit || ""} onChange={(e) => set("exit", Number(e.target.value))} /></Field>
              <Field label="Resultado líquido" hint={t.risk > 0 ? `${(t.pnl / t.risk).toFixed(2)}R` : undefined}>
                <Input type="number" step="any" value={t.pnl || ""} onChange={(e) => set("pnl", Number(e.target.value))} className={t.pnl > 0 ? "text-tp" : t.pnl < 0 ? "text-loss" : ""} />
              </Field>
            </>
          )}
          <Field label={stage === "pendente" ? "Ordem colocada" : "Abertura"}>
            <Input type="datetime-local" value={toLocal(t.openedAt)} onChange={(e) => e.target.value && set("openedAt", fromLocal(e.target.value))} />
          </Field>
          {!isOpen && <Field label="Fecho"><Input type="datetime-local" value={toLocal(t.closedAt)} onChange={(e) => e.target.value && set("closedAt", fromLocal(e.target.value))} /></Field>}
          <Field label="Tags" className="col-span-2 sm:col-span-3"><Input value={tagText} onChange={(e) => setTagText(e.target.value)} placeholder="plano, FOMO, notícias (separadas por vírgula)" /></Field>
          <Field label="Notas" className="col-span-2 sm:col-span-3"><Textarea value={t.notes ?? ""} onChange={(e) => set("notes", e.target.value)} rows={2} placeholder={isOpen ? "O que viste na análise? Porquê esta entrada?" : undefined} /></Field>
        </div>

        <div className="space-y-4 rounded-2xl border border-white/10 bg-black/30 p-4">
          <p className="text-xs font-medium uppercase tracking-wider text-n-500">Estado antes do trade</p>
          <Scale5 label="Emoção" value={t.state?.emotion ?? 3} onChange={(v) => setState("emotion", v)} />
          <Scale5 label="Foco" value={t.state?.focus ?? 3} onChange={(v) => setState("focus", v)} />
          <Scale5 label="Confiança" value={t.state?.confidence ?? 3} onChange={(v) => setState("confidence", v)} />
          <div>
            <p className="mb-2 text-xs font-medium text-n-600">Checklist pré-trade</p>
            <div className="space-y-1.5">
              {plan.checklist.map((c) => {
                const on = checked.includes(c.id);
                return (
                  <button key={c.id} type="button" onClick={() => setChecked((p) => (on ? p.filter((x) => x !== c.id) : [...p, c.id]))} className="flex w-full items-start gap-2 text-left text-xs text-n-700">
                    <span className={cn("mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border", on ? "border-n-800 bg-n-800 text-black" : "border-n-400")}>{on && "✓"}</span>
                    {c.label}
                  </button>
                );
              })}
              {!plan.checklist.length && <p className="text-xs text-n-500">Define a checklist em Plano e checklists.</p>}
            </div>
          </div>
        </div>
      </div>

      <div className={cn("mt-4 rounded-xl border px-4 py-3 text-sm", violations.length ? "border-warn/40 bg-warn/5" : "border-n-300 bg-n-50")}>
        {violations.length ? (
          <div className="space-y-1">
            <p className="flex items-center gap-2 font-medium text-warn"><AlertTriangle size={15} /> Fora do plano</p>
            {violations.map((v) => <p key={v.code + v.label} className="text-xs text-n-700">• {v.label}</p>)}
          </div>
        ) : (
          <p className="flex items-center gap-2 text-n-800"><CheckCircle2 size={15} /> Dentro do plano — conta para a disciplina do Vaelor Score.</p>
        )}
        {!isOpen && t.pnl !== 0 && <p className="mt-1 text-xs text-n-500">Resultado: {money(t.pnl, acc?.currency, { sign: true })} → <span className={t.pnl >= 0 ? "text-tp" : "text-loss"}>{statusOf(t.pnl)}</span></p>}
      </div>
    </Modal>
  );
}

/** Estratégia (SMC / S&D / ICT) e conceitos usados no trade — alimentam o Mentor TRADX. */
function StrategyPicker({
  strategy,
  concepts,
  openedAt,
  onChange,
}: {
  strategy?: StrategyId;
  concepts: string[];
  openedAt: string;
  onChange: (s: StrategyId | undefined, concepts: string[]) => void;
}) {
  const st = strategy ? STRATEGY_BY_ID[strategy] : null;
  const kz = killZoneOf(openedAt);
  return (
    <div className="mb-4 rounded-2xl border border-n-200 bg-n-50 p-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-xs font-medium text-n-600">Estratégia</span>
        <Segmented
          value={strategy ?? "nenhuma"}
          onChange={(v) => onChange(v === "nenhuma" ? undefined : (v as StrategyId), [])}
          options={[{ value: "nenhuma", label: "Nenhuma" }, ...STRATEGIES.map((x) => ({ value: x.id, label: x.short }))]}
        />
        {st && <span className="text-[11px] text-n-500">{st.tagline}</span>}
      </div>
      {st && (
        <>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {st.concepts.map((c) => {
              const on = concepts.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  title={c.short}
                  aria-pressed={on}
                  onClick={() => onChange(strategy, on ? concepts.filter((x) => x !== c.id) : [...concepts, c.id])}
                  className={cn(
                    "rounded-full border px-2.5 py-1 text-xs transition",
                    on ? "border-n-700 bg-n-800 text-black" : "border-n-300 text-n-700 hover:border-n-500",
                  )}
                >
                  {c.label}
                </button>
              );
            })}
          </div>
          {strategy === "ict" && (
            <p className="mt-2 text-[11px] text-n-500">
              Abertura {kz ? <>na <b className="text-n-800">Kill Zone de {kz}</b></> : <b className="text-n-800">fora das Kill Zones</b>}
              {inSilverBullet(openedAt) ? " · dentro de uma janela Silver Bullet" : ""} (hora de Nova Iorque).
            </p>
          )}
        </>
      )}
    </div>
  );
}
