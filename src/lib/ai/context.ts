// Resume os dados do trader num contexto compacto para a Vaelor AI.
// Usa a mesma camada de métricas que o dashboard, para a IA citar os mesmos números.
import {
  breakdowns,
  dayKey,
  filterRange,
  kpis,
  planViolations,
  propStatus,
  rMultiple,
  sessionOf,
  tiltEvents,
  vaelorScore,
  whatIfPlan,
} from "../metrics.ts";
import type { Account, JournalEntry, Trade, TradingPlan } from "../types";
import { strategyInsights, strategyStats } from "../strategy-insights.ts";
import { conceptsOf, strategyOf } from "../strategies.ts";

export interface TraderSnapshot {
  generatedAt: string;
  score: ReturnType<typeof vaelorScore>;
  kpis30: ReturnType<typeof kpis>;
  kpis7: ReturnType<typeof kpis>;
  whatIf: ReturnType<typeof whatIfPlan>;
  bySymbol: ReturnType<typeof breakdowns.symbol>;
  bySession: ReturnType<typeof breakdowns.session>;
  byChecklist: ReturnType<typeof breakdowns.checklist>;
  byEmotion: ReturnType<typeof breakdowns.emotion>;
  tilt: ReturnType<typeof tiltEvents>;
  prop: { account: string; dailyUsage: number; maxUsage: number; level: string }[];
  plan: Pick<TradingPlan, "rules" | "maxRiskPerTradePct" | "maxTradesPerDay" | "allowedSessions">;
  recentTrades: {
    ref: string;
    date: string;
    symbol: string;
    dir: string;
    pnl: number;
    r: number;
    session: string;
    status: string;
    violations: string[];
    emotion?: number;
    checklist?: boolean;
    tags: string[];
    strategy?: string;
    concepts?: string[];
  }[];
  journal: { date: string; mistake: string | null; emotion: string | null; lesson: string | null }[];
  /** Mentor TRADX: desempenho por estratégia (SMC / S&D / ICT) e conceito, 90 dias. */
  strategies: ReturnType<typeof strategyStats>;
  strategyInsights: { title: string; body: string; tone: string }[];
}

export function buildSnapshot(input: {
  trades: Trade[];
  accounts: Account[];
  plan: TradingPlan;
  journal: JournalEntry[];
}): TraderSnapshot {
  const { trades, accounts, plan, journal } = input;
  const t30 = filterRange(trades, "30D");
  const t7 = filterRange(trades, "7D");
  const recent = [...t30].sort((a, b) => b.closedAt.localeCompare(a.closedAt)).slice(0, 40);
  return {
    generatedAt: new Date().toISOString(),
    score: vaelorScore({ trades: t30, allTrades: trades, plan, accounts }),
    kpis30: kpis(t30),
    kpis7: kpis(t7),
    whatIf: whatIfPlan(t30, plan, accounts),
    bySymbol: breakdowns.symbol(t30),
    bySession: breakdowns.session(t30),
    byChecklist: breakdowns.checklist(t30),
    byEmotion: breakdowns.emotion(t30),
    tilt: tiltEvents(t30, plan).slice(0, 10),
    prop: accounts
      .map((a) => ({ a, s: propStatus(a, trades) }))
      .filter((x) => x.s)
      .map(({ a, s }) => ({
        account: a.name,
        dailyUsage: Math.round(s!.dailyUsage * 100) / 100,
        maxUsage: Math.round(s!.maxUsage * 100) / 100,
        level: s!.level,
      })),
    plan: {
      rules: plan.rules,
      maxRiskPerTradePct: plan.maxRiskPerTradePct,
      maxTradesPerDay: plan.maxTradesPerDay,
      allowedSessions: plan.allowedSessions,
    },
    recentTrades: recent.map((t, i) => ({
      ref: `#${i + 1} ${t.symbol} ${dayKey(t.closedAt)}`,
      date: t.closedAt,
      symbol: t.symbol,
      dir: t.direction === "buy" ? "compra" : "venda",
      pnl: t.pnl,
      r: Math.round(rMultiple(t) * 100) / 100,
      session: sessionOf(t.openedAt),
      status: t.pnl >= 0 ? "Take Profit" : "Loss Trade",
      violations: planViolations(t, trades, plan, accounts).map((v) => v.label),
      emotion: t.state?.emotion,
      checklist: t.state?.checklistDone,
      tags: t.tags,
      strategy: strategyOf(t) ?? undefined,
      concepts: conceptsOf(t),
    })),
    strategies: strategyStats(filterRange(trades, "90D")),
    strategyInsights: strategyInsights(filterRange(trades, "90D")).slice(0, 8).map(({ title, body, tone }) => ({ title, body, tone })),
    journal: journal.slice(0, 15).map((j) => ({
      date: j.createdAt,
      mistake: j.mistake,
      emotion: j.emotionLabel,
      lesson: j.lesson,
    })),
  };
}
