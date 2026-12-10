// Tests/recipeTags.mjs — 10 Dec 2026 v1
// The card marks and the new collections (Graeme, 10 Dec 2026).
//
// data/recipe_tags.json is built by scripts/build_recipe_tags.mjs. This
// gate checks that the file is whole and well formed, that the rules put
// known recipes where they belong, and that the upgrade button says where
// it goes. It does NOT fail when a recipe's prep time changes in the detail
// rewrite: rebuilding the tags is a step after new recipes, not a reason
// for the 3-hourly run to stop.

import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const REPO = process.env.GATE_REPO || process.cwd();
const failures = [];
let checks = 0;
function check(label, condition, detail = '') {
  checks += 1;
  if (!condition) failures.push(`${label}${detail ? ` — ${detail}` : ''}`);
}

const doc = JSON.parse(await readFile(path.join(REPO, 'data', 'recipe_tags.json'), 'utf8'));
const tags = doc.recipes || {};

// 1. Every library recipe has tags, and nothing else does (new recipes:
//    run node scripts/build_recipe_tags.mjs).
const slugs = new Set();
for (const file of (await readdir(path.join(REPO, 'data', 'recipe_library'))).filter((n) => n.endsWith('.json') && n !== 'index.json')) {
  const lib = JSON.parse(await readFile(path.join(REPO, 'data', 'recipe_library', file), 'utf8'));
  for (const r of lib.recipes || []) slugs.add(r.slug);
}
const missing = [...slugs].filter((s) => !tags[s]);
check('every library recipe has tags (run scripts/build_recipe_tags.mjs)', missing.length === 0, missing.slice(0, 5).join(', '));
const stray = Object.keys(tags).filter((s) => !slugs.has(s));
check('no tags for recipes that are gone', stray.length === 0, stray.slice(0, 5).join(', '));

// 2. Well formed.
const { COLLECTIONS } = await import(pathToFileURL(path.join(REPO, 'js/data/recipeTags.js')).href);
const known = new Set(COLLECTIONS.map((c) => c.value).concat(['high-protein', 'high-fibre']));
let bad = 0;
for (const [slug, t] of Object.entries(tags)) {
  const ok = [1, 2, 3].includes(t.cost) && [1, 2, 3].includes(t.knives)
    && Number.isFinite(t.kcal) && t.kcal >= 0 && Number.isFinite(t.prep) && Number.isFinite(t.cook)
    && [...(t.collections || []), ...(t.flags || [])].every((k) => known.has(k));
  if (!ok) { bad += 1; if (bad <= 3) check(`tags for ${slug} are well formed`, false, JSON.stringify(t)); }
}
check('every tag entry is well formed', bad === 0, `${bad} bad`);

// 3. The rules, on recipes whose answer is not in doubt.
const has = (slug, key) => Boolean(tags[slug]) && [...(tags[slug].collections || []), ...(tags[slug].flags || [])].includes(key);
const where = (key) => Object.keys(tags).filter((s) => has(s, key));
check('there are healthy dinners', where('healthy-main').length > 100);
check('there are cakes', where('cakes').length > 20);
check('a truffle risotto is not a sweet truffle', !where('truffles').some((s) => /risotto|cacio|carpaccio/.test(s)));
check('crab cakes are not cakes', !where('cakes').some((s) => /crab|fish/.test(s)));
check('a part of a dish is in no collection', Object.entries(tags).filter(([s]) => s.startsWith('part-')).every(([, t]) => !t.collections));
check('a healthy recipe is under its ceiling', where('healthy-main').every((s) => tags[s].kcal <= 650));
check('a drink is never high protein', Object.entries(tags).every(([, t]) => !(t.flags || []).includes('high-protein') || t.kcal > 0));

// 4. The upgrade button says it opens the website (on the web build).
globalThis.document = undefined;
const up = await readFile(path.join(REPO, 'js/data/upgradeLink.js'), 'utf8');
check('the web button says it opens the website', up.includes('Upgrade to Hearth for method (opens website)'));
check('the web button opens in a new tab safely', up.includes("target: '_blank'") && up.includes("rel: 'noopener noreferrer'"));
check('the Hearth page is on our own website', up.includes("'https://buildnewhabits.co.uk/home/free-and-hearth/'"));

// 5. Words: never "easy" for one knife.
const rt = await readFile(path.join(REPO, 'js/data/recipeTags.js'), 'utf8');
check('one knife is "Kids can help", not "Easy"', rt.includes("'Kids can help'") && !/'Easy'/.test(rt));

console.log(`  ${checks} checks`);
if (failures.length) { for (const f of failures) console.log(`  ✗ ${f}`); process.exit(1); }
console.log('  ✓ recipe tags: every recipe tagged, the rules hold, the upgrade button says where it goes');
