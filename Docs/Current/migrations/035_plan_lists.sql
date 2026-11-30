-- 035_plan_lists.sql — 30 Nov 2026
-- Revision 35. Lists: the notebook the plan starts from.
--
-- Graeme, 30 Nov 2026: "What I do is write a list of meals I want to eat
-- over Christmas time, Easter or holidays. Then I choose what days they go
-- on." A list is quick to write and not tied to a day; items go onto days
-- (weekly_meal_plan) when the person chooses, one at a time or a group at
-- once, and can be moved or taken off again.
--
-- The app keeps a working copy on the phone and mirrors it here, so lists
-- work with no signal and before this migration runs. Ids are made on the
-- phone, so a replay is an upsert, never a duplicate. Nothing is deleted by
-- the app: a list is archived and an item is marked removed, so a replay
-- from a phone that was offline cannot bring back what someone else took
-- away by deleting it.
--
-- Safe to run more than once.

create table if not exists plan_lists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  household_id uuid not null default my_household_id() references households(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  title text not null check (char_length(title) between 1 and 80),
  kind text not null default 'food' check (kind in ('food','things')),
  occasion_date date,
  archived boolean not null default false
);

create index if not exists idx_plan_lists_household on plan_lists (household_id);

alter table plan_lists enable row level security;
drop policy if exists "household access only" on plan_lists;
create policy "household access only"
on plan_lists for all
using (household_id in (select my_household_ids()))
with check (household_id in (select my_household_ids()));

drop trigger if exists trg_set_updated_at on plan_lists;
create trigger trg_set_updated_at
  before update on plan_lists
  for each row execute function set_updated_at();

create table if not exists plan_list_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  household_id uuid not null default my_household_id() references households(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  list_id uuid not null references plan_lists(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  meal_id uuid references meals(id) on delete set null,
  library_slug text,
  group_name text check (group_name is null or char_length(group_name) between 1 and 60),
  position int not null default 0,
  placed_entry_id uuid references weekly_meal_plan(id) on delete set null,
  placed_on date,
  placed_slot text check (placed_slot is null or placed_slot in ('breakfast','lunch','dinner','snack')),
  removed boolean not null default false
);

create index if not exists idx_plan_list_items_list on plan_list_items (list_id);
create index if not exists idx_plan_list_items_household on plan_list_items (household_id);

alter table plan_list_items enable row level security;
drop policy if exists "household access only" on plan_list_items;
create policy "household access only"
on plan_list_items for all
using (household_id in (select my_household_ids()))
with check (household_id in (select my_household_ids()));

drop trigger if exists trg_set_updated_at on plan_list_items;
create trigger trg_set_updated_at
  before update on plan_list_items
  for each row execute function set_updated_at();
