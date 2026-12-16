# Migrations applied to the live database

<!-- Docs/Current/MIGRATIONS_APPLIED.md — 28 Nov 2026 v8 -->

## Why this file exists

Device test, 5 Sep 2026. The Pantry screen failed to load on every visit:

```
42703 — column pantry_stock.reorder_at does not exist
```

Migrations 017 and 018 were written, reviewed, committed — and never run
against the live database. 019 **was** run, so this was not a stalled
sequence that stopped at a point. Two files were skipped, and there was no
place where that fact could be noticed.

The code had been selecting those columns since Phase 25. Postgres rejects
the whole SELECT on the first missing column, so one absent column took out
an entire screen for weeks.

Twelve gates passed the whole time. They check the code against
`schema.md`, and `schema.md` was correct. **Nothing checked `schema.md`
against the database**, and nothing can — the gates have no network and no
credentials, by design.

So the check is this file. A migration that exists in the repo and is not
recorded here fails the platform gate. That does not prove it ran; it
proves somebody looked and said so, which is the most a repo can honestly
assert about a database it cannot see.

## How to use it

1. Run the migration in the Supabase SQL editor. **Confirm the project is
   "Home OS"** — the account has a second, unrelated project.
2. Run its `_VERIFY.sql`. Do not trust "Success. No rows returned": that
   message appears even when everything rolled back on disconnect.
3. Only once verified, add the row below and commit.

Status values are deliberately blunt:

- **applied** — run and verified against the live database.
- **NOT APPLIED** — known to be missing.
- **unverified** — believed run, never confirmed with its VERIFY query.

`unverified` is not a soft pass. It is the state that produced this file.

## Ledger

| Migration | Status | Verified on | Note |
|---|---|---|---|
| 003_shopping_revision | applied | 28 Nov 2026 | verified 28 Nov 2026 by ALL_MIGRATIONS_VERIFY.sql against "Home OS": every marker present. predates this ledger |
| 004_recipe_units | applied | 28 Nov 2026 | verified 28 Nov 2026 by ALL_MIGRATIONS_VERIFY.sql against "Home OS": every marker present. predates this ledger |
| 005_occurrences_and_classification | applied | 28 Nov 2026 | verified 28 Nov 2026 by ALL_MIGRATIONS_VERIFY.sql against "Home OS": every marker present. predates this ledger |
| 006_holiday_todo_items | applied | 28 Nov 2026 | verified 28 Nov 2026 by ALL_MIGRATIONS_VERIFY.sql against "Home OS": every marker present. predates this ledger |
| 006_recipes (household library, run from another chat) | applied | 13 Sep 2026 | **not in the repo until 4 Oct.** meals: method, prep_minutes, cook_minutes, source; meal_ingredients: display_text NOT NULL, sort_order NOT NULL default 0, component_meal_id, food_id and quantity_g made nullable. Confirmed live by the error "null value in column display_text … violates not-null constraint" (4 Oct). The app now sends display_text and sort_order on every insert |
| 007_pantry_use_by | applied | 28 Nov 2026 | verified 28 Nov 2026 by ALL_MIGRATIONS_VERIFY.sql against "Home OS": every marker present. predates this ledger |
| 008_household_foundation | applied | 28 Nov 2026 | verified 28 Nov 2026 by ALL_MIGRATIONS_VERIFY.sql against "Home OS": every marker present. predates this ledger |
| 009_pack_labels | applied | 28 Nov 2026 | verified 28 Nov 2026 by ALL_MIGRATIONS_VERIFY.sql against "Home OS": every marker present. predates this ledger |
| 010_reference_source | applied | 28 Nov 2026 | verified 28 Nov 2026 by ALL_MIGRATIONS_VERIFY.sql against "Home OS": every marker present. predates this ledger |
| 011_meal_steps | applied | 28 Nov 2026 | verified 28 Nov 2026 by ALL_MIGRATIONS_VERIFY.sql against "Home OS": every marker present. predates this ledger |
| 012_ingredient_options | applied | 28 Nov 2026 | verified 28 Nov 2026 by ALL_MIGRATIONS_VERIFY.sql against "Home OS": every marker present. predates this ledger |
| 013_plan_members | applied | 28 Nov 2026 | verified 28 Nov 2026 by ALL_MIGRATIONS_VERIFY.sql against "Home OS": every marker present. predates this ledger |
| 014_recipe_library | applied | 28 Nov 2026 | verified 28 Nov 2026 by ALL_MIGRATIONS_VERIFY.sql against "Home OS": every marker present. predates this ledger |
| 015_density | applied | 28 Nov 2026 | verified 28 Nov 2026 by ALL_MIGRATIONS_VERIFY.sql against "Home OS": every marker present. predates this ledger |
| 016_onboarding | applied | 28 Nov 2026 | **had never run.** ALL_MIGRATIONS_VERIFY.sql found user_settings.onboarded_at missing. Re-run (the same idempotent ALTER) against "Home OS" on 28 Nov 2026, then the full check returned no failures. Until then every settings save sent a column the database did not have |
| 017_reorder_points | applied | 6 Sep 2026 | was missing; repaired by 023 and confirmed by query |
| 018_pantry_level | applied | 6 Sep 2026 | repaired by 023 and confirmed by query |
| 019_household_invites | applied | 6 Sep 2026 | invites work on device; its `level_set_at` column confirmed present, though 023 would also have added it |
| 020_focus_areas | applied | 28 Nov 2026 | verified 28 Nov 2026 by ALL_MIGRATIONS_VERIFY.sql against "Home OS": every marker present |
| 021_prices | applied | 28 Nov 2026 | verified 28 Nov 2026 by ALL_MIGRATIONS_VERIFY.sql against "Home OS": every marker present |
| 022_rotation_mode | applied | 28 Nov 2026 | verified 28 Nov 2026 by ALL_MIGRATIONS_VERIFY.sql against "Home OS": every marker present |
| 023_repair_pantry_columns | applied | 6 Sep 2026 | run against "Home OS"; VERIFY returned all three columns |
| 024_plan_weeks | applied | 8 Sep 2026 | week_start present and NOT NULL, Monday constraint on, index created; 6 existing meals backfilled to Monday 2026-09-07 |
| 025_recipe_notes | applied | 8 Sep 2026 | both tables, both indexes, RLS true on both, policies present |
| 026_kitchen_rebuild | applied | 27 Nov 2026 | run against "Home OS"; VERIFY: nine checks PASS (drink slot on plan and meals, foods.fibre_g, show_nutrition, nutrition_targets, is_leftover, meals.course, foods.shelf, eaten_at). Leftovers and courses switch on by themselves |
| 027_recipe_source | applied | 24 Nov 2026 | run against "Home OS"; VERIFY returned three PASS rows: meals.source_url, source_url check, unique per household |
| 028_hearth | applied | 27 Nov 2026 | run against "Home OS"; VERIFY: table exists, row level security on, read-only for members all PASS; every household then set to Hearth with an upsert, so the fourth check holds |
| 029_shop_favourites | applied | 27 Nov 2026 | run against "Home OS"; VERIFY: table exists, row level security on, one food once per household — three PASS |
| 030_week_shapes | APPLIED | 28 Nov 2026 | verified: table present, row level security on. written 27 Nov 2026 (Phase 37): Week Shaper rules and events, one row per household. Until it runs, the app keeps both on the phone |
| 031_ai_imports | APPLIED | 28 Nov 2026 | verified: table present (run together with 030 in one script). written 28 Nov 2026 (Phase 45): one row per AI import, for the Hearth fair-use limit. Until it runs, the ai-import-recipe function answers "unavailable" and makes no AI call |
| 032_upkeep | APPLIED | 28 Nov 2026 | run against "Home OS" (screenshot 19:48): "Success. No rows returned", then VERIFY: six PASS (both tables, row level security on both, one record per job per day, done rows go with their job, kinds limited to full/part/setup/guess). Upkeep now mirrors the phone to the household |
| 033_text_size | APPLIED | 28 Nov 2026 | run against "Home OS" (screenshot 21:52): "Success. No rows returned", then VERIFY: two PASS (column exists; limited to standard, large, largest) |
| 034_upkeep_month_week | APPLIED | 29 Nov 2026 | run against "Home OS" (screenshot 14:20), then VERIFY: two PASS (column exists; limited to 1 to 5). Which week of the month now syncs to the household |
| 035_plan_lists | APPLIED | 30 Nov 2026 | run against "Home OS" (screenshot 10:02), then VERIFY (10:20): five PASS. Lists sync to the household |
| 036_cooked_portions | APPLIED | 30 Nov 2026 | run against "Home OS" (screenshot 10:21), then VERIFY (10:22): three PASS. Cooked food in the pool syncs |
| 037_household_lists | APPLIED | 30 Nov 2026 | run against "Home OS" (screenshot 11:58), then VERIFY (11:59): five PASS. Who sees a list is enforced by the database; ticks and trips are the household's |
| 038_claim_jobs | APPLIED | 30 Nov 2026 | run against "Home OS" (screenshot 12:24), then VERIFY (12:25): two PASS. Claims are the household's |
| 039_upkeep_moves | APPLIED | 30 Nov 2026 | verified from Graeme's screenshots (recorded with 040) |
| 040_sharing | APPLIED | 30 Nov 2026 | verified from Graeme's screenshot: all five checks PASS |
| 041_shopping_together | APPLIED | 30 Nov 2026 | verified from Graeme's screenshot: all three checks PASS |
| 042_your_home | APPLIED | 1 Dec 2026 | run against "Home OS" (screenshot 10:53), then VERIFY (10:53): four PASS. Rooms and pets sync to the household |
| 043_recipe_detail | APPLIED | 1 Dec 2026 | run against "Home OS", then VERIFY (screenshot 14:42): three PASS. Saved recipes now keep how, look_for, technique, about_min and ingredient prep |
| 044_upkeep_pace | APPLIED | 1 Dec 2026 | run against "Home OS" (screenshot 22:28), then VERIFY (22:28): two PASS. Ranges like "Every 5–7 days" now sync to the household |
| 045_event_shopping | APPLIED | 4 Dec 2026 | run against "Home OS", then VERIFY (screenshot 10:39): two PASS. Event lists' shopping days sync to the household |
| 046_linked_homes | APPLIED | 5 Dec 2026 | run against "Home OS" (screenshot 07:01, success), then VERIFY (07:05): nine PASS. Linked homes, sent meals and linked recipes now sync |
| 047_my_menus | APPLIED | 5 Dec 2026 | run against "Home OS", then VERIFY (screenshot 07:34): four PASS. Your own menus sync to the household; phone copies move up on next open |
| 048_shopping_days | APPLIED | 16 Dec 2026 | run against "Home OS" (screenshot 06:11): Success. VERIFY v1 failed on shop_trips only because Postgres quotes "position"; the corrected check (screenshot 06:12) shows CHECK ((("position" >= 0) AND ("position" <= 3))): PASS, and shop_trip_moves PASS. The household shares up to four shopping days |

## The honest caveat

Most rows say `unverified`, and that is the true state of knowledge rather
than an oversight. Marking them `applied` because the app mostly works
would be inventing evidence — exactly the assumption that hid this bug.

They will turn into `applied` or `NOT APPLIED` as each one is actually
checked. A screen that works is weak evidence: it only exercises the
columns it happens to select.

## Verified, 8 Sep 2026 — revision 25

```
recipe_library_notes table   1
planning_notes table         1
recipe notes unique index    1
planning notes index         1
recipe notes RLS on          true
planning notes RLS on        true
recipe notes policy          1
planning notes policy        1
```

The two RLS rows are the ones that mattered. Without them the tables exist,
the app works perfectly, and every household reads every other household's
notes — a failure that never announces itself.

## Verified, 8 Sep 2026 — revision 24

```
not null           NO
monday constraint  1
week index         1

week_start   day_number  meals
2026-09-07   1           6
```

Every check queried rather than assumed. Note the shape of the verify that
worked: the Supabase editor shows only the LAST statement's result, so a
file of four separate SELECTs reports three of them invisibly. Rolling them
into one UNION is what actually proved anything.

## Resolved, 6 Sep 2026

023 was run against the "Home OS" project and verified:

```
level_set_at
reorder_at
level
```

Three rows. The pantry query can now succeed. 017 and 018 are marked
applied on the strength of that query rather than on the strength of the
app appearing to work — which is the distinction this whole file exists
to hold on to.

## Everything checked, 28 Nov 2026

`ALL_MIGRATIONS_VERIFY.sql` was run against "Home OS": one row per migration,
001 to 032. Only 016 failed; it was re-run, and the failures-only check then
returned no rows. Every row above is now applied and verified.

From now on, `SCHEMA_VERIFY.sql` (generated from schema.md and every
migration by `scripts/schema_verify.mjs`, kept current by gate 23) checks
every documented table and column against the live database in one paste.
Run it after any migration.

## Edge Functions deployed

Same rule as migrations: a function in `supabase/functions/` that is not
recorded here has not been shown to be live.

| Function | Status | Date | Notes |
|---|---|---|---|
| import-recipe | deployed | 24 Nov 2026 | v2 pasted and deployed from the dashboard; Code tab line 1 confirmed v2. "Verify JWT with legacy secret" OFF (v2 checks sign-in itself, publishable keys) |
| ai-import-recipe | NOT DEPLOYED | — | written 28 Nov 2026 (Phase 45). Needs the ANTHROPIC_API_KEY secret, migration 031, and "Verify JWT with legacy secret" OFF |
