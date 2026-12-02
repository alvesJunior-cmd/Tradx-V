"use client";
import { useRouter } from "next/navigation";
import { Mic } from "lucide-react";
import { PricingGrid } from "./pricing";
import { LevelMeter, SegmentBar, Trend } from "./score-panel";
import { WEEKDAYS } from "@/lib/metrics";
import { cn } from "./ui";

export function LandingPricing() {
  const router = useRouter();
  return <PricingGrid onChoose={() => router.push("/registar")} />;
}

// tendência fixa de 14 dias para a pré-visualização do Vaelor Score
const DEMO_HISTORY = [58, 61, 60, 63, 62, 66, 65, 68, 67, 70, 69, 72, 73, 74].map((score, i) => ({ date: `2026-11-${String(10 + i).padStart(2, "0")}`, score }));

// padrão fixo de um mês para a pré-visualização (1 = Take Profit, -1 = Loss Trade, 0 = sem operações)
const PATTERN = [0, 0, 1, -1, 1, 0, 0, 1, 1, -1, 1, 1, 0, 0, -1, 1, 1, 1, -1, 0, 0, 1, -1, 1, 1, 1, 0, 0, 1, 1, 0, 0, 0, 0, 0];

export function HeroPreview() {
  return (
    <div className="relative mx-auto w-full max-w-xl">
      <div className="silver-glow">
        <div className="glass rounded-[28px] p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <p className="text-xs uppercase tracking-[0.22em] text-n-500">Vaelor Score</p>
            <span className="rounded-full border border-white/15 px-2.5 py-1 text-[11px] text-n-700">Consistente</span>
          </div>
          <div className="mt-4 grid items-end gap-4 sm:grid-cols-[auto_1fr]">
            <div className="flex items-end gap-1.5">
              <span className="tnum text-chrome text-7xl font-semibold leading-none tracking-tighter">74</span>
              <span className="mb-2 text-sm text-n-500">/100</span>
            </div>
            <div className="h-20 min-w-0"><Trend history={DEMO_HISTORY} /></div>
          </div>
          <div className="mt-4"><LevelMeter value={74} /></div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 sm:gap-x-6">
            <SegmentBar label="Desempenho" value={71} weight="40%" />
            <SegmentBar label="Disciplina" value={82} weight="25%" delay={80} />
            <SegmentBar label="Gestão de risco" value={78} weight="20%" delay={160} />
            <SegmentBar label="Psicologia" value={63} weight="15%" delay={240} />
          </div>
          <div className="mt-5 grid grid-cols-7 gap-1 border-t border-white/10 pt-4">
            {WEEKDAYS.map((w) => <span key={w} className="text-center text-[10px] text-n-500">{w}</span>)}
            {PATTERN.map((v, i) => (
              <span key={i} className={cn("aspect-square rounded-md", v === 1 && "bg-n-800", v === -1 && "bg-n-400", v === 0 && "bg-n-50 ring-1 ring-n-200")} />
            ))}
          </div>
        </div>
      </div>
      <div className="glass animate-fade-up absolute -bottom-16 -left-4 hidden w-60 rounded-[22px] p-4 sm:block lg:-left-24" style={{ background: "color-mix(in srgb, var(--color-n-50) 86%, transparent)" }}>
        <div className="flex items-center gap-3">
          <span className="btn-silver flex h-10 w-10 items-center justify-center rounded-full"><Mic size={18} /></span>
          <div>
            <p className="text-sm font-medium text-n-950">Nota de voz · 0:12</p>
            <p className="text-[11px] text-n-500">XAUUSD · Loss Trade</p>
          </div>
        </div>
        <p className="mt-3 text-xs italic text-n-700">“Entrei antes da confirmação, estava ansioso…”</p>
        <div className="mt-2 flex flex-wrap gap-1">
          {["entrada antecipada", "ansiedade", "checklist ✗"].map((t) => (
            <span key={t} className="rounded-full border border-white/15 px-2 py-0.5 text-[10px] text-n-700">{t}</span>
          ))}
        </div>
      </div>
      <div className="glass absolute -right-4 -top-16 hidden rounded-[18px] px-4 py-3 sm:block lg:-right-12" style={{ background: "color-mix(in srgb, var(--color-n-50) 86%, transparent)" }}>
        <p className="text-[11px] text-n-500">Prop Firm Guardian</p>
        <p className="mt-0.5 text-sm font-medium text-warn">Drawdown diário a 72%</p>
        <p className="tnum text-[11px] text-n-600">Restam $1 400 até ao limite</p>
      </div>
    </div>
  );
}
