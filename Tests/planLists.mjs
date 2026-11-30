// Tests/planLists.mjs — 30 Nov 2026 v1
// Gate 24. Lists (revision 35), walked through the real views in jsdom
// before migration 035 has run: start a list from a starter → write three
// things in one go → choose them all → group them → put the group on a day
// (real plan entries, ideas made for things with no recipe) → move it →
// take one off → remove one and Undo. Plus the pure helpers.

import { JSDOM } from 'jsdom';
import path from 'node:path';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const REPO = process.env.GATE_REPO || process.cwd();
const failures = [];
let checks = 0;
function check(label, ok, detail = '') { checks += 1; if (!ok) failures.push(`${label}${detail ? ` — ${detail}` : ''}`); }

const dom = new JSDOM('<!doctype html><html><body><main id="app-main"></main></body></html>', {
  url: 'https://example.github.io/Home-OS/#/plan-lists', pretendToBeVisual: true
});
const { window } = dom;
global.window = window;
global.document = window.document;
Object.defineProperty(global, 'navigator', { value: window.navigator, configurable: true, writable: true });
for (const k of ['HTMLElement', 'Node', 'CustomEvent', 'Event', 'KeyboardEvent', 'URLSearchParams', 'AbortController']) global[k] = window[k];
global.requestAnimationFrame = (fn) => setTimeout(fn, 0);
global.indexedDB = undefined;
window.matchMedia = window.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
const mem = new Map();
global.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
global.sessionStorage = global.localStorage;
global.fetch = async (url) => {
  const file = new URL(url).pathname;
  try { const t = fs.readFileSync(file, 'utf8'); return { ok: true, status: 200, json: async () => JSON.parse(t) }; }
  catch { return { ok: false, status: 404, json: async () => ({}) }; }
};

// Before 035: the list tables are missing. Meals and the plan answer.
const missing = { data: null, error: { code: '42P01', message: 'relation does not exist' } };
const writes = [];
let n = 0;
function builder(table) {
  const b = {}; let op = 'select'; let payload = null;
  for (const m of ['select', 'insert', 'update', 'delete', 'upsert', 'eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'order', 'limit', 'range', 'in', 'is', 'not', 'or', 'match', 'filter', 'ilike']) {
    b[m] = (...a) => {
      if (['insert', 'upsert', 'update', 'delete'].includes(m)) { op = m; payload = a[0]; writes.push({ table, m, a }); }
      return b;
    };
  }
  b.single = () => b; b.maybeSingle = () => b;
  b.then = (res, rej) => {
    let out = { data: [], error: null };
    if (table.startsWith('plan_list')) out = missing;
    else if (op === 'insert' || op === 'update') { n += 1; out = { data: { id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, ...(payload || {}) }, error: null }; }
    else if (op === 'delete') out = { data: null, error: null };
    return Promise.resolve(out).then(res, rej);
  };
  return b;
}
globalThis.__HOME_OS_SUPABASE_STUB__ = { from: builder, auth: { getSession: async () => ({ data: { session: null }, error: null }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } };

const imp = (p) => import(pathToFileURL(path.join(REPO, p)).href);
const hearth = await imp('js/data/hearth.js');
hearth.setHearthForTests(true);
const L = await imp('js/data/planLists.js');

// ---- Pure helpers -----------------------------------------------------------
check('one item per line, bullets dropped', JSON.stringify(L.namesFrom('- Turkey\n\n• Sprouts \n  pigs in blankets')) === '["Turkey","Sprouts","pigs in blankets"]');
check('a date goes on its Monday and weekday', JSON.stringify(L.planKeys('2026-12-03')) === '{"week_start":"2026-11-30","day_of_week":"thu"}', JSON.stringify(L.planKeys('2026-12-03')));
check('a Sunday belongs to the week before', L.planKeys('2026-12-06').week_start === '2026-11-30');
const three = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
check('together: all on one day', L.placementPlan(three, { iso: '2026-12-24', slot: 'dinner' }).every((p) => p.iso === '2026-12-24'));
check('one a day: consecutive days, across a month end', L.placementPlan(three, { iso: '2026-12-31', spread: true }).map((p) => p.iso).join() === '2026-12-31,2027-01-01,2027-01-02');
check('Free reaches a week; Hearth beyond', !L.needsHearth('2026-12-06', '2026-11-30') && L.needsHearth('2026-12-07', '2026-11-30') === (L.FREE_DAYS_AHEAD < 7));
const groups = L.groupsOf([{ name: 'a' }, { name: 'b', group_name: 'Dinner' }, { name: 'c' }, { name: 'd', group_name: 'Dinner' }]);
check('loose things first, then each group', groups.length === 2 && groups[0].name === null && groups[0].items.length === 2 && groups[1].items.length === 2);
check('summary counts what is on days', L.summaryOf([{ placed_entry_id: 'x', placed_on: '2026-12-01' }, {}]) === '2 things, 1 on a day');
check('summary of nothing', L.summaryOf([]) === 'Nothing written yet');
const ordered = L.listOrder([
  { id: 'old', occasion_date: '2026-01-01' }, { id: 'xmas', occasion_date: '2026-12-25' },
  { id: 'soon', occasion_date: '2026-12-05' }, { id: 'u1', created_at: '2026-11-01' }, { id: 'u2', created_at: '2026-11-20' },
  { id: 'gone', archived: true }
], '2026-11-30');
check('lists: coming dates soonest, undated newest, past last, put-away hidden', ordered.map((l) => l.id).join() === 'soon,xmas,u2,u1,old', ordered.map((l) => l.id).join());
check('a placed item without its entry is not placed', !L.isPlaced(L.cleanItem({ name: 'x', placed_on: '2026-12-01' })));

// ---- The flow -----------------------------------------------------------------
const mount = document.getElementById('app-main');
let cleanup = null;
const settle = (ms = 40) => new Promise((r) => setTimeout(r, ms));
async function open(hash, file) {
  if (typeof cleanup === 'function') cleanup();
  mount.replaceChildren();
  window.location.hash = hash;
  const mod = await imp(`js/views/${file}`);
  cleanup = mod.render(mount, {});
  await settle();
}
const $$ = (sel, root = mount) => [...root.querySelectorAll(sel)];
const byText = (sel, re, root = mount) => $$(sel, root).find((node) => re.test(node.textContent));
const sheet = () => document.querySelector('.sheet');
const pills = () => $$('.list-pill');
const pickGroup = (name) => $$('.list-group').find((g) => g.querySelector('h2') && g.querySelector('h2').textContent === name).querySelector('.list-group-pick');
const toastText = () => [...document.querySelectorAll('.toast')].map((t) => t.textContent).join(' | ');

await open('#/plan-lists', 'planLists.js');
check('first visit: three lists to start from, not a blank page', $$('.lists-starter').length === 3);
check('starting a list is one field on the page', !!document.getElementById('list-new-name'));
byText('.lists-starter', /Christmas/).click();
await settle();
const hash = window.location.hash;
check('a starter opens its new list', /^#\/plan-list\?id=/.test(hash), hash);
const listId = decodeURIComponent(hash.split('=')[1]);
check('Christmas starts with its date', /-12-25$/.test(L.readListsNow().lists.find((l) => l.id === listId).occasion_date || ''));

await open(hash, 'planList.js');
check('the list is named', /Christmas/.test(mount.querySelector('h1').textContent));
const box = document.getElementById('list-add-text');
box.value = 'Turkey\nRoast potatoes\nSprouts';
mount.querySelector('.list-add').dispatchEvent(new window.Event('submit', { cancelable: true }));
await settle();
check('three lines, three things', pills().length === 3, String(pills().length));
check('kept on the phone before 035', /Kept on this phone/.test(mount.textContent));
check('every thing is a toggle with its state', pills().every((p) => p.getAttribute('aria-pressed') === 'false'));
box.value = 'Mince pies';
box.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
await settle();
check('Enter adds as well', pills().length === 4);

const all = document.getElementById('list-choose-all');
all.checked = true; all.dispatchEvent(new window.Event('change'));
await settle();
check('choose everything chooses them all, and says so', pills().every((p) => p.getAttribute('aria-pressed') === 'true') && /4 chosen/.test(mount.textContent));
check('being chosen is not colour alone: a tick', pills().every((p) => p.querySelector('.list-pill-tick').textContent === '✓'));
all.checked = false; all.dispatchEvent(new window.Event('change'));
await settle();
for (const p of pills().slice(0, 3)) p.click();
await settle();
check('three chosen by tapping', /3 chosen/.test(mount.textContent));
byText('.list-actions button', /^Group$/).click();
await settle();
document.getElementById('list-group-name').value = 'Christmas dinner';
byText('button', /Put in this group/, sheet()).click();
await settle();
check('a group with its own heading', !!byText('.list-group h2', /Christmas dinner/));
check('and the loose one apart', !!byText('.list-group h2', /Not in a group/));

pickGroup('Christmas dinner').click();
await settle();
check('a whole group chosen in one tap', /3 chosen/.test(mount.textContent));
mount.querySelector('.action-bar button').click();
await settle();
check('Put on a day asks the day, the meal, and together or apart', !!sheet() && sheet().querySelectorAll('fieldset').length === 3);
check('a group defaults to together', document.getElementById('list-how-together').checked);
const day = $$('input[name="list-day"]', sheet())[2];
day.checked = true; day.dispatchEvent(new window.Event('change'));
const before = writes.length;
byText('button', /^Put on /, sheet()).click();
await settle(80);
const entries = writes.slice(before).filter((w) => w.table === 'weekly_meal_plan' && w.m === 'insert');
check('three real plan entries', entries.length === 3, String(entries.length));
check('all on the same day and meal', new Set(entries.map((e) => `${e.a[0].week_start}${e.a[0].day_of_week}${e.a[0].slot}`)).size === 1);
check('things with no recipe go on as ideas', writes.slice(before).filter((w) => w.table === 'meals' && w.m === 'insert').every((w) => /idea/i.test(w.a[0].method_note || '')));
const dinnerPills = () => pills().filter((p) => !/Mince pies/.test(p.textContent));
check('the list shows the day', dinnerPills().length === 3 && dinnerPills().every((p) => /dinner/.test(p.textContent)));
check('a toast with Undo', /dinner/.test(toastText()));

// Move: the same again on another day updates, never doubles.
pickGroup('Christmas dinner').click();
await settle();
check('all on days: the action says Move', /Move to another day/.test(mount.querySelector('.action-bar button').textContent));
mount.querySelector('.action-bar button').click();
await settle();
const later = $$('input[name="list-day"]', sheet())[4];
later.checked = true; later.dispatchEvent(new window.Event('change'));
const beforeMove = writes.length;
byText('button', /^Put on /, sheet()).click();
await settle(80);
const moved = writes.slice(beforeMove).filter((w) => w.table === 'weekly_meal_plan');
check('moving updates the entries, no new ones', moved.length === 3 && moved.every((w) => w.m === 'update'), moved.map((w) => w.m).join());

// Take one off.
const turkey = () => pills().find((p) => /Turkey/.test(p.textContent));
turkey().click();
await settle();
byText('.list-actions button', /Take off days/).click();
await settle(60);
check('taken off the plan', writes.some((w) => w.table === 'weekly_meal_plan' && w.m === 'delete'));
check('still on the list', pills().length === 4 && !/dinner/.test(turkey().textContent));

// Remove the loose one, then Undo.
const pies = pills().find((p) => /Mince pies/.test(p.textContent));
pies.click();
await settle();
byText('.list-actions button', /^Remove$/).click();
await settle(60);
check('removed', pills().length === 3);
const undo = [...document.querySelectorAll('.toast button')].filter((b) => /Undo/.test(b.textContent)).pop();
check('with Undo', !!undo);
if (undo) { undo.click(); await settle(60); }
check('Undo brings it back', pills().length === 4);
check('nothing on this page is dragged', !mount.querySelector('[draggable="true"]'));

// ---- Back on Lists -----------------------------------------------------------
await open('#/plan-lists', 'planLists.js');
check('the list is listed with what is on days', /2 on days/.test(mount.textContent), mount.textContent.slice(0, 200));

if (typeof cleanup === 'function') cleanup();
if (failures.length) {
  console.log(`FAIL — ${failures.length} of ${checks} checks`);
  for (const f of failures) console.log(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`PASS — ${checks} checks`);
process.exit(0);
