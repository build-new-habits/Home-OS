# Home-OS: New Recipes — Runbook
11 Dec 2026 v3

v3: 40 recipes a run, every 2 hours (Graeme, 11 Dec 2026: "40 recipes every 2 hours sounds amazing"). Graeme also asks for batches in the chat; they claim a new-recipes-run-* branch the same way, so the step-aside check covers them. Traybakes and festive nibbles in bake_make.json now reach Cakes and Festive nibbles (scripts/build_recipe_tags.mjs).

v2: the method rules, allergen and safety notes written out in full (Graeme: "the correct recipe rewrite rules"), and the photo list.

How one batch of NEW library recipes is written: Healthy meals, Bake &
make, lunch boxes, sport and under-300 kcal. Written for the scheduled runs,
which start with no memory of the chat that set them up. Follow it exactly.

Graeme, 10 Dec 2026: "We need a full and impressive library." Graeme's
standing permission: merge every pull request this work produces into
`main` without asking, once every gate is green.

**The standard is `Docs/Current/RECIPE_STEP_STYLE.md` (v2, "Full detail").
Read all of it first.** Then read five finished examples in
`data/recipe_library/bake_make.json` and `data/recipe_library/healthy.json`
(batch 001, written in the chat). Match their voice, depth and shape.

## 1. Set up
```bash
cd /home/claude && rm -rf repo
# Clone as the scheduled task's prompt says (add_repo, then clone).
cd repo && git config user.name "Claude" && git config user.email "noreply@anthropic.com"
ls /tmp/h/node_modules/jsdom >/dev/null 2>&1 || (mkdir -p /tmp/h && cd /tmp/h && npm init -y >/dev/null && npm install jsdom >/dev/null)
```

## 2. Step aside or claim
List remote branches named `new-recipes-run-*`. One NOT merged into main
(`git merge-base --is-ancestor origin/<branch> origin/main` fails) and under
3 hours old means another run is busy: write nothing and stop. Otherwise
create and push `new-recipes-run-YYYYMMDD-HHMM` (UTC) from origin/main
before writing anything. `recipe-detail-run-*` branches are the method
rewrite: ignore them; it never touches the files written here.

## 3. Pick the batch
```bash
python3 scripts/new_recipes.py next 40
```
Write the next 40, in order (the scheduled task's prompt gives the number). Two halves of 20, each checked with the preview before the next, works well. If none are left, see step 7.

## 4. Write the recipes
Write `/home/claude/work/batch.json`: a JSON list of complete recipes,
each with two extra keys: `"file"` (as the queue says) and `"queue_name"`
(the queue item's name, exactly). Shape: copy a batch 001 recipe.

Every recipe:
- `slug` with the file's prefix: `hl-` healthy.json, `bm-` bake_make.json,
  `lb-` lunchbox.json, `sp-` sport.json. Unique across the library.
- `name` in sentence case, plain. It may differ from the queue name.
- `cuisine` = the file's cuisine ("Healthy", "Bake & make", "Lunch boxes",
  "Sport"). `budget_tier` budget / everyday / special, honestly.
- `default_slot`: breakfast, lunch, dinner or snack. `course` "main" for a
  dinner. `default_serves` 1–12 (a tray of 24 bites serves 12, "Makes 24,
  two each" in `method_note`).
- `dietary_tags` only from vegetarian, vegan, gluten_free, dairy_free,
  nut_free, and only when true (oats are not certified gluten free).
- `"detail": 2`, `prep_minutes`, `cook_minutes`, `wait_minutes` if any,
  `equipment`, ingredients with `prep`, steps to the full standard.
- **Every ingredient `ref` must exist in `data/food_reference.json`.**
  Units: g, ml, item, tsp, tbsp. Never invent a food; pick the nearest
  real one. A new food may be added only through `scripts/world_pantry.py`
  with a cited source (see its header), never by hand.
- `swaps` where useful: vegetarian or vegan versions, nut-free for school.

The method rules (the same as the 3-hourly rewrite, `Docs/Current/recipe_detail/RUNBOOK.md`; the gates check most of them):
- First stage is always **"Get ready"**: oven on, kit out, everything
  weighed, cut, drained and laid out before any heat ("Get ready (the night
  before)" for overnight oats and the like). The Get ready `about_min`
  values add up to no more than `prep_minutes` + 5.
- **Every step has a time**: `duration_min` (a timer: cooking, resting,
  chilling, setting) or `about_min` (rough hands-on minutes). Never both.
  Every timed step **says its time in the instruction** and **has
  `look_for`**: what it looks, sounds or smells like when right, and the
  sign it has gone too far.
- **Every heated step names the heat**: low, medium-low, medium,
  medium-high, high, or the oven temperature as "200C" (the app adds fan
  and gas).
- `instruction` ≤ 20 words, one action, and it must work alone (Simple
  mode shows only that). `how` and `look_for` ≤ 40 words.
- Use each `{{ing:ref}}` token **once**, where the ingredient is first
  handled; afterwards say "the onion". Every ingredient that is cut,
  crushed, drained, softened, zested or juiced has a `prep` note.
- Link a `technique` from `data/techniques.json` where a skill is used
  (sweat-onions, rub-in, cream-butter-sugar, fold, whip-cream, simmer,
  boil-veg, drain-safely, cook-rice, cook-pasta, scramble-eggs, check-chicken…).
  Never invent a slug.
- Spoon measures go in as millilitres (1 tsp = 5 ml, 1 tbsp = 15 ml): the
  nutrition cannot be worked out for some foods in tsp or tbsp.
- No "simply", "just", "obviously", "quickly", "easy", "easily", "merely".
  No "meanwhile": a parallel job is its own step with `while_waiting`.
- **Original wording only.** Never copy phrasing from a book, website or scan.
- **Allergen and safety notes, in the step `note` where the food is first
  handled**, as the rewrite writes them: "Contains peanuts.", "Contains
  tree nuts (almonds).", "Contains milk (butter).", "Contains egg.",
  "Contains wheat (gluten).", "Contains fish.", "Hummus contains sesame
  (tahini).", "Contains soya.", mustard, celery, sulphites in dried fruit,
  shellfish. Also: oats are not certified gluten free unless the pack says
  so; dark chocolate can contain milk; parmesan and some feta use animal
  rennet; honey is not for babies under one; raw or runny egg, cold-smoked
  fish, brie and cured meat in pregnancy; cooked chicken, prawns and rice
  kept cold in a lunch box; caffeine; alcohol units.
- **Food safety**: chicken and turkey to 75C, pork and sausages to 70C,
  fish opaque and flaking; reheated food piping hot; a food-flask lunch
  filled boiling hot.

Photos: `scripts/new_recipes.py add` rebuilds the photo prompt list
(`Docs/Current/PHOTO_PROMPTS.md` and the grids), so every new recipe is on
it straight away. Check that your new names appear there.

What each collection needs (the tags script decides membership, so check):
- **Healthy breakfast / lunch / dinner / snack**: under 450 / 550 / 650 /
  250 kcal a serving AND high protein (≥20% of energy from protein and
  ≥15 g) or high fibre (≥3 g per 100 kcal and ≥5 g).
- **Under 300 kcal**: under 300 kcal a serving, filling, not a garnish.
- **Before sport**: 400–750 kcal, over half the energy from carbohydrate,
  under 30% from fat. Say when to eat it in `method_note` ("2–3 hours
  before"). **After sport**: ≥25 g protein and ≥40 g carbohydrate.
- **Protein bars and bites**: "protein" in the name; whey-protein-powder,
  Greek or protein yoghurt, nut butters or seeds.
- **Lunch boxes**: bag-proof means it survives a school bag: no soup
  (except a food-flask lunch, which says so), no loose leaves, nothing that
  melts or drips. Nut-free versions for school in `swaps`.
- **Grazing boards**: quantities per person, cut and arranged; "board" or
  "platter" in the name.
- **Festive nibbles**: these go in bake_make.json; Christmas, Halloween,
  Bonfire Night or Easter in the name or method note.

## 5. Add, check, read
```bash
python3 scripts/new_recipes.py add /home/claude/work/batch.json
node scripts/build_recipe_tags.mjs --report
JSDOM_MODULES=/tmp/h/node_modules bash Tests/run-all.sh > /tmp/gates.log 2>&1; tail -3 /tmp/gates.log
```
Then print each new recipe's tags (kcal, protein, fibre, collections) from
`data/recipe_tags.json`. A recipe that misses the collection it was written
for is adjusted (amounts, serves) and added again, not left in the wrong
place. Fix until **ALL GATES PASSED**. Never weaken a gate. Never change a
recipe outside the four new files.

Read three of the new recipes start to finish as a cook would.

## 6. Log, commit, PR, merge
Add one line to `Docs/Current/new_recipes/LOG.md`: date and time (UTC),
how many, first and last slug, the "x of y done" figure, and anything left
out and why. Then commit on the run branch ("New recipes: <n> (<first> …
<last>)", ending with the Co-Authored-By line the task prompt gives), push,
open a PR with the REST API and merge it. If main moved and it conflicts,
rebase on origin/main, re-run step 5 and push again.

## 7. Queue empty
Add "Queue empty" to the log, merge that, and turn the scheduled task off
(its prompt names it). The menus that use these recipes are built next, in
the chat (they need a new view).
