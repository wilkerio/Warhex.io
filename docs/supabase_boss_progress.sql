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
