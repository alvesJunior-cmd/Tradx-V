/**
 * Gerador de insights do Mentor TRADX: cruza os trades fechados com a base de
 * conhecimento (SMC, Supply & Demand, ICT) e devolve frases concretas e honestas.
 * Sem React/DOM: usado no browser, na Vaelor AI e nos testes.
 */
import { kpis, rMultiple } from "./metrics.ts";
import { STRATEGIES, STRATEGY_BY_ID, conceptLabel, conceptsOf, killZoneOf, strategyOf, type StrategyId } from "./strategies.ts";
import type { Trade } from "./types";

export interface ConceptStat {
  id: string;
  label: string;
  trades: number;
  winRate: number;
  expR: number;
  pnl: number;
}

export interface StrategyStat {
  id: StrategyId;
  name: string;
  short: string;
  trades: number;
  winRate: number;
  expR: number;
  pnl: number;
  checklistRate: number;
  concepts: ConceptStat[];
}

export interface StrategyInsight {
  id: string;
  strategy: StrategyId | null;
  tone: "forte" | "fraco" | "dica";
  title: string;
  body: string;
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const pctTxt = (v: number) => `${Math.round(v * 100)}%`;
const rTxt = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(2).replace(".", ",")}R`;

function stat(list: Trade[]) {
  const k = kpis(list);
  const withR = list.filter((t) => t.risk > 0);
  return {
    trades: list.length,
    winRate: k.winRate,
    expR: withR.length ? r2(withR.reduce((s, t) => s + rMultiple(t), 0) / withR.length) : 0,
    pnl: k.netPnl,
  };
}

/** Desempenho por estratégia e por conceito (trades fechados). */
export function strategyStats(trades: Trade[]): StrategyStat[] {
  const by = new Map<StrategyId, Trade[]>();
  for (const t of trades) {
    const s = strategyOf(t);
    if (!s) continue;
    const g = by.get(s);
    if (g) g.push(t);
    else by.set(s, [t]);
  }
  return STRATEGIES.filter((s) => by.has(s.id)).map((s) => {
    const list = by.get(s.id)!;
    const perConcept = new Map<string, Trade[]>();
    for (const t of list)
      for (const c of conceptsOf(t)) {
        const g = perConcept.get(c);
        if (g) g.push(t);
        else perConcept.set(c, [t]);
      }
    return {
      id: s.id,
      name: s.name,
      short: s.short,
      ...stat(list),
      checklistRate: list.filter((t) => t.state?.checklistDone).length / list.length,
      concepts: [...perConcept.entries()]
        .map(([id, l]) => ({ id, label: conceptLabel(s.id, id), ...stat(l) }))
        .sort((a, b) => b.trades - a.trades),
    };
  });
}

const MIN = 5; // amostra mínima para afirmar alguma coisa

/** Insights ordenados por relevância. Nunca afirma nada com menos de MIN trades. */
export function strategyInsights(trades: Trade[]): StrategyInsight[] {
  const out: StrategyInsight[] = [];
  const stats = strategyStats(trades);
  const tagged = stats.reduce((s, x) => s + x.trades, 0);

  if (trades.length >= MIN && tagged / trades.length < 0.5)
    out.push({
      id: "sem-estrategia",
      strategy: null,
      tone: "dica",
      title: `${pctTxt(1 - tagged / trades.length)} dos trades sem estratégia`,
      body: "Marca a estratégia (SMC, S&D ou ICT) e os conceitos ao registar o trade. Sem isso o mentor não consegue dizer o que funciona para ti.",
    });

  // estratégia mais forte vs. mais fraca
  const solid = stats.filter((s) => s.trades >= MIN);
  if (solid.length >= 2) {
    const sorted = [...solid].sort((a, b) => b.expR - a.expR);
    const best = sorted[0];
    const worst = sorted[sorted.length - 1];
    if (best.expR - worst.expR >= 0.2)
      out.push({
        id: "melhor-estrategia",
        strategy: best.id,
        tone: "forte",
        title: `${best.short} é a tua melhor estratégia`,
        body: `${best.short}: ${rTxt(best.expR)} por trade e ${pctTxt(best.winRate)} de acerto em ${best.trades} trades. ${worst.short}: ${rTxt(worst.expR)} em ${worst.trades} trades. Considera concentrar o risco em ${best.short} até ${worst.short} melhorar.`,
      });
  }

  for (const s of solid) {
    if (s.expR < 0)
      out.push({
        id: `negativa-${s.id}`,
        strategy: s.id,
        tone: "fraco",
        title: `${s.short} está a perder dinheiro`,
        body: `${s.trades} trades com expectativa de ${rTxt(s.expR)} e ${pctTxt(s.winRate)} de acerto. Revê o modelo de entrada do playbook e reduz o lote até a expectativa voltar a positiva.`,
      });

    // conceito que mais ajuda / mais custa dentro da estratégia
    const cs = s.concepts.filter((c) => c.trades >= MIN);
    if (cs.length) {
      const best = [...cs].sort((a, b) => b.expR - a.expR)[0];
      const worst = [...cs].sort((a, b) => a.expR - b.expR)[0];
      if (best.expR > s.expR + 0.15)
        out.push({
          id: `conceito-forte-${s.id}-${best.id}`,
          strategy: s.id,
          tone: "forte",
          title: `${s.short}: ${best.label} é o teu melhor gatilho`,
          body: `Trades com ${best.label}: ${rTxt(best.expR)} e ${pctTxt(best.winRate)} de acerto (${best.trades} trades), contra ${rTxt(s.expR)} na média de ${s.short}. Torna-o obrigatório na checklist.`,
        });
      if (worst.id !== best.id && worst.expR < s.expR - 0.15)
        out.push(
          worst.expR < 0
            ? {
                id: `conceito-fraco-${s.id}-${worst.id}`,
                strategy: s.id,
                tone: "fraco",
                title: `${s.short}: ${worst.label} não está a funcionar`,
                body: `Com ${worst.label}: ${rTxt(worst.expR)} em ${worst.trades} trades (${pctTxt(worst.winRate)} de acerto). Revê no playbook como o confirmar antes de entrar.`,
              }
            : {
                // positivo mas abaixo da média: não é alarme, é onde há margem
                id: `conceito-fraco-${s.id}-${worst.id}`,
                strategy: s.id,
                tone: "dica",
                title: `${s.short}: ${worst.label} rende abaixo da média`,
                body: `Com ${worst.label}: ${rTxt(worst.expR)} em ${worst.trades} trades, contra ${rTxt(s.expR)} na média de ${s.short}. Ainda é positivo; vê se lhe falta uma confluência.`,
              },
        );
    }

    // confluência: 2+ conceitos vs. 1
    const list = trades.filter((t) => strategyOf(t) === s.id);
    const multi = list.filter((t) => conceptsOf(t).length >= 2);
    const single = list.filter((t) => conceptsOf(t).length === 1);
    if (multi.length >= MIN && single.length >= MIN) {
      const m = stat(multi);
      const o = stat(single);
      if (Math.abs(m.winRate - o.winRate) >= 0.1)
        out.push({
          id: `confluencia-${s.id}`,
          strategy: s.id,
          tone: m.winRate > o.winRate ? "forte" : "dica",
          title: m.winRate > o.winRate ? `${s.short}: a confluência paga` : `${s.short}: mais conceitos não está a ajudar`,
          body: `Com 2+ conceitos: ${pctTxt(m.winRate)} de acerto (${m.trades} trades). Com 1 só: ${pctTxt(o.winRate)} (${o.trades}). ${m.winRate > o.winRate ? "Exige pelo menos duas confluências antes de entrar." : "Simplifica: escolhe o gatilho que funciona e executa-o bem."}`,
        });
    }
  }

  // ICT: dentro vs. fora das Kill Zones (pela hora real de abertura)
  const ict = trades.filter((t) => strategyOf(t) === "ict");
  const inKz = ict.filter((t) => killZoneOf(t.openedAt));
  const outKz = ict.filter((t) => !killZoneOf(t.openedAt));
  const kzA = inKz.length >= MIN ? stat(inKz) : null;
  const kzB = outKz.length >= MIN ? stat(outKz) : null;
  // só afirma se a diferença for relevante (≥ 0,15R); abaixo disso é ruído
  if (kzA && kzB && Math.abs(kzA.expR - kzB.expR) >= 0.15) {
    const a = kzA;
    const b = kzB;
    out.push({
      id: "ict-kill-zone",
      strategy: "ict",
      tone: a.expR >= b.expR ? "forte" : "fraco",
      title: a.expR >= b.expR ? "ICT funciona nas Kill Zones" : "Fora das Kill Zones estás melhor (atípico)",
      body: `Dentro das Kill Zones: ${rTxt(a.expR)} e ${pctTxt(a.winRate)} de acerto (${a.trades} trades). Fora: ${rTxt(b.expR)} e ${pctTxt(b.winRate)} (${b.trades}). ${a.expR >= b.expR ? "Regra sugerida: modelo ICT só entre 02–05 e 07–10 (hora de Nova Iorque)." : "Revê se estás a marcar a hora de abertura corretamente."}`,
    });
  }

  // S&D: zona fresca vs. testada
  const sd = trades.filter((t) => strategyOf(t) === "sd");
  const fresh = sd.filter((t) => conceptsOf(t).includes("fresca"));
  const tested = sd.filter((t) => conceptsOf(t).includes("testada"));
  if (fresh.length >= MIN && tested.length >= 3) {
    const a = stat(fresh);
    const b = stat(tested);
    out.push({
      id: "sd-fresca",
      strategy: "sd",
      tone: a.expR >= b.expR ? "forte" : "dica",
      title: a.expR >= b.expR ? "Zonas frescas rendem mais" : "Zonas testadas a render mais que frescas",
      body: `Frescas: ${rTxt(a.expR)} (${a.trades} trades). Testadas: ${rTxt(b.expR)} (${b.trades}). ${a.expR >= b.expR ? "Opera só o primeiro toque." : "Confirma se estás a classificar bem as zonas."}`,
    });
  }

  // checklist por estratégia
  for (const s of solid)
    if (s.checklistRate < 0.6)
      out.push({
        id: `checklist-${s.id}`,
        strategy: s.id,
        tone: "dica",
        title: `${s.short}: checklist cumprida em só ${pctTxt(s.checklistRate)} dos trades`,
        body: `Usa a checklist ${s.short} do playbook (${STRATEGY_BY_ID[s.id].checklist.length} pontos) como checklist do plano. Sem processo repetível, as estatísticas não te ensinam nada.`,
      });

  const order = { fraco: 0, forte: 1, dica: 2 } as const;
  return out.sort((a, b) => order[a.tone] - order[b.tone]);
}
