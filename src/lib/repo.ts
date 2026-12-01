"use client";
// Sincronização com o Supabase (modo cloud). Mapeia camelCase <-> snake_case.
import { getSupabase } from "./supabase/client";
import type { Account, DailyCheckin, JournalEntry, Profile, Trade, TradingPlan } from "./types";

type Row = Record<string, unknown>;

const accountFromRow = (r: Row): Account => {
  const pr = (Array.isArray(r.prop_rules) ? r.prop_rules[0] : r.prop_rules) as Row | null;
  return {
    id: r.id as string,
    name: r.name as string,
    broker: r.broker as string,
    currency: r.currency as string,
    initialBalance: Number(r.initial_balance),
    type: r.type as Account["type"],
    createdAt: r.created_at as string,
    propRules: pr
      ? {
          dailyDrawdownPct: Number(pr.daily_drawdown_pct),
          maxDrawdownPct: Number(pr.max_drawdown_pct),
          profitTargetPct: Number(pr.profit_target_pct),
        }
      : undefined,
  };
};

const tradeFromRow = (r: Row): Trade => {
  const s = (Array.isArray(r.trade_states) ? r.trade_states[0] : r.trade_states) as Row | null;
  return {
    id: r.id as string,
    accountId: r.account_id as string,
    symbol: r.symbol as string,
    direction: r.direction as Trade["direction"],
    entry: Number(r.entry),
    exit: Number(r.exit),
    lots: Number(r.lots),
    risk: Number(r.risk),
    pnl: Number(r.pnl),
    openedAt: r.opened_at as string,
    closedAt: r.closed_at as string,
    setup: (r.setup as string) ?? undefined,
    notes: (r.notes as string) ?? undefined,
    tags: (r.tags as string[]) ?? [],
    source: r.source as Trade["source"],
    stage: (r.stage as Trade["stage"]) ?? "fechado",
    strategy: (r.strategy as Trade["strategy"]) ?? undefined,
    concepts: (r.concepts as string[] | null)?.length ? (r.concepts as string[]) : undefined,
    stopLoss: r.stop_loss == null ? undefined : Number(r.stop_loss),
    takeProfit: r.take_profit == null ? undefined : Number(r.take_profit),
    shots: r.shot_before || r.shot_after
      ? { before: (r.shot_before as string) ?? undefined, after: (r.shot_after as string) ?? undefined }
      : undefined,
    state: s
      ? {
          emotion: Number(s.emotion),
          focus: Number(s.focus),
          confidence: Number(s.confidence),
          checklistDone: Boolean(s.checklist_done),
        }
      : undefined,
  };
};

const journalFromRow = (r: Row): JournalEntry => ({
  id: r.id as string,
  tradeId: (r.trade_id as string) ?? undefined,
  createdAt: r.created_at as string,
  transcript: r.transcript as string,
  mistake: (r.mistake as string) ?? null,
  emotion: (r.emotion as number) ?? null,
  emotionLabel: (r.emotion_label as string) ?? null,
  checklistFollowed: (r.checklist_followed as boolean) ?? null,
  tags: (r.tags as string[]) ?? [],
  lesson: (r.lesson as string) ?? null,
  confirmed: Boolean(r.confirmed),
  audioPath: (r.audio_path as string) ?? undefined,
});

export async function loadCloud(): Promise<{
  profile: Partial<Profile>;
  accounts: Account[];
  trades: Trade[];
  positions: Trade[];
  journal: JournalEntry[];
  plan: TradingPlan | null;
  checkins: DailyCheckin[];
  aiUsed: number;
} | null> {
  const sb = getSupabase();
  if (!sb) return null;
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return null;
  const period = new Date().toISOString().slice(0, 7);
  const [prof, accs, trs, jr, plan, chk, cred] = await Promise.all([
    sb.from("profiles").select("*").single(),
    sb.from("accounts").select("*, prop_rules(*)").order("created_at"),
    sb.from("trades").select("*, trade_states(*)").order("closed_at", { ascending: false }).limit(5000),
    sb.from("journal_entries").select("*").order("created_at", { ascending: false }),
    sb.from("plans").select("*, checklist_items(*)").maybeSingle(),
    sb.from("daily_checkins").select("*").order("date", { ascending: false }).limit(120),
    sb.from("ai_credits").select("used").eq("period", period).maybeSingle(),
  ]);
  const p = prof.data as Row | null;
  const pl = plan.data as Row | null;
  const allTrades = ((trs.data as Row[]) ?? []).map(tradeFromRow);
  return {
    profile: p
      ? {
          name: p.name as string,
          email: auth.user.email ?? "",
          tier: p.tier as Profile["tier"],
          trialEndsAt: p.trial_ends_at as string,
          timezone: p.timezone as string,
          currencyDisplay: p.currency_display as Profile["currencyDisplay"],
        }
      : { email: auth.user.email ?? "" },
    accounts: ((accs.data as Row[]) ?? []).map(accountFromRow),
    trades: allTrades.filter((t) => t.stage === "fechado"),
    positions: allTrades.filter((t) => t.stage !== "fechado"),
    journal: ((jr.data as Row[]) ?? []).map(journalFromRow),
    plan: pl
      ? {
          rules: (pl.rules as string[]) ?? [],
          maxRiskPerTradePct: Number(pl.max_risk_per_trade_pct),
          maxDailyRiskPct: Number(pl.max_daily_risk_pct),
          maxTradesPerDay: Number(pl.max_trades_per_day),
          allowedSessions: (pl.allowed_sessions as TradingPlan["allowedSessions"]) ?? [],
          allowedSymbols: (pl.allowed_symbols as string[]) ?? [],
          checklist: (((pl.checklist_items as Row[]) ?? []) as Row[])
            .map((c) => ({ id: c.id as string, label: c.label as string, order: Number(c.order) }))
            .sort((a, b) => a.order - b.order),
        }
      : null,
    checkins: ((chk.data as Row[]) ?? []).map((c) => ({
      date: c.date as string,
      emotion: Number(c.emotion),
      focus: Number(c.focus),
      confidence: Number(c.confidence),
      checked: (c.checked as string[]) ?? [],
      note: (c.note as string) ?? undefined,
    })),
    aiUsed: Number((cred.data as Row | null)?.used ?? 0),
  };
}

async function run(label: string, p: PromiseLike<{ error: { message: string } | null }>) {
  const { error } = await p;
  if (error) throw new Error(`${label}: ${error.message}`);
}

let warnedNoStrategyColumns = false;

export const cloud = {
  async upsertTrades(trades: Trade[]) {
    const sb = getSupabase();
    if (!sb || !trades.length) return;
    const rows = trades.map((t) => ({
          id: t.id,
          account_id: t.accountId,
          symbol: t.symbol,
          direction: t.direction,
          entry: t.entry,
          exit: t.exit,
          lots: t.lots,
          risk: t.risk,
          pnl: t.pnl,
          opened_at: t.openedAt,
          closed_at: t.closedAt,
          setup: t.setup ?? null,
          notes: t.notes ?? null,
          tags: t.tags,
          source: t.source,
          stage: t.stage ?? "fechado",
          strategy: t.strategy ?? null,
          concepts: t.concepts ?? [],
          stop_loss: t.stopLoss ?? null,
          take_profit: t.takeProfit ?? null,
          shot_before: t.shots?.before ?? null,
          shot_after: t.shots?.after ?? null,
        }));
    const { error } = await sb.from("trades").upsert(rows);
    if (error) {
      // migração 0005 ainda não aplicada: grava sem estratégia/conceitos em vez de perder o trade
      if (/strategy|concepts/.test(error.message)) {
        if (!warnedNoStrategyColumns) {
          warnedNoStrategyColumns = true;
          console.warn("TRADX: colunas strategy/concepts em falta — aplica supabase/migrations/0005_trade_strategy.sql");
        }
        await run("trades", sb.from("trades").upsert(rows.map(({ strategy: _s, concepts: _c, ...rest }) => rest)));
      } else throw new Error(`trades: ${error.message}`);
    }
    const states = trades.filter((t) => t.state);
    if (states.length)
      await run(
        "trade_states",
        sb.from("trade_states").upsert(
          states.map((t) => ({
            trade_id: t.id,
            emotion: t.state!.emotion,
            focus: t.state!.focus,
            confidence: t.state!.confidence,
            checklist_done: t.state!.checklistDone,
          })),
        ),
      );
  },
  async deleteTrade(id: string) {
    const sb = getSupabase();
    if (sb) await run("trades", sb.from("trades").delete().eq("id", id));
  },
  async upsertAccount(a: Account) {
    const sb = getSupabase();
    if (!sb) return;
    await run(
      "accounts",
      sb.from("accounts").upsert({
        id: a.id,
        name: a.name,
        broker: a.broker,
        currency: a.currency,
        initial_balance: a.initialBalance,
        type: a.type,
      }),
    );
    if (a.propRules)
      await run(
        "prop_rules",
        sb.from("prop_rules").upsert({
          account_id: a.id,
          daily_drawdown_pct: a.propRules.dailyDrawdownPct,
          max_drawdown_pct: a.propRules.maxDrawdownPct,
          profit_target_pct: a.propRules.profitTargetPct,
        }),
      );
    else await run("prop_rules", sb.from("prop_rules").delete().eq("account_id", a.id));
  },
  async deleteAccount(id: string) {
    const sb = getSupabase();
    if (sb) await run("accounts", sb.from("accounts").delete().eq("id", id));
  },
  async upsertJournal(j: JournalEntry) {
    const sb = getSupabase();
    if (!sb) return;
    await run(
      "journal",
      sb.from("journal_entries").upsert({
        id: j.id,
        trade_id: j.tradeId ?? null,
        transcript: j.transcript,
        mistake: j.mistake,
        emotion: j.emotion,
        emotion_label: j.emotionLabel,
        checklist_followed: j.checklistFollowed,
        tags: j.tags,
        lesson: j.lesson,
        confirmed: j.confirmed,
        audio_path: j.audioPath ?? null,
        created_at: j.createdAt,
      }),
    );
  },
  /** Envia o áudio para o bucket privado journal-audio/{user_id}/{id}.webm */
  async uploadAudio(id: string, blob: Blob): Promise<string | undefined> {
    const sb = getSupabase();
    if (!sb) return undefined;
    const { data } = await sb.auth.getUser();
    if (!data.user) return undefined;
    const path = `${data.user.id}/${id}.webm`;
    const { error } = await sb.storage.from("journal-audio").upload(path, blob, { contentType: blob.type || "audio/webm", upsert: true });
    if (error) throw new Error(`áudio: ${error.message}`);
    return path;
  },
  async deleteJournal(id: string) {
    const sb = getSupabase();
    if (sb) await run("journal", sb.from("journal_entries").delete().eq("id", id));
  },
  async savePlan(plan: TradingPlan) {
    const sb = getSupabase();
    if (!sb) return;
    const { data, error } = await sb
      .from("plans")
      .upsert(
        {
          rules: plan.rules,
          max_risk_per_trade_pct: plan.maxRiskPerTradePct,
          max_daily_risk_pct: plan.maxDailyRiskPct,
          max_trades_per_day: plan.maxTradesPerDay,
          allowed_sessions: plan.allowedSessions,
          allowed_symbols: plan.allowedSymbols,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" },
      )
      .select("id")
      .single();
    if (error) throw new Error(`plans: ${error.message}`);
    const planId = (data as Row).id as string;
    await run("checklist", sb.from("checklist_items").delete().eq("plan_id", planId));
    if (plan.checklist.length)
      await run(
        "checklist",
        sb.from("checklist_items").insert(
          plan.checklist.map((c, i) => ({ plan_id: planId, label: c.label, order: i + 1 })),
        ),
      );
  },
  async saveCheckin(c: DailyCheckin) {
    const sb = getSupabase();
    if (!sb) return;
    await run(
      "checkin",
      sb.from("daily_checkins").upsert(
        {
          date: c.date,
          emotion: c.emotion,
          focus: c.focus,
          confidence: c.confidence,
          checked: c.checked,
          note: c.note ?? null,
        },
        { onConflict: "user_id,date" },
      ),
    );
  },
  async updateProfile(p: Partial<Profile>) {
    const sb = getSupabase();
    if (!sb) return;
    const { data } = await sb.auth.getUser();
    if (!data.user) return;
    const patch: Row = {};
    if (p.name !== undefined) patch.name = p.name;
    if (p.timezone !== undefined) patch.timezone = p.timezone;
    if (p.currencyDisplay !== undefined) patch.currency_display = p.currencyDisplay;
    if (Object.keys(patch).length)
      await run("profile", sb.from("profiles").update(patch).eq("id", data.user.id));
  },
};
