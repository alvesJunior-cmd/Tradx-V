import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase/server";

// Troca o código do link mágico / OAuth por uma sessão e envia para o app.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const next = url.searchParams.get("next") ?? "/app";
  const sb = await getServerSupabase();
  if (sb && code) await sb.auth.exchangeCodeForSession(code);
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/app";
  return NextResponse.redirect(new URL(safeNext, url.origin));
}
