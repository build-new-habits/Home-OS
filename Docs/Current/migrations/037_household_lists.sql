-- 037_household_lists.sql — 30 Nov 2026
-- Revision 37. The household layer.
--
-- Graeme, 30 Nov 2026: "tag in other lists like holiday, school, Christmas,
-- birthday, presents etc to share our tick off. Permissions of who in the
-- family can see this might be important set by the person who creates it."
--
-- 1. Who can see a list, enforced by the database, not just the screen: a
--    presents list hidden from someone must not reach their phone at all.
--    visibility 'household' (everyone), 'private' (only whoever made it) or
--    'hidden' (everyone except the members in hidden_from). Whoever made a
--    list always sees it. Items follow their list.
-- 2. Things lists: plan_list_items.done, for ticking off (presents bought,
--    packed, school forms in).
-- 3. Shared across the household: which jobs before a meal are done
--    (prep_done), and the shopping trips and what was moved between them
--    (shop_trips, shop_trip_moves). These were kept on one phone.
--
-- Safe to run more than once.

-- ---- 1. Who can see a list ------------------------------------------------
alter table plan_lists add column if not exists visibility text not null default 'household';
alter table plan_lists add column if not exists hidden_from uuid[] not null default '{}';
alter table plan_lists drop constraint if exists plan_lists_visibility_check;
alter table plan_lists add constraint plan_lists_visibility_check
  check (visibility in ('household','private','hidden'));

-- True when the signed-in person may see this list.
create or replace function can_see_plan_list(owner uuid, vis text, hidden uuid[])
returns boolean
language sql stable security definer set search_path = public
as $$
  select owner = auth.uid()
      or (vis = 'household')
      or (vis = 'hidden' and not exists (
            select 1 from household_members hm
             where hm.user_id = auth.uid() and hm.id = any(hidden)));
$$;

drop policy if exists "household access only" on plan_lists;
drop policy if exists "household, and who may see it" on plan_lists;
create policy "household, and who may see it"
on plan_lists for all
using (household_id in (select my_household_ids()) and can_see_plan_list(user_id, visibility, hidden_from))
with check (household_id in (select my_household_ids()) and can_see_plan_list(user_id, visibility, hidden_from));

drop policy if exists "household access only" on plan_list_items;
drop policy if exists "household, and its list" on plan_list_items;
create policy "household, and its list"
on plan_list_items for all
using (household_id in (select my_household_ids()) and list_id in (select id from plan_lists))
with check (household_id in (select my_household_ids()) and list_id in (select id from plan_lists));

-- ---- 2. Things lists ------------------------------------------------------
alter table plan_list_items add column if not exists done boolean not null default false;

-- ---- 3. Shared ticks and trips ----------------------------------------------
create table if not exists prep_done (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  household_id uuid not null default my_household_id() references households(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  job_key text not null check (char_length(job_key) between 1 and 200),
  on_date date not null,
  unique (household_id, job_key)
);
alter table prep_done enable row level security;
drop policy if exists "household access only" on prep_done;
create policy "household access only" on prep_done for all
using (household_id in (select my_household_ids()))
with check (household_id in (select my_household_ids()));
drop trigger if exists trg_set_updated_at on prep_done;
create trigger trg_set_updated_at before update on prep_done
  for each row execute function set_updated_at();

create table if not exists shop_trips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  household_id uuid not null default my_household_id() references households(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  position smallint not null check (position in (0, 1)),
  on_date date not null,
  label text not null check (char_length(label) between 1 and 40),
  unique (household_id, position)
);
alter table shop_trips enable row level security;
drop policy if exists "household access only" on shop_trips;
create policy "household access only" on shop_trips for all
using (household_id in (select my_household_ids()))
with check (household_id in (select my_household_ids()));
drop trigger if exists trg_set_updated_at on shop_trips;
create trigger trg_set_updated_at before update on shop_trips
  for each row execute function set_updated_at();

create table if not exists shop_trip_moves (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  household_id uuid not null default my_household_id() references households(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  food_id uuid not null references foods(id) on delete cascade,
  trip smallint not null check (trip in (0, 1)),
  unique (household_id, food_id)
);
alter table shop_trip_moves enable row level security;
drop policy if exists "household access only" on shop_trip_moves;
create policy "household access only" on shop_trip_moves for all
using (household_id in (select my_household_ids()))
with check (household_id in (select my_household_ids()));
drop trigger if exists trg_set_updated_at on shop_trip_moves;
create trigger trg_set_updated_at before update on shop_trip_moves
  for each row execute function set_updated_at();
