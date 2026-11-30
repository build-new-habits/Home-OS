-- 039_upkeep_moves.sql — 30 Nov 2026
-- Revision 39. Moving a chore to another day.
--
-- The planning model applied to Upkeep: the week shows what comes round
-- when, and you can move a job to another day ("not Tuesday, Thursday"),
-- swap two days, or put it off to next week. A move is the household's, so
-- Today shows the same plan on every phone. One move per job at a time:
-- once its day has passed, the job comes round as it normally would.
--
-- Safe to run more than once.

create table if not exists upkeep_moves (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  household_id uuid not null default my_household_id() references households(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  job_id uuid not null references upkeep_jobs(id) on delete cascade,
  from_date date not null,
  to_date date not null,
  unique (household_id, job_id)
);
alter table upkeep_moves enable row level security;
drop policy if exists "household access only" on upkeep_moves;
create policy "household access only" on upkeep_moves for all
using (household_id in (select my_household_ids()))
with check (household_id in (select my_household_ids()));
drop trigger if exists trg_set_updated_at on upkeep_moves;
create trigger trg_set_updated_at before update on upkeep_moves
  for each row execute function set_updated_at();
