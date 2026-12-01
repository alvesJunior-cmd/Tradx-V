"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { cn } from "./ui";
import { dailyResults, dayKey, monthGrid, WEEKDAYS, type DailyResult } from "@/lib/metrics";
import { money, monthLabel } from "@/lib/format";
import type { Trade } from "@/lib/types";

/**
 * Calendário mensal — regras obrigatórias do PRD §7:
 * Take Profit = célula #E5E5E5 texto preto; Loss Trade = #525252 texto claro;
 * sem operações = #0A0A0A; nunca verde/vermelho; semana seg-dom; datas reais.
 */
export function MonthCalendar({
  trades,
  compact = false,
  currency = "USD",
  onSelectDay,
  selected,
}: {
  trades: Trade[];
  compact?: boolean;
  currency?: string;
  onSelectDay?: (day: string, result: DailyResult | undefined) => void;
  selected?: string | null;
}) {
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  // dia escolhido fora do mês visível (ex.: vindo de /app/calendario?dia=…): salta para esse mês
  useEffect(() => {
    if (!selected) return;
    const [y, m] = selected.split("-").map(Number);
    setYm((cur) => (cur.y === y && cur.m === m - 1 ? cur : { y, m: m - 1 }));
  }, [selected]);
  const daily = useMemo(() => dailyResults(trades), [trades]);
  const cells = monthGrid(ym.y, ym.m);
  const today = dayKey(now);

  const monthTotal = useMemo(() => {
    let pnl = 0, tp = 0, loss = 0;
    for (const c of cells) {
      if (!c) continue;
      const d = daily.get(dayKey(c));
      if (!d) continue;
      pnl += d.pnl;
      if (d.status === "Take Profit") tp++;
      else loss++;
    }
    return { pnl, tp, loss };
  }, [cells, daily]);

  const shift = (delta: number) =>
    setYm(({ y, m }) => {
      const d = new Date(y, m + delta, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <button onClick={() => shift(-1)} className="rounded-lg p-1.5 text-n-600 hover:bg-n-100 hover:text-n-950" aria-label="Mês anterior">
            <ChevronLeft size={16} />
          </button>
          <span className={cn("min-w-32 text-center font-medium text-n-950", compact ? "text-sm" : "text-base")}>{monthLabel(ym.y, ym.m)}</span>
          <button onClick={() => shift(1)} className="rounded-lg p-1.5 text-n-600 hover:bg-n-100 hover:text-n-950" aria-label="Mês seguinte">
            <ChevronRight size={16} />
          </button>
        </div>
        <div className="text-right text-xs">
          <span className="text-n-500">P&L líquido </span>
          <span className={cn("tnum font-medium", monthTotal.pnl >= 0 ? "text-tp" : "text-loss")}>
            {money(monthTotal.pnl, currency, { sign: true, compact })}
          </span>
        </div>
      </div>

      <div className={cn("grid grid-cols-7", compact ? "gap-1" : "gap-1.5")}>
        {WEEKDAYS.map((w) => (
          <div key={w} className="pb-1 text-center text-[11px] font-medium text-n-500">{w}</div>
        ))}
        {cells.map((c, i) => {
          if (!c) return <div key={`e${i}`} />;
          const k = dayKey(c);
          const d = daily.get(k);
          const isTp = d?.status === "Take Profit";
          return (
            <button
              key={k}
              type="button"
              onClick={() => onSelectDay?.(k, d)}
              className={cn(
                "relative flex flex-col rounded-lg text-left transition outline-none focus-visible:ring-2 focus-visible:ring-n-700",
                // container: o valor do dia escala com a largura real da célula (cqw)
                compact ? "aspect-square p-1 [container-type:inline-size]" : "min-h-20 p-2",
                !d && "bg-n-50 text-n-500 hover:bg-n-100",
                d && isTp && "bg-n-800 text-black hover:brightness-105",
                d && !isTp && "bg-n-400 text-n-950 hover:brightness-110",
                k === today && "ring-1 ring-n-600",
                selected === k && "ring-2 ring-n-950",
              )}
              aria-label={`${k}${d ? `, ${d.status}, ${money(d.pnl, currency)}` : ", sem operações"}`}
            >
              <span className={cn("tnum font-medium", compact ? "text-[11px]" : "text-xs")}>{c.getDate()}</span>
              {d && compact && (
                // sem símbolo da moeda: a cor da célula já diz TP/Loss e assim o valor cabe inteiro
                <span className="tnum mt-auto block truncate font-semibold leading-tight tracking-tight text-[clamp(8px,25cqw,12px)]" title={`${money(d.pnl, currency, { sign: true })} · ${d.trades} trade${d.trades > 1 ? "s" : ""}`}>
                  {money(d.pnl, currency, { sign: true, short: true, noSymbol: true })}
                </span>
              )}
              {d && !compact && (
                <span className="mt-auto">
                  <span className="tnum block text-[13px] font-semibold leading-tight">{money(d.pnl, currency, { sign: true, compact: true })}</span>
                  <span className="text-[10px] opacity-75">{d.trades} trade{d.trades > 1 ? "s" : ""}</span>
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-n-600">
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-n-800" /> Take Profit
          <span className="tnum text-n-500">({monthTotal.tp})</span>
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-n-400" /> Loss Trade
          <span className="tnum text-n-500">({monthTotal.loss})</span>
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm border border-n-200 bg-n-50" /> Sem operações
        </span>
      </div>
    </div>
  );
}
