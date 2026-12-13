// Tests/guides.mjs — 13 Dec 2026 v1
// How-to guides can't go out of date silently (Move's spec v3, §2.5).
// Checked against the drawn screens (Tests/snapshots), not the source:
//   - each guide is a question, in a known category, 0–6 steps;
//   - each step's screen is a real route;
//   - each label is on that screen (or the bottom bar, for "any screen");
//     steps marked check:false need your own data and are walked in the
//     browser trace instead;
//   - every "Not quite" guide exists and isn't the guide itself;
//   - no banned words (the app-wide no-shame list).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const { GUIDES, CATEGORIES, searchGuides, guidesFor } = await import(path.join(root, 'js/data/guides.js'));

let checks = 0; const failures = [];
const check = (name, ok, detail = '') => { checks += 1; if (!ok) failures.push(`${name}${detail ? ` — ${detail}` : ''}`); };
const norm = (t) => String(t || '').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase();

const routesSrc = fs.readFileSync(path.join(root, 'js/routes.js'), 'utf8');
const routes = new Set([...routesSrc.matchAll(/path: '([^']+)'/g)].map((m) => m[1]));
const navSrc = fs.readFileSync(path.join(root, 'js/navConfig.js'), 'utf8');
const navLabels = [...navSrc.matchAll(/label: '([^']+)'/g)].map((m) => norm(m[1])).concat(['help', 'settings']); // + the top bar (app.js)
const snapDir = path.join(root, 'Tests/snapshots');
const labelsOn = (route) => {
  const f = path.join(snapDir, `${route}.txt`);
  if (!fs.existsSync(f)) return null;
  return [...fs.readFileSync(f, 'utf8').matchAll(/"([^"]+)"/g)].map((m) => norm(m[1]));
};
const BANNED = /\b(simply|just|easy|easily|quickly|obviously|don't forget|you missed|failed|streak)\b/i;

const ids = new Set();
for (const g of GUIDES) {
  check(`${g.id}: unique id`, !ids.has(g.id)); ids.add(g.id);
  check(`${g.id}: title is a question`, /\?$/.test(g.title), g.title);
  check(`${g.id}: known category`, CATEGORIES.some((c) => c.key === g.category));
  check(`${g.id}: 0–6 steps`, Array.isArray(g.steps) && g.steps.length <= 6);
  check(`${g.id}: says what you end up with`, typeof g.end === 'string' && g.end.length > 10);
  check(`${g.id}: no banned words`, !BANNED.test(`${g.title} ${g.end} ${g.steps.map((s) => s.say).join(' ')}`));
  for (const s of g.screens || []) check(`${g.id}: screen ${s} is a route`, routes.has(s));
  g.steps.forEach((s, i) => {
    const at = `${g.id} step ${i + 1}`;
    check(`${at}: says something`, typeof s.say === 'string' && s.say.length > 3);
    if (s.route) check(`${at}: ${s.route} is a route`, routes.has(s.route));
    if (s.target) check(`${at}: the label is in bold in what it says`, s.say.includes('**'));
    if (!s.target || s.check === false) return;
    const want = [norm(s.target), s.match ? norm(s.match) : null].filter(Boolean);
    if (s.route === '') {
      check(`${at}: "${s.target}" is on the bottom or top bar`, navLabels.some((l) => want.some((w) => l.startsWith(w))));
      return;
    }
    const labels = labelsOn(s.route);
    check(`${at}: ${s.route} can be drawn (or mark the step check:false)`, labels !== null);
    if (labels) check(`${at}: "${s.target}" is on ${s.route}`, labels.some((l) => want.some((w) => l.startsWith(w))), s.target);
  });
  for (const other of g.notQuite || []) {
    check(`${g.id}: Not quite → ${other} exists`, GUIDES.some((x) => x.id === other));
    check(`${g.id}: Not quite never points at itself`, other !== g.id);
  }
}
check('search finds by the words people use', searchGuides('tired').some((g) => g.id === 'hard-day'));
check('search finds shopping', searchGuides('shopping list').some((g) => g.id === 'shop-list'));
check('Free never sees a Hearth guide on this screen', !guidesFor('plan-this-week', { hearth: false }).some((g) => g.hearth));
check('every category has a guide', CATEGORIES.every((c) => GUIDES.some((g) => g.category === c.key)));

if (failures.length) {
  console.log(`FAIL — ${failures.length} of ${checks} checks`);
  for (const f of failures) console.log(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`PASS — ${checks} checks`);
