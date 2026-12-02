import Papa from "papaparse";
import type { Trade } from "./types";
import { norm, rowsToTrades, type ImportResult } from "./statement";

// Importação CSV: aceita o histórico do MT4/MT5 e o modelo TRADX VAELOR.
// As regras (risco pelo stop, comissões, filtros) são as mesmas do HTML/PDF: ver statement.ts.

export type { ImportResult };

export function parseTradesCsv(text: string, accountId: string): ImportResult {
  const parsed = Papa.parse<Record<string, string>>(text, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (() => {
      const seen = new Map<string, number>();
      return (h: string) => {
        const k = norm(h);
        const n = seen.get(k) ?? 0;
        seen.set(k, n + 1);
        return n === 0 ? h.trim() : `${k}_${n}`;
      };
    })(),
  });
  return rowsToTrades(parsed.data, accountId);
}

export function tradesToCsv(trades: Trade[]): string {
  return Papa.unparse(
    trades.map((t) => ({
      symbol: t.symbol,
      direction: t.direction,
      entry: t.entry,
      exit: t.exit,
      lots: t.lots,
      risk: t.risk,
      pnl: t.pnl,
      status: t.pnl >= 0 ? "Take Profit" : "Loss Trade",
      opened_at: t.openedAt,
      closed_at: t.closedAt,
      setup: t.setup ?? "",
      tags: t.tags.join("|"),
      emotion: t.state?.emotion ?? "",
      focus: t.state?.focus ?? "",
      confidence: t.state?.confidence ?? "",
      checklist_done: t.state ? (t.state.checklistDone ? "sim" : "não") : "",
    })),
  );
}

export const CSV_TEMPLATE =
  "symbol,direction,entry,exit,lots,risk,pnl,opened_at,closed_at,setup\n" +
  "XAUUSD,buy,2650.10,2662.40,0.50,500,615,2026-11-20T09:15:00Z,2026-11-20T11:02:00Z,Pullback\n" +
  "EURUSD,sell,1.08520,1.08710,1.00,190,-190,2026-11-21T13:40:00Z,2026-11-21T14:05:00Z,Rompimento\n";
