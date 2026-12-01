import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

// Renova a sessão Supabase e protege /app. Sem Supabase configurado (modo demo), deixa passar.
export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return NextResponse.next();

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, anon, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  // getClaims valida o JWT localmente (chaves assimétricas) e só vai à rede para renovar a sessão;
  // getUser ia ao servidor do Supabase em CADA navegação (0,4–3 s por clique).
  // O proxy é só uma verificação otimista: os dados estão protegidos pelo RLS (docs do Next 16, "Proxy").
  const { data, error } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub);

  if (!signedIn && request.nextUrl.pathname.startsWith("/app")) {
    // Supabase inacessível (rede): não expulsar quem tem cookie de sessão; o app volta a tentar no cliente
    const networkFail = error?.name === "AuthRetryableFetchError" || (error as { status?: number } | null)?.status === 0;
    const hasSessionCookie = request.cookies.getAll().some((c) => c.name.startsWith("sb-") && c.name.includes("auth-token"));
    if (networkFail && hasSessionCookie) return response;
    const login = request.nextUrl.clone();
    login.pathname = "/entrar";
    login.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(login);
  }
  return response;
}

export const config = {
  matcher: ["/app/:path*", "/entrar", "/registar"],
};
