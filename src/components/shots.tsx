"use client";
// Screenshots dos trades: miniatura, slot de upload (colar / arrastar / escolher) e visualizador antes/depois.
import { useEffect, useRef, useState, type DragEvent } from "react";
import { ChevronsLeftRight, Hourglass, ImageOff, ImagePlus, Pencil, Play, X } from "lucide-react";
import { Button, Modal, Money, Segmented, StatusText, cn } from "./ui";
import { useApp } from "@/lib/store";
import { compressImage, useBlobUrl, useShotUrl } from "@/lib/shots";
import { rMultiple, statusOf } from "@/lib/metrics";
import { dateTime, money, rr } from "@/lib/format";
import type { Trade, TradeStage } from "@/lib/types";
import { TradeDecisions } from "./trade-decisions";

// ───────── Estado do trade (neutro: as cores ficam reservadas a Take Profit / Loss Trade) ─────────

export const STAGE_LABEL: Record<TradeStage, string> = { pendente: "Pendente", ativo: "Ativo", fechado: "Fechado" };

/** Pendente/Ativo em prata; trade fechado mostra o status TP/Loss (PRD §7). */
export function TradeStatusLabel({ t, className }: { t: Trade; className?: string }) {
  const stage = t.stage ?? "fechado";
  if (stage === "fechado") return <StatusText status={statusOf(t.pnl)} className={className} />;
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-sm font-medium", stage === "ativo" ? "text-n-950" : "text-n-600", className)}>
      {stage === "ativo" ? (
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-n-800 opacity-60" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-n-900" />
        </span>
      ) : (
        <Hourglass size={12} />
      )}
      {STAGE_LABEL[stage]}
    </span>
  );
}

// ───────── Imagem ─────────

export function ShotImage({ shotRef, alt, className, fit = "cover" }: { shotRef?: string; alt: string; className?: string; fit?: "cover" | "contain" }) {
  const url = useShotUrl(shotRef);
  if (url === undefined) return <div className={cn("animate-pulse bg-n-100", className)} />;
  if (!url)
    return (
      <div className={cn("flex items-center justify-center bg-n-100 text-n-400", className)}>
        <ImageOff size={18} />
      </div>
    );
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt={alt} draggable={false} className={cn(fit === "cover" ? "object-cover" : "object-contain", className)} />;
}

// ───────── Slot do formulário ─────────

/** undefined = sem alteração; null = removida; Blob = nova imagem (enviada ao guardar). */
export type ShotEdit = Blob | null | undefined;

const imageFrom = (list: DataTransferItemList | FileList | null | undefined): File | null => {
  if (!list) return null;
  for (const it of Array.from(list as ArrayLike<DataTransferItem | File>)) {
    const f = it instanceof File ? it : it.kind === "file" ? it.getAsFile() : null;
    if (f && f.type.startsWith("image/")) return f;
  }
  return null;
};

export function ShotSlot({
  label,
  hint,
  current,
  edit,
  active,
  onActivate,
  onChange,
  onError,
}: {
  label: string;
  hint: string;
  current?: string;
  edit: ShotEdit;
  active: boolean;
  onActivate: () => void;
  onChange: (b: Blob | null) => void;
  onError: (msg: string) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const blobUrl = useBlobUrl(edit instanceof Blob ? edit : null);
  const shown = edit === null ? undefined : edit instanceof Blob ? "blob" : current;

  const take = async (f: File | null) => {
    if (!f) return;
    setBusy(true);
    try {
      onChange(await compressImage(f));
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDrag(false);
    onActivate();
    void take(imageFrom(e.dataTransfer.items) ?? imageFrom(e.dataTransfer.files));
  };

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-n-600">
        <span>{label}</span>
        {shown && (
          <button type="button" onClick={() => onChange(null)} className="flex items-center gap-1 font-normal text-n-500 hover:text-loss">
            <X size={12} /> Remover
          </button>
        )}
      </div>
      <div
        role="button"
        tabIndex={0}
        onClick={() => {
          onActivate();
          fileRef.current?.click();
        }}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && fileRef.current?.click()}
        onFocus={onActivate}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={onDrop}
        className={cn(
          "group relative flex aspect-video cursor-pointer items-center justify-center overflow-hidden rounded-xl border transition outline-none",
          shown ? "border-n-300" : "border-dashed border-n-300 bg-n-50",
          (drag || active) && "border-n-700 ring-2 ring-n-700/25",
        )}
      >
        {shown === "blob" && blobUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={blobUrl} alt={label} className="h-full w-full object-cover" />
        ) : shown && shown !== "blob" ? (
          <ShotImage shotRef={shown} alt={label} className="h-full w-full" />
        ) : (
          <div className="px-3 text-center">
            <ImagePlus size={22} className="mx-auto text-n-500" />
            <p className="mt-1.5 text-xs text-n-700">{busy ? "A processar…" : "Colar (Ctrl+V), arrastar ou escolher"}</p>
            <p className="mt-0.5 text-[11px] text-n-500">{hint}</p>
          </div>
        )}
        {shown && (
          <span className="absolute inset-0 flex items-center justify-center bg-black/60 text-xs text-n-900 opacity-0 transition group-hover:opacity-100">
            Substituir imagem
          </span>
        )}
      </div>
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => void take(e.target.files?.[0] ?? null).then(() => (e.target.value = ""))} />
    </div>
  );
}

/** Ouve Ctrl+V enquanto o formulário está aberto e entrega a imagem ao slot alvo. */
export function usePasteImage(enabled: boolean, onImage: (f: File) => void) {
  const cb = useRef(onImage);
  cb.current = onImage;
  useEffect(() => {
    if (!enabled) return;
    const onPaste = (e: ClipboardEvent) => {
      const f = imageFrom(e.clipboardData?.items);
      if (!f) return; // texto normal: deixa colar nos campos
      e.preventDefault();
      cb.current(f);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [enabled]);
}

// ───────── Comparação antes / depois ─────────

type View = "antes" | "depois" | "lado" | "comparar";

export function ShotCompare({ before, after }: { before?: string; after?: string }) {
  const both = Boolean(before && after);
  const [view, setView] = useState<View>(both ? "lado" : before ? "antes" : "depois");
  const [pos, setPos] = useState(50);
  useEffect(() => setView(before && after ? "lado" : before ? "antes" : "depois"), [before, after]);

  const opts = [
    before && { value: "antes" as const, label: "Antes" },
    after && { value: "depois" as const, label: "Depois" },
    both && { value: "lado" as const, label: "Lado a lado" },
    both && { value: "comparar" as const, label: "Comparar" },
  ].filter(Boolean) as { value: View; label: string }[];

  const frame = "relative aspect-video w-full overflow-hidden rounded-xl border border-n-200 bg-black";
  const tag = (t: string) => <span className="absolute left-2 top-2 rounded-md bg-black/70 px-2 py-0.5 text-[11px] font-medium text-n-900 backdrop-blur">{t}</span>;

  return (
    <div className="space-y-3">
      {opts.length > 1 && <Segmented value={view} options={opts} onChange={setView} size="md" />}
      {view === "lado" ? (
        <div className="grid gap-3 md:grid-cols-2">
          <div className={frame}><ShotImage shotRef={before} alt="Antes" fit="contain" className="h-full w-full" />{tag("Antes")}</div>
          <div className={frame}><ShotImage shotRef={after} alt="Depois" fit="contain" className="h-full w-full" />{tag("Depois")}</div>
        </div>
      ) : view === "comparar" ? (
        <div className={cn(frame, "select-none")}>
          <ShotImage shotRef={after} alt="Depois" fit="contain" className="absolute inset-0 h-full w-full" />
          <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>
            <ShotImage shotRef={before} alt="Antes" fit="contain" className="h-full w-full bg-black" />
          </div>
          <div className="pointer-events-none absolute inset-y-0 w-px bg-n-950" style={{ left: `${pos}%` }}>
            <span className="absolute top-1/2 left-1/2 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/30 bg-black/70 text-n-950 backdrop-blur">
              <ChevronsLeftRight size={16} />
            </span>
          </div>
          {tag("Antes")}
          <span className="absolute right-2 top-2 rounded-md bg-black/70 px-2 py-0.5 text-[11px] font-medium text-n-900 backdrop-blur">Depois</span>
          <input
            type="range"
            min={0}
            max={100}
            value={pos}
            onChange={(e) => setPos(Number(e.target.value))}
            aria-label="Deslizar entre antes e depois"
            className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
          />
        </div>
      ) : (
        <div className={frame}>
          <ShotImage shotRef={view === "antes" ? before : after} alt={view === "antes" ? "Antes" : "Depois"} fit="contain" className="h-full w-full" />
          {tag(view === "antes" ? "Antes" : "Depois")}
        </div>
      )}
    </div>
  );
}

// ───────── Visualizador (modal global) ─────────

export function ShotViewerModal() {
  const id = useApp((s) => s.viewerTradeId);
  const openViewer = useApp((s) => s.openViewer);
  const trades = useApp((s) => s.trades);
  const positions = useApp((s) => s.positions);
  const accounts = useApp((s) => s.accounts);
  const openTradeForm = useApp((s) => s.openTradeForm);
  const activatePosition = useApp((s) => s.activatePosition);
  const t = id ? trades.find((x) => x.id === id) ?? positions.find((x) => x.id === id) : undefined;
  if (!t) return null;

  const close = () => openViewer(null);
  const stage = t.stage ?? "fechado";
  const acc = accounts.find((a) => a.id === t.accountId);
  const edit = (preset?: Partial<Trade>) => {
    close();
    openTradeForm(t.id, preset ?? null);
  };

  return (
    <Modal
      open
      onClose={close}
      size="xl"
      title={`${t.symbol} · ${t.direction === "buy" ? "Compra" : "Venda"} · ${dateTime(stage === "fechado" ? t.closedAt : t.openedAt)}`}
      footer={
        <>
          <Button variant="ghost" onClick={() => edit()}><Pencil size={14} /> {t.shots?.before || t.shots?.after ? "Editar" : "Adicionar screenshots"}</Button>
          {stage === "pendente" && <Button onClick={() => activatePosition(t.id)}><Play size={14} /> Ordem acionada</Button>}
          {stage !== "fechado" && <Button variant="primary" onClick={() => edit({ stage: "fechado" })}>Fechar trade</Button>}
        </>
      }
    >
      <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
        <TradeStatusLabel t={t} />
        {stage === "fechado" ? (
          <>
            <Money value={t.pnl} className="font-medium">{money(t.pnl, acc?.currency, { sign: true })}</Money>
            {t.risk > 0 && <span className="tnum text-n-700">{rr(rMultiple(t))}</span>}
          </>
        ) : (
          <span className="tnum text-n-600">
            Entrada {t.entry}
            {t.stopLoss ? ` · SL ${t.stopLoss}` : ""}
            {t.takeProfit ? ` · TP ${t.takeProfit}` : ""}
          </span>
        )}
        {t.setup && <span className="text-n-500">{t.setup}</span>}
        {acc && <span className="text-n-500">{acc.name}</span>}
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="min-w-0">
          {t.shots?.before || t.shots?.after ? (
            <ShotCompare before={t.shots?.before} after={t.shots?.after} />
          ) : (
            <div className="flex aspect-video flex-col items-center justify-center rounded-xl border border-dashed border-n-300 text-center">
              <ImagePlus size={28} className="text-n-500" />
              <p className="mt-2 text-sm text-n-800">Este trade ainda não tem screenshots</p>
              <p className="mt-1 text-xs text-n-500">Guarda a análise (antes) e o resultado (depois) para rever o que viste.</p>
            </div>
          )}
          {t.notes && (
            <div className="mt-4">
              <p className="mb-1 text-[10px] font-medium uppercase tracking-[0.16em] text-n-500">A tua análise</p>
              <p className="whitespace-pre-line text-sm leading-relaxed text-n-800">{t.notes}</p>
            </div>
          )}
        </div>
        {/* contexto: só as decisões que o trader tomou neste trade */}
        <aside className="rounded-2xl border border-n-200 bg-n-50 p-4 lg:max-h-[70vh] lg:overflow-y-auto" aria-label="As tuas decisões neste trade">
          <TradeDecisions t={t} />
        </aside>
      </div>
    </Modal>
  );
}
