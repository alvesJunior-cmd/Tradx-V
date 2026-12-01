-- TRADX VAELOR — permissões da Data API
-- Projetos Supabase recentes não expõem tabelas novas automaticamente: sem estes
-- GRANTs, até um utilizador autenticado recebe "permission denied".
-- O RLS continua a decidir QUAIS linhas cada utilizador vê; isto só abre o acesso à tabela.
-- O papel anon (visitante sem sessão) não recebe acesso a nenhuma tabela.

grant usage on schema public to authenticated, service_role;

-- tabelas com política "own rows": o utilizador gere as próprias linhas
grant select, insert, update, delete on
  public.accounts, public.prop_rules, public.plans, public.checklist_items,
  public.daily_checkins, public.trades, public.trade_states,
  public.journal_entries, public.ai_messages
to authenticated;

-- perfil: lê o seu; só altera nome, idioma, fuso e moeda (nunca o plano nem o trial)
grant select on public.profiles to authenticated;
revoke update on public.profiles from authenticated, anon;
grant update (name, locale, timezone, currency_display) on public.profiles to authenticated;

-- créditos e subscrições: só leitura (escrita via função atómica ou webhook)
grant select on public.ai_credits, public.subscriptions to authenticated;

-- views de métricas (security_invoker: o RLS das tabelas aplica-se)
grant select on public.v_daily_results, public.v_kpis, public.v_prop_status, public.v_vaelor_score to authenticated;

-- servidor (webhook do Stripe) com a service role
grant all on all tables in schema public to service_role;

-- funções: só utilizadores com sessão; um visitante anónimo não as pode chamar
create or replace function public.consume_ai_credit(p_limit int, p_amount int default 1)
returns int language plpgsql security definer set search_path = public as $$
declare v_used int; v_period text := to_char(now(), 'YYYY-MM');
begin
  if auth.uid() is null then raise exception 'sem_sessao'; end if;
  if p_amount < 1 then raise exception 'quantidade_invalida'; end if;
  insert into public.ai_credits (user_id, period, used) values (auth.uid(), v_period, 0)
  on conflict do nothing;
  update public.ai_credits set used = used + p_amount
   where user_id = auth.uid() and period = v_period and used + p_amount <= p_limit
   returning used into v_used;
  if v_used is null then raise exception 'sem_creditos'; end if;
  return v_used;
end $$;

revoke execute on function public.consume_ai_credit(int, int) from public, anon;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.consume_ai_credit(int, int) to authenticated;
grant execute on function public.delete_my_account() to authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
