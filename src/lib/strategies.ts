/**
 * Base de conhecimento do Mentor TRADX: SMC, Supply & Demand e ICT.
 *
 * Conteúdo educativo (conceitos, modelo de entrada, checklist, erros comuns) usado:
 *  - na página Mentor (playbooks),
 *  - no formulário de trade (estratégia e conceitos de cada operação),
 *  - no gerador de insights (desempenho por estratégia/conceito),
 *  - na Vaelor AI (prompt do Claude e motor local).
 *
 * Sem imports de runtime: corre em `node --test`, no browser e no servidor.
 * Não é aconselhamento financeiro: descreve métodos, não dá sinais.
 */
import type { Trade } from "./types";

export type StrategyId = "smc" | "sd" | "ict";

export interface Concept {
  id: string;
  label: string;
  /** Definição curta (1-2 frases) para chips e glossário. */
  short: string;
  /** Como usar na prática / o que confirmar. */
  howTo: string;
  /** Palavras que identificam o conceito em setup, tags e notas (sem acentos, minúsculas). */
  aliases: string[];
}

export interface Strategy {
  id: StrategyId;
  name: string;
  short: string;
  tagline: string;
  summary: string;
  concepts: Concept[];
  entryModel: string[];
  checklist: string[];
  invalidation: string[];
  mistakes: string[];
  /** Palavras que identificam a estratégia em setup/tags/notas. */
  keywords: string[];
}

export const STRATEGIES: Strategy[] = [
  {
    id: "smc",
    name: "Smart Money Concepts",
    short: "SMC",
    tagline: "Estrutura, liquidez e zonas institucionais",
    summary:
      "Lê o mercado pela estrutura (topos e fundos), pela liquidez acumulada e pelas zonas onde o dinheiro institucional deixou ordens (order blocks e imbalances). A entrada procura-se num POI em zona de discount (compras) ou premium (vendas), depois de a liquidez ser tomada e a estrutura confirmar.",
    keywords: ["smc", "smart money"],
    concepts: [
      { id: "bos", label: "BOS", short: "Break of Structure: fecho de vela para lá do último topo (alta) ou fundo (baixa), a favor da tendência.", howTo: "Usa o fecho do corpo, não o pavio. BOS confirma a continuação; o pullback seguinte é onde procuras o POI.", aliases: ["bos", "break of structure", "quebra de estrutura"] },
      { id: "choch", label: "CHoCH", short: "Change of Character: primeiro rompimento de estrutura contra a tendência; aviso de possível reversão.", howTo: "No timeframe de entrada, espera o CHoCH depois de o preço chegar ao POI do timeframe superior. Sem CHoCH, não há confirmação.", aliases: ["choch", "change of character", "mudanca de caracter"] },
      { id: "ob", label: "Order Block", short: "Última vela contrária antes do movimento impulsivo que rompeu estrutura.", howTo: "Válido se causou BOS/CHoCH, deixou imbalance e ainda não foi mitigado. Entrada no corpo ou nos 50% do OB, stop além do pavio.", aliases: ["order block", "orderblock", "bloco de ordens", "ob"] },
      { id: "fvg", label: "FVG / Imbalance", short: "Fair Value Gap: espaço entre o pavio da 1.ª e da 3.ª vela de um movimento impulsivo.", howTo: "O preço tende a voltar para reequilibrar. Um OB com FVG por cima/baixo tem mais força. Trata o FVG como zona, não como linha.", aliases: ["fvg", "fair value gap", "imbalance", "imbalanco", "ineficiencia"] },
      { id: "liquidez", label: "Liquidez (EQH/EQL)", short: "Topos/fundos iguais e extremos óbvios onde se acumulam stops.", howTo: "Antes de entrar, pergunta onde está a liquidez. A entrada de maior probabilidade vem DEPOIS de a liquidez ser tomada, não antes.", aliases: ["liquidez", "liquidity", "eqh", "eql", "equal highs", "equal lows", "stop hunt", "sweep"] },
      { id: "inducement", label: "Inducement (IDM)", short: "Pequena liquidez interna antes do POI que 'induz' entradas antecipadas.", howTo: "Se o IDM ainda não foi tomado, o POI à frente dele é mais fraco: espera a varredura do IDM.", aliases: ["inducement", "idm"] },
      { id: "premium-discount", label: "Premium / Discount", short: "Acima dos 50% da perna é premium (vender); abaixo é discount (comprar).", howTo: "Traça a perna que fez o BOS. Compras só em discount, vendas só em premium.", aliases: ["premium", "discount", "equilibrio", "50%"] },
      { id: "poi", label: "POI", short: "Point of Interest: zona (OB/FVG) onde procuras a entrada.", howTo: "Escolhe o POI que tomou liquidez e originou o BOS. Menos POIs, melhor qualidade.", aliases: ["poi", "point of interest"] },
      { id: "mitigacao", label: "Mitigação", short: "Regresso do preço ao OB para preencher ordens deixadas.", howTo: "Um OB já mitigado perde força; prefere zonas frescas.", aliases: ["mitigacao", "mitigation", "mitigado"] },
    ],
    entryModel: [
      "Timeframe superior (H4/H1): define a tendência pela estrutura (BOS) e marca a perna atual.",
      "Marca premium/discount e o POI (OB com FVG) do lado certo da perna.",
      "Identifica a liquidez (EQH/EQL, inducement) antes do POI e espera que seja tomada.",
      "Timeframe de entrada (M15/M5): espera CHoCH dentro do POI.",
      "Entra no OB/FVG que causou o CHoCH; stop além do extremo; alvo na liquidez oposta.",
    ],
    checklist: [
      "Tendência do H4/H1 definida pela estrutura (BOS)",
      "POI em discount (compra) ou premium (venda)",
      "Liquidez tomada antes do POI (sweep / inducement)",
      "CHoCH confirmado no timeframe de entrada",
      "Stop além do extremo e R:R ≥ 1:2 até à liquidez oposta",
    ],
    invalidation: [
      "Fecho de corpo além do OB (o POI falhou).",
      "CHoCH contra a ideia no timeframe superior.",
      "Entrada no meio da perna (equilíbrio) sem POI claro.",
    ],
    mistakes: [
      "Ver order blocks em todo o lado: todo o OB válido rompeu estrutura e deixou imbalance.",
      "Entrar no POI antes de a liquidez ser tomada.",
      "Confundir pavio com fecho na leitura de BOS/CHoCH.",
      "Comprar em premium porque 'há um OB'.",
    ],
  },
  {
    id: "sd",
    name: "Supply & Demand",
    short: "S&D",
    tagline: "Zonas de oferta e procura onde o preço partiu com força",
    summary:
      "Procura bases de preço de onde o mercado partiu com força (desequilíbrio entre compradores e vendedores). Zonas frescas, com pouco tempo na base e partida forte, são as de maior probabilidade. A localização na curva do timeframe superior decide o lado: procura no fundo da curva, oferta no topo.",
    keywords: ["supply", "demand", "oferta", "procura", "s&d", "sd", "rbr", "dbd", "rbd", "dbr"],
    concepts: [
      { id: "zona-procura", label: "Zona de procura", short: "Base antes de uma subida forte (Drop-Base-Rally ou Rally-Base-Rally).", howTo: "Linha proximal no corpo mais alto da base, distal no pavio mais baixo. Entrada na proximal, stop abaixo da distal.", aliases: ["demand", "zona de procura", "procura", "dbr", "rbr", "drop base rally", "rally base rally"] },
      { id: "zona-oferta", label: "Zona de oferta", short: "Base antes de uma queda forte (Rally-Base-Drop ou Drop-Base-Drop).", howTo: "Proximal no corpo mais baixo da base, distal no pavio mais alto. Entrada na proximal, stop acima da distal.", aliases: ["supply", "zona de oferta", "oferta", "rbd", "dbd", "rally base drop", "drop base drop"] },
      { id: "fresca", label: "Zona fresca", short: "Zona ainda não testada desde que se formou.", howTo: "O primeiro toque tem a maior probabilidade; cada teste consome ordens.", aliases: ["fresca", "fresh", "nao testada", "primeiro toque"] },
      { id: "testada", label: "Zona testada", short: "Zona já tocada uma ou mais vezes.", howTo: "Reduz a confiança e o tamanho; a 3.ª vez costuma romper.", aliases: ["testada", "tested", "segundo toque", "retestada"] },
      { id: "partida-forte", label: "Partida forte", short: "Velas largas e rápidas a sair da base (departure).", howTo: "Quanto mais forte e rápida a saída, maior o desequilíbrio deixado na zona.", aliases: ["partida forte", "departure", "saida forte", "explosiva"] },
      { id: "pouco-tempo", label: "Pouco tempo na base", short: "Base com 1 a 3 velas.", howTo: "Muitas velas na base = equilíbrio, não desequilíbrio. Prefere bases curtas.", aliases: ["pouco tempo", "base curta", "time at level"] },
      { id: "curva-htf", label: "Curva do TF superior", short: "Localização do preço na curva do timeframe superior (baixo, meio, alto).", howTo: "Compras na parte baixa da curva, vendas na parte alta; no meio, só com tendência clara.", aliases: ["curva", "htf curve", "curva htf"] },
      { id: "rr-oposta", label: "R:R até à zona oposta", short: "Espaço até à zona oposta mais próxima.", howTo: "Se a zona oposta está a menos de 2R, o trade não tem espaço: passa.", aliases: ["zona oposta", "opposing zone", "rr"] },
    ],
    entryModel: [
      "Timeframe superior (D1/H4): localiza o preço na curva e define a tendência.",
      "Marca a zona (procura no fundo da curva, oferta no topo) com proximal e distal.",
      "Valida a qualidade: fresca, partida forte, 1-3 velas na base.",
      "Confirma que a zona oposta dá pelo menos 2R de espaço.",
      "Ordem limite na proximal, stop além da distal, alvo antes da zona oposta.",
    ],
    checklist: [
      "Preço no lado certo da curva do timeframe superior",
      "Zona fresca (primeiro toque)",
      "Partida forte e 1-3 velas na base",
      "Zona oposta a ≥ 2R",
      "Ordem na proximal e stop além da distal definidos antes",
    ],
    invalidation: [
      "Fecho de corpo além da distal.",
      "Zona já testada várias vezes.",
      "Chegada à zona com velas muito fortes contra (momentum).",
    ],
    mistakes: [
      "Marcar zonas largas demais: o stop fica enorme e o R:R morre.",
      "Operar zonas no meio da curva sem tendência.",
      "Ignorar a zona oposta e pôr alvo para lá dela.",
      "Reentrar em zonas já gastas.",
    ],
  },
  {
    id: "ict",
    name: "ICT (Inner Circle Trader)",
    short: "ICT",
    tagline: "Tempo, liquidez e deslocamento nas Kill Zones",
    summary:
      "Combina o QUANDO (Kill Zones de Londres e Nova Iorque, Silver Bullet) com o ONDE (PD arrays: FVG, order blocks, breakers em premium/discount). O modelo clássico: varrimento de liquidez → MSS com deslocamento → entrada no FVG/OTE criado pelo deslocamento, com alvo na liquidez oposta.",
    keywords: ["ict", "inner circle", "silver bullet", "kill zone", "killzone", "ote", "judas", "power of 3", "amd"],
    concepts: [
      { id: "kill-zone", label: "Kill Zone", short: "Janela de maior volume: Londres 02:00–05:00 e Nova Iorque 07:00–10:00 (hora de Nova Iorque).", howTo: "Opera o modelo só dentro da Kill Zone. Fora dela, a probabilidade cai.", aliases: ["kill zone", "killzone", "kz"] },
      { id: "silver-bullet", label: "Silver Bullet", short: "Janelas de 1 hora (03–04, 10–11, 14–15 em Nova Iorque) para entradas num FVG.", howTo: "Dentro da janela: procura o FVG criado depois de um varrimento, a favor do fluxo do dia.", aliases: ["silver bullet"] },
      { id: "sweep", label: "Liquidity sweep", short: "Varrimento de um topo/fundo anterior (stops) antes do movimento real.", howTo: "O sweep é o gatilho, não a entrada: espera o MSS a seguir.", aliases: ["sweep", "varrimento", "stop hunt", "liquidity grab", "raid"] },
      { id: "mss", label: "MSS + deslocamento", short: "Market Structure Shift com velas de deslocamento que deixam FVG.", howTo: "Sem deslocamento (velas largas, FVG) não há MSS válido.", aliases: ["mss", "market structure shift", "displacement", "deslocamento"] },
      { id: "fvg", label: "FVG", short: "Fair Value Gap deixado pelo deslocamento; a entrada típica do modelo.", howTo: "Entrada no início ou no meio (consequent encroachment) do FVG.", aliases: ["fvg", "fair value gap", "imbalance", "ce", "consequent encroachment"] },
      { id: "ote", label: "OTE (62–79%)", short: "Optimal Trade Entry: retração de Fibonacci entre 62% e 79% da perna de deslocamento.", howTo: "Junta OTE com FVG/OB para uma zona de entrada mais precisa.", aliases: ["ote", "optimal trade entry", "fib", "fibonacci", "0.705", "70.5"] },
      { id: "pd-array", label: "PD Array", short: "Premium/Discount arrays: FVG, OB, breaker, liquidez, organizados por premium e discount.", howTo: "Compra em PD arrays de discount, vende em premium, sempre a favor do viés diário.", aliases: ["pd array", "pd arrays", "premium discount"] },
      { id: "judas", label: "Judas Swing", short: "Movimento falso no início da sessão contra a direção real do dia.", howTo: "Em Londres/NY, o primeiro movimento costuma ser a armadilha; espera o sweep e o MSS.", aliases: ["judas", "judas swing"] },
      { id: "po3", label: "Power of 3 (AMD)", short: "Acumulação, Manipulação e Distribuição no candle diário.", howTo: "Compra na manipulação abaixo da abertura num dia de alta (e o inverso).", aliases: ["power of 3", "po3", "amd", "acumulacao manipulacao distribuicao"] },
      { id: "smt", label: "SMT divergence", short: "Divergência entre ativos correlacionados (ex.: EURUSD vs GBPUSD, NAS100 vs US30).", howTo: "Um faz novo fundo e o outro não: sinal de força escondida no ponto de sweep.", aliases: ["smt", "smt divergence"] },
      { id: "breaker", label: "Breaker block", short: "Order block que falhou e passa a funcionar como zona contrária.", howTo: "Depois do MSS, o OB rompido torna-se suporte/resistência para a entrada.", aliases: ["breaker", "breaker block"] },
    ],
    entryModel: [
      "Viés diário: para onde vai o candle diário (liquidez alvo, PD arrays do D1/H4)?",
      "Espera a Kill Zone (Londres ou Nova Iorque) ou a janela Silver Bullet.",
      "Varrimento de liquidez (topo/fundo da Ásia ou do dia anterior) contra o viés.",
      "MSS com deslocamento no M5/M15, a deixar um FVG.",
      "Entrada no FVG/OTE; stop além do extremo do sweep; alvo na liquidez oposta.",
    ],
    checklist: [
      "Viés diário definido (liquidez alvo identificada)",
      "Entrada dentro de uma Kill Zone ou Silver Bullet",
      "Varrimento de liquidez antes da entrada",
      "MSS com deslocamento e FVG",
      "Entrada no FVG/OTE com stop além do sweep e R:R ≥ 1:2",
    ],
    invalidation: [
      "Fecho do corpo além do extremo do sweep.",
      "FVG de entrada totalmente preenchido e rompido com força.",
      "Fora da Kill Zone sem deslocamento claro.",
    ],
    mistakes: [
      "Entrar no sweep sem esperar o MSS.",
      "Operar fora das Kill Zones por aborrecimento.",
      "Contrariar o viés diário por causa de um FVG no M1.",
      "Juntar conceitos demais e nunca executar (paralisia).",
    ],
  },
];

export const STRATEGY_BY_ID: Record<StrategyId, Strategy> = Object.fromEntries(STRATEGIES.map((s) => [s.id, s])) as Record<StrategyId, Strategy>;

// ───────── Deteção em trades ─────────

/** minúsculas e sem acentos, para comparar com os aliases */
export const normalize = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const hasWord = (text: string, word: string) =>
  new RegExp(`(^|[^a-z0-9])${escape(word)}($|[^a-z0-9])`).test(text);

const textOf = (t: Pick<Trade, "setup" | "tags" | "notes">) =>
  normalize([t.setup ?? "", ...(t.tags ?? []), t.notes ?? ""].join(" | "));

/** Estratégia do trade: a escolhida no formulário ou deduzida de setup/tags/notas. */
export function strategyOf(t: Pick<Trade, "strategy" | "setup" | "tags" | "notes">): StrategyId | null {
  if (t.strategy) return t.strategy;
  const text = textOf(t);
  if (!text.trim()) return null;
  for (const s of STRATEGIES) if (s.keywords.some((k) => hasWord(text, normalize(k)))) return s.id;
  return null;
}

/** Conceitos do trade: os marcados no formulário ou deduzidos do texto (dentro da estratégia). */
export function conceptsOf(t: Pick<Trade, "strategy" | "concepts" | "setup" | "tags" | "notes">): string[] {
  if (t.concepts?.length) return t.concepts;
  const sid = strategyOf(t);
  if (!sid) return [];
  const text = textOf(t);
  return STRATEGY_BY_ID[sid].concepts.filter((c) => c.aliases.some((a) => hasWord(text, normalize(a)))).map((c) => c.id);
}

export function conceptLabel(strategy: StrategyId, id: string): string {
  return STRATEGY_BY_ID[strategy].concepts.find((c) => c.id === id)?.label ?? id;
}

// ───────── Tempo (ICT) ─────────

const nyFmt = typeof Intl !== "undefined"
  ? new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "numeric", hourCycle: "h23" })
  : null;

/** Hora decimal em Nova Iorque (com horário de verão), ex.: 9.5 = 09:30. */
export function nyHour(iso: string): number {
  const d = new Date(iso);
  if (!nyFmt) return (d.getUTCHours() + 24 - 5) % 24 + d.getUTCMinutes() / 60;
  const parts = nyFmt.formatToParts(d);
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return h + m / 60;
}

export type KillZone = "Londres" | "Nova Iorque" | null;

/** Kill Zones ICT em hora de Nova Iorque: Londres 02–05, Nova Iorque 07–10. */
export function killZoneOf(iso: string): KillZone {
  const h = nyHour(iso);
  if (h >= 2 && h < 5) return "Londres";
  if (h >= 7 && h < 10) return "Nova Iorque";
  return null;
}

export function inSilverBullet(iso: string): boolean {
  const h = nyHour(iso);
  return (h >= 3 && h < 4) || (h >= 10 && h < 11) || (h >= 14 && h < 15);
}

// ───────── Texto para a IA ─────────

/** Base de conhecimento em markdown para o prompt da Vaelor AI (estável → cacheável). */
export function knowledgeText(): string {
  const parts = STRATEGIES.map((s) =>
    [
      `## ${s.name} (${s.short}) — ${s.tagline}`,
      s.summary,
      `### Conceitos`,
      ...s.concepts.map((c) => `- **${c.label}**: ${c.short} Prática: ${c.howTo}`),
      `### Modelo de entrada`,
      ...s.entryModel.map((x, i) => `${i + 1}. ${x}`),
      `### Checklist`,
      ...s.checklist.map((x) => `- ${x}`),
      `### Invalidação`,
      ...s.invalidation.map((x) => `- ${x}`),
      `### Erros comuns`,
      ...s.mistakes.map((x) => `- ${x}`),
    ].join("\n"),
  );
  return `# Base de conhecimento do Mentor TRADX\nMétodos que o trader pode usar. Explica-os com rigor, liga-os aos trades e estatísticas do snapshot (campos "strategies" e "strategyInsights") e nunca transformes isto em sinais de compra/venda.\n\n${parts.join("\n\n")}`;
}
