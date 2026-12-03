"use client";
// Vaelor Score — painel "vivo": número que conta, tendência real de 14 dias e medidor por zonas.
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Flame, Minus, TrendingDown, TrendingUp } from "lucide-react";
import { cn } from "./ui";
import { LiveCandles } from "./live-candles";
import { pct } from "@/lib/format";

const ZONES = [
  { from: 0, to: 50, label: "Em risco" },
  { from: 50, to: 65, label: "Em construção" },
  { from: 65, to: 80, label: "Consistente" },
  { from: 80, to: 100, label: "Elite" },
] as const;

/** Conta de 0 até ao valor (easeOutCubic). Sem animação se o utilizador pediu menos movimento. */
function useCountUp(target: number, ms = 1100) {
  const [v, setV] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      from.current = target;
      setV(target);
      return;
    }
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / ms);
      const e = 1 - Math.pow(1 - p, 3);
      setV(a + (target - a) * e);
      if (p < 1) raf = requestAnimationFrame(tick);
      else from.current = target;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

/** true depois do 1.º frame: permite transições "de 0 até ao valor" ao montar. */
function useMounted() {
  const [m, setM] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setM(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return m;
}

// ───────── Tendência (sparkline) ─────────

export function Trend({ history }: { history: { date: string; score: number | null }[] }) {
  const id = useId().replace(/:/g, "");
  const pts = history.map((h, i) => ({ i, v: h.score, date: h.date })).filter((p): p is { i: number; v: number; date: string } => p.v !== null);
  const [hover, setHover] = useState<number | null>(null);
  // com 1-2 dias a "curva" virava um bloco: mostra-se uma mensagem até haver 3 dias com trades
  if (pts.length < 3)
    return (
      <div className="flex h-full items-end justify-end pb-1 text-right text-[11px] leading-snug text-n-500">
        A tendência do score aparece
        <br />a partir de 3 dias com trades ({pts.length}/3).
      </div>
    );

  const W = 320;
  const H = 96;
  const pad = { t: 10, b: 10, l: 4, r: 10 };
  const vals = pts.map((p) => p.v);
  const lo = Math.max(0, Math.min(...vals) - 10);
  const hi = Math.min(100, Math.max(...vals) + 10);
  const span = hi - lo || 1;
  const n = history.length - 1 || 1;
  const x = (i: number) => pad.l + (i / n) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - (v - lo) / span) * (H - pad.t - pad.b);
  // curva suave (Catmull-Rom → Bézier)
  const P = pts.map((p) => [x(p.i), y(p.v)] as const);
  let d = `M${P[0][0]},${P[0][1]}`;
  for (let k = 0; k < P.length - 1; k++) {
    const p0 = P[k - 1] ?? P[k];
    const p1 = P[k];
    const p2 = P[k + 1];
    const p3 = P[k + 2] ?? p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  const last = P[P.length - 1];
  const area = `${d} L${last[0]},${H} L${P[0][0]},${H} Z`;
  const hp = hover === null ? null : pts[hover];

  return (
    <div className="relative h-full w-full">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="h-full w-full overflow-visible"
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const xi = ((e.clientX - r.left) / r.width) * W;
          let best = 0;
          pts.forEach((p, k) => (Math.abs(x(p.i) - xi) < Math.abs(x(pts[best].i) - xi) ? (best = k) : null));
          setHover(best);
        }}
      >
        <defs>
          <linearGradient id={`a${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: "rgb(var(--ink))" }} stopOpacity="0.28" />
            <stop offset="1" style={{ stopColor: "rgb(var(--ink))" }} stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`l${id}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" style={{ stopColor: "var(--color-n-500)" }} />
            <stop offset="0.6" style={{ stopColor: "var(--color-n-700)" }} />
            <stop offset="1" style={{ stopColor: "var(--color-n-950)" }} />
          </linearGradient>
          <filter id={`g${id}`} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3" />
          </filter>
        </defs>
        {[50, 65, 80].filter((t) => t > lo && t < hi).map((t) => (
          <g key={t}>
            <line x1={0} x2={W} y1={y(t)} y2={y(t)} style={{ stroke: "rgb(var(--ink) / 0.08)" }} strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
          </g>
        ))}
        {/* preenchimento ténue: os candles de fundo já dão a leitura de gráfico */}
        {pts.length >= 5 && <path d={area} fill={`url(#a${id})`} opacity={0.35} className="animate-fade-up" />}
        {/* brilho por baixo da linha */}
        <path d={d} fill="none" style={{ stroke: "rgb(var(--ink))" }} strokeOpacity="0.35" strokeWidth="4" filter={`url(#g${id})`} vectorEffect="non-scaling-stroke" />
        <path d={d} pathLength={1} fill="none" stroke={`url(#l${id})`} strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke" className="vs-draw" />
        {hp && <line x1={x(hp.i)} x2={x(hp.i)} y1={0} y2={H} style={{ stroke: "rgb(var(--ink) / 0.18)" }} vectorEffect="non-scaling-stroke" />}
      </svg>
      {/* ponto final a pulsar (fora do SVG esticado, para ficar redondo) */}
      <span className="pointer-events-none absolute" style={{ left: `${(last[0] / W) * 100}%`, top: `${(last[1] / H) * 100}%` }}>
        <svg width="28" height="28" viewBox="-14 -14 28 28" className="-translate-x-1/2 -translate-y-1/2 overflow-visible">
          <circle r="4" style={{ fill: "rgb(var(--ink))" }} className="vs-pulse" />
          <circle r="4" style={{ fill: "rgb(var(--ink))", stroke: "rgb(var(--paper))" }} strokeWidth="1.5" />
        </svg>
      </span>
      {hp && (
        <span
          className="glass pointer-events-none absolute -top-2 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg px-2 py-1 text-[11px]"
          style={{ left: `${(x(hp.i) / W) * 100}%` }}
        >
          <b className="tnum text-n-950">{hp.v}</b> <span className="text-n-500">{new Date(hp.date + "T12:00:00").toLocaleDateString("pt-PT", { day: "2-digit", month: "short" })}</span>
        </span>
      )}
    </div>
  );
}

// ───────── Medidor por zonas ─────────

const SEGMENTS = 40;
/** índices onde começam as zonas 50, 65 e 80 (pequeno espaço extra entre zonas) */
const ZONE_STARTS = [50, 65, 80].map((v) => Math.round((v / 100) * SEGMENTS));

/**
 * Medidor crescente: cada barra é mais alta do que a anterior (como uma escada de força),
 * as preenchidas crescem ao montar e o brilho continua a passar "a carregar".
 */
export function LevelMeter({ value }: { value: number }) {
  const mounted = useMounted();
  const filled = Math.round((Math.max(0, Math.min(100, value)) / 100) * SEGMENTS);
  const zone = ZONES.findIndex((z) => value >= z.from && (value < z.to || z.to === 100));
  return (
    <div>
      <div className="relative">
        <div className="flex h-16 items-end gap-[3px] sm:h-[72px]" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={value} aria-label="Vaelor Score">
          {Array.from({ length: SEGMENTS }, (_, i) => {
            const on = i < filled;
            const tip = i === filled - 1;
            const k = i / (SEGMENTS - 1); // 0 → 1 da esquerda para a direita
            const target = 18 + k * 82; // altura crescente: 18% → 100%
            return (
              <span
                key={i}
                className={cn("relative flex-1 rounded-t-[3px] rounded-b-[1px]", ZONE_STARTS.includes(i) && "ml-1.5", tip && mounted && "vs-tip")}
                style={{
                  // as preenchidas crescem do chão ao montar; as vazias ficam como "degraus" por atingir
                  height: on ? `${mounted ? target : 4}%` : `${target}%`,
                  transition: "height 700ms cubic-bezier(.2,.8,.2,1)",
                  transitionDelay: `${i * 18}ms`,
                  background: on
                    ? `linear-gradient(180deg, rgb(var(--ink) / ${0.62 + k * 0.38}) 0%, rgba(150,150,150,${0.5 + k * 0.35}) 100%)`
                    : "linear-gradient(180deg, rgb(var(--ink) / 0.06) 0%, rgb(var(--ink) / 0.02) 100%)",
                  boxShadow: on ? "inset 0 1px 0 rgb(var(--paper) / 0.35)" : "inset 0 0 0 1px rgb(var(--ink) / 0.04)",
                }}
              />
            );
          })}
        </div>
        {/* brilho a percorrer a parte preenchida */}
        <div className="pointer-events-none absolute inset-y-0 left-0 overflow-hidden" style={{ width: `${(filled / SEGMENTS) * 100}%` }}>
          {mounted && <span className="vs-sheen" />}
        </div>
      </div>
      {/* marcas dos limites das zonas */}
      <div className="relative mt-1.5 h-3.5 text-[10px] text-n-500">
        {[50, 65, 80].map((v) => (
          <span key={v} className="tnum absolute -translate-x-1/2" style={{ left: `${v}%` }}>{v}</span>
        ))}
      </div>
      <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[11px] text-n-500">
        <span className="font-medium text-n-950">● {ZONES[zone]?.label}</span>
        {zone < ZONES.length - 1 && (
          <span>· faltam <b className="tnum text-n-800">{ZONES[zone].to - Math.round(value)}</b> pts para {ZONES[zone + 1].label}</span>
        )}
      </p>
    </div>
  );
}

// ───────── Componentes do score ─────────

export function SegmentBar({ label, weight, value, delay = 0 }: { label: string; weight: string; value: number; delay?: number }) {
  const mounted = useMounted();
  const n = 25;
  const filled = Math.round((value / 100) * n);
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between text-xs">
        <span className="text-n-700">
          {label} <span className="text-n-500">· {weight}</span>
        </span>
        <span className="tnum font-medium text-n-950">{value}</span>
      </div>
      <div className="flex h-2 gap-[2px]">
        {Array.from({ length: n }, (_, i) => (
          <span
            key={i}
            className="flex-1 rounded-[1.5px] transition-colors duration-300"
            style={{
              background: mounted && i < filled ? `rgb(var(--ink) / ${0.35 + (i / n) * 0.6})` : "rgb(var(--ink) / 0.08)",
              transitionDelay: `${delay + i * 18}ms`,
            }}
          />
        ))}
      </div>
    </div>
  );
}

export interface ScorePanelProps {
  score: number;
  label: string;
  D: number;
  S: number;
  R: number;
  P: number;
  history: { date: string; score: number | null }[];
  streak?: number;
  checklistRate?: number;
  tiltCount?: number;
  note?: string;
  className?: string;
}

/** Painel do Vaelor Score (superfície de vidro, PRD §10). */
export function ScorePanel(p: ScorePanelProps) {
  const shown = useCountUp(p.score);
  const delta = useMemo(() => {
    const vals = p.history.filter((h) => h.score !== null) as { date: string; score: number }[];
    if (vals.length < 2) return null;
    const now = vals[vals.length - 1].score;
    const ref = p.history.length >= 8 ? p.history[p.history.length - 8].score ?? vals[0].score : vals[0].score;
    return now - ref;
  }, [p.history]);

  return (
    <div className={cn("silver-glow min-w-0", p.className)}>
      <div className="glass relative overflow-hidden rounded-[24px] p-5 sm:p-6">
        {/* luz a respirar atrás do número */}
        <div aria-hidden className="vs-breathe pointer-events-none absolute -left-10 -top-10 h-56 w-56 rounded-full bg-[radial-gradient(circle,var(--breathe),transparent_65%)] blur-2xl" />

        <div className="relative flex items-start justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.22em] text-n-500">Vaelor Score</p>
            <p className="mt-1 text-sm text-n-700">{p.label}</p>
          </div>
          {p.streak !== undefined && (
            <span className="flex shrink-0 items-center gap-1.5 rounded-full border border-white/15 bg-black/20 px-2.5 py-1 text-xs text-n-700" title="Dias seguidos dentro do plano">
              <Flame size={13} /> {p.streak} dia{p.streak === 1 ? "" : "s"} no plano
            </span>
          )}
        </div>

        <div className="relative mt-4 grid items-end gap-4 sm:grid-cols-[auto_1fr]">
          {/* candles vivos presos a este bloco (número + tendência): nunca invadem o medidor,
              seja qual for a largura do painel; ocupam a largura toda do cartão (-inset-x = padding) */}
          <LiveCandles className="absolute -left-5 -top-3 h-[calc(100%+1rem)] w-[calc(100%+2.5rem)] sm:-left-6 sm:w-[calc(100%+3rem)]" opacity={0.18} />
          <div className="relative">
            <div className="flex items-end gap-1.5">
              <span className="tnum text-chrome text-7xl font-semibold leading-none tracking-tighter sm:text-[84px]">{Math.round(shown)}</span>
              <span className="mb-2 text-sm text-n-500">/100</span>
            </div>
            {delta !== null && (
              <span className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.04] px-2.5 py-1 text-[11px] text-n-700">
                {delta > 0 ? <TrendingUp size={13} /> : delta < 0 ? <TrendingDown size={13} /> : <Minus size={13} />}
                <span className="tnum text-n-950">{delta > 0 ? "+" : ""}{delta}</span> pts em 7 dias
              </span>
            )}
          </div>
          <div className="relative h-24 min-w-0">
            <Trend history={p.history} />
            <p className="sr-only">Tendência do Vaelor Score nos últimos {p.history.length} dias</p>
          </div>
        </div>

        <div className="relative mt-5">
          <LevelMeter value={p.score} />
        </div>

        <div className="relative mt-5 grid gap-3 sm:grid-cols-2 sm:gap-x-6">
          <SegmentBar label="Desempenho" weight="40%" value={p.D} />
          <SegmentBar label="Disciplina" weight="25%" value={p.S} delay={80} />
          <SegmentBar label="Gestão de risco" weight="20%" value={p.R} delay={160} />
          <SegmentBar label="Psicologia" weight="15%" value={p.P} delay={240} />
        </div>

        {(p.checklistRate !== undefined || p.tiltCount !== undefined) && (
          <div className="relative mt-5 grid grid-cols-3 gap-2 border-t border-white/10 pt-4 text-center">
            <div>
              <p className="tnum text-lg font-semibold text-n-950">{p.P}</p>
              <p className="text-[11px] text-n-500">Psychology Score</p>
            </div>
            <div>
              <p className="tnum text-lg font-semibold text-n-950">{pct(p.checklistRate ?? 0, 0)}</p>
              <p className="text-[11px] text-n-500">Checklist cumprida</p>
            </div>
            <div>
              <p className={cn("tnum text-lg font-semibold", p.tiltCount ? "text-warn" : "text-n-950")}>{p.tiltCount ?? 0}</p>
              <p className="text-[11px] text-n-500">Sinais de tilt</p>
            </div>
          </div>
        )}
        {p.note && <p className="relative mt-3 text-[11px] text-n-500">ⓘ {p.note}</p>}
      </div>
    </div>
  );
}
