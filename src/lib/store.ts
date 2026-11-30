"use client";
import { useEffect, useMemo, useState } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { buildDemo, DEMO_PLAN } from "./demo-data";
import { cloud, loadCloud } from "./repo";
import { uid } from "./format";
import { creditsFor, TRIAL_DAYS } from "./plans";
import type {
  Account,
  AiMessage,
  DailyCheckin,
  JournalEntry,
  PlanTier,
  Profile,
  Trade,
  TradingPlan,
} from "./types";

export type Mode = "demo" | "cloud";

export interface Toast {
  id: string;
  title: string;
  body?: string;
  tone?: "info" | "aviso" | "erro" | "sucesso";
}

interface State {
  mode: Mode;
  profile: Profile;
  accounts: Account[];
  trades: Trade[];
  journal: JournalEntry[];
  plan: TradingPlan;
  checkins: DailyCheckin[];
  aiMessages: AiMessage[];
  activeAccountId: string | "all";
  toasts: Toast[];
  voiceOpen: boolean;
  paletteOpen: boolean;
  tradeFormOpen: boolean;
  editingTradeId: string | null;
  dismissedAlerts: string[];

  // ações
  startDemo: (name?: string) => void;
  startEmpty: (name?: string) => void;
  hydrateCloud: () => Promise<void>;
  setActiveAccount: (id: string | "all") => void;
  addTrades: (t: Trade[]) => void;
  updateTrade: (t: Trade) => void;
  deleteTrade: (id: string) => void;
  upsertAccount: (a: Account) => void;
  deleteAccount: (id: string) => void;
  upsertJournal: (j: JournalEntry) => void;
  deleteJournal: (id: string) => void;
  savePlan: (p: TradingPlan) => void;
  saveCheckin: (c: DailyCheckin) => void;
  pushAiMessage: (m: Omit<AiMessage, "id" | "createdAt">) => AiMessage;
  clearAi: () => void;
  useAiCredit: (n?: number) => boolean;
  setTier: (t: PlanTier) => void;
  updateProfile: (p: Partial<Profile>) => void;
  toast: (t: Omit<Toast, "id">) => void;
  dismissToast: (id: string) => void;
  dismissAlert: (key: string) => void;
  setVoiceOpen: (v: boolean) => void;
  setPaletteOpen: (v: boolean) => void;
  openTradeForm: (editId?: string | null) => void;
  closeTradeForm: () => void;
  resetAll: () => void;
}

const period = () => new Date().toISOString().slice(0, 7);

const freshProfile = (name = "Trader"): Profile => ({
  name,
  email: "",
  locale: "pt-PT",
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Africa/Maputo",
  tier: "trial",
  trialEndsAt: new Date(Date.now() + TRIAL_DAYS * 864e5).toISOString(),
  aiCreditsUsed: 0,
  aiCreditsPeriod: period(),
  currencyDisplay: "USD",
});

const EMPTY_PLAN: TradingPlan = { ...DEMO_PLAN, rules: [], checklist: DEMO_PLAN.checklist };

export const useApp = create<State>()(
  persist(
    (set, get) => {
      /** Executa a sincronização cloud sem bloquear a UI; mostra erro se falhar. */
      const sync = (fn: () => Promise<void>) => {
        if (get().mode !== "cloud") return;
        fn().catch((e: Error) =>
          get().toast({ tone: "erro", title: "Falha ao sincronizar", body: e.message }),
        );
      };

      return {
        mode: "demo",
        profile: freshProfile(),
        accounts: [],
        trades: [],
        journal: [],
        plan: EMPTY_PLAN,
        checkins: [],
        aiMessages: [],
        activeAccountId: "all",
        toasts: [],
        voiceOpen: false,
        paletteOpen: false,
        tradeFormOpen: false,
        editingTradeId: null,
        dismissedAlerts: [],

        startDemo: (name) => {
          const d = buildDemo();
          set({
            mode: "demo",
            profile: { ...freshProfile(name || "Trader Demo"), email: "demo@tradxvaelor.app" },
            accounts: d.accounts,
            trades: d.trades,
            journal: d.journal,
            plan: d.plan,
            checkins: d.checkins,
            aiMessages: [],
            activeAccountId: "all",
            dismissedAlerts: [],
          });
        },
        startEmpty: (name) =>
          set({
            mode: "demo",
            profile: freshProfile(name),
            accounts: [],
            trades: [],
            journal: [],
            plan: EMPTY_PLAN,
            checkins: [],
            aiMessages: [],
          }),

        hydrateCloud: async () => {
          const data = await loadCloud();
          if (!data) return;
          set((s) => ({
            mode: "cloud",
            profile: {
              ...s.profile,
              ...data.profile,
              aiCreditsUsed: data.aiUsed,
              aiCreditsPeriod: period(),
            } as Profile,
            accounts: data.accounts,
            trades: data.trades,
            journal: data.journal,
            plan: data.plan ?? EMPTY_PLAN,
            checkins: data.checkins,
          }));
        },

        setActiveAccount: (id) => set({ activeAccountId: id }),

        addTrades: (t) => {
          set((s) => ({ trades: [...t, ...s.trades] }));
          sync(() => cloud.upsertTrades(t));
        },
        updateTrade: (t) => {
          set((s) => ({ trades: s.trades.map((x) => (x.id === t.id ? t : x)) }));
          sync(() => cloud.upsertTrades([t]));
        },
        deleteTrade: (id) => {
          set((s) => ({ trades: s.trades.filter((x) => x.id !== id) }));
          sync(() => cloud.deleteTrade(id));
        },

        upsertAccount: (a) => {
          set((s) => ({
            accounts: s.accounts.some((x) => x.id === a.id)
              ? s.accounts.map((x) => (x.id === a.id ? a : x))
              : [...s.accounts, a],
          }));
          sync(() => cloud.upsertAccount(a));
        },
        deleteAccount: (id) => {
          set((s) => ({
            accounts: s.accounts.filter((x) => x.id !== id),
            trades: s.trades.filter((t) => t.accountId !== id),
            activeAccountId: s.activeAccountId === id ? "all" : s.activeAccountId,
          }));
          sync(() => cloud.deleteAccount(id));
        },

        upsertJournal: (j) => {
          set((s) => ({
            journal: s.journal.some((x) => x.id === j.id)
              ? s.journal.map((x) => (x.id === j.id ? j : x))
              : [j, ...s.journal],
          }));
          sync(() => cloud.upsertJournal(j));
        },
        deleteJournal: (id) => {
          set((s) => ({ journal: s.journal.filter((x) => x.id !== id) }));
          sync(() => cloud.deleteJournal(id));
        },

        savePlan: (p) => {
          set({ plan: p });
          sync(() => cloud.savePlan(p));
        },
        saveCheckin: (c) => {
          set((s) => ({ checkins: [c, ...s.checkins.filter((x) => x.date !== c.date)] }));
          sync(() => cloud.saveCheckin(c));
        },

        pushAiMessage: (m) => {
          const msg: AiMessage = { ...m, id: uid(), createdAt: new Date().toISOString() };
          set((s) => ({ aiMessages: [...s.aiMessages, msg].slice(-200) }));
          return msg;
        },
        clearAi: () => set({ aiMessages: [] }),

        /** Créditos locais (demo). No modo cloud o servidor valida via consume_ai_credit. */
        useAiCredit: (n = 1) => {
          const s = get();
          const p =
            s.profile.aiCreditsPeriod === period()
              ? s.profile
              : { ...s.profile, aiCreditsUsed: 0, aiCreditsPeriod: period() };
          if (p.aiCreditsUsed + n > creditsFor(p.tier)) return false;
          set({ profile: { ...p, aiCreditsUsed: p.aiCreditsUsed + n } });
          return true;
        },
        setTier: (tier) => set((s) => ({ profile: { ...s.profile, tier } })),
        updateProfile: (p) => {
          set((s) => ({ profile: { ...s.profile, ...p } }));
          sync(() => cloud.updateProfile(p));
        },

        toast: (t) => {
          const id = uid();
          set((s) => ({ toasts: [...s.toasts, { ...t, id }].slice(-4) }));
          setTimeout(() => get().dismissToast(id), t.tone === "erro" ? 8000 : 4500);
        },
        dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })),
        dismissAlert: (key) => set((s) => ({ dismissedAlerts: [...s.dismissedAlerts, key] })),
        setVoiceOpen: (v) => set({ voiceOpen: v }),
        setPaletteOpen: (v) => set({ paletteOpen: v }),
        openTradeForm: (editId = null) => set({ tradeFormOpen: true, editingTradeId: editId }),
        closeTradeForm: () => set({ tradeFormOpen: false, editingTradeId: null }),
        resetAll: () =>
          set({
            mode: "demo",
            profile: freshProfile(),
            accounts: [],
            trades: [],
            journal: [],
            plan: EMPTY_PLAN,
            checkins: [],
            aiMessages: [],
            activeAccountId: "all",
            dismissedAlerts: [],
          }),
      };
    },
    {
      name: "tradx-vaelor",
      version: 1,
      partialize: (s) => ({
        mode: s.mode,
        profile: s.profile,
        accounts: s.mode === "demo" ? s.accounts : [],
        trades: s.mode === "demo" ? s.trades : [],
        journal: s.mode === "demo" ? s.journal : [],
        plan: s.plan,
        checkins: s.mode === "demo" ? s.checkins : [],
        aiMessages: s.aiMessages,
        activeAccountId: s.activeAccountId,
        dismissedAlerts: s.dismissedAlerts,
      }),
    },
  ),
);

/** Trades filtrados pela conta ativa (seletor do topo). */
export function useScopedTrades() {
  const trades = useApp((s) => s.trades);
  const active = useApp((s) => s.activeAccountId);
  return useMemo(
    () => (active === "all" ? trades : trades.filter((t) => t.accountId === active)),
    [trades, active],
  );
}

export function useScopedAccounts() {
  const accounts = useApp((s) => s.accounts);
  const active = useApp((s) => s.activeAccountId);
  return useMemo(
    () => (active === "all" ? accounts : accounts.filter((a) => a.id === active)),
    [accounts, active],
  );
}

/** true depois de o estado guardado no browser ser carregado (evita piscar de dados vazios). */
export function useHydrated() {
  const [h, setH] = useState(false);
  useEffect(() => {
    const unsub = useApp.persist.onFinishHydration(() => setH(true));
    setH(useApp.persist.hasHydrated());
    return unsub;
  }, []);
  return h;
}
