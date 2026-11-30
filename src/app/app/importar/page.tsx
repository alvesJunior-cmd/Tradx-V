"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { FileUp, Download, CheckCircle2 } from "lucide-react";
import { useApp } from "@/lib/store";
import { CSV_TEMPLATE, parseTradesCsv, type ImportResult } from "@/lib/csv";
import { money, dateTime } from "@/lib/format";
import { statusOf } from "@/lib/metrics";
import { Button, Card, CardHeader, Empty, Field, Select, StatusText, cn } from "@/components/ui";
import { PageTitle } from "@/components/app-shell";

export default function ImportarPage() {
  const accounts = useApp((s) => s.accounts);
  const trades = useApp((s) => s.trades);
  const addTrades = useApp((s) => s.addTrades);
  const toast = useApp((s) => s.toast);
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [result, setResult] = useState<ImportResult | null>(null);
  const [fileName, setFileName] = useState("");
  const [drag, setDrag] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handle = async (file: File) => {
    if (file.size > 5 * 1024 * 1024) return toast({ tone: "erro", title: "Ficheiro demasiado grande", body: "Máximo 5 MB." });
    setFileName(file.name);
    const r = parseTradesCsv(await file.text(), accountId);
    // evita duplicados: mesmo ativo, abertura e resultado já existentes
    const seen = new Set(trades.map((t) => `${t.accountId}|${t.symbol}|${t.openedAt}|${t.pnl}`));
    const fresh = r.trades.filter((t) => !seen.has(`${t.accountId}|${t.symbol}|${t.openedAt}|${t.pnl}`));
    const dupes = r.trades.length - fresh.length;
    setResult({ ...r, trades: fresh, skipped: dupes ? [...r.skipped, { line: 0, reason: `${dupes} trade(s) já importados foram ignorados` }] : r.skipped });
  };

  const confirm = () => {
    if (!result?.trades.length) return;
    addTrades(result.trades);
    toast({ tone: "sucesso", title: `${result.trades.length} trades importados`, body: "Calendário, dashboard e score já estão atualizados." });
    setResult(null);
    setFileName("");
  };

  if (!accounts.length)
    return (
      <>
        <PageTitle title="Importar CSV" />
        <Empty title="Cria uma conta primeiro" body="Os trades importados ficam associados a uma conta." action={<Link href="/app/contas"><Button variant="primary">Criar conta</Button></Link>} />
      </>
    );

  return (
    <>
      <PageTitle title="Importar CSV" subtitle="Histórico do MT4/MT5 ou o modelo TRADX VAELOR. A sincronização automática MT4/MT5 chega na fase 2." />
      <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
        <Card>
          <Field label="Importar para a conta" className="mb-4 max-w-sm">
            <Select value={accountId} onChange={(e) => { setAccountId(e.target.value); setResult(null); }}>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </Select>
          </Field>
          <div
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) handle(f); }}
            onClick={() => inputRef.current?.click()}
            className={cn("flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-12 text-center transition", drag ? "border-n-700 bg-n-100" : "border-n-300 hover:border-n-500")}
          >
            <FileUp size={30} className="text-n-500" />
            <p className="mt-3 text-sm font-medium text-n-900">{fileName || "Arrasta o ficheiro CSV ou clica para escolher"}</p>
            <p className="mt-1 text-xs text-n-500">MT4: Histórico de conta → Guardar como relatório (CSV). MT5: Histórico → Exportar.</p>
            <input ref={inputRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => e.target.files?.[0] && handle(e.target.files[0])} />
          </div>

          {result && (
            <div className="mt-5">
              <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
                <span className="flex items-center gap-1.5 text-n-900"><CheckCircle2 size={16} /> {result.trades.length} trades prontos</span>
                {result.withoutStop > 0 && <span className="text-warn">{result.withoutStop} sem stop (risco não calculado)</span>}
                {result.skipped.length > 0 && <span className="text-n-500">{result.skipped.length} linha(s) ignorada(s)</span>}
                <Button variant="primary" className="ml-auto" onClick={confirm} disabled={!result.trades.length}>Confirmar importação</Button>
              </div>
              <div className="max-h-80 overflow-auto rounded-xl border border-n-200">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-n-50 text-left text-xs text-n-500">
                    <tr><th className="px-3 py-2">Fecho</th><th className="px-3 py-2">Ativo</th><th className="px-3 py-2">Status</th><th className="px-3 py-2 text-right">Resultado</th></tr>
                  </thead>
                  <tbody>
                    {result.trades.slice(0, 200).map((t) => (
                      <tr key={t.id} className="border-t border-n-200/60">
                        <td className="tnum px-3 py-1.5 text-n-600">{dateTime(t.closedAt)}</td>
                        <td className="px-3 py-1.5 text-n-900">{t.symbol}</td>
                        <td className="px-3 py-1.5"><StatusText status={statusOf(t.pnl)} /></td>
                        <td className={cn("tnum px-3 py-1.5 text-right", t.pnl >= 0 ? "text-tp" : "text-loss")}>{money(t.pnl, "USD", { sign: true })}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {result.skipped.length > 0 && (
                <ul className="mt-3 space-y-0.5 text-xs text-n-500">
                  {result.skipped.slice(0, 8).map((s, i) => <li key={i}>{s.line ? `Linha ${s.line}: ` : ""}{s.reason}</li>)}
                </ul>
              )}
            </div>
          )}
        </Card>
        <Card>
          <CardHeader title="Modelo TRADX VAELOR" subtitle="Colunas aceites (cabeçalhos em PT ou EN)" />
          <pre className="overflow-x-auto rounded-xl bg-black p-3 text-[11px] leading-relaxed text-n-700">{CSV_TEMPLATE}</pre>
          <Button
            size="sm"
            className="mt-3 w-full"
            onClick={() => {
              const url = URL.createObjectURL(new Blob([CSV_TEMPLATE], { type: "text/csv" }));
              Object.assign(document.createElement("a"), { href: url, download: "modelo-tradx-vaelor.csv" }).click();
              URL.revokeObjectURL(url);
            }}
          >
            <Download size={14} /> Descarregar modelo
          </Button>
          <ul className="mt-4 space-y-1.5 text-xs text-n-500">
            <li>• O <b className="text-n-800">risco</b> é calculado pelo stop (S/L) quando existe.</li>
            <li>• Comissões e swap são somados ao resultado líquido.</li>
            <li>• Depósitos, levantamentos e ordens pendentes são ignorados.</li>
            <li>• Trades repetidos não são importados duas vezes.</li>
          </ul>
        </Card>
      </div>
    </>
  );
}
