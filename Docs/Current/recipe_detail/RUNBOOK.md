# Home-OS: Recipe Detail Rewrite — Runbook
02 Dec 2026 v4

v4: the proxy refuses branch deletes (git push --delete and the REST
API), so finished run branches stay on GitHub. A run branch counts as busy
only if it is NOT yet merged into main and is under 3 hours old. Check with
`git merge-base --is-ancestor origin/<branch> origin/main` (exit 0 = merged,
finished). Try the delete once; if it is refused, carry on and do not retry.

v3: scheduled runs claim the work with a branch named
`recipe-detail-run-YYYYMMDD-HHMM` (UTC) pushed before writing anything. A
run that finds such a branch under 3 hours old steps aside; one older than
3 hours is a dead run, and its branch is deleted. The branch is deleted
after the merge. When the queue is empty, the run turns the scheduled task
off (trig_018fZzMfk9sHgoN7KEiJuhyo). Chat batches use
`recipe-detail-batch-NNN` and `--from-end`, and never block a run.

v2: runs every 3 hours (8 a day). Chat batches take from the back of the
queue (`--from-end`).

How one batch of library recipes is rewritten to the full-detail standard.
Written for the scheduled overnight runs, which start with no memory of the
chat that set them up. Follow it exactly.

**The standard is `Docs/Current/RECIPE_STEP_STYLE.md` (v2, "Full detail").
Read all of it before writing anything.** Then read three finished examples
in `data/recipe_library/christmas.json` (any recipe with `"detail": 2`, e.g.
`chef-hake-salsa-verde-clams`, `lux-aubergine-parmigiana-burrata`,
`xmas-beef-fillet-peppercorn`). Match their voice and depth.

Graeme's permission (1 Dec 2026): merge every pull request this work
produces into `main` without asking.

## 1. Set up
```bash
cd /home/claude && rm -rf repo
TOKEN=$(grep -oE 'github_pat_[A-Za-z0-9_]+|ghp_[A-Za-z0-9]+' /mnt/project/Token | head -1)
# If /mnt/project/Token is missing, read the project doc "Token" with the
# Projects tool (project_read) and take the token from it.
git clone -q https://x-access-token:$TOKEN@github.com/build-new-habits/Home-OS.git repo
cd repo && git config user.name "Claude" && git config user.email "noreply@anthropic.com"
ls /tmp/h/node_modules/jsdom >/dev/null 2>&1 || (mkdir -p /tmp/h && cd /tmp/h && npm init -y >/dev/null && npm install jsdom >/dev/null)
```

## 2. Pick the batch
```bash
node scripts/detail_queue.mjs 25          # the next 25, photos first
python3 scripts/show_recipes.py <slug> ...  # each one, compactly
```
Do the 25 listed, in order. Scheduled runs always take from the **front**
of the queue. A batch done in the chat with Graeme uses
`node scripts/detail_queue.mjs 25 --from-end`, so the two never pick the
same recipes. If the queue is empty, write "Queue empty" in
the log (step 6) and stop.

## 3. Write the rewrites
Write one JSON file, `/home/claude/work/batch.json`, mapping each slug to
`prep_minutes`, `cook_minutes`, optional `wait_minutes`, `equipment`,
`prep` (ingredient ref → how it is prepared) and the full `steps` list.
Format is in the header of `scripts/apply_detail.py`.

Rules that matter most (the gate checks all of them):
- **Never change ingredients or amounts.** Only add `prep` notes.
- First stage is always **"Get ready"**: oven on, kit out, everything
  weighed, cut, drained and laid out before any heat. A stir-fry or
  anything fast says so plainly.
- **Every step has a time**: `duration_min` (a timer: cooking, resting,
  chilling) or `about_min` (rough hands-on minutes). Never both.
- Every timed step **says its time in the instruction** ("Simmer for 10
  minutes") and **has `look_for`**: what it looks, sounds or smells like
  when right, and the sign it has gone too far.
- Every heated step **names the heat**: low, medium-low, medium,
  medium-high, high, or the oven temperature.
- `instruction` ≤ 20 words and must work alone (that is all Simple mode
  shows). `how` and `look_for` ≤ 40 words.
- Use each `{{ing:ref}}` token **once**, where that ingredient is first
  handled (usually in Get ready); afterwards say "the onion". Tokens become
  the scaled amount ("2 onions").
- Link a `technique` from `data/techniques.json` where a skill is used
  (sweat-onions, brown-meat, roux, fold, simmer, reduce, rest-meat,
  check-chicken, stir-fry, cook-rice, cook-pasta…). Do not invent slugs. A
  new technique may be added to `data/techniques.json` if several recipes
  need it, written in the same plain style.
- `prep_minutes` is real time for an ordinary home cook; the Get ready
  `about_min` values must add up to no more than `prep_minutes` + 5.
- No "simply", "just", "obviously", "quickly", "easy", "easily", "merely".
  No "meanwhile": use `while_waiting`.
- **Original wording only.** The procedure is a fact; the prose is ours.
  Never copy phrasing from a book, website or scan.
- Keep any existing `note` that still helps (temperatures, safety).
- Oven temperatures as "200C"; the app adds fan and gas.
- Food safety stays: poultry 75C, pork 70C; fish opaque and flaking.

## 4. Apply and check
```bash
python3 scripts/apply_detail.py /home/claude/work/batch.json
node Tests/recipeDetail.mjs && node Tests/library.mjs | tail -2
JSDOM_MODULES=/tmp/h/node_modules bash Tests/run-all.sh > /tmp/gates.log 2>&1; tail -3 /tmp/gates.log
```
Fix and re-apply until **ALL GATES PASSED**. Never weaken a gate to pass.
If a recipe cannot be written well (an ingredient list that does not make
sense, say), leave it out of the batch and note it in the log.

Then read three of the rewritten recipes start to finish as a cook would:
does each step say how long, on what heat, and what to look for?

## 5. Commit, PR, merge
```bash
# Scheduled runs: you are already on your recipe-detail-run-… branch (claimed
# at the start). Chat batches: git checkout -b recipe-detail-batch-NNN
git add -A && git commit -m "Recipe detail: <n> recipes to the full standard (<first slug> … <last slug>)"
git push -q origin HEAD
gh pr create --fill --base main   # or the GitHub API with the token
gh pr merge --merge --delete-branch   # a run deletes its run branch even if this fails
git fetch -q origin && git log --oneline origin/main -1
```
If `gh` is not signed in, use the REST API with the token
(`POST /repos/build-new-habits/Home-OS/pulls`, then
`PUT /pulls/<n>/merge`). If main moved and the merge conflicts, rebase on
`origin/main`, re-run step 4, and push again.

## 6. Log
Before committing, add one line to `Docs/Current/recipe_detail/LOG.md`:
date and time, how many recipes, first and last slug, the "Done X of Y"
figure from the queue, and anything left out and why. Graeme reads this
in the morning.
