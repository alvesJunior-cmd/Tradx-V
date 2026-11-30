import Papa from "papaparse";
import type { Trade } from "./types";
import { uid } from "./format";

// Importação CSV: aceita o histórico do MT4/MT5 e o modelo TRADX VAELOR.

const ALIASES: Record<string, string[]> = {
  ticket: ["ticket", "order", "position", "deal", "id"],
  symbol: ["symbol", "item", "instrument", "par", "ativo", "simbolo", "símbolo"],
  direction: ["type", "direction", "side", "direcao", "direção", "tipo"],
  lots: ["size", "volume", "lots", "lot", "lote", "quantity"],
  entry: ["open price", "openprice", "price", "entry", "entrada", "preco entrada", "preço entrada"],
  exit: ["close price", "closeprice", "price_1", "exit", "saida", "saída", "preco saida", "preço saída"],
  sl: ["s/l", "sl", "stop loss", "stoploss", "stop"],
  openedAt: ["open time", "opentime", "time", "opened_at", "abertura", "data abertura"],
  closedAt: ["close time", "closetime", "time_1", "closed_at", "fecho", "data fecho"],
  commission: ["commission", "comissao", "comissão"],
  swap: ["swap"],
  pnl: ["profit", "pnl", "resultado", "p&l", "lucro"],
  risk: ["risk", "risco"],
  setup: ["setup", "comment", "comentario", "comentário", "estrategia", "estratégia"],
};

const norm = (h: string) => h.trim().toLowerCase().replace(/\s+/g, " ");

function pick(row: Record<string, string>, field: string): string | undefined {
  for (const a of ALIASES[field]) {
    const key = Object.keys(row).find((k) => norm(k) === a);
    if (key !== undefined && row[key] !== undefined && String(row[key]).trim() !== "")
      return String(row[key]).trim();
  }
  return undefined;
}

const toNum = (v?: string) => {
  if (v === undefined) return NaN;
  const s = v.replace(/\s/g, "");
  // aceita "1 234,56" e "1,234.56"
  const n = s.includes(",") && !s.includes(".") ? s.replace(",", ".") : s.replace(/,/g, "");
  return Number(n);
};

function toIso(v?: string): string | null {
  if (!v) return null;
  let s = v.trim();
  // MT4/MT5: 2026.11.20 14:32:10
  if (/^\d{4}\.\d{2}\.\d{2}/.test(s)) s = s.replace(/\./g, "-").replace(" ", "T");
  // dd/mm/yyyy hh:mm
  const m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})[ T]?(\d{2}:\d{2}(:\d{2})?)?/);
  if (m) s = `${m[3]}-${m[2]}-${m[1]}T${m[4] ?? "00:00"}`;
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d.toISOString();
}

export interface ImportResult {
  trades: Trade[];
  skipped: { line: number; reason: string }[];
  withoutStop: number;
}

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
  const trades: Trade[] = [];
  const skipped: ImportResult["skipped"] = [];
  let withoutStop = 0;

  parsed.data.forEach((row, i) => {
    const line = i + 2;
    const rawDir = (pick(row, "direction") ?? "").toLowerCase();
    if (rawDir && !/(buy|sell|compra|venda|long|short)/.test(rawDir)) {
      skipped.push({ line, reason: `Tipo "${rawDir}" ignorado (depósito/levantamento/ordem pendente)` });
      return;
    }
    const symbol = pick(row, "symbol")?.toUpperCase();
    const entry = toNum(pick(row, "entry"));
    const exit = toNum(pick(row, "exit"));
    const lots = toNum(pick(row, "lots"));
    const openedAt = toIso(pick(row, "openedAt"));
    const closedAt = toIso(pick(row, "closedAt")) ?? openedAt;
    const commission = toNum(pick(row, "commission"));
    const swap = toNum(pick(row, "swap"));
    let pnl = toNum(pick(row, "pnl"));
    if (!symbol || !openedAt || !closedAt || isNaN(pnl) || isNaN(entry) || isNaN(exit)) {
      skipped.push({ line, reason: "Faltam colunas obrigatórias (símbolo, preços, datas ou resultado)" });
      return;
    }
    pnl += (isNaN(commission) ? 0 : commission) + (isNaN(swap) ? 0 : swap);
    const direction: Trade["direction"] = /(sell|venda|short)/.test(rawDir) ? "sell" : "buy";

    // risco: coluna explícita, ou derivado do stop (resultado por unidade de preço é constante)
    let risk = toNum(pick(row, "risk"));
    if (isNaN(risk)) {
      const sl = toNum(pick(row, "sl"));
      const move = Math.abs(exit - entry);
      risk = !isNaN(sl) && sl > 0 && move > 0 ? Math.abs(pnl) * (Math.abs(entry - sl) / move) : 0;
    }
    if (risk <= 0) withoutStop++;

    trades.push({
      id: uid(),
      accountId,
      symbol,
      direction,
      entry,
      exit,
      lots: isNaN(lots) ? 0 : lots,
      risk: Math.round(risk * 100) / 100,
      pnl: Math.round(pnl * 100) / 100,
      openedAt,
      closedAt,
      setup: pick(row, "setup"),
      tags: [],
      source: "csv",
    });
  });
  return { trades, skipped, withoutStop };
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
