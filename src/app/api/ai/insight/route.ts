import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { AI_MODEL, FALLBACK, KNOWLEDGE_PROMPT, SYSTEM_PROMPT, claude, gateAiRequest, hasClaude, textOf } from "@/lib/ai/claude";
import { INSIGHT_FOCUSES, localFocusInsight, type InsightFocus } from "@/lib/ai/local";
import type { TraderSnapshot } from "@/lib/ai/context";

export const runtime = "nodejs";

/** O que pedir ao Claude em cada foco do cartão de insight (o foco roda a cada atualização). */
const FOCUS_PROMPT: Record<InsightFocus, string> = {
  resumo: "Escreve o insight da semana: 1) o que correu bem, 2) o padrão de erro que mais custou dinheiro, 3) dentro vs. fora do plano.",
  estrategia:
    "Foco nas estratégias (SMC, Supply & Demand, ICT): usa strategies e strategyInsights para dizer que método e que conceito funcionam melhor e pior para este trader, e o que o modelo de entrada da base de conhecimento diz para corrigir.",
  psicologia: "Foco na psicologia: emoção vs. resultado (byEmotion), sinais de tilt, erros repetidos no diário e o Psychology Score.",
  risco: "Foco na gestão de risco: risco por trade face ao plano, drawdown e estado das prop firms, trades fora do plano.",
  desempenho: "Foco no desempenho: últimos 7 dias vs. 30 dias, melhores e piores ativos e sessões, expectativa em R.",
};

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { snapshot?: TraderSnapshot; focus?: string } | null;
  const snapshot = body?.snapshot;
  if (!snapshot?.kpis30) return NextResponse.json({ error: "Snapshot em falta." }, { status: 400 });
  const json = JSON.stringify(snapshot);
  if (json.length > 120_000) return NextResponse.json({ error: "Snapshot demasiado grande." }, { status: 413 });
  const focus: InsightFocus = INSIGHT_FOCUSES.some((f) => f.id === body?.focus) ? (body!.focus as InsightFocus) : "resumo";
  const local = () => NextResponse.json({ text: localFocusInsight(snapshot, focus), engine: "local", focus });

  if (!hasClaude) return local();
  const gate = await gateAiRequest(req, 2);
  if (!gate.ok) return NextResponse.json({ error: gate.error }, { status: gate.status });

  try {
    const res = await claude().beta.messages.create({
      model: AI_MODEL,
      // o Opus 5.5 pensa sempre e o raciocínio conta para max_tokens: com 4000 a resposta podia sair cortada
      max_tokens: 16000,
      ...FALLBACK,
      output_config: { effort: "medium" },
      system: [
        { type: "text", text: SYSTEM_PROMPT },
        { type: "text", text: KNOWLEDGE_PROMPT, cache_control: { type: "ephemeral" } },
      ],
      messages: [
        {
          role: "user",
          content: `Snapshot de métricas do trader (JSON):\n${json}\n\n${FOCUS_PROMPT[focus]} Cita números e trades concretos do snapshot. Termina com uma linha que comece exatamente por "**Ação para esta semana:**" com UMA regra mensurável. Máximo 180 palavras.`,
        },
      ],
    });
    const text = textOf(res.content).trim();
    // recusa, resposta cortada ou vazia: o trader recebe o insight local em vez de nada
    if (res.stop_reason === "refusal" || res.stop_reason === "max_tokens" || !text) throw new Error(`sem texto (${res.stop_reason})`);
    return NextResponse.json({ text, engine: "claude", focus });
  } catch (e) {
    if (e instanceof Anthropic.APIError) console.error("Claude insight error", e.status, e.message);
    else console.error("insight error", e);
    return local();
  }
}
