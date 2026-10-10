-- 001_init.sql
-- SaaS AI Smart Contract Auditor - initial schema

create extension if not exists "pgcrypto";

-- ============================================================
-- USERS
-- ============================================================
create table public.users (
  id uuid primary key default gen_random_uuid(),
  telegram_id bigint unique not null,
  username text,
  credits int not null default 0,
  plan text not null default 'free' check (plan in ('free','starter','pro')),
  daily_count int not null default 0,
  daily_reset_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- ============================================================
-- AUDITS
-- ============================================================
create table public.audits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  chain text not null check (
    chain in ('ethereum','base','bsc','polygon','pulsechain')
  ),
  address text not null,
  source_hash text,
  source_lines int,
  status text not null default 'pending'
    check (status in ('pending','fetching','analyzing','done','failed')),
  error text,
  report_json jsonb,
  credits_spent int not null default 0,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

create index audits_user_created_idx on public.audits (user_id, created_at desc);
create index audits_status_idx on public.audits (status);

-- ============================================================
-- PAYMENTS
-- ============================================================
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  provider text not null check (provider in ('stars','cryptobot','usdc_base')),
  external_id text not null,
  amount numeric(20,6) not null,
  currency text not null,
  credits_added int not null,
  status text not null default 'pending'
    check (status in ('pending','paid','failed','refunded')),
  created_at timestamptz not null default now(),
  unique (provider, external_id)
);

create index payments_user_idx on public.payments (user_id, created_at desc);

-- ============================================================
-- RLS
-- ============================================================
alter table public.users     enable row level security;
alter table public.audits    enable row level security;
alter table public.payments  enable row level security;

create policy "own_user_select" on public.users
  for select using (
    telegram_id = (auth.jwt() ->> 'telegram_id')::bigint
  );

create policy "own_audits_all" on public.audits
  for all using (
    user_id in (
      select id from public.users
      where telegram_id = (auth.jwt() ->> 'telegram_id')::bigint
    )
  );

create policy "own_payments_select" on public.payments
  for select using (
    user_id in (
      select id from public.users
      where telegram_id = (auth.jwt() ->> 'telegram_id')::bigint
    )
  );

-- ============================================================
-- RPC: consume_credit (атомарное списание + rate-limit)
-- ============================================================
create or replace function public.consume_credit(p_user_id uuid)
returns boolean
language plpgsql
security definer
as $$
declare
  v_credits int;
  v_count int;
  v_reset timestamptz;
begin
  select credits, daily_count, daily_reset_at
    into v_credits, v_count, v_reset
    from public.users
    where id = p_user_id
    for update;

  if not found then
    raise exception 'user_not_found';
  end if;

  if v_reset < now() - interval '24 hours' then
    v_count := 0;
    update public.users
      set daily_count = 0, daily_reset_at = now()
      where id = p_user_id;
  end if;

  if v_count >= 3 then
    raise exception 'rate_limit_exceeded';
  end if;

  if v_credits < 1 then
    raise exception 'insufficient_credits';
  end if;

  update public.users
    set credits = credits - 1,
        daily_count = daily_count + 1
    where id = p_user_id;

  return true;
end $$;

-- ============================================================
-- RPC: refund_credit
-- ============================================================
create or replace function public.refund_credit(p_user_id uuid, p_amount int)
returns void
language plpgsql
security definer
as $$
begin
  update public.users
    set credits = credits + p_amount
    where id = p_user_id;
end $$;
