// Formatação PT-PT (vírgula decimal, espaço como separador de milhares).

const nf = (min: number, max: number) =>
  new Intl.NumberFormat("pt-PT", { minimumFractionDigits: min, maximumFractionDigits: max });

export const USD_TO_MZN = 63.9; // referência; atualizar com câmbio real em produção

export function money(v: number, currency = "USD", opts: { sign?: boolean; compact?: boolean } = {}) {
  const abs = Math.abs(v);
  const body = opts.compact && abs >= 10000 ? nf(0, 1).format(abs / 1000) + "k" : nf(2, 2).format(abs);
  const sym = currency === "USD" ? "$" : currency === "EUR" ? "€" : currency === "MZN" ? "MT " : currency + " ";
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
export function uid() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);
}
