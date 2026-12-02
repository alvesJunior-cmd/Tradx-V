import { test } from "node:test";
import assert from "node:assert/strict";
import { STRATEGIES, conceptsOf, killZoneOf, inSilverBullet, knowledgeText, strategyOf } from "../src/lib/strategies.ts";
import { strategyInsights, strategyStats } from "../src/lib/strategy-insights.ts";
import { mentorAnswer } from "../src/lib/ai/local.ts";
import { scoreHistory } from "../src/lib/metrics.ts";
import { buildDemo } from "../src/lib/demo-data.ts";
import type { TraderSnapshot } from "../src/lib/ai/context.ts";
import type { Trade, TradingPlan } from "../src/lib/types.ts";

let n = 0;
function trade(p: Partial<Trade> & { pnl: number }): Trade {
  const open = p.openedAt ?? "2026-11-10T13:00:00Z";
  return {
    id: `s${++n}`,
    accountId: "a",
    symbol: "EURUSD",
    direction: "buy",
    entry: 1,
    exit: 1,
    lots: 1,
    risk: 100,
    openedAt: open,
    closedAt: new Date(new Date(open).getTime() + 30 * 60000).toISOString(),
    tags: [],
    source: "manual",
    ...p,
  };
}

test("estratégia: escolha explícita ganha; senão deduz de setup/tags/notas", () => {
  assert.equal(strategyOf(trade({ pnl: 1, strategy: "sd", setup: "ICT silver bullet" })), "sd");
  assert.equal(strategyOf(trade({ pnl: 1, setup: "Silver Bullet NY" })), "ict");
  assert.equal(strategyOf(trade({ pnl: 1, tags: ["SMC"] })), "smc");
  assert.equal(strategyOf(trade({ pnl: 1, notes: "Zona de procura fresca, DBR no H4" })), "sd");
  assert.equal(strategyOf(trade({ pnl: 1, setup: "Pullback" })), null);
});

test("conceitos: deteta com e sem acentos, só dentro da estratégia", () => {
  const t = trade({ pnl: 1, strategy: "smc", notes: "CHoCH no M5 depois de tomar liquidez, entrada no Imbalanço" });
  assert.deepEqual(conceptsOf(t).sort(), ["choch", "fvg", "liquidez"]);
  assert.deepEqual(conceptsOf({ ...t, concepts: ["ob"] }), ["ob"]);
  assert.deepEqual(conceptsOf(trade({ pnl: 1, notes: "choch" })), []); // sem estratégia, sem conceitos
});

test("Kill Zones ICT respeitam o horário de verão de Nova Iorque", () => {
  // inverno (EST, UTC-5)
  assert.equal(killZoneOf("2026-01-15T07:30:00Z"), "Londres"); // 02:30 NY
  assert.equal(killZoneOf("2026-01-15T12:30:00Z"), "Nova Iorque"); // 07:30 NY
  assert.equal(killZoneOf("2026-01-15T11:30:00Z"), null); // 06:30 NY
  // verão (EDT, UTC-4)
  assert.equal(killZoneOf("2026-07-15T06:30:00Z"), "Londres"); // 02:30 NY
  assert.equal(killZoneOf("2026-07-15T13:59:00Z"), "Nova Iorque"); // 09:59 NY
  assert.equal(killZoneOf("2026-07-15T14:00:00Z"), null); // 10:00 NY
  assert.ok(inSilverBullet("2026-07-15T14:30:00Z")); // 10:30 NY
  assert.ok(!inSilverBullet("2026-07-15T15:30:00Z"));
});

test("insights: compara estratégias e nunca afirma nada com menos de 5 trades", () => {
  const few = [1, 2, 3, 4].map((i) => trade({ pnl: i % 2 ? 100 : -100, strategy: "smc", concepts: ["ob"] }));
  assert.equal(strategyInsights(few).filter((i) => i.strategy === "smc").length, 0);

  const smc = Array.from({ length: 8 }, (_, i) => trade({ pnl: i < 6 ? 200 : -100, strategy: "smc", concepts: i < 6 ? ["choch", "ob"] : ["ob"] }));
  const sd = Array.from({ length: 8 }, (_, i) => trade({ pnl: i < 2 ? 100 : -100, strategy: "sd", concepts: ["zona-procura"] }));
  const ins = strategyInsights([...smc, ...sd]);
  const ids = ins.map((i) => i.id);
  assert.ok(ids.includes("melhor-estrategia"), ids.join(","));
  assert.equal(ins.find((i) => i.id === "melhor-estrategia")!.strategy, "smc");
  assert.ok(ids.includes("negativa-sd"));
  assert.equal(ins[0].tone, "fraco", "os pontos fracos vêm primeiro");

  const stats = strategyStats([...smc, ...sd]);
  const s = stats.find((x) => x.id === "smc")!;
  assert.equal(s.trades, 8);
  assert.equal(s.concepts.find((c) => c.id === "choch")!.winRate, 1);
});

test("insights ICT: dentro vs. fora das Kill Zones", () => {
  const inKz = Array.from({ length: 6 }, (_, i) => trade({ pnl: 150, strategy: "ict", openedAt: `2026-01-1${i}T12:30:00Z` }));
  const outKz = Array.from({ length: 6 }, (_, i) => trade({ pnl: i < 2 ? 100 : -100, strategy: "ict", openedAt: `2026-01-1${i}T17:30:00Z` }));
  const ins = strategyInsights([...inKz, ...outKz]).find((i) => i.id === "ict-kill-zone");
  assert.ok(ins);
  assert.equal(ins!.tone, "forte");
});

test("mentor local: explica conceitos e compara estratégias com os números do trader", () => {
  const smc = Array.from({ length: 6 }, () => trade({ pnl: 200, strategy: "smc", concepts: ["fvg"] }));
  const snap = { strategies: strategyStats(smc), strategyInsights: [] } as unknown as TraderSnapshot;
  const fvg = mentorAnswer("O que é um FVG?", snap)!;
  assert.match(fvg, /FVG/);
  assert.match(fvg, /Nos teus trades:\*\* 6 trades/);
  assert.match(mentorAnswer("Explica o modelo ICT", snap)!, /Modelo de entrada/);
  assert.match(mentorAnswer("Que estratégia funciona melhor para mim?", snap)!, /\*\*SMC\*\*: 6 trades/);
  assert.match(mentorAnswer("Explica-me a diferença entre BOS e CHoCH", snap)!, /CHoCH|BOS/);
  assert.equal(mentorAnswer("Qual é o meu Vaelor Score?", snap), null);
});

test("base de conhecimento inclui as três estratégias completas", () => {
  const kb = knowledgeText();
  for (const s of STRATEGIES) {
    assert.ok(kb.includes(s.name));
    for (const c of s.concepts) assert.ok(kb.includes(c.label), c.label);
  }
});

test("histórico do score: 14 dias, null sem trades na janela", () => {
  const plan: TradingPlan = { rules: [], maxRiskPerTradePct: 1, maxDailyRiskPct: 3, maxTradesPerDay: 3, allowedSessions: [], allowedSymbols: [], checklist: [] };
  const now = new Date("2026-11-30T12:00:00Z");
  const h = scoreHistory({ trades: [trade({ pnl: 100, openedAt: "2026-11-25T10:00:00Z" })], plan, accounts: [], days: 14, now });
  assert.equal(h.length, 14);
  assert.equal(h[h.length - 1].date, "2026-11-30");
  assert.equal(h.find((x) => x.date === "2026-11-24")!.score, null);
  assert.equal(typeof h.find((x) => x.date === "2026-11-26")!.score, "number");
});

test("demo tem trades com estratégia e o mentor gera insights", () => {
  const d = buildDemo(new Date("2026-11-30T12:00:00Z"));
  const tagged = d.trades.filter((t) => t.strategy);
  assert.ok(tagged.length > d.trades.length * 0.8);
  assert.ok(strategyInsights(d.trades).length > 0);
});

test("insight com foco: cada foco usa os dados certos e termina numa ação para o plano", async () => {
  const { buildSnapshot } = await import("../src/lib/ai/context.ts");
  const { localFocusInsight, INSIGHT_FOCUSES } = await import("../src/lib/ai/local.ts");
  const d = buildDemo(new Date());
  const snap = buildSnapshot({ trades: d.trades, accounts: d.accounts, plan: d.plan, journal: d.journal });
  const texts = INSIGHT_FOCUSES.map((f) => localFocusInsight(snap, f.id));
  for (const [i, t] of texts.entries()) assert.match(t, /\*\*Ação para esta semana:\*\* .{10,}/, INSIGHT_FOCUSES[i].id);
  assert.equal(new Set(texts).size, texts.length, "os cinco focos dão textos diferentes");
  assert.match(texts[1], /SMC|S&D|ICT/);
  assert.match(texts[2], /Psychology Score/);
  assert.match(texts[3], /Gestão de risco/);
  assert.match(texts[4], /Desempenho/);
});
