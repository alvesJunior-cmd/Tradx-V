"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { AlertTriangle, BookOpenCheck, GraduationCap, Lightbulb, ListChecks, MessageCircleQuestion, TrendingUp } from "lucide-react";
import { useApp, useScopedTrades } from "@/lib/store";
import { STRATEGIES, STRATEGY_BY_ID, type StrategyId } from "@/lib/strategies";
import { strategyInsights, strategyStats, type StrategyInsight } from "@/lib/strategy-insights";
import { money, pct, rr, uid } from "@/lib/format";
import { Button, Card, CardHeader, Empty, Segmented, Stat, cn } from "@/components/ui";
import { PageTitle } from "@/components/app-shell";

const askHref = (q: string) => `/app/ai?q=${encodeURIComponent(q)}`;

const QUESTIONS: Record<StrategyId, string[]> = {
  smc: ["Explica-me a diferença entre BOS e CHoCH", "Como identifico um order block válido?", "Revê os meus trades SMC: onde estou a errar?"],
  sd: ["Como marco proximal e distal numa zona?", "Porque é que zonas frescas são melhores?", "Revê os meus trades de Supply & Demand"],
  ict: ["Explica o modelo Silver Bullet passo a passo", "O que é OTE e como o junto ao FVG?", "Revê os meus trades ICT e as Kill Zones"],
};

function InsightCard({ i }: { i: StrategyInsight }) {
  const Icon = i.tone === "forte" ? TrendingUp : i.tone === "fraco" ? AlertTriangle : Lightbulb;
  return (
    <div className={cn("flex gap-3 rounded-2xl border p-4", i.tone === "fraco" ? "border-warn/30 bg-warn/[0.04]" : "border-n-200 bg-n-50")}>
      <Icon size={18} className={cn("mt-0.5 shrink-0", i.tone === "fraco" ? "text-warn" : i.tone === "forte" ? "text-n-950" : "text-n-600")} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-n-950">{i.title}</p>
        <p className="mt-1 text-xs leading-relaxed text-n-600">{i.body}</p>
        <Link href={askHref(`${i.title}. ${i.body} O que devo mudar?`)} className="mt-2 inline-flex items-center gap-1 text-[11px] text-n-500 hover:text-n-950">
          <MessageCircleQuestion size={12} /> Perguntar ao mentor
        </Link>
      </div>
    </div>
  );
}

export default function MentorPage() {
  const trades = useScopedTrades();
  const plan = useApp((s) => s.plan);
  const savePlan = useApp((s) => s.savePlan);
  const toast = useApp((s) => s.toast);
  const accounts = useApp((s) => s.accounts);
  const [sid, setSid] = useState<StrategyId>("smc");

  const stats = useMemo(() => strategyStats(trades), [trades]);
  const insights = useMemo(() => strategyInsights(trades), [trades]);
  const st = STRATEGY_BY_ID[sid];
  const mine = stats.find((s) => s.id === sid);
  const cur = accounts[0]?.currency ?? "USD";

  const useChecklist = () => {
    if (plan.checklist.length && !confirm(`Substituir a checklist do plano (${plan.checklist.length} itens) pela checklist ${st.short}?`)) return;
    savePlan({ ...plan, checklist: st.checklist.map((label, i) => ({ id: uid(), label, order: i + 1 })) });
    toast({ tone: "sucesso", title: `Checklist ${st.short} aplicada ao plano`, body: "Vai aparecer no check-in diário e ao registar trades." });
  };

  return (
    <>
      <PageTitle
        title="Mentor TRADX"
        subtitle="SMC · Supply & Demand · ICT — playbooks e insights tirados dos teus trades"
        action={<Link href={askHref("Que estratégia está a funcionar melhor para mim e porquê?")}><Button variant="primary"><GraduationCap size={15} /> Falar com o mentor</Button></Link>}
      />

      <Card>
        <CardHeader title="Insights das tuas estratégias" subtitle="Só afirmações com amostra suficiente (≥ 5 trades)" icon={<Lightbulb size={16} />} />
        {insights.length ? (
          <div className="grid gap-3 lg:grid-cols-2">
            {insights.slice(0, 8).map((i) => <InsightCard key={i.id} i={i} />)}
          </div>
        ) : (
          <p className="py-4 text-center text-sm text-n-500">
            Ainda sem dados suficientes. Marca a estratégia e os conceitos ao registar trades e os insights aparecem aqui.
          </p>
        )}
      </Card>

      <div className="flex flex-wrap items-center gap-3">
        <Segmented size="md" value={sid} onChange={setSid} options={STRATEGIES.map((s) => ({ value: s.id, label: s.short === "S&D" ? "Supply & Demand" : s.short }))} />
        <span className="text-sm text-n-500">{st.tagline}</span>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_1fr]">
        <div className="space-y-4">
          <Card>
            <CardHeader title={`O teu desempenho em ${st.short}`} subtitle="Trades fechados da conta selecionada" icon={<TrendingUp size={16} />} />
            {mine ? (
              <>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Stat label="Trades" value={mine.trades} sub={`checklist ${pct(mine.checklistRate, 0)}`} />
                  <Stat label="Win rate" value={pct(mine.winRate, 0)} />
                  <Stat label="Expectativa" value={rr(mine.expR)} tone={mine.expR >= 0 ? "tp" : "loss"} />
                  <Stat label="Resultado" value={money(mine.pnl, cur, { sign: true, short: true })} tone={mine.pnl >= 0 ? "tp" : "loss"} />
                </div>
                <div className="mt-5 -mx-5 overflow-x-auto">
                  <table className="w-full min-w-[420px] text-sm">
                    <thead>
                      <tr className="border-b border-n-200 text-left text-xs text-n-500">
                        <th className="px-5 py-2 font-medium">Conceito</th>
                        <th className="px-2 py-2 text-right font-medium">Trades</th>
                        <th className="px-2 py-2 text-right font-medium">Acerto</th>
                        <th className="px-5 py-2 text-right font-medium">R médio</th>
                      </tr>
                    </thead>
                    <tbody>
                      {mine.concepts.map((c) => (
                        <tr key={c.id} className="border-b border-n-200/60 last:border-0">
                          <td className="px-5 py-2.5">
                            <span className="text-n-900">{c.label}</span>
                            <div className="mt-1 h-1 w-full max-w-40 overflow-hidden rounded-full bg-white/10">
                              <div className="h-full rounded-full bg-gradient-to-r from-n-500 to-n-950" style={{ width: `${Math.round(c.winRate * 100)}%` }} />
                            </div>
                          </td>
                          <td className="tnum px-2 py-2.5 text-right text-n-600">{c.trades}</td>
                          <td className="tnum px-2 py-2.5 text-right text-n-800">{pct(c.winRate, 0)}</td>
                          <td className={cn("tnum px-5 py-2.5 text-right font-medium", c.expR >= 0 ? "text-tp" : "text-loss")}>{rr(c.expR)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!mine.concepts.length && <p className="px-5 py-4 text-sm text-n-500">Marca os conceitos nos trades para ver o que funciona.</p>}
                </div>
              </>
            ) : (
              <Empty
                icon={<GraduationCap size={26} />}
                title={`Sem trades ${st.short} ainda`}
                body={`Ao registar um trade, escolhe ${st.short} em "Estratégia" e marca os conceitos usados. O mentor cruza isso com os teus resultados.`}
              />
            )}
          </Card>

          <Card>
            <CardHeader title="Pergunta ao mentor" icon={<MessageCircleQuestion size={16} />} />
            <div className="flex flex-wrap gap-2">
              {QUESTIONS[sid].map((q) => (
                <Link key={q} href={askHref(q)} className="rounded-full border border-n-300 px-3 py-1.5 text-xs text-n-800 hover:border-n-500 hover:text-n-950">{q}</Link>
              ))}
            </div>
          </Card>
        </div>

        <Card>
          <CardHeader title={`Playbook ${st.name}`} subtitle="Base de conhecimento TRADX" icon={<BookOpenCheck size={16} />} />
          <p className="text-sm leading-relaxed text-n-700">{st.summary}</p>

          <h4 className="mt-5 text-xs font-medium uppercase tracking-wider text-n-500">Modelo de entrada</h4>
          <ol className="mt-2 space-y-2">
            {st.entryModel.map((s, i) => (
              <li key={s} className="flex gap-3 text-sm text-n-800">
                <span className="tnum flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-n-400 text-[11px] text-n-700">{i + 1}</span>
                {s}
              </li>
            ))}
          </ol>

          <div className="mt-5 flex items-center justify-between gap-2">
            <h4 className="text-xs font-medium uppercase tracking-wider text-n-500">Checklist {st.short}</h4>
            <Button size="sm" onClick={useChecklist}><ListChecks size={13} /> Usar no meu plano</Button>
          </div>
          <ul className="mt-2 space-y-1.5">
            {st.checklist.map((c) => (
              <li key={c} className="flex items-start gap-2 text-sm text-n-800">
                <span className="mt-1 h-3.5 w-3.5 shrink-0 rounded border border-n-400" /> {c}
              </li>
            ))}
          </ul>

          <h4 className="mt-5 text-xs font-medium uppercase tracking-wider text-n-500">Conceitos</h4>
          <div className="mt-2 divide-y divide-n-200/70 rounded-xl border border-n-200">
            {st.concepts.map((c) => (
              <details key={c.id} className="group px-3 py-2.5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-sm text-n-900">
                  {c.label}
                  <span className="text-n-500 transition group-open:rotate-45">+</span>
                </summary>
                <p className="mt-1.5 text-xs leading-relaxed text-n-600">{c.short}</p>
                <p className="mt-1 text-xs leading-relaxed text-n-700"><b className="text-n-900">Na prática:</b> {c.howTo}</p>
              </details>
            ))}
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <h4 className="text-xs font-medium uppercase tracking-wider text-n-500">Invalidação</h4>
              <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-n-700">
                {st.invalidation.map((x) => <li key={x}>• {x}</li>)}
              </ul>
            </div>
            <div>
              <h4 className="text-xs font-medium uppercase tracking-wider text-n-500">Erros comuns</h4>
              <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-n-700">
                {st.mistakes.map((x) => <li key={x}>• {x}</li>)}
              </ul>
            </div>
          </div>
          <p className="mt-5 text-[11px] text-n-500">Conteúdo educativo sobre métodos de análise. Não é aconselhamento financeiro nem sinal de entrada.</p>
        </Card>
      </div>
    </>
  );
}
