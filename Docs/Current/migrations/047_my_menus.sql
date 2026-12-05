-- 047_my_menus.sql — 5 Dec 2026
-- Revision 47. Your own menus.
--
-- Graeme, 5 Dec 2026: "I like the look of starters in one menu and mains in
-- another and puddings in a third. I'd like to build my own menu. I also
-- like the drink pairings, so I want to keep that too."
--
-- One row per menu the household builds: a name, how many it is for, and
-- its courses as JSON (starter, main with sides, pudding; each with a soft
-- drink and a drink with alcohol). A course names a library recipe by slug
-- or one of your own recipes by id, so nothing here copies a recipe.
-- Until this runs, menus are kept on the phone and move up the first time
-- the app sees the table.
--
-- Safe to run more than once.

create table if not exists my_menus (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  household_id uuid not null default my_household_id() references households(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  name text not null check (length(name) between 1 and 80),
  serves smallint not null default 4 check (serves between 1 and 24),
  courses jsonb not null default '[]'::jsonb
    check (jsonb_typeof(courses) = 'array' and jsonb_array_length(courses) <= 6),
  from_menu text check (from_menu is null or length(from_menu) <= 120)
);
create index if not exists idx_my_menus_household on my_menus (household_id, created_at desc);
alter table my_menus enable row level security;
drop policy if exists "household access only" on my_menus;
create policy "household access only" on my_menus for all
using (household_id in (select my_household_ids()))
with check (household_id in (select my_household_ids()));
drop trigger if exists trg_set_updated_at on my_menus;
create trigger trg_set_updated_at before update on my_menus
  for each row execute function set_updated_at();
