// Formatação PT-PT (vírgula decimal, espaço como separador de milhares).

const nf = (min: number, max: number) =>
  new Intl.NumberFormat("pt-PT", { minimumFractionDigits: min, maximumFractionDigits: max });

export const USD_TO_MZN = 63.9; // referência; atualizar com câmbio real em produção

/**
 * compact: abrevia a partir de 10 000 (10k). short: para células minúsculas
 * (calendário do Início): sem cêntimos e abreviado a partir de 1000 (1,2k).
 */
export function money(v: number, currency = "USD", opts: { sign?: boolean; compact?: boolean; short?: boolean; noSymbol?: boolean } = {}) {
  const abs = Math.abs(v);
  const body = opts.short
    ? abs >= 1000 ? nf(0, 1).format(abs / 1000) + "k" : nf(0, 0).format(abs)
    : opts.compact && abs >= 10000 ? nf(0, 1).format(abs / 1000) + "k" : nf(2, 2).format(abs);
  const sym = opts.noSymbol ? "" : currency === "USD" ? "$" : currency === "EUR" ? "€" : currency === "MZN" ? "MT " : currency + " ";
  const sign = v < 0 ? "−" : opts.sign && v > 0 ? "+" : "";
  return `${sign}${sym}${body}`;
}

export const num = (v: number, d = 2) => nf(d, d).format(v);
export const pct = (v01: number, d = 1) => nf(d, d).format(v01 * 100) + "%";
export const rr = (v: number) => (v > 0 ? "+" : v < 0 ? "−" : "") + nf(2, 2).format(Math.abs(v)) + "R";

export function dateShort(iso: string) {
  return new Date(iso).toLocaleDateString("pt-PT", { day: "2-digit", month: "short" });
}
export function dateTime(iso: string) {
  return new Date(iso).toLocaleString("pt-PT", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}
export function monthLabel(year: number, month: number) {
  const s = new Date(year, month, 1).toLocaleDateString("pt-PT", { month: "long", year: "numeric" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}
/**
 * UUID v4 sempre válido (as colunas id do Supabase são uuid).
 * crypto.randomUUID só existe em HTTPS/localhost; ao abrir o app pelo IP da rede
 * (telemóvel em http://10.x.x.x) usa-se getRandomValues, que existe em qualquer contexto.
 */
export function uid(): string {
  const c = typeof crypto !== "undefined" ? crypto : undefined;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  const b = new Uint8Array(16);
  if (c?.getRandomValues) c.getRandomValues(b);
  else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
