/**
 * Importação de extratos de trading (CSV, HTML e PDF) — regras comuns e deteção de tabelas.
 *
 * Os três formatos acabam em linhas com cabeçalhos (Record<string, string>) e passam por
 * rowsToTrades, para que risco, comissões, swap e filtros sejam iguais em todos.
 * HTML: MT4 "Detailed Statement" e MT5 "Report" (secção Posições).
 * PDF: extratos com tabela (texto alinhado por colunas; ver statement-browser.ts).
 * Sem DOM nem dependências: corre em `node --test`.
 */
import { uid } from "./format.ts";
import type { Trade } from "./types";

export const ALIASES: Record<string, string[]> = {
  ticket: ["ticket", "order", "position", "deal", "id", "posição", "posicao"],
  symbol: ["symbol", "item", "instrument", "par", "ativo", "simbolo", "símbolo"],
  direction: ["type", "direction", "side", "direcao", "direção", "tipo"],
  lots: ["size", "volume", "lots", "lot", "lote", "quantity"],
  entry: ["open price", "openprice", "price", "entry", "entrada", "preco entrada", "preço entrada", "preço", "preco"],
  exit: ["close price", "closeprice", "price_1", "exit", "saida", "saída", "preco saida", "preço saída", "preço_1", "preco_1"],
  sl: ["s/l", "s / l", "sl", "stop loss", "stoploss", "stop"],
  openedAt: ["open time", "opentime", "time", "opened_at", "abertura", "data abertura", "hora", "data"],
  closedAt: ["close time", "closetime", "time_1", "closed_at", "fecho", "data fecho", "hora_1", "data_1"],
  commission: ["commission", "comissao", "comissão"],
  swap: ["swap"],
  pnl: ["profit", "pnl", "resultado", "p&l", "lucro", "lucro/prejuízo"],
  risk: ["risk", "risco"],
  setup: ["setup", "comment", "comentario", "comentário", "estrategia", "estratégia"],
};

export const norm = (h: string) => h.trim().toLowerCase().replace(/\s+/g, " ");

function pick(row: Record<string, string>, field: string): string | undefined {
  for (const a of ALIASES[field]) {
    const key = Object.keys(row).find((k) => norm(k) === a);
    if (key !== undefined && row[key] !== undefined && String(row[key]).trim() !== "") return String(row[key]).trim();
  }
  return undefined;
}

export const toNum = (v?: string) => {
  if (v === undefined) return NaN;
  const s = v.replace(/[\s ]/g, "");
  // aceita "1 234,56" e "1,234.56"
  const n = s.includes(",") && !s.includes(".") ? s.replace(",", ".") : s.replace(/,/g, "");
  return Number(n);
};

export function toIso(v?: string): string | null {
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

/** Linhas com cabeçalho → trades. `lineOf(i)` dá o nº da linha para as mensagens. */
export function rowsToTrades(rows: Record<string, string>[], accountId: string, lineOf: (i: number) => number = (i) => i + 2): ImportResult {
  const trades: Trade[] = [];
  const skipped: ImportResult["skipped"] = [];
  let withoutStop = 0;

  rows.forEach((row, i) => {
    const line = lineOf(i);
    const rawDir = (pick(row, "direction") ?? "").toLowerCase();
    if (rawDir && !/(buy|sell|compra|venda|long|short)/.test(rawDir)) {
      skipped.push({ line, reason: `Tipo "${rawDir}" ignorado (depósito/levantamento/crédito)` });
      return;
    }
    // ordens pendentes (buy limit, sell stop…) não são trades executados
    if (/(limit|stop)/.test(rawDir)) {
      skipped.push({ line, reason: `Ordem pendente "${rawDir}" ignorada` });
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
    const sl = toNum(pick(row, "sl"));
    if (isNaN(risk)) {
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
      stopLoss: !isNaN(sl) && sl > 0 ? sl : undefined,
      setup: pick(row, "setup"),
      tags: [],
      source: "csv",
    });
  });
  return { trades, skipped, withoutStop };
}

// ───────── Tabelas (HTML / PDF) ─────────

const has = (cells: string[], field: string) => cells.some((c) => ALIASES[field].includes(norm(c)));

/** Cabeçalho de uma tabela de trades fechados (precisa de ativo, tipo, resultado e de 2 horas ou 2 preços). */
export function isTradeHeader(cells: string[]): boolean {
  const n = cells.map(norm);
  const twoTimes = n.filter((c) => ["time", "hora", "data"].includes(c)).length >= 2 || n.includes("close time") || n.includes("closetime");
  const twoPrices = n.filter((c) => ["price", "preço", "preco"].includes(c)).length >= 2 || n.includes("close price");
  return has(cells, "symbol") && has(cells, "direction") && has(cells, "pnl") && (twoTimes || twoPrices);
}

/** Títulos de secção que terminam a tabela de trades fechados (abertos, ordens, negócios, resumo). */
const STOP_SECTION = /(open trades|open positions|working orders|^orders|^deals|summary|ordens|negócios|negocios|posições abertas|posicoes abertas|resumo)/i;
const DATE_RE = /\d{4}[.\-/]\d{2}[.\-/]\d{2}|\d{2}\/\d{2}\/\d{4}/;

/** Cabeçalhos repetidos ganham sufixo (_1, _2), como o MT5 tem "Time" e "Price" duas vezes. */
export function dedupeHeaders(cells: string[]): string[] {
  const seen = new Map<string, number>();
  return cells.map((h) => {
    const k = norm(h);
    const n = seen.get(k) ?? 0;
    seen.set(k, n + 1);
    return n === 0 ? k : `${k}_${n}`;
  });
}

/**
 * Tabela (linhas de células, na ordem do documento) → trades.
 * Uma linha de uma só célula é um título de secção. Só se leem linhas de dados abaixo de um
 * cabeçalho de trades e até à próxima secção (abertos/ordens/negócios ficam de fora).
 */
const CLOSED_SECTION = /(closed|positions|posições|posicoes|fechad|history|histórico|historico)/i;

export function tableToTrades(rows: string[][], accountId: string): ImportResult & { tables: number } {
  let headers: string[] | null = null;
  let datesNeeded = 1;
  // depois de "Open Trades" / "Orders" / "Deals", o MT4 repete o MESMO cabeçalho: ignora-se até
  // aparecer de novo uma secção de trades fechados (senão abertos entravam como fechados)
  let blocked = false;
  let tables = 0;
  const records: Record<string, string>[] = [];
  const lines: number[] = [];

  rows.forEach((raw, idx) => {
    const cells = raw.map((c) => c.replace(/\s+/g, " ").trim());
    const filled = cells.filter(Boolean);
    if (!filled.length) return;
    if (isTradeHeader(cells)) {
      if (blocked) return;
      headers = dedupeHeaders(cells);
      // com duas colunas de hora (abertura e fecho), uma linha válida tem as duas datas
      datesNeeded = headers.filter((h) => /^(time|hora|data|open time|close time|opentime|closetime)(_\d)?$/.test(h)).length >= 2 ? 2 : 1;
      tables++;
      return;
    }
    if (filled.length === 1) {
      if (STOP_SECTION.test(filled[0])) {
        headers = null;
        blocked = true;
      } else if (CLOSED_SECTION.test(filled[0])) blocked = false;
      return;
    }
    // totais, saldos, rodapés e trades ainda abertos (sem data de fecho) ficam de fora
    if (!headers || filled.length < 4 || cells.filter((c) => DATE_RE.test(c)).length < datesNeeded) return;
    const rec: Record<string, string> = {};
    headers.forEach((h, i) => (rec[h] = cells[i] ?? ""));
    records.push(rec);
    lines.push(idx + 1);
  });
  return { ...rowsToTrades(records, accountId, (i) => lines[i]), tables };
}
