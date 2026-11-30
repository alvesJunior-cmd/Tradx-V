"use client";
import { useRouter } from "next/navigation";
import { Mic } from "lucide-react";
import { PricingGrid } from "./pricing";
import { ScoreRing, SubBar } from "./charts";
import { WEEKDAYS } from "@/lib/metrics";
import { cn } from "./ui";

export function LandingPricing() {
  const router = useRouter();
  return <PricingGrid onChoose={() => router.push("/registar")} />;
}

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
          <div className="mt-4 flex flex-col items-center gap-6 sm:flex-row">
            <ScoreRing score={74} size={150} label="de 100" />
            <div className="w-full flex-1 space-y-3">
              <SubBar label="Desempenho" value={71} weight="40%" />
              <SubBar label="Disciplina" value={82} weight="25%" />
              <SubBar label="Gestão de risco" value={78} weight="20%" />
              <SubBar label="Psicologia" value={63} weight="15%" />
            </div>
          </div>
          <div className="mt-5 grid grid-cols-7 gap-1 border-t border-white/10 pt-4">
            {WEEKDAYS.map((w) => <span key={w} className="text-center text-[10px] text-n-500">{w}</span>)}
            {PATTERN.map((v, i) => (
              <span key={i} className={cn("aspect-square rounded-md", v === 1 && "bg-n-800", v === -1 && "bg-n-400", v === 0 && "bg-n-50 ring-1 ring-n-200")} />
            ))}
          </div>
        </div>
      </div>
      <div className="glass animate-fade-up absolute -bottom-16 -left-4 hidden w-60 rounded-[22px] p-4 sm:block lg:-left-24" style={{ background: "rgba(10,10,10,0.82)" }}>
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
      <div className="glass absolute -right-4 -top-16 hidden rounded-[18px] px-4 py-3 sm:block lg:-right-12" style={{ background: "rgba(10,10,10,0.82)" }}>
        <p className="text-[11px] text-n-500">Prop Firm Guardian</p>
        <p className="mt-0.5 text-sm font-medium text-warn">Drawdown diário a 72%</p>
        <p className="tnum text-[11px] text-n-600">Restam $1 400 até ao limite</p>
      </div>
    </div>
  );
}
