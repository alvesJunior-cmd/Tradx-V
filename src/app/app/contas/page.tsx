"use client";
import { useMemo, useState } from "react";
import { Calculator, Pencil, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { useApp } from "@/lib/store";
import { balanceOf, positionSize, propStatus } from "@/lib/metrics";
import { maxAccountsFor } from "@/lib/plans";
import { money, num, pct, uid } from "@/lib/format";
import { Button, Card, CardHeader, Empty, Field, Input, Modal, Progress, Select, Toggle, cn } from "@/components/ui";
import { Gauge } from "@/components/charts";
import { PageTitle } from "@/components/app-shell";
import type { Account } from "@/lib/types";

const PRESETS: Record<string, { daily: number; max: number; target: number }> = {
  "Personalizado": { daily: 5, max: 10, target: 8 },
  "Desafio clássico (5% / 10% / 10%)": { daily: 5, max: 10, target: 10 },
  "Fase 2 (5% / 10% / 5%)": { daily: 5, max: 10, target: 5 },
  "Conservador (3% / 6% / 6%)": { daily: 3, max: 6, target: 6 },
  "Instant funding (4% / 8% / 0%)": { daily: 4, max: 8, target: 0 },
};

function AccountModal({ account, onClose }: { account: Account | null; onClose: () => void }) {
  const upsert = useApp((s) => s.upsertAccount);
  const [a, setA] = useState<Account>(
    account ?? { id: uid(), name: "", broker: "", currency: "USD", initialBalance: 10000, type: "pessoal", createdAt: new Date().toISOString() },
  );
  const isProp = a.type === "prop";
  const rules = a.propRules ?? { dailyDrawdownPct: 5, maxDrawdownPct: 10, profitTargetPct: 8 };
  const valid = a.name.trim() && a.initialBalance > 0;
  return (
    <Modal
      open
      onClose={onClose}
      title={account ? "Editar conta" : "Nova conta"}
      footer={<><Button variant="ghost" onClick={onClose}>Cancelar</Button><Button variant="primary" disabled={!valid} onClick={() => { upsert({ ...a, propRules: isProp ? rules : undefined }); onClose(); }}>Guardar</Button></>}
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Nome" className="col-span-2"><Input value={a.name} onChange={(e) => setA({ ...a, name: e.target.value })} placeholder="Ex.: Desafio 100K" autoFocus /></Field>
        <Field label="Corretora / prop firm"><Input value={a.broker} onChange={(e) => setA({ ...a, broker: e.target.value })} /></Field>
        <Field label="Moeda">
          <Select value={a.currency} onChange={(e) => setA({ ...a, currency: e.target.value })}>
            {["USD", "EUR", "MZN", "BRL", "GBP"].map((c) => <option key={c}>{c}</option>)}
          </Select>
        </Field>
        <Field label="Saldo inicial" className="col-span-2"><Input type="number" min="1" value={a.initialBalance} onChange={(e) => setA({ ...a, initialBalance: Number(e.target.value) })} /></Field>
        <div className="col-span-2 rounded-xl border border-white/10 bg-black/30 p-3">
          <Toggle checked={isProp} onChange={(v) => setA({ ...a, type: v ? "prop" : "pessoal", propRules: v ? rules : undefined })} label="Conta de prop firm (com regras de drawdown)" />
          {isProp && (
            <div className="mt-3 grid grid-cols-3 gap-3">
              <Field label="Modelo" className="col-span-3">
                <Select onChange={(e) => { const p = PRESETS[e.target.value]; setA({ ...a, propRules: { dailyDrawdownPct: p.daily, maxDrawdownPct: p.max, profitTargetPct: p.target } }); }}>
                  {Object.keys(PRESETS).map((k) => <option key={k}>{k}</option>)}
                </Select>
              </Field>
              <Field label="DD diário" hint="%"><Input type="number" step="0.1" value={rules.dailyDrawdownPct} onChange={(e) => setA({ ...a, propRules: { ...rules, dailyDrawdownPct: Number(e.target.value) } })} /></Field>
              <Field label="DD máximo" hint="%"><Input type="number" step="0.1" value={rules.maxDrawdownPct} onChange={(e) => setA({ ...a, propRules: { ...rules, maxDrawdownPct: Number(e.target.value) } })} /></Field>
              <Field label="Meta" hint="%"><Input type="number" step="0.1" value={rules.profitTargetPct} onChange={(e) => setA({ ...a, propRules: { ...rules, profitTargetPct: Number(e.target.value) } })} /></Field>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

function SizeCalculator() {
  const accounts = useApp((s) => s.accounts);
  const trades = useApp((s) => s.trades);
  const plan = useApp((s) => s.plan);
  const [accId, setAccId] = useState(accounts[0]?.id ?? "");
  const [riskPct, setRiskPct] = useState(plan.maxRiskPerTradePct);
  const [stop, setStop] = useState(20);
  const [pipValue, setPipValue] = useState(10);
  const acc = accounts.find((a) => a.id === accId);
  const ps = acc ? propStatus(acc, trades) : null;
  const res = acc ? positionSize({ balance: balanceOf(acc, trades), riskPct, stopPips: stop, pipValuePerLot: pipValue, dailyRemaining: ps?.dailyRemaining }) : null;
  return (
    <Card>
      <CardHeader title="Calculadora de lote" subtitle="Respeita o risco do plano e o que resta do drawdown diário" icon={<Calculator size={16} />} />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Conta" className="col-span-2">
          <Select value={accId} onChange={(e) => setAccId(e.target.value)}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select>
        </Field>
        <Field label="Risco" hint="%"><Input type="number" step="0.1" value={riskPct} onChange={(e) => setRiskPct(Number(e.target.value))} /></Field>
        <Field label="Stop" hint="pips/pontos"><Input type="number" value={stop} onChange={(e) => setStop(Number(e.target.value))} /></Field>
        <Field label="Valor do pip por lote" hint="EURUSD ≈ 10 · XAUUSD ≈ 10 (0,1) · NAS100 ≈ 1" className="col-span-2"><Input type="number" step="0.1" value={pipValue} onChange={(e) => setPipValue(Number(e.target.value))} /></Field>
      </div>
      {res && acc && (
        <div className="mt-4 flex items-end justify-between rounded-xl border border-n-600 bg-n-100 p-4">
          <div>
            <p className="text-xs text-n-500">Lote máximo</p>
            <p className="tnum text-chrome text-3xl font-semibold">{num(res.lots)}</p>
          </div>
          <div className="text-right text-xs">
            <p className="tnum text-n-900">Risco {money(res.riskAmount, acc.currency)}</p>
            {res.limitedByDaily && <p className="text-warn">Limitado pelo drawdown diário restante</p>}
            {riskPct > plan.maxRiskPerTradePct && <p className="text-warn">Acima do risco do plano ({plan.maxRiskPerTradePct}%)</p>}
          </div>
        </div>
      )}
    </Card>
  );
}

export default function ContasPage() {
  const accounts = useApp((s) => s.accounts);
  const trades = useApp((s) => s.trades);
  const tier = useApp((s) => s.profile.tier);
  const deleteAccount = useApp((s) => s.deleteAccount);
  const toast = useApp((s) => s.toast);
  const [editing, setEditing] = useState<Account | null | "new">(null);
  const limit = maxAccountsFor(tier);
  const rows = useMemo(() => accounts.map((a) => ({ a, balance: balanceOf(a, trades), ps: propStatus(a, trades), n: trades.filter((t) => t.accountId === a.id).length })), [accounts, trades]);

  const create = () => {
    if (limit !== null && accounts.length >= limit) {
      toast({ tone: "aviso", title: `O teu plano permite ${limit} conta(s)`, body: "Faz upgrade para adicionar mais contas." });
      return;
    }
    setEditing("new");
  };

  return (
    <>
      <PageTitle title="Contas e prop rules" subtitle="Prop Firm Guardian: alertas a 70% e 90% do limite, antes de violar a regra" action={<Button variant="primary" onClick={create}><Plus size={15} /> Nova conta</Button>} />
      {!accounts.length && <Empty icon={<ShieldCheck size={28} />} title="Sem contas" body="Cria a tua primeira conta — pessoal ou de prop firm — para começar a registar." action={<Button variant="primary" onClick={create}>Criar conta</Button>} />}
      <div className="grid gap-4 lg:grid-cols-2">
        {rows.map(({ a, balance, ps, n }) => (
          <Card key={a.id}>
            <CardHeader
              title={a.name}
              subtitle={`${a.broker || (a.type === "prop" ? "Prop firm" : "Conta pessoal")} · ${n} trades`}
              action={
                <div className="flex gap-1">
                  <button onClick={() => setEditing(a)} className="rounded-md p-1.5 text-n-500 hover:bg-n-200 hover:text-n-950" aria-label="Editar"><Pencil size={14} /></button>
                  <button onClick={() => confirm(`Apagar "${a.name}" e os ${n} trades associados?`) && deleteAccount(a.id)} className="rounded-md p-1.5 text-n-500 hover:bg-n-200 hover:text-loss" aria-label="Apagar"><Trash2 size={14} /></button>
                </div>
              }
            />
            <div className="flex items-end justify-between">
              <div>
                <p className="text-xs text-n-500">Saldo</p>
                <p className="tnum text-2xl font-semibold text-n-950">{money(balance, a.currency)}</p>
              </div>
              <p className={cn("tnum text-sm", balance >= a.initialBalance ? "text-tp" : "text-loss")}>
                {money(balance - a.initialBalance, a.currency, { sign: true })} ({pct((balance - a.initialBalance) / a.initialBalance, 2)})
              </p>
            </div>
            {ps && a.propRules && (
              <>
                <div className="mt-5 grid grid-cols-2 gap-2">
                  <Gauge value={ps.dailyUsage} label={`Drawdown diário · ${a.propRules.dailyDrawdownPct}%`} sub={`resta ${money(ps.dailyRemaining, a.currency)}`} />
                  <Gauge value={ps.maxUsage} label={`Drawdown máximo · ${a.propRules.maxDrawdownPct}%`} sub={`resta ${money(ps.maxRemaining, a.currency)}`} />
                </div>
                {a.propRules.profitTargetPct > 0 && (
                  <div className="mt-4">
                    <div className="mb-1.5 flex justify-between text-xs"><span className="text-n-600">Meta de lucro {a.propRules.profitTargetPct}%</span><span className="tnum text-n-900">{pct(ps.profitProgress, 0)} · {money(ps.profitTarget, a.currency)}</span></div>
                    <Progress value={ps.profitProgress} />
                  </div>
                )}
              </>
            )}
          </Card>
        ))}
      </div>
      {accounts.length > 0 && <SizeCalculator />}
      {editing && <AccountModal account={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}
