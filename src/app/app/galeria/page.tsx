"use client";
import { useMemo, useState } from "react";
import { Camera, ImagePlus, Images, Plus } from "lucide-react";
import { useScopedPositions, useScopedTrades, useApp } from "@/lib/store";
import { filterRange, rMultiple, statusOf, type Range } from "@/lib/metrics";
import { dateTime, money, rr } from "@/lib/format";
import { hasShots } from "@/lib/shots";
import { Button, Card, Empty, Money, Segmented, Select, Toggle, cn } from "@/components/ui";
import { ShotImage, TradeStatusLabel } from "@/components/shots";
import { PageTitle } from "@/components/app-shell";
import type { Trade } from "@/lib/types";

type StageFilter = "todos" | "pendente" | "ativo" | "fechado";

function ShotCard({ t }: { t: Trade }) {
  const accounts = useApp((s) => s.accounts);
  const openViewer = useApp((s) => s.openViewer);
  const acc = accounts.find((a) => a.id === t.accountId);
  const stage = t.stage ?? "fechado";
  const cover = t.shots?.after ?? t.shots?.before;
  const both = Boolean(t.shots?.before && t.shots?.after);

  return (
    <button onClick={() => openViewer(t.id)} className="group min-w-0 overflow-hidden rounded-2xl border border-n-200 bg-n-50 text-left transition hover:border-n-400">
      <div className="relative aspect-video bg-black">
        {cover ? (
          <>
            <ShotImage shotRef={cover} alt={`${t.symbol} ${t.shots?.after ? "depois" : "antes"}`} className="h-full w-full transition duration-300 group-hover:scale-[1.02]" />
            {/* passar o rato mostra o "antes" quando existem os dois */}
            {both && (
              <ShotImage shotRef={t.shots!.before} alt={`${t.symbol} antes`} className="absolute inset-0 h-full w-full opacity-0 transition duration-300 group-hover:opacity-100" />
            )}
          </>
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-n-500">
            <ImagePlus size={22} />
            <span className="text-xs">Sem screenshots</span>
          </div>
        )}
        <div className="absolute left-2 top-2 flex gap-1">
          {t.shots?.before && <span className="rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-medium text-n-900 backdrop-blur">Antes</span>}
          {t.shots?.after && <span className="rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-medium text-n-900 backdrop-blur">Depois</span>}
        </div>
      </div>
      <div className="space-y-1 p-3">
        <div className="flex items-center justify-between gap-2">
          <p className="truncate text-sm">
            <span className="font-medium text-n-950">{t.symbol}</span>
            <span className="ml-1.5 text-xs text-n-500">{t.direction === "buy" ? "Compra" : "Venda"}</span>
          </p>
          <TradeStatusLabel t={t} className="text-xs" />
        </div>
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="tnum text-n-500">{dateTime(stage === "fechado" ? t.closedAt : t.openedAt)}</span>
          {stage === "fechado" ? (
            <span className="tnum">
              {t.risk > 0 && <span className="mr-2 text-n-600">{rr(rMultiple(t))}</span>}
              <Money value={t.pnl}>{money(t.pnl, acc?.currency, { sign: true })}</Money>
            </span>
          ) : (
            <span className="tnum text-n-600">@ {t.entry}</span>
          )}
        </div>
        {t.setup && <p className="truncate text-[11px] text-n-500">{t.setup}</p>}
      </div>
    </button>
  );
}

export default function GaleriaPage() {
  const trades = useScopedTrades();
  const positions = useScopedPositions();
  const openTradeForm = useApp((s) => s.openTradeForm);
  const [stage, setStage] = useState<StageFilter>("todos");
  const [status, setStatus] = useState<"all" | "Take Profit" | "Loss Trade">("all");
  const [range, setRange] = useState<Range>("30D");
  const [onlyShots, setOnlyShots] = useState(true);

  const items = useMemo(() => {
    const closed = stage === "todos" || stage === "fechado" ? filterRange(trades, range) : [];
    const open = stage === "todos" || stage === "pendente" || stage === "ativo" ? positions.filter((p) => stage === "todos" || p.stage === stage) : [];
    return [
      ...open.sort((a, b) => b.openedAt.localeCompare(a.openedAt)),
      ...closed
        .filter((t) => status === "all" || statusOf(t.pnl) === status)
        .sort((a, b) => b.closedAt.localeCompare(a.closedAt)),
    ].filter((t) => !onlyShots || hasShots(t.shots));
  }, [trades, positions, stage, status, range, onlyShots]);

  const withShots = [...trades, ...positions].filter((t) => hasShots(t.shots)).length;

  return (
    <>
      <PageTitle
        title="Galeria"
        subtitle={`Screenshots antes e depois · ${withShots} trade${withShots === 1 ? "" : "s"} com imagens`}
        action={
          <>
            <Button onClick={() => openTradeForm(null, { stage: "pendente" })}><Plus size={15} /> Ordem pendente</Button>
            <Button variant="primary" onClick={() => openTradeForm(null)}><Camera size={15} /> Trade com screenshots</Button>
          </>
        }
      />

      <Card className="flex flex-wrap items-center gap-3 p-3">
        <Segmented
          value={stage}
          onChange={setStage}
          options={[
            { value: "todos", label: "Todos" },
            { value: "pendente", label: `Pendentes (${positions.filter((p) => p.stage === "pendente").length})` },
            { value: "ativo", label: `Ativos (${positions.filter((p) => p.stage === "ativo").length})` },
            { value: "fechado", label: "Fechados" },
          ]}
        />
        {stage !== "pendente" && stage !== "ativo" && (
          <>
            <Select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className="w-40">
              <option value="all">Todos os status</option>
              <option value="Take Profit">Take Profit</option>
              <option value="Loss Trade">Loss Trade</option>
            </Select>
            <Segmented value={range} options={["7D", "30D", "90D", "Tudo"] as const} onChange={setRange} />
          </>
        )}
        <div className={cn("w-56 sm:ml-auto")}>
          <Toggle checked={onlyShots} onChange={setOnlyShots} label="Só com screenshots" />
        </div>
      </Card>

      {items.length ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {items.map((t) => <ShotCard key={t.id} t={t} />)}
        </div>
      ) : (
        <Empty
          icon={<Images size={28} />}
          title={onlyShots ? "Ainda sem screenshots neste filtro" : "Sem trades neste filtro"}
          body="Ao registar um trade, cola o print da análise (antes) e do resultado (depois) com Ctrl+V. Aparecem aqui para reveres o que viste."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              {onlyShots && <Button onClick={() => setOnlyShots(false)}>Mostrar todos os trades</Button>}
              <Button variant="primary" onClick={() => openTradeForm(null)}><Camera size={15} /> Adicionar trade</Button>
            </div>
          }
        />
      )}
    </>
  );
}
