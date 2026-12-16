# Home PWA: Schema (Canonical)
5 Dec 2026 v43

**This is the single source of truth for the database.** Every phase reads
this before writing code. If live code and this document disagree, stop and
reconcile before writing anything (PROJECT_BLUEPRINT.md §3). No field is
added, renamed, or removed anywhere without changing it here first.

Backend: Supabase (PostgreSQL, **EU region**). **26 tables, 26 RLS
policies**, 3 trigger functions, 26 update triggers.

**No longer single-owner.** Revision 8 moved 13 tables to household
ownership; 5 remain personal. See §0f and §4.

---

## 0an. Revision 47 — your own menus (5 Dec 2026)

`my_menus`: a menu the household builds. `courses jsonb` holds up to six
courses in the shape of the ready-made menus (data/menus.js): `{ course
(starter|main|pudding), recipe (library slug) or meal_id (your recipe), name,
sides: [slug], pairing: { soft: { text, recipe? }, alcoholic: { text,
recipe? } } }`. Nothing copies a recipe. Drinks are suggested from the 723
pairings in the ready-made menus (data/myMenus.js suggestDrinks). Free keeps
one; Hearth any number. Until 047 runs, menus are kept on the phone and
move up the first time the app sees the table.

Migration: `migrations/047_my_menus.sql`.

## 0am. Revision 46 — linked homes (4 Dec 2026)

Three new tables, six SECURITY DEFINER functions, and one extra SELECT
policy on each of `meals`, `meal_ingredients`, `meal_steps` and `foods`.

A linked home is its own household (someone living away): its own plan,
shopping, cupboard and Upkeep. `household_links` joins two homes. The home
that invites (`home_id`) shares its recipes and can send meals; the linked
home (`linked_id`) shares its recipes back only if it chooses
(`back_recipes`, off by default). No insert or update policy: a link is made
by `redeem_link_invite(code, share_back)` and changed by
`set_link_sharing(link, recipes, meals)`, which changes only the caller's
side. Either side deletes (unlinks). At most 3 links per home, checked in the
function. `peek_link_invite(code)` says who is linking before accepting;
like `redeem_household_invite`, both return a reason, never the row.

`linked_recipe_household_ids()` is the homes whose recipes I can read. The
four extra policies are SELECT only and combine with the existing ones by
OR, so nothing a household could do before changes. Planning or saving a
linked recipe goes through `copy_linked_meal(source)`, which copies the meal,
its ingredients (foods matched by name in my home, or copied) and steps, so
unlinking never breaks a plan. Allowed for a recipe readable through a link
or sent to me.

`sent_meals`: a meal sent from the inviting home, with a note. The receiver
answers it (`planned`, `saved`, `dismissed`) and keeps `copied_meal_id`, so
one sent meal is copied once. Insert is allowed only on a live link with
`send_meals` on, from the home side.

`hearth_via_link()`: a linked home has Hearth while the home that linked it
does (js/data/hearth.js v8). Usuals and smart choices stay on each phone and
are not shared. Before 046, the app says linked homes need a database update
and shows nothing linked.

Migration: `migrations/046_linked_homes.sql`.

## 0al. Revision 45 — shopping days for an event list (4 Dec 2026)

`plan_lists.shopping jsonb`, nullable; check: an object whose `days` is an
array of at most 4. Shape: `{ "days": [{ "id", "on" (date), "label",
"sent_at" }], "moved": { "<food id>": "<day id>" } }`. Each thing a list's
placed meals need goes on one of its shopping days (data/eventShopping.js);
"Put on the shopping list" adds that day's things with source `holiday`, and
the everyday list built from the plan leaves those meals out. The list's
row policies already decide who sees it. The phone keeps it until 045 runs.

Migration: `migrations/045_event_shopping.sql`.

## 0ak. Revision 44 — how often a job comes round (1 Dec 2026)

`upkeep_jobs.max_days smallint`, nullable; check 1–730 and greater than
`interval_days`. The top of a "roughly every" range ("Every 5–7 days"):
`interval_days` is the soonest, `slack_days` the gap, so the coach is
unchanged. Null for an exact pace. Set days each week stay
`schedule_mode 'fixed'` with `weekdays`. The phone keeps it until 044 runs.

Migration: `migrations/044_upkeep_pace.sql`.

---

## 0aj. Revision 43 — recipe detail (1 Dec 2026)

The full-detail recipe standard (`RECIPE_STEP_STYLE.md` v2). A library
recipe saved to your meals keeps its detail. `meal_steps` gains `how`
(text, 1–400), `look_for` (text, 1–400), `technique` (text, 1–60, a slug in
`data/techniques.json`) and `about_min` (int, 1–240: rough hands-on minutes
with no timer). `meal_ingredients` gains `prep` (text, 1–80: "finely
chopped"). All nullable. The app saves without them until 043 is applied
(`isMissingColumnError`), and nothing reads them as required.

Migration: `migrations/043_recipe_detail.sql`.

---

## 0ai. Revision 42 — your home, your way (1 Dec 2026)

`upkeep_jobs.room` takes any room key of 1–40 characters: the built-in
ones, or a room you named (`r-…`). `upkeep_home`: one row per household
(`household_id` is the primary key) with `rooms` (jsonb: a built-in room
renamed or removed, `{key: {name?, hidden?}}`), `custom_rooms` (jsonb:
`[{key, name}]`) and `pets` (text[]: dog, cat, guinea_pig, rabbit, fish,
other). Read and written by `js/data/homeRooms.js`; the phone keeps a copy
and sends it when it can. Household-scoped, standard policy.

Migration: `migrations/042_your_home.sql`.

---

## 0ah. Revision 39 — moving a chore (30 Nov 2026)

`upkeep_moves`: one row per job moved to another day (`job_id` references
upkeep_jobs on delete cascade, `from_date`, `to_date`; `unique
(household_id, job_id)`). The week and Today both follow it: a job moved
away waits ("Moved to Thu 3 Dec"), one moved onto a day is in that day's
plan. Once `to_date` has passed the row is ignored and the job comes round
as normal. Household-scoped, standard policy.

Migration: `migrations/039_upkeep_moves.sql`.

---

## 0ag. Revision 38 — sharing the work (30 Nov 2026)

`weekly_meal_plan.cook_member_id` and `shop_trips.shopper_member_id`: uuid,
nullable, references household_members on delete set null. Anyone claims a
job ("I'll cook", "I'll go"); everyone sees it. Nobody yet is null. Read and
written by `js/data/claims.js` and `js/data/shopTrips.js`, not listPlan, so
until the migration runs a claim stays on the phone that made it.

Migration: `migrations/038_claim_jobs.sql`.

---

## 0af. Revision 37 — the household layer (30 Nov 2026)

**Who can see a list, enforced by the database.** `plan_lists.visibility`
(not null default 'household'; check in ('household','private','hidden'))
and `plan_lists.hidden_from` (uuid[], household_members ids). The policy on
`plan_lists` is now "household, and who may see it": household scope AND
`can_see_plan_list(user_id, visibility, hidden_from)` — a security-definer
function that is true for whoever made the list, for 'household', or for
'hidden' unless the signed-in person's member id is in `hidden_from`.
`plan_list_items` follows its list ("household, and its list": the list
must be visible). A presents list hidden from someone never reaches their
phone. Until 037 runs, the app keeps any list that is not for everyone on
the phone that made it, and will not hide a list the household already has.

**Things lists.** `plan_list_items.done` (boolean, not null default false):
ticked off. `plan_lists.kind = 'things'` lists are not in the pool.

**Shared ticks and trips.** `prep_done` (`unique (household_id, job_key)`):
a job before a meal ticked done, for everyone. `shop_trips` (position 0 to
3 since revision 48, `unique (household_id, position)`) and `shop_trip_moves` (`unique
(household_id, food_id)`): the household's trips and what was moved
between them. All three household-scoped with the standard policy.

Migration: `migrations/037_household_lists.sql`.

---

## 0ae. Revision 36 — cooked, not eaten yet (30 Nov 2026)

Three nullable columns on `plan_list_items`: `kept` (check in
('fridge','freezer')), `portions` (smallint, check 1–20) and `use_by`
(date). An item with `kept` set is food already cooked or bought ready:
leftovers, a batch in the freezer, a ready meal. It leads the pool, soonest
first, and goes on a day as a leftover (`weekly_meal_plan.is_leftover`), so
it is never bought or cooked again. The app fills `use_by` in when nobody
does: two days in the fridge (Food Standards Agency advice for leftovers),
three months in the freezer. Until the migration runs, these three stay on
the phone and the rest of the item still syncs.

Migration: `migrations/036_cooked_portions.sql`.

---

## 0ad. Revision 35 — lists (30 Nov 2026)

Two household tables, `plan_lists` and `plan_list_items`: the notebook the
plan starts from. A list is a title and an optional date; an item is a name,
optionally linked to a meal or a library recipe, optionally in a group, and
optionally on a day. Being on a day is a real `weekly_meal_plan` row;
`placed_entry_id` points at it and is cleared by the database
(`on delete set null`) when the entry is deleted anywhere.

The phone keeps the working copy and mirrors it here (the Upkeep pattern),
so lists work offline and before the migration runs. Ids are made on the
phone. Nothing is deleted by the app: lists are `archived`, items `removed`.

Migration: `migrations/035_plan_lists.sql`.

---

## 0ac. Revision 34 — which week of the month (29 Nov 2026)

`upkeep_jobs.month_week smallint`, nullable, check between 1 and 5.

A monthly job (every 1, 2 or 3 months) can come round in a chosen week of
the month: 1–4 are days 1–7, 8–14, 15–21 and 22–28; 5 is the last seven
days. With a day in `weekdays`, it is that day in that week. Null keeps
the old behaviour: whenever it is due. Until the migration runs, the app
reads and writes the table without it and keeps the choice on the phone.

Migration: `migrations/034_upkeep_month_week.sql`.

---

## 0ab. Revision 33 — text size (28 Nov 2026)

`user_settings.text_size text not null default 'standard'`, check in
`('standard','large','largest')`.

A fifth display preference beside theme, contrast, brightness and spacing.
Every type size is in rem, so the app sets one root size: standard 100%,
large 115%, largest 130%. The phone's own zoom and font size still apply on
top. The choice is also kept on the phone, so it applies before settings
load and while the column is missing.

Migration: `migrations/033_text_size.sql`.

---

## 0aa. Revision 32 — Upkeep (28 Nov 2026)

Two new household-scoped tables for **Upkeep** (Phase 46), the rebuild of
chores: **`upkeep_jobs`** (one row per job in this home: how long, how much
energy and body it asks, how often it comes round, its steps and its quick
version) and **`upkeep_done`** (one row per job per day: `full`, `part`,
`setup` or `guess`; `unique (job_id, on_date)`).

The parked `chore_projects`, `chore_tasks` and `chore_task_completions` are
**left untouched**. They require a project per task and model recurrence as
calendar dates; Upkeep's jobs are rolling ("due N days after it was last
done") and need no project. Bolting Upkeep onto them would have made the
parked Chores view show Upkeep's jobs.

**Starter templates and seasonal packs are shipped content, not tables**
(`data/upkeep/templates.json`, `data/upkeep/packs.json`), like the recipe
library: curated, versioned with the app, checked by the step-style gate,
and readable offline before anyone signs in. A job made from one keeps its
`template_id` (text, not a foreign key). This replaces the brief's
`upkeep_templates`, `chore_packs` and `chore_pack_items` tables.

**Supplies are names** (`supplies text[]`). "Running low" adds them to the
shopping list through the normal add-by-name path, which finds or makes the
food on the `household` shelf. No join table, no new CHECK.

**Deliberately NOT stored:** today's energy, time, "Go gently on my body"
and "Take today off". They live in session state only, so they can never
become a log of bad days or a record of someone's body.

Until it runs, the app keeps both on the phone.
Migration: `migrations/032_upkeep.sql`.

## 0z. Revision 31 — AI import fair use (28 Nov 2026)

New table **`ai_imports`** (Phase 45, Hearth): one row per AI recipe import
(a photo of a page, or messy pasted text), written only by the
`ai-import-recipe` Edge Function with the service role. Members can read
their household's rows; nobody else can add, change or delete them. The
function counts this calendar month's rows before every AI call.
Migration: `migrations/031_ai_imports.sql`.

## 0y. Revision 30 — Week Shaper (27 Nov 2026)

New table **`week_shapes`** (Phase 37, Hearth): one row per household, the
Week Shaper's rules (`rules` jsonb: rhythm, fish, meat, everyone, weeknights,
weekends, useItUp, variety) and the week's events (`events` jsonb, by date:
match, gym, busy, guests). Nothing about a recipe is stored; kind, time,
carb-led and protein-led are worked out each time (`data/weekShaper.js`).
Until it runs, the app keeps both on the phone.
Migration: `migrations/030_week_shapes.sql`.

## 0x. Revision 29 — favourites and regulars (27 Nov 2026)

New table **`shop_favourites`** (Phase 36b, Hearth): the things a household
buys again and again. `every` empty = a favourite (one tap onto the list);
`every` set = a regular, added by itself when the week's list is built, once
per week, fortnight or month, unless the pantry already has enough.
One row per food per household. Migration: `migrations/029_shop_favourites.sql`.

## 0w. Revision 28 — Free and Hearth (26 Nov 2026)

New table **`household_entitlements`**: which tier a household is on.

| Column | Type | Notes |
|---|---|---|
| household_id | uuid | primary key, references households, on delete cascade |
| plan | text | not null default 'free'; check in ('free','hearth') |
| hearth_until | timestamptz | nullable. Empty = no end date (by hand, trials later) |
| updated_at | timestamptz | not null default now() |

**Select-only for members, writable by nobody else.** Members may update
their `households` row, so a tier column there could be set by anyone in
the house. Here they can read it and only the database owner can change it.

No row is Free. Every household that existed when 028 ran was given Hearth.
The app (data/hearth.js) treats a missing table as Hearth, so nothing
shrinks before the migration is run.

Migration: `migrations/028_hearth.sql` — applied 27 Nov 2026.

## 0v. Revision 27 — where a recipe came from (24 Nov 2026)

Phase 33 lets a recipe be shared in from a web page. `meals.source_url`
records the page: it is the credit line on the recipe and it stops the same
page being imported twice into one household (partial unique index on
`(household_id, source_url)`, the same job `library_ref` does for the
library).

The site's name goes in the existing `meals.source` column, which has meant
"where this came from" since 13 Sep. No second name column.

Imported recipes are household-private and never feed
`data/recipe_library/` — the publishing standard in `ROADMAP.md` is
untouched.

Migration: `migrations/027_recipe_source.sql`. Independent of 026.

## 0u. Revision 25 — kitchen rebuild (03 Oct 2026)

Migration `026_kitchen_rebuild`. Four additive changes; nothing renamed or
dropped.

| Change | Detail | Why |
|---|---|---|
| `weekly_meal_plan.slot` | check now `breakfast, lunch, dinner, snack, drink` | the plan board has a drinks row |
| `meals.default_slot` | check now allows `drink` (still nullable) | drinks in the library |
| `foods.fibre_g` | numeric, nullable, `>= 0`, **per 100 g** | fibre is one of the five figures shown. Null = not recorded, never zero |
| `user_settings.show_nutrition` | boolean, not null, default true | one switch hides nutrition everywhere |
| `weekly_meal_plan.is_leftover` | boolean, not null, default false | leftovers planned on another day. The shortfall skips them, so the ingredients are not bought twice |
| `foods.shelf` | text, nullable, check in the 18 shelves | the kind of thing a food is (Dairy, Meat, Tinned…). Null = worked out from its name. A choice made before 026 is kept on the phone |
| `weekly_meal_plan.eaten_at` | timestamptz, nullable | when a planned meal was eaten. Null = not ticked. Ticks made before 026 are kept on the phone |
| `meals.course` | text, nullable, check in ('starter','main','pudding') | what part of a meal it is. Null reads as main. Not a slot: starters and puddings plan into the dinner (or lunch) slot beside the main. The app detects the column and stores it only once it exists |
| `user_settings.nutrition_targets` | jsonb, nullable | personal targets keyed `calories`, `carbs_g`, `fat_g`, `protein_g`, `fibre_g`. Null = UK reference intakes. Bad values fall back per nutrient (`data/nutrition.js resolveTargets`) |

The constraint names were chosen by Postgres when the columns were made, so
the migration finds them by what they check rather than by name.

---

## 0t. Revision 22 — rotation mode (01 Sep 2026)

`user_settings.rotation_mode boolean not null default false`.

Tom, across three traces:

> *"I'd like it to stop suggesting things."*

He eats a rotation of six meals **deliberately**. For somebody whose routine
is the point, "you could cook these right now" and a hundred library
recipes are not helpfulness, they are noise.

**False by default**, because suggestions are useful to most people. This is
a way of asking for quiet, never something to switch on before the app
behaves.

**The library stays reachable** — it just stops being offered. Hiding it
would be the app deciding somebody may not change their mind.

No competitor found offers this, and the people who want it want it badly.

Migration: `migrations/022_rotation_mode.sql`.

---

## 0s. Revision 21 — prices (01 Sep 2026)

`foods.typical_price numeric` and `foods.price_updated_at timestamptz`,
both nullable, **no defaults**, price checked `>= 0 and < 10000`.

### Why

Jodie, from the round 2 re-trace:

> *"It's good. I've got £30 a week. Ask me if it saved me money, not if I
> liked it."*

She is right and the app could not answer. There was no price anywhere.

### Four decisions, made once

**1. A price lives on the FOOD, not the purchase.** Barcodes do not carry
prices and Open Food Facts has none; receipt scanning is parked on per-user
cost; typing a price every shop is exactly the upkeep that made Jodie
uninstall. So you type it once and every future list uses it — the same
pattern as the reference file: answer once, benefit forever.

**2. What gets costed is the shopping LIST, not "the week".** *"This week
cost £34"* is a lie whenever half the pantry was bought last month, and
unpicking it needs a purchase ledger nobody will keep. *"This list comes to
about £24"* is checkable, useful before you leave the house, and answerable
from data that already exists.

**3. It says what it does not know.** A total over twelve of seventeen
items shown as a bare number is wrong. Shown as *"at least £24, for the 12
items with a price"*, it is useful. An unpriced line is **never counted as
zero** — that would understate the total for somebody deciding whether they
can afford a shop.

**4. It is not a budget.** No limit, no overspend, no red, no history of
how you did. A number that can be failed is a number people stop looking
at, and this audience has been failed by scoring apps before.

`price_updated_at` exists so a price over three months old can say so
rather than quietly being wrong.

Migration: `migrations/021_prices.sql`.

---

## 0r. Revision 20 — focus areas (01 Sep 2026)

`user_settings.focus_areas text[]`, not null, **default empty**.

### Why

Sarah, unmoved across three persona traces:

> *"I wanted to sort out dinner. Why is it asking about my weight?"*
> *"I've got used to ignoring most of it. That's not the same as it being
> better."*

**A correction to the trace, worth recording:** the dashboard is not the
problem. Its cards only appear when they have something to say, and
"Everything else" is two links. The breadth she meets is the **nav bar** —
Health, Kitchen, Chores, Calendar, and two hubs behind them.

### Empty means everything

And empty is the default, which is what every existing account has. This is
a way of asking for **less**, never something to configure before the app
works. Skipping the question shows everything.

**Everything ticked is stored as empty**, so an area added in a later
version appears rather than being silently excluded by a list written today.

### Nothing can hide the way out

`NAV_ITEMS` entries carry `always: true` for Dashboard, and Settings is
always in the dashboard links. **An app you can navigate yourself out of is
a bug, not a preference.** Tested, including against an unknown area name.

Nothing is deleted, disabled or paywalled — a hidden area is one tap back in
Settings.

Migration: `migrations/020_focus_areas.sql`.

---

## 0q. Revision 19 — household invites (01 Sep 2026)

New table **`household_invites`**, plus `pantry_stock.level_set_at`.
**22 tables, 22 policies.**

### Why

The largest gap between what the app claimed and what it did. From the
persona trace, Priya — the organised partner of an ADHD dad:

> *"It looks good. I couldn't get in. So it's Dev's app, and that means the
> shopping is still Dev's job, which was rather the problem."*

Members without a sign-in have always worked, which is right for children. A
second **adult** could not join without somebody running SQL.

| Column | Type | Notes |
|---|---|---|
| household_id | uuid | not null, default my_household_id(), on delete cascade |
| created_by | uuid | not null, default auth.uid() |
| code | text | **unique**; check length 6–12 |
| expires_at | timestamptz | not null, default now() + 7 days |
| redeemed_at | timestamptz | nullable — single use |
| redeemed_by | uuid | nullable, references auth.users |

### The RLS problem, and its answer

To redeem a code you must read a row belonging to a household you are **not
yet a member of**. No household-scoped policy can allow that, and a policy
loose enough to allow it would let anyone enumerate invites.

So the table is household-scoped for **management** — an owner sees and
revokes their own codes — and redemption goes through
`redeem_household_invite(text)`, a **SECURITY DEFINER** function with a
pinned `search_path`. It takes a code and returns a **reason string, never
the invite row**. A wrong guess reveals nothing.

The code is marked used **after** the membership row lands, so a failed
insert does not burn the code.

### The alphabet excludes 0/O and 1/I/L

This code gets read aloud down a phone, written on paper, and typed by
someone in a hurry. A character that looks like another character is a
support ticket. Generated with `crypto.getRandomValues`, not `Math.random`:
a guessable invite is a stranger in your shopping list.

### `pantry_stock.level_set_at` rides along

Revision 18 gave the pantry rough levels. Nothing recorded **when** one was
set, so a level could never go stale — drift wearing a different hat.

`updated_at` cannot answer it: schema.md §1 warns it moves on every change,
so editing an item's location would report its level as fresh.

Migration: `migrations/019_household_invites.sql`.

---

## 0p. Revision 18 — a pantry that can be vague (01 Sep 2026)

`pantry_stock.level text`, nullable, **no default**, check in
`('plenty','low','none')`.

### Why

The persona trace lost a user to this. Jodie, 24, ADHD, £30 a week,
uninstalled on day 12:

> *"When it was right it was brilliant. But keeping the cupboard right is a
> job, and if I could reliably do that job I wouldn't have needed the app."*

The competitive research found the whole category fails the same way:
*"keeping quantities accurate takes discipline"*. Barcode scanning, the
claim step, bought-to-pantry and depletion-after-cooking all **reduced** the
upkeep. None removed it, because the model still asks for a **number**, and
a number requires counting.

### The change

Let the pantry be vague on purpose. `plenty` / `low` / `none`. One tap.

This is not a lesser mode for people who cannot manage the real one. For
most cupboard items **"have I got enough" is the only question anyone
actually asks**, and a number is a more precise answer to a question nobody
had.

### Precedence, decided once and honoured everywhere

| State | Read as |
|---|---|
| `current_qty` set | The number wins. Precision beats approximation. |
| `current_qty` null, `level` set | The level is used. |
| Both null | Unknown — never demotes a recipe (Phase 14). |

**NULL level means "nothing said". It is not `none`.** Collapsing those two
would put every unrecorded item on the shopping list at once — the same
mistake `reorder_at` avoids.

`plenty` reports as **comparable and enough**, not as a quantity. That is
what stops the list asking for things you already have without inventing a
number nobody gave.

Migration: `migrations/018_pantry_level.sql`.

---

## 0o. Revision 17 — reorder points (01 Sep 2026)

`pantry_stock.reorder_at numeric`, nullable, **no default**, check `>= 0`.

Non-food has worked since Phase 6: `drink`, `household`, `personal`, `home`
and `pet` are all valid categories, the shopping list is not filtered to
edible, and `usual` has always been a valid source. Shampoo and guinea pig
hay could always go on the list.

What was missing was a **reason for them to appear.** Food reaches the list
because a meal plan needs it. Nothing plans your shampoo, so it only ever
appeared if you remembered — which is precisely the thing this product
exists not to require.

### Null means never remind

And null is the default. Opt-in, always: an app that decides on its own that
you need shampoo is an app that adds noise, and noise is how a useful prompt
gets ignored.

**Zero is a real threshold**, meaning "tell me when it runs out". It must
never be collapsed into null by a falsy check — the data module tests for
`=== null` and `=== ''` explicitly.

An unrecorded `current_qty` never triggers a reminder, for the same reason
it never demotes a recipe in Phase 14: not knowing is not evidence of
running low.

Migration: `migrations/017_reorder_points.sql`.

---

## 0n. Revision 16 — onboarding (01 Sep 2026)

`user_settings.onboarded_at timestamptz`, nullable, **no default**.

Deliberately not localStorage. Onboarding state belongs to the person, not
the device: reinstalling or switching phones should not put you back through
it, and a second household member joining **should** get their own first run
rather than inheriting yours.

Null means "not yet", which is the honest reading for every existing row and
every new account. A default would make every account read as finished.

Used only to stop offering. **Never to nag.**

Migration: `migrations/016_onboarding.sql`.

---

## 0m. Revision 15 — density (01 Sep 2026)

`user_settings.density text not null default 'comfortable'`, check in
`('comfortable','compact')`.

A fourth display preference alongside theme, contrast and brightness.
Sensory needs vary, and a fixed density serves half the audience.

**Compact scales spacing only.** Type size, tap targets and line height are
untouched. A compact mode that shrinks text or drops below 44px targets is
an accessibility regression wearing a preference's clothes — and the
Settings hint says so out loud, because the fear with any "compact" control
is exactly that.

Migration: `migrations/015_density.sql`.

---

## 0l. Revision 14 — the recipe library (01 Sep 2026)

Five columns on `meals`, so a browsable catalogue can be filtered and so
adding a recipe twice is impossible.

| Column | Type | Notes |
|---|---|---|
| cuisine | text | free text with a suggested list; **deliberately not a CHECK** |
| budget_tier | text | check in ('budget','everyday','special') |
| default_slot | text | check in ('breakfast','lunch','dinner','snack') |
| dietary_tags | text[] | not null default '{}' |
| library_ref | text | the seed slug; null for your own recipes |

`cuisine` carries no CHECK on purpose. The set of cuisines is open, and a
constraint you have to migrate every time you cook something new is a
constraint working against you.

`dietary_tags` says what a meal **is**. Absence is not a claim that it is
not — see revision 13's dietary rule.

### The library is not in the database

It ships as static JSON under `data/recipe_library/`: free to serve at any
number of users, cacheable, offline-capable, and needing no RLS reasoning.
Database rows would cost a read per browse per user for content identical
for everyone.

**Nothing is bulk-loaded.** Seeding 300 recipes would create roughly 1,200
`foods` rows for things you will never buy, wrecking the shortfall diff and
burying the pantry. A recipe becomes rows only when you tap add.

### Ingredient resolution order, on add

1. An existing food with the same name — **this is what makes your already
   scanned tin of tomatoes get reused rather than duplicated.** Phase 11's
   principle applied to seeding; skipping it would reintroduce the exact
   defect Phase 11 fixed.
2. The reference file (revision 10), creating the food complete with macros
   and `source = 'reference'`.
3. A bare row from the recipe's own wording.

Adding needs connectivity: a meal insert must return a real id before its
ingredients and steps can reference it, so queueing it offline would orphan
the children.

### Gate 8

`Tests/library.mjs` validates every seeded recipe against
`RECIPE_STEP_STYLE.md` and against the reference file. A malformed recipe
fails the build rather than reaching a phone.

Migration: `migrations/014_recipe_library.sql`.

---

## 0k. Revision 13 — who is eating (01 Sep 2026)

`weekly_meal_plan` gains **`member_ids uuid[] not null default '{}'`**.

Several meals in one cell already worked: there is no unique constraint on
day+slot and the view already rendered a list. Sea bass for the adults and
sausage and chips for the children on the same Tuesday was already
possible. What was missing is recording **who each one is for**, so the
shopping list can scale to the people actually eating.

`portion_factor` and `dietary_tags` were put on `household_members` back in
revision 8 precisely so this is one column rather than three.

### Empty means everyone, forever

Most meals in a house are for the whole house. If planning required naming
people, it would tax the common case six or seven times a day to capture
information that only matters occasionally — which for most families is
lunches. So the default is empty, and empty means everyone.

Storing "everyone ticked" as an empty array rather than a full list also
means a member added later is included automatically.

### No foreign key is possible

An array element cannot carry an FK. A member removed after a plan was made
leaves a stale id, and reading code **ignores** unknown ids rather than
treating them as a missing person. Past plans keep their record of who ate
what.

### Servings order

1. `serves_override` — the manual escape hatch, wins outright.
2. Sum of `portion_factor` across whoever it is for, **rounded up** to the
   nearest half, floored at 1.
3. The meal's own `default_serves`.

Rounding up is deliberate and asymmetric: cooking slightly too much is a
leftover, cooking slightly too little is somebody going without. A null
`portion_factor` counts as a full adult — it must never silently shrink the
shop.

### Not built, deliberately

No household view of everyone's intake, and no macro targets for children.
`role = 'child'` members are never offered targets. Handing someone a number
the app invented for them is the opposite of this project.

Migration: `migrations/013_plan_members.sql`.

---

## 0j. Revision 12 — ingredient options (01 Sep 2026)

`meal_ingredients` gains `option_group`, `is_selected`, `option_label`.

"Build your own lunch" and "swap the tuna for hummus" are the same feature:
a named slot with alternatives, one chosen. One mechanism, three columns.

| Column | Type | Notes |
|---|---|---|
| option_group | text | nullable; check length 1–40. **Null = an ordinary required ingredient** |
| is_selected | boolean | not null default true |
| option_label | text | nullable; check length 1–60. Overrides the food name for display |

Every existing row defaults to `option_group = null, is_selected = true`,
which is exactly how it behaves today. **No behaviour change** until a group
is created.

### No unique constraint on the selection

Tempting and wrong. A partial unique index on
`(meal_id, option_group) where is_selected` would make swapping two
statements with a window between them where the recipe has **no base at
all**. Under a constraint that window is a failed write; without one it is a
moment nobody sees. Enforced in application code (`selectOption` clears
siblings first, then sets).

### Two ideas kept apart

An unselected option contributes nothing to the macro totals **and is not
counted as incomplete**. It is not missing data, it is a road not taken.
Conflating them would fill the incomplete line with noise until people
stopped reading it.

Only selected options reach the shopping list, or planning one lunch would
add five things to the shop.

Migration: `migrations/012_ingredient_options.sql`.

---

## 0i. Revision 11 — method steps (01 Sep 2026)

New table **`meal_steps`**, one row per instruction, plus
`meals.method_note`. **21 tables, 21 policies, 21 triggers.**

A text column cannot be ticked off, cannot hold a timer, and cannot keep
your place when the screen locks. The requirement — small, clear,
followable steps — needs each step to be something the app knows about
individually.

`meal_steps` is **household-scoped**, because `meals` is (revision 8). A
recipe your partner wrote has to be one you can cook.

`step_number` is **not** unique-constrained. Reordering under a unique
constraint means a temporary gap or a deferred constraint, and the app
renumbers contiguously on every save anyway. Enforced in code.

`on delete cascade` on `meal_id`: steps are part of the meal, matching
`meal_ingredients` (§2).

### Ingredient tokens

`instruction` may contain `{{ing:<slugified-food-name>}}`. It resolves
against that meal's `meal_ingredients` at render time, formats through
`lib/units.js`, and scales with the serving size — so rule 3 of
`RECIPE_STEP_STYLE.md` ("restate the quantity inside the step") survives a
recipe being scaled from 4 to 6.

An unresolvable token renders as the plain name with no quantity. **Never**
as raw braces: showing `{{ing:butter}}` to someone mid-cook is worse than
showing "butter".

Migration: `migrations/011_meal_steps.sql`.

---

## 0h. Revision 10 — reference averages (01 Sep 2026)

`foods.source` CHECK widened to `('manual','openfoodfacts','reference')`.
Widening only; no existing row becomes invalid.

A food filled from `data/food_reference.json` is neither manual (nobody
typed it) nor Open Food Facts (no barcode was scanned). It is a **published
average**, and the app marks estimates as estimates, so the column has to be
able to say so.

`computeMacros()` returns `estimatedCount` and `estimatedNames` alongside
the incomplete counts. The meal card states them as a fact in the same quiet
style as everything else — an estimate is not a mistake and gets no warning
colour. Scanning the real packet rewrites `source` to `openfoodfacts` via
the Phase 11 merge, and the line disappears on its own.

Estimated figures **do** contribute to the totals. Excluding them would put
us back where Phase 13 started.

Reference data fills **blanks only**. A published average never overwrites a
figure read off a packet or typed by hand.

Migration: `migrations/010_reference_source.sql`.

---

## 0g. Revision 9 — the word for one of them (01 Sep 2026)

`foods` gains **`item_label`** — nullable `text`, the singular noun for one
item of this food.

Everything needed to say "4 tins of tomatoes, 1.6 kg" already existed.
`grams_per_item` has been there since Phase 1 and `computeMacros()` already
converts a recipe's "1 item" into 400 g correctly. The only missing piece
was the **word**, so the screen said `4 item`, which reads as broken, and
the pantry form pushed people toward grams to avoid it.

| Column | Type | Notes |
|---|---|---|
| item_label | text | nullable; check length 1–30 when present |

NULL means the generic word "item" — which is exactly what every existing
row already displays, so there is **no backfill and no behaviour change**
until a label is typed.

The length CHECK is not fussiness. This string is pluralised and
concatenated into shopping list lines; a 200-character "label" would wreck
every row it appeared in.

### Teaspoons and tablespoons add nothing to the schema

A teaspoon is 5 ml and a tablespoon is 15 ml, always. They are **display
units for ml**, in exactly the way stone/lb is a display unit for kg, and §8
forbids storing display units. So:

- No new value in any `unit` CHECK. Stored unit stays `ml`.
- Entry converts on the way in: 2 tbsp is written as `30` with unit `ml`.
- Display converts on the way out, and **only** when the stored value is an
  exact multiple of 15 or 5 and under 60 ml. 200 ml of milk stays 200 ml; it
  is not 13⅓ tbsp.

Density does the rest. Soy sauce at `grams_per_ml` 1.2 makes a tablespoon
18 g; peanut butter at 1.07 makes it 16 g. Both correct, with no
special-casing of solids.

Migration: `migrations/009_pack_labels.sql`.

---

## 0f. Revision 8 — households (01 Sep 2026)

Home-OS is being built as a product with families in it. A family shares a
cupboard, a shopping list and a meal plan. It does **not** share a weight
log.

Two new tables — `households` and `household_members` — and `household_id`
on thirteen existing ones.

### The split

**Household-scoped (13).** Access is `household_id in (select
my_household_ids())`:

`foods`, `pantry_stock`, `shopping_list_items`, `meals`, `meal_ingredients`,
`weekly_meal_plan`, `chore_projects`, `chore_tasks`,
`chore_task_completions`, `calendar_events`, `holidays`,
`holiday_checklist_items`, `holiday_purchase_items`

**Person-scoped (5).** Unchanged, still `auth.uid() = user_id`:

`weight_logs`, `water_logs`, `exercises`, `exercise_logs`, `user_settings`

Weight is the clearest case. A shared cupboard is a feature; a shared weight
log would be a betrayal of principle 1. Rehab exercises are personal medical
information and stay personal.

### `user_id` stays on all 18

On the personal five it remains the access key. On the household thirteen it
becomes **provenance** — who added this — which is worth having in a shared
house and costs nothing to keep.

### `household_members.user_id` is nullable, deliberately

A child who eats the meals and has portions planned for them is a real
member. They do not need a login. A member without an account simply cannot
sign in.

| Column | Type | Notes |
|---|---|---|
| household_id | uuid | not null, references households, on delete cascade |
| user_id | uuid | **nullable**, references auth.users, on delete cascade |
| display_name | text | not null |
| role | text | check in ('owner','adult','child'); default 'adult' |
| portion_factor | numeric | not null default 1.0; check > 0 and <= 3 |
| dietary_tags | text[] | not null default '{}' |

`unique (household_id, user_id)`.

`portion_factor` and `dietary_tags` land here now rather than in Phase 20,
because adding two columns to a table created in this migration is free and
a second migration over the same table is not.

### Inserts still pass nothing

`household_id` carries `default my_household_id()`, exactly mirroring
`default auth.uid()` on `user_id`. The standing rule — **no `user_id` on
inserts, RLS supplies it** — now covers `household_id` too, and no data
module changed shape.

### `my_household_ids()` is SECURITY DEFINER, and that is load-bearing

`household_members` carries a policy expressed in terms of this function.
Without definer rights the policy consults the function, which consults the
policy, and Postgres raises infinite recursion. `search_path` is pinned,
because a definer function with a mutable search path is a
privilege-escalation hole. `STABLE` lets the planner evaluate it once per
statement rather than once per row.

### Every shared table is indexed on `household_id`

Not optional. Without it every policy check is a sequential scan through the
subquery, on every read, on every screen.

### Signup creates a household of one

A trigger on `auth.users`, not client code. A client that fails halfway
leaves an account belonging to no household, and no household means
`my_household_ids()` returns empty, which denies everything. The account
would be alive and unable to see a single row.

### What the SQL editor cannot prove

`auth.uid()` is null in the Supabase SQL editor and RLS is bypassed there.
The verification query proves **structure** only. Household isolation must
be proven from two real signed-in accounts — see PHASE18_HANDOFF.md.

Migration: `migrations/008_household_foundation.sql`, verified with
`008_household_foundation_VERIFY.sql`.

---

## 0e. Revision 7 — a real use-by date (27 Aug 2026)

`pantry_stock` gains **`use_by`** — a nullable `date`.

`shelf_life_days` is a guess dressed as data: 365 days from whenever you
happened to stock it. The jar has the real answer printed on it.

**Both are kept, and freshness prefers the fact:**

| State | Reads as |
|---|---|
| `use_by` present | "Use by 3 September — 7 days left" |
| `use_by` absent | "Stocked today — about 365 days left" |

**The two must never read the same.** That wording is not decoration: the
moment an estimate is displayed as a hard date it gets trusted in front of
an open fridge. "About" is doing real work in that sentence.

**Deliberately not backfilled.** Filling `use_by` with
`last_restocked + shelf_life_days` would store a fabricated date that is
then indistinguishable from one read off a label — and it would flow into
the shopping shortfall, where "this expires before you would cook it" would
rest on a number the app invented. NULL means "not recorded", exactly as it
does for `current_qty`.

A CHECK refuses a use-by earlier than `last_restocked`; that is a typo, not
a fact. A partial index on non-null `use_by` serves "what is going off
soon", which is asked on every pantry load.

---

## 0d. Revision 6 — things to DO on holiday (26 Aug 2026)

A holiday now has three lists: things to **buy**, things to **pack**, and
things to **do** while you are there.

`holiday_checklist_items` gains **`kind`** — `pack` / `do`, not null,
**default `pack`**, CHECK-constrained.

**Why a column rather than a third table.** Buying is genuinely different:
`holiday_purchase_items` carries `send_to_shopping`, which bridges into the
shopping list, and nothing else does. Packing and doing are the *same
shape* — a title and whether it is done. A separate table would mean a
fourth RLS policy, a fourth trigger, a fourth branch in every loader, and
two code paths that must be kept identical forever.

**`default 'pack'` is what makes it safe**: every row written before now was
a packing item, and that is exactly what it stays.

**The table name becomes historical** — it now holds two kinds of checklist.
Not renamed, for the same reason `quantity_g` was not in revision 4: a
rename breaks any client still running cached JavaScript from before the
deploy, and additive-only is the property that has kept every migration here
safe. Recorded as debt.

---

## 0c. Revision 5 — occurrences and classification (26 Aug 2026)

Three additions, driven by the app finally being used with real data.

### `chore_task_completions` — the first new TABLE since Phase 1

Completing a repeating chore marked **the task** complete, not **this
occurrence**. With four chores nobody notices; with a dashboard driving the
day it is fatal — clean the fridge on 1 September and the whole series reads
as done forever, because there was nowhere to record that one occurrence
happened.

A completion is a fact about *a task on a date*, not a property of the task,
so it gets its own row:

| Column | Type | Notes |
|---|---|---|
| task_id | uuid | not null; references chore_tasks(id) **on delete cascade** |
| occurrence_date | date | not null |
| completed_at | timestamptz | not null; default now() |

**`unique (task_id, occurrence_date)` is the point of the table.** Ticking
the same occurrence twice — a double tap, or an offline replay landing after
the live write — must be harmless rather than a second row.

"Is this due today?" becomes a question with an answer instead of a guess,
and history comes for free.

### `meals.is_favourite` — boolean, not null, default false

A recipe list grows and is never re-sorted by hand. Without this, reaching a
weeknight regular means scrolling past everything ever entered — the failure
the pantry hit at seven items. Not-a-favourite is the honest state of every
existing row, and a nullable boolean would give three meanings to a
two-state fact.

### `meals.meal_type` — nullable text, CHECK breakfast/lunch/dinner/snack/drink

**Distinct from `weekly_meal_plan.slot`, which already exists and means
something else.** Slot is where a meal sits in one week; meal_type is what
the recipe inherently *is*. Porridge is a breakfast whether or not it is
planned for Tuesday, and eating it at 9pm does not reclassify it. Conflating
them would mean planning a meal for dinner silently rewrote the recipe.

**Nullable on purpose**: "not said yet" is a real state and every existing
recipe is in it. Defaulting to `dinner` would invent an answer, and a
half-filled classification filters worse than none.

`drink` is a valid meal_type but is **not** added to
`weekly_meal_plan.slot`. Widening that CHECK is a separate decision with its
own consequences for the planner grid.

### Deliberately NOT added: a chore cadence column

Daily / weekly / monthly / seasonal is already fully determined by
`chore_tasks.recurrence_rule` — FREQ plus INTERVAL. Storing it as well
creates two sources for one fact that can silently disagree the moment a
rule is edited. It is derived in `js/lib/rrule.js`, where the rule is
already parsed. **Seasonal means MONTHLY with an interval of three or more.**

---

## 0b. Revision 4 — units on recipe ingredients (21 Aug 2026)

Revision 3 gave the pantry and shopping list units and stopped there.
Recipes were left grams-only, which is not how anyone cooks: "200 g of milk"
is wrong, and `item` is just as common — 2 eggs, 1 onion, 3 rashers. The
ingredient form could not express most real recipes.

**And the consequence had to be solved in the same breath.** Nutrition is
stored per 100 **grams**. The moment an ingredient is in ml or items, the
macro maths has nothing to work from.

Three additions, all purely additive:

1. `meal_ingredients.unit` — `g`/`ml`/`item`, default `g`.
2. `foods.grams_per_ml` — nullable. Milk ~1.03, oil ~0.92, water 1.0.
3. `foods.grams_per_item` — nullable. One egg ~60 g, one onion ~150 g.

**A missing conversion factor makes the ingredient INCOMPLETE, never
guessed.** This reuses the existing "N of M ingredients have no nutrition
data" machinery rather than inventing a second failure mode. Nothing is
assumed: 1 ml of water is 1 g, oil is about 0.9, flour is neither, and a
plausible-looking wrong total is worse than an admitted gap.

The same factors let Phase 7's shortfall compare a pantry stocked in `ml`
against a recipe in `g` — again, only where the factor is known.

**`quantity_g` is deliberately NOT renamed**, even though the name becomes
historical once it can hold ml. A rename would break any client still
running cached JavaScript from before the deploy, and this app is
offline-first with an aggressive precache. **Additive-only is the property
that has made every migration here safe**, and it is worth more than a tidy
column name. Recorded as debt.

---

## 0. Revision 3 — the shopping revision (21 Aug 2026)

The **first schema change since Phase 1**, and the reasoning matters more
than the columns.

Phases 1–8 were built against a frozen schema, and the freeze was right: it
forced workarounds to be recorded rather than the schema to sprawl. Two of
those workarounds were then found to rest on a false assumption, and a third
would have been built on top of it in Phase 7.

**The false assumption: that `foods` is what a supermarket shop is made of.**
It is not. A real shop is shampoo, toilet roll, light bulbs, guinea pig
bedding, birthday cards, razors and batteries. `shopping_list_items.food_id`
was `not null references foods(id)`, so none of those could be listed at
all — and the only schema-legal route, inventing a `foods` row for shower
gel, would have put shower gel in the meal planner's ingredient picker.

**The consequence: grams are not a universal unit.** Phase 7's brief locked
"all quantities are grams" because it was the only reading the frozen schema
supported. You do not buy 400 g of light bulbs. Quantities need a unit.

So `foods` becomes *things you buy*. Its nutrition columns were already
nullable, so a light bulb is simply a row with a name, a barcode and no
macros. What was missing was a way to say **what kind of thing it is**, so
non-food can be kept out of ingredient pickers.

Three additions, all non-destructive — every column has a default, nothing
is dropped or renamed, and every existing row stays valid:

1. `foods.category` — nine values, splitting food by **storage state**
   (fresh / frozen / ambient), because that is what actually determines
   shelf life. A single `food` value would have lumped fresh salmon with
   tinned beans and made expiry meaningless.
2. `unit` on `pantry_stock` and `shopping_list_items` — `g` / `ml` / `item`.
   `item` is what makes non-food work: 3 light bulbs, 1 shower gel.
3. `pantry_stock.last_restocked` — a real date, replacing the `updated_at`
   proxy for near-expiry. The proxy was wrong whenever a row was edited for
   an unrelated reason, such as fixing a typo in its location.

**`household` vs `home` is consumable vs durable.** Cleaning products,
toilet roll and foil are `household` — you restock them. Cleaning
equipment, light bulbs, batteries and stationery are `home` — you replace
them when they die. That is the test for anything new.

**Known debt, deliberately not fixed here:** the table is still named
`foods` while holding razors. Renaming is clean in Postgres but would churn
every data module, every test fixture and every doc — and Phase 6 is built
but not yet smoke-tested, so this is the wrong moment. Recorded, not
forgotten.

**Phase 6 is unaffected.** Nothing in Phase 6 reads `category`, and the
column arrives with a default, so foods added through the meals screen land
as `food_ambient` until Phase 7 provides a picker. The Phase 6 smoke test
remains valid and does not need re-running because of this.

---

## 1. Conventions that apply to every table

Do not restate these per-table; they are universal:

- **`id uuid primary key default gen_random_uuid()`**.
- **`user_id uuid not null default auth.uid() references auth.users(id)`**.
  The default means inserts never pass `user_id`; RLS still enforces it.
- **`created_at timestamptz not null default now()`** — set once on insert.
- **`updated_at timestamptz not null default now()`** — auto-maintained by
  the `set_updated_at` trigger (§5). This is the column offline sync uses to
  resolve which version of a row is newest.
- **RLS enabled**, exactly one policy per table (§4). Never `WITH CHECK (true)`.
- Enum-style `text` columns always carry a `CHECK` constraint.

## 2. Foreign-key deletion rules (fixed)

| Relationship | On delete | Why |
|---|---|---|
| exercise_logs → exercises | **cascade** | a log is meaningless without its exercise |
| meal_ingredients → meals | **cascade** | ingredients are part of the meal |
| holiday_checklist_items → holidays | **cascade** | belong to the holiday |
| holiday_purchase_items → holidays | **cascade** | belong to the holiday |
| chore_tasks → chore_projects | **restrict** | deleting a project with tasks must be deliberate |
| meal_ingredients → foods | **restrict** | a food used in a recipe must not vanish |
| pantry_stock → foods | **restrict** | as above |
| shopping_list_items → foods | **restrict** | as above |
| weekly_meal_plan → meals | **restrict** | a planned meal must not disappear from the week |

**App-layer rule:** every delete gets a confirm step. For `restrict`
relationships the confirm reports the dependent count ("used in 3 meals —
remove anyway?"). For `cascade` the confirm names what else goes ("this also
removes 4 checklist items"). This is behavioural principle 9 made literal —
nothing is ever deleted silently.

`calendar_events.source_id` is **not** a foreign key — it is a nullable
`uuid` pointing at a row in whichever table `event_type` names, resolved in
application code.

---

## 3. Tables

Columns below are *in addition to* the universal `id`, `user_id`,
`created_at`, `updated_at` from §1.

### exercises
| Column | Type | Constraint / notes |
|---|---|---|
| name | text | not null |
| side | text | check in ('left','right','both'); nullable |
| target_reps | int | |
| target_sets | int | |
| instructions | text | |
| youtube_search_query | text | search terms only — link built at render time, never stored as URL |
| body_region | text | e.g. 'glute', 'hamstring', 'core' |
| source | text | not null; check in ('physio','suggested') |
| clearance_status | text | not null; check in ('cleared','pending_confirmation'); default 'pending_confirmation' |

Physio-sourced = set `cleared` by the app on insert. Anything an AI session
adds stays `pending_confirmation` until the user clears it (principle 6).

### exercise_logs
| Column | Type | Notes |
|---|---|---|
| exercise_id | uuid | not null; references exercises(id) **on delete cascade** |
| log_date | date | not null |
| completed | boolean | default false |
| notes | text | |

### chore_projects
| Column | Type | Notes |
|---|---|---|
| title | text | not null |
| colour | text | not null; hex string |
| sort_order | int | default 0 |

### chore_tasks
| Column | Type | Notes |
|---|---|---|
| project_id | uuid | not null; references chore_projects(id) **on delete restrict** |
| title | text | not null |
| details | text | |
| is_repeatable | boolean | default false |
| recurrence_rule | text | RRULE string |
| status | text | check in ('pending','complete'); default 'pending' |
| completed_at | timestamptz | |

### chore_task_completions
| Column | Type | Notes |
|---|---|---|
| task_id | uuid | not null; references chore_tasks(id) **on delete cascade** |
| occurrence_date | date | not null |
| completed_at | timestamptz | not null; default now() |

**`unique (task_id, occurrence_date)`** — one row per occurrence actually
done. Re-ticking is harmless rather than duplicated. Added in revision 5.

### calendar_events
| Column | Type | Notes |
|---|---|---|
| event_type | text | not null; check in ('chore','holiday','work_location','custom') |
| source_id | uuid | nullable soft pointer (see §2), **not** a FK |
| title | text | not null |
| start_date | date | not null |
| recurrence_rule | text | RRULE string |
| location_label | text | |

### weight_logs
| Column | Type | Notes |
|---|---|---|
| log_date | date | not null |
| weight_kg | numeric | not null; **canonical unit kg** — stone/lb is display only |
| target_weight_kg | numeric | |
| target_date | date | |

### water_logs
| Column | Type | Notes |
|---|---|---|
| log_date | date | not null |
| ml_logged | int | not null; **canonical unit millilitres** |

### foods

Despite the name, this is **anything you buy**, not only food (see §0).
Nutrition columns are nullable throughout: a light bulb is a row with a name
and no macros. `category` is what keeps non-food out of ingredient pickers.

| Column | Type | Notes |
|---|---|---|
| name | text | not null |
| barcode | text | nullable |
| category | text | not null; check in the 9 values below; default `'food_ambient'` |
| shelf | text | nullable; check in ('fruit','veg','meat','fish','dairy','bread','frozen','tinned','dried','baking','spices','sauces','snacks','drinks','household','personal','pet','other') (revision 25, **migration 026 — applied 27 Nov 2026**). What kind of thing it is, as the pantry and the shopping list group it. Null = worked out from the name (`data/shelves.js`) |
| calories_per_100g | numeric | **canonical unit kcal per 100 g** |
| grams_per_ml | numeric | nullable; `> 0`. How many grams one millilitre weighs (milk ~1.03, oil ~0.92). **Null means ml cannot be converted** — the ingredient is reported incomplete, never guessed |
| item_label | text | nullable; singular noun for one item ('tin', 'egg', 'slice'). NULL reads as "item" (revision 9) |
| typical_price | numeric | nullable, no default; check 0–9999. What you usually pay for one. Typed once, reused (revision 21) |
| price_updated_at | timestamptz | nullable; when `typical_price` was set. NOT `updated_at`, which moves on any edit (revision 21) |
| grams_per_item | numeric | nullable; `> 0`. How many grams one item weighs (egg ~60, onion ~150). Same rule when null |
| protein_g | numeric | **per 100 g** |
| fat_g | numeric | **per 100 g** |
| carbs_g | numeric | **per 100 g** |
| fibre_g | numeric | nullable; **per 100 g** (revision 25, migration 026). Documented here 28 Nov 2026: it was only in the migration |
| source | text | check in ('manual','openfoodfacts','reference'); default 'manual' (revision 10) |

**`category` values** (order is display order; `other` sits last so it does
not become the lazy default):

| Value | Covers |
|---|---|
| `food_fresh` | fruit, veg, meat, fish, dairy, bakery |
| `food_frozen` | anything from the freezer aisle |
| `food_ambient` | dried, tinned, jarred, packets, herbs, snacks, bars |
| `drink` | tea, coffee, squash, bottles, cans |
| `household` | **consumable**: cleaning products, toilet roll, kitchen roll, foil, bin bags |
| `personal` | shower gel, shampoo, conditioner, toothpaste, razors, shaving gel, deodorant, hair products |
| `home` | **durable**: light bulbs, fuses, batteries, kitchen equipment, cleaning equipment, cards, stationery |
| `pet` | pet food, bedding, hay, litter |
| `other` | anything genuinely uncategorised |

Meal-ingredient pickers must filter to `food_fresh`, `food_frozen`,
`food_ambient` and `drink`. Offering shower gel mid-recipe is the failure
this column exists to prevent.

### meals
| Column | Type | Notes |
|---|---|---|
| household_id | uuid | not null, default my_household_id() (revision 8 pattern). Read by a linked home's `.eq('household_id', …)` when it shares recipes (revision 46) |
| name | text | not null |
| method_note | text | nullable — the one-line caveat belonging to no single step (revision 11) |
| cuisine | text | nullable; free text, no CHECK — the set is open (revision 14) |
| budget_tier | text | nullable; check in ('budget','everyday','special') (revision 14) |
| default_slot | text | nullable; check in ('breakfast','lunch','dinner','snack') (revision 14) |
| dietary_tags | text[] | not null default '{}'; what the meal IS (revision 14) |
| library_ref | text | nullable; seed slug, stops a recipe being added twice (revision 14) |
| default_serves | int | not null; default 4 |
| is_favourite | boolean | not null; default false (revision 5) |
| meal_type | text | nullable; check in ('breakfast','lunch','dinner','snack','drink') (revision 5) — what the recipe IS, not where it is planned |
| course | text | nullable; check in ('starter','main','pudding') (revision 25, **migration 026 — applied 27 Nov 2026**). Null reads as main |
| method | text | nullable (13 Sep 2026, household library): a scanned recipe's method as written |
| prep_minutes | int | nullable (13 Sep 2026) |
| cook_minutes | int | nullable (13 Sep 2026) |
| source | text | nullable (13 Sep 2026): book and page. For an imported recipe, the site's name (revision 27) |
| source_url | text | nullable; check `^https?://`, ≤ 2000 chars; unique per household where not null (revision 27, migration 027 — applied 24 Nov 2026). The page an imported recipe came from |
| diet | text | nullable (13 Sep 2026): vegan, vegetarian, pescatarian or meat |

### meal_ingredients

**`quantity_g` is a historical name.** Since revision 4 it holds a quantity
in whatever `unit` says — grams, millilitres or items. It was not renamed
because a rename breaks clients running cached JavaScript, and additive-only
migrations are what have kept this app safe. Read `unit` before using it.

| Column | Type | Notes |
|---|---|---|
| unit | text | not null; check in ('g','ml','item'); default `'g'` |
| meal_id | uuid | not null; references meals(id) **on delete cascade** |
| option_group | text | nullable; check length 1–40. **Null = ordinary required ingredient** (revision 12) |
| is_selected | boolean | not null default true; exactly one true per group, enforced in code (revision 12) |
| option_label | text | nullable; check length 1–60; overrides the food name for display (revision 12) |
| food_id | uuid | **nullable since 13 Sep 2026** (recipe-library migration); references foods(id) **on delete restrict**. Exactly one of food_id / component_meal_id is set (check `meal_ingredients_target_chk`) |
| quantity_g | numeric | **nullable since 13 Sep 2026**: "a splash", "to taste" |
| display_text | text | **not null** (13 Sep 2026). The line as a person reads it, "250 g dried chickpeas". Every insert must send it |
| sort_order | int | not null default 0 (13 Sep 2026). Order in the recipe |
| component_meal_id | uuid | nullable (13 Sep 2026); references meals(id) on delete restrict. A sub-recipe (a dressing) used as one line; never equal to meal_id |
| prep | text | nullable; check length 1–80 (revision 43). How it goes in: "finely chopped". Never on the shopping list |

#### Revision 26 — the columns the app did not know about (4 Oct 2026)

The household recipe library (13 Sep 2026, built in a separate chat) added
`display_text not null`, `sort_order`, `component_meal_id`, and made
`food_id` and `quantity_g` nullable, directly in the Supabase editor. None of
it reached this file or the repo's migrations, so no app code sent
`display_text`. From then on **every ingredient insert failed**: adding a
library recipe wrote the meal and then stopped, leaving it with no
ingredients — the cause of Today's missing nutrition on 4 Oct. Recorded
here from that chat's migration text; see MIGRATIONS_APPLIED.md
(`006_recipes`, applied outside the repo).

### weekly_meal_plan
| Column | Type | Notes |
|---|---|---|
| meal_id | uuid | not null; references meals(id) **on delete restrict** |
| week_start | date | not null; default date_trunc('week', now())::date; check extract(isodow) = 1, so always a Monday (revision 24). With day_of_week it identifies one slot |
| day_of_week | text | not null; check in ('mon','tue','wed','thu','fri','sat','sun') |
| slot | text | not null; check in ('breakfast','lunch','dinner','snack') |
| member_ids | uuid[] | not null default '{}'. **Empty = everyone.** No FK possible; unknown ids ignored on read (revision 13) |
| serves_override | int | nullable; overrides meals.default_serves for this instance (principle 5) |
| is_leftover | boolean | not null default false (revision 25, **migration 026 — applied 27 Nov 2026**). Food already cooked for another entry: counted in nutrition, skipped by the shortfall and by "We cooked it". The app detects the column on its first read and offers leftovers only once it exists (`data/mealPlan.js`) |
| eaten_at | timestamptz | nullable (revision 25, **migration 026 — applied 27 Nov 2026**). When this meal was eaten; null = not ticked. Before 026 the tick is kept on the phone |
| cook_member_id | uuid | nullable, references household_members, on delete set null. Who is cooking it (revision 38) |

#### Revision 24 — the plan gets weeks (8 Sep 2026)

`day_of_week` alone held exactly one week and did not know which. That
blocked next week, moving a meal between weeks, and sending next week's
ingredients to the shopping list.

`week_start` was ADDED rather than replacing `day_of_week`. Every query,
every group-by and the seven-card view read the weekday, so replacing it
would have been a rewrite of the plan's whole read path in one commit — and
"Tuesday" is genuinely how a person talks about a meal plan.

A row is (week_start, day_of_week). Moving between days changes the
weekday; moving between weeks changes the week.

Existing rows were backfilled to the week the migration ran, because the
old schema recorded no date at all. That is a guess, and the only one
available.

No uniqueness on (week_start, day_of_week, slot): several meals in one slot
is supported, and `member_ids` exists to say who each is for.

### recipe_library_notes
| Column | Type | Notes |
|---|---|---|
| id | uuid | primary key |
| household_id | uuid | not null; default my_household_id(); references households(id) on delete cascade |
| recipe_slug | text | not null. The library's own slug. **Deliberately not a foreign key** — the recipe library is JSON shipped with the app, not a table |
| is_favourite | boolean | not null; default false |
| note | text | nullable. NULL means no note; '' would read as one written and deleted |
| created_at | timestamptz | not null; default now() |
| updated_at | timestamptz | not null; default now() |

Unique on (household_id, recipe_slug), so favouriting twice cannot make a
second row whose note hides the first. Every write is an upsert on that
pair. Added revision 25.

### planning_notes
| Column | Type | Notes |
|---|---|---|
| id | uuid | primary key |
| household_id | uuid | not null; default my_household_id(); references households(id) on delete cascade |
| title | text | not null |
| body | text | nullable |
| recipe_refs | text[] | not null; default '{}'. Library slugs or meal ids as text — same reasoning as above, so this cannot be a foreign key array |
| occasion_date | date | nullable. "Christmas" has a date; "ideas for when Sam visits" does not |
| created_at | timestamptz | not null; default now() |
| updated_at | timestamptz | not null; default now() |

Free-standing: not tied to a week, so it survives the plan being rebuilt.
Added revision 25.

### pantry_stock

Holds **non-food as well as food** — 3 spare light bulbs is a legitimate row.

| Column | Type | Notes |
|---|---|---|
| food_id | uuid | not null; references foods(id) **on delete restrict** |
| default_location | text | which cupboard. Distinct from `foods.category`: category is *what the thing is*, location is *where it lives*, and non-food needs locations like "bathroom cabinet" and "garage" |
| level_set_at | timestamptz | nullable; when `level` was last set. NOT `updated_at`, which moves on any edit (revision 19) |
| level | text | nullable, no default; check in ('plenty','low','none'). NULL = nothing said, which is not 'none' (revision 18) |
| reorder_at | numeric | nullable, no default; check >= 0. Null = never remind (revision 17) |
| shelf_life_days | int | the ESTIMATE — how long it usually keeps once bought. Used only when `use_by` is null |
| use_by | date | nullable (revision 7). The FACT, read off the label. Never backfilled from restocked + shelf life |
| current_qty | numeric | **nullable — NULL means "amount not recorded"**, which is distinct from 0 ("you have none"). Interpret with `unit` |
| unit | text | not null; check in ('g','ml','item'); default `'g'` |
| last_restocked | date | nullable. When it was actually bought. **Near-expiry is `last_restocked + shelf_life_days`** — never `updated_at`, which moves whenever the row is edited for any reason |

### shopping_list_items
| Column | Type | Notes |
|---|---|---|
| food_id | uuid | not null; references foods(id) **on delete restrict** |
| qty_needed | numeric | **interpret with `unit`** |
| unit | text | not null; check in ('g','ml','item'); default `'g'` |
| source | text | not null; check in ('usual','meal_plan','holiday') |
| status | text | check in ('needed','have','bought'); default 'needed' |
| got_by | uuid | references household_members, on delete set null. Revision 41: who bought it |
| got_at | timestamptz | Revision 41: when it was bought |
| for_member_id | uuid | references household_members, on delete set null. Revision 41: who is getting it when the list is split |

`food_id` stays `not null`: with `foods` now covering everything you buy,
every list item has a real row behind it. A holiday purchase item reaches
the list by creating (or matching) a `foods` row with the right `category` —
"sun cream" is `personal`, not an invented food.

### holidays
| Column | Type | Notes |
|---|---|---|
| title | text | not null |
| start_date | date | not null |
| end_date | date | not null |

### holiday_checklist_items
| Column | Type | Notes |
|---|---|---|
| holiday_id | uuid | not null; references holidays(id) **on delete cascade** |
| title | text | not null |
| status | text | check in ('pending','complete'); default 'pending' |
| kind | text | not null; default 'pack'; check in ('pack','do') (revision 6) — packing list vs things to do there |

### holiday_purchase_items
| Column | Type | Notes |
|---|---|---|
| holiday_id | uuid | not null; references holidays(id) **on delete cascade** |
| title | text | not null |
| status | text | check in ('pending','complete'); default 'pending' |
| send_to_shopping | boolean | default false |

### user_settings
| Column | Type | Notes |
|---|---|---|
| user_id | uuid | **unique** — one settings row per user (adds `unique` to the universal definition) |
| theme | text | default 'default' |
| contrast_mode | text | default 'standard' |
| brightness_pref | text | default 'standard' |
| density | text | not null; check in ('comfortable','compact'); default 'comfortable' (revision 15) |
| text_size | text | not null; check in ('standard','large','largest'); default 'standard' (revision 33) |
| rotation_mode | boolean | not null default false. True = stop offering suggestions (revision 22) |
| focus_areas | text[] | not null default '{}'. Empty = show everything (revision 20) |
| onboarded_at | timestamptz | nullable, no default. Null = not yet (revision 16) |
| weight_unit_display | text | check in ('stone_lb','kg'); default 'stone_lb' |
| notification_prefs | jsonb | default '{}'::jsonb — every notification type off by default (principle 8) |
| show_nutrition | boolean | not null default true. Revision 25, migration 026: whether nutrition shows on Today. Documented here 28 Nov 2026 |
| nutrition_targets | jsonb | revision 25, migration 026: daily targets for the nutrition bars. Documented here 28 Nov 2026 |

App **upserts** this single row, keyed on the unique `user_id`. Settings
apply immediately, no save step (principle 7).

### households
| Column | Type | Notes |
|---|---|---|
| name | text | not null, default 'My household' |
| share_style | text | not null default 'board'; check in ('board','own','turns'). Revision 40: how the household shares jobs |

No `user_id`. Membership is what grants access, and it lives in
`household_members`. Access policy keys on `id in (select
my_household_ids())` rather than on the universal owner pattern.

### household_members
| Column | Type | Notes |
|---|---|---|
| household_id | uuid | not null, references households, on delete cascade |
| user_id | uuid | **nullable**, references auth.users, on delete cascade — a member does not need a sign-in |
| display_name | text | not null |
| role | text | not null, check in ('owner','adult','child'); default 'adult' |
| portion_factor | numeric | not null default 1.0; check > 0 and <= 3 |
| dietary_tags | text[] | not null default '{}' |

`unique (household_id, user_id)`.

**`household_id` is passed explicitly on insert here**, and only here. This
row *defines* membership rather than depending on it, so the column
deliberately carries no `my_household_id()` default — a default would be
circular. Everywhere else the standing rule holds: inserts pass nothing.

`portion_factor` scales the shopping list, never a nutrition target.
Members with `role = 'child'` are not offered macro targets at all
(Phase 20).

### household_invites
| Column | Type | Notes |
|---|---|---|
| household_id | uuid | not null, default my_household_id(), on delete cascade |
| created_by | uuid | not null, default auth.uid() |
| code | text | not null, **unique**; check length 6–12 |
| expires_at | timestamptz | not null, default now() + 7 days |
| redeemed_at | timestamptz | nullable; non-null means used |
| redeemed_by | uuid | nullable, references auth.users |

Redemption is **not** a direct insert. It goes through
`redeem_household_invite(text)`, SECURITY DEFINER with a pinned
`search_path`, which returns a reason string and never the row.

### household_links
| Column | Type | Notes |
|---|---|---|
| home_id | uuid | not null, references households, on delete cascade; the home that invited |
| linked_id | uuid | not null, references households, on delete cascade; the linked home. Unique with home_id; never equal to it |
| home_name | text | not null, default 'Home'; check length 1–60. The inviting home's name when linked |
| linked_name | text | not null, default 'Linked home'; check length 1–60. What the inviting home calls them ("Sam") |
| where_words | text | nullable; check length ≤ 40 ("Bristol, university") |
| share_recipes | boolean | not null, default true; home side |
| send_meals | boolean | not null, default true; home side |
| back_recipes | boolean | not null, default false; linked side |

RLS: select and delete when either home is mine. No insert or update
policy: `redeem_link_invite` makes a link, `set_link_sharing` changes it.

### household_link_invites
| Column | Type | Notes |
|---|---|---|
| home_id | uuid | not null, default my_household_id(), on delete cascade |
| created_by | uuid | not null, default auth.uid() |
| code | text | not null, **unique**; check length 6–12 |
| from_name | text | not null, default 'Someone'; check length 1–60 |
| linked_name | text | not null; check length 1–60 |
| where_words | text | nullable; check length ≤ 40 |
| share_recipes | boolean | not null, default true |
| send_meals | boolean | not null, default true |
| expires_at | timestamptz | not null, default now() + 7 days |
| redeemed_at | timestamptz | nullable; non-null means used |
| redeemed_by | uuid | nullable, references auth.users |

RLS: the inviting home only (all). Read by others only through
`peek_link_invite` and `redeem_link_invite`.

### sent_meals
| Column | Type | Notes |
|---|---|---|
| link_id | uuid | not null, references household_links, on delete cascade |
| from_household | uuid | not null, default my_household_id(), on delete cascade |
| to_household | uuid | not null, references households, on delete cascade |
| sent_by | uuid | not null, default auth.uid() |
| meal_id | uuid | not null, references meals, on delete cascade; the sender's recipe |
| meal_name | text | not null; check length 1–200; kept so the card reads without the recipe |
| from_name | text | not null, default 'Home'; check length 1–60 |
| note | text | nullable; check length ≤ 300 |
| status | text | not null, default 'new'; check new/planned/saved/dismissed |
| copied_meal_id | uuid | nullable, references meals, on delete set null; the receiver's copy |

RLS: both homes read; the sender inserts on a live link with send_meals on
and deletes; the receiver updates.

### my_menus
| Column | Type | Notes |
|---|---|---|
| household_id | uuid | not null, default my_household_id(), on delete cascade |
| name | text | not null; check length 1–80 |
| serves | smallint | not null, default 4; check 1–24 |
| courses | jsonb | not null, default '[]'; an array of at most 6 (revision 47) |
| from_menu | text | nullable; "occasion:slug" of the ready-made menu it started from |

RLS: household access only.

### meal_steps
| Column | Type | Notes |
|---|---|---|
| household_id | uuid | not null, default my_household_id() (revision 8 pattern) |
| meal_id | uuid | not null, references meals, **on delete cascade** |
| step_number | int | not null; contiguous from 1, renumbered in code, **not** unique-constrained |
| instruction | text | not null; check length 1–300 |
| note | text | nullable — why, what it looks like, what to do if wrong. Kept out of the instruction |
| duration_min | int | nullable; check 1–1440. Drives the timer button |
| step_group | text | nullable — 'Prep', 'Sauce', 'To serve' |
| while_waiting | boolean | not null default false — rule 2, no "meanwhile" |
| how | text | nullable; check length 1–400 (revision 43). Full detail: how to do it |
| look_for | text | nullable; check length 1–400 (revision 43). What success looks like |
| technique | text | nullable; check length 1–60 (revision 43). Slug in `data/techniques.json` |
| about_min | int | nullable; check 1–240 (revision 43). Rough hands-on minutes, no timer |

Style is canonical in `RECIPE_STEP_STYLE.md` and applies to every recipe in
the app, seeded or typed.

### shop_favourites
| Column | Type | Notes |
|---|---|---|
| household_id | uuid | not null, default my_household_id() |
| food_id | uuid | not null, references foods, on delete cascade; unique with household_id |
| every | text | nullable; check in ('week','fortnight','month'). Empty = favourite only |
| qty | numeric | nullable; check > 0 and ≤ 9999. How many a regular adds |
| unit | text | not null default 'item' |
| last_added_on | date | nullable; when a regular last went on the list |

Revision 29.

### week_shapes
| Column | Type | Notes |
|---|---|---|
| household_id | uuid | not null, default my_household_id(); unique |
| rules | jsonb | not null default '{}'. Week Shaper rules; anything missing reads as its default |
| events | jsonb | not null default '{}'. `{"YYYY-MM-DD": ["match","gym","busy","guests"]}`; older than 14 days dropped on save |

Revision 30.

### ai_imports
| Column | Type | Notes |
|---|---|---|
| household_id | uuid | not null, references households, on delete cascade |
| user_id | uuid | nullable, references auth.users, on delete set null |
| kind | text | not null; check in ('photo','text') |
| outcome | text | not null default 'read'; 'read', 'not-a-recipe' or 'unreadable' |

Revision 31. **Select-only** for members; written by the Edge Function only.
Index on `(household_id, created_at)` for the monthly count.

### upkeep_jobs
| Column | Type | Notes |
|---|---|---|
| household_id | uuid | not null, default my_household_id() |
| template_id | text | nullable; the shipped template it came from (`data/upkeep/templates.json`). Not a foreign key |
| title | text | not null; 1–120 characters |
| room | text | not null default 'whole_house'; check 1–40 characters (revision 42). A built-in room ('kitchen','bathroom','bedrooms','living','utility','hall','outside','whole_house','pets') or one you named ('r-…') |
| tier | text | not null default 'comfort'; check in ('hygiene','comfort','tidy') |
| minutes | int | not null default 10; check 1–240 |
| energy | text | not null default 'low'; check in ('low','steady','full') |
| body_demand | text | not null default 'gentle'; check in ('gentle','demanding'). Demanding = kneeling, stretching, lifting or ladders |
| interval_days | int | not null default 7; check 1–730. Rolling jobs come round this long after they were last done |
| slack_days | int | not null default 2; check 0–30. How long it can slip before it matters |
| schedule_mode | text | not null default 'rolling'; check in ('rolling','fixed') |
| weekdays | smallint[] | not null default '{}'. Fixed jobs: 0 = Monday … 6 = Sunday |
| months | smallint[] | not null default '{}'. Empty = all year. Otherwise only comes round in these months (1–12): mowing, weeding |
| job_kind | text | not null default 'do'; check in ('do','book'). Book jobs end in "Ring to book", not steps |
| help_ok | boolean | not null default false. Shows "Or get someone in" |
| steps | jsonb | not null default '[]'. `[{"text","done_when"}]`, at most 8; each text ≤20 words (checked in `data/upkeep.js`) |
| quick | jsonb | nullable. The smaller or gentler version: `{"title","minutes","energy","body_demand","steps"}` |
| supplies | text[] | not null default '{}'. Names for "Running low" |
| due_on | date | nullable. A one-off date: a seasonal job's Saturday, a booking |
| archived | boolean | not null default false. Stopped, not deleted |
| assignee_member_id | uuid | nullable, references household_members, on delete set null (Hearth) |
| month_week | smallint | nullable; check 1–5. Which week of the month a monthly job comes round (5 = last). With `weekdays`, that day in that week (revision 34) |
| turn_member_ids | uuid[] | not null default '{}'. Revision 40: who a job takes turns between (the 'turns' style) |
| max_days | smallint | nullable; check 1–730 and > interval_days. Revision 44: the top of a "roughly every" range |

Revision 32. Index on `household_id`.

### upkeep_done
| Column | Type | Notes |
|---|---|---|
| household_id | uuid | not null, default my_household_id() |
| job_id | uuid | not null, references upkeep_jobs, **on delete cascade** |
| on_date | date | not null |
| kind | text | not null default 'full'; check in ('full','part','setup','guess') |
| done_by | uuid | references household_members, on delete set null. Revision 40: who ticked it |
| done_at | timestamptz | Revision 40: when it was ticked |

Revision 32. **`unique (job_id, on_date)`**: a part then the rest on the same
day upgrades the row to `full`; a double tap or an offline replay is
harmless. Index on `(household_id, on_date)`.

### plan_lists
| Column | Type | Notes |
|---|---|---|
| household_id | uuid | not null, default my_household_id() |
| title | text | not null; 1–80 characters |
| kind | text | not null default 'food'; check in ('food','things'). Things lists (presents, packing) are for a later revision |
| occasion_date | date | nullable. "Christmas" has a date; "Dinners to have soon" does not |
| archived | boolean | not null default false. Put away, not deleted |
| visibility | text | not null default 'household'; check in ('household','private','hidden'). Who can see it (revision 37) |
| hidden_from | uuid[] | not null default '{}'. household_members ids it is hidden from, when visibility is 'hidden' (revision 37) |

Revision 35. Index on `household_id`.

### plan_list_items
| Column | Type | Notes |
|---|---|---|
| household_id | uuid | not null, default my_household_id() |
| list_id | uuid | not null, references plan_lists, **on delete cascade** |
| name | text | not null; 1–120 characters |
| meal_id | uuid | nullable, references meals, on delete set null. Its recipe, or the idea it went on the plan as |
| library_slug | text | nullable. A library recipe not yet in your meals. Not a foreign key (the library is JSON) |
| group_name | text | nullable; 1–60 characters. Things in a group can go on a day together |
| position | int | not null default 0. Order written |
| placed_entry_id | uuid | nullable, references weekly_meal_plan, **on delete set null**. The day it is on |
| placed_on | date | nullable. That day's date, for showing without reading the plan |
| placed_slot | text | nullable; check in ('breakfast','lunch','dinner','snack') |
| removed | boolean | not null default false. Taken off the list, not deleted, so an offline replay cannot bring it back |
| kept | text | nullable; check in ('fridge','freezer'). Set = cooked, not eaten yet (revision 36) |
| portions | smallint | nullable; check 1–20 (revision 36) |
| use_by | date | nullable. When to eat it by (revision 36) |
| done | boolean | not null default false. Ticked off, on a things list (revision 37) |

Revision 35. Indexes on `list_id` and `household_id`.

### prep_done
| Column | Type | Notes |
|---|---|---|
| household_id | uuid | not null, default my_household_id() |
| job_key | text | not null; 1–200 characters. The job's key from lib/prepAhead.js |
| on_date | date | not null. When it was ticked |

Revision 37. `unique (household_id, job_key)`.

### shop_trips
| Column | Type | Notes |
|---|---|---|
| household_id | uuid | not null, default my_household_id() |
| position | smallint | not null; check between 0 and 3 (revision 48; was 0 or 1). The shopping day, soonest first |
| on_date | date | not null |
| label | text | not null; 1–40 characters. "Shop" since 15 Dec 2026 (the date is the name) |
| shopper_member_id | uuid | nullable, references household_members, on delete set null. Who is doing it (revision 38) |

Revision 37. `unique (household_id, position)`.

### shop_trip_moves
| Column | Type | Notes |
|---|---|---|
| household_id | uuid | not null, default my_household_id() |
| food_id | uuid | not null, references foods, on delete cascade |
| trip | smallint | not null; check between 0 and 3 (revision 48; was 0 or 1). Moved by hand to this shopping day |

Revision 37. `unique (household_id, food_id)`.

### upkeep_moves
| Column | Type | Notes |
|---|---|---|
| household_id | uuid | not null, default my_household_id() |
| job_id | uuid | not null, references upkeep_jobs, on delete cascade |
| from_date | date | not null. The day it was on |
| to_date | date | not null. The day it is on now |

Revision 39. `unique (household_id, job_id)`.

### upkeep_home
| Column | Type | Notes |
|---|---|---|
| household_id | uuid | primary key, default my_household_id(), references households |
| updated_at | timestamptz | not null default now() |
| rooms | jsonb | not null default '{}'. A built-in room renamed or removed: `{"utility": {"hidden": true}, "outside": {"name": "Garden"}}` |
| custom_rooms | jsonb | not null default '[]'. Rooms you added: `[{"key": "r-1a2b3c4d", "name": "Snug"}]` |
| pets | text[] | not null default '{}'. Who lives with you: dog, cat, guinea_pig, rabbit, fish, other |

Revision 42. One row per household.

### household_entitlements
| Column | Type | Notes |
|---|---|---|
| household_id | uuid | primary key, references households, on delete cascade |
| plan | text | not null default 'free'; check in ('free','hearth') |
| hearth_until | timestamptz | nullable; empty = no end date |
| updated_at | timestamptz | not null default now() |

Revision 28. **Select-only** for members (one policy, `for select`); no
insert, update or delete policy. Only the database owner changes a tier.

---

## 4. Row-level security

**Two patterns since revision 8.** Which one a table uses is not a
judgement call — see the lists in §0f.

**Household-scoped (13 tables):**

```sql
alter table <table_name> enable row level security;

create policy "household access only"
on <table_name>
for all
using (household_id in (select my_household_ids()))
with check (household_id in (select my_household_ids()));
```

**Person-scoped (5 tables), plus `households` and `household_members`
which key on their own id:**

```sql
create policy "owner access only"
on <table_name>
for all
using (auth.uid() = user_id)
with check (auth.uid() = user_id);
```

20 tables → 20 policies. **Never `WITH CHECK (true)`.**

---

## 5. updated_at trigger

One shared function, one trigger per table (full DDL in §6):

```sql
create or replace function set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger trg_set_updated_at
before update on <table_name>
for each row execute function set_updated_at();
```

---

## 6. Full DDL (paste target for Phase 1)

Run in order in the Supabase SQL editor.

```sql
-- 1. tables ---------------------------------------------------------------

create table exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  name text not null,
  side text check (side in ('left','right','both')),
  target_reps int,
  target_sets int,
  instructions text,
  youtube_search_query text,
  body_region text,
  source text check (source in ('physio','suggested')) not null,
  clearance_status text check (clearance_status in ('cleared','pending_confirmation')) not null default 'pending_confirmation'
);

create table exercise_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  exercise_id uuid not null references exercises(id) on delete cascade,
  log_date date not null,
  completed boolean default false,
  notes text
);

create table chore_projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  title text not null,
  colour text not null,
  sort_order int default 0
);

create table chore_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  project_id uuid not null references chore_projects(id) on delete restrict,
  title text not null,
  details text,
  is_repeatable boolean default false,
  recurrence_rule text,
  status text check (status in ('pending','complete')) default 'pending',
  completed_at timestamptz
);

create table calendar_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  event_type text check (event_type in ('chore','holiday','work_location','custom')) not null,
  source_id uuid,
  title text not null,
  start_date date not null,
  recurrence_rule text,
  location_label text
);

create table weight_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  log_date date not null,
  weight_kg numeric not null,
  target_weight_kg numeric,
  target_date date
);

create table water_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  log_date date not null,
  ml_logged int not null
);

create table foods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  name text not null,
  barcode text,
  calories_per_100g numeric,
  protein_g numeric,
  fat_g numeric,
  carbs_g numeric,
  category text not null default 'food_ambient'
    check (category in ('food_fresh','food_frozen','food_ambient','drink',
                        'household','personal','home','pet','other')),
  source text check (source in ('manual','openfoodfacts')) default 'manual'
);

create table meals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  name text not null,
  default_serves int not null default 4
);

create table meal_ingredients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  meal_id uuid not null references meals(id) on delete cascade,
  food_id uuid not null references foods(id) on delete restrict,
  quantity_g numeric not null
);

create table weekly_meal_plan (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  meal_id uuid not null references meals(id) on delete restrict,
  day_of_week text not null check (day_of_week in ('mon','tue','wed','thu','fri','sat','sun')),
  slot text check (slot in ('breakfast','lunch','dinner','snack')) not null,
  serves_override int
);

create table pantry_stock (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  food_id uuid not null references foods(id) on delete restrict,
  default_location text,
  shelf_life_days int,
  current_qty numeric default 0,
  unit text not null default 'g' check (unit in ('g','ml','item')),
  last_restocked date
);

create table shopping_list_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  food_id uuid not null references foods(id) on delete restrict,
  qty_needed numeric,
  unit text not null default 'g' check (unit in ('g','ml','item')),
  source text check (source in ('usual','meal_plan','holiday')) not null,
  status text check (status in ('needed','have','bought')) default 'needed'
);

create table holidays (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  title text not null,
  start_date date not null,
  end_date date not null
);

create table holiday_checklist_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  holiday_id uuid not null references holidays(id) on delete cascade,
  title text not null,
  status text check (status in ('pending','complete')) default 'pending'
);

create table holiday_purchase_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  holiday_id uuid not null references holidays(id) on delete cascade,
  title text not null,
  status text check (status in ('pending','complete')) default 'pending',
  send_to_shopping boolean default false
);

create table user_settings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  theme text default 'default',
  contrast_mode text default 'standard',
  brightness_pref text default 'standard',
  weight_unit_display text check (weight_unit_display in ('stone_lb','kg')) default 'stone_lb',
  notification_prefs jsonb default '{}'::jsonb
);

-- 2. updated_at trigger ---------------------------------------------------

create or replace function set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger trg_set_updated_at before update on exercises               for each row execute function set_updated_at();
create trigger trg_set_updated_at before update on exercise_logs           for each row execute function set_updated_at();
create trigger trg_set_updated_at before update on chore_projects          for each row execute function set_updated_at();
create trigger trg_set_updated_at before update on chore_tasks             for each row execute function set_updated_at();
create trigger trg_set_updated_at before update on calendar_events         for each row execute function set_updated_at();
create trigger trg_set_updated_at before update on weight_logs             for each row execute function set_updated_at();
create trigger trg_set_updated_at before update on water_logs              for each row execute function set_updated_at();
create trigger trg_set_updated_at before update on foods                   for each row execute function set_updated_at();
create trigger trg_set_updated_at before update on meals                   for each row execute function set_updated_at();
create trigger trg_set_updated_at before update on meal_ingredients        for each row execute function set_updated_at();
create trigger trg_set_updated_at before update on weekly_meal_plan        for each row execute function set_updated_at();
create trigger trg_set_updated_at before update on pantry_stock            for each row execute function set_updated_at();
create trigger trg_set_updated_at before update on shopping_list_items     for each row execute function set_updated_at();
create trigger trg_set_updated_at before update on holidays                for each row execute function set_updated_at();
create trigger trg_set_updated_at before update on holiday_checklist_items for each row execute function set_updated_at();
create trigger trg_set_updated_at before update on holiday_purchase_items  for each row execute function set_updated_at();
create trigger trg_set_updated_at before update on user_settings           for each row execute function set_updated_at();
```

RLS statements (§4) are run separately in Phase 1, once per table.

---

## 7. Changes from Phase 1 SQL v1

1. **Table count corrected to 17** (v1 said 16 twice, listed 17).
2. **`default auth.uid()` on every `user_id`** — simpler, safer inserts.
3. **`created_at` on every table** (was inconsistent).
4. **`updated_at` on every table + `set_updated_at` trigger** — offline
   sync conflict resolution, baked in from Phase 1.
5. **Explicit `on delete` on every FK** per §2.
6. **`weekly_meal_plan.day_of_week` check constraint** (was free text).

No columns removed or renamed.

---

## 8. Canonical units (never store display units)

- Weight in **kg** (`weight_kg`); stone/lb is display only.
- Water in **millilitres** (`ml_logged`).
- Food macros per **100 g**.

Everything shown differently is converted at render time from these
canonical values, driven by `user_settings`. Nothing display-formatted is
written back.
