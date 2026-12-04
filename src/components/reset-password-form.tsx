"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { useApp } from "@/lib/store";
import { getSupabase } from "@/lib/supabase/client";
import { authErrorText } from "@/lib/supabase/auth-providers";
import { Button, Field, Glass, Input } from "./ui";
import { LogoMark } from "./logo";

/** Ecrã aberto pelo link de recuperação: o /auth/callback já criou a sessão, falta a palavra-passe nova. */
export function ResetPasswordForm() {
  const router = useRouter();
  const hydrateCloud = useApp((s) => s.hydrateCloud);
  const [hasSession, setHasSession] = useState<boolean | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "erro" | "ok"; text: string } | null>(null);

  useEffect(() => {
    const sb = getSupabase();
    if (!sb) return setHasSession(false);
    void sb.auth.getSession().then(({ data }) => setHasSession(Boolean(data.session)));
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirm) return setMsg({ tone: "erro", text: "As duas palavras-passe não são iguais." });
    const sb = getSupabase();
    if (!sb) return;
    setBusy(true);
    setMsg(null);
    const { error } = await sb.auth.updateUser({ password });
    if (error) {
      setBusy(false);
      return setMsg({ tone: "erro", text: authErrorText(error.message) });
    }
    setMsg({ tone: "ok", text: "Palavra-passe atualizada. A abrir o teu diário…" });
    useApp.setState({ accounts: [], trades: [], journal: [], checkins: [], aiMessages: [] });
    await hydrateCloud();
    router.push("/app");
    router.refresh();
  };

  return (
    <div className="bg-grid relative flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <Link href="/" aria-label="TRADX VAELOR — página inicial" className="mb-8 flex flex-col items-center gap-4 text-center">
          <LogoMark size={64} className="rounded-[18px]" />
        </Link>
        <Glass glow className="p-7">
          <h1 className="text-xl font-semibold text-n-950">Nova palavra-passe</h1>
          {hasSession === false ? (
            <>
              <p className="mt-2 text-sm text-n-600">O link de recuperação expirou ou já foi usado. Pede um novo na página de entrada.</p>
              <Button variant="primary" size="lg" className="mt-6 w-full" onClick={() => router.push("/entrar")}>Voltar a entrar</Button>
            </>
          ) : (
            <>
              <p className="mt-1 text-sm text-n-600">Escolhe a palavra-passe que vais usar daqui em diante.</p>
              <form onSubmit={submit} className="mt-6 space-y-3">
                <Field label="Palavra-passe nova" hint="mín. 8 caracteres">
                  <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} autoComplete="new-password" />
                </Field>
                <Field label="Repete a palavra-passe">
                  <Input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required minLength={8} autoComplete="new-password" />
                </Field>
                <Button type="submit" variant="primary" size="lg" className="w-full" disabled={busy || hasSession === null}>
                  {busy && <Loader2 size={16} className="animate-spin" />} Guardar e entrar
                </Button>
              </form>
            </>
          )}
          {msg && <p className={`mt-4 text-sm ${msg.tone === "erro" ? "text-loss" : "text-n-800"}`}>{msg.text}</p>}
        </Glass>
      </div>
    </div>
  );
}
