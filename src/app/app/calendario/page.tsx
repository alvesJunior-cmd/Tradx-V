"use client";
import { useEffect, useMemo, useState } from "react";
import { Camera } from "lucide-react";
import { useApp, useScopedAccounts, useScopedTrades } from "@/lib/store";
import { dailyResults, dayKey, kpis } from "@/lib/metrics";
import { money, pct } from "@/lib/format";
import { hasShots } from "@/lib/shots";
import { Card, CardHeader, Money, StatusText } from "@/components/ui";
import { MonthCalendar } from "@/components/month-calendar";
import { TradesTable } from "@/components/trades-table";
import { ShotImage } from "@/components/shots";
import { PageTitle } from "@/components/app-shell";

export default function CalendarioPage() {
  const trades = useScopedTrades();
  const accounts = useScopedAccounts();
  const openViewer = useApp((s) => s.openViewer);
  const cur = accounts[0]?.currency ?? "USD";
  const [day, setDay] = useState<string | null>(dayKey(new Date()));

  // ?dia=YYYY-MM-DD (clique num dia do calendário do Início)
  useEffect(() => {
    const d = new URLSearchParams(window.location.search).get("dia");
    if (d && /^\d{4}-\d{2}-\d{2}$/.test(d)) setDay(d);
  }, []);

  const result = useMemo(() => (day ? dailyResults(trades).get(day) : undefined), [trades, day]);
  const dayTrades = useMemo(() => trades.filter((t) => dayKey(t.closedAt) === day), [trades, day]);
  const withShots = dayTrades.filter((t) => hasShots(t.shots));
  const k = kpis(dayTrades);

  return (
    <>
      <PageTitle title="Calendário" subtitle="Take Profit e Loss Trade por dia — os mesmos números do dashboard" />
      <div className="grid gap-4 xl:grid-cols-[1fr_24rem]">
        <Card>
          <MonthCalendar trades={trades} currency={cur} selected={day} onSelectDay={(d) => setDay(d)} />
        </Card>
        <Card>
          <CardHeader
            title={day ? new Date(day + "T12:00:00").toLocaleDateString("pt-PT", { weekday: "long", day: "numeric", month: "long" }) : "Escolhe um dia"}
            subtitle={result ? <StatusText status={result.status} className="text-xs" /> : "Sem operações"}
          />
          {dayTrades.length > 0 && (
            <div className="mb-4 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl border border-n-200 p-3">
                <p className="text-[11px] text-n-500">Resultado</p>
                <Money value={k.netPnl} className="mt-1 block font-semibold">{money(k.netPnl, cur, { sign: true })}</Money>
              </div>
              <div className="rounded-xl border border-n-200 p-3">
                <p className="text-[11px] text-n-500">Trades</p>
                <p className="tnum mt-1 font-semibold text-n-950">{k.trades}</p>
              </div>
              <div className="rounded-xl border border-n-200 p-3">
                <p className="text-[11px] text-n-500">Win rate</p>
                <p className="tnum mt-1 font-semibold text-n-950">{pct(k.winRate, 0)}</p>
              </div>
            </div>
          )}
          {withShots.length > 0 && (
            <div className="mb-4">
              <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-n-600"><Camera size={13} /> Screenshots do dia</p>
              <div className="grid grid-cols-2 gap-2">
                {withShots.map((t) => (
                  <button key={t.id} onClick={() => openViewer(t.id)} className="group overflow-hidden rounded-xl border border-n-200 text-left hover:border-n-400">
                    <div className="relative aspect-video bg-black">
                      <ShotImage shotRef={t.shots?.after ?? t.shots?.before} alt={`${t.symbol} screenshot`} className="h-full w-full" />
                      {t.shots?.before && t.shots?.after && (
                        <ShotImage shotRef={t.shots.before} alt={`${t.symbol} antes`} className="absolute inset-0 h-full w-full opacity-0 transition group-hover:opacity-100" />
                      )}
                    </div>
                    <p className="flex items-center justify-between gap-1 px-2 py-1.5 text-[11px]">
                      <span className="font-medium text-n-900">{t.symbol}</span>
                      <StatusText status={t.pnl >= 0 ? "Take Profit" : "Loss Trade"} className="text-[11px]" />
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}
          <TradesTable trades={dayTrades} compact />
        </Card>
      </div>
    </>
  );
}
