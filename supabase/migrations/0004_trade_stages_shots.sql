-- TRADX VAELOR — ciclo de vida do trade e screenshots antes/depois
-- pendente (ordem colocada após a análise) → ativo (ordem acionada) → fechado (resultado).
-- Só trades fechados contam para métricas, calendário, prop rules e Vaelor Score.

alter table public.trades
  add column if not exists stage text not null default 'fechado'
    check (stage in ('pendente','ativo','fechado')),
  add column if not exists stop_loss numeric(18,6),
  add column if not exists take_profit numeric(18,6),
  add column if not exists shot_before text,   -- "sb:{user_id}/{id}.jpg" no bucket trade-shots
  add column if not exists shot_after text;

create index if not exists trades_user_open_idx on public.trades (user_id) where stage <> 'fechado';

-- ───────────── views de métricas: só trades fechados ─────────────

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
where t.stage = 'fechado'
group by t.user_id, t.account_id, (t.closed_at at time zone p.timezone)::date;

create or replace view public.v_kpis with (security_invoker = true) as
with w as (
  select * from public.trades
  where stage = 'fechado' and closed_at >= date_trunc('day', now()) - interval '29 days'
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
left join public.trades t on t.account_id = a.id and t.stage = 'fechado'
group by a.user_id, a.id, a.initial_balance, r.daily_drawdown_pct, r.max_drawdown_pct;

create or replace view public.v_vaelor_score with (security_invoker = true) as
with w as (
  select t.*, s.emotion, s.focus, s.confidence, s.checklist_done, a.initial_balance, pl.max_risk_per_trade_pct
  from public.trades t
  join public.accounts a on a.id = t.account_id
  left join public.trade_states s on s.trade_id = t.id
  left join public.plans pl on pl.user_id = t.user_id
  where t.stage = 'fechado' and t.closed_at >= date_trunc('day', now()) - interval '29 days'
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

-- ───────────── Storage privado para screenshots ─────────────
-- Máx. 10 MB por imagem (o app já comprime para JPEG ≤ 1920px antes de enviar).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('trade-shots', 'trade-shots', false, 10485760, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy "shots own folder read" on storage.objects for select
  using (bucket_id = 'trade-shots' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "shots own folder write" on storage.objects for insert
  with check (bucket_id = 'trade-shots' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "shots own folder delete" on storage.objects for delete
  using (bucket_id = 'trade-shots' and (storage.foldername(name))[1] = auth.uid()::text);

-- eliminar conta também apaga os screenshots
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  delete from storage.objects where bucket_id in ('journal-audio', 'trade-shots') and owner = auth.uid();
  delete from auth.users where id = auth.uid();
end $$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
