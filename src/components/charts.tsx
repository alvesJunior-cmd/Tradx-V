"use client";
import { useId, useMemo, useState } from "react";
import { cn } from "./ui";
import { money, dateShort, pct } from "@/lib/format";
import type { EquityPoint, Breakdown } from "@/lib/metrics";

// ───────── Anel do Vaelor Score (0-100) ─────────
export function ScoreRing({ score, size = 168, label }: { score: number; size?: number; label?: string }) {
  const id = useId();
  const stroke = 12;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, score));
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <defs>
          <linearGradient id={`g${id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#FAFAFA" />
            <stop offset="0.5" stopColor="#A3A3A3" />
            <stop offset="1" stopColor="#E5E5E5" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={`url(#g${id})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v / 100)}
          style={{ transition: "stroke-dashoffset 900ms cubic-bezier(.2,.7,.2,1)" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="tnum text-chrome text-5xl font-semibold tracking-tight">{Math.round(v)}</span>
        {label && <span className="mt-0.5 text-xs text-n-600">{label}</span>}
      </div>
    </div>
  );
}

export function SubBar({ label, value, weight }: { label: string; value: number; weight: string }) {
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between text-xs">
        <span className="text-n-700">
          {label} <span className="text-n-500">· {weight}</span>
        </span>
        <span className="tnum font-medium text-n-950">{value}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full bg-gradient-to-r from-n-500 to-n-950 transition-all duration-700" style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

// ───────── Curva de capital ─────────
export function EquityChart({ points, initial, currency = "USD", height = 220 }: { points: EquityPoint[]; initial: number; currency?: string; height?: number }) {
  const id = useId();
  const [hover, setHover] = useState<number | null>(null);
  const W = 800;
  const H = height;
  const pad = { t: 12, r: 8, b: 22, l: 8 };
  const series = useMemo(() => (points.length ? [{ date: "", equity: initial, pnl: 0 }, ...points] : []), [points, initial]);
  if (series.length < 2)
    return <div className="flex items-center justify-center text-sm text-n-500" style={{ height }}>Sem dados suficientes no período.</div>;
  const ys = series.map((p) => p.equity);
  const min = Math.min(...ys, initial);
  const max = Math.max(...ys, initial);
  const span = max - min || 1;
  const x = (i: number) => pad.l + (i / (series.length - 1)) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - (v - min) / span) * (H - pad.t - pad.b);
  const line = series.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.equity).toFixed(1)}`).join(" ");
  const area = `${line} L${x(series.length - 1)},${H - pad.b} L${x(0)},${H - pad.b} Z`;
  const last = series[series.length - 1];
  const up = last.equity >= initial;
  const h = hover !== null ? series[hover] : null;

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full touch-none"
        style={{ height }}
        preserveAspectRatio="none"
        onPointerMove={(e) => {
          const rect = (e.currentTarget as SVGElement).getBoundingClientRect();
          const rel = (e.clientX - rect.left) / rect.width;
          setHover(Math.max(1, Math.min(series.length - 1, Math.round(rel * (series.length - 1)))));
        }}
        onPointerLeave={() => setHover(null)}
        role="img"
        aria-label={`Curva de capital: de ${money(initial, currency)} para ${money(last.equity, currency)}`}
      >
        <defs>
          <linearGradient id={`a${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: "var(--color-n-800)" }} stopOpacity="0.22" />
            <stop offset="1" style={{ stopColor: "var(--color-n-800)" }} stopOpacity="0" />
          </linearGradient>
        </defs>
        <line x1={pad.l} x2={W - pad.r} y1={y(initial)} y2={y(initial)} style={{ stroke: "var(--color-n-400)" }} strokeDasharray="4 6" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        <path d={area} fill={`url(#a${id})`} />
        <path d={line} fill="none" style={{ stroke: "var(--color-n-800)" }} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        {h && hover !== null && (
          <>
            <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={H - pad.b} style={{ stroke: "var(--color-n-500)" }} strokeWidth="1" vectorEffect="non-scaling-stroke" />
            <circle cx={x(hover)} cy={y(h.equity)} r="4" style={{ fill: "var(--color-n-950)", stroke: "var(--color-base)" }} strokeWidth="2" vectorEffect="non-scaling-stroke" />
          </>
        )}
      </svg>
      <div className="pointer-events-none absolute left-2 top-1 text-[11px] text-n-500">
        {h ? (
          <span className="glass inline-flex gap-3 rounded-lg px-2.5 py-1.5 text-xs">
            <span className="text-n-700">{dateShort(h.date)}</span>
            <span className="tnum font-medium text-n-950">{money(h.equity, currency)}</span>
            <span className={cn("tnum", h.pnl >= 0 ? "text-tp" : "text-loss")}>{money(h.pnl, currency, { sign: true })}</span>
          </span>
        ) : (
          <span className={cn("tnum", up ? "text-tp" : "text-loss")}>
            {money(last.equity - initial, currency, { sign: true })} no período
          </span>
        )}
      </div>
      <div className="mt-1 flex justify-between px-1 text-[10px] text-n-500">
        <span>{dateShort(series[1].date)}</span>
        <span>{dateShort(last.date)}</span>
      </div>
    </div>
  );
}

// ───────── Barras de quebra (análises) ─────────
export function BarList({ rows, currency = "USD", showWinRate = true }: { rows: Breakdown[]; currency?: string; showWinRate?: boolean }) {
  if (!rows.length) return <p className="py-6 text-center text-sm text-n-500">Sem dados.</p>;
  const maxAbs = Math.max(...rows.map((r) => Math.abs(r.pnl)), 1);
  return (
    <div className="space-y-2.5">
      {rows.map((r) => (
        <div key={r.key} className="grid grid-cols-[minmax(0,7rem)_1fr_auto] items-center gap-3 text-sm">
          <span className="truncate text-n-700" title={r.key}>{r.key}</span>
          <div className="relative h-6">
            <div className="absolute inset-y-0 left-1/2 w-px bg-n-300" />
            <div
              className={cn("absolute top-1 h-4 rounded-sm", r.pnl >= 0 ? "left-1/2 bg-n-800" : "right-1/2 bg-n-400")}
              style={{ width: `${(Math.abs(r.pnl) / maxAbs) * 50}%` }}
            />
          </div>
          <span className="tnum w-36 text-right text-xs">
            <span className={r.pnl >= 0 ? "text-tp" : "text-loss"}>{money(r.pnl, currency, { sign: true, compact: true })}</span>
            {showWinRate && <span className="ml-2 text-n-500">{pct(r.winRate, 0)} · {r.trades}</span>}
          </span>
        </div>
      ))}
    </div>
  );
}

// ───────── Medidor semicircular (drawdown prop firm) ─────────
export function Gauge({ value, label, sub }: { value: number; label: string; sub?: string }) {
  const v = Math.max(0, Math.min(1.2, value));
  const r = 52;
  const c = Math.PI * r;
  const tone = value >= 0.9 ? "var(--color-loss)" : value >= 0.7 ? "var(--color-warn)" : "var(--color-n-800)";
  return (
    <div className="flex flex-col items-center">
      <svg width="132" height="76" viewBox="0 0 132 76" role="img" aria-label={`${label}: ${Math.round(value * 100)}% do limite`}>
        <path d="M14 66 A52 52 0 0 1 118 66" fill="none" style={{ stroke: "var(--color-n-200)" }} strokeWidth="10" strokeLinecap="round" />
        {/* marcas de 70% e 90% */}
        {[0.7, 0.9].map((m) => {
          const a = Math.PI * (1 - m);
          return <line key={m} x1={66 + Math.cos(a) * 44} y1={66 - Math.sin(a) * 44} x2={66 + Math.cos(a) * 60} y2={66 - Math.sin(a) * 60} style={{ stroke: "var(--color-n-400)" }} strokeWidth="1.5" />;
        })}
        <path
          d="M14 66 A52 52 0 0 1 118 66"
          fill="none"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.min(1, v))}
          style={{ stroke: tone, transition: "stroke-dashoffset 700ms ease" }}
        />
        <text x="66" y="62" textAnchor="middle" className="tnum" style={{ fill: "var(--color-n-950)" }} fontSize="20" fontWeight="600">
          {Math.round(value * 100)}%
        </text>
      </svg>
      <p className="-mt-1 text-xs font-medium text-n-800">{label}</p>
      {sub && <p className="tnum text-[11px] text-n-500">{sub}</p>}
    </div>
  );
}
