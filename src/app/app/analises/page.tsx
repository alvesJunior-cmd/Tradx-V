"use client";
import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Printer, Scale } from "lucide-react";
import { useApp, useScopedTrades } from "@/lib/store";
import { breakdowns, filterRange, kpis, whatIfPlan, type Range } from "@/lib/metrics";
import { money, num, pct } from "@/lib/format";
import { Button, Card, CardHeader, Segmented, Select, Stat, cn } from "@/components/ui";
import { BarList } from "@/components/charts";
import { PageTitle } from "@/components/app-shell";

function Heatmap({ rows }: { rows: { key: string; pnl: number; trades: number }[] }) {
  const max = Math.max(...rows.map((r) => Math.abs(r.pnl)), 1);
  const hours = Array.from({ length: 24 }, (_, h) => String(h).padStart(2, "0") + "h");
  return (
    <div className="grid grid-cols-12 gap-1 sm:grid-cols-24" style={{ gridTemplateColumns: undefined }}>
      {hours.map((h) => {
        const r = rows.find((x) => x.key === h);
        const a = r ? Math.abs(r.pnl) / max : 0;
        return (
          <div key={h} className="flex flex-col items-center gap-1">
            <div
              className="h-10 w-full rounded"
              style={{ background: !r ? "var(--color-n-50)" : r.pnl >= 0 ? `color-mix(in srgb, var(--color-n-800) ${Math.round((0.15 + a * 0.85) * 100)}%, transparent)` : `color-mix(in srgb, var(--color-n-400) ${Math.round((0.35 + a * 0.65) * 100)}%, transparent)`, border: "1px solid var(--color-n-200)" }}
              title={r ? `${h}: ${money(r.pnl, "USD", { sign: true })} em ${r.trades} trades` : `${h}: sem trades`}
            />
            <span className="tnum text-[9px] text-n-500">{h.slice(0, 2)}</span>
          </div>
        );
      })}
    </div>
  );
}

function AnalisesInner() {
  const params = useSearchParams();
  const scoped = useScopedTrades();
  const plan = useApp((s) => s.plan);
  const accounts = useApp((s) => s.accounts);
  const [range, setRange] = useState<Range>("90D");
  const [symbol, setSymbol] = useState(params.get("ativo") ?? "");
  const symbols = useMemo(() => [...new Set(scoped.map((t) => t.symbol))].sort(), [scoped]);
  const trades = useMemo(() => filterRange(scoped, range).filter((t) => !symbol || t.symbol === symbol), [scoped, range, symbol]);
  const k = useMemo(() => kpis(trades), [trades]);
  const w = useMemo(() => whatIfPlan(trades, plan, accounts), [trades, plan, accounts]);
  const cur = accounts[0]?.currency ?? "USD";

  return (
    <>
      <PageTitle
        title="Análises"
        subtitle="Onde ganhas e onde perdes — por ativo, sessão, horário, emoção e checklist"
        action={
          <>
            <Select value={symbol} onChange={(e) => setSymbol(e.target.value)} className="w-40">
              <option value="">Todos os ativos</option>
              {symbols.map((s) => <option key={s}>{s}</option>)}
            </Select>
            <Segmented value={range} options={["7D", "30D", "90D", "Tudo"] as const} onChange={setRange} size="md" />
            <Button variant="ghost" onClick={() => window.print()} className="no-print"><Printer size={15} /> PDF</Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="Resultado" value={money(k.netPnl, cur, { sign: true, compact: true })} tone={k.netPnl >= 0 ? "tp" : "loss"} />
        <Stat label="Trades" value={k.trades} sub={`${k.tradingDays} dias`} />
        <Stat label="Win rate" value={pct(k.winRate, 0)} />
        <Stat label="Profit factor" value={k.profitFactor === null ? "∞" : num(k.profitFactor)} />
        <Stat label="Expectativa" value={`${num(k.expectancyR)}R`} sub={money(k.expectancy, cur, { sign: true })} />
        <Stat label="Sequência máx." value={`${k.maxConsecLosses} L`} sub={`${k.maxConsecWins} Take Profit seguidos`} />
      </div>

      {/* E se tivesses seguido o plano? */}
      <Card>
        <CardHeader title="E se tivesses seguido o plano?" subtitle="Trades dentro do plano vs. trades que quebraram alguma regra" icon={<Scale size={16} />} />
        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-n-200 p-4">
            <p className="text-xs text-n-500">Resultado real</p>
            <p className={cn("tnum mt-1 text-2xl font-semibold", w.actual >= 0 ? "text-tp" : "text-loss")}>{money(w.actual, cur, { sign: true })}</p>
            <p className="mt-1 text-xs text-n-500">{trades.length} trades</p>
          </div>
          <div className="rounded-xl border border-n-600 bg-n-100 p-4">
            <p className="text-xs text-n-500">Só dentro do plano</p>
            <p className={cn("tnum mt-1 text-2xl font-semibold", w.planOnly >= 0 ? "text-tp" : "text-loss")}>{money(w.planOnly, cur, { sign: true })}</p>
            <p className="mt-1 text-xs text-n-500">{w.cleanCount} trades · acerto {pct(w.cleanWinRate, 0)}</p>
          </div>
          <div className="rounded-xl border border-n-200 p-4">
            <p className="text-xs text-n-500">Custo das regras quebradas</p>
            <p className={cn("tnum mt-1 text-2xl font-semibold", w.brokenPnl >= 0 ? "text-tp" : "text-loss")}>{money(w.brokenPnl, cur, { sign: true })}</p>
            <p className="mt-1 text-xs text-n-500">{w.brokenCount} trades · acerto {pct(w.brokenWinRate, 0)}</p>
          </div>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card><CardHeader title="Por ativo" /><BarList rows={breakdowns.symbol(trades)} currency={cur} /></Card>
        <Card><CardHeader title="Por sessão" subtitle="Hora de abertura (UTC)" /><BarList rows={breakdowns.session(trades)} currency={cur} /></Card>
        <Card><CardHeader title="Por cumprimento da checklist" /><BarList rows={breakdowns.checklist(trades)} currency={cur} /></Card>
        <Card><CardHeader title="Por emoção antes do trade" subtitle="1 = muito mau · 5 = excelente" /><BarList rows={breakdowns.emotion(trades)} currency={cur} /></Card>
        <Card><CardHeader title="Por dia da semana" /><BarList rows={breakdowns.weekday(trades)} currency={cur} /></Card>
        <Card><CardHeader title="Por setup" /><BarList rows={breakdowns.setup(trades)} currency={cur} /></Card>
      </div>
      <Card>
        <CardHeader title="Mapa por hora de abertura" subtitle="Claro = Take Profit líquido · escuro = Loss Trade líquido (hora local)" />
        <Heatmap rows={breakdowns.hour(trades)} />
      </Card>
    </>
  );
}

export default function AnalisesPage() {
  return (
    <Suspense fallback={null}>
      <AnalisesInner />
    </Suspense>
  );
}
