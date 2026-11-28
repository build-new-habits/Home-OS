-- Docs/Current/migrations/032_upkeep.sql
-- Home-OS schema revision 32 — 28 Nov 2026 (Phase 46, Upkeep)
--
-- CONFIRM THE PROJECT IS "Home OS" BEFORE RUNNING. Not Alongside-Learn.
-- No outer BEGIN/COMMIT: the editor runs each execution in its own
-- transaction, and an explicit COMMIT rolls everything back on disconnect.
--
-- Two new tables, both household-scoped. The parked chore_* tables are left
-- exactly as they are: Upkeep is a rebuild, and nothing old is deleted.
--   upkeep_jobs  one row per job in this home
--   upkeep_done  one row per job per day it was done (or part done, or
--                answered in setup)
-- Before this runs, the app keeps both on the phone; the phone's copy is
-- written up on the first save after it arrives.

create table if not exists upkeep_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  household_id uuid not null default my_household_id() references households(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  template_id text,
  title text not null check (char_length(title) between 1 and 120),
  room text not null default 'whole_house'
    check (room in ('kitchen','bathroom','bedrooms','living','utility','hall','outside','whole_house')),
  tier text not null default 'comfort' check (tier in ('hygiene','comfort','tidy')),
  minutes int not null default 10 check (minutes between 1 and 240),
  energy text not null default 'low' check (energy in ('low','steady','full')),
  body_demand text not null default 'gentle' check (body_demand in ('gentle','demanding')),
  interval_days int not null default 7 check (interval_days between 1 and 730),
  slack_days int not null default 2 check (slack_days between 0 and 30),
  schedule_mode text not null default 'rolling' check (schedule_mode in ('rolling','fixed')),
  weekdays smallint[] not null default '{}',
  months smallint[] not null default '{}',
  job_kind text not null default 'do' check (job_kind in ('do','book')),
  help_ok boolean not null default false,
  steps jsonb not null default '[]'::jsonb,
  quick jsonb,
  supplies text[] not null default '{}',
  due_on date,
  archived boolean not null default false,
  assignee_member_id uuid references household_members(id) on delete set null
);

create index if not exists idx_upkeep_jobs_household on upkeep_jobs (household_id);

alter table upkeep_jobs enable row level security;
drop policy if exists "household access only" on upkeep_jobs;
create policy "household access only"
on upkeep_jobs for all
using (household_id in (select my_household_ids()))
with check (household_id in (select my_household_ids()));

drop trigger if exists trg_set_updated_at on upkeep_jobs;
create trigger trg_set_updated_at
  before update on upkeep_jobs
  for each row execute function set_updated_at();

create table if not exists upkeep_done (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  household_id uuid not null default my_household_id() references households(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  job_id uuid not null references upkeep_jobs(id) on delete cascade,
  on_date date not null,
  kind text not null default 'full' check (kind in ('full','part','setup','guess')),
  unique (job_id, on_date)
);

create index if not exists idx_upkeep_done_household on upkeep_done (household_id, on_date);

alter table upkeep_done enable row level security;
drop policy if exists "household access only" on upkeep_done;
create policy "household access only"
on upkeep_done for all
using (household_id in (select my_household_ids()))
with check (household_id in (select my_household_ids()));

drop trigger if exists trg_set_updated_at on upkeep_done;
create trigger trg_set_updated_at
  before update on upkeep_done
  for each row execute function set_updated_at();
