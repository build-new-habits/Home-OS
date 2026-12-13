#!/bin/bash
# Home-OS verification harness. Run from anywhere: bash Tests/run-all.sh
#
# Builds a SHADOW COPY of the repo in $TMPDIR with js/supabaseClient.js
# swapped for a stub, then runs every gate against it. The real tree is never
# modified and no network is touched.
#
# Why a shadow copy rather than monkey-patching the module loader: every view
# then imports the client through its REAL path, so nothing about the module
# graph is faked. It also means the stub can never leak into a commit.
#
# This is for an AI build session. The coordinator deploys by copy-paste
# through the GitHub web UI and has no CLI — see Tests/README.md.
set -u

REPO="$(cd "$(dirname "$0")/.." && pwd)"
SHADOW="${TMPDIR:-/tmp}/home-os-gate"

# --- jsdom -------------------------------------------------------------
# render-gate and a11y need it. node_modules is deliberately not committed.
# NOTE: NODE_PATH does NOT work for ES modules — resolution is by directory
# walk-up only. So the modules are linked into the shadow root, where the
# gates run from, rather than exported as an environment variable.
MODULES=""
for candidate in "${JSDOM_MODULES:-}" "$REPO/node_modules" "$PWD/node_modules" \
                 "$HOME/node_modules" "$HOME/gate/node_modules" \
                 "/home/claude/gate/node_modules" "/tmp/h/node_modules"; do
  [ -n "$candidate" ] && [ -d "$candidate/jsdom" ] && MODULES="$candidate" && break
done
if [ -z "$MODULES" ]; then
  echo "jsdom is not installed. Install it, then re-run:"
  echo "  mkdir -p /tmp/h && cd /tmp/h && npm init -y && npm install jsdom"
  echo "  JSDOM_MODULES=/tmp/h/node_modules bash Tests/run-all.sh"
  echo ""
  echo "Without it, render-gate.mjs and a11y.mjs cannot run — and those two"
  echo "are the ones that catch the ReferenceError class of bug that shipped"
  echo "to production on 18 Aug 2026. Do not treat a partial run as a pass."
  exit 1
fi

rm -rf "$SHADOW"
cp -r "$REPO" "$SHADOW"

# The snapshot gate must read and write its baselines in the REAL repo, not
# in this throwaway copy — otherwise it rewrites them every run and compares
# nothing.
export GATE_SOURCE_REPO="$REPO"
cat > "$SHADOW/js/supabaseClient.js" <<'STUB'
// HARNESS STUB — not the real client. Exists only inside the shadow copy.
export const supabase = globalThis.__HOME_OS_SUPABASE_STUB__;
STUB
ln -s "$MODULES" "$SHADOW/node_modules"

echo "repo:    $REPO"
echo "shadow:  $SHADOW"
echo "jsdom:   $MODULES"

fail=0
run() {
  echo ""
  echo "=============================================================="
  echo "  $1"
  echo "=============================================================="
  ( cd "$SHADOW" && GATE_REPO="$SHADOW" node "$SHADOW/Tests/$2" ) || fail=1
}

run "Render gate — every view executed in jsdom"     render-gate.mjs
run "Behaviour — macros, barcodes, Open Food Facts"  behaviour.mjs
run "Nutrition — per serving, per day, every recipe"  nutrition.mjs
run "Offline queue — retry and table scoping"        queue.mjs
run "Accessibility — structure of the rendered DOM"  a11y.mjs
run "Contrast — every pair, all four themes"         contrast.mjs
run "Schema conformance — columns vs schema.md"      schema-conformance.mjs
run "Interaction trace — every control, every write" trace.mjs
run "Recipe library — style guide and refs"          library.mjs
run "Recipe detail — the full standard, v2"           recipeDetail.mjs
run "Import — shared pages, captions and links"     import.mjs
run "AI import — Hearth photo and text reading"     aiImport.mjs
run "Shop sections — where it goes, aisle order"   shopSections.mjs
run "Hearth — Free limits and the paid tier"        hearth.mjs
run "Recipe tags — card marks and collections"   recipeTags.mjs
run "Favourites — regulars, lists, weekly build"   favourites.mjs
run "Week Shaper — rules, events, no AI"          weekShaper.mjs
run "Pantry — every food has macros, the rule"   pantry.mjs
run "Menus — Christmas recipes, menus, pairings" menus.mjs
run "Help me choose — the coach, counts, loosening" mealCoach.mjs
run "Upkeep — the coach, a day, a week, the seasons" upkeep.mjs
run "Upkeep flow — set up, a low day, stop partway, undo" upkeepFlow.mjs
run "Lists — write, choose, group, put on days, move, undo" planLists.mjs
run "Shopping trips — fresh things later, move, send some" shopTrips.mjs
run "List privacy — hidden lists never leak before 037" listPrivacy.mjs
run "Linked homes — link, accept, send a meal, share, copy" linkedHomes.mjs
run "Your own menus — build, drinks to match, keep, plan" myMenus.mjs
run "Live schema check — SCHEMA_VERIFY.sql in step with schema.md" schemaVerify.mjs
run "Platform — what only breaks on a device"        platform.mjs
run "How-to guides — every label on its screen"     guides.mjs
run "Diet tags — no meat in vegetarian, no egg or honey in vegan" dietTags.mjs
run "Make it a meal — sides and drinks for every main"  goesWithDrinks.mjs
run "Snapshots — every view's structure, frozen"      snapshot.mjs

echo ""
if [ "$fail" -eq 0 ]; then
  echo "ALL GATES PASSED"
else
  echo "ONE OR MORE GATES FAILED — do not commit"
fi
exit "$fail"
