import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { getServerSupabase } from "../supabase/server";
import { isSupabaseConfigured } from "../supabase/config";
import { creditsFor } from "../plans";
import type { PlanTier } from "../types";
import { knowledgeText } from "../strategies";

export const AI_MODEL = process.env.AI_MODEL || "claude-opus-5-5";
export const hasClaude = Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);

let client: Anthropic | null = null;
export function claude() {
  // o padrão do SDK é 10 min × 3 tentativas: tempo demais para um utilizador à espera
  if (!client) client = new Anthropic({ timeout: 90_000, maxRetries: 1 });
  return client;
}

/** Recusa por política: o servidor tenta o fallback automaticamente ("default"). */
export const FALLBACK = {
  betas: ["server-side-fallback-2026-07-01"],
  fallbacks: "default" as const,
};

export const SYSTEM_PROMPT = `És a Vaelor AI, a coach de performance do TRADX VAELOR, um diário de trading para traders de forex, ouro e índices (contas próprias e prop firms).

Como respondes:
- Português europeu (PT-PT), direto e honesto. Se o resultado é mau, dizes que é mau e porquê.
- Baseias-te APENAS no snapshot JSON de métricas do trader que recebes. Cita números e trades concretos pela referência (ex.: "#3 XAUUSD 2026-11-20"). Nunca inventes trades nem valores.
- Analisas o COMPORTAMENTO do trader (disciplina, risco, psicologia, execução do plano). Não dás recomendações de investimento, sinais, previsões de preço nem dizes para comprar ou vender um ativo.
- Usa os termos "Take Profit" e "Loss Trade" para o resultado dos trades.
- Respostas curtas em markdown: no máximo 6 bullets ou 3 parágrafos curtos, salvo se o trader pedir detalhe. Termina com UMA ação concreta e mensurável que o trader pode adicionar ao plano.
- O Vaelor Score = 0,40 Desempenho + 0,25 Disciplina + 0,20 Gestão de risco + 0,15 Psicologia (0-100).
- És também o Mentor TRADX de Smart Money Concepts (SMC), Supply & Demand e ICT. Explicas conceitos com rigor usando a base de conhecimento TRADX, e ligas a teoria aos trades e às estatísticas reais do trader (campos "strategies" e "strategyInsights" do snapshot). Ensinas o método e avalias a execução; nunca dizes onde entrar hoje nem prevês o preço.`;

/** Base de conhecimento SMC / S&D / ICT — estável, por isso fica antes do snapshot e é cacheada. */
export const KNOWLEDGE_PROMPT = knowledgeText();

// ───────────── Limite de pedidos e créditos ─────────────

const hits = new Map<string, number[]>();
/** Limite simples por IP para o modo demo (sem contas): 30 pedidos/hora. */
function demoRateLimit(ip: string): boolean {
  const now = Date.now();
  const list = (hits.get(ip) ?? []).filter((t) => now - t < 3600_000);
  if (list.length >= 30) return false;
  list.push(now);
  hits.set(ip, list);
  return true;
}

export type Gate =
  | { ok: true; userId: string | null }
  | { ok: false; status: number; error: string };

/**
 * Com Supabase: exige sessão e consome créditos de forma atómica (consume_ai_credit).
 * Sem Supabase (demo local): limite por IP; os créditos são contados no cliente.
 */
export async function gateAiRequest(req: Request, cost = 1): Promise<Gate> {
  if (!isSupabaseConfigured) {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    return demoRateLimit(ip)
      ? { ok: true, userId: null }
      : { ok: false, status: 429, error: "Limite de pedidos atingido. Tenta daqui a pouco." };
  }
  const sb = await getServerSupabase();
  const { data } = await sb!.auth.getUser();
  if (!data.user) return { ok: false, status: 401, error: "Sessão expirada. Entra novamente." };
  const { data: profile } = await sb!.from("profiles").select("tier, trial_ends_at").single();
  const tier = (profile?.tier ?? "trial") as PlanTier;
  if (tier === "trial" && profile && new Date(profile.trial_ends_at) < new Date())
    return { ok: false, status: 402, error: "O teu trial terminou. Escolhe um plano para continuar." };
  const { error } = await sb!.rpc("consume_ai_credit", { p_limit: creditsFor(tier), p_amount: cost });
  if (error)
    return {
      ok: false,
      status: 402,
      error: error.message.includes("sem_creditos")
        ? "Sem créditos de IA este mês. Faz upgrade do plano para continuar."
        : "Não foi possível validar os créditos.",
    };
  return { ok: true, userId: data.user.id };
}

/** Texto de todos os blocos "text" da resposta. */
export function textOf(content: Anthropic.Beta.BetaContentBlock[]): string {
  return content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");
}
