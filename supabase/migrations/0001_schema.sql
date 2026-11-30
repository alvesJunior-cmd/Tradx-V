-- TRADX VAELOR — schema inicial (PRD §8)
-- Todas as tabelas têm user_id e Row Level Security.

create extension if not exists "pgcrypto";

-- ───────────── profiles ─────────────
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '',
  locale text not null default 'pt-PT' check (locale in ('pt-PT','en')),
  timezone text not null default 'Africa/Maputo',
  tier text not null default 'trial' check (tier in ('trial','starter','pro','elite')),
  trial_ends_at timestamptz not null default (now() + interval '14 days'),
  currency_display text not null default 'USD' check (currency_display in ('USD','MZN')),
  created_at timestamptz not null default now()
);

-- cria o perfil (com trial de 14 dias, sem cartão) quando o utilizador se regista
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, name)
  values (new.id, coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)));
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ───────────── accounts + prop_rules ─────────────
create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  name text not null,
  broker text not null default '',
  currency text not null default 'USD',
  initial_balance numeric(14,2) not null check (initial_balance > 0),
  type text not null check (type in ('pessoal','prop')),
  created_at timestamptz not null default now()
);

create table if not exists public.prop_rules (
  account_id uuid primary key references public.accounts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  daily_drawdown_pct numeric(5,2) not null,
  max_drawdown_pct numeric(5,2) not null,
  profit_target_pct numeric(5,2) not null default 0
);

-- ───────────── plans + checklist ─────────────
create table if not exists public.plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade default auth.uid(),
  rules text[] not null default '{}',
  max_risk_per_trade_pct numeric(5,2) not null default 1,
  max_daily_risk_pct numeric(5,2) not null default 3,
  max_trades_per_day int not null default 3,
  allowed_sessions text[] not null default '{Londres,"Nova Iorque"}',
  allowed_symbols text[] not null default '{}',
  updated_at timestamptz not null default now()
);

create table if not exists public.checklist_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  plan_id uuid not null references public.plans(id) on delete cascade,
  label text not null,
  "order" int not null default 0
);

create table if not exists public.daily_checkins (
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  date date not null,
  emotion smallint not null check (emotion between 1 and 5),
  focus smallint not null check (focus between 1 and 5),
  confidence smallint not null check (confidence between 1 and 5),
  checked text[] not null default '{}',
  note text,
  primary key (user_id, date)
);

-- ───────────── trades + trade_states ─────────────
create table if not exists public.trades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  account_id uuid not null references public.accounts(id) on delete cascade,
  symbol text not null,
  direction text not null check (direction in ('buy','sell')),
  entry numeric(18,6) not null,
  exit numeric(18,6) not null,
  lots numeric(12,2) not null,
  risk numeric(14,2) not null default 0,
  pnl numeric(14,2) not null,
  r_multiple numeric(10,3) generated always as (case when risk > 0 then pnl / risk else 0 end) stored,
  -- PRD §7: só dois status. Breakeven conta como Take Profit.
  status text generated always as (case when pnl >= 0 then 'Take Profit' else 'Loss Trade' end) stored,
  opened_at timestamptz not null,
  closed_at timestamptz not null,
  setup text,
  notes text,
  tags text[] not null default '{}',
  source text not null default 'manual' check (source in ('manual','csv','voz','demo')),
  created_at timestamptz not null default now()
);
create index if not exists trades_user_closed_idx on public.trades (user_id, closed_at desc);
create index if not exists trades_account_idx on public.trades (account_id);

create table if not exists public.trade_states (
  trade_id uuid primary key references public.trades(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  emotion smallint not null check (emotion between 1 and 5),
  focus smallint not null check (focus between 1 and 5),
  confidence smallint not null check (confidence between 1 and 5),
  checklist_done boolean not null default false
);

-- ───────────── journal_entries ─────────────
create table if not exists public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  trade_id uuid references public.trades(id) on delete set null,
  audio_path text,           -- caminho no bucket privado journal-audio
  transcript text not null,
  mistake text,
  emotion smallint check (emotion between 1 and 5),
  emotion_label text,
  checklist_followed boolean,
  tags text[] not null default '{}',
  lesson text,
  confirmed boolean not null default false,
  created_at timestamptz not null default now()
);

-- ───────────── Vaelor AI ─────────────
create table if not exists public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  role text not null check (role in ('user','assistant')),
  content text not null,
  input_tokens int,
  output_tokens int,
  created_at timestamptz not null default now()
);

create table if not exists public.ai_credits (
  user_id uuid not null references auth.users(id) on delete cascade,
  period text not null,               -- YYYY-MM
  used int not null default 0,
  primary key (user_id, period)
);

-- ───────────── subscriptions (escrita só pelo webhook com service role) ─────────────
create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  tier text not null check (tier in ('starter','pro','elite')),
  status text not null,               -- active, trialing, past_due, canceled
  provider text not null check (provider in ('stripe','mpesa','emola')),
  provider_customer_id text,
  provider_subscription_id text unique,
  current_period_end timestamptz,
  created_at timestamptz not null default now()
);

-- ───────────── Row Level Security ─────────────
alter table public.profiles        enable row level security;
alter table public.accounts        enable row level security;
alter table public.prop_rules      enable row level security;
alter table public.plans           enable row level security;
alter table public.checklist_items enable row level security;
alter table public.daily_checkins  enable row level security;
alter table public.trades          enable row level security;
alter table public.trade_states    enable row level security;
alter table public.journal_entries enable row level security;
alter table public.ai_messages     enable row level security;
alter table public.ai_credits      enable row level security;
alter table public.subscriptions   enable row level security;

create policy "read own profile" on public.profiles for select using (id = auth.uid());
create policy "update own profile" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());
-- o utilizador não pode alterar o próprio plano nem o fim do trial: só estas colunas
revoke update on public.profiles from authenticated, anon;
grant update (name, locale, timezone, currency_display) on public.profiles to authenticated;

do $$
declare t text;
begin
  foreach t in array array['accounts','prop_rules','plans','checklist_items','daily_checkins',
                           'trades','trade_states','journal_entries','ai_messages']
  loop
    execute format('create policy "own rows" on public.%I for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;

-- créditos e subscrições: o utilizador só lê; escrita via service role / função
create policy "read own credits" on public.ai_credits for select using (user_id = auth.uid());
create policy "read own subscription" on public.subscriptions for select using (user_id = auth.uid());

-- consome créditos de IA de forma atómica (chamada pelo servidor com o JWT do utilizador)
create or replace function public.consume_ai_credit(p_limit int, p_amount int default 1)
returns int language plpgsql security definer set search_path = public as $$
declare v_used int; v_period text := to_char(now(), 'YYYY-MM');
begin
  insert into public.ai_credits (user_id, period, used) values (auth.uid(), v_period, 0)
  on conflict do nothing;
  update public.ai_credits set used = used + p_amount
   where user_id = auth.uid() and period = v_period and used + p_amount <= p_limit
   returning used into v_used;
  if v_used is null then raise exception 'sem_creditos'; end if;
  return v_used;
end $$;

-- eliminar conta apaga todos os dados (cascade a partir de auth.users)
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  delete from storage.objects where bucket_id = 'journal-audio' and owner = auth.uid();
  delete from auth.users where id = auth.uid();
end $$;

-- ───────────── Storage privado para áudios do diário ─────────────
insert into storage.buckets (id, name, public) values ('journal-audio', 'journal-audio', false)
on conflict (id) do nothing;

create policy "audio own folder read" on storage.objects for select
  using (bucket_id = 'journal-audio' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "audio own folder write" on storage.objects for insert
  with check (bucket_id = 'journal-audio' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "audio own folder delete" on storage.objects for delete
  using (bucket_id = 'journal-audio' and (storage.foldername(name))[1] = auth.uid()::text);
