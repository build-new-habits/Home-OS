-- 046_linked_homes.sql — 4 Dec 2026
-- Linked homes (Hearth). Graeme: "Parents can add linked accounts for
-- children / people who have left home: share intel and meals but
-- different planning, Upkeep and Shop." Agreed design: the canvas "Linked
-- accounts", 4 Dec 2026.
--
-- A linked home is its own household with its own plan, Upkeep and shopping.
-- The home that invites (home_id) shares its recipes and can send meals; the
-- linked home (linked_id) shares its recipes back only if it chooses. Each
-- side changes only its own sharing, through set_link_sharing(). Either side
-- can unlink. Up to 3 linked homes per home. A linked home gets Hearth while
-- the home that linked it has Hearth (hearth_via_link()).
--
-- Reading a linked home's recipes: extra SELECT policies on meals,
-- meal_ingredients, meal_steps and foods for linked_recipe_household_ids().
-- Policies combine with OR, so nothing a household could do before changes.
-- Planning or saving one copies it into your own home (copy_linked_meal()),
-- so unlinking never breaks a plan.
--
-- Safe to run twice.

-- ---- The links ---------------------------------------------------------------
create table if not exists household_links (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  home_id uuid not null references households(id) on delete cascade,
  linked_id uuid not null references households(id) on delete cascade,
  home_name text not null default 'Home' check (length(home_name) between 1 and 60),
  linked_name text not null default 'Linked home' check (length(linked_name) between 1 and 60),
  where_words text check (where_words is null or length(where_words) <= 40),
  share_recipes boolean not null default true,
  send_meals boolean not null default true,
  back_recipes boolean not null default false,
  unique (home_id, linked_id),
  check (home_id <> linked_id)
);
create index if not exists idx_household_links_home on household_links (home_id);
create index if not exists idx_household_links_linked on household_links (linked_id);
alter table household_links enable row level security;

drop policy if exists "either home reads" on household_links;
create policy "either home reads" on household_links for select
using (home_id in (select my_household_ids()) or linked_id in (select my_household_ids()));

drop policy if exists "either home unlinks" on household_links;
create policy "either home unlinks" on household_links for delete
using (home_id in (select my_household_ids()) or linked_id in (select my_household_ids()));
-- No insert or update policy: links are made by redeem_link_invite() and
-- changed by set_link_sharing(), so each side can only change its own part.

drop trigger if exists trg_set_updated_at on household_links;
create trigger trg_set_updated_at before update on household_links
  for each row execute function set_updated_at();

-- ---- Invites ------------------------------------------------------------------
create table if not exists household_link_invites (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  home_id uuid not null default my_household_id() references households(id) on delete cascade,
  created_by uuid not null default auth.uid() references auth.users(id),
  code text not null unique check (length(code) between 6 and 12),
  from_name text not null default 'Someone' check (length(from_name) between 1 and 60),
  linked_name text not null check (length(linked_name) between 1 and 60),
  where_words text check (where_words is null or length(where_words) <= 40),
  share_recipes boolean not null default true,
  send_meals boolean not null default true,
  expires_at timestamptz not null default (now() + interval '7 days'),
  redeemed_at timestamptz,
  redeemed_by uuid references auth.users(id)
);
create index if not exists idx_link_invites_home on household_link_invites (home_id);
alter table household_link_invites enable row level security;
drop policy if exists "home manages its invites" on household_link_invites;
create policy "home manages its invites" on household_link_invites for all
using (home_id in (select my_household_ids()))
with check (home_id in (select my_household_ids()));
drop trigger if exists trg_set_updated_at on household_link_invites;
create trigger trg_set_updated_at before update on household_link_invites
  for each row execute function set_updated_at();

-- What an invite says, before you accept it. A reason or the words, never the row.
create or replace function peek_link_invite(invite_code text)
returns jsonb language plpgsql security definer stable set search_path = public as $$
declare inv household_link_invites%rowtype;
begin
  if auth.uid() is null then return jsonb_build_object('reason', 'not-signed-in'); end if;
  select * into inv from household_link_invites where upper(code) = upper(trim(invite_code));
  if not found then return jsonb_build_object('reason', 'not-found'); end if;
  if inv.redeemed_at is not null then return jsonb_build_object('reason', 'used'); end if;
  if inv.expires_at < now() then return jsonb_build_object('reason', 'expired'); end if;
  return jsonb_build_object('reason', 'ok', 'from_name', inv.from_name, 'linked_name', inv.linked_name,
    'share_recipes', inv.share_recipes, 'send_meals', inv.send_meals);
end $$;
revoke all on function peek_link_invite(text) from public;
grant execute on function peek_link_invite(text) to authenticated;

create or replace function redeem_link_invite(invite_code text, share_back boolean default false)
returns text language plpgsql security definer set search_path = public as $$
declare
  inv household_link_invites%rowtype;
  mine uuid := my_household_id();
  home_label text;
begin
  if auth.uid() is null then return 'not-signed-in'; end if;
  if mine is null then return 'no-household'; end if;
  select * into inv from household_link_invites where upper(code) = upper(trim(invite_code));
  if not found then return 'not-found'; end if;
  if inv.redeemed_at is not null then return 'used'; end if;
  if inv.expires_at < now() then return 'expired'; end if;
  if inv.home_id = mine or inv.home_id in (select my_household_ids()) then return 'same-home'; end if;
  if exists (select 1 from household_links where home_id = inv.home_id and linked_id = mine) then return 'already-linked'; end if;
  if (select count(*) from household_links where home_id = inv.home_id) >= 3 then return 'full'; end if;
  select coalesce(nullif(trim(name), ''), 'Home') into home_label from households where id = inv.home_id;
  insert into household_links (home_id, linked_id, home_name, linked_name, where_words, share_recipes, send_meals, back_recipes)
  values (inv.home_id, mine, left(coalesce(home_label, 'Home'), 60), inv.linked_name, inv.where_words,
          inv.share_recipes, inv.send_meals, coalesce(share_back, false));
  update household_link_invites set redeemed_at = now(), redeemed_by = auth.uid() where id = inv.id;
  return 'ok';
end $$;
revoke all on function redeem_link_invite(text, boolean) from public;
grant execute on function redeem_link_invite(text, boolean) to authenticated;

-- Each side changes only its own sharing.
create or replace function set_link_sharing(link uuid, recipes boolean, meals boolean default null)
returns text language plpgsql security definer set search_path = public as $$
declare l household_links%rowtype;
begin
  select * into l from household_links where id = link;
  if not found then return 'not-found'; end if;
  if l.home_id in (select my_household_ids()) then
    update household_links set share_recipes = coalesce(recipes, share_recipes), send_meals = coalesce(meals, send_meals) where id = link;
    return 'ok';
  elsif l.linked_id in (select my_household_ids()) then
    update household_links set back_recipes = coalesce(recipes, back_recipes) where id = link;
    return 'ok';
  end if;
  return 'not-yours';
end $$;
revoke all on function set_link_sharing(uuid, boolean, boolean) from public;
grant execute on function set_link_sharing(uuid, boolean, boolean) to authenticated;

-- ---- Whose recipes I can read ---------------------------------------------------
create or replace function linked_recipe_household_ids()
returns setof uuid language sql security definer stable set search_path = public as $$
  select home_id from household_links where share_recipes and linked_id in (select my_household_ids())
  union
  select linked_id from household_links where back_recipes and home_id in (select my_household_ids())
$$;
revoke all on function linked_recipe_household_ids() from public;
grant execute on function linked_recipe_household_ids() to authenticated;

drop policy if exists "linked homes read recipes" on meals;
create policy "linked homes read recipes" on meals for select
using (household_id in (select linked_recipe_household_ids()));
drop policy if exists "linked homes read recipes" on meal_ingredients;
create policy "linked homes read recipes" on meal_ingredients for select
using (household_id in (select linked_recipe_household_ids()));
drop policy if exists "linked homes read recipes" on meal_steps;
create policy "linked homes read recipes" on meal_steps for select
using (household_id in (select linked_recipe_household_ids()));
drop policy if exists "linked homes read recipes" on foods;
create policy "linked homes read recipes" on foods for select
using (household_id in (select linked_recipe_household_ids()));

-- ---- Meals sent to a linked home ------------------------------------------------
create table if not exists sent_meals (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  link_id uuid not null references household_links(id) on delete cascade,
  from_household uuid not null default my_household_id() references households(id) on delete cascade,
  to_household uuid not null references households(id) on delete cascade,
  sent_by uuid not null default auth.uid() references auth.users(id),
  meal_id uuid not null references meals(id) on delete cascade,
  meal_name text not null check (length(meal_name) between 1 and 200),
  from_name text not null default 'Home' check (length(from_name) between 1 and 60),
  note text check (note is null or length(note) <= 300),
  status text not null default 'new' check (status in ('new', 'planned', 'saved', 'dismissed')),
  copied_meal_id uuid references meals(id) on delete set null
);
create index if not exists idx_sent_meals_to on sent_meals (to_household, created_at desc);
create index if not exists idx_sent_meals_from on sent_meals (from_household, created_at desc);
alter table sent_meals enable row level security;
drop policy if exists "both homes read" on sent_meals;
create policy "both homes read" on sent_meals for select
using (from_household in (select my_household_ids()) or to_household in (select my_household_ids()));
drop policy if exists "sender sends on a live link" on sent_meals;
create policy "sender sends on a live link" on sent_meals for insert
with check (
  from_household in (select my_household_ids())
  and exists (select 1 from household_links l where l.id = link_id and l.send_meals
              and ((l.home_id = from_household and l.linked_id = to_household)))
);
drop policy if exists "receiver answers" on sent_meals;
create policy "receiver answers" on sent_meals for update
using (to_household in (select my_household_ids()))
with check (to_household in (select my_household_ids()));
drop policy if exists "sender takes back" on sent_meals;
create policy "sender takes back" on sent_meals for delete
using (from_household in (select my_household_ids()));
drop trigger if exists trg_set_updated_at on sent_meals;
create trigger trg_set_updated_at before update on sent_meals
  for each row execute function set_updated_at();

-- ---- A linked recipe, copied into your own home ------------------------------------
-- Allowed for a recipe you can read through a link, or one sent to you.
-- Foods are matched by name in your home, or copied. Returns the new meal id.
create or replace function copy_linked_meal(source uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  mine uuid := my_household_id();
  src meals%rowtype;
  new_meal uuid := gen_random_uuid();
  f record;
  mapped uuid;
  food_map jsonb := '{}'::jsonb;
begin
  if auth.uid() is null or mine is null then raise exception 'not signed in'; end if;
  select * into src from meals where id = source;
  if not found then raise exception 'not found'; end if;
  if not (src.household_id in (select linked_recipe_household_ids())
          or exists (select 1 from sent_meals s where s.meal_id = source and s.to_household in (select my_household_ids()))) then
    raise exception 'not shared with you';
  end if;
  -- Foods: the same name in your home, or a copy.
  for f in select distinct fo.* from foods fo join meal_ingredients mi on mi.food_id = fo.id where mi.meal_id = source loop
    select id into mapped from foods where household_id = mine and lower(name) = lower(f.name) limit 1;
    if mapped is null then
      mapped := gen_random_uuid();
      insert into foods select (jsonb_populate_record(null::foods,
        to_jsonb(f) || jsonb_build_object('id', mapped, 'household_id', mine, 'user_id', auth.uid(),
          'created_at', now(), 'updated_at', now()))).*;
    end if;
    food_map := food_map || jsonb_build_object(f.id::text, mapped);
    mapped := null;
  end loop;
  insert into meals select (jsonb_populate_record(null::meals,
    to_jsonb(src) || jsonb_build_object('id', new_meal, 'household_id', mine, 'user_id', auth.uid(),
      'created_at', now(), 'updated_at', now(), 'is_favourite', false,
      'source_url', case when exists (select 1 from meals m where m.household_id = mine and m.source_url = src.source_url) then null else src.source_url end))).*;
  insert into meal_ingredients select (jsonb_populate_record(null::meal_ingredients,
    to_jsonb(mi) || jsonb_build_object('id', gen_random_uuid(), 'household_id', mine, 'user_id', auth.uid(),
      'meal_id', new_meal, 'component_meal_id', null,
      'food_id', case when mi.food_id is null then null else food_map ->> mi.food_id::text end,
      'created_at', now(), 'updated_at', now()))).*
  from meal_ingredients mi where mi.meal_id = source;
  insert into meal_steps select (jsonb_populate_record(null::meal_steps,
    to_jsonb(ms) || jsonb_build_object('id', gen_random_uuid(), 'household_id', mine, 'user_id', auth.uid(),
      'meal_id', new_meal, 'created_at', now(), 'updated_at', now()))).*
  from meal_steps ms where ms.meal_id = source;
  return new_meal;
end $$;
revoke all on function copy_linked_meal(uuid) from public;
grant execute on function copy_linked_meal(uuid) to authenticated;

-- ---- Hearth through a link ----------------------------------------------------------
create or replace function hearth_via_link()
returns boolean language sql security definer stable set search_path = public as $$
  select exists (
    select 1 from household_links l join household_entitlements e on e.household_id = l.home_id
    where l.linked_id in (select my_household_ids())
      and e.plan = 'hearth' and (e.hearth_until is null or e.hearth_until > now())
  )
$$;
revoke all on function hearth_via_link() from public;
grant execute on function hearth_via_link() to authenticated;
