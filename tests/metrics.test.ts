import { test } from "node:test";
import assert from "node:assert/strict";
import {
  alertLevel,
  dailyResults,
  kpis,
  monthGrid,
  planViolations,
  positionSize,
  propStatus,
  statusOf,
  tiltEvents,
  vaelorScore,
  whatIfPlan,
} from "../src/lib/metrics.ts";
import type { Account, Trade, TradingPlan } from "../src/lib/types.ts";

const acc: Account = {
  id: "a",
  name: "Prop",
  broker: "",
  currency: "USD",
  initialBalance: 10000,
  type: "prop",
  propRules: { dailyDrawdownPct: 5, maxDrawdownPct: 10, profitTargetPct: 8 },
  createdAt: "2026-01-01T00:00:00Z",
};

const plan: TradingPlan = {
  rules: [],
  maxRiskPerTradePct: 1,
  maxDailyRiskPct: 3,
  maxTradesPerDay: 2,
  allowedSessions: ["Londres", "Nova Iorque"],
  allowedSymbols: [],
  checklist: [{ id: "c1", label: "x", order: 1 }],
};

let n = 0;
function trade(p: Partial<Trade> & { pnl: number; at: string }): Trade {
  const close = new Date(p.at);
  const open = new Date(close.getTime() - 30 * 60000);
  return {
    id: `t${++n}`,
    accountId: "a",
    symbol: "EURUSD",
    direction: "buy",
    entry: 1,
    exit: 1,
    lots: 1,
    risk: 100,
    openedAt: open.toISOString(),
    closedAt: close.toISOString(),
    tags: [],
    source: "manual",
    state: { emotion: 4, focus: 4, confidence: 4, checklistDone: true },
    ...p,
  };
}

test("status: só Take Profit e Loss Trade", () => {
  assert.equal(statusOf(10), "Take Profit");
  assert.equal(statusOf(0), "Take Profit");
  assert.equal(statusOf(-0.01), "Loss Trade");
});

test("dia com TP e Loss segue o resultado líquido", () => {
  const d = dailyResults([trade({ pnl: 200, at: "2026-11-20T10:00:00" }), trade({ pnl: -300, at: "2026-11-20T15:00:00" })]);
  const day = d.get("2026-11-20")!;
  assert.equal(day.pnl, -100);
  assert.equal(day.status, "Loss Trade");
  assert.equal(day.wins, 1);
  assert.equal(day.losses, 1);
});

test("calendário e KPIs dão o mesmo P&L (camada única)", () => {
  const ts = [
    trade({ pnl: 120.5, at: "2026-11-18T10:00:00" }),
    trade({ pnl: -80.25, at: "2026-11-19T10:00:00" }),
    trade({ pnl: 40, at: "2026-11-19T14:00:00" }),
  ];
  const calendarTotal = [...dailyResults(ts).values()].reduce((s, d) => s + d.pnl, 0);
  assert.equal(Math.round(calendarTotal * 100) / 100, kpis(ts).netPnl);
});

test("KPIs: win rate, profit factor e expectativa em R", () => {
  const k = kpis([trade({ pnl: 200, at: "2026-11-18T10:00:00" }), trade({ pnl: -100, at: "2026-11-18T12:00:00" })]);
  assert.equal(k.winRate, 0.5);
  assert.equal(k.profitFactor, 2);
  assert.equal(k.expectancyR, 0.5);
});

test("grelha do mês começa à segunda e tem datas reais", () => {
  // 1 de novembro de 2026 é domingo → 6 células vazias antes
  const g = monthGrid(2026, 10);
  assert.equal(g.findIndex((c) => c !== null), 6);
  assert.equal(g.filter(Boolean).length, 30);
  assert.equal(g.length % 7, 0);
});

test("prop rules: alertas a 70% e 90%", () => {
  assert.equal(alertLevel(0.69), "ok");
  assert.equal(alertLevel(0.7), "aviso");
  assert.equal(alertLevel(0.9), "critico");
  assert.equal(alertLevel(1), "violado");
  const now = new Date("2026-11-20T18:00:00");
  const s = propStatus(acc, [trade({ pnl: -380, at: "2026-11-20T11:00:00" })], now)!;
  assert.equal(s.dailyLimit, 500);
  assert.equal(s.dailyUsed, 380);
  assert.equal(s.dailyLevel, "aviso");
  assert.equal(s.dailyRemaining, 120);
});

test("calculadora de lote limitada pelo drawdown diário restante", () => {
  const r = positionSize({ balance: 10000, riskPct: 1, stopPips: 20, pipValuePerLot: 10, dailyRemaining: 50 });
  assert.equal(r.riskAmount, 50);
  assert.equal(r.lots, 0.25);
  assert.equal(r.limitedByDaily, true);
});

test("violações do plano: risco, checklist, sessão e overtrading", () => {
  const bad = trade({ pnl: -50, risk: 250, at: "2026-11-20T03:00:00Z", state: { emotion: 2, focus: 2, confidence: 2, checklistDone: false } });
  const codes = planViolations(bad, [bad], plan, [acc]).map((v) => v.code);
  assert.ok(codes.includes("risco_trade"));
  assert.ok(codes.includes("checklist"));
  assert.ok(codes.includes("sessao"));
  const day = [1, 2, 3].map((h) => trade({ pnl: 10, at: `2026-11-21T1${h}:00:00Z` }));
  assert.ok(planViolations(day[2], day, plan, [acc]).some((v) => v.code === "overtrading"));
});

test("tilt radar deteta vingança com lote maior", () => {
  const loss = trade({ pnl: -100, lots: 1, at: "2026-11-20T10:00:00Z" });
  const rev: Trade = { ...trade({ pnl: -150, lots: 2, at: "2026-11-20T10:40:00Z" }), openedAt: "2026-11-20T10:05:00Z" };
  const ev = tiltEvents([loss, rev], plan);
  assert.equal(ev[0].type, "aumento_lote");
});

test("vaelor score: disciplina vale mais do que sorte", () => {
  const disciplined = [1, 2, 3, 4].map((d) => trade({ pnl: d % 2 ? 150 : -100, at: `2026-11-1${d}T10:00:00Z` }));
  const lucky = [1, 2, 3, 4].map((d) =>
    trade({ pnl: d % 2 ? 150 : -100, risk: 300, at: `2026-11-1${d}T03:00:00Z`, state: { emotion: 2, focus: 2, confidence: 2, checklistDone: false } }),
  );
  const a = vaelorScore({ trades: disciplined, plan, accounts: [acc] });
  const b = vaelorScore({ trades: lucky, plan, accounts: [acc] });
  assert.ok(a.score > b.score, `${a.score} > ${b.score}`);
  assert.ok(a.score >= 0 && a.score <= 100);
  assert.equal(vaelorScore({ trades: [], plan, accounts: [acc] }).label, "Sem dados");
});

test("e se tivesses seguido o plano", () => {
  const good = trade({ pnl: 100, at: "2026-11-18T10:00:00Z" });
  const bad = trade({ pnl: -300, risk: 500, at: "2026-11-18T12:00:00Z" });
  const w = whatIfPlan([good, bad], plan, [acc]);
  assert.equal(w.actual, -200);
  assert.equal(w.planOnly, 100);
  assert.equal(w.brokenCount, 1);
});

test("tilt radar só compara trades da mesma conta", () => {
  const loss = trade({ pnl: -100, lots: 0.1, accountId: "outra", at: "2026-11-22T10:00:00Z" });
  const next: Trade = { ...trade({ pnl: 50, lots: 5, at: "2026-11-22T10:40:00Z" }), openedAt: "2026-11-22T10:05:00Z" };
  assert.equal(tiltEvents([loss, next], plan).filter((e) => e.type !== "overtrading").length, 0);
});

test("desempenho: 5000 trades calculam score, tilt, disciplina e violações em < 2 s (sem O(n²))", () => {
  const many: Trade[] = [];
  const t0 = Date.UTC(2026, 0, 5);
  for (let i = 0; i < 5000; i++) {
    const open = t0 + (i % 400) * 864e5 + (i % 7) * 3_600_000;
    many.push({
      ...trade({ pnl: i % 3 === 0 ? -50 : 80, at: new Date(open + 1_800_000).toISOString() }),
      id: "p" + i,
    });
  }
  const start = performance.now();
  vaelorScore({ trades: many, plan, accounts: [acc] });
  tiltEvents(many, plan);
  whatIfPlan(many, plan, [acc]);
  for (const t of many) planViolations(t, many, plan, [acc]);
  assert.ok(performance.now() - start < 2000, `demorou ${Math.round(performance.now() - start)} ms`);
});
