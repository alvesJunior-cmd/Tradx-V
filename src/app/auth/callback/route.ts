import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase/server";

// Troca o código do link mágico / OAuth / recuperação por uma sessão e envia para o app.
// Se o Supabase ou o Google devolverem um erro (link expirado, acesso cancelado…), volta a /entrar com a mensagem.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const next = url.searchParams.get("next") ?? "/app";
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/app";

  const fail = (reason: string) => {
    const login = new URL("/entrar", url.origin);
    login.searchParams.set("erro", reason.slice(0, 200));
    if (safeNext !== "/app" && safeNext !== "/redefinir") login.searchParams.set("next", safeNext);
    return NextResponse.redirect(login);
  };

  const providerError = url.searchParams.get("error_description") ?? url.searchParams.get("error");
  if (providerError) return fail(providerError);

  const sb = await getServerSupabase();
  if (sb && code) {
    const { error } = await sb.auth.exchangeCodeForSession(code);
    if (error) return fail(error.message);
  }
  return NextResponse.redirect(new URL(safeNext, url.origin));
}
