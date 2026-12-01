import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { AI_MODEL, FALLBACK, KNOWLEDGE_PROMPT, SYSTEM_PROMPT, claude, gateAiRequest, hasClaude, textOf } from "@/lib/ai/claude";
import { localInsight } from "@/lib/ai/local";
import type { TraderSnapshot } from "@/lib/ai/context";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { snapshot?: TraderSnapshot } | null;
  const snapshot = body?.snapshot;
  if (!snapshot?.kpis30) return NextResponse.json({ error: "Snapshot em falta." }, { status: 400 });
  const json = JSON.stringify(snapshot);
  if (json.length > 120_000) return NextResponse.json({ error: "Snapshot demasiado grande." }, { status: 413 });

  if (!hasClaude) return NextResponse.json({ text: localInsight(snapshot), engine: "local" });
  const gate = await gateAiRequest(req, 2);
  if (!gate.ok) return NextResponse.json({ error: gate.error }, { status: gate.status });

  try {
    const res = await claude().beta.messages.create({
      model: AI_MODEL,
      max_tokens: 4000,
      ...FALLBACK,
      output_config: { effort: "medium" },
      system: [
        { type: "text", text: SYSTEM_PROMPT },
        { type: "text", text: KNOWLEDGE_PROMPT, cache_control: { type: "ephemeral" } },
      ],
      messages: [
        {
          role: "user",
          content: `Snapshot de métricas do trader (JSON):\n${json}\n\nEscreve o insight semanal: 1) o que correu bem, 2) o padrão de erro que mais custou dinheiro (com trades concretos), 3) comparação dentro vs. fora do plano, 4) se houver dados em strategyInsights, o que a estratégia/conceito mais forte e o mais fraco ensinam, 5) uma regra nova para o plano desta semana. Máximo 200 palavras.`,
        },
      ],
    });
    if (res.stop_reason === "refusal") throw new Error("refusal");
    return NextResponse.json({ text: textOf(res.content), engine: "claude" });
  } catch (e) {
    if (e instanceof Anthropic.APIError) console.error("Claude insight error", e.status, e.message);
    else console.error("insight error", e);
    return NextResponse.json({ text: localInsight(snapshot), engine: "local" });
  }
}
