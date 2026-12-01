import type { Account, JournalEntry, Trade, TradingPlan, DailyCheckin } from "./types";
import type { StrategyId } from "./strategies";

// Gerador determinístico de dados de demonstração (sempre relativos a "hoje").

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const SYMBOLS: { s: string; price: number; pip: number; pipValue: number }[] = [
  { s: "XAUUSD", price: 2650, pip: 0.1, pipValue: 10 },
  { s: "EURUSD", price: 1.085, pip: 0.0001, pipValue: 10 },
  { s: "GBPUSD", price: 1.27, pip: 0.0001, pipValue: 10 },
  { s: "NAS100", price: 20800, pip: 1, pipValue: 1 },
  { s: "US30", price: 43500, pip: 1, pipValue: 1 },
];

const SETUPS = ["Rompimento", "Pullback", "Liquidez", "Reversão", "Tendência"];

export const DEMO_PLAN: TradingPlan = {
  rules: [
    "Só opero nas sessões de Londres e Nova Iorque.",
    "Nunca arrisco mais de 1% por trade.",
    "Paro o dia depois de 2 perdas seguidas.",
    "Sem entradas nos 15 min antes de notícias de alto impacto.",
    "Stop e alvo definidos antes de entrar; mínimo 1:2.",
  ],
  maxRiskPerTradePct: 1,
  maxDailyRiskPct: 3,
  maxTradesPerDay: 3,
  allowedSessions: ["Londres", "Nova Iorque"],
  allowedSymbols: ["XAUUSD", "EURUSD", "GBPUSD", "NAS100", "US30"],
  checklist: [
    { id: "c1", label: "Tendência do H4 a favor da entrada", order: 1 },
    { id: "c2", label: "Zona de liquidez ou suporte/resistência marcada", order: 2 },
    { id: "c3", label: "Calendário económico verificado", order: 3 },
    { id: "c4", label: "Risco ≤ 1% e relação risco/retorno ≥ 1:2", order: 4 },
    { id: "c5", label: "Estado emocional ≥ 3 e sem perdas por recuperar", order: 5 },
  ],
};

export function buildDemo(now = new Date()) {
  const r = rng(20261007);
  const accounts: Account[] = [
    {
      id: "acc-prop",
      name: "Prop Challenge 100K",
      broker: "Prop firm (MT5)",
      currency: "USD",
      initialBalance: 100000,
      type: "prop",
      propRules: { dailyDrawdownPct: 5, maxDrawdownPct: 10, profitTargetPct: 8 },
      createdAt: new Date(now.getTime() - 70 * 864e5).toISOString(),
    },
    {
      id: "acc-pessoal",
      name: "Conta pessoal",
      broker: "Corretora (MT4)",
      currency: "USD",
      initialBalance: 5000,
      type: "pessoal",
      createdAt: new Date(now.getTime() - 70 * 864e5).toISOString(),
    },
  ];

  const trades: Trade[] = [];
  let id = 0;
  for (let back = 62; back >= 0; back--) {
    const day = new Date(now);
    day.setDate(day.getDate() - back);
    day.setHours(12, 0, 0, 0); // meio-dia local: a hora UTC aplicada abaixo não muda o dia
    const wd = day.getDay();
    if (wd === 0 || wd === 6) continue;
    if (r() < 0.18) continue; // dias sem operar
    const n = 1 + Math.floor(r() * (r() < 0.12 ? 5 : 3));
    let lastClose: Date | null = null;
    let lastLoss = false;
    let lastLots = 0;
    let lastAcc: Account | null = null;
    let lastSym = SYMBOLS[0];
    for (let i = 0; i < n; i++) {
      const revenge: boolean = Boolean(lastLoss && lastClose && lastAcc && r() < 0.45);
      // a vingança acontece na mesma conta da perda anterior
      const acc: Account = revenge && lastAcc ? lastAcc : r() < 0.72 ? accounts[0] : accounts[1];
      // e no mesmo ativo
      const sym = revenge ? lastSym : SYMBOLS[Math.floor(r() * SYMBOLS.length)];
      const open = new Date(day);
      // a maioria nas sessões de Londres/NY (UTC 7-20); algumas na Ásia
      const utcHour = r() < 0.12 ? 2 + Math.floor(r() * 4) : 7 + Math.floor(r() * 12);
      open.setUTCHours(utcHour, Math.floor(r() * 60), 0, 0);
      if (revenge && lastClose) open.setTime(lastClose.getTime() + (3 + Math.floor(r() * 12)) * 60000);
      const durMin = 10 + Math.floor(r() * 180);
      const close = new Date(open.getTime() + durMin * 60000);
      if (close > now) continue;

      const disciplined: boolean = !revenge && r() < 0.78;
      const riskPct = disciplined ? 0.5 + r() * 0.5 : 0.8 + r() * 1.1;
      const planned = acc.initialBalance * (riskPct / 100);
      const stopPips = sym.s === "XAUUSD" ? 80 + r() * 120 : sym.pip === 1 ? 25 + r() * 60 : 12 + r() * 25;
      const baseLots = Math.max(0.01, Math.round((planned / (stopPips * sym.pipValue)) * 100) / 100);
      // vingança: lote 1,5-2,5× o anterior, limitado a 3× o lote planeado (evita cadeias explosivas)
      const lots =
        revenge && lastLots
          ? Math.max(0.01, Math.round(Math.min(lastLots * (1.5 + r()), baseLots * 3) * 100) / 100)
          : baseLots;
      const risk = Math.round(lots * stopPips * sym.pipValue);
      const winP: number = disciplined ? 0.6 : 0.36;
      const win: boolean = r() < winP;
      const R: number = win ? 0.8 + r() * 1.1 : -(0.8 + r() * 0.25);
      const pnl: number = Math.round(risk * R * 100) / 100;
      const dir = r() < 0.5 ? "buy" : "sell";
      const entry = sym.price * (1 + (r() - 0.5) * 0.02);
      const move = (pnl / (lots * sym.pipValue)) * sym.pip;
      const exit = dir === "buy" ? entry + move : entry - move;
      const dp = sym.pip < 0.01 ? 5 : 2;
      const emotion = disciplined ? 3 + Math.floor(r() * 3) : 1 + Math.floor(r() * 3);
      const tags: string[] = [];
      if (revenge) tags.push("revanche");
      if (!disciplined && !revenge && r() < 0.5) tags.push("FOMO");
      if (disciplined && win) tags.push("plano");

      trades.push({
        id: `t-${++id}`,
        accountId: acc.id,
        symbol: sym.s,
        direction: dir,
        entry: Number(entry.toFixed(dp)),
        exit: Number(exit.toFixed(dp)),
        lots,
        risk,
        pnl,
        openedAt: open.toISOString(),
        closedAt: close.toISOString(),
        setup: SETUPS[Math.floor(r() * SETUPS.length)],
        tags,
        state:
          r() < 0.88
            ? {
                emotion,
                focus: Math.min(5, Math.max(1, emotion + (r() < 0.5 ? 0 : r() < 0.5 ? 1 : -1))),
                confidence: Math.min(5, Math.max(1, emotion + (r() < 0.5 ? 0 : -1))),
                checklistDone: disciplined,
              }
            : undefined,
        source: "demo",
      });
      lastClose = close;
      lastLoss = pnl < 0;
      lastLots = lots;
      lastAcc = acc;
      lastSym = sym;
    }
  }

  // Mentor TRADX: estratégia e conceitos (gerador próprio para não alterar os trades acima).
  // Os conceitos de confirmação aparecem mais nos vencedores, como acontece na prática.
  const rs = rng(77031);
  const CONF: Record<StrategyId, { always: string[]; win: string[]; loss: string[] }> = {
    smc: { always: ["ob", "fvg", "bos", "premium-discount"], win: ["choch", "liquidez", "inducement"], loss: ["poi", "mitigacao"] },
    sd: { always: ["zona-procura", "zona-oferta", "curva-htf"], win: ["fresca", "partida-forte", "pouco-tempo", "rr-oposta"], loss: ["testada"] },
    ict: { always: ["fvg", "pd-array", "ote"], win: ["sweep", "mss", "silver-bullet", "smt"], loss: ["judas", "breaker"] },
  };
  for (const t of trades) {
    const x = rs();
    const sid: StrategyId | null = x < 0.4 ? "smc" : x < 0.65 ? "sd" : x < 0.9 ? "ict" : null;
    if (!sid) continue;
    const win = t.pnl >= 0;
    const pool = CONF[sid];
    const cs = new Set<string>();
    const base = pool.always.filter((c) => !(sid === "sd" && c === (t.direction === "buy" ? "zona-oferta" : "zona-procura")));
    cs.add(base[Math.floor(rs() * base.length)]);
    for (const c of pool.win) if (rs() < (win ? 0.55 : 0.18)) cs.add(c);
    for (const c of pool.loss) if (rs() < (win ? 0.12 : 0.45)) cs.add(c);
    t.strategy = sid;
    t.concepts = [...cs];
  }

  const recent = [...trades].sort((a, b) => b.closedAt.localeCompare(a.closedAt));
  const loss = recent.find((t) => t.pnl < 0);
  const win = recent.find((t) => t.pnl >= 0);
  const journal: JournalEntry[] = [];
  if (loss)
    journal.push({
      id: "j-1",
      tradeId: loss.id,
      createdAt: loss.closedAt,
      transcript: `Entrei em ${loss.symbol} cedo demais, antes da confirmação no M15. Estava ansioso depois da perda anterior e não esperei pelo pullback.`,
      mistake: "Entrada antecipada sem confirmação",
      emotion: 2,
      emotionLabel: "Ansiedade",
      checklistFollowed: false,
      tags: ["entrada antecipada", "ansiedade"],
      lesson: "Esperar o fecho da vela de confirmação antes de entrar.",
      confirmed: true,
    });
  if (win)
    journal.push({
      id: "j-2",
      tradeId: win.id,
      createdAt: win.closedAt,
      transcript: `Trade de manual em ${win.symbol}. Segui a checklist toda, esperei o reteste e deixei correr até ao alvo.`,
      mistake: null,
      emotion: 4,
      emotionLabel: "Calma",
      checklistFollowed: true,
      tags: ["paciência", "plano"],
      lesson: "A paciência no reteste paga.",
      confirmed: true,
    });

  // posições abertas: uma ordem pendente acabada de analisar e uma já acionada
  const ago = (min: number) => new Date(now.getTime() - min * 60000).toISOString();
  const positions: Trade[] = [
    {
      id: "p-1",
      accountId: "acc-prop",
      symbol: "XAUUSD",
      direction: "buy",
      stage: "pendente",
      entry: 2318.4,
      stopLoss: 2309.9,
      takeProfit: 2335.4,
      exit: 0,
      lots: 0.6,
      risk: 510,
      pnl: 0,
      openedAt: ago(25),
      closedAt: ago(25),
      setup: "Pullback",
      strategy: "sd",
      concepts: ["zona-procura", "fresca", "partida-forte"],
      notes: "Ordem limite no reteste da zona de procura do H1.",
      tags: ["plano"],
      state: { emotion: 4, focus: 4, confidence: 4, checklistDone: true },
      source: "demo",
    },
    {
      id: "p-2",
      accountId: "acc-prop",
      symbol: "EURUSD",
      direction: "sell",
      stage: "ativo",
      entry: 1.0862,
      stopLoss: 1.0887,
      takeProfit: 1.0812,
      exit: 0,
      lots: 2,
      risk: 500,
      pnl: 0,
      openedAt: ago(70),
      closedAt: ago(70),
      setup: "Rompimento",
      strategy: "ict",
      concepts: ["sweep", "mss", "fvg"],
      tags: [],
      state: { emotion: 3, focus: 4, confidence: 3, checklistDone: true },
      source: "demo",
    },
  ];

  const checkins: DailyCheckin[] = [];
  return { accounts, trades, positions, journal, plan: DEMO_PLAN, checkins };
}
