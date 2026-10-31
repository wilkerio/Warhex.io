-- Per-account progress against the world bosses: how many times the player slew one (permanent
-- "BOSS SLAYER" tag) and when the Boss Slayer buff ends. Read and written by the game server through
-- its own Postgres connection (SUPABASE_DB_URL), so no client policies are needed.
-- Already applied to the project; kept here so the schema is on record.

create table if not exists public.boss_progress (
  progress_user_id text primary key,
  boss_kills integer not null default 0,
  slayer_until timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.boss_progress enable row level security;

-- Boss point balance per account (or per IP for guests), so logging out and in cannot refill it.
create table if not exists public.boss_wallet (
  wallet_key text primary key,
  points integer not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.boss_wallet enable row level security;

-- Achievements unlocked by each account (written by the game server, read by the Discord /perfil command).
create table if not exists public.user_achievements (
  progress_user_id text primary key,
  done jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.user_achievements enable row level security;
