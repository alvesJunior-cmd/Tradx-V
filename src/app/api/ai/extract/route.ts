import { NextResponse } from "next/server";
import { z } from "zod";
import Anthropic from "@anthropic-ai/sdk";
import { AI_MODEL, FALLBACK, claude, gateAiRequest, hasClaude, textOf } from "@/lib/ai/claude";
import { localExtract, type Extraction } from "@/lib/ai/local";

export const runtime = "nodejs";

const Body = z.object({ transcript: z.string().min(3).max(4000) });

const ExtractionSchema = z.object({
  mistake: z.string().nullable(),
  emotion: z.number().int().min(1).max(5).nullable(),
  emotionLabel: z.string().nullable(),
  checklistFollowed: z.boolean().nullable(),
  tags: z.array(z.string()).max(6),
  lesson: z.string().nullable(),
  symbol: z.string().nullable(),
  result: z.enum(["Take Profit", "Loss Trade"]).nullable(),
});

const JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["mistake", "emotion", "emotionLabel", "checklistFollowed", "tags", "lesson", "symbol", "result"],
  properties: {
    mistake: { type: ["string", "null"], description: "Erro principal de execução, curto (PT-PT). null se não houve erro." },
    emotion: { type: ["integer", "null"], description: "Estado emocional de 1 (muito mau) a 5 (excelente)." },
    emotionLabel: {
      type: ["string", "null"],
      description: "Uma palavra: Calma, Ansiedade, Medo, Frustração, Euforia, FOMO, Cansaço...",
    },
    checklistFollowed: {
      type: ["boolean", "null"],
      description: "true se cumpriu a checklist/plano, false se não, null se não disse.",
    },
    tags: { type: "array", items: { type: "string" }, description: "Até 6 tags curtas em minúsculas (PT-PT)." },
    lesson: { type: ["string", "null"], description: "Uma lição acionável numa frase (PT-PT)." },
    symbol: { type: ["string", "null"], description: "Ativo no formato do terminal (XAUUSD, EURUSD, NAS100...)." },
    result: { type: ["string", "null"], enum: ["Take Profit", "Loss Trade", null] },
  },
};

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Transcrição inválida." }, { status: 400 });
  const { transcript } = parsed.data;

  if (!hasClaude) return NextResponse.json({ extraction: localExtract(transcript), engine: "local" });

  const gate = await gateAiRequest(req, 1);
  if (!gate.ok) return NextResponse.json({ error: gate.error }, { status: gate.status });

  try {
    const res = await claude().beta.messages.create({
      model: AI_MODEL,
      // o raciocínio do Opus 5.5 conta para max_tokens: 2000 podia cortar o JSON a meio
      max_tokens: 8000,
      ...FALLBACK,
      output_config: { effort: "low", format: { type: "json_schema", schema: JSON_SCHEMA } },
      system:
        "Extrais dados estruturados de notas de voz de traders (português europeu ou do Brasil, transcrição automática com possíveis erros). Não inventes: se algo não foi dito, usa null.",
      messages: [{ role: "user", content: `Nota de voz transcrita:\n"""${transcript}"""` }],
    });
    if (res.stop_reason === "refusal") throw new Error("refusal");
    const extraction: Extraction = ExtractionSchema.parse(JSON.parse(textOf(res.content)));
    return NextResponse.json({ extraction, engine: "claude" });
  } catch (e) {
    if (e instanceof Anthropic.APIError) console.error("Claude extract error", e.status, e.message);
    else console.error("extract error", e);
    return NextResponse.json({ extraction: localExtract(transcript), engine: "local" });
  }
}
