-- Allowance tracker database setup for Supabase.
-- Run this once in the Supabase dashboard: SQL Editor > New query > paste > Run.
--
-- Each table has Row Level Security turned on, and every policy checks that the
-- row belongs to the signed-in user. Visitors who aren't signed in get nothing.

-- Settings: one row per user
create table if not exists public.settings (
  user_id    uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  amount     numeric(12, 2) not null check (amount > 0 and amount <= 10000000),
  period     text not null check (period in ('weekly', 'monthly')),
  start      date not null,
  updated_at timestamptz not null default now()
);

-- Entries: one row per expense
create table if not exists public.entries (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  amt        numeric(12, 2) not null check (amt > 0 and amt <= 1000000),
  cat        text not null check (cat in ('food', 'transport', 'school', 'load', 'other')),
  note       text not null default '' check (char_length(note) <= 80),
  date       date not null,
  created_at timestamptz not null default now()
);
create index if not exists entries_user_date on public.entries (user_id, date);

-- Row Level Security
alter table public.settings enable row level security;
alter table public.entries  enable row level security;

drop policy if exists "settings: read own"   on public.settings;
drop policy if exists "settings: add own"    on public.settings;
drop policy if exists "settings: change own" on public.settings;
create policy "settings: read own"   on public.settings for select to authenticated using ((select auth.uid()) = user_id);
create policy "settings: add own"    on public.settings for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "settings: change own" on public.settings for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "entries: read own"   on public.entries;
drop policy if exists "entries: add own"    on public.entries;
drop policy if exists "entries: change own" on public.entries;
drop policy if exists "entries: delete own" on public.entries;
create policy "entries: read own"   on public.entries for select to authenticated using ((select auth.uid()) = user_id);
create policy "entries: add own"    on public.entries for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "entries: change own" on public.entries for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "entries: delete own" on public.entries for delete to authenticated using ((select auth.uid()) = user_id);

-- Visitors who aren't signed in can't touch these tables at all.
revoke all on public.settings, public.entries from anon;
grant select, insert, update on public.settings to authenticated;
grant select, insert, update, delete on public.entries to authenticated;

-- Keep updated_at current
create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end; $$;
drop trigger if exists settings_touch on public.settings;
create trigger settings_touch before update on public.settings
for each row execute function public.touch_updated_at();
