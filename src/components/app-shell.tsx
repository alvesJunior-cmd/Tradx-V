"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useRef } from "react";
import { AlertTriangle, LogOut, Mic, Plus, Search, Settings, ShieldAlert, X } from "lucide-react";
import { useApp, useHydrated } from "@/lib/store";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getSupabase } from "@/lib/supabase/client";
import { propStatus, dayKey } from "@/lib/metrics";
import { creditsFor } from "@/lib/plans";
import { money, pct } from "@/lib/format";
import { NAV } from "./nav";
import { Logo, LogoMark } from "./logo";
import { Select, cn } from "./ui";
import { TradeFormModal } from "./trade-form";
import { VoiceRecorder } from "./voice-recorder";
import { CommandPalette } from "./command-palette";
import { ShotViewerModal } from "./shots";
import { ThemeToggle } from "./theme-toggle";

function Toaster() {
  const toasts = useApp((s) => s.toasts);
  const dismiss = useApp((s) => s.dismissToast);
  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-[70] flex flex-col items-center gap-2 px-3 sm:bottom-6 sm:left-auto sm:right-6 sm:top-auto sm:items-end">
      {toasts.map((t) => (
        // o toast não captura cliques (pode estar por cima do botão principal de um modal); só o × é clicável
        <div key={t.id} role="status" className="glass animate-fade-up flex w-full max-w-sm items-start gap-3 rounded-2xl px-4 py-3">
          <span className={cn("mt-1 h-2 w-2 shrink-0 rounded-full", t.tone === "erro" ? "bg-loss" : t.tone === "aviso" ? "bg-warn" : t.tone === "sucesso" ? "bg-tp" : "bg-n-700")} />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-n-950">{t.title}</p>
            {t.body && <p className="mt-0.5 text-xs text-n-700">{t.body}</p>}
          </div>
          <button onClick={() => dismiss(t.id)} className="pointer-events-auto text-n-500 hover:text-n-950" aria-label="Fechar"><X size={14} /></button>
        </div>
      ))}
    </div>
  );
}

/** Alertas do Prop Firm Guardian a 70% e 90% do limite (PRD §5). */
function PropAlerts() {
  const accounts = useApp((s) => s.accounts);
  const trades = useApp((s) => s.trades);
  const dismissed = useApp((s) => s.dismissedAlerts);
  const dismiss = useApp((s) => s.dismissAlert);
  const toast = useApp((s) => s.toast);
  const notified = useRef(new Set<string>());
  const alerts = useMemo(
    () =>
      accounts
        .map((a) => ({ a, s: propStatus(a, trades) }))
        .filter((x) => x.s && x.s.level !== "ok")
        .map(({ a, s }) => ({ key: `${a.id}:${dayKey(new Date())}:${s!.level}`, a, s: s! })),
    [accounts, trades],
  );
  const visible = alerts.filter((x) => !dismissed.includes(x.key));

  useEffect(() => {
    for (const x of visible) {
      if (notified.current.has(x.key)) continue;
      notified.current.add(x.key);
      toast({
        tone: x.s.level === "aviso" ? "aviso" : "erro",
        title: `${x.a.name}: drawdown a ${pct(Math.max(x.s.dailyUsage, x.s.maxUsage), 0)} do limite`,
        body: `Restam ${money(Math.min(x.s.dailyRemaining, x.s.maxRemaining), x.a.currency)} até violar a regra.`,
      });
      if (typeof Notification !== "undefined" && Notification.permission === "granted")
        new Notification("TRADX VAELOR — alerta de risco", { body: `${x.a.name}: ${pct(Math.max(x.s.dailyUsage, x.s.maxUsage), 0)} do limite de drawdown`, icon: "/icon.svg?v=3" });
    }
  }, [visible, toast]);

  if (!visible.length) return null;
  return (
    <div className="space-y-2">
      {visible.map(({ key, a, s }) => {
        const daily = s.dailyUsage >= s.maxUsage;
        const usage = daily ? s.dailyUsage : s.maxUsage;
        const tone = s.level === "aviso" ? "border-warn/40 bg-warn/[0.07] text-warn" : "border-loss/40 bg-loss/[0.07] text-loss";
        return (
          <div key={key} className={cn("flex items-start gap-3 rounded-2xl border px-4 py-3", tone)} role="alert">
            {s.level === "aviso" ? <AlertTriangle size={18} className="mt-0.5 shrink-0" /> : <ShieldAlert size={18} className="mt-0.5 shrink-0" />}
            <div className="min-w-0 flex-1 text-sm">
              <p className="font-medium">
                {s.level === "violado" ? "Limite violado" : s.level === "critico" ? "Risco crítico (90%)" : "Atenção (70%)"} — {a.name}
              </p>
              <p className="mt-0.5 text-n-700">
                Drawdown {daily ? "diário" : "máximo"} em <b className="tnum text-n-950">{pct(usage, 0)}</b> do limite. Restam{" "}
                <b className="tnum text-n-950">{money(daily ? s.dailyRemaining : s.maxRemaining, a.currency)}</b>.{" "}
                {s.level !== "aviso" ? "Para de operar hoje." : "Reduz o lote ou encerra a sessão."}
              </p>
            </div>
            <button onClick={() => dismiss(key)} className="text-n-500 hover:text-n-950" aria-label="Dispensar alerta"><X size={16} /></button>
          </div>
        );
      })}
    </div>
  );
}

function AccountSelect({ className }: { className?: string }) {
  const accounts = useApp((s) => s.accounts);
  const active = useApp((s) => s.activeAccountId);
  const setActive = useApp((s) => s.setActiveAccount);
  if (!accounts.length) return null;
  return (
    <Select value={active} onChange={(e) => setActive(e.target.value)} className={cn("w-48", className)} aria-label="Conta ativa">
      <option value="all">Todas as contas</option>
      {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
    </Select>
  );
}

/** ?voz=1 abre o gravador (atalho da PWA); ?demo=1 carrega a demonstração (só sem Supabase). */
function DeepLinks() {
  const params = useSearchParams();
  const setVoiceOpen = useApp((s) => s.setVoiceOpen);
  const startDemo = useApp((s) => s.startDemo);
  useEffect(() => {
    if (params.get("voz") === "1") setVoiceOpen(true);
    const st = useApp.getState();
    if (params.get("demo") === "1" && !isSupabaseConfigured && !st.trades.length && !st.accounts.length) startDemo();
  }, [params, setVoiceOpen, startDemo]);
  return null;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const hydrated = useHydrated();
  const profile = useApp((s) => s.profile);
  const mode = useApp((s) => s.mode);
  const hydrateCloud = useApp((s) => s.hydrateCloud);
  const resetAll = useApp((s) => s.resetAll);
  const setVoiceOpen = useApp((s) => s.setVoiceOpen);
  const setPaletteOpen = useApp((s) => s.setPaletteOpen);
  const openTradeForm = useApp((s) => s.openTradeForm);

  useEffect(() => {
    if (hydrated && isSupabaseConfigured) hydrateCloud();
  }, [hydrated, hydrateCloud]);

  const credits = creditsFor(profile.tier);
  const trialDays = Math.max(0, Math.ceil((new Date(profile.trialEndsAt).getTime() - Date.now()) / 864e5));

  const signOut = async () => {
    const sb = getSupabase();
    if (sb) await sb.auth.signOut();
    resetAll();
    router.push("/");
  };

  if (!hydrated)
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <LogoMark size={48} className="animate-pulse" />
      </div>
    );

  const isActive = (href: string) => (href === "/app" ? pathname === "/app" : pathname.startsWith(href));

  return (
    <div className="bg-grid min-h-dvh">
      <Suspense fallback={null}><DeepLinks /></Suspense>
      {/* luzes prateadas de fundo para a refração do vidro */}
      <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -left-40 -top-40 h-[480px] w-[480px] rounded-full bg-n-700/[0.07] blur-3xl" />
        <div className="absolute -right-32 top-1/3 h-[420px] w-[420px] rounded-full bg-n-600/[0.06] blur-3xl" />
      </div>

      {/* Barra lateral (vidro) */}
      <aside className="no-print fixed inset-y-3 left-3 z-30 hidden w-64 lg:block">
        <div className="glass flex h-full flex-col rounded-[24px] p-3">
          <div className="flex items-center justify-between px-2 pb-5 pt-2">
            <Link href="/app"><Logo /></Link>
            {/* tema escuro (preto) / claro (branco) */}
            <ThemeToggle />
          </div>
          <button onClick={() => setVoiceOpen(true)} className="btn-silver mb-4 flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-medium">
            <Mic size={16} /> Gravar nota de voz
          </button>
          <nav className="flex-1 space-y-0.5">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className={cn("flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition", isActive(n.href) ? "bg-white/10 text-n-950" : "text-n-600 hover:bg-white/5 hover:text-n-900")}>
                <n.icon size={17} strokeWidth={1.75} /> {n.label}
              </Link>
            ))}
          </nav>
          <div className="space-y-3 border-t border-white/10 pt-3">
            <div className="px-2">
              <div className="mb-1 flex justify-between text-[11px] text-n-500">
                <span>Créditos de IA</span>
                <span className="tnum">{profile.aiCreditsUsed}/{credits}</span>
              </div>
              <div className="h-1 overflow-hidden rounded-full bg-white/10">
                <div className="h-full bg-n-700" style={{ width: `${Math.min(100, (profile.aiCreditsUsed / credits) * 100)}%` }} />
              </div>
            </div>
            <div className="flex items-center gap-2.5 rounded-xl px-2 py-1.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-n-200 text-xs font-semibold text-n-900">{profile.name.slice(0, 1).toUpperCase()}</div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-n-900">{profile.name}</p>
                <p className="text-[11px] capitalize text-n-500">{profile.tier === "trial" ? `Trial · ${trialDays} dias` : `Plano ${profile.tier}`}{mode === "demo" ? " · demo" : ""}</p>
              </div>
              <Link href="/app/definicoes" className="rounded-lg p-1.5 text-n-500 hover:bg-white/10 hover:text-n-950" aria-label="Definições"><Settings size={16} /></Link>
              <button onClick={signOut} className="rounded-lg p-1.5 text-n-500 hover:bg-white/10 hover:text-n-950" aria-label="Sair"><LogOut size={16} /></button>
            </div>
          </div>
        </div>
      </aside>

      <div className="relative lg:pl-[17.5rem]">
        {/* Barra superior (vidro) */}
        <header className="no-print sticky top-0 z-20 px-3 pt-3 lg:pr-3">
          <div className="glass flex h-14 items-center gap-2 rounded-[20px] px-3">
            <Link href="/app" className="lg:hidden"><LogoMark size={30} /></Link>
            <AccountSelect className="hidden sm:block" />
            <button onClick={() => setPaletteOpen(true)} className="ml-auto flex h-9 items-center gap-2 rounded-xl border border-white/10 px-3 text-sm text-n-500 hover:border-white/20 hover:text-n-800 sm:ml-2 sm:w-64">
              <Search size={15} /> <span className="hidden sm:inline">Procurar…</span>
              <kbd className="ml-auto hidden rounded border border-white/15 px-1.5 text-[10px] sm:inline">Ctrl K</kbd>
            </button>
            <button onClick={() => openTradeForm(null)} className="flex h-9 items-center gap-1.5 rounded-xl border border-white/10 px-3 text-sm text-n-800 hover:bg-white/10 sm:ml-auto">
              <Plus size={16} /> <span className="hidden sm:inline">Trade</span>
            </button>
            <ThemeToggle className="flex h-9 w-9 items-center justify-center rounded-xl lg:hidden" />
            <Link href="/app/definicoes" className="flex h-9 w-9 items-center justify-center rounded-xl text-n-600 hover:bg-white/10 lg:hidden" aria-label="Definições"><Settings size={17} /></Link>
          </div>
        </header>

        <main className="mx-auto max-w-[1400px] space-y-4 px-3 pb-28 pt-4 sm:px-4 lg:pb-10 lg:pr-3">
          {profile.tier === "trial" && trialDays <= 3 && (
            <Link href="/app/definicoes" className="block rounded-2xl border border-n-300 bg-n-50 px-4 py-2.5 text-sm text-n-700 hover:border-n-500">
              {trialDays > 0 ? `O teu trial termina em ${trialDays} dia(s).` : "O teu trial terminou."} <span className="text-n-950 underline">Escolher plano →</span>
            </Link>
          )}
          <div className="sm:hidden"><AccountSelect className="w-full" /></div>
          <PropAlerts />
          {children}
        </main>
      </div>

      {/* Navegação inferior mobile (vidro) com gravação por voz ao centro */}
      <nav className="no-print fixed inset-x-3 bottom-3 z-30 lg:hidden" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        <div className="glass grid grid-cols-5 items-center rounded-[24px] px-1 py-1.5">
          {["/app", "/app/diario"].map((h) => NAV.find((n) => n.href === h)!).map((n) => (
            <Link key={n.href} href={n.href} className={cn("flex flex-col items-center gap-0.5 py-1 text-[10px]", isActive(n.href) ? "text-n-950" : "text-n-500")}>
              <n.icon size={20} strokeWidth={1.75} /> {n.short}
            </Link>
          ))}
          <button onClick={() => setVoiceOpen(true)} className="btn-silver mx-auto -mt-7 flex h-14 w-14 items-center justify-center rounded-full" aria-label="Gravar nota de voz">
            <Mic size={22} />
          </button>
          {["/app/galeria", "/app/ai"].map((h) => NAV.find((n) => n.href === h)!).map((n) => (
            <Link key={n.href} href={n.href} className={cn("flex flex-col items-center gap-0.5 py-1 text-[10px]", isActive(n.href) ? "text-n-950" : "text-n-500")}>
              <n.icon size={20} strokeWidth={1.75} /> {n.short}
            </Link>
          ))}
        </div>
      </nav>

      <TradeFormModal />
      <ShotViewerModal />
      <VoiceRecorder />
      <CommandPalette />
      <Toaster />
    </div>
  );
}

export function PageTitle({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 pt-1">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-n-950">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-n-500">{subtitle}</p>}
      </div>
      {action && <div className="flex flex-wrap gap-2">{action}</div>}
    </div>
  );
}
