"use client";
import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { Button, Field, Input, Modal, Scale5, Select, Textarea, cn } from "./ui";
import { useApp } from "@/lib/store";
import { planViolations, statusOf } from "@/lib/metrics";
import { money, uid } from "@/lib/format";
import type { Trade } from "@/lib/types";

const toLocal = (iso: string) => {
  const d = new Date(iso);
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 16);
};
const fromLocal = (v: string) => new Date(v).toISOString();

export function TradeFormModal() {
  const open = useApp((s) => s.tradeFormOpen);
  const editId = useApp((s) => s.editingTradeId);
  const close = useApp((s) => s.closeTradeForm);
  const trades = useApp((s) => s.trades);
  const accounts = useApp((s) => s.accounts);
  const plan = useApp((s) => s.plan);
  const addTrades = useApp((s) => s.addTrades);
  const updateTrade = useApp((s) => s.updateTrade);
  const toast = useApp((s) => s.toast);
  const activeAccountId = useApp((s) => s.activeAccountId);

  const editing = trades.find((t) => t.id === editId);
  const blank = (): Trade => {
    const now = new Date();
    return {
      id: uid(),
      accountId: activeAccountId !== "all" ? activeAccountId : accounts[0]?.id ?? "",
      symbol: plan.allowedSymbols[0] ?? "XAUUSD",
      direction: "buy",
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

  useEffect(() => {
    if (!open) return;
    const base = editing ?? blank();
    setT(base);
    setChecked(base.state?.checklistDone ? plan.checklist.map((c) => c.id) : []);
    setTagText(base.tags.join(", "));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editId]);

  const set = <K extends keyof Trade>(k: K, v: Trade[K]) => setT((p) => ({ ...p, [k]: v }));
  const setState = (k: "emotion" | "focus" | "confidence", v: number) =>
    setT((p) => ({ ...p, state: { ...(p.state ?? { emotion: 3, focus: 3, confidence: 3, checklistDone: false }), [k]: v } }));

  const allChecked = plan.checklist.length > 0 && checked.length === plan.checklist.length;
  const draft: Trade = useMemo(
    () => ({
      ...t,
      tags: tagText.split(",").map((x) => x.trim()).filter(Boolean),
      state: t.state ? { ...t.state, checklistDone: allChecked } : undefined,
    }),
    [t, tagText, allChecked],
  );
  const violations = useMemo(
    () => (draft.accountId ? planViolations(draft, [...trades.filter((x) => x.id !== draft.id), draft], plan, accounts) : []),
    [draft, trades, plan, accounts],
  );
  const acc = accounts.find((a) => a.id === t.accountId);
  const valid = Boolean(t.accountId && t.symbol && t.entry > 0 && t.exit > 0 && new Date(t.closedAt) >= new Date(t.openedAt));

  const save = () => {
    if (!valid) return;
    if (editing) updateTrade(draft);
    else addTrades([draft]);
    toast({
      tone: violations.length ? "aviso" : "sucesso",
      title: editing ? "Trade atualizado" : `${statusOf(draft.pnl)} registado`,
      body: violations.length ? `${violations.length} regra(s) do plano quebrada(s).` : "Dentro do plano. Boa execução.",
    });
    close();
  };

  if (!accounts.length && open)
    return (
      <Modal open onClose={close} title="Registar trade" size="sm">
        <p className="text-sm text-n-600">Cria primeiro uma conta em <b>Contas e prop rules</b> para registar operações.</p>
      </Modal>
    );

  return (
    <Modal
      open={open}
      onClose={close}
      title={editing ? "Editar trade" : "Registar trade"}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={close}>Cancelar</Button>
          <Button variant="primary" onClick={save} disabled={!valid}>{editing ? "Guardar" : "Registar trade"}</Button>
        </>
      }
    >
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
          <Field label="Saída"><Input type="number" step="any" value={t.exit || ""} onChange={(e) => set("exit", Number(e.target.value))} /></Field>
          <Field label="Lote"><Input type="number" step="0.01" value={t.lots || ""} onChange={(e) => set("lots", Number(e.target.value))} /></Field>
          <Field label="Risco" hint={acc ? `${((t.risk / acc.initialBalance) * 100 || 0).toFixed(2)}%` : undefined}>
            <Input type="number" step="any" value={t.risk || ""} onChange={(e) => set("risk", Number(e.target.value))} placeholder="Valor até ao stop" />
          </Field>
          <Field label="Resultado líquido" hint={t.risk > 0 ? `${(t.pnl / t.risk).toFixed(2)}R` : undefined}>
            <Input type="number" step="any" value={t.pnl || ""} onChange={(e) => set("pnl", Number(e.target.value))} className={t.pnl > 0 ? "text-tp" : t.pnl < 0 ? "text-loss" : ""} />
          </Field>
          <Field label="Setup"><Input value={t.setup ?? ""} onChange={(e) => set("setup", e.target.value)} placeholder="Pullback, Rompimento…" /></Field>
          <Field label="Abertura"><Input type="datetime-local" value={toLocal(t.openedAt)} onChange={(e) => e.target.value && set("openedAt", fromLocal(e.target.value))} /></Field>
          <Field label="Fecho"><Input type="datetime-local" value={toLocal(t.closedAt)} onChange={(e) => e.target.value && set("closedAt", fromLocal(e.target.value))} /></Field>
          <Field label="Tags" className="col-span-2 sm:col-span-3"><Input value={tagText} onChange={(e) => setTagText(e.target.value)} placeholder="plano, FOMO, notícias (separadas por vírgula)" /></Field>
          <Field label="Notas" className="col-span-2 sm:col-span-3"><Textarea value={t.notes ?? ""} onChange={(e) => set("notes", e.target.value)} rows={2} /></Field>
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
        {t.pnl !== 0 && <p className="mt-1 text-xs text-n-500">Resultado: {money(t.pnl, acc?.currency, { sign: true })} → <span className={t.pnl >= 0 ? "text-tp" : "text-loss"}>{statusOf(t.pnl)}</span></p>}
      </div>
    </Modal>
  );
}
