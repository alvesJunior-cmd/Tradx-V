import { z } from "zod";
import Anthropic from "@anthropic-ai/sdk";
import { AI_MODEL, FALLBACK, KNOWLEDGE_PROMPT, SYSTEM_PROMPT, claude, gateAiRequest, hasClaude } from "@/lib/ai/claude";
import { localChat } from "@/lib/ai/local";
import type { TraderSnapshot } from "@/lib/ai/context";

export const runtime = "nodejs";

const Body = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(8000) }))
    .min(1)
    .max(40),
  snapshot: z.record(z.string(), z.unknown()),
});

const textResponse = (text: string, engine: string) =>
  new Response(text, { headers: { "Content-Type": "text/plain; charset=utf-8", "X-AI-Engine": engine } });

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Pedido inválido." }, { status: 400 });
  const { messages } = parsed.data;
  const snapshot = parsed.data.snapshot as unknown as TraderSnapshot;
  const json = JSON.stringify(snapshot);
  if (json.length > 120_000) return Response.json({ error: "Snapshot demasiado grande." }, { status: 413 });
  const last = messages[messages.length - 1];
  if (last.role !== "user")
    return Response.json({ error: "A última mensagem tem de ser do utilizador." }, { status: 400 });

  if (!hasClaude) return textResponse(localChat(last.content, snapshot), "local");
  const gate = await gateAiRequest(req, 1);
  if (!gate.ok) return Response.json({ error: gate.error }, { status: gate.status });

  // O snapshot vai no system (estável e cacheável); o histórico segue nas mensagens.
  const stream = claude().beta.messages.stream({
    model: AI_MODEL,
    max_tokens: 16000,
    ...FALLBACK,
    output_config: { effort: "medium" },
    system: [
      { type: "text", text: SYSTEM_PROMPT },
      { type: "text", text: KNOWLEDGE_PROMPT, cache_control: { type: "ephemeral" } },
      { type: "text", text: `Snapshot de métricas do trader (JSON):\n${json}`, cache_control: { type: "ephemeral" } },
    ],
    messages,
  });

  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      let sent = false;
      try {
        for await (const event of stream) {
          if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
            sent = true;
            controller.enqueue(encoder.encode(event.delta.text));
          }
        }
        const final = await stream.finalMessage();
        if (final.stop_reason === "refusal" && !sent)
          controller.enqueue(
            encoder.encode(
              "Não consigo responder a isso. Pergunta-me sobre o teu comportamento de trading, disciplina ou risco.",
            ),
          );
      } catch (e) {
        if (e instanceof Anthropic.APIError) console.error("Claude chat error", e.status, e.message);
        else console.error("chat error", e);
        if (!sent) controller.enqueue(encoder.encode(localChat(last.content, snapshot)));
      } finally {
        controller.close();
      }
    },
    cancel() {
      stream.abort();
    },
  });
  return new Response(body, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "X-AI-Engine": "claude", "Cache-Control": "no-store" },
  });
}
