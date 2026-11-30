import type { PlanTier } from "./types";
import { USD_TO_MZN } from "./format";

// Preços PROPOSTOS (PRD §11: "a definir"). Abaixo da referência de mercado
// observada (24,99 / 41,66 / 83,33 USD anual por mês) para entrar no mercado lusófono.
export interface PlanDef {
  tier: Exclude<PlanTier, "trial">;
  name: string;
  tagline: string;
  monthlyUsd: number;
  yearlyUsdPerMonth: number;
  aiCredits: number;
  maxAccounts: number | null;
  features: string[];
  highlight?: boolean;
}

export const PLANS: PlanDef[] = [
  {
    tier: "starter",
    name: "Starter",
    tagline: "Conta própria, a começar",
    monthlyUsd: 14.99,
    yearlyUsdPerMonth: 11.99,
    aiCredits: 50,
    maxAccounts: 1,
    features: ["Diário por voz", "Calendário e análises", "Plano e checklist pré-trade", "Vaelor Score", "50 créditos de IA/mês"],
  },
  {
    tier: "pro",
    name: "Pro",
    tagline: "Trader regular",
    monthlyUsd: 29.99,
    yearlyUsdPerMonth: 23.99,
    aiCredits: 300,
    maxAccounts: 5,
    highlight: true,
    features: ["Tudo do Starter", "Até 5 contas", "Prop Firm Guardian (alertas 70% / 90%)", "Tilt Radar", "Insights semanais da IA", "300 créditos de IA/mês"],
  },
  {
    tier: "elite",
    name: "Elite",
    tagline: "Prop firm e alto volume",
    monthlyUsd: 59.99,
    yearlyUsdPerMonth: 47.99,
    aiCredits: 1500,
    maxAccounts: null,
    features: ["Tudo do Pro", "Contas ilimitadas", "Sincronização MT4/MT5 (fase 2)", "Relatórios PDF", "1 500 créditos de IA/mês", "Suporte prioritário"],
  },
];

export const TRIAL_DAYS = 14;
export const TRIAL_AI_CREDITS = 30;

export function creditsFor(tier: PlanTier) {
  if (tier === "trial") return TRIAL_AI_CREDITS;
  return PLANS.find((p) => p.tier === tier)!.aiCredits;
}
export function maxAccountsFor(tier: PlanTier) {
  if (tier === "trial") return 3;
  return PLANS.find((p) => p.tier === tier)!.maxAccounts;
}
export const toMzn = (usd: number) => Math.round(usd * USD_TO_MZN / 10) * 10;
