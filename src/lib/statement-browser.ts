"use client";
// Leitura de extratos no browser: decodificação, HTML (DOMParser) e PDF (pdf.js) → linhas de tabela.
// A interpretação das linhas (cabeçalhos, secções, trades) está em statement.ts.
import { isTradeHeader } from "./statement";

/**
 * Texto de um ficheiro com a codificação certa: o relatório HTML do MT5 é UTF-16
 * (com BOM), o do MT4 costuma ser Windows-1252; CSVs recentes são UTF-8.
 */
export async function readText(file: Blob): Promise<string> {
  const buf = new Uint8Array(await file.arrayBuffer());
  if (buf[0] === 0xff && buf[1] === 0xfe) return new TextDecoder("utf-16le").decode(buf);
  if (buf[0] === 0xfe && buf[1] === 0xff) return new TextDecoder("utf-16be").decode(buf);
  if (buf.length > 4 && buf[1] === 0 && buf[3] === 0) return new TextDecoder("utf-16le").decode(buf); // UTF-16 sem BOM
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buf);
  } catch {
    return new TextDecoder("windows-1252").decode(buf);
  }
}

/** Cada <tr> vira uma linha; colspan expande-se em células vazias para manter as colunas alinhadas. */
export function htmlToRows(html: string): string[][] {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const rows: string[][] = [];
  doc.querySelectorAll("tr").forEach((tr) => {
    const cells: string[] = [];
    tr.querySelectorAll(":scope > th, :scope > td").forEach((c) => {
      cells.push((c.textContent ?? "").replace(/ /g, " ").trim());
      const span = Number((c as HTMLTableCellElement).colSpan) || 1;
      for (let i = 1; i < span; i++) cells.push("");
    });
    rows.push(cells);
  });
  return rows;
}

type Item = { s: string; x: number; y: number; w: number };

/** Junta pedaços de texto muito próximos ("Open" + "Time" → "Open Time"). */
function mergeClose(line: Item[], gap = 4): Item[] {
  const out: Item[] = [];
  for (const it of line) {
    const prev = out[out.length - 1];
    if (prev && it.x - (prev.x + prev.w) < gap) {
      prev.s = `${prev.s} ${it.s}`.replace(/\s+/g, " ");
      prev.w = it.x + it.w - prev.x;
    } else out.push({ ...it });
  }
  return out;
}

/**
 * PDF → linhas. O texto de um PDF vem em pedaços soltos com posição: agrupam-se por linha (y) e,
 * depois de encontrado o cabeçalho da tabela, cada pedaço vai para a coluna cujo centro está mais
 * perto (funciona com números alinhados à direita e datas partidas em dois pedaços).
 */
export async function pdfToRows(file: Blob): Promise<string[][]> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const doc = await task.promise;
  const rows: string[][] = [];
  let cols: number[] | null = null; // centros das colunas do último cabeçalho

  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    const items: Item[] = [];
    for (const it of content.items) {
      if (!("str" in it) || !it.str.trim()) continue;
      items.push({ s: it.str.trim(), x: it.transform[4], y: it.transform[5], w: it.width });
    }
    // linhas: mesma altura (tolerância 3 pt), de cima para baixo, da esquerda para a direita
    items.sort((a, b) => b.y - a.y || a.x - b.x);
    const lines: Item[][] = [];
    for (const it of items) {
      const line = lines[lines.length - 1];
      if (line && Math.abs(line[0].y - it.y) <= 3) line.push(it);
      else lines.push([it]);
    }
    for (const raw of lines) {
      raw.sort((a, b) => a.x - b.x);
      const merged = mergeClose(raw);
      const texts = merged.map((i) => i.s);
      if (isTradeHeader(texts)) {
        cols = merged.map((i) => i.x + i.w / 2);
        rows.push(texts);
        continue;
      }
      if (!cols || raw.length < 2) {
        rows.push(texts);
        continue;
      }
      const cells = cols.map(() => "");
      for (const it of raw) {
        const c = it.x + it.w / 2;
        let best = 0;
        cols.forEach((cx, i) => (Math.abs(cx - c) < Math.abs(cols![best] - c) ? (best = i) : null));
        cells[best] = cells[best] ? `${cells[best]} ${it.s}` : it.s;
      }
      rows.push(cells);
    }
    page.cleanup();
  }
  await task.destroy(); // liberta o worker e a memória do documento
  return rows;
}
