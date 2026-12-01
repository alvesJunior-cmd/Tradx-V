// Modelo de domínio do TRADX VAELOR.
// Espelha as tabelas do Supabase (ver supabase/migrations) em camelCase.

export type AccountType = "pessoal" | "prop";
export type Direction = "buy" | "sell";
export type TradeStatus = "Take Profit" | "Loss Trade";
export type Session = "Ásia" | "Londres" | "Nova Iorque" | "Fora de sessão";
export type PlanTier = "trial" | "starter" | "pro" | "elite";

export interface PropRules {
  dailyDrawdownPct: number; // ex.: 5  => 5% do saldo inicial
  maxDrawdownPct: number; // ex.: 10
  profitTargetPct: number; // ex.: 8
}

export interface Account {
  id: string;
  name: string;
  broker: string;
  currency: string;
  initialBalance: number;
  type: AccountType;
  propRules?: PropRules;
  createdAt: string;
}

/** Estado do trader antes do trade (tabela trade_states). Escala 1 a 5. */
export interface TradeState {
  emotion: number;
  focus: number;
  confidence: number;
  checklistDone: boolean;
}

/**
 * Ciclo de vida: "pendente" (ordem colocada depois da análise) → "ativo" (ordem acionada)
 * → "fechado" (resultado conhecido). Sem valor = fechado (trades antigos, CSV).
 * Só trades fechados entram nas métricas; pendentes/ativos vivem em `positions` no store.
 */
export type TradeStage = "pendente" | "ativo" | "fechado";

/**
 * Referências dos screenshots do trade.
 * "idb:<id>" = imagem no IndexedDB do browser (modo demo);
 * "sb:<caminho>" = objeto no bucket privado trade-shots (modo cloud).
 */
export interface TradeShots {
  before?: string;
  after?: string;
}

export interface Trade {
  id: string;
  accountId: string;
  symbol: string;
  direction: Direction;
  entry: number;
  /** Preço de saída. 0 enquanto o trade está pendente/ativo. */
  exit: number;
  stage?: TradeStage;
  /** Estratégia do Mentor TRADX (ver lib/strategies.ts). */
  strategy?: "smc" | "sd" | "ict";
  /** Ids dos conceitos da estratégia usados neste trade (ex.: ["choch", "ob", "fvg"]). */
  concepts?: string[];
  stopLoss?: number;
  takeProfit?: number;
  shots?: TradeShots;
  lots: number;
  /** Valor arriscado na moeda da conta (distância ao stop × lote). */
  risk: number;
  /** Resultado líquido na moeda da conta (após comissões/swap). */
  pnl: number;
  openedAt: string; // ISO
  closedAt: string; // ISO
  setup?: string;
  notes?: string;
  tags: string[];
  state?: TradeState;
  source: "manual" | "csv" | "voz" | "demo";
}

export interface JournalEntry {
  id: string;
  tradeId?: string;
  createdAt: string;
  transcript: string;
  mistake: string | null;
  emotion: number | null; // 1..5
  emotionLabel: string | null;
  checklistFollowed: boolean | null;
  tags: string[];
  lesson: string | null;
  confirmed: boolean;
  audioPath?: string;
}

export interface ChecklistItem {
  id: string;
  label: string;
  order: number;
}

export interface TradingPlan {
  rules: string[];
  maxRiskPerTradePct: number; // % do saldo
  maxDailyRiskPct: number; // % do saldo
  maxTradesPerDay: number;
  allowedSessions: Session[];
  allowedSymbols: string[];
  checklist: ChecklistItem[];
}

/** Check-in diário antes da sessão. */
export interface DailyCheckin {
  date: string; // YYYY-MM-DD
  emotion: number;
  focus: number;
  confidence: number;
  checked: string[]; // ids de checklist confirmados
  note?: string;
}

export interface AiMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
}

export interface Profile {
  name: string;
  email: string;
  locale: "pt-PT" | "en";
  timezone: string;
  tier: PlanTier;
  trialEndsAt: string;
  aiCreditsUsed: number;
  aiCreditsPeriod: string; // YYYY-MM
  currencyDisplay: "USD" | "MZN";
}
