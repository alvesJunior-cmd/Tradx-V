import Link from "next/link";
import { ArrowRight, Brain, CalendarDays, Mic, ShieldAlert, Sparkles, Target, Wallet } from "lucide-react";
import { Logo } from "@/components/logo";
import { HeroPreview, LandingPricing } from "@/components/landing-parts";

const FEATURES = [
  { icon: Mic, title: "Diário por voz", body: "Grava 10 segundos depois do trade. A IA extrai o erro, a emoção e se cumpriste a checklist. Tu confirmas antes de guardar." },
  { icon: Target, title: "Vaelor Score", body: "Um número de 0 a 100 que junta desempenho, disciplina, gestão de risco e psicologia. Sobe quando segues o plano — não quando tens sorte." },
  { icon: ShieldAlert, title: "Prop Firm Guardian", body: "Drawdown diário e máximo por conta, com alertas a 70% e 90% do limite e calculadora de lote que respeita o que resta." },
  { icon: Brain, title: "Tilt Radar", body: "Deteta trades de vingança, aumentos de lote depois de perdas e overtrading — antes de virarem uma conta queimada." },
  { icon: Sparkles, title: "IA que diz a verdade", body: "Insights semanais que citam trades concretos. Se o resultado é mau, a Vaelor AI diz porquê — e sugere uma regra para o plano." },
  { icon: CalendarDays, title: "Números que batem certo", body: "Dashboard, calendário, relatórios e IA leem da mesma camada de métricas. O P&L do calendário é sempre o do dashboard." },
];

const LOOP = ["Plano", "Checklist pré-trade", "Operação", "Nota de voz", "Métricas", "Insight da IA", "Ajuste do plano"];

const FAQ = [
  ["Preciso de cartão para o trial?", "Não. São 14 dias grátis, sem cartão. No fim escolhes um plano ou ficas só com leitura."],
  ["Funciona com a minha corretora?", "Importas o histórico em CSV do MT4/MT5 ou de qualquer corretora. A sincronização automática MT4/MT5 chega na fase 2."],
  ["Posso pagar com M-Pesa ou e-Mola?", "Os preços aparecem em dólares e em meticais. Cartão via Stripe já; M-Pesa e e-Mola estão em validação com o agregador."],
  ["A Vaelor AI dá sinais de trading?", "Não. A IA analisa o teu comportamento — disciplina, risco, emoção e execução do plano. Não recomenda operações."],
  ["Os meus dados estão seguros?", "Cada tabela tem Row Level Security, os áudios ficam em armazenamento privado e eliminar a conta apaga tudo."],
];

export default function Landing() {
  return (
    <div className="bg-grid relative overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[720px] bg-[radial-gradient(60%_50%_at_50%_0%,rgba(229,229,229,0.10),transparent_70%)]" />

      <header className="sticky top-0 z-40 px-3 pt-3">
        <nav className="glass mx-auto flex h-14 max-w-6xl items-center gap-6 rounded-[20px] px-4">
          <Link href="/"><Logo size={28} /></Link>
          <div className="hidden items-center gap-6 text-sm text-n-600 md:flex">
            <a href="#funcionalidades" className="hover:text-n-950">Funcionalidades</a>
            <a href="#score" className="hover:text-n-950">Vaelor Score</a>
            <a href="#precos" className="hover:text-n-950">Preços</a>
            <a href="#faq" className="hover:text-n-950">FAQ</a>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <Link href="/entrar" className="rounded-xl px-3 py-2 text-sm text-n-700 hover:text-n-950">Entrar</Link>
            <Link href="/registar" className="btn-silver rounded-xl px-4 py-2 text-sm font-medium">Começar grátis</Link>
          </div>
        </nav>
      </header>

      <main>
        {/* Hero */}
        <section className="mx-auto grid max-w-6xl items-center gap-20 px-5 pb-32 pt-16 lg:grid-cols-2 lg:pt-28">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-n-300 px-3 py-1 text-xs text-n-600">
              <span className="h-1.5 w-1.5 rounded-full bg-n-800" /> Diário de trading com IA · em português
            </p>
            <h1 className="mt-6 text-4xl font-semibold leading-[1.05] tracking-tight sm:text-6xl">
              <span className="text-chrome">O diário de trading</span>
              <br />
              <span className="text-n-950">que te diz a verdade.</span>
            </h1>
            <p className="mt-6 max-w-lg text-lg leading-relaxed text-n-600">
              Regista operações por voz, mede a tua disciplina com o Vaelor Score e protege a tua conta de prop firm antes de violares o drawdown.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/registar" className="btn-silver inline-flex h-12 items-center justify-center gap-2 rounded-xl px-6 text-[15px] font-medium">
                Começar 14 dias grátis <ArrowRight size={16} />
              </Link>
              <Link href="/app?demo=1" className="inline-flex h-12 items-center justify-center rounded-xl border border-n-300 bg-n-100 px-6 text-[15px] font-medium text-n-900 hover:border-n-400">
                Ver demonstração
              </Link>
            </div>
            <p className="mt-4 text-xs text-n-500">Sem cartão · Preços em USD e meticais · Forex, ouro e índices</p>
          </div>
          <HeroPreview />
        </section>

        {/* Problema */}
        <section className="border-y border-n-200 bg-n-50/60">
          <div className="mx-auto grid max-w-6xl gap-8 px-5 py-14 md:grid-cols-3">
            {[
              ["Folhas de cálculo que não batem certo", "O P&L do calendário é diferente do total. Ninguém confia nos números."],
              ["Contas financiadas perdidas", "Um dia mau, um trade de vingança e o drawdown da prop firm foi-se."],
              ["Os mesmos erros, todas as semanas", "Sem registo do estado emocional, o padrão nunca fica à vista."],
            ].map(([t, b]) => (
              <div key={t}>
                <p className="text-base font-medium text-n-950">{t}</p>
                <p className="mt-2 text-sm leading-relaxed text-n-500">{b}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Funcionalidades */}
        <section id="funcionalidades" className="mx-auto max-w-6xl px-5 py-24">
          <h2 className="text-chrome max-w-2xl text-3xl font-semibold tracking-tight sm:text-4xl">Tudo o que decide o teu resultado — num só lugar.</h2>
          <p className="mt-4 max-w-2xl text-n-600">Não é só onde entraste e saíste. É se seguiste o plano, quanto arriscaste e como estavas quando carregaste no botão.</p>
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <div key={f.title} className="rounded-[24px] border border-n-200 bg-n-50 p-6 transition hover:border-n-400">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-n-300 bg-n-100 text-n-800"><f.icon size={18} /></span>
                <h3 className="mt-5 text-base font-medium text-n-950">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-n-500">{f.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Ciclo */}
        <section className="mx-auto max-w-6xl px-5 pb-24">
          <div className="glass rounded-[28px] p-8">
            <p className="text-xs uppercase tracking-[0.22em] text-n-500">O ciclo de melhoria contínua</p>
            <ol className="mt-6 flex flex-wrap items-center gap-2">
              {LOOP.map((s, i) => (
                <li key={s} className="flex items-center gap-2">
                  <span className="rounded-xl border border-white/15 bg-black/30 px-3.5 py-2 text-sm text-n-900">
                    <span className="tnum mr-2 text-n-500">{i + 1}</span>{s}
                  </span>
                  {i < LOOP.length - 1 && <ArrowRight size={14} className="text-n-500" />}
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Score */}
        <section id="score" className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-24 lg:grid-cols-2">
          <div>
            <h2 className="text-chrome text-3xl font-semibold tracking-tight sm:text-4xl">Vaelor Score: disciplina medida, não adivinhada.</h2>
            <p className="mt-4 text-n-600">Um trade lucrativo fora do plano não sobe o teu score. Um Loss Trade bem executado não o destrói. É assim que se constrói consistência.</p>
            <p className="tnum mt-6 rounded-2xl border border-n-200 bg-n-50 px-5 py-4 font-mono text-sm text-n-800">
              Score = 0,40·Desempenho + 0,25·Disciplina + 0,20·Risco + 0,15·Psicologia
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {[
              ["Desempenho", "40%", "Profit factor e expectativa em R"],
              ["Disciplina", "25%", "Checklist cumprida e respeito pelo plano"],
              ["Gestão de risco", "20%", "Risco por trade e drawdown face ao limite"],
              ["Psicologia", "15%", "Emoção, foco e confiança antes do trade"],
            ].map(([t, w, b]) => (
              <div key={t} className="rounded-[22px] border border-n-200 bg-n-50 p-5">
                <p className="tnum text-chrome text-3xl font-semibold">{w}</p>
                <p className="mt-2 text-sm font-medium text-n-950">{t}</p>
                <p className="mt-1 text-xs text-n-500">{b}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Preços */}
        <section id="precos" className="mx-auto max-w-6xl px-5 pb-24">
          <div className="mb-10 text-center">
            <h2 className="text-chrome text-3xl font-semibold tracking-tight sm:text-4xl">Preços justos, em dólares e meticais.</h2>
            <p className="mt-3 text-n-600">Começa grátis. Créditos mensais da Vaelor AI incluídos em todos os planos.</p>
          </div>
          <LandingPricing />
        </section>

        {/* FAQ */}
        <section id="faq" className="mx-auto max-w-3xl px-5 pb-24">
          <h2 className="text-chrome text-center text-3xl font-semibold tracking-tight">Perguntas frequentes</h2>
          <div className="mt-10 divide-y divide-n-200 rounded-[24px] border border-n-200 bg-n-50">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group px-6 py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-medium text-n-950">
                  {q}
                  <span className="text-n-500 transition group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-n-500">{a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-24">
          <div className="silver-glow">
            <div className="glass flex flex-col items-center rounded-[28px] px-6 py-14 text-center">
              <Wallet size={28} className="text-n-700" />
              <h2 className="text-chrome mt-4 text-3xl font-semibold tracking-tight">A tua próxima conta financiada começa no diário.</h2>
              <Link href="/registar" className="btn-silver mt-8 inline-flex h-12 items-center gap-2 rounded-xl px-6 text-[15px] font-medium">
                Começar grátis <ArrowRight size={16} />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-n-200">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-5 py-10 text-xs text-n-500 md:flex-row md:items-center md:justify-between">
          <Logo size={24} />
          <p className="max-w-xl">
            TRADX VAELOR é uma ferramenta de diário e análise de comportamento. Não presta aconselhamento financeiro nem recomenda operações. Trading envolve risco de perda de capital.
          </p>
          <p>© {new Date().getFullYear()} TRADX VAELOR</p>
        </div>
      </footer>
    </div>
  );
}
