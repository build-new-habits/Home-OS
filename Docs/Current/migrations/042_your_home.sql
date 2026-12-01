-- 042_your_home.sql — 1 Dec 2026
-- Upkeep, your home your way (Graeme: "I don't have a utility room ... I
-- also have extra rooms with different things in it ... a guinea pig").
--
-- 1. upkeep_jobs.room was one of eight fixed rooms. It now holds any room
--    key: the built-in ones, or a room you named ('r-…').
-- 2. upkeep_home: one row per household. Its rooms (renamed, added,
--    removed) and its pets. The phone keeps a copy and sends it when it can.
--
-- Safe to run twice.

alter table upkeep_jobs drop constraint if exists upkeep_jobs_room_check;
alter table upkeep_jobs add constraint upkeep_jobs_room_check
  check (char_length(room) between 1 and 40);

create table if not exists upkeep_home (
  household_id uuid primary key default my_household_id() references households(id),
  updated_at timestamptz not null default now(),
  rooms jsonb not null default '{}'::jsonb,
  custom_rooms jsonb not null default '[]'::jsonb,
  pets text[] not null default '{}'
);

alter table upkeep_home enable row level security;
drop policy if exists "household access only" on upkeep_home;
create policy "household access only"
on upkeep_home for all
using (household_id in (select my_household_ids()))
with check (household_id in (select my_household_ids()));

drop trigger if exists trg_set_updated_at on upkeep_home;
create trigger trg_set_updated_at
  before update on upkeep_home
  for each row execute function set_updated_at();
