// Tests/recipeDetail.mjs — 01 Dec 2026 v1
// Gate 26. The full-detail recipe standard (RECIPE_STEP_STYLE.md v2).
//
// Every recipe marked "detail": 2 is checked against the v2 rules: times,
// kit, how each ingredient is cut, a Get ready stage first, a time on every
// step, and for every timed step, what it should look like. Recipes not yet
// rewritten are counted, not failed, so the rewrite can run in batches.
//
// Also checks data/techniques.json and the pure helpers in
// js/lib/recipeDetail.js.

import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const REPO = process.env.GATE_REPO || process.cwd();
const LIB = path.join(REPO, 'data', 'recipe_library');

const failures = [];
let checks = 0;
function check(label, condition, detail = '') {
  checks += 1;
  if (!condition) failures.push(`${label}${detail ? ` — ${detail}` : ''}`);
}

const BANNED = ['simply', 'just', 'obviously', 'quickly', 'easy', 'easily', 'merely'];
const words = (t) => String(t || '').trim().split(/\s+/).filter(Boolean).length;
const TIME_WORDS = /\b(\d+|a|one|two|few)\b[^.]*\b(minutes?|mins?|hours?|hrs?|seconds?|overnight)\b|\bovernight\b/i;
// Ingredients that are always cut, crushed, drained or juiced before use.
const NEEDS_PREP = /^(onion|red-onion|shallot|spring-onion|garlic|carrot|celery|leek|ginger(?!-ground|-beer|-ale)|chilli(?!-powder|-flakes|-sauce|-paste)|pepper-(red|green|yellow)|courgette|aubergine|mushroom|potato|sweet-potato|parsnip|butternut|squash|lemon|lime|orange(?!-liqueur|-juice)|chickpeas-tinned|butter-beans-tinned|kidney-beans|black-beans|cannellini|parsley|coriander|basil|mint|dill|chives|rosemary|thyme|sage|tomato(?!-pur|-paste|-ketchup)|cherry-tomato|cabbage|kale|cavolo-nero|fennel|beetroot|apple|pear|swede|turnip|celeriac|red-cabbage|brussels)/;

// ---- techniques.json ---------------------------------------------------
const tech = JSON.parse(await readFile(path.join(REPO, 'data', 'techniques.json'), 'utf8'));
const techSlugs = new Set();
for (const t of tech.techniques || []) {
  check(`technique ${t.slug} slug is unique`, !techSlugs.has(t.slug));
  techSlugs.add(t.slug);
  check(`technique ${t.slug} has a name and what`, Boolean(t.name && t.what));
  check(`technique ${t.slug} has steps`, Array.isArray(t.steps) && t.steps.length >= 2);
  check(`technique ${t.slug} says what to look for`, Boolean(t.look_for));
  const text = [t.what, ...(t.steps || []), t.look_for, t.if_wrong].join(' ');
  const banned = BANNED.filter((w) => new RegExp(`\\b${w}\\b`, 'i').test(text));
  check(`technique ${t.slug} has no shaming words`, banned.length === 0, banned.join(','));
}

// ---- library recipes ---------------------------------------------------
const files = (await readdir(LIB)).filter((f) => f.endsWith('.json') && f !== 'index.json');
let full = 0;
let total = 0;
for (const file of files) {
  const doc = JSON.parse(await readFile(path.join(LIB, file), 'utf8'));
  for (const r of doc.recipes || []) {
    total += 1;
    if (r.detail === undefined) continue;
    const id = `${file}:${r.slug}`;
    check(`${id} detail is 2`, r.detail === 2, String(r.detail));
    if (r.detail !== 2) continue;
    full += 1;

    check(`${id} prep_minutes is a whole number above 0`, Number.isInteger(r.prep_minutes) && r.prep_minutes > 0, String(r.prep_minutes));
    check(`${id} cook_minutes is a whole number`, Number.isInteger(r.cook_minutes) && r.cook_minutes >= 0, String(r.cook_minutes));
    check(`${id} wait_minutes, if given, is a whole number above 0`, r.wait_minutes === undefined || (Number.isInteger(r.wait_minutes) && r.wait_minutes > 0));
    check(`${id} lists its equipment`, Array.isArray(r.equipment) && r.equipment.length > 0 && r.equipment.every((e) => typeof e === 'string' && e.trim()));

    for (const ing of r.ingredients || []) {
      if (ing.prep !== undefined) {
        check(`${id} ${ing.ref} prep is short text`, typeof ing.prep === 'string' && ing.prep.trim() && ing.prep.length <= 80);
      }
      if (NEEDS_PREP.test(ing.ref || '')) {
        check(`${id} ${ing.ref} says how it is prepared`, Boolean(ing.prep));
      }
    }

    const steps = r.steps || [];
    check(`${id} starts with Get ready`, steps.length > 0 && /^Get ready\b/.test(steps[0].step_group || ''), steps[0] && steps[0].step_group);
    let readyMinutes = 0;
    steps.forEach((st, i) => {
      const n = `${id} step ${i + 1}`;
      check(`${n} has a stage`, Boolean(st.step_group));
      const timed = Number.isInteger(st.duration_min) && st.duration_min > 0;
      const rough = Number.isInteger(st.about_min) && st.about_min > 0;
      check(`${n} has a time (duration_min or about_min)`, timed || rough);
      check(`${n} has one time, not both`, !(timed && rough));
      if (/^Get ready\b/.test(st.step_group || '') && rough) readyMinutes += st.about_min;
      if (timed) {
        check(`${n} says its time in the words`, TIME_WORDS.test(st.instruction), st.instruction);
        check(`${n} says what to look for`, Boolean(st.look_for));
      }
      check(`${n} how is 40 words or fewer`, st.how === undefined || words(st.how) <= 40, `${words(st.how)} words`);
      check(`${n} look_for is 40 words or fewer`, st.look_for === undefined || words(st.look_for) <= 40, `${words(st.look_for)} words`);
      const text = [st.how, st.look_for, st.note].filter(Boolean).join(' ');
      const banned = BANNED.filter((w) => new RegExp(`\\b${w}\\b`, 'i').test(text));
      check(`${n} detail has no shaming words`, banned.length === 0, banned.join(','));
      if (st.technique !== undefined) {
        check(`${n} technique "${st.technique}" exists`, techSlugs.has(st.technique));
      }
      for (const m of text.matchAll(/\{\{ing:([a-z0-9-]+)\}\}/g)) {
        check(`${n} detail token "${m[1]}" is an ingredient`, (r.ingredients || []).some((g) => g.ref === m[1]));
      }
    });
    check(`${id} Get ready fits in its prep time`, readyMinutes <= r.prep_minutes + 5, `${readyMinutes} min of steps, prep ${r.prep_minutes}`);
  }
}

// ---- the pure helpers --------------------------------------------------
globalThis.localStorage = { _s: {}, getItem(k) { return this._s[k] ?? null; }, setItem(k, v) { this._s[k] = String(v); } };
const lib = await import(pathToFileURL(path.join(REPO, 'js', 'lib', 'recipeDetail.js')).href);
check('Full is the default level', lib.readDetailLevel() === 'full');
lib.writeDetailLevel('simple');
check('Simple is kept', lib.readDetailLevel() === 'simple');
lib.writeDetailLevel('nonsense');
check('an unknown level is ignored', lib.readDetailLevel() === 'simple');
const t = lib.recipeTimes({ prep_minutes: 15, cook_minutes: 70, wait_minutes: 60 });
check('times add prep and cook', t.total === 85 && t.wait === 60);
check('minutes read as hours', lib.minutesWords(85) === '1 hr 25 min' && lib.minutesWords(40) === '40 min' && lib.minutesWords(60) === '1 hr');
check('a recipe with no prep says nothing about prep', !lib.timeFacts({ steps: [{ duration_min: 10 }] }).some((f) => f.label === 'Prep'));
const sp = lib.stepParts({ instruction: 'x', about_min: 3, how: 'h', look_for: 'l', note: 'n', technique: 'roux' }, 'simple');
check('Simple shows the line and time only', sp.time === 'About 3 min' && !sp.how && !sp.lookFor && !sp.note && !sp.technique);
const fp = lib.stepParts({ instruction: 'x', duration_min: 10, how: 'h', look_for: 'l' }, 'full');
check('Full shows how and what to look for', fp.how === 'h' && fp.lookFor === 'l' && fp.time === '10 min' && fp.timed);
const g = lib.groupSteps([{ step_group: 'Get ready' }, {}, { step_group: 'Cook' }]);
check('no second time label when the words say it', lib.stepParts({ instruction: 'Chop the onion. About 4 minutes.', about_min: 4 }).time === '' && lib.stepParts({ instruction: 'Chop the onion.', about_min: 4 }).time === 'About 4 min');
check('steps stay in their stages', g.length === 2 && g[0].steps.length === 2);
check('prep words read after the name', lib.prepWords({ prep: 'finely chopped' }) === ', finely chopped' && lib.prepWords({}) === '');

console.log(`Full detail: ${full} of ${total} library recipes rewritten.`);
if (failures.length) {
  console.log(`FAIL — ${failures.length} of ${checks} checks`);
  for (const f of failures.slice(0, 80)) console.log(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`PASS — ${checks} checks`);
