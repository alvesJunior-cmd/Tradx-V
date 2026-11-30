-- TRADX VAELOR — camada de métricas (PRD §6 e §8)
-- Mesmas fórmulas de src/lib/metrics.ts. security_invoker = RLS aplica-se às views.

-- Resultado por dia (calendário). Desempate: o dia segue o resultado líquido.
create or replace view public.v_daily_results with (security_invoker = true) as
select
  t.user_id,
  t.account_id,
  (t.closed_at at time zone p.timezone)::date as day,
  sum(t.pnl)                                  as pnl,
  count(*)                                    as trades,
  count(*) filter (where t.pnl >= 0)          as wins,
  count(*) filter (where t.pnl < 0)           as losses,
  case when sum(t.pnl) >= 0 then 'Take Profit' else 'Loss Trade' end as status
from public.trades t
join public.profiles p on p.id = t.user_id
group by t.user_id, t.account_id, (t.closed_at at time zone p.timezone)::date;

-- KPIs dos últimos 30 dias
create or replace view public.v_kpis with (security_invoker = true) as
with w as (
  select * from public.trades where closed_at >= date_trunc('day', now()) - interval '29 days'
)
select
  user_id,
  count(*)                                            as trades,
  sum(pnl)                                            as net_pnl,
  avg((pnl >= 0)::int)::numeric                       as win_rate,
  case when sum(-pnl) filter (where pnl < 0) > 0
       then sum(pnl) filter (where pnl >= 0) / sum(-pnl) filter (where pnl < 0) end as profit_factor,
  avg(r_multiple) filter (where risk > 0)             as expectancy_r,
  sum(pnl) / nullif(count(*), 0)                      as expectancy
from w group by user_id;

-- Estado das prop rules por conta (alertas a 70% e 90%)
create or replace view public.v_prop_status with (security_invoker = true) as
select
  a.user_id,
  a.id as account_id,
  a.initial_balance + coalesce(sum(t.pnl), 0) as balance,
  a.initial_balance * r.daily_drawdown_pct / 100 as daily_limit,
  a.initial_balance * r.max_drawdown_pct / 100   as max_limit,
  greatest(0, -coalesce(sum(t.pnl) filter (where t.closed_at >= date_trunc('day', now())), 0))
    / nullif(a.initial_balance * r.daily_drawdown_pct / 100, 0) as daily_usage,
  greatest(0, -coalesce(sum(t.pnl), 0))
    / nullif(a.initial_balance * r.max_drawdown_pct / 100, 0)   as max_usage
from public.accounts a
join public.prop_rules r on r.account_id = a.id
left join public.trades t on t.account_id = a.id
group by a.user_id, a.id, a.initial_balance, r.daily_drawdown_pct, r.max_drawdown_pct;

-- Vaelor Score (30 dias): 0,40 D + 0,25 S + 0,20 R + 0,15 P
-- Versão SQL simplificada (sem tilt nem drawdown histórico), usada por relatórios/IA;
-- o app calcula a versão completa em metrics.ts com os mesmos pesos.
create or replace view public.v_vaelor_score with (security_invoker = true) as
with w as (
  select t.*, s.emotion, s.focus, s.confidence, s.checklist_done, a.initial_balance, pl.max_risk_per_trade_pct
  from public.trades t
  join public.accounts a on a.id = t.account_id
  left join public.trade_states s on s.trade_id = t.id
  left join public.plans pl on pl.user_id = t.user_id
  where t.closed_at >= date_trunc('day', now()) - interval '29 days'
), parts as (
  select
    user_id,
    least(coalesce(sum(pnl) filter (where pnl >= 0) / nullif(sum(-pnl) filter (where pnl < 0), 0), 3), 3) / 3 * 100 as pf_score,
    greatest(0, least(1, (coalesce(avg(r_multiple) filter (where risk > 0), 0) + 0.5) / 1.5)) * 100 as exp_score,
    avg(coalesce(checklist_done, false)::int) * 100 as checklist_score,
    avg((risk / initial_balance * 100 <= coalesce(max_risk_per_trade_pct, 1))::int) * 100 as risk_score,
    coalesce(avg(((emotion + focus + confidence) / 3.0 - 1) / 4 * 100), 50) as psych_score
  from w group by user_id
)
select
  user_id,
  round(0.40 * (0.5 * pf_score + 0.5 * exp_score)
      + 0.25 * checklist_score
      + 0.20 * risk_score
      + 0.15 * psych_score) as score,
  round(0.5 * pf_score + 0.5 * exp_score) as desempenho,
  round(checklist_score) as disciplina,
  round(risk_score)      as risco,
  round(psych_score)     as psicologia
from parts;
