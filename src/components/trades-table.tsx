"use client";
import { useMemo, useState } from "react";
import { Camera, Pencil, Trash2 } from "lucide-react";
import { Money, StatusText, cn } from "./ui";
import { useApp } from "@/lib/store";
import { planViolations, rMultiple, sessionOf, statusOf } from "@/lib/metrics";
import { dateTime, money, rr } from "@/lib/format";
import type { Trade } from "@/lib/types";

const PAGE = 100;

/** Tabela de operações — sem vidro; status só como texto colorido (PRD §7). */
export function TradesTable({ trades, compact = false, limit }: { trades: Trade[]; compact?: boolean; limit?: number }) {
  const accounts = useApp((s) => s.accounts);
  const plan = useApp((s) => s.plan);
  const all = useApp((s) => s.trades);
  const openTradeForm = useApp((s) => s.openTradeForm);
  const deleteTrade = useApp((s) => s.deleteTrade);
  const openViewer = useApp((s) => s.openViewer);
  // sem limite fixo, mostra 100 linhas de cada vez (milhares de linhas de um CSV pesam no DOM)
  const [shown, setShown] = useState(PAGE);
  const sorted = useMemo(() => [...trades].sort((a, b) => b.closedAt.localeCompare(a.closedAt)), [trades]);
  const rows = sorted.slice(0, limit ?? shown);
  const hidden = limit ? 0 : sorted.length - rows.length;

  if (!rows.length) return <p className="py-8 text-center text-sm text-n-500">Sem operações no período.</p>;

  return (
    <div className="-mx-5 overflow-x-auto">
      <table className="w-full min-w-[640px] text-sm">
        <thead>
          <tr className="border-b border-n-200 text-left text-xs text-n-500">
            <th className="px-5 py-2 font-medium">Data</th>
            <th className="px-2 py-2 font-medium">Ativo</th>
            {!compact && <th className="px-2 py-2 font-medium">Sessão</th>}
            <th className="px-2 py-2 font-medium">Status</th>
            <th className="px-2 py-2 text-right font-medium">R</th>
            <th className="px-2 py-2 text-right font-medium">Resultado</th>
            {!compact && <th className="px-2 py-2 font-medium">Plano</th>}
            {!compact && <th className="px-5 py-2" />}
          </tr>
        </thead>
        <tbody>
          {rows.map((t) => {
            const acc = accounts.find((a) => a.id === t.accountId);
            const v = compact ? [] : planViolations(t, all, plan, accounts);
            return (
              <tr key={t.id} className="group border-b border-n-200/60 last:border-0 hover:bg-n-100/50">
                <td className="tnum whitespace-nowrap px-5 py-2.5 text-n-600">{dateTime(t.closedAt)}</td>
                <td className="px-2 py-2.5">
                  <span className="font-medium text-n-950">{t.symbol}</span>
                  <span className="ml-1.5 text-xs text-n-500">{t.direction === "buy" ? "Compra" : "Venda"}</span>
                  {(t.shots?.before || t.shots?.after) && (
                    <button onClick={() => openViewer(t.id)} className="ml-1.5 inline-flex align-middle text-n-500 hover:text-n-950" aria-label="Ver screenshots" title="Ver screenshots antes/depois">
                      <Camera size={13} />
                    </button>
                  )}
                </td>
                {!compact && <td className="px-2 py-2.5 text-n-600">{sessionOf(t.openedAt)}</td>}
                <td className="px-2 py-2.5"><StatusText status={statusOf(t.pnl)} /></td>
                <td className="tnum px-2 py-2.5 text-right text-n-700">{t.risk > 0 ? rr(rMultiple(t)) : "—"}</td>
                <td className="px-2 py-2.5 text-right font-medium"><Money value={t.pnl}>{money(t.pnl, acc?.currency, { sign: true })}</Money></td>
                {!compact && (
                  <td className="px-2 py-2.5 text-xs">
                    {v.length ? (
                      <span className="text-warn" title={v.map((x) => x.label).join("\n")}>{v.length} falha{v.length > 1 ? "s" : ""}</span>
                    ) : (
                      <span className="text-n-600">Cumprido</span>
                    )}
                  </td>
                )}
                {!compact && (
                  <td className="px-5 py-2.5 text-right">
                    <span className={cn("inline-flex gap-1 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100")}>
                      <button onClick={() => openTradeForm(t.id)} className="rounded-md p-1.5 text-n-500 hover:bg-n-200 hover:text-n-950" aria-label="Editar"><Pencil size={14} /></button>
                      <button
                        onClick={() => confirm("Apagar este trade?") && deleteTrade(t.id)}
                        className="rounded-md p-1.5 text-n-500 hover:bg-n-200 hover:text-loss"
                        aria-label="Apagar"
                      >
                        <Trash2 size={14} />
                      </button>
                    </span>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      {hidden > 0 && (
        <div className="flex justify-center pt-3">
          <button onClick={() => setShown((n) => n + PAGE)} className="rounded-xl border border-n-300 px-4 py-2 text-xs text-n-700 hover:border-n-500 hover:text-n-950">
            Mostrar mais {Math.min(PAGE, hidden)} de {hidden} restantes
          </button>
        </div>
      )}
    </div>
  );
}
