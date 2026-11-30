"use client";
import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Save, Trash2 } from "lucide-react";
import { useApp } from "@/lib/store";
import { uid } from "@/lib/format";
import { Button, Card, CardHeader, Field, Input, cn } from "@/components/ui";
import { PageTitle } from "@/components/app-shell";
import type { Session, TradingPlan } from "@/lib/types";

const SESSIONS: Session[] = ["Ásia", "Londres", "Nova Iorque", "Fora de sessão"];

function ListEditor({ items, onChange, placeholder }: { items: string[]; onChange: (v: string[]) => void; placeholder: string }) {
  const [draft, setDraft] = useState("");
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  return (
    <div className="space-y-2">
      {items.map((it, i) => (
        <div key={i} className="group flex items-center gap-2">
          <span className="tnum w-5 text-right text-xs text-n-500">{i + 1}</span>
          <Input value={it} onChange={(e) => onChange(items.map((x, k) => (k === i ? e.target.value : x)))} />
          <div className="flex opacity-60 group-hover:opacity-100">
            <button onClick={() => move(i, -1)} className="p-1.5 text-n-500 hover:text-n-950" aria-label="Subir"><ArrowUp size={14} /></button>
            <button onClick={() => move(i, 1)} className="p-1.5 text-n-500 hover:text-n-950" aria-label="Descer"><ArrowDown size={14} /></button>
            <button onClick={() => onChange(items.filter((_, k) => k !== i))} className="p-1.5 text-n-500 hover:text-loss" aria-label="Remover"><Trash2 size={14} /></button>
          </div>
        </div>
      ))}
      <form
        className="flex gap-2 pl-7"
        onSubmit={(e) => {
          e.preventDefault();
          if (!draft.trim()) return;
          onChange([...items, draft.trim()]);
          setDraft("");
        }}
      >
        <Input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={placeholder} />
        <Button type="submit" variant="secondary"><Plus size={15} /></Button>
      </form>
    </div>
  );
}

export default function PlanoPage() {
  const plan = useApp((s) => s.plan);
  const savePlan = useApp((s) => s.savePlan);
  const toast = useApp((s) => s.toast);
  const [p, setP] = useState<TradingPlan>(plan);
  useEffect(() => {
    setP(plan);
  }, [plan]);
  const dirty = JSON.stringify(p) !== JSON.stringify(plan);
  const set = <K extends keyof TradingPlan>(k: K, v: TradingPlan[K]) => setP((x) => ({ ...x, [k]: v }));

  return (
    <>
      <PageTitle
        title="Plano e checklists"
        subtitle="As tuas regras. Cada trade é comparado com elas — é isto que alimenta a Disciplina do Vaelor Score."
        action={<Button variant="primary" disabled={!dirty} onClick={() => { savePlan(p); toast({ tone: "sucesso", title: "Plano guardado" }); }}><Save size={15} /> Guardar plano</Button>}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Regras do plano" subtitle="Escreve-as como compromissos claros e verificáveis" />
          <ListEditor items={p.rules} onChange={(v) => set("rules", v)} placeholder="Nova regra (ex.: paro depois de 2 perdas seguidas)" />
        </Card>
        <Card>
          <CardHeader title="Checklist pré-trade" subtitle="Todos os itens têm de estar marcados para o trade contar como “checklist cumprida”" />
          <ListEditor
            items={p.checklist.map((c) => c.label)}
            onChange={(labels) => set("checklist", labels.map((label, i) => ({ id: p.checklist.find((c) => c.label === label)?.id ?? uid(), label, order: i + 1 })))}
            placeholder="Novo item da checklist"
          />
        </Card>
        <Card>
          <CardHeader title="Gestão de risco" subtitle="Limites usados nos alertas e no score" />
          <div className="grid grid-cols-3 gap-3">
            <Field label="Risco máx./trade" hint="%"><Input type="number" step="0.1" min="0.1" value={p.maxRiskPerTradePct} onChange={(e) => set("maxRiskPerTradePct", Number(e.target.value))} /></Field>
            <Field label="Risco máx./dia" hint="%"><Input type="number" step="0.1" min="0.1" value={p.maxDailyRiskPct} onChange={(e) => set("maxDailyRiskPct", Number(e.target.value))} /></Field>
            <Field label="Trades/dia"><Input type="number" min="1" value={p.maxTradesPerDay} onChange={(e) => set("maxTradesPerDay", Number(e.target.value))} /></Field>
          </div>
        </Card>
        <Card>
          <CardHeader title="Sessões e ativos permitidos" />
          <p className="mb-2 text-xs text-n-600">Sessões (hora de abertura UTC)</p>
          <div className="mb-4 flex flex-wrap gap-2">
            {SESSIONS.map((s) => {
              const on = p.allowedSessions.includes(s);
              return (
                <button key={s} onClick={() => set("allowedSessions", on ? p.allowedSessions.filter((x) => x !== s) : [...p.allowedSessions, s])} className={cn("rounded-xl border px-3 py-1.5 text-sm transition", on ? "border-n-700 bg-n-800 text-black" : "border-n-300 text-n-600 hover:border-n-500")}>
                  {s}
                </button>
              );
            })}
          </div>
          <Field label="Ativos permitidos" hint="vazio = todos">
            <Input value={p.allowedSymbols.join(", ")} onChange={(e) => set("allowedSymbols", e.target.value.split(",").map((x) => x.trim().toUpperCase()).filter(Boolean))} placeholder="XAUUSD, EURUSD, NAS100" />
          </Field>
        </Card>
      </div>
    </>
  );
}
