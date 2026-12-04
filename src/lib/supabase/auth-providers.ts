"use client";
import { useEffect, useState } from "react";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isSupabaseConfigured } from "./config";

type Providers = { google: boolean };

/**
 * Pergunta ao Supabase que provedores de login estão ativos (endpoint público /auth/v1/settings).
 * Sem isto, um provedor desligado no painel leva o utilizador a uma página de erro em JSON.
 */
let cached: Promise<Providers> | null = null;
function loadProviders(): Promise<Providers> {
  cached ??= fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_ANON_KEY } })
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .then((s: { external?: Record<string, boolean> }) => ({ google: Boolean(s.external?.google) }))
    .catch(() => {
      cached = null; // sem rede: tenta outra vez na próxima visita
      return { google: false };
    });
  return cached;
}

export function useAuthProviders(): Providers {
  const [providers, setProviders] = useState<Providers>({ google: false });
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let alive = true;
    void loadProviders().then((p) => alive && setProviders(p));
    return () => {
      alive = false;
    };
  }, []);
  return providers;
}

/** Mensagens do Supabase Auth (em inglês) traduzidas para PT-PT. */
export function authErrorText(raw: string): string {
  const m = raw.toLowerCase();
  if (m.includes("invalid login")) return "Email ou palavra-passe incorretos.";
  if (m.includes("provider is not enabled") || m.includes("unsupported provider")) return "O login com Google ainda não está ativo. Usa o email e a palavra-passe ou o link por email.";
  if (m.includes("code verifier")) return "Abre o link no mesmo browser onde o pediste (ou pede um novo neste browser).";
  if (m.includes("email not confirmed")) return "Ainda não confirmaste o teu email. Abre o link que te enviámos.";
  if (m.includes("already registered") || m.includes("already been registered")) return "Já existe uma conta com este email. Entra ou recupera a palavra-passe.";
  if (m.includes("rate limit") || m.includes("too many") || m.includes("security purposes")) return "Muitos pedidos seguidos. Espera um minuto e tenta outra vez.";
  if (m.includes("expired") || m.includes("otp") || (m.includes("invalid") && m.includes("link"))) return "O link expirou ou já foi usado. Pede um novo.";
  if (m.includes("access_denied") || m.includes("cancel")) return "O acesso foi cancelado. Tenta outra vez.";
  if (m.includes("same password") || m.includes("different from the old")) return "A palavra-passe nova tem de ser diferente da antiga.";
  if (m.includes("password should be") || m.includes("weak")) return "A palavra-passe é demasiado fraca. Usa pelo menos 8 caracteres.";
  if (m.includes("failed to fetch") || m.includes("network")) return "Sem ligação ao servidor. Verifica a internet e tenta outra vez.";
  return raw;
}
