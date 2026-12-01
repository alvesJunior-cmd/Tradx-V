"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Download, Mic, Plus, Search, Trash2, Upload } from "lucide-react";
import { useApp, useScopedTrades } from "@/lib/store";
import { filterRange, statusOf, type Range } from "@/lib/metrics";
import { tradesToCsv } from "@/lib/csv";
import { dateTime, money } from "@/lib/format";
import { Button, Card, CardHeader, Empty, Input, Pill, Segmented, Select, StatusText } from "@/components/ui";
import { TradesTable } from "@/components/trades-table";
import { PageTitle } from "@/components/app-shell";
import { OpenPositions } from "@/components/open-positions";

function download(name: string, content: string, type = "text/csv") {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  URL.revokeObjectURL(url);
}

export default function DiarioPage() {
  const trades = useScopedTrades();
  const journal = useApp((s) => s.journal);
  const allTrades = useApp((s) => s.trades);
  const accounts = useApp((s) => s.accounts);
  const openTradeForm = useApp((s) => s.openTradeForm);
  const setVoiceOpen = useApp((s) => s.setVoiceOpen);
  const deleteJournal = useApp((s) => s.deleteJournal);
  const [tab, setTab] = useState<"ops" | "notas">("ops");
  const [range, setRange] = useState<Range>("30D");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<"all" | "Take Profit" | "Loss Trade">("all");
  const [tag, setTag] = useState("");

  const tags = useMemo(() => [...new Set(trades.flatMap((t) => t.tags))].sort(), [trades]);
  const filtered = useMemo(
    () =>
      filterRange(trades, range).filter(
        (t) =>
          (!q || t.symbol.includes(q.toUpperCase()) || (t.setup ?? "").toLowerCase().includes(q.toLowerCase()) || (t.notes ?? "").toLowerCase().includes(q.toLowerCase())) &&
          (status === "all" || statusOf(t.pnl) === status) &&
          (!tag || t.tags.includes(tag)),
      ),
    [trades, range, q, status, tag],
  );
  const total = filtered.reduce((s, t) => s + t.pnl, 0);

  return (
    <>
      <PageTitle
        title="Diário"
        subtitle="Operações, notas por trade e diário por voz"
        action={
          <>
            <Link href="/app/importar"><Button><Upload size={15} /> Importar CSV</Button></Link>
            <Button onClick={() => openTradeForm(null)}><Plus size={15} /> Trade manual</Button>
            <Button variant="primary" onClick={() => setVoiceOpen(true)}><Mic size={15} /> Nota de voz</Button>
          </>
        }
      />

      <Segmented
        size="md"
        value={tab}
        onChange={setTab}
        options={[
          { value: "ops", label: `Operações (${trades.length})` },
          { value: "notas", label: `Notas de voz (${journal.length})` },
        ]}
      />

      {tab === "ops" ? (
        <>
        <OpenPositions />
        <Card>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-56">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-n-500" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ativo, setup ou nota" className="pl-8" />
            </div>
            <Select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className="w-40">
              <option value="all">Todos os status</option>
              <option value="Take Profit">Take Profit</option>
              <option value="Loss Trade">Loss Trade</option>
            </Select>
            <Select value={tag} onChange={(e) => setTag(e.target.value)} className="w-40">
              <option value="">Todas as tags</option>
              {tags.map((t) => <option key={t} value={t}>{t}</option>)}
            </Select>
            <Segmented value={range} options={["7D", "30D", "90D", "Tudo"] as const} onChange={setRange} />
            <div className="ml-auto flex items-center gap-3">
              <span className="tnum text-sm">
                <span className="text-n-500">{filtered.length} trades · </span>
                <span className={total >= 0 ? "text-tp" : "text-loss"}>{money(total, accounts[0]?.currency, { sign: true })}</span>
              </span>
              <Button size="sm" variant="ghost" onClick={() => download(`tradx-vaelor-trades-${new Date().toISOString().slice(0, 10)}.csv`, tradesToCsv(filtered))} disabled={!filtered.length}>
                <Download size={14} /> CSV
              </Button>
            </div>
          </div>
          <TradesTable trades={filtered} />
        </Card>
        </>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {journal.length === 0 && (
            <div className="md:col-span-2">
              <Empty icon={<Mic size={28} />} title="Ainda sem notas de voz" body="Depois de cada trade, grava uns segundos. A IA extrai erro, emoção e checklist — tu confirmas." action={<Button variant="primary" onClick={() => setVoiceOpen(true)}><Mic size={15} /> Gravar primeira nota</Button>} />
            </div>
          )}
          {journal.map((j) => {
            const t = allTrades.find((x) => x.id === j.tradeId);
            return (
              <Card key={j.id} className="flex flex-col">
                <CardHeader
                  title={t ? `${t.symbol} · ${dateTime(t.closedAt)}` : dateTime(j.createdAt)}
                  subtitle={t ? <StatusText status={statusOf(t.pnl)} className="text-xs" /> : "Sem trade associado"}
                  action={
                    <button onClick={() => confirm("Apagar esta nota?") && deleteJournal(j.id)} className="rounded-md p-1.5 text-n-500 hover:bg-n-200 hover:text-loss" aria-label="Apagar nota">
                      <Trash2 size={14} />
                    </button>
                  }
                />
                <p className="text-sm italic leading-relaxed text-n-700">“{j.transcript}”</p>
                <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
                  <div><dt className="text-n-500">Erro</dt><dd className="mt-0.5 text-n-900">{j.mistake ?? "Nenhum"}</dd></div>
                  <div><dt className="text-n-500">Emoção</dt><dd className="mt-0.5 text-n-900">{j.emotionLabel ?? "—"}{j.emotion ? ` (${j.emotion}/5)` : ""}</dd></div>
                  <div><dt className="text-n-500">Checklist</dt><dd className="mt-0.5 text-n-900">{j.checklistFollowed === null ? "—" : j.checklistFollowed ? "Cumprida" : "Não cumprida"}</dd></div>
                  <div><dt className="text-n-500">Lição</dt><dd className="mt-0.5 text-n-900">{j.lesson ?? "—"}</dd></div>
                </dl>
                {j.tags.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{j.tags.map((x) => <Pill key={x}>{x}</Pill>)}</div>}
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
