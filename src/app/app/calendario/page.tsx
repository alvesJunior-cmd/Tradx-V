"use client";
import { useMemo, useState } from "react";
import { useScopedAccounts, useScopedTrades } from "@/lib/store";
import { dayKey, kpis, type DailyResult } from "@/lib/metrics";
import { money, pct } from "@/lib/format";
import { Card, CardHeader, Money } from "@/components/ui";
import { MonthCalendar } from "@/components/month-calendar";
import { TradesTable } from "@/components/trades-table";
import { PageTitle } from "@/components/app-shell";

export default function CalendarioPage() {
  const trades = useScopedTrades();
  const accounts = useScopedAccounts();
  const cur = accounts[0]?.currency ?? "USD";
  const [day, setDay] = useState<string | null>(dayKey(new Date()));
  const [result, setResult] = useState<DailyResult | undefined>();
  const dayTrades = useMemo(() => trades.filter((t) => dayKey(t.closedAt) === day), [trades, day]);
  const k = kpis(dayTrades);

  return (
    <>
      <PageTitle title="Calendário" subtitle="Take Profit e Loss Trade por dia — os mesmos números do dashboard" />
      <div className="grid gap-4 xl:grid-cols-[1fr_24rem]">
        <Card>
          <MonthCalendar
            trades={trades}
            currency={cur}
            selected={day}
            onSelectDay={(d, r) => {
              setDay(d);
              setResult(r);
            }}
          />
        </Card>
        <Card>
          <CardHeader
            title={day ? new Date(day + "T12:00:00").toLocaleDateString("pt-PT", { weekday: "long", day: "numeric", month: "long" }) : "Escolhe um dia"}
            subtitle={result ? result.status : dayTrades.length ? undefined : "Sem operações"}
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
          <TradesTable trades={dayTrades} compact />
        </Card>
      </div>
    </>
  );
}
