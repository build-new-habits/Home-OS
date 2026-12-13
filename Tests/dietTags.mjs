// Tests/dietTags.mjs — 13 Dec 2026 v1
// A recipe tagged vegetarian or vegan must not hold an ingredient the app
// itself counts as not vegetarian or not vegan (the same lists Make it
// vegetarian / Make it vegan use, js/data/dietSwitch.js). Graeme, 13 Dec
// 2026: "Please check the vegetarian thing". The check found fish sauce,
// Worcestershire sauce, honey and egg noodles in recipes tagged vegan or
// vegetarian; this gate stops it happening again.
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';

const REPO = process.env.GATE_REPO || process.cwd();
const src = await readFile(path.join(REPO, 'js/data/dietSwitch.js'), 'utf8');
const NOT_VEG = new RegExp(src.match(/const NOT_VEGETARIAN = \/(.*)\/;/)[1]);
const NOT_VEGAN = new RegExp(src.match(/const NOT_VEGAN = \/(.*)\/;/)[1]);
// Foods named like meat that are not: plant sausages, gooseberries, and the
// vegetarian Worcestershire sauce. Shop-bought meat foods the list misses.
const PLANT = /plant|vegan|veggie|vegetarian|quorn|gooseberr/;
const ALSO_MEAT = /samosa-meat|sandwich-blt|all-day-breakfast|mincemeat-beef|cornish-pasty|scotch-egg|sushi-|pork-pie|kebab|cottage-pie|fish-pie/;

const dir = path.join(REPO, 'data', 'recipe_library');
const failures = []; let checks = 0;
for (const f of (await readdir(dir)).filter((x) => x.endsWith('.json') && x !== 'index.json')) {
  const j = JSON.parse(await readFile(path.join(dir, f), 'utf8'));
  for (const r of (Array.isArray(j) ? j : j.recipes || [])) {
    const tags = r.dietary_tags || [];
    const refs = (r.ingredients || []).map((i) => String(i.ref || ''));
    if (tags.includes('vegetarian') || tags.includes('vegan')) {
      checks += 1;
      const bad = refs.filter((x) => (NOT_VEG.test(x) && !PLANT.test(x)) || ALSO_MEAT.test(x));
      if (bad.length) failures.push(`${r.slug} is tagged vegetarian but has ${bad.join(', ')}`);
    }
    if (tags.includes('vegan')) {
      checks += 1;
      const bad = refs.filter((x) => NOT_VEGAN.test(x));
      if (bad.length) failures.push(`${r.slug} is tagged vegan but has ${bad.join(', ')}`);
    }
  }
}
if (failures.length) { console.log(failures.join('\n')); console.log(`FAIL — ${failures.length} of ${checks} diet checks`); process.exit(1); }
console.log(`diet tags: ${checks} checks pass`);
