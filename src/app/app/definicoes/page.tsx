"use client";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Bell, CreditCard, Database, Download, Smartphone, Trash2, User } from "lucide-react";
import { useApp } from "@/lib/store";
import { getSupabase } from "@/lib/supabase/client";
import { creditsFor, type PlanDef } from "@/lib/plans";
import { Button, Card, CardHeader, Field, Input, Modal, Segmented, Select } from "@/components/ui";
import { PricingGrid } from "@/components/pricing";
import { PageTitle } from "@/components/app-shell";
import { ThemePicker } from "@/components/theme-toggle";

function PaymentNotice() {
  const params = useSearchParams();
  const toast = useApp((s) => s.toast);
  const hydrateCloud = useApp((s) => s.hydrateCloud);
  useEffect(() => {
    const p = params.get("pagamento");
    if (p === "sucesso") {
      toast({ tone: "sucesso", title: "Subscrição ativa", body: "Obrigado! O teu plano já está atualizado." });
      hydrateCloud();
    } else if (p === "cancelado") toast({ tone: "info", title: "Pagamento cancelado" });
  }, [params, toast, hydrateCloud]);
  return null;
}

export default function DefinicoesPage() {
  const router = useRouter();
  const profile = useApp((s) => s.profile);
  const mode = useApp((s) => s.mode);
  const updateProfile = useApp((s) => s.updateProfile);
  const setTier = useApp((s) => s.setTier);
  const startDemo = useApp((s) => s.startDemo);
  const resetAll = useApp((s) => s.resetAll);
  const toast = useApp((s) => s.toast);
  const [name, setName] = useState(profile.name);
  const [choice, setChoice] = useState<PlanDef | null>(null);
  const [method, setMethod] = useState<"card" | "mpesa" | "emola">("card");
  const [busy, setBusy] = useState(false);
  const [notif, setNotif] = useState<string>("default");
  useEffect(() => {
    setNotif(typeof Notification !== "undefined" ? Notification.permission : "unsupported");
  }, []);

  const checkout = async () => {
    if (!choice) return;
    setBusy(true);
    try {
      const res = await fetch("/api/billing/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tier: choice.tier, method }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      if (data.url) window.location.href = data.url;
      else if (data.demo) {
        setTier(choice.tier);
        toast({ tone: "sucesso", title: `Plano ${choice.name} ativo (demo)`, body: "Configura o Stripe para cobranças reais." });
        setChoice(null);
      }
    } catch (e) {
      toast({ tone: "aviso", title: "Pagamento indisponível", body: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const exportAll = () => {
    const state = useApp.getState();
    const data = { exportedAt: new Date().toISOString(), profile: state.profile, accounts: state.accounts, trades: state.trades, positions: state.positions, journal: state.journal, plan: state.plan, checkins: state.checkins };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
    Object.assign(document.createElement("a"), { href: url, download: "tradx-vaelor-dados.json" }).click();
    URL.revokeObjectURL(url);
  };

  const deleteAccount = async () => {
    if (!confirm("Eliminar a conta apaga TODOS os teus dados (trades, diário, áudios). Continuar?")) return;
    const sb = getSupabase();
    if (sb && mode === "cloud") {
      const { error } = await sb.rpc("delete_my_account");
      if (error) return toast({ tone: "erro", title: "Não foi possível eliminar", body: error.message });
      await sb.auth.signOut();
    }
    resetAll();
    localStorage.removeItem("tradx-vaelor");
    router.push("/");
  };

  return (
    <>
      <Suspense fallback={null}><PaymentNotice /></Suspense>
      <PageTitle title="Definições" subtitle="Perfil, subscrição e dados" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Perfil" icon={<User size={16} />} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nome"><Input value={name} onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() && updateProfile({ name: name.trim() })} /></Field>
            <Field label="Email"><Input value={profile.email || "—"} disabled /></Field>
            <Field label="Fuso horário"><Input value={profile.timezone} onChange={(e) => updateProfile({ timezone: e.target.value })} /></Field>
            <Field label="Mostrar preços em">
              <Select value={profile.currencyDisplay} onChange={(e) => updateProfile({ currencyDisplay: e.target.value as "USD" | "MZN" })}>
                <option value="USD">Dólares (USD)</option>
                <option value="MZN">Meticais (MZN)</option>
              </Select>
            </Field>
          </div>
        </Card>
        <Card>
          <CardHeader title="Aparência e app" icon={<Bell size={16} />} />
          <div className="space-y-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-n-700">Tema</span>
              <ThemePicker />
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-n-700">Alertas de drawdown no dispositivo (70% e 90%)</span>
              <Button size="sm" disabled={notif !== "default"} onClick={async () => setNotif(await Notification.requestPermission())}>
                {notif === "granted" ? "Ativos" : notif === "denied" ? "Bloqueados" : notif === "unsupported" ? "Indisponível" : "Ativar"}
              </Button>
            </div>
            <div className="flex items-start gap-3 rounded-xl border border-n-200 p-3 text-xs text-n-500">
              <Smartphone size={16} className="shrink-0 text-n-600" />
              Instala o TRADX VAELOR no telemóvel: no browser, “Adicionar ao ecrã principal”. Abre direto no diário por voz.
            </div>
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Subscrição"
          subtitle={`Plano atual: ${profile.tier === "trial" ? "Trial (14 dias, sem cartão)" : profile.tier} · ${profile.aiCreditsUsed}/${creditsFor(profile.tier)} créditos de IA este mês`}
          icon={<CreditCard size={16} />}
        />
        <PricingGrid onChoose={setChoice} currentTier={profile.tier} ctaLabel="Escolher plano" />
      </Card>

      <Card>
        <CardHeader title="Os teus dados" subtitle={mode === "cloud" ? "Guardados no Supabase com Row Level Security" : "Modo demo: guardados só neste browser"} icon={<Database size={16} />} />
        <div className="flex flex-wrap gap-2">
          <Button onClick={exportAll}><Download size={15} /> Exportar tudo (JSON)</Button>
          {mode === "demo" && <Button onClick={() => { startDemo(profile.name); toast({ title: "Dados demo recarregados" }); }}>Recarregar dados demo</Button>}
          <Button variant="danger" onClick={deleteAccount}><Trash2 size={15} /> Eliminar conta e dados</Button>
        </div>
      </Card>

      <Modal
        open={!!choice}
        onClose={() => setChoice(null)}
        title={`Subscrever ${choice?.name ?? ""}`}
        size="sm"
        footer={<><Button variant="ghost" onClick={() => setChoice(null)}>Cancelar</Button><Button variant="primary" onClick={checkout} disabled={busy}>{busy ? "A abrir…" : "Continuar"}</Button></>}
      >
        <p className="mb-3 text-sm text-n-700">Método de pagamento</p>
        <Segmented size="md" value={method} onChange={setMethod} options={[{ value: "card", label: "Cartão" }, { value: "mpesa", label: "M-Pesa" }, { value: "emola", label: "e-Mola" }]} />
        <p className="mt-3 text-xs text-n-500">
          {method === "card" ? "Pagamento seguro via Stripe. Cancela quando quiseres." : "Pagamento local via agregador — em validação. Vais ser avisado quando estiver disponível."}
        </p>
      </Modal>
    </>
  );
}
