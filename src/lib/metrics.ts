/**
 * Camada única de métricas do TRADX VAELOR.
 *
 * Dashboard, calendário, análises, relatórios e Vaelor AI leem TODOS daqui,
 * para que os números nunca divirjam entre ecrãs. As views SQL em
 * supabase/migrations/0002_metrics_views.sql implementam as mesmas fórmulas.
 *
 * Este ficheiro não importa nada em runtime (só tipos), para poder ser testado
 * diretamente com `node --test`.
 */
import type {
  Account,
  DailyCheckin,
  Session,
  Trade,
  TradeStatus,
  TradingPlan,
} from "./types";

// ───────────────────────── Utilitários ─────────────────────────

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
const round = (n: number, d = 2) => {
  const f = 10 ** d;
  return Math.round(n * f) / f;
};
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** Regra de status do PRD: só dois termos. Breakeven conta como Take Profit. */
export function statusOf(pnl: number): TradeStatus {
  return pnl >= 0 ? "Take Profit" : "Loss Trade";
}

/** Chave de dia local (YYYY-MM-DD) — usada pelo calendário e pelos KPIs diários. */
export function dayKey(iso: string | Date): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function rMultiple(t: Trade): number {
  return t.risk > 0 ? t.pnl / t.risk : 0;
}

/** Sessão de mercado pela hora UTC de abertura. */
export function sessionOf(iso: string): Session {
  const h = new Date(iso).getUTCHours();
  if (h >= 7 && h < 12) return "Londres";
  if (h >= 12 && h < 20) return "Nova Iorque";
  if (h >= 23 || h < 7) return "Ásia";
  return "Fora de sessão";
}

export type Range = "7D" | "30D" | "90D" | "Tudo";

export function filterRange<T extends { closedAt: string }>(
  items: T[],
  range: Range,
  now: Date = new Date(),
): T[] {
  if (range === "Tudo") return items;
  const days = range === "7D" ? 7 : range === "30D" ? 30 : 90;
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - (days - 1));
  return items.filter((t) => new Date(t.closedAt) >= start);
}

const ts = (iso: string) => Date.parse(iso);

export function sortByClose(trades: Trade[]): Trade[] {
  return [...trades].sort((a, b) => ts(a.closedAt) - ts(b.closedAt));
}

/** Agrupa sem copiar arrays a cada inserção (evita O(n²) com milhares de trades). */
function groupBy<K>(items: Trade[], key: (t: Trade) => K): Map<K, Trade[]> {
  const m = new Map<K, Trade[]>();
  for (const t of items) {
    const k = key(t);
    const g = m.get(k);
    if (g) g.push(t);
    else m.set(k, [t]);
  }
  return m;
}

/**
 * Posição de cada trade na ordem de abertura do seu dia (0 = primeiro), para a regra de
 * overtrading. Calculada uma vez por array e guardada num WeakMap: o store substitui os
 * arrays em vez de os mutar, por isso a identidade do array serve de chave de cache.
 */
const dayRankCache = new WeakMap<Trade[], Map<string, number>>();
function dayRanks(all: Trade[]): Map<string, number> {
  const hit = dayRankCache.get(all);
  if (hit) return hit;
  const ranks = new Map<string, number>();
  for (const list of groupBy(all, (t) => dayKey(t.openedAt)).values()) {
    // mesmo desempate de sempre: ordem de fecho e depois de abertura (sort estável)
    sortByClose(list)
      .sort((a, b) => ts(a.openedAt) - ts(b.openedAt))
      .forEach((t, i) => {
        if (!ranks.has(t.id)) ranks.set(t.id, i);
      });
  }
  dayRankCache.set(all, ranks);
  return ranks;
}

// ───────────────────────── Resultados diários (v_daily_results) ─────────────────────────

export interface DailyResult {
  date: string;
  pnl: number;
  trades: number;
  wins: number;
  losses: number;
  /** Desempate do PRD: o dia segue o resultado líquido. */
  status: TradeStatus;
}

export function dailyResults(trades: Trade[]): Map<string, DailyResult> {
  const map = new Map<string, DailyResult>();
  for (const t of trades) {
    const k = dayKey(t.closedAt);
    const cur = map.get(k) ?? {
      date: k,
      pnl: 0,
      trades: 0,
      wins: 0,
      losses: 0,
      status: "Take Profit" as TradeStatus,
    };
    cur.pnl += t.pnl;
    cur.trades += 1;
    if (t.pnl >= 0) cur.wins += 1;
    else cur.losses += 1;
    cur.status = statusOf(cur.pnl);
    map.set(k, cur);
  }
  for (const v of map.values()) v.pnl = round(v.pnl);
  return map;
}

// ───────────────────────── KPIs (v_kpis) ─────────────────────────

export interface Kpis {
  trades: number;
  wins: number;
  losses: number;
  netPnl: number;
  grossProfit: number;
  grossLoss: number;
  winRate: number; // 0..1
  profitFactor: number | null; // null = sem perdas
  avgWin: number;
  avgLoss: number;
  expectancy: number; // por trade, moeda
  expectancyR: number; // por trade, em R
  bestTrade: number;
  worstTrade: number;
  maxConsecWins: number;
  maxConsecLosses: number;
  tradingDays: number;
}

export function kpis(trades: Trade[]): Kpis {
  const sorted = sortByClose(trades);
  const wins = sorted.filter((t) => t.pnl >= 0);
  const losses = sorted.filter((t) => t.pnl < 0);
  const grossProfit = sum(wins.map((t) => t.pnl));
  const grossLoss = Math.abs(sum(losses.map((t) => t.pnl)));
  let cw = 0,
    cl = 0,
    mw = 0,
    ml = 0;
  for (const t of sorted) {
    if (t.pnl >= 0) {
      cw++;
      cl = 0;
    } else {
      cl++;
      cw = 0;
    }
    mw = Math.max(mw, cw);
    ml = Math.max(ml, cl);
  }
  const n = sorted.length;
  const rs = sorted.filter((t) => t.risk > 0).map(rMultiple);
  return {
    trades: n,
    wins: wins.length,
    losses: losses.length,
    netPnl: round(grossProfit - grossLoss),
    grossProfit: round(grossProfit),
    grossLoss: round(grossLoss),
    winRate: n ? wins.length / n : 0,
    profitFactor: grossLoss === 0 ? null : round(grossProfit / grossLoss),
    avgWin: wins.length ? round(grossProfit / wins.length) : 0,
    avgLoss: losses.length ? round(grossLoss / losses.length) : 0,
    expectancy: n ? round((grossProfit - grossLoss) / n) : 0,
    expectancyR: rs.length ? round(sum(rs) / rs.length) : 0,
    bestTrade: n ? Math.max(...sorted.map((t) => t.pnl)) : 0,
    worstTrade: n ? Math.min(...sorted.map((t) => t.pnl)) : 0,
    maxConsecWins: mw,
    maxConsecLosses: ml,
    tradingDays: new Set(sorted.map((t) => dayKey(t.closedAt))).size,
  };
}

// ───────────────────────── Curva de capital e drawdown ─────────────────────────

export interface EquityPoint {
  date: string;
  equity: number;
  pnl: number;
}

export function equityCurve(trades: Trade[], initialBalance: number): EquityPoint[] {
  const days = [...dailyResults(trades).values()].sort((a, b) =>
    a.date.localeCompare(b.date),
  );
  let eq = initialBalance;
  return days.map((d) => {
    eq += d.pnl;
    return { date: d.date, equity: round(eq), pnl: d.pnl };
  });
}

export function maxDrawdown(trades: Trade[], initialBalance: number) {
  let peak = initialBalance;
  let eq = initialBalance;
  let dd = 0;
  for (const t of sortByClose(trades)) {
    eq += t.pnl;
    peak = Math.max(peak, eq);
    dd = Math.max(dd, peak - eq);
  }
  return { abs: round(dd), pct: peak > 0 ? dd / peak : 0 };
}

export function balanceOf(account: Account, trades: Trade[]): number {
  return round(
    account.initialBalance +
      sum(trades.filter((t) => t.accountId === account.id).map((t) => t.pnl)),
  );
}

export function riskPct(t: Trade, accounts: Account[]): number {
  const acc = accounts.find((a) => a.id === t.accountId);
  if (!acc || acc.initialBalance <= 0) return 0;
  return (t.risk / acc.initialBalance) * 100;
}

// ───────────────────────── Prop rules ─────────────────────────

export type AlertLevel = "ok" | "aviso" | "critico" | "violado";

export function alertLevel(usage: number): AlertLevel {
  if (usage >= 1) return "violado";
  if (usage >= 0.9) return "critico";
  if (usage >= 0.7) return "aviso";
  return "ok";
}

export interface PropStatus {
  accountId: string;
  balance: number;
  todayPnl: number;
  dailyLimit: number;
  dailyUsed: number;
  dailyUsage: number; // 0..1+
  dailyRemaining: number;
  maxLimit: number;
  maxUsed: number;
  maxUsage: number;
  maxRemaining: number;
  profitTarget: number;
  profitProgress: number; // 0..1
  level: AlertLevel;
  dailyLevel: AlertLevel;
  maxLevel: AlertLevel;
}

export function propStatus(
  account: Account,
  trades: Trade[],
  now: Date = new Date(),
): PropStatus | null {
  if (!account.propRules) return null;
  const own = trades.filter((t) => t.accountId === account.id);
  const balance = balanceOf(account, own);
  const today = dayKey(now);
  const todayPnl = round(sum(own.filter((t) => dayKey(t.closedAt) === today).map((t) => t.pnl)));
  const base = account.initialBalance;
  const dailyLimit = (base * account.propRules.dailyDrawdownPct) / 100;
  const maxLimit = (base * account.propRules.maxDrawdownPct) / 100;
  const profitTarget = (base * account.propRules.profitTargetPct) / 100;
  const dailyUsed = Math.max(0, -todayPnl);
  const maxUsed = Math.max(0, base - balance);
  const dailyUsage = dailyLimit > 0 ? dailyUsed / dailyLimit : 0;
  const maxUsage = maxLimit > 0 ? maxUsed / maxLimit : 0;
  const dailyLevel = alertLevel(dailyUsage);
  const maxLevel = alertLevel(maxUsage);
  const order: AlertLevel[] = ["ok", "aviso", "critico", "violado"];
  const level = order[Math.max(order.indexOf(dailyLevel), order.indexOf(maxLevel))];
  return {
    accountId: account.id,
    balance,
    todayPnl,
    dailyLimit: round(dailyLimit),
    dailyUsed: round(dailyUsed),
    dailyUsage,
    dailyRemaining: round(Math.max(0, dailyLimit - dailyUsed)),
    maxLimit: round(maxLimit),
    maxUsed: round(maxUsed),
    maxUsage,
    maxRemaining: round(Math.max(0, maxLimit - maxUsed)),
    profitTarget: round(profitTarget),
    profitProgress: profitTarget > 0 ? clamp01((balance - base) / profitTarget) : 0,
    level,
    dailyLevel,
    maxLevel,
  };
}

/** Lote máximo que respeita o risco por trade e o que resta do drawdown diário. */
export function positionSize(opts: {
  balance: number;
  riskPct: number;
  stopPips: number;
  pipValuePerLot: number;
  dailyRemaining?: number;
}) {
  const byPlan = (opts.balance * opts.riskPct) / 100;
  const riskAmount =
    opts.dailyRemaining !== undefined ? Math.min(byPlan, opts.dailyRemaining) : byPlan;
  const perLot = opts.stopPips * opts.pipValuePerLot;
  const lots = perLot > 0 ? Math.floor((riskAmount / perLot) * 100) / 100 : 0;
  return { riskAmount: round(riskAmount), lots, limitedByDaily: riskAmount < byPlan };
}

// ───────────────────────── Disciplina e plano ─────────────────────────

export type ViolationCode =
  | "risco_trade"
  | "sessao"
  | "simbolo"
  | "checklist"
  | "overtrading"
  | "sem_estado";

export interface Violation {
  code: ViolationCode;
  label: string;
}

export function planViolations(
  trade: Trade,
  allTrades: Trade[],
  plan: TradingPlan,
  accounts: Account[],
): Violation[] {
  const v: Violation[] = [];
  const rp = riskPct(trade, accounts);
  if (trade.risk <= 0)
    v.push({ code: "risco_trade", label: "Sem stop/risco definido no trade" });
  else if (rp > plan.maxRiskPerTradePct + 1e-9)
    v.push({
      code: "risco_trade",
      label: `Risco de ${rp.toFixed(2)}% acima do máximo de ${plan.maxRiskPerTradePct}%`,
    });
  const s = sessionOf(trade.openedAt);
  if (plan.allowedSessions.length && !plan.allowedSessions.includes(s))
    v.push({ code: "sessao", label: `Operou fora das sessões do plano (${s})` });
  if (plan.allowedSymbols.length && !plan.allowedSymbols.includes(trade.symbol))
    v.push({ code: "simbolo", label: `${trade.symbol} não está na lista de ativos do plano` });
  if (!trade.state) v.push({ code: "sem_estado", label: "Sem registo de estado antes do trade" });
  else if (!trade.state.checklistDone)
    v.push({ code: "checklist", label: "Checklist pré-trade não cumprida" });
  const idx = dayRanks(allTrades).get(trade.id) ?? -1;
  if (idx >= plan.maxTradesPerDay)
    v.push({
      code: "overtrading",
      label: `Trade nº ${idx + 1} do dia (máximo do plano: ${plan.maxTradesPerDay})`,
    });
  return v;
}

export interface TiltEvent {
  tradeId: string;
  type: "revanche" | "overtrading" | "aumento_lote";
  at: string;
  description: string;
}

/**
 * Tilt Radar: deteta trading de vingança (entrada pouco depois de uma perda,
 * sobretudo com lote maior) e dias de overtrading.
 */
export function tiltEvents(trades: Trade[], plan: TradingPlan): TiltEvent[] {
  const byOpen = [...trades].sort((a, b) => ts(a.openedAt) - ts(b.openedAt));
  const events: TiltEvent[] = [];
  // perdas já vistas (abertas antes), por conta, ordenadas pela hora de fecho
  const losses = new Map<string, { c: number; t: Trade }[]>();
  /** primeiro índice com c > x */
  const upper = (list: { c: number }[], x: number) => {
    let lo = 0;
    let hi = list.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (list[mid].c <= x) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };
  for (let i = 0; i < byOpen.length; i++) {
    const cur = byOpen[i];
    const list = losses.get(cur.accountId);
    let prevLoss: Trade | undefined;
    if (i > 0 && list?.length) {
      // perda mais recente fechada antes desta abertura (empate: a primeira registada)
      let j = upper(list, ts(cur.openedAt)) - 1;
      if (j >= 0) {
        while (j > 0 && list[j - 1].c === list[j].c) j--;
        prevLoss = list[j].t;
      }
    }
    if (cur.pnl < 0) {
      const item = { c: ts(cur.closedAt), t: cur };
      if (list) list.splice(upper(list, item.c), 0, item);
      else losses.set(cur.accountId, [item]);
    }
    if (!prevLoss) continue;
    const gapMin =
      (new Date(cur.openedAt).getTime() - new Date(prevLoss.closedAt).getTime()) / 60000;
    if (gapMin <= 20) {
      const bigger = cur.lots >= prevLoss.lots * 1.5;
      events.push({
        tradeId: cur.id,
        type: bigger ? "aumento_lote" : "revanche",
        at: cur.openedAt,
        description: bigger
          ? `Entrou ${Math.round(gapMin)} min depois de uma perda com lote ${round(cur.lots / prevLoss.lots, 1)}× maior`
          : `Entrou ${Math.round(gapMin)} min depois de uma perda em ${prevLoss.symbol}`,
      });
    }
  }
  for (const [day, list] of groupBy(byOpen, (t) => dayKey(t.openedAt))) {
    if (list.length > plan.maxTradesPerDay) {
      const extra = list[plan.maxTradesPerDay];
      events.push({
        tradeId: extra.id,
        type: "overtrading",
        at: extra.openedAt,
        description: `${list.length} trades em ${day} (plano: ${plan.maxTradesPerDay})`,
      });
    }
  }
  return events.sort((a, b) => b.at.localeCompare(a.at));
}

/** Dias consecutivos (do mais recente para trás) com todos os trades dentro do plano. */
export function disciplineStreak(trades: Trade[], plan: TradingPlan, accounts: Account[]): number {
  const byDay = groupBy(trades, (t) => dayKey(t.closedAt));
  const days = [...byDay.keys()].sort().reverse();
  let streak = 0;
  for (const d of days) {
    const list = byDay.get(d)!;
    const clean = list.every((t) => planViolations(t, trades, plan, accounts).length === 0);
    if (!clean) break;
    streak++;
  }
  return streak;
}

/** "E se tivesses seguido o plano?" — resultado só com trades sem violações. */
export function whatIfPlan(trades: Trade[], plan: TradingPlan, accounts: Account[]) {
  const clean = trades.filter((t) => planViolations(t, trades, plan, accounts).length === 0);
  const cleanSet = new Set(clean);
  const broken = trades.filter((t) => !cleanSet.has(t));
  return {
    actual: round(sum(trades.map((t) => t.pnl))),
    planOnly: round(sum(clean.map((t) => t.pnl))),
    brokenPnl: round(sum(broken.map((t) => t.pnl))),
    cleanCount: clean.length,
    brokenCount: broken.length,
    cleanWinRate: clean.length ? clean.filter((t) => t.pnl >= 0).length / clean.length : 0,
    brokenWinRate: broken.length ? broken.filter((t) => t.pnl >= 0).length / broken.length : 0,
  };
}

// ───────────────────────── Vaelor Score (v_vaelor_score) ─────────────────────────

export const SCORE_WEIGHTS = { D: 0.4, S: 0.25, R: 0.2, P: 0.15 } as const;

export interface VaelorScore {
  score: number;
  D: number;
  S: number;
  R: number;
  P: number;
  label: "Elite" | "Consistente" | "Em construção" | "Em risco" | "Sem dados";
  details: {
    profitFactor: number | null;
    expectancyR: number;
    checklistRate: number;
    planAdherence: number;
    riskAdherence: number;
    drawdownUsage: number;
    avgState: number | null;
    tiltCount: number;
  };
  missing: string[];
}

/**
 * Uso do limite de drawdown (pior conta). Só depende de todos os trades e das contas, por isso
 * fica em cache por array: o histórico de 14 dias chamava-o 14 vezes com o mesmo resultado.
 */
const ddCache = new WeakMap<Trade[], WeakMap<Account[], number>>();
function drawdownUsageOf(all: Trade[], accounts: Account[]): number {
  const hit = ddCache.get(all)?.get(accounts);
  if (hit !== undefined) return hit;
  const byAcc = groupBy(all, (t) => t.accountId);
  const usages: number[] = [];
  for (const acc of accounts) {
    const own = byAcc.get(acc.id);
    if (!own?.length) continue;
    if (acc.propRules) {
      const dd = maxDrawdown(own, acc.initialBalance);
      usages.push(dd.abs / ((acc.initialBalance * acc.propRules.maxDrawdownPct) / 100));
    } else {
      // conta pessoal: referência de 10% de drawdown
      usages.push(maxDrawdown(own, acc.initialBalance).pct / 0.1);
    }
  }
  const v = usages.length ? Math.max(...usages) : 0;
  if (!ddCache.has(all)) ddCache.set(all, new WeakMap());
  ddCache.get(all)!.set(accounts, v);
  return v;
}

export function scoreLabel(score: number): VaelorScore["label"] {
  if (score >= 80) return "Elite";
  if (score >= 65) return "Consistente";
  if (score >= 50) return "Em construção";
  return "Em risco";
}

export function vaelorScore(input: {
  trades: Trade[];
  allTrades?: Trade[];
  plan: TradingPlan;
  accounts: Account[];
  checkins?: DailyCheckin[];
  now?: Date;
}): VaelorScore {
  const { trades, plan, accounts } = input;
  const all = input.allTrades ?? trades;
  const missing: string[] = [];
  if (trades.length === 0) {
    return {
      score: 0,
      D: 0,
      S: 0,
      R: 0,
      P: 0,
      label: "Sem dados",
      details: {
        profitFactor: null,
        expectancyR: 0,
        checklistRate: 0,
        planAdherence: 0,
        riskAdherence: 0,
        drawdownUsage: 0,
        avgState: null,
        tiltCount: 0,
      },
      missing: ["Regista pelo menos um trade para calcular o score."],
    };
  }
  const k = kpis(trades);

  // D — Desempenho: profit factor (cap 3) e expectativa em R (-0,5R..1R)
  const pf = k.profitFactor === null ? (k.grossProfit > 0 ? 3 : 0) : k.profitFactor;
  const pfScore = clamp01(pf / 3) * 100;
  const expScore = clamp01((k.expectancyR + 0.5) / 1.5) * 100;
  const D = 0.5 * pfScore + 0.5 * expScore;

  // S — Disciplina: checklist cumprida (60%) e respeito pelo plano (40%)
  const withState = trades.filter((t) => t.state);
  if (withState.length < trades.length)
    missing.push(`${trades.length - withState.length} trade(s) sem estado/checklist registado`);
  const checklistRate = trades.filter((t) => t.state?.checklistDone).length / trades.length;
  const nonChecklist: ViolationCode[] = ["risco_trade", "sessao", "simbolo", "overtrading"];
  const adherent = trades.filter(
    (t) =>
      !planViolations(t, all, plan, accounts).some((v) => nonChecklist.includes(v.code)),
  ).length;
  const planAdherence = adherent / trades.length;
  const S = 60 * checklistRate + 40 * planAdherence;

  // R — Gestão de risco: risco por trade dentro do limite (50%) e drawdown face ao limite (50%)
  const riskAdherence =
    trades.filter((t) => t.risk > 0 && riskPct(t, accounts) <= plan.maxRiskPerTradePct + 1e-9)
      .length /
    trades.length;
  const drawdownUsage = drawdownUsageOf(all, accounts);
  const R = 50 * riskAdherence + 50 * (1 - clamp01(drawdownUsage));

  // P — Psicologia: emoção, foco e confiança (1..5) e penalização por tilt
  const tilt = tiltEvents(trades, plan).filter((e) => e.type !== "overtrading");
  let avgState: number | null = null;
  let P: number;
  if (withState.length) {
    avgState =
      sum(withState.map((t) => (t.state!.emotion + t.state!.focus + t.state!.confidence) / 3)) /
      withState.length;
    P = ((avgState - 1) / 4) * 100;
  } else {
    P = 50;
    missing.push("Sem registos de emoção/foco/confiança — Psicologia neutra (50)");
  }
  P = Math.max(0, P - tilt.length * 8);

  const score = Math.round(
    SCORE_WEIGHTS.D * D + SCORE_WEIGHTS.S * S + SCORE_WEIGHTS.R * R + SCORE_WEIGHTS.P * P,
  );
  return {
    score,
    D: Math.round(D),
    S: Math.round(S),
    R: Math.round(R),
    P: Math.round(P),
    label: scoreLabel(score),
    details: {
      profitFactor: k.profitFactor,
      expectancyR: k.expectancyR,
      checklistRate,
      planAdherence,
      riskAdherence,
      drawdownUsage,
      avgState: avgState === null ? null : round(avgState),
      tiltCount: tilt.length,
    },
    missing,
  };
}

/**
 * Vaelor Score diário dos últimos `days` dias: em cada dia, o score da janela de 30 dias
 * que termina nesse dia (a mesma regra do dashboard). null = sem trades nessa janela.
 */
export function scoreHistory(input: {
  trades: Trade[];
  allTrades?: Trade[];
  plan: TradingPlan;
  accounts: Account[];
  days?: number;
  now?: Date;
}): { date: string; score: number | null }[] {
  const days = input.days ?? 14;
  const now = input.now ?? new Date();
  const times = input.trades.map((t) => ({ t, c: ts(t.closedAt) }));
  const out: { date: string; score: number | null }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const end = new Date(now);
    end.setDate(end.getDate() - i);
    end.setHours(23, 59, 59, 999);
    const start = new Date(end);
    start.setDate(start.getDate() - 29);
    start.setHours(0, 0, 0, 0);
    const win = times.filter((x) => x.c >= start.getTime() && x.c <= end.getTime()).map((x) => x.t);
    out.push({
      date: dayKey(end),
      score: win.length ? vaelorScore({ trades: win, allTrades: input.allTrades, plan: input.plan, accounts: input.accounts, now: end }).score : null,
    });
  }
  return out;
}

// ───────────────────────── Análises (quebras) ─────────────────────────

export interface Breakdown {
  key: string;
  trades: number;
  pnl: number;
  winRate: number;
  avgR: number;
}

export function breakdown(trades: Trade[], keyFn: (t: Trade) => string | null): Breakdown[] {
  const groups = groupBy(trades, keyFn);
  groups.delete(null);
  return [...(groups as Map<string, Trade[]>).entries()].map(([key, list]) => {
    const rs = list.filter((t) => t.risk > 0).map(rMultiple);
    return {
      key,
      trades: list.length,
      pnl: round(sum(list.map((t) => t.pnl))),
      winRate: list.filter((t) => t.pnl >= 0).length / list.length,
      avgR: rs.length ? round(sum(rs) / rs.length) : 0,
    };
  });
}

export const WEEKDAYS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

export const breakdowns = {
  symbol: (t: Trade[]) => breakdown(t, (x) => x.symbol).sort((a, b) => b.pnl - a.pnl),
  session: (t: Trade[]) => breakdown(t, (x) => sessionOf(x.openedAt)).sort((a, b) => b.pnl - a.pnl),
  hour: (t: Trade[]) =>
    breakdown(t, (x) => String(new Date(x.openedAt).getHours()).padStart(2, "0") + "h").sort(
      (a, b) => a.key.localeCompare(b.key),
    ),
  weekday: (t: Trade[]) =>
    breakdown(t, (x) => WEEKDAYS[(new Date(x.openedAt).getDay() + 6) % 7]).sort(
      (a, b) => WEEKDAYS.indexOf(a.key) - WEEKDAYS.indexOf(b.key),
    ),
  emotion: (t: Trade[]) =>
    breakdown(t, (x) => (x.state ? `Emoção ${x.state.emotion}` : null)).sort((a, b) =>
      a.key.localeCompare(b.key),
    ),
  checklist: (t: Trade[]) =>
    breakdown(t, (x) =>
      !x.state ? "Sem registo" : x.state.checklistDone ? "Checklist cumprida" : "Checklist falhada",
    ),
  direction: (t: Trade[]) => breakdown(t, (x) => (x.direction === "buy" ? "Compra" : "Venda")),
  setup: (t: Trade[]) => breakdown(t, (x) => x.setup || null).sort((a, b) => b.pnl - a.pnl),
};

// ───────────────────────── Calendário ─────────────────────────

/** Grelha de um mês, semana de segunda a domingo, com datas reais. */
export function monthGrid(year: number, month: number): (Date | null)[] {
  const first = new Date(year, month, 1);
  const lead = (first.getDay() + 6) % 7; // 0 = segunda
  const days = new Date(year, month + 1, 0).getDate();
  const cells: (Date | null)[] = Array(lead).fill(null);
  for (let d = 1; d <= days; d++) cells.push(new Date(year, month, d));
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}
