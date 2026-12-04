// scripts/detail_queue.mjs — 04 Dec 2026 v3
// v3: skips parts.json (generated from the rest of the library).
// v2: --from-end takes the batch from the BACK of the queue. Batches done
//     in the chat use it, so they never pick the same recipes as a
//     scheduled run, which always takes from the front.
// What to rewrite next to the full-detail standard (RECIPE_STEP_STYLE.md v2).
//
//   node scripts/detail_queue.mjs [count] [--from-end]
//
// Prints the next recipes not yet marked "detail": 2, in this order:
//   1. Recipes with a photo (data/recipe_images.json order) — the photo
//      promises a cookbook, so these go first.
//   2. The rest of Christmas.
//   3. Everything else, file by file.
// Then how many are done and how many are left. Read-only.

import fs from 'node:fs';
import path from 'node:path';

const REPO = process.env.GATE_REPO || process.cwd();
const LIB = path.join(REPO, 'data', 'recipe_library');
const args = process.argv.slice(2);
const fromEnd = args.includes('--from-end');
const count = Number(args.find((a) => /^\d+$/.test(a))) || 20;

const images = JSON.parse(fs.readFileSync(path.join(REPO, 'data', 'recipe_images.json'), 'utf8')).images || {};
const all = new Map();
// v3: parts.json is made from the rest (scripts/build_parts.py), never rewritten itself.
const files = fs.readdirSync(LIB).filter((f) => f.endsWith('.json') && f !== 'index.json' && f !== 'parts.json').sort();
for (const file of files) {
  const doc = JSON.parse(fs.readFileSync(path.join(LIB, file), 'utf8'));
  for (const r of doc.recipes || []) if (!all.has(r.slug)) all.set(r.slug, { file, r });
}

const order = [];
const seen = new Set();
const push = (slug) => { if (all.has(slug) && !seen.has(slug)) { seen.add(slug); order.push(slug); } };
Object.keys(images).forEach(push);
for (const [slug, v] of all) if (v.file === 'christmas.json') push(slug);
for (const slug of all.keys()) push(slug);

const todo = order.filter((s) => all.get(s).r.detail !== 2);
const done = order.length - todo.length;
const pick = fromEnd ? todo.slice(-count).reverse() : todo.slice(0, count);
for (const slug of pick) {
  const { file, r } = all.get(slug);
  console.log(`${file}\t${slug}\t${r.name}${images[slug] ? '\t(photo)' : ''}`);
}
console.log(`\nDone ${done} of ${order.length}. Left ${todo.length}.`);
