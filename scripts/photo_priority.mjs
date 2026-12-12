// scripts/photo_priority.mjs — 12 Dec 2026 v1
// Which dishes without a photo the app suggests most, so they are
// photographed first (Graeme, 12 Dec 2026: "the order the photos to take on
// most popular or likely").
//
// It asks the app's own idea engine (data/weekIdeas.js bestFor, the same one
// behind Ideas for <day>, Fill the week and the first run) what it would
// offer for dinner and lunch on every day of the coming year, under each
// day feel (none, quick, try something new, familiar, cheap, batch cook).
// Each recipe scores by how high and how often it is offered. The next three
// months count three times, because those photos are wanted soonest.
//
//   node scripts/photo_priority.mjs        → Docs/Current/photo_priority.json
//
// The photo list itself is made by scripts/recipe_photos.py prompts, which
// reads that file for the priority grids (prio-SS/NN.jpg).

import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const load = (p) => import(pathToFileURL(path.join(REPO, p)).href);
const { candidatesFrom, bestFor, seeded } = await load('js/data/weekIdeas.js');

const recipes = [];
for (const f of readdirSync(path.join(REPO, 'data/recipe_library'))) {
  if (!f.endsWith('.json')) continue;
  const d = JSON.parse(readFileSync(path.join(REPO, 'data/recipe_library', f), 'utf8'));
  recipes.push(...(Array.isArray(d) ? d : (d.recipes || [])));
}
const images = JSON.parse(readFileSync(path.join(REPO, 'data/recipe_images.json'), 'utf8')).images || {};
const candidates = candidatesFrom({ recipes });

const FEELS = [null, { time: 'quick' }, { mood: 'explore' }, { mood: 'familiar' }, { cost: 'cheap' }, { time: 'long', job: 'batch' }];
const KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const start = new Date(); start.setHours(12, 0, 0, 0);
const score = new Map();
const TOP = 8;

for (let i = 0; i < 365; i += 2) {
  const date = new Date(start); date.setDate(date.getDate() + i);
  const d = { value: KEYS[date.getDay()], iso: iso(date) };
  const soon = i < 90 ? 3 : 1;
  for (const [slot, slotWeight] of [['dinner', 1], ['lunch', 0.4]]) {
    for (const [fi, feel] of FEELS.entries()) {
      const rand = seeded(`${d.iso}:${slot}:${fi}`);
      const avoid = new Set();
      for (let rank = 0; rank < TOP; rank++) {
        const pick = bestFor({ d, slot, candidates, diet: new Set(), avoid, rand, feel });
        if (!pick) break;
        avoid.add(pick.key);
        const slug = pick.recipe && pick.recipe.slug;
        if (!slug) continue;
        score.set(slug, (score.get(slug) || 0) + soon * slotWeight * (TOP - rank));
      }
    }
  }
}

const bySlug = new Map(recipes.map((r) => [r.slug, r]));
const ranked = [...score.entries()]
  .filter(([slug]) => !images[slug])
  .sort((a, b) => b[1] - a[1])
  .map(([slug, s]) => ({ slug, name: bySlug.get(slug).name, cuisine: bySlug.get(slug).cuisine, score: Math.round(s) }));

writeFileSync(path.join(REPO, 'Docs/Current/photo_priority.json'), JSON.stringify({
  note: 'Dishes without a photo, most suggested first (scripts/photo_priority.mjs). Read by recipe_photos.py for the priority grids.',
  made: iso(start),
  ranked
}, null, 1) + '\n');
console.log(`${ranked.length} suggested dishes have no photo. Top 12:`);
for (const r of ranked.slice(0, 12)) console.log(`  ${String(r.score).padStart(6)}  ${r.name} (${r.cuisine})`);
