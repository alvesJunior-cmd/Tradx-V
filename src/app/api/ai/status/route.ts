import { NextResponse } from "next/server";
import { AI_MODEL, hasClaude } from "@/lib/ai/claude";

export const runtime = "nodejs";

/** Diz ao cliente se a Vaelor AI corre com o Claude ou com o motor local (sem expor a chave). */
export async function GET() {
  return NextResponse.json({ claude: hasClaude, model: hasClaude ? AI_MODEL : null }, { headers: { "Cache-Control": "no-store" } });
}
