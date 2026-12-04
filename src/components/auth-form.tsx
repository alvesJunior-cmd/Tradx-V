"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { useApp } from "@/lib/store";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getSupabase } from "@/lib/supabase/client";
import { authErrorText, useAuthProviders } from "@/lib/supabase/auth-providers";
import { Button, Field, Glass, Input } from "./ui";
import { LogoMark } from "./logo";

function Inner({ mode }: { mode: "entrar" | "registar" }) {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next") ?? "/app";
  const startDemo = useApp((s) => s.startDemo);
  const startEmpty = useApp((s) => s.startEmpty);
  const hydrateCloud = useApp((s) => s.hydrateCloud);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "erro" | "ok"; text: string } | null>(null);
  // o botão Google só aparece quando o provedor está ativo no Supabase (senão abria uma página de erro)
  const providers = useAuthProviders();

  // erros devolvidos pelo /auth/callback (link expirado, OAuth cancelado…)
  const erro = params.get("erro");
  useEffect(() => {
    if (erro) setMsg({ tone: "erro", text: authErrorText(erro) });
  }, [erro]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const sb = getSupabase();
    if (!sb) return;
    setBusy(true);
    setMsg(null);
    try {
      if (mode === "registar") {
        const { data, error } = await sb.auth.signUp({
          email,
          password,
          options: { data: { name }, emailRedirectTo: `${location.origin}/auth/callback?next=/app` },
        });
        if (error) throw error;
        if (!data.session) {
          setMsg({ tone: "ok", text: "Conta criada. Confirma o email que te enviámos para entrar." });
          return;
        }
      } else {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
      useApp.setState({ accounts: [], trades: [], journal: [], checkins: [], aiMessages: [] });
      await hydrateCloud();
      router.push(next);
      router.refresh();
    } catch (err) {
      setMsg({ tone: "erro", text: authErrorText((err as Error).message) });
    } finally {
      setBusy(false);
    }
  };

  const magicLink = async () => {
    const sb = getSupabase();
    if (!sb || !email) return setMsg({ tone: "erro", text: "Escreve o teu email primeiro." });
    setBusy(true);
    const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}` } });
    setBusy(false);
    setMsg(error ? { tone: "erro", text: authErrorText(error.message) } : { tone: "ok", text: "Enviámos-te um link de acesso por email." });
  };

  /** Envia o email para criar uma palavra-passe nova; o link abre /redefinir já com sessão. */
  const recover = async () => {
    const sb = getSupabase();
    if (!sb || !email) return setMsg({ tone: "erro", text: "Escreve o teu email e carrega outra vez em \"Esqueceste-te da palavra-passe?\"." });
    setBusy(true);
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/auth/callback?next=/redefinir` });
    setBusy(false);
    setMsg(
      error
        ? { tone: "erro", text: authErrorText(error.message) }
        : { tone: "ok", text: "Se existir uma conta com este email, enviámos-te um link para criares uma palavra-passe nova." },
    );
  };

  const google = async () => {
    const sb = getSupabase();
    if (!sb) return;
    setBusy(true);
    const { error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}` } });
    if (error) {
      setBusy(false);
      setMsg({ tone: "erro", text: authErrorText(error.message) });
    }
  };

  return (
    <div className="bg-grid relative flex min-h-dvh items-center justify-center px-4 py-10">
      <div aria-hidden className="pointer-events-none absolute left-1/2 top-1/4 h-96 w-96 -translate-x-1/2 rounded-full bg-n-700/10 blur-3xl" />
      <div className="w-full max-w-md">
        {/* marca centrada: o T oficial e o wordmark TRADX (o tracking à direita é compensado com padding à esquerda) */}
        <Link href="/" aria-label="TRADX VAELOR — página inicial" className="mb-8 flex flex-col items-center gap-4 text-center">
          <LogoMark size={84} className="rounded-[22px] drop-shadow-[0_0_30px_rgba(229,229,229,0.16)]" />
          <span className="text-chrome inline-block pl-[0.34em] text-4xl font-semibold tracking-[0.34em] sm:text-5xl">TRADX</span>
        </Link>
        <Glass glow className="p-7">
          <h1 className="text-xl font-semibold text-n-950">{mode === "entrar" ? "Entrar" : "Criar conta"}</h1>
          <p className="mt-1 text-sm text-n-600">{mode === "entrar" ? "Bem-vindo de volta ao teu diário." : "14 dias grátis, sem cartão."}</p>

          {isSupabaseConfigured ? (
            <>
              <form onSubmit={submit} className="mt-6 space-y-3">
                {mode === "registar" && <Field label="Nome"><Input value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" /></Field>}
                <Field label="Email"><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" /></Field>
                <Field label="Palavra-passe" hint={mode === "registar" ? "mín. 8 caracteres" : undefined}>
                  <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={mode === "registar" ? 8 : 1} autoComplete={mode === "registar" ? "new-password" : "current-password"} />
                </Field>
                {mode === "entrar" && (
                  <div className="-mt-1 text-right">
                    <button type="button" onClick={recover} disabled={busy} className="text-xs text-n-600 underline-offset-2 hover:text-n-950 hover:underline">
                      Esqueceste-te da palavra-passe?
                    </button>
                  </div>
                )}
                <Button type="submit" variant="primary" size="lg" className="w-full" disabled={busy}>
                  {busy && <Loader2 size={16} className="animate-spin" />} {mode === "entrar" ? "Entrar" : "Começar trial grátis"}
                </Button>
              </form>
              <div className={`mt-3 grid gap-2 ${providers.google ? "grid-cols-2" : "grid-cols-1"}`}>
                {providers.google && <Button type="button" onClick={google} disabled={busy}>Continuar com Google</Button>}
                <Button type="button" onClick={magicLink} disabled={busy}>Link por email</Button>
              </div>
            </>
          ) : (
            <div className="mt-6 space-y-3">
              <p className="rounded-xl border border-white/10 bg-black/30 p-3 text-xs text-n-600">
                Modo demo: sem Supabase configurado, os dados ficam guardados só neste browser. Configura o <code>.env</code> para contas reais.
              </p>
              <Field label="O teu nome"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Trader" /></Field>
              <Button variant="primary" size="lg" className="w-full" onClick={() => { startDemo(name || undefined); router.push("/app"); }}>
                Entrar com dados de demonstração
              </Button>
              <Button size="lg" className="w-full" onClick={() => { startEmpty(name || undefined); router.push("/app"); }}>
                Começar com diário vazio
              </Button>
            </div>
          )}

          {msg && <p className={`mt-4 text-sm ${msg.tone === "erro" ? "text-loss" : "text-n-800"}`}>{msg.text}</p>}
          {isSupabaseConfigured && (
            <p className="mt-6 text-center text-sm text-n-500">
              {mode === "entrar" ? "Ainda não tens conta? " : "Já tens conta? "}
              <Link href={mode === "entrar" ? "/registar" : "/entrar"} className="text-n-950 underline">{mode === "entrar" ? "Criar conta" : "Entrar"}</Link>
            </p>
          )}
        </Glass>
        <p className="mt-6 text-center text-xs text-n-500">A Vaelor AI analisa o teu comportamento. Não é aconselhamento financeiro.</p>
      </div>
    </div>
  );
}

export function AuthForm({ mode }: { mode: "entrar" | "registar" }) {
  return (
    <Suspense fallback={null}>
      <Inner mode={mode} />
    </Suspense>
  );
}
