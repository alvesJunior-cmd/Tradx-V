"use client";
import { useState } from "react";
import { Check } from "lucide-react";
import { PLANS, toMzn, type PlanDef } from "@/lib/plans";
import { num } from "@/lib/format";
import { Button, Segmented, cn } from "./ui";

export function PricingGrid({
  onChoose,
  currentTier,
  ctaLabel = "Começar trial grátis",
}: {
  onChoose: (p: PlanDef) => void;
  currentTier?: string;
  ctaLabel?: string;
}) {
  const [cur, setCur] = useState<"USD" | "MZN">("USD");
  const [cycle, setCycle] = useState<"mensal" | "anual">("anual");
  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-center gap-3">
        <Segmented value={cycle} onChange={setCycle} options={[{ value: "mensal", label: "Mensal" }, { value: "anual", label: "Anual · −20%" }]} size="md" />
        <Segmented value={cur} onChange={setCur} options={[{ value: "USD", label: "USD" }, { value: "MZN", label: "Meticais" }]} size="md" />
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {PLANS.map((p) => {
          const usd = cycle === "anual" ? p.yearlyUsdPerMonth : p.monthlyUsd;
          const price = cur === "USD" ? `$${num(usd)}` : `${toMzn(usd).toLocaleString("pt-PT")} MT`;
          const current = currentTier === p.tier;
          return (
            <div key={p.tier} className={cn(p.highlight && "silver-glow")}>
              <div className={cn("flex h-full flex-col rounded-[24px] p-6", p.highlight ? "glass" : "border border-n-200 bg-n-50")}>
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-semibold text-n-950">{p.name}</h3>
                  {p.highlight && <span className="rounded-full bg-n-800 px-2.5 py-0.5 text-[11px] font-medium text-black">Mais escolhido</span>}
                </div>
                <p className="mt-1 text-sm text-n-500">{p.tagline}</p>
                <p className="mt-5">
                  <span className="tnum text-chrome text-4xl font-semibold tracking-tight">{price}</span>
                  <span className="text-sm text-n-500"> /mês</span>
                </p>
                <p className="mt-1 text-xs text-n-500">{cycle === "anual" ? "faturado anualmente" : "faturado mensalmente"}</p>
                <ul className="mt-6 flex-1 space-y-2.5 text-sm text-n-800">
                  {p.features.map((f) => (
                    <li key={f} className="flex gap-2.5"><Check size={16} className="mt-0.5 shrink-0 text-n-600" />{f}</li>
                  ))}
                </ul>
                <Button variant={p.highlight ? "primary" : "secondary"} size="lg" className="mt-6 w-full" disabled={current} onClick={() => onChoose(p)}>
                  {current ? "Plano atual" : ctaLabel}
                </Button>
              </div>
            </div>
          );
        })}
      </div>
      <p className="mt-5 text-center text-xs text-n-500">14 dias grátis sem cartão · Cartão via Stripe · M-Pesa e e-Mola em breve · Preços propostos, sujeitos a validação.</p>
    </div>
  );
}
