// Motor local da Vaelor AI: usado quando não há ANTHROPIC_API_KEY ou a API falha.
// Regras simples e transparentes, sempre honestas com os números.
import type { TraderSnapshot } from "./context";
import { money, num, pct } from "../format.ts";
import { STRATEGIES, normalize, type Strategy } from "../strategies.ts";

export interface Extraction {
  mistake: string | null;
  emotion: number | null;
  emotionLabel: string | null;
  checklistFollowed: boolean | null;
  tags: string[];
  lesson: string | null;
  symbol: string | null;
  result: "Take Profit" | "Loss Trade" | null;
}

const EMOTIONS: { re: RegExp; label: string; score: number }[] = [
  { re: /(raiva|irritad|furios|frustrad)/i, label: "Frustração", score: 1 },
  { re: /(medo|receio|assustad|pânico|panico)/i, label: "Medo", score: 2 },
  { re: /(ansios|ansiedade|nervos|pressa|impacien)/i, label: "Ansiedade", score: 2 },
  { re: /(ganância|ganancia|eufóri|eufori|excesso de confiança)/i, label: "Euforia", score: 2 },
  { re: /(fomo|medo de ficar de fora)/i, label: "FOMO", score: 2 },
  { re: /(cansad|distraíd|distraid|sono)/i, label: "Cansaço", score: 2 },
  { re: /(confiante|segur|tranquil|calm|paciente|paciência|disciplinad|focad)/i, label: "Calma", score: 4 },
];

const MISTAKES: { re: RegExp; label: string; tag: string }[] = [
  { re: /(cedo demais|antecip|sem confirma|não esperei|nao esperei)/i, label: "Entrada antecipada sem confirmação", tag: "entrada antecipada" },
  { re: /(mexi no stop|movi o stop|tirei o stop|sem stop|alarguei o stop)/i, label: "Mexeu no stop durante o trade", tag: "stop" },
  { re: /(vingança|vinganca|recuperar|revanche)/i, label: "Trade de vingança para recuperar perdas", tag: "revanche" },
  { re: /(lote (maior|grande)|aumentei o lote|arrisquei (mais|demais)|overleverag)/i, label: "Risco acima do plano", tag: "risco" },
  { re: /(saí cedo|sai cedo|fechei cedo|cortei o lucro|não deixei correr|nao deixei correr)/i, label: "Saída antecipada, cortou o lucro", tag: "saída antecipada" },
  { re: /(fomo|persegui|corri atrás|corri atras)/i, label: "Perseguiu o preço (FOMO)", tag: "FOMO" },
  { re: /(notícia|noticia|nfp|cpi|fomc)/i, label: "Operou perto de notícia de alto impacto", tag: "notícias" },
  { re: /(overtrad|demasiados trades|muitos trades)/i, label: "Overtrading", tag: "overtrading" },
];

const SYMBOLS = ["XAUUSD", "EURUSD", "GBPUSD", "USDJPY", "NAS100", "US30", "GER40", "BTCUSD", "SPX500"];
const SYMBOL_WORDS: Record<string, string> = { ouro: "XAUUSD", gold: "XAUUSD", nasdaq: "NAS100", "dow": "US30", dax: "GER40", euro: "EURUSD", libra: "GBPUSD", bitcoin: "BTCUSD" };

export function localExtract(transcript: string): Extraction {
  const text = transcript.toLowerCase();
  const emo = EMOTIONS.find((e) => e.re.test(text));
  const mistakes = MISTAKES.filter((m) => m.re.test(text));
  // a negação tem de ser testada primeiro: "não segui a checklist" contém "segui a checklist"
  const followed = /(não|nao) (segui|cumpri|respeitei)|ignorei (a|o)|sem checklist|fora do plano|quebrei/i.test(text)
    ? false
    : /(segui|cumpri|respeitei) (a|o) (checklist|plano)|tudo conforme/i.test(text)
      ? true
      : mistakes.length ? false : null;
  let symbol = SYMBOLS.find((s) => text.includes(s.toLowerCase())) ?? null;
  if (!symbol) for (const [w, s] of Object.entries(SYMBOL_WORDS)) if (text.includes(w)) symbol = s;
  const result = /(stop|perdi|perda|loss|prejuízo|prejuizo)/i.test(text)
    ? "Loss Trade"
    : /(alvo|take profit|ganhei|lucro|tp)/i.test(text) ? "Take Profit" : null;
  const lessonMap: Record<string, string> = {
    "entrada antecipada": "Esperar o fecho da vela de confirmação antes de entrar.",
    stop: "O stop é definido antes da entrada e não se mexe contra o plano.",
    revanche: "Depois de uma perda, pausa obrigatória de 30 minutos.",
    risco: "Calcular o lote pelo risco do plano antes de cada entrada.",
    "saída antecipada": "Deixar o trade chegar ao alvo ou ao stop definidos.",
    FOMO: "Se o preço já saiu da zona, o trade já passou.",
    "notícias": "Verificar o calendário económico e evitar 15 min antes/depois.",
    overtrading: "Respeitar o número máximo de trades por dia.",
  };
  return {
    mistake: mistakes[0]?.label ?? null,
    emotion: emo?.score ?? null,
    emotionLabel: emo?.label ?? null,
    checklistFollowed: followed,
    tags: [...new Set([...mistakes.map((m) => m.tag), ...(emo ? [emo.label.toLowerCase()] : [])])],
    lesson: mistakes[0] ? lessonMap[mistakes[0].tag] : followed ? "Manter o processo: a execução seguiu o plano." : null,
    symbol,
    result,
  };
}

export function localInsight(s: TraderSnapshot): string {
  const k = s.kpis30;
  if (k.trades === 0)
    return "Ainda não há trades nos últimos 30 dias. Regista ou importa operações para a Vaelor AI analisar o teu comportamento.";
  const lines: string[] = [];
  lines.push(
    `**Resumo de 30 dias:** ${k.trades} trades, win rate ${pct(k.winRate, 0)}, profit factor ${k.profitFactor === null ? "∞" : num(k.profitFactor)}, resultado ${money(k.netPnl, "USD", { sign: true })}. Vaelor Score **${s.score.score}** (${s.score.label}).`,
  );
  const w = s.whatIf;
  if (w.brokenCount > 0)
    lines.push(
      `**A verdade sobre o plano:** os ${w.brokenCount} trades fora do plano deram ${money(w.brokenPnl, "USD", { sign: true })} (win rate ${pct(w.brokenWinRate, 0)}). Só com os trades dentro do plano terias ${money(w.planOnly, "USD", { sign: true })}.`,
    );
  const worstSym = [...s.bySymbol].sort((a, b) => a.pnl - b.pnl)[0];
  if (worstSym && worstSym.pnl < 0)
    lines.push(`**Ativo que mais custa:** ${worstSym.key} (${money(worstSym.pnl, "USD", { sign: true })} em ${worstSym.trades} trades).`);
  const worstSes = [...s.bySession].sort((a, b) => a.pnl - b.pnl)[0];
  if (worstSes && worstSes.pnl < 0) lines.push(`**Sessão mais fraca:** ${worstSes.key} (${money(worstSes.pnl, "USD", { sign: true })}).`);
  if (s.tilt.length)
    lines.push(`**Tilt Radar:** ${s.tilt.length} sinal(is) de trading emocional. Exemplo: ${s.tilt[0].description}.`);
  const failed = s.byChecklist.find((b) => b.key === "Checklist falhada");
  const ok = s.byChecklist.find((b) => b.key === "Checklist cumprida");
  if (failed && ok)
    lines.push(`**Checklist:** cumprida ${pct(ok.winRate, 0)} de acerto vs. falhada ${pct(failed.winRate, 0)}.`);
  const hot = s.prop.find((p) => p.level !== "ok");
  if (hot) lines.push(`**Prop firm:** ${hot.account} em nível "${hot.level}" — reduz o risco hoje.`);
  lines.push(
    `**Ação para esta semana:** ${
      w.brokenCount > w.cleanCount / 2
        ? "só entra com a checklist completa; se faltar um item, não há trade."
        : s.tilt.length
          ? "depois de uma perda, pausa de 30 minutos antes da próxima entrada."
          : "mantém o processo e reduz o tamanho no ativo que mais custa."
    }`,
  );
  return lines.join("\n\n");
}

// ───────── Mentor TRADX (SMC / S&D / ICT) sem API ─────────

const rTxt = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(2)}R`;
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const has = (text: string, w: string) => new RegExp(`(^|[^a-z0-9])${escapeRe(w)}($|[^a-z0-9])`).test(text);
const NL = "\n";

function strategyIn(q: string): Strategy | undefined {
  return STRATEGIES.find((st) => [st.short.toLowerCase(), ...st.keywords].some((k) => has(q, normalize(k))));
}

/** Respostas de mentor a partir da base de conhecimento + estatísticas do trader. null = não é pergunta de mentor. */
export function mentorAnswer(question: string, s: TraderSnapshot): string | null {
  const q = normalize(question);
  const stats = s.strategies ?? [];
  const st = strategyIn(q);

  // "que estratégia funciona melhor para mim?"
  if (/estrategia/.test(q) && /(melhor|funciona|compar|qual)/.test(q) && !st) {
    if (!stats.length)
      return "Ainda não tens trades marcados com estratégia. Ao registar um trade, escolhe **SMC**, **S&D** ou **ICT** e marca os conceitos — depois de ~5 trades por estratégia, comparo-as com os teus números.";
    const rows = [...stats]
      .sort((a, b) => b.expR - a.expR)
      .map((x) => `- **${x.short}**: ${x.trades} trades, acerto ${pct(x.winRate, 0)}, expectativa ${rTxt(x.expR)}, resultado ${money(x.pnl, "USD", { sign: true })}`);
    const ins = (s.strategyInsights ?? []).slice(0, 3).map((i) => `- ${i.title}: ${i.body}`);
    return [`**As tuas estratégias (90 dias):**`, "", ...rows, ...(ins.length ? ["", "**O que os dados dizem:**", ...ins] : [])].join(NL);
  }

  // conceito concreto (FVG, order block, CHoCH, kill zone…): o alias mais longo ganha
  let hit: { st: Strategy; c: Strategy["concepts"][number]; len: number } | null = null;
  for (const x of st ? [st, ...STRATEGIES.filter((y) => y !== st)] : STRATEGIES)
    for (const c of x.concepts)
      for (const a of [c.label, ...c.aliases]) {
        const n = normalize(a);
        if (n.length >= 2 && has(q, n) && (!hit || n.length > hit.len)) hit = { st: x, c, len: n.length };
      }
  const asksReview = /(reve|rever|meus trades|minhas|como estou|onde estou a errar|analisa)/.test(q);

  if (hit && !asksReview) {
    const h = hit;
    const mine = stats.find((x) => x.id === h.st.id)?.concepts.find((c) => c.id === h.c.id);
    return [
      `**${h.c.label}** (${h.st.short}) — ${h.c.short}`,
      "",
      `**Na prática:** ${h.c.howTo}`,
      ...(mine ? ["", `**Nos teus trades:** ${mine.trades} trades com ${h.c.label}, acerto ${pct(mine.winRate, 0)}, ${rTxt(mine.expR)} por trade.`] : []),
      "",
      `_Primeiro passo do modelo ${h.st.short}: ${h.st.entryModel[0]}_`,
    ].join(NL);
  }

  if (st) {
    const mine = stats.find((x) => x.id === st.id);
    if (asksReview) {
      if (!mine) return `Ainda não tens trades ${st.short} marcados. Escolhe ${st.short} em "Estratégia" ao registar trades para eu os poder rever.`;
      const ranked = mine.concepts.filter((c) => c.trades >= 3).sort((a, b) => b.expR - a.expR);
      const ins = (s.strategyInsights ?? []).filter((i) => i.title.includes(st.short)).map((i) => `- ${i.title}: ${i.body}`);
      return [
        `**Revisão ${st.short}:** ${mine.trades} trades, acerto ${pct(mine.winRate, 0)}, expectativa ${rTxt(mine.expR)}, checklist cumprida em ${pct(mine.checklistRate, 0)}.`,
        ...(ranked.length
          ? ["", `- Melhor conceito: **${ranked[0].label}** (${rTxt(ranked[0].expR)}, ${ranked[0].trades} trades)`, `- Mais fraco: **${ranked[ranked.length - 1].label}** (${rTxt(ranked[ranked.length - 1].expR)})`]
          : []),
        ...(ins.length ? ["", ...ins] : []),
        "",
        `**Ação:** usa a checklist ${st.short} do Mentor como checklist do plano e não entres sem os ${st.checklist.length} pontos.`,
      ].join(NL);
    }
    if (/(modelo|como|explica|playbook|passo|entrada|checklist|o que e)/.test(q))
      return [
        `**${st.name}** — ${st.summary}`,
        "",
        "**Modelo de entrada:**",
        ...st.entryModel.map((x, i) => `${i + 1}. ${x}`),
        "",
        "**Checklist:**",
        ...st.checklist.map((x) => `- ${x}`),
        "",
        `**Erro mais comum:** ${st.mistakes[0]}`,
      ].join(NL);
  }
  return null;
}

export function localChat(question: string, s: TraderSnapshot): string {
  const mentor = mentorAnswer(question, s);
  if (mentor) return mentor;
  const q = question.toLowerCase();
  if (/(score|vaelor)/.test(q)) {
    const sc = s.score;
    return `O teu Vaelor Score é **${sc.score}** (${sc.label}).\n\n- Desempenho: ${sc.D}\n- Disciplina: ${sc.S}\n- Gestão de risco: ${sc.R}\n- Psicologia: ${sc.P}\n\nO componente mais fraco é **${
      [["Desempenho", sc.D], ["Disciplina", sc.S], ["Gestão de risco", sc.R], ["Psicologia", sc.P]].sort((a, b) => Number(a[1]) - Number(b[1]))[0][0]
    }** — é aí que está o maior ganho.`;
  }
  if (/(ativo|par|símbolo|simbolo|melhor|pior)/.test(q)) {
    const rows = s.bySymbol.map((b) => `- ${b.key}: ${money(b.pnl, "USD", { sign: true })}, ${b.trades} trades, acerto ${pct(b.winRate, 0)}`).join("\n");
    return `Resultado por ativo (30 dias):\n\n${rows}`;
  }
  if (/(sess|hor)/.test(q)) {
    const rows = s.bySession.map((b) => `- ${b.key}: ${money(b.pnl, "USD", { sign: true })}, acerto ${pct(b.winRate, 0)}`).join("\n");
    return `Resultado por sessão (30 dias):\n\n${rows}`;
  }
  if (/(tilt|emo|vingan|revanche|psico)/.test(q)) {
    return s.tilt.length
      ? `Detetei ${s.tilt.length} sinal(is) de tilt:\n\n${s.tilt.slice(0, 5).map((t) => `- ${t.description}`).join("\n")}\n\nRegra sugerida: pausa de 30 min depois de cada Loss Trade.`
      : "Não detetei sinais de trading de vingança nos últimos 30 dias. Bom trabalho.";
  }
  return localInsight(s) + "\n\n_Motor local ativo — configura a ANTHROPIC_API_KEY para respostas completas da Vaelor AI._";
}
