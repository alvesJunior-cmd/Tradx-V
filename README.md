# TRADX VAELOR

Diário de trading com IA, em português europeu e mobile-first. Regista operações (CSV, manual ou por voz), mede a disciplina com o **Vaelor Score** e protege contas de prop firm com alertas a 70% e 90% do limite de drawdown.

## Arrancar em 1 minuto (modo demo)

```bash
npm install
npm run dev
```

Abre http://localhost:3000. Sem `.env`, o app corre em **modo demo**: os dados ficam só no browser e a Vaelor AI usa o motor local de regras. `http://localhost:3000/app?demo=1` carrega logo dados de demonstração.

## Ligar os serviços reais

Copia `.env.example` para `.env.local` e preenche:

| Serviço | Variáveis | O que ativa |
| --- | --- | --- |
| Supabase | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Contas reais (email, link mágico, Google), dados no Postgres com RLS, áudios em Storage privado, `/app` protegido |
| Claude | `ANTHROPIC_API_KEY` (opcional `AI_MODEL`, por defeito `claude-opus-5-5`) | Extração do diário por voz, insights semanais e chat da Vaelor AI |
| Stripe | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_*_MONTHLY`, `SUPABASE_SERVICE_ROLE_KEY` | Subscrições reais; o webhook atualiza `subscriptions` e `profiles.tier` |

### Supabase

1. Cria um projeto e corre, por ordem, `supabase/migrations/0001_schema.sql`, `0002_metrics_views.sql`, `0003_grants.sql`, `0004_trade_stages_shots.sql` e `0005_trade_strategy.sql` (SQL Editor ou `supabase db push`).
2. Em Authentication → URL configuration, adiciona `https://<o-teu-domínio>/auth/callback`.
3. (Opcional) ativa o fornecedor Google.

### Stripe

1. Cria três preços mensais (Starter, Pro, Elite) e copia os IDs para `STRIPE_PRICE_*`.
2. Webhook para `https://<domínio>/api/billing/webhook` com os eventos `checkout.session.completed` e `customer.subscription.*`.

M-Pesa e e-Mola aparecem no checkout mas devolvem "em validação" até haver agregador confirmado (PRD §13).

## Deploy (Vercel)

`vercel` → define as mesmas variáveis de ambiente → `NEXT_PUBLIC_SITE_URL` com o domínio final.

## Arquitetura

```
src/lib/metrics.ts        Camada ÚNICA de métricas (KPIs, calendário, score, prop rules, tilt)
supabase/migrations/      Schema com RLS + views SQL com as mesmas fórmulas
src/lib/store.ts          Estado (zustand) + sincronização com o Supabase no modo cloud
src/lib/ai/               Snapshot de métricas, cliente Claude, créditos e motor local de reserva
src/app/api/ai/*          extract (voz → JSON estruturado), insight, chat (streaming)
src/app/api/billing/*     Checkout Stripe e webhook
src/proxy.ts              Renovação da sessão Supabase e proteção de /app (Next 16)
```

**Regras do PRD aplicadas em todo o app:** status só "Take Profit" (#4ADE80) e "Loss Trade" (#F87171) como texto colorido; calendário branco/cinzento (nunca verde/vermelho), semana de segunda a domingo; dia com os dois segue o resultado líquido; breakeven conta como Take Profit; Liquid Glass só em superfícies flutuantes.

**Vaelor Score** = 0,40·D + 0,25·S + 0,20·R + 0,15·P (pesos a calibrar com dados reais):
- D: profit factor (teto 3) e expectativa em R
- S: checklist cumprida (60%) e respeito pelo plano — risco, sessão, ativo, nº de trades (40%)
- R: trades dentro do risco máximo (50%) e drawdown face ao limite (50%)
- P: emoção, foco e confiança registados, −8 por sinal de tilt

## Testes

```bash
npm test        # motor de métricas e extração local
npm run build   # build de produção + type-check
```

## Segurança

RLS em todas as tabelas; o utilizador não consegue alterar o próprio plano (só o webhook com service role); créditos de IA consumidos de forma atómica no Postgres; áudios em bucket privado por pasta de utilizador; eliminar a conta apaga tudo. A Vaelor AI analisa comportamento e não dá recomendações de investimento.
