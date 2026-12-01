"use client";
import { Camera, Hourglass, Pencil, Play, Plus, X } from "lucide-react";
import { Button, Card, CardHeader } from "./ui";
import { ShotImage, TradeStatusLabel } from "./shots";
import { useApp, useScopedPositions } from "@/lib/store";

const since = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 60) return `há ${m} min`;
  const h = Math.floor(m / 60);
  return h < 24 ? `há ${h} h ${m % 60} min` : `há ${Math.floor(h / 24)} dia(s)`;
};

/** Ordens pendentes e trades ativos: o que ainda não tem resultado. */
export function OpenPositions({ hideWhenEmpty = false }: { hideWhenEmpty?: boolean }) {
  const positions = useScopedPositions();
  const accounts = useApp((s) => s.accounts);
  const openTradeForm = useApp((s) => s.openTradeForm);
  const openViewer = useApp((s) => s.openViewer);
  const activatePosition = useApp((s) => s.activatePosition);
  const deletePosition = useApp((s) => s.deletePosition);
  const toast = useApp((s) => s.toast);

  if (hideWhenEmpty && !positions.length) return null;
  const rows = [...positions].sort((a, b) => (a.stage === b.stage ? b.openedAt.localeCompare(a.openedAt) : a.stage === "ativo" ? -1 : 1));
  const nAtivo = positions.filter((p) => p.stage === "ativo").length;

  return (
    <Card>
      <CardHeader
        title="Posições abertas"
        subtitle={positions.length ? `${nAtivo} ativa(s) · ${positions.length - nAtivo} pendente(s)` : "Ordens pendentes e trades a correr"}
        icon={<Hourglass size={16} />}
        action={
          <Button size="sm" onClick={() => openTradeForm(null, { stage: "pendente" })}>
            <Plus size={14} /> Ordem pendente
          </Button>
        }
      />
      {!rows.length ? (
        <p className="py-4 text-center text-sm text-n-500">
          Analisaste um setup e deixaste a ordem? Regista-a como pendente, com o screenshot da análise.
        </p>
      ) : (
        <ul className="divide-y divide-n-200/70">
          {rows.map((p) => {
            const acc = accounts.find((a) => a.id === p.accountId);
            return (
              <li key={p.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
                <button
                  onClick={() => openViewer(p.id)}
                  className="relative h-14 w-24 shrink-0 overflow-hidden rounded-lg border border-n-200 bg-n-100"
                  aria-label="Ver screenshots"
                >
                  {p.shots?.before ? (
                    <ShotImage shotRef={p.shots.before} alt={`Análise ${p.symbol}`} className="h-full w-full" />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center text-n-400"><Camera size={16} /></span>
                  )}
                </button>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-2 text-sm">
                    <span className="font-medium text-n-950">{p.symbol}</span>
                    <span className="text-xs text-n-500">{p.direction === "buy" ? "Compra" : "Venda"}</span>
                    <TradeStatusLabel t={p} className="text-xs" />
                  </p>
                  <p className="tnum mt-0.5 text-xs text-n-500">
                    Entrada {p.entry}
                    {p.stopLoss ? ` · SL ${p.stopLoss}` : ""}
                    {p.takeProfit ? ` · TP ${p.takeProfit}` : ""} · {p.lots} lote · {acc?.name ?? ""} · {since(p.openedAt)}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  {p.stage === "pendente" ? (
                    <Button
                      size="sm"
                      onClick={() => {
                        activatePosition(p.id);
                        toast({ tone: "sucesso", title: `${p.symbol}: ordem acionada`, body: "O trade está ativo. Fecha-o quando tiveres o resultado." });
                      }}
                    >
                      <Play size={13} /> Acionada
                    </Button>
                  ) : (
                    <Button size="sm" variant="primary" onClick={() => openTradeForm(p.id, { stage: "fechado" })}>Fechar trade</Button>
                  )}
                  <button onClick={() => openTradeForm(p.id)} className="rounded-md p-1.5 text-n-500 hover:bg-n-200 hover:text-n-950" aria-label="Editar"><Pencil size={14} /></button>
                  <button
                    onClick={() => confirm(p.stage === "pendente" ? "Cancelar esta ordem pendente?" : "Apagar este trade ativo?") && deletePosition(p.id)}
                    className="rounded-md p-1.5 text-n-500 hover:bg-n-200 hover:text-loss"
                    aria-label={p.stage === "pendente" ? "Cancelar ordem" : "Apagar"}
                  >
                    <X size={14} />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
