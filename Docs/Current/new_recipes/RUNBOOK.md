# Home-OS: New Recipes — Runbook
10 Dec 2026 v1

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
python3 scripts/new_recipes.py next 20
```
Write the next 20, in order. If none are left, see step 7.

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
