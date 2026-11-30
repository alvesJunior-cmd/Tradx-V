"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Activity, Brain, CheckCircle2, Flame, Mic, Sparkles, Target, Wallet, XCircle } from "lucide-react";
import { useApp, useScopedAccounts, useScopedTrades } from "@/lib/store";
import {
  dayKey,
  disciplineStreak,
  equityCurve,
  filterRange,
  kpis as computeKpis,
  maxDrawdown,
  propStatus,
  tiltEvents,
  vaelorScore,
  type Range,
} from "@/lib/metrics";
import { money, pct, num } from "@/lib/format";
import { Button, Card, CardHeader, Glass, Scale5, Segmented, Stat, cn } from "@/components/ui";
import { EquityChart, ScoreRing, SubBar } from "@/components/charts";
import { MonthCalendar } from "@/components/month-calendar";
import { TradesTable } from "@/components/trades-table";
import { AiInsight } from "@/components/ai-insight";
import { PageTitle } from "@/components/app-shell";
import type { DailyCheckin } from "@/lib/types";

function Onboarding() {
  const startDemo = useApp((s) => s.startDemo);
  const name = useApp((s) => s.profile.name);
  return (
    <div className="mx-auto max-w-3xl py-10">
      <Glass glow className="p-8 text-center">
        <p className="text-xs uppercase tracking-[0.3em] text-n-500">Bem-vindo{name && name !== "Trader" ? `, ${name}` : ""}</p>
        <h1 className="text-chrome mt-3 text-3xl font-semibold tracking-tight">Vamos montar o teu diário</h1>
        <p className="mx-auto mt-3 max-w-lg text-sm text-n-600">
          Cria a tua conta de trading (pessoal ou prop firm), define o plano e importa as operações. Ou explora primeiro com dados de demonstração.
        </p>
        <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
          <Link href="/app/contas"><Button variant="primary" size="lg" className="w-full">Criar a minha conta de trading</Button></Link>
          <Button size="lg" onClick={() => startDemo(name !== "Trader" ? name : undefined)}>Explorar com dados demo</Button>
        </div>
        <div className="mt-8 grid gap-3 text-left sm:grid-cols-3">
          {[
            ["1. Conta e regras", "Saldo inicial, drawdown diário e máximo da prop firm."],
            ["2. Plano e checklist", "As tuas regras. O Vaelor Score mede se as cumpres."],
            ["3. Trades e voz", "Importa o CSV do MT4/MT5 e grava notas de voz."],
          ].map(([t, b]) => (
            <div key={t} className="rounded-2xl border border-white/10 bg-black/30 p-4">
              <p className="text-sm font-medium text-n-950">{t}</p>
              <p className="mt-1 text-xs text-n-500">{b}</p>
            </div>
          ))}
        </div>
      </Glass>
    </div>
  );
}

function TodayPlan() {
  const plan = useApp((s) => s.plan);
  const checkins = useApp((s) => s.checkins);
  const saveCheckin = useApp((s) => s.saveCheckin);
  const trades = useScopedTrades();
  const accounts = useScopedAccounts();
  const today = dayKey(new Date());
  const existing = checkins.find((c) => c.date === today);
  const [c, setC] = useState<DailyCheckin>(existing ?? { date: today, emotion: 3, focus: 3, confidence: 3, checked: [] });
  const todayTrades = trades.filter((t) => dayKey(t.openedAt) === today);
  const props = accounts.map((a) => propStatus(a, trades)).filter(Boolean);
  const worst = props.sort((a, b) => Math.max(b!.dailyUsage, b!.maxUsage) - Math.max(a!.dailyUsage, a!.maxUsage))[0];

  const allChecked = plan.checklist.length > 0 && c.checked.length === plan.checklist.length;
  const stateOk = Math.min(c.emotion, c.focus, c.confidence) >= 3;
  const tradesOk = todayTrades.length < plan.maxTradesPerDay;
  const riskOk = !worst || worst.level === "ok" || worst.level === "aviso";
  const ready = allChecked && stateOk && tradesOk && riskOk;

  const update = (patch: Partial<DailyCheckin>) => {
    const next = { ...c, ...patch };
    setC(next);
    saveCheckin(next);
  };

  return (
    <Card>
      <CardHeader title="Plano de hoje" subtitle="Check-in antes de operar" icon={<Target size={16} />} />
      <div className="space-y-3">
        <Scale5 label="Emoção" value={c.emotion} onChange={(v) => update({ emotion: v })} low="" high="" />
        <Scale5 label="Foco" value={c.focus} onChange={(v) => update({ focus: v })} low="" high="" />
        <Scale5 label="Confiança" value={c.confidence} onChange={(v) => update({ confidence: v })} low="" high="" />
      </div>
      <div className="mt-4 space-y-1.5">
        {plan.checklist.map((item) => {
          const on = c.checked.includes(item.id);
          return (
            <button key={item.id} onClick={() => update({ checked: on ? c.checked.filter((x) => x !== item.id) : [...c.checked, item.id] })} className="flex w-full items-start gap-2.5 rounded-lg px-1 py-1 text-left text-sm text-n-700 hover:bg-n-100">
              <span className={cn("mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px]", on ? "border-n-800 bg-n-800 text-black" : "border-n-400")}>{on && "✓"}</span>
              <span className={on ? "text-n-900" : ""}>{item.label}</span>
            </button>
          );
        })}
        {!plan.checklist.length && <Link href="/app/plano" className="text-sm text-n-600 underline">Define a tua checklist →</Link>}
      </div>
      <div className={cn("mt-4 flex items-start gap-3 rounded-xl border p-3", ready ? "border-n-600 bg-n-100" : "border-n-300 bg-n-50")}>
        {ready ? <CheckCircle2 size={18} className="mt-0.5 text-n-950" /> : <XCircle size={18} className="mt-0.5 text-n-500" />}
        <div className="text-sm">
          <p className="font-medium text-n-950">{ready ? "Pronto para operar" : "Ainda não estás pronto"}</p>
          <p className="mt-0.5 text-xs text-n-500">
            {[
              !allChecked && "checklist incompleta",
              !stateOk && "estado abaixo de 3",
              !tradesOk && `já fizeste ${todayTrades.length}/${plan.maxTradesPerDay} trades`,
              !riskOk && "drawdown perto do limite",
            ]
              .filter(Boolean)
              .join(" · ") || `${todayTrades.length}/${plan.maxTradesPerDay} trades hoje · risco máx. ${plan.maxRiskPerTradePct}%`}
          </p>
        </div>
      </div>
    </Card>
  );
}

export default function DashboardPage() {
  const allTrades = useApp((s) => s.trades);
  const accountsAll = useApp((s) => s.accounts);
  const plan = useApp((s) => s.plan);
  const setVoiceOpen = useApp((s) => s.setVoiceOpen);
  const trades = useScopedTrades();
  const accounts = useScopedAccounts();
  const [range, setRange] = useState<Range>("30D");

  const t30 = useMemo(() => filterRange(trades, "30D"), [trades]);
  const k = useMemo(() => computeKpis(t30), [t30]);
  const score = useMemo(() => vaelorScore({ trades: t30, allTrades, plan, accounts: accountsAll }), [t30, allTrades, plan, accountsAll]);
  const initial = accounts.reduce((s, a) => s + a.initialBalance, 0);
  const currency = accounts[0]?.currency ?? "USD";
  const curve = useMemo(() => {
    const inRange = filterRange(trades, range);
    const before = trades.filter((t) => !inRange.includes(t)).reduce((s, t) => s + t.pnl, 0);
    return { points: equityCurve(inRange, initial + before), start: initial + before };
  }, [trades, range, initial]);
  const tilt = useMemo(() => tiltEvents(t30, plan), [t30, plan]);
  const streak = useMemo(() => disciplineStreak(trades, plan, accountsAll), [trades, plan, accountsAll]);

  const dd = useMemo(() => {
    const props = accounts.map((a) => ({ a, s: propStatus(a, trades) })).filter((x) => x.s);
    if (props.length) {
      const w = props.sort((x, y) => y.s!.maxUsage - x.s!.maxUsage)[0];
      return { value: pct(w.s!.maxUsage, 0), sub: `do limite máx. · ${w.a.name}`, tone: w.s!.maxUsage >= 0.9 ? "loss" : w.s!.maxUsage >= 0.7 ? "warn" : undefined };
    }
    const m = maxDrawdown(trades, initial);
    return { value: pct(m.pct, 1), sub: `drawdown máximo · ${money(m.abs, currency)}`, tone: undefined };
  }, [accounts, trades, initial, currency]);

  if (!accountsAll.length && !allTrades.length) return <Onboarding />;

  return (
    <>
      <PageTitle
        title="Dashboard"
        subtitle={`Últimos 30 dias · ${k.trades} trades · ${k.tradingDays} dias operados`}
        action={<Button variant="primary" onClick={() => setVoiceOpen(true)}><Mic size={16} /> Nota de voz</Button>}
      />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,26rem)_1fr]">
        {/* Vaelor Score (vidro) */}
        <Glass glow className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.22em] text-n-500">Vaelor Score</p>
              <p className="mt-1 text-sm text-n-700">{score.label}</p>
            </div>
            <span className="flex items-center gap-1.5 rounded-full border border-white/15 px-2.5 py-1 text-xs text-n-700" title="Dias seguidos dentro do plano">
              <Flame size={13} /> {streak} dia{streak === 1 ? "" : "s"} no plano
            </span>
          </div>
          <div className="mt-4 flex flex-col items-center gap-6 sm:flex-row">
            <ScoreRing score={score.score} label="de 100" />
            <div className="w-full flex-1 space-y-3">
              <SubBar label="Desempenho" value={score.D} weight="40%" />
              <SubBar label="Disciplina" value={score.S} weight="25%" />
              <SubBar label="Gestão de risco" value={score.R} weight="20%" />
              <SubBar label="Psicologia" value={score.P} weight="15%" />
            </div>
          </div>
          <div className="mt-5 grid grid-cols-3 gap-2 border-t border-white/10 pt-4 text-center">
            <div>
              <p className="tnum text-lg font-semibold text-n-950">{score.P}</p>
              <p className="text-[11px] text-n-500">Psychology Score</p>
            </div>
            <div>
              <p className="tnum text-lg font-semibold text-n-950">{pct(score.details.checklistRate, 0)}</p>
              <p className="text-[11px] text-n-500">Checklist cumprida</p>
            </div>
            <div>
              <p className={cn("tnum text-lg font-semibold", score.details.tiltCount ? "text-warn" : "text-n-950")}>{score.details.tiltCount}</p>
              <p className="text-[11px] text-n-500">Sinais de tilt</p>
            </div>
          </div>
          {score.missing.length > 0 && <p className="mt-3 text-[11px] text-n-500">ⓘ {score.missing[0]}</p>}
        </Glass>

        <div className="grid content-start gap-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="P&L líquido (30 dias)" value={money(k.netPnl, currency, { sign: true })} tone={k.netPnl >= 0 ? "tp" : "loss"} sub={`${k.wins} Take Profit · ${k.losses} Loss Trade`} />
            <Stat label="Win rate" value={pct(k.winRate, 1)} sub={`Expectativa ${num(k.expectancyR)}R por trade`} />
            <Stat label="Profit factor" value={k.profitFactor === null ? "∞" : num(k.profitFactor)} sub={`Ganho médio ${money(k.avgWin, currency)} · perda ${money(k.avgLoss, currency)}`} />
            <Stat label="Drawdown" value={dd.value} sub={dd.sub} tone={dd.tone as "warn" | "loss" | undefined} />
          </div>
          <Card>
            <CardHeader
              title="Curva de capital"
              subtitle={`${accounts.length > 1 ? "Todas as contas" : accounts[0]?.name ?? ""} · saldo atual ${money(initial + trades.reduce((s, t) => s + t.pnl, 0), currency)}`}
              icon={<Activity size={16} />}
              action={<Segmented value={range} options={["7D", "30D", "Tudo"] as const} onChange={setRange} />}
            />
            <EquityChart points={curve.points} initial={curve.start} currency={currency} />
          </Card>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <Card>
          <CardHeader title="Calendário" subtitle="Resultado líquido por dia" action={<Link href="/app/calendario" className="text-xs text-n-500 hover:text-n-900">Abrir →</Link>} />
          <MonthCalendar trades={trades} compact currency={currency} />
        </Card>
        <TodayPlan />
        <Card className="lg:col-span-2 xl:col-span-1">
          <CardHeader title="Insight da Vaelor AI" subtitle="Honesto, com trades concretos" icon={<Sparkles size={16} />} />
          <AiInsight />
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_22rem]">
        <Card>
          <CardHeader title="Últimas operações" action={<Link href="/app/diario" className="text-xs text-n-500 hover:text-n-900">Ver diário →</Link>} icon={<Wallet size={16} />} />
          <TradesTable trades={trades} compact limit={8} />
        </Card>
        <Card>
          <CardHeader title="Tilt Radar" subtitle="Trading emocional detetado (30 dias)" icon={<Brain size={16} />} />
          {tilt.length ? (
            <ul className="space-y-2.5">
              {tilt.slice(0, 6).map((e) => (
                <li key={e.tradeId + e.type} className="flex gap-2.5 text-sm">
                  <span className={cn("mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full", e.type === "overtrading" ? "bg-n-500" : "bg-warn")} />
                  <span>
                    <span className="font-medium text-n-900">{e.type === "overtrading" ? "Overtrading" : e.type === "aumento_lote" ? "Vingança com lote maior" : "Entrada de vingança"}</span>
                    <span className="block text-xs text-n-500">{e.description}</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-6 text-center text-sm text-n-500">Sem sinais de tilt. Mantém a pausa depois de cada Loss Trade.</p>
          )}
        </Card>
      </div>
    </>
  );
}
