-- TRADX VAELOR — Mentor TRADX: estratégia e conceitos de cada trade
-- strategy: 'smc' (Smart Money Concepts), 'sd' (Supply & Demand), 'ict' (Inner Circle Trader)
-- concepts: ids dos conceitos da estratégia (ver src/lib/strategies.ts), ex.: {choch,ob,fvg}

alter table public.trades
  add column if not exists strategy text check (strategy in ('smc','sd','ict')),
  add column if not exists concepts text[] not null default '{}';

create index if not exists trades_user_strategy_idx on public.trades (user_id, strategy) where strategy is not null;
