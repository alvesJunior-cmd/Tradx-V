"use client";
// "As tuas decisões" neste trade: só o que o trader decidiu e registou (estratégia, plano da entrada,
// estado, checklist, regras, execução e a nota do diário). Aparece ao lado dos screenshots.
import type { ReactNode } from "react";
import { CheckCircle2, Mic, XCircle } from "lucide-react";
import { Money, Pill, cn, scaleWord } from "./ui";
import { useApp } from "@/lib/store";
import { planViolations, rMultiple, riskPct, sessionOf } from "@/lib/metrics";
import { STRATEGY_BY_ID, conceptLabel, conceptsOf, killZoneOf, strategyOf } from "@/lib/strategies";
import { dateTime, money, num, rr } from "@/lib/format";
import type { Trade } from "@/lib/types";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-b border-n-200/70 py-3 first:pt-0 last:border-0 last:pb-0">
      <h4 className="mb-2 text-[10px] font-medium uppercase tracking-[0.16em] text-n-500">{title}</h4>
      {children}
    </section>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-0.5 text-[13px]">
      <span className="text-n-500">{label}</span>
      <span className="tnum text-right text-n-900">{children}</span>
    </div>
  );
}

const duration = (ms: number) => {
  const m = Math.round(ms / 60000);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return h < 48 ? `${h} h ${m % 60} min` : `${Math.round(h / 24)} dias`;
};

export function TradeDecisions({ t }: { t: Trade }) {
  const accounts = useApp((s) => s.accounts);
  const plan = useApp((s) => s.plan);
  const trades = useApp((s) => s.trades);
  const journal = useApp((s) => s.journal);
  const acc = accounts.find((a) => a.id === t.accountId);
  const cur = acc?.currency;
  const stage = t.stage ?? "fechado";
  const closed = stage === "fechado";

  const sid = strategyOf(t);
  const concepts = conceptsOf(t);
  const plannedRR =
    t.entry > 0 && t.stopLoss && t.takeProfit && t.stopLoss !== t.entry ? Math.abs(t.takeProfit - t.entry) / Math.abs(t.entry - t.stopLoss) : null;
  const rp = riskPct(t, accounts);
  const violations = planViolations(t, closed ? trades : [...trades.filter((x) => x.id !== t.id), t], plan, accounts);
  const kz = sid === "ict" ? killZoneOf(t.openedAt) : null;
  const note = journal.find((j) => j.tradeId === t.id);

  return (
    <div className="text-sm">
      <p className="mb-3 text-xs text-n-500">As decisões que registaste para este trade.</p>

      <Section title="Estratégia">
        {sid ? (
          <>
            <p className="font-medium text-n-950">{STRATEGY_BY_ID[sid].name}</p>
            {concepts.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {concepts.map((c) => <Pill key={c} className="border-n-500 text-n-900">{conceptLabel(sid, c)}</Pill>)}
              </div>
            ) : (
              <p className="mt-1 text-xs text-n-500">Sem conceitos marcados.</p>
            )}
          </>
        ) : (
          <p className="text-xs text-n-500">Não marcaste a estratégia{t.setup ? ` — setup: ${t.setup}` : ""}.</p>
        )}
        {sid && t.setup && <p className="mt-2 text-xs text-n-600">Setup: {t.setup}</p>}
      </Section>

      <Section title="Plano da entrada">
        <Row label="Direção">{t.direction === "buy" ? "Compra" : "Venda"}</Row>
        <Row label="Entrada">{t.entry || "—"}</Row>
        {t.stopLoss ? <Row label="Stop loss">{t.stopLoss}</Row> : <Row label="Stop loss"><span className="text-warn">sem stop</span></Row>}
        {t.takeProfit ? <Row label="Take profit">{t.takeProfit}</Row> : null}
        {plannedRR && <Row label="R:R planeado">1:{num(plannedRR, 1)}</Row>}
        {t.lots > 0 && <Row label="Lote">{t.lots}</Row>}
        {t.risk > 0 && (
          <Row label="Risco">
            {money(t.risk, cur)} <span className={cn("text-xs", rp > plan.maxRiskPerTradePct ? "text-warn" : "text-n-500")}>· {num(rp, 2)}% da conta</span>
          </Row>
        )}
        <Row label="Sessão">
          {sessionOf(t.openedAt)}
          {sid === "ict" && <span className="text-xs text-n-500"> · {kz ? `Kill Zone ${kz}` : "fora das Kill Zones"}</span>}
        </Row>
      </Section>

      <Section title="O teu estado antes de entrar">
        {t.state ? (
          <>
            <Row label="Emoção">{scaleWord("Emoção", t.state.emotion)}</Row>
            <Row label="Foco">{scaleWord("Foco", t.state.focus)}</Row>
            <Row label="Confiança">{scaleWord("Confiança", t.state.confidence)}</Row>
            <p className={cn("mt-1.5 flex items-center gap-1.5 text-[13px]", t.state.checklistDone ? "text-n-900" : "text-warn")}>
              {t.state.checklistDone ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
              {t.state.checklistDone ? "Checklist pré-trade cumprida" : "Checklist pré-trade não cumprida"}
            </p>
          </>
        ) : (
          <p className="text-xs text-n-500">Não registaste emoção, foco nem confiança neste trade.</p>
        )}
      </Section>

      <Section title="Regras do plano">
        {violations.length ? (
          <ul className="space-y-1 text-[13px] text-n-800">
            {violations.map((v) => (
              <li key={v.code + v.label} className="flex gap-1.5"><XCircle size={14} className="mt-0.5 shrink-0 text-warn" /> {v.label}</li>
            ))}
          </ul>
        ) : (
          <p className="flex items-center gap-1.5 text-[13px] text-n-900"><CheckCircle2 size={14} /> Dentro do plano</p>
        )}
      </Section>

      <Section title={closed ? "Como terminou" : "Estado da ordem"}>
        {closed ? (
          <>
            <Row label="Saída">{t.exit || "—"}</Row>
            <Row label="Resultado"><Money value={t.pnl}>{money(t.pnl, cur, { sign: true })}</Money></Row>
            {t.risk > 0 && (
              <Row label="R conseguido">
                {rr(rMultiple(t))}
                {plannedRR && <span className="text-xs text-n-500"> de 1:{num(plannedRR, 1)} planeado</span>}
              </Row>
            )}
            <Row label="Duração">{duration(new Date(t.closedAt).getTime() - new Date(t.openedAt).getTime())}</Row>
            <Row label="Fecho">{dateTime(t.closedAt)}</Row>
          </>
        ) : (
          <>
            <Row label="Estado">{stage === "pendente" ? "Pendente (à espera de acionar)" : "Ativo (a correr)"}</Row>
            <Row label={stage === "pendente" ? "Colocada" : "Aberto"}>{dateTime(t.openedAt)}</Row>
          </>
        )}
      </Section>

      {(note || t.tags.length > 0) && (
        <Section title="Nota do diário">
          {note && (
            <div className="space-y-1.5 text-[13px]">
              <p className="flex items-center gap-1.5 text-xs text-n-500"><Mic size={12} /> Gravada {dateTime(note.createdAt)}</p>
              {note.mistake && <Row label="Erro">{note.mistake}</Row>}
              {note.emotionLabel && <Row label="Emoção">{note.emotionLabel}</Row>}
              {note.lesson && <p className="rounded-lg bg-white/[0.04] px-2.5 py-1.5 text-n-800"><b className="text-n-950">Lição:</b> {note.lesson}</p>}
              <p className="line-clamp-3 italic text-n-600">“{note.transcript}”</p>
            </div>
          )}
          {t.tags.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{t.tags.map((x) => <Pill key={x}>{x}</Pill>)}</div>}
        </Section>
      )}
    </div>
  );
}
