// Tests/planLists.mjs — 30 Nov 2026 v7
// v7: who's cooking — I'll cook on a day.
// v6: things lists ticked off; who can see a list.
// v5: use a list again (its days moved to next year); who's in per day; the
// shopping list asked to follow.
// v4: before your meals — soak, marinate, fresh, thaw; ticks kept.
// v3: cooked, not eaten yet — some left over, the freezer, placed as a leftover.
// v2: the next seven days — fill from the pool one a day, swap two days, back to the pool.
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
const plan = [];            // a working weekly_meal_plan
const mealNames = new Map();
let n = 0;
const nextId = () => { n += 1; return `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`; };
function builder(table) {
  const b = {}; let op = 'select'; let payload = null; const eqs = {}; const ins = {};
  for (const m of ['select', 'insert', 'update', 'delete', 'upsert', 'neq', 'gt', 'gte', 'lt', 'lte', 'order', 'limit', 'range', 'is', 'not', 'or', 'match', 'filter', 'ilike']) {
    b[m] = (...a) => {
      if (['insert', 'upsert', 'update', 'delete'].includes(m)) { op = m; payload = a[0]; writes.push({ table, m, a }); }
      return b;
    };
  }
  b.eq = (k, v) => { eqs[k] = v; return b; };
  b.in = (k, v) => { ins[k] = v; return b; };
  b.single = () => b; b.maybeSingle = () => b;
  b.then = (res, rej) => {
    let out = { data: [], error: null };
    if (table.startsWith('plan_list') || ['prep_done', 'shop_trips', 'shop_trip_moves'].includes(table)) out = missing;
    else if (table === 'households' && op === 'select') out = { data: [{ id: 'h1', name: 'Home' }], error: null };
    else if (table === 'household_members' && op === 'select') out = { data: [
      { id: 'p1', display_name: 'Graeme', portion_factor: 1, user_id: 'u1' }, { id: 'p2', display_name: 'Ellie', portion_factor: 0.5, user_id: 'u2' }], error: null };
    else if (table === 'weekly_meal_plan') {
      if (op === 'insert') { const row = { id: nextId(), ...payload, meals: { id: payload.meal_id, ...(mealNames.get(payload.meal_id) || { name: 'A meal' }) } }; plan.push(row); out = { data: row, error: null }; }
      else if (op === 'update' && ins.id) { const rows = plan.filter((r) => ins.id.includes(r.id)); rows.forEach((r) => Object.assign(r, payload)); out = { data: rows, error: null }; }
      else if (op === 'update') { const row = plan.find((r) => r.id === eqs.id); out = row ? (Object.assign(row, payload), { data: row, error: null }) : { data: null, error: { code: 'PGRST116', message: 'no rows' } }; }
      else if (op === 'delete') { const i = plan.findIndex((r) => r.id === eqs.id); if (i >= 0) plan.splice(i, 1); out = { data: null, error: null }; }
      else out = { data: plan.filter((r) => (!eqs.week_start || r.week_start === eqs.week_start) && (!ins.id || ins.id.includes(r.id))), error: null };
    } else if (op === 'insert' || op === 'update') {
      const row = { id: nextId(), ...(payload || {}) };
      if (table === 'meals' && payload && payload.name) mealNames.set(row.id, { name: payload.name, method_note: payload.method_note || null });
      out = { data: row, error: null };
    } else if (op === 'delete') out = { data: null, error: null };
    return Promise.resolve(out).then(res, rej);
  };
  return b;
}
globalThis.__HOME_OS_SUPABASE_STUB__ = { from: builder, auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } }, error: null }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } };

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

check('next year, same day', L.sameDayNextYear('2026-12-24') === '2027-12-24');
check('29 February has no twin: the 28th', L.sameDayNextYear('2028-02-29') === '2029-02-28');
check('days move with the date', JSON.stringify(L.copiedDays([{ name: 'Turkey', placed_entry_id: 'x', placed_on: '2026-12-25', placed_slot: 'dinner' }, { name: 'Pies' }], '2026-12-25', '2027-12-25')) === '[{"name":"Turkey","iso":"2027-12-25","slot":"dinner"}]');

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
const $ = (sel) => mount.querySelector(sel);
const $$ = (sel, root = mount) => [...root.querySelectorAll(sel)];
const byText = (sel, re, root = mount) => $$(sel, root).find((node) => re.test(node.textContent));
const sheet = () => document.querySelector('.sheet');
const pills = () => $$('.list-pill');
const pickGroup = (name) => $$('.list-group').find((g) => g.querySelector('h2') && (g.querySelector('h2').textContent === name || g.querySelector('h2').textContent.startsWith(`${name} · `))).querySelector('.list-group-pick');
const toastText = () => [...document.querySelectorAll('.toast')].map((t) => t.textContent).join(' | ');

await open('#/plan-lists', 'planLists.js');
check('first visit: lists to start from, not a blank page', $$('.lists-starter').length >= 2);
check('New list is one button beside the title', !!byText('.list-title-row button', /^New list$/) && !document.getElementById('list-new-name'));
(byText('.lists-starter', /Christmas/) || { click: async () => { const r = await L.createList({ title: 'Christmas', occasion_date: '2026-12-25' }); window.location.hash = `#/plan-list?id=${r.data.id}`; } }).click();
await settle(80);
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
check('and the loose one apart', !!byText('.list-group h2', /Not on a day yet/));

pickGroup('Christmas dinner').click();
await settle();
check('a whole group chosen in one tap', /3 chosen/.test(mount.textContent));
mount.querySelector('.action-bar button').click();
await settle();
check('Put on a day asks the day, the meal, and together or apart', !!sheet() && sheet().querySelectorAll('fieldset').length === 3);
check('a group defaults to together', document.getElementById('list-how-together').checked);
const day = $$('input[name^="day-"]', sheet())[2];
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
const later = $$('input[name^="day-"]', sheet())[4];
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

// Use it again: next Christmas, same days.
await open(hash, 'planList.js');
byText('button', /^Edit$/).click();
await settle();
byText('button', /Use this list again/, sheet()).click();
await settle(60);
const copyDate = document.getElementById('list-copy-date');
check('the copy dates itself next year', copyDate.value === L.sameDayNextYear(L.readListsNow().lists.find((l) => l.id === listId).occasion_date), copyDate.value);
check('on Hearth, keeping the days is ticked', document.getElementById('list-copy-keep').checked);
check('and it shows where things will go', /For example, .* on /.test(document.getElementById('list-copy-days').textContent));
const beforeCopy = writes.length;
byText('button', /Make the copy/, sheet()).click();
await settle(150);
const copyHash = window.location.hash;
check('opens the copy', /^#\/plan-list\?id=/.test(copyHash) && copyHash !== hash);
const copied = writes.slice(beforeCopy).filter((w) => w.table === 'weekly_meal_plan' && w.m === 'insert');
check('its two things on next year\'s days', copied.length === 2 && copied.every((w) => w.a[0].week_start.startsWith(String(new Date().getFullYear() + 1)) || w.a[0].week_start > `${new Date().getFullYear()}-12-31`), copied.map((w) => w.a[0].week_start).join());
check('together still: same day and meal', new Set(copied.map((w) => w.a[0].week_start + w.a[0].day_of_week)).size === 1);
await open(copyHash, 'planList.js');
check('the copy has all four things', pills().length === 4);

// ---- A things list: presents, ticked off, hidden from Ellie -------------------
check('who sees it, in words', L.visibilityWords({ visibility: 'hidden', hidden_from: ['p2'] }, [{ id: 'p2', display_name: 'Ellie' }]) === 'Hidden from Ellie' && L.visibilityWords({ visibility: 'private' }) === 'Only you');
check('hidden from nobody is everyone', L.cleanList({ title: 'x', visibility: 'hidden', hidden_from: [] }).visibility === 'household');
check('whoever made it decides', L.canManage({ user_id: 'u1' }, 'u1') && !L.canManage({ user_id: 'u1' }, 'u2') && L.canManage({ user_id: null }, 'u2'));
await open('#/plan-lists', 'planLists.js');
await settle(60);
byText('.list-title-row button', /^New list$/).click();
await settle();
check('a choice of meals or things to tick off', !!document.getElementById('list-kind-things'));
check('the first visit offers a Presents list too', L.STARTERS.some((x) => x.title === 'Presents' && x.kind === 'things'));
document.getElementById('list-new-name').value = 'Presents';
const thingsKind = document.getElementById('list-kind-things');
thingsKind.checked = true; thingsKind.dispatchEvent(new window.Event('change'));
document.querySelector('.lists-new').dispatchEvent(new window.Event('submit', { cancelable: true }));
await settle(80);
const presentsHash = window.location.hash;
await open(presentsHash, 'planList.js');
await settle(60);
box.value = '';
document.getElementById('list-add-text').value = 'Lego set\nBook';
mount.querySelector('.list-add').dispatchEvent(new window.Event('submit', { cancelable: true }));
await settle(60);
const thingBoxes = () => $$('.list-things input[type="checkbox"]');
check('things are real checkboxes, not pills', thingBoxes().length === 2 && !mount.querySelector('.list-pill'));
check('no Put on a day for things', mount.querySelector('.action-bar').hidden);
thingBoxes()[0].click();
await settle(60);
check('ticked off, and counted', /1 of 2 done/.test(mount.querySelector('.list-meta').textContent));
byText('.list-thing-edit', /Edit/).click();
await settle();
document.getElementById('list-thing-group').value = 'Sam';
byText('button', /Put in this group/, sheet()).click();
await settle(60);
check('grouped by person', !!byText('.list-things-h', /^Sam$/));
byText('button', /^Edit$/).click();
await settle();
check('who can see it: three choices for whoever made it', !!document.getElementById('list-vis-private') && !!document.getElementById('list-vis-hidden'));
const hid = document.getElementById('list-vis-hidden');
hid.checked = true; hid.dispatchEvent(new window.Event('change'));
const hideEllie = document.getElementById('list-hide-p2');
hideEllie.checked = true; hideEllie.dispatchEvent(new window.Event('change'));
byText('button', /^Save$/, sheet()).click();
await settle(60);
check('the list says who it is hidden from', /Hidden from Ellie/.test(mount.querySelector('.list-meta').textContent));
check('a presents list is not a meal pool', !L.poolOf(L.readListsNow().lists, L.readListsNow().items, '2026-11-30').some((g) => g.list.kind === 'things'));

// ---- Back on Lists -----------------------------------------------------------
await open('#/plan-lists', 'planLists.js');
check('the list is listed with what is on days', /2 on days/.test(mount.textContent), mount.textContent.slice(0, 200));

// ---- The next seven days -----------------------------------------------------
const D = await imp('js/views/planDays.js');
const week = D.daysFrom('2026-11-30');
check('seven days from a date, with the plan\'s keys', week.length === 7 && week[6].iso === '2026-12-06' && week[6].day_of_week === 'sun' && week[6].week_start === '2026-11-30');
const fake = [{ id: 'x', week_start: '2026-11-30', day_of_week: 'mon', slot: 'dinner' }, { id: 'y', week_start: '2026-11-30', day_of_week: 'wed', slot: 'lunch' }];
check('a swap trades both days, each way', JSON.stringify(D.swapMoves(fake, week[0], week[2])) === '[{"entry_id":"x","iso":"2026-12-02"},{"entry_id":"y","iso":"2026-11-30"}]');
check('the pool leaves out lists dated further off', L.poolOf([{ id: 'a' }, { id: 'b', occasion_date: '2026-12-25' }], [{ id: 1, list_id: 'a', name: 'x' }, { id: 2, list_id: 'b', name: 'y' }], '2026-11-30').length === 1);

const soon = await L.createList({ title: 'Dinners to have soon' });
await L.addItems(soon.data.id, 'Fajitas\nRisotto');
await open('#/plan-days', 'planDays.js');
await settle(80);
const sections = () => $$('.days-day');
const TODAY = L.dayChoices(new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10), 1)[0].iso;
const dayEl = (i) => sections()[i];
check('seven days, each a section with its date', sections().length === 7 && sections().every((sec) => sec.querySelector('h3')));
check('today is named', /^Today/.test(dayEl(0).querySelector('h3').textContent));
check('the Christmas dinner sits on its day', /Roast potatoes/.test(dayEl(4).textContent) && /Sprouts/.test(dayEl(4).textContent), dayEl(4).textContent);
check('the pool has the dinners, not Christmas', /Fajitas/.test(mount.querySelector('.days-pool').textContent) && !/Turkey/.test(mount.querySelector('.days-pool').textContent));
for (const name of [/Fajitas/, /Risotto/]) byText('.days-pool .list-pill', name).click();
await settle();
check('choosing from the pool: Put on a day', /Put on a day \(2\)/.test(mount.querySelector('.action-bar button').textContent));
mount.querySelector('.action-bar button').click();
await settle();
const d1 = $$('input[type="radio"]', sheet()).find((r) => r.value === L.addDays(TODAY, 1));
d1.checked = true; d1.dispatchEvent(new window.Event('change'));
const spreadBox = document.getElementById('list-how-spread');
spreadBox.checked = true; spreadBox.dispatchEvent(new window.Event('change'));
byText('button', /^Start on /, sheet()).click();
await settle(100);
check('one a day: Fajitas tomorrow, Risotto the day after', /Fajitas/.test(dayEl(1).textContent) && /Risotto/.test(dayEl(2).textContent), dayEl(1).textContent + ' / ' + dayEl(2).textContent);
check('and out of the pool', !/Fajitas|Risotto/.test(mount.querySelector('.days-pool').textContent));

dayEl(1).querySelector('.days-swap').click();
await settle();
byText('.days-swap-to', new RegExp(L.longDay(L.addDays(TODAY, 4))), sheet()).click();
await settle(100);
check('swapped: Fajitas moved to the Christmas dinner\'s day', /Fajitas/.test(dayEl(4).textContent) && /Roast potatoes/.test(dayEl(1).textContent));
const potatoes = L.readListsNow().items.find((i) => i.name === 'Roast potatoes');
check('the list knows where its things went', potatoes.placed_on === L.addDays(TODAY, 1), potatoes.placed_on);
check('Undo on the swap', /Undo/.test(toastText()));

// Who's in: Ellie is out tomorrow and two friends come.
const S = await imp('js/data/listSync.js');
check('moving meals asks the shopping list to follow', S.listSyncPending());
const D2 = await imp('js/views/planDays.js');
check('everyone is no ids; guests add portions', JSON.stringify(D2.dinersPatch([{ id: 'p1', portion_factor: 1 }], [{ id: 'p1' }, { id: 'p2' }], 2)) === '{"member_ids":["p1"],"serves_override":3}' && D2.dinersPatch([{ id: 'p1' }, { id: 'p2' }], [{ id: 'p1' }, { id: 'p2' }], 0).member_ids.length === 0);
const whoBtn = dayEl(1).querySelector('.days-who');
check('a day with meals says who is in', whoBtn && /Who’s in: Everyone/.test(whoBtn.textContent), whoBtn && whoBtn.textContent);
whoBtn.click();
await settle();
const ellie = document.getElementById('days-who-p2');
ellie.checked = false;
document.getElementById('days-who-guests').value = '2';
const beforeWho = writes.length;
byText('button', /^Save$/, sheet()).click();
await settle(150);
const whoWrites = writes.slice(beforeWho).filter((w) => w.table === 'weekly_meal_plan' && w.m === 'update');
check('every meal that day gets it', whoWrites.length === 2 && whoWrites.every((w) => JSON.stringify(w.a[0].member_ids) === '["p1"]' && w.a[0].serves_override === 3), JSON.stringify(whoWrites.map((w) => w.a[0])));
check('and the day says so', /Graeme, 3 portions/.test(dayEl(1).querySelector('.days-who').textContent));

// Who's cooking: one tap.
const C = await imp('js/data/claims.js');
check('cook words', C.cookWords(null) === 'Nobody’s cooking yet' && C.cookWords('p2', [{ id: 'p2', display_name: 'Ellie' }]) === 'Ellie’s cooking' && C.cookWords('p1', [], 'p1') === 'You’re cooking');
check('a day says nobody is cooking yet', /Nobody’s cooking yet/.test(dayEl(1).querySelector('.days-cook').textContent));
const beforeCook = writes.length;
byText('.days-cook button', /I’ll cook/, dayEl(1)).click();
await settle(100);
const cookWrite = writes.slice(beforeCook).find((w) => w.table === 'weekly_meal_plan' && w.m === 'update');
check('I\'ll cook writes me on that day\'s meals', cookWrite && cookWrite.a[0].cook_member_id === 'p1');
check('and says so, plainly', /You’re cooking/.test(dayEl(1).querySelector('.days-cook').textContent));
check('no I\'ll cook once it is me', !byText('.days-cook button', /I’ll cook/, dayEl(1)));

byText('.days-day .list-pill', /Fajitas/).click();
await settle();
check('one meal chosen: Move, Back to the pool, Open the recipe hidden for an idea', /Move \(1\)/.test(mount.querySelector('.action-bar button').textContent) && $('.list-actions a').hidden);
byText('.list-actions button', /Back to the pool/).click();
await settle(100);
check('back in the pool, off its day', /Fajitas/.test(mount.querySelector('.days-pool').textContent) && !/Fajitas/.test(dayEl(4).textContent));

// ---- Cooked, not eaten yet ------------------------------------------------------
check('fridge leftovers: two days', L.useByDefault('fridge', '2026-11-30') === '2026-12-02');
check('freezer: three months', L.useByDefault('freezer', '2026-11-30') === '2027-02-28');
check('eat today, in words', /eat today/.test(L.cookedNote({ kept: 'fridge', portions: 1, use_by: '2026-11-30' }, '2026-11-30')));
check('a passed date is said plainly, not as a failure', /was .* check it first/.test(L.cookedNote({ kept: 'fridge', use_by: '2026-11-28' }, '2026-11-30')));
check('a list item is not cooked', !L.isCooked({ name: 'x' }) && L.cleanItem({ name: 'x', portions: 3 }).portions === null);
const risottoPill = byText('.days-day .list-pill', /Risotto/);
risottoPill.click();
await settle();
check('a meal that was made offers Some left over', !byText('.list-actions button', /Some left over/).hidden);
byText('.list-actions button', /Some left over/).click();
await settle();
check('eat-by filled in for the fridge', document.getElementById('cooked-use-by').value === L.useByDefault('fridge', TODAY));
document.getElementById('cooked-portions').value = '2';
byText('button', /Put it in the pool/, sheet()).click();
await settle(80);
const poolText = () => mount.querySelector('.days-pool').textContent;
check('the leftovers lead the pool, in words', /^Not on a day yetAdd what’s cookedCooked, ready to eatRisotto/.test(poolText()) && /Fridge, 2 portions, eat by/.test(poolText()), poolText().slice(0, 160));
byText('.days-add-cooked', /Add what/).click();
await settle();
document.getElementById('cooked-name').value = 'Lasagne';
const freezer = document.getElementById('cooked-kept-freezer');
freezer.checked = true; freezer.dispatchEvent(new window.Event('change'));
check('the freezer changes the date', document.getElementById('cooked-use-by').value === L.useByDefault('freezer', TODAY));
byText('button', /Put it in the pool/, sheet()).click();
await settle(80);
check('the soonest to eat comes first', poolText().indexOf('Risotto') < poolText().indexOf('Lasagne'));
byText('.days-pool .list-pill', /Lasagne/).click();
await settle();
mount.querySelector('.action-bar button').click();
await settle();
const beforeLasagne = writes.length;
byText('button', /^Put on /, sheet()).click();
await settle(100);
const lasagneEntry = writes.slice(beforeLasagne).find((w) => w.table === 'weekly_meal_plan' && w.m === 'insert');
check('placed as a leftover: never bought or cooked again', lasagneEntry && lasagneEntry.a[0].is_leftover === true);
check('and a word about the freezer', /out of the freezer the night before/.test(toastText()));
check('it says leftovers on its day', /Lasagne.*leftovers/.test(dayEl(0).textContent), dayEl(0).textContent);

// ---- Before your meals ------------------------------------------------------------
const P = await imp('js/lib/prepAhead.js');
check('fresh coriander keeps 3 days', P.keepsFor('Coriander') === 3);
check('ground coriander, seeds, smoked salmon keep longer', P.keepsFor('ground coriander') === null && P.keepsFor('coriander seeds') === null && P.keepsFor('smoked salmon') === null);
check('fish keeps 2 days; an onion is not flagged', P.keepsFor('salmon fillets') === 2 && P.keepsFor('onion') === null);
check('soak overnight: the day before', JSON.stringify(P.ruleFor('Soak the chickpeas overnight.')) === '{"label":"Soak","before":1}');
check('a 20-minute soak is not a job ahead', P.ruleFor('Soak the rice for 20 minutes.') === null);
check('marinate: earlier the same day; overnight: the day before', P.ruleFor('Marinate the chicken for 2 hours.').before === 0 && P.ruleFor('Marinate overnight in the fridge.').before === 1);
check('library tokens read as words', P.stepWords('Soak {{ing:chickpeas-dried}} overnight') === 'Soak chickpeas overnight');
const curry = { id: 'e1', meal_id: 'm1', week_start: '2026-11-30', day_of_week: 'fri', slot: 'dinner', meals: { name: 'Chana masala' } };
const jobs = P.prepJobs({
  entries: [curry, { id: 'e2', meal_id: 'm1', week_start: '2026-11-30', day_of_week: 'sat', slot: 'lunch', is_leftover: true, meals: { name: 'Chana masala' } }],
  stepsByMeal: new Map([['m1', [{ instruction: 'Soak the chickpeas overnight.' }, { instruction: 'Fry the onion.' }]]]),
  foodsByMeal: new Map([['m1', ['Coriander', 'Onion']]]),
  todayIso: '2026-11-30', dayWord: L.shortDay
});
check('soak on Thursday for Friday', jobs.some((j) => j.kind === 'prep' && j.iso === '2026-12-03' && /Soak: Soak the chickpeas overnight/.test(j.text)));
check('coriander from Tuesday, three days before', jobs.some((j) => j.kind === 'fresh' && j.iso === '2026-12-01' && /coriander/.test(j.text)));
check('leftovers ask for nothing', jobs.length === 2, String(jobs.length));
check('every job says what it is for', jobs.every((j) => /for Chana masala, Fri 4 Dec dinner/.test(j.forText)));
const lateJobs = P.prepJobs({ entries: [{ ...curry, week_start: '2026-11-30', day_of_week: 'mon' }], stepsByMeal: new Map([['m1', [{ instruction: 'Soak overnight.' }]]]), todayIso: '2026-11-30' });
check('a job whose day has gone shows today, marked late, not as a failure', lateJobs[0].iso === '2026-11-30' && lateJobs[0].late);

await open('#/plan-days', 'planDays.js');
await settle(150);
const prep = mount.querySelector('.days-prep');
check('the freezer lasagne asks to be taken out', prep && !prep.hidden && /Lasagne out of the freezer/.test(prep.textContent), prep && prep.textContent);
check('as a real, labelled checkbox', prep && $$('.prep-job input[type="checkbox"]', prep).every((b) => mount.querySelector(`label[for="${b.id}"]`)));
hearth.setHearthForTests(false);
await open('#/plan-days', 'planDays.js');
await settle(150);
const freePrep = mount.querySelector('.days-prep');
check('Free: one quiet line about Hearth, no jobs listed', freePrep && /Hearth spotted 1 thing to do ahead/.test(freePrep.textContent) && !freePrep.querySelector('.prep-box'), freePrep && freePrep.textContent);
hearth.setHearthForTests(true);
await open('#/plan-days', 'planDays.js');
await settle(150);
const tick = mount.querySelector('.days-prep .prep-box');
if (tick) { tick.click(); await settle(); }
check('ticked stays ticked when the page comes back', (await (async () => { await open('#/plan-days', 'planDays.js'); await settle(150); const b = mount.querySelector('.days-prep .prep-box'); return b && b.checked; })()));

// ---- Plan, one day at a time (30 Nov 2026) ---------------------------------
// Graeme: "look how long that is. Not an apple design." The tab opens on
// one day at a time (views/planHome.js); the grid only when asked for by
// name; the whole week with the pool from the ••• menu.
{
  const P = await imp('js/views/planThisWeek.js');
  check('the Plan tab opens on the day view', P.planPageFor('#/plan-this-week', {}) === 'days');
  check('the grid when asked for by name', P.planPageFor('#/plan-this-week?week=this', {}) === 'grid-this' && P.planPageFor('#/plan-this-week?week=next&fill=1', {}) === 'grid-next');
  check('a meal chosen for a grid square goes back to the grid', P.planPageFor('#/plan-this-week', { mealId: 'm1', origin: 'week' }) === 'grid-this');
  check('a meal chosen from Plan comes back to Plan', P.planPageFor('#/plan-this-week', { mealId: 'm1', origin: 'home' }) === 'days');
  const Dr = await imp('js/lib/planDraft.js');
  check('and the chooser knows where Plan is', Dr.returnPathFor({ origin: 'home' }) === 'plan-this-week');
  const D3 = await imp('js/views/planDays.js');
  check('whole-week addresses', D3.daysHref(0) === '#/plan-days' && D3.daysHref(2) === '#/plan-days?w=2');
  const H = await imp('js/views/planHome.js');
  check('Free: dinners, and any meal already planned', JSON.stringify(H.slotsFor([], false)) === '["dinner"]' && JSON.stringify(H.slotsFor([{ slot: 'lunch' }], false)) === '["lunch","dinner"]');
  check('Hearth: breakfast, lunch, dinner, snacks and drinks', JSON.stringify(H.slotsFor([], true)) === '["breakfast","lunch","dinner","snack","drink"]');
  check('the app\'s own lists do not count against Free', L.countedLists([{ title: 'A' }, { title: 'Cooked, ready to eat' }, { title: 'Not on a day yet' }, { title: 'B', archived: true }]) === 1);

  hearth.setHearthForTests(true);
  await open('#/plan-this-week', 'planThisWeek.js');
  await settle(200);
  check('Plan is called Plan', $('h1') && $('h1').textContent === 'Plan');
  check('no back link on the tab itself', !$('.back-link'));
  check('Hearth looks like Hearth', !!$('.plan-home.is-hearth') && /Hearth/.test($('.plan-home-badge').textContent));
  const dayBtns = $$('.plan-home-daybtn');
  check('seven days across, today first and pressed', dayBtns.length === 7 && dayBtns[0].getAttribute('aria-current') === 'date' && dayBtns[0].getAttribute('aria-pressed') === 'true');
  check('each day says whether anything is planned', dayBtns.every((b) => /planned/.test(b.getAttribute('aria-label'))));
  check('one day shown: Today', $('#plan-home-day-h').textContent === 'Today');
  // 12 Dec 2026: dinner leads; the other meals are small + buttons (quick-use fix plan).
  check('Hearth plans breakfast, lunch, dinner, snacks and drinks: dinner leads, the rest one tap away',
    $$('.plan-home-day .plan-home-slot').some((n) => n.textContent === 'Dinner')
    && ['Breakfast', 'Lunch', 'Snacks', 'Drinks'].every((w) => $$('.plan-home-day .plan-home-quiet-add').some((n) => n.textContent === `+ ${w}`)
      || $$('.plan-home-day .plan-home-slot').some((n) => n.textContent === w)));
  dayBtns[1].click();
  await settle();
  check('tapping a day shows that day', $('#plan-home-day-h').textContent === 'Tomorrow' && $$('.plan-home-daybtn')[1].getAttribute('aria-pressed') === 'true');
  check('focus stays on the day tapped', document.activeElement && document.activeElement.dataset.iso === $$('.plan-home-daybtn')[1].dataset.iso);
  check('Lists is one row', $$('.plan-home-lists a').length === 1 && $('.plan-home-lists a').getAttribute('href') === '#/plan-lists');
  check('one primary action', $$('.action-bar button, .action-bar a').length === 1);
  // 3 Dec 2026: Later moves the seven days on a week; Earlier comes back.
  const laterBtn = $$('.plan-home-weekbtn').find((b) => /Later/.test(b.textContent));
  // 15 Dec 2026: Earlier is there too, to look back at last week.
  check('Later and Earlier are both there on this week', !!laterBtn && $$('.plan-home-weekbtn').find((b) => /Earlier/.test(b.textContent)).hidden === false);
  const firstBefore = $$('.plan-home-daybtn')[0].dataset.iso;
  laterBtn.click();
  await settle(200);
  const firstAfter = $$('.plan-home-daybtn')[0].dataset.iso;
  check('Later shows the seven days after', Math.round((Date.parse(firstAfter) - Date.parse(firstBefore)) / 86400000) === 7 && !$$('.plan-home-daybtn')[0].hasAttribute('aria-current'));
  $$('.plan-home-weekbtn').find((b) => /Earlier/.test(b.textContent)).click();
  await settle(200);
  check('Earlier comes back to this week', $$('.plan-home-daybtn')[0].dataset.iso === firstBefore);
  $$('.plan-home-weekbtn').find((b) => /Earlier/.test(b.textContent)).click();
  await settle(200);
  const backDays = $$('.plan-home-daybtn');
  check('Earlier again shows the seven days before, landing on yesterday',
    Math.round((Date.parse(firstBefore) - Date.parse(backDays[0].dataset.iso)) / 86400000) === 7
    && backDays[6].getAttribute('aria-pressed') === 'true' && $('#plan-home-day-h').textContent === 'Yesterday', $('#plan-home-day-h').textContent);
  laterBtn.click();
  await settle(200);
  check('Later comes forward to this week again', $$('.plan-home-daybtn')[0].dataset.iso === firstBefore);
  check('a week is counted from today', H.weekOffsetFor('2026-12-10', '2026-12-03') === 1 && H.weekOffsetFor('2026-12-09', '2026-12-03') === 0 && H.weekOffsetFor('2026-12-01', '2026-12-03') === -1 && H.weekOffsetFor('2026-10-01', '2026-12-03') === -4);
  check('yesterday is called Yesterday', H.dayTitle('2026-12-02', '2026-12-03') === 'Yesterday');
  check('the range reads plainly', H.rangeWords([{ iso: '2026-12-29' }, { iso: '2027-01-04' }]) === '29 December to 4 January');
  // Sides: chips with sea bass, no recipe needed.
  const fish = { slot: 'dinner', meals: { name: 'Sea bass', method_note: null } };
  const chips = { slot: 'dinner', meals: { name: 'Chips', method_note: (await imp('js/data/mealIdeas.js')).IDEA_NOTE } };
  const ms = H.mainsAndSides([chips, fish]);
  check('the recipe leads, the idea goes with it', ms.mains[0] === fish && ms.sides[0] === chips);
  check('all ideas: the first leads', H.mainsAndSides([chips]).mains[0] === chips && H.mainsAndSides([chips]).sides.length === 0);
  check('sides from taps and words, no repeats', JSON.stringify(H.sideNames('peas, chips,  gravy', ['Chips'])) === '["Chips","Peas","Gravy"]');
  const withMeal = $$('.plan-home-daybtn').findIndex((b) => !/nothing planned/.test(b.getAttribute('aria-label')));
  if (withMeal >= 0) {
    $$('.plan-home-daybtn')[withMeal].click();
    await settle();
    // 4 Dec 2026: a planned meal is a plate; its row opens the plate.
    const row = $('.plan-home-day a.plan-home-row');
    check('a planned meal opens its plate', !!row && /^#\/plan-plate\?d=\d{4}-\d{2}-\d{2}&s=[a-z]+$/.test(row.getAttribute('href')));
  }
  check('the range opens a calendar', $('.plan-home-weeklabel').tagName === 'BUTTON' && $('.plan-home-weeklabel').getAttribute('aria-haspopup') === 'dialog');
  const firstShown = $$('.plan-home-daybtn')[0].dataset.iso;
  $('.plan-home-weeklabel').click();
  await settle();
  const calDays = sheet() ? [...sheet().querySelectorAll('.plan-cal-day')] : [];
  check('the calendar shows the month, today marked, past days shut', calDays.length >= 28 && calDays.some((b) => b.getAttribute('aria-current') === 'date') && calDays.filter((b) => b.disabled).length < calDays.length);
  const nextMonth = sheet() && sheet().querySelector('.plan-cal-nav[aria-label="The month after"]');
  if (nextMonth) { nextMonth.click(); await settle(); }
  const pick = sheet() ? [...sheet().querySelectorAll('.plan-cal-day:not(:disabled)')][20] : null;
  if (pick) { pick.click(); await settle(200); }
  check('a day next month: Plan moves to its week, that day chosen', !!pick && $$('.plan-home-daybtn')[0].dataset.iso !== firstShown && $$('.plan-home-daybtn').some((b) => b.getAttribute('aria-pressed') === 'true'));
  $$('.plan-home-weekbtn').find((b) => /Earlier/.test(b.textContent)).click();
  await settle(200);
  check('a swipe right to left is the week after', H.swipeDirection(-80, 10) === 'next' && H.swipeDirection(80, 10) === 'back' && H.swipeDirection(-30, 0) === '' && H.swipeDirection(-80, 70) === '');
  check('a month is Monday to Sunday', H.monthGrid('2026-12').weeks[0][0] === null && H.monthGrid('2026-12').weeks[0][1] === '2026-12-01' && H.monthGrid('2026-12').title === 'December 2026');
  check('months move across a year', H.shiftMonth('2026-12', 1) === '2027-01' && H.shiftMonth('2027-01', -1) === '2026-12');
  $('.plan-home-more').click();
  await settle();
  check('the rest is under •••', ['Update the shopping list', 'The whole week', 'See as a grid', 'Weeks ahead'].every((t) => !!byText('button', new RegExp(t), sheet())));
  const close2 = sheet().querySelector('.sheet-close, [aria-label="Close"]');
  if (close2) close2.click();
  await settle();

  // Wave 3: Fill opens on Plan itself, as a sheet.
  const FS = await imp('js/components/fillSheet.js');
  const sevenDays = D3.daysFrom('2026-11-30');
  check('Fill reads Plan\'s days as the picker needs them', FS.pickerDays(sevenDays)[0].value === 'mon' && FS.pickerDays(sevenDays)[0].weekStart === '2026-11-30');
  check('and only the meals on those days', FS.entriesIn(sevenDays, [{ week_start: '2026-11-30', day_of_week: 'tue' }, { week_start: '2026-11-23', day_of_week: 'tue' }]).length === 1);
  $('.plan-home-more').click();
  await settle();
  byText('button', /Fill the open dinners/, sheet()).click();
  await settle(200);
  check('Fill the open dinners opens here, not on the grid', !!sheet() && /Fill the open dinners/.test(sheet().textContent) && !/week=this/.test(window.location.hash), window.location.hash);
  const close3 = sheet() && sheet().querySelector('.sheet-close');
  if (close3) close3.click();
  await settle();

  hearth.setHearthForTests(false);
  await open('#/plan-this-week', 'planThisWeek.js');
  await settle(200);
  check('Free looks like Free', !$('.plan-home.is-hearth') && !$('.plan-home-badge'));
  check('Free says what Hearth adds, once, quietly', $$('.plan-home-free').length === 1);
  check('Free never sees a Hearth suggestion or jobs', !$('.plan-home-suggest') && $('.plan-home-prep').hidden);
  const room = await L.mayStartList();
  check('Free keeps three lists at a time', room.limit === 3 && room.ok === (room.used < 3), JSON.stringify(room));
  hearth.setHearthForTests(true);
  check('Hearth keeps any number', (await L.mayStartList()).ok);
  const hc = await imp('js/data/hearth.js');
  check('every new Hearth line has its words', ['fillWeek', 'dayNutrition', 'hiddenLists', 'lists'].every((k) => typeof hc.WHAT_HEARTH_ADDS[k] === 'string'));
}

// ---- 30 Nov 2026: starters near their date; Edit beside the name ----------
{
  const V = await imp('js/views/planLists.js');
  const titles = (d) => V.startersFor(d).map((x) => x.title);
  check('Christmas is offered in the eight weeks before it', titles('2026-11-30').includes('Christmas') && titles('2026-11-30').includes('Presents'));
  check('and not in the summer', !titles('2026-07-01').includes('Christmas') && !titles('2026-07-01').includes('Presents') && titles('2026-07-01').includes('Dinners to have soon'));
}

// ---- Graeme, 30 Nov 2026: "I still can't edit or delete lists created" ----
{
  hearth.setHearthForTests(true);
  const made = await L.createList({ title: 'Mrs', kind: 'things' });
  await open(`#/plan-list?id=${made.data.id}`, 'planList.js');
  await settle(120);
  const edit = byText('button', /^Edit$/);
  check('Edit is beside the name', !!edit && !!edit.closest('.list-title-row'));
  const sendBtn = document.querySelector('.list-title-row button[aria-label="Send or download this list"]');
  check('Send sits beside Edit (13 Dec 2026)', !!sendBtn);
  // 19 Dec 2026: Send opens a sheet with the text, Send and Download as text.
  if (sendBtn) {
    sendBtn.click();
    await settle(40);
    const sheet = document.querySelector('.sheet[role="dialog"]');
    check('Send opens a sheet with the list as text', !!sheet && /^Mrs/.test(sheet.querySelector('.list-send-text')?.textContent || ''));
    check('the sheet offers Download as text', !!sheet && [...sheet.querySelectorAll('button')].some((b) => b.textContent === 'Download as text'));
    sheet?.querySelector('.sheet-close, button[aria-label^="Close"]')?.click();
    await settle(40);
  }
  edit.click();
  await settle();
  const t = document.getElementById('list-edit-title');
  check('Edit opens on the name', !!t && t.value === 'Mrs');
  t.value = 'Mrs Wright presents'; t.dispatchEvent(new window.Event('input'));
  byText('button', /^Save$/, sheet()).click();
  await settle(150);
  check('renamed on the page', $('h1').textContent === 'Mrs Wright presents', $('h1').textContent);
  check('renamed in the lists', L.readListsNow().lists.find((l) => l.id === made.data.id).title === 'Mrs Wright presents');
  byText('button', /^Edit$/).click();
  await settle();
  byText('button', /^Delete list$/, sheet()).click();
  await settle();
  const yes = [...document.querySelectorAll('.dialog button')].find((b) => b.textContent === 'Delete');
  check('Delete asks first', !!yes);
  if (yes) yes.click();
  await settle(150);
  check('deleted: gone from your lists', L.readListsNow().lists.find((l) => l.id === made.data.id).archived === true);
}

// ---- 4 Dec 2026: shopping days for an event list ------------------------------
{
  const L6 = await imp('js/data/planLists.js');
  const ES = await imp('js/data/eventShopping.js');
  const shop = L6.cleanShopping({ days: [{ id: 'b', on: '2026-12-23', label: 'Fresh things' }, { id: 'a', on: '2026-12-19', label: 'Big shop' }, { id: 'x', on: 'nonsense' }], moved: { f1: 'b', f2: 'gone' } });
  check('shopping days: tidied, soonest first, bad ones dropped', shop.days.map((d) => d.id).join() === 'a,b' && JSON.stringify(shop.moved) === '{"f1":"b"}');
  check('no days is no shopping', L6.cleanShopping({ days: [] }) === null && L6.cleanShopping(null) === null && L6.cleanShopping('{"days":[{"id":"a","on":"2026-12-19"}]}').days.length === 1);
  check('a list keeps its shopping days', L6.cleanList({ id: 'l', title: 'Christmas', shopping: { days: [{ id: 'a', on: '2026-12-19', label: 'Big shop' }] } }).shopping.days[0].label === 'Big shop');
  const days = shop.days;
  check('Free: everything on the first day before the meal', ES.dayFor('f9', '2026-12-25', days, {}, { keeps: 3, auto: false }) === 'a');
  check('Hearth: fresh things on a day close enough to keep', ES.dayFor('f9', '2026-12-25', days, {}, { keeps: 3, auto: true }) === 'b' && ES.dayFor('f9', '2026-12-25', days, {}, { keeps: null, auto: true }) === 'a');
  check('moved by hand wins', ES.dayFor('f1', '2026-12-25', days, { f1: 'b' }, { auto: false }) === 'b');
  check('a meal before every shopping day: the first day', ES.dayFor('f9', '2026-12-10', days, {}, { auto: true }) === 'a');
  const lists = [{ id: 'l1', shopping: shop, archived: false }, { id: 'l2', shopping: null, archived: false }];
  const items = [{ id: 'i1', list_id: 'l1', name: 'Turkey', placed_entry_id: 'e1', placed_on: '2026-12-25', position: 0 },
    { id: 'i2', list_id: 'l2', name: 'Pasta', placed_entry_id: 'e2', placed_on: '2026-12-26', position: 0 },
    { id: 'i3', list_id: 'l1', name: 'Trifle', position: 1 }];
  const ids = ES.eventEntryIds(lists, items);
  check('only meals on a list with shopping days are left to those days', ids.has('e1') && !ids.has('e2') && ids.size === 1);
  check('counts read plainly', ES.countWords(0) === 'nothing yet' && ES.countWords(1) === '1 thing' && ES.countWords(12) === '12 things');
  const made = await L6.createList({ title: 'Christmas food', occasion_date: '2026-12-25' });
  await open(`#/plan-list?id=${made.data.id}`, 'planList.js');
  await settle(150);
  // 15 Dec 2026: the household's shopping days, set by date alone.
  const ST = await imp('js/data/shopTrips.js');
  ST.setDays([]);
  check('a food list shows Shopping days with one way to add them', !!$('#list-shop-h') && !!byText('button', /^Add days$/));
  const p2 = (n) => String(n).padStart(2, '0');
  const ahead = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
  await L6.updateList(made.data.id, { shopping: { days: [{ id: 'd1', on: ahead(4), label: 'Big shop' }, { id: 'd2', on: ahead(7), label: 'Fresh things' }] } });
  await open(`#/plan-list?id=${made.data.id}`, 'planList.js');
  await settle(300);
  check('days set on the list before join the household’s', ST.shopDays(ahead(0)).join() === `${ahead(4)},${ahead(7)}`, ST.shopDays(ahead(0)).join());
  check('and the list no longer keeps its own', !L6.readListsNow().lists.find((l) => l.id === made.data.id).shopping);
  check('the days read as dates', new RegExp(`${L6.shortDay(ahead(4))} and ${L6.shortDay(ahead(7))}`).test($('.list-shop').textContent), $('.list-shop').textContent);
  byText('button', /^Change$/).click();
  await settle();
  check('Change opens one short sheet: each day with Remove, and Add a day', !!sheet() && sheet().querySelectorAll('.shop-days-row').length === 2 && !!sheet().querySelector('label[for="shop-day-new"]') && !!byText('button', /^Add$/, sheet()));
  check('Remove names its day', byText('button', /^Remove$/, sheet()).getAttribute('aria-label') === `Remove ${L6.longDay(ahead(4))}`);
  const dateIn = sheet().querySelector('#shop-day-new');
  dateIn.value = ahead(2);
  byText('button', /^Add$/, sheet()).click();
  await settle();
  check('a day added goes in date order', ST.shopDays(ahead(0)).join() === `${ahead(2)},${ahead(4)},${ahead(7)}`);
  byText('button', /^Remove$/, sheet()).click();
  await settle();
  check('a day removed', ST.shopDays(ahead(0)).join() === `${ahead(4)},${ahead(7)}`);
  const closeS = sheet() && sheet().querySelector('.sheet-close, [aria-label="Close"]');
  if (closeS) closeS.click();
  await settle();
  ST.setDays([]);
}

// ---- 15 Dec 2026: a list sorts itself by date ---------------------------------
{
  const PL = await imp('js/views/planList.js');
  const items = [
    { id: 'a', name: 'Trifle' },
    { id: 'b', name: 'Turkey', placed_entry_id: 'e1', placed_on: '2026-12-25', placed_slot: 'dinner' },
    { id: 'c', name: 'Mince pies', placed_entry_id: 'e2', placed_on: '2026-12-20', placed_slot: 'snack' },
    { id: 'd', name: 'Porridge', placed_entry_id: 'e3', placed_on: '2026-12-25', placed_slot: 'breakfast' },
    { id: 'e', name: 'Salmon', group_name: 'Boxing Day', placed_entry_id: 'e4', placed_on: '2026-12-26', placed_slot: 'dinner' },
    { id: 'f', name: 'Cheese board', group_name: 'Boxing Day' }
  ];
  const s = PL.sectionsByDate(items);
  check('days soonest first, groups at their day, not on a day last',
    s.map((x) => `${x.kind}:${x.on || '-'}`).join() === 'day:2026-12-20,day:2026-12-25,group:2026-12-26,loose:-', s.map((x) => `${x.kind}:${x.on}`).join());
  check('within a day, breakfast before dinner', s[1].items.map((i) => i.id).join() === 'd,b');
  check('a group keeps its unplaced things after its placed ones', s[2].items.map((i) => i.id).join() === 'e,f');
  check('nothing placed: one plain section', PL.sectionsByDate([{ id: 'x', name: 'Chilli' }]).length === 1);
}

// ---- 19 Dec 2026: Send this list as text, day by day ---------------------------
{
  const PL = await imp('js/views/planList.js');
  const items = [
    { id: 'a', name: 'Trifle' },
    { id: 'b', name: 'Turkey crown', placed_entry_id: 'e1', placed_on: '2026-12-25', placed_slot: 'dinner' },
    { id: 'd', name: 'Smoked salmon blinis', placed_entry_id: 'e3', placed_on: '2026-12-25', placed_slot: 'breakfast' },
    { id: 'c', name: 'Gammon', placed_entry_id: 'e2', placed_on: '2026-12-24', placed_slot: 'dinner' },
    { id: 'e', name: 'Cheese board', group_name: 'Boxing Day' },
    { id: 'f', name: 'Old idea', removed: true },
    { id: 'g', name: 'Bought', done: true }
  ];
  const text = PL.listText({ title: 'Christmas food', occasion_date: '2026-12-25' }, items);
  const want = ['Christmas food', 'For Friday 25 December', '', 'Thursday 24 December', '• Dinner: Gammon', '',
    'Friday 25 December', '• Breakfast: Smoked salmon blinis', '• Dinner: Turkey crown', '',
    'Not on a day yet', '• Trifle', '• Cheese board (Boxing Day)'].join('\n');
  check('list as text: days soonest first, meal named, not on a day last', text === want, text);
  check('list as text: done and removed things left out', !/Old idea|Bought/.test(text));
  check('list as text: nothing placed reads as a plain list', PL.listText({ title: 'Ideas' }, [{ name: 'Chilli' }]) === 'Ideas\n\nOn the list\n• Chilli');
  check('list as text: an empty list says so', /Nothing on this list yet/.test(PL.listText({ title: 'X' }, [])));
  check('a safe file name', PL.listFileName('Christmas food') === 'Christmas food.txt' && PL.listFileName('Mum & Dad’s / tea?') === 'Mum Dad s tea.txt' && PL.listFileName('') === 'List.txt');
}

// ---- 4 Dec 2026: Free plans for one, Hearth for the household ------------------
{
  const MP = await imp('js/data/mealPlan.js');
  const made = await (await imp('js/data/mealIdeas.js')).createIdea('Portions test');
  const mealId = made.ok ? made.data.id : null;
  if (mealId) {
    hearth.setHearthForTests(false);
    const free = await MP.addPlanEntry({ meal_id: mealId, day_of_week: 'mon', slot: 'dinner', week_start: '2026-12-07' });
    check('Free: a planned meal is for one until you change it', free.ok && free.data.serves_override === 1);
    // 5 Dec 2026: ideas lists.
    check('a list named for a meal holds ideas for it', ['Lunch ideas', 'lunch', 'Lunches', 'Dinner options', 'Breakfast list', 'Snacks'].map((t) => L.ideasSlotOf({ title: t, kind: 'food' })).join() === 'lunch,lunch,lunch,dinner,breakfast,snack');
    check('an event list is not an ideas list', [L.ideasSlotOf({ title: 'Christmas dinner', kind: 'food' }), L.ideasSlotOf({ title: 'Lunch ideas', kind: 'things' }), L.ideasSlotOf({ title: 'Lunch ideas', kind: 'food', archived: true })].every((x) => x === null));
    check('ideas lists do not count towards Free', L.countedLists([{ title: 'Lunch ideas', kind: 'food' }, { title: 'Christmas', kind: 'food' }]) === 1);
    check('the ideas list names itself', L.ideasTitle('lunch') === 'Lunch ideas' && L.ideasTitle('snack') === 'Snack ideas' && L.ideasSlotOf({ title: L.ideasTitle('snack') }) === 'snack');
    // 5 Dec 2026: Free's "Meals are for", set by hand.
    const CF = await imp('js/lib/cookFor.js');
    CF.writeCookFor(4);
    const four = await MP.addPlanEntry({ meal_id: mealId, day_of_week: 'thu', slot: 'lunch', week_start: '2026-12-07' });
    check('Free: once set by hand, new meals are for that many', four.ok && four.data.serves_override === 4 && CF.readCookFor() === 4);
    if (four.ok) await MP.removePlanEntry(four.data.id);
    try { localStorage.removeItem('home-os-cook-for'); } catch { /* fine */ }
    check('Free: never set reads as not set', CF.readCookFor() === null && CF.peopleWords(1) === '1 person' && CF.peopleWords(4) === '4 people');
    const PP = await imp('js/views/planPlate.js');
    const ch = PP.sizeChoices([{ id: 'a', portion_factor: 1 }, { id: 'b', portion_factor: 1 }, { id: 'c', portion_factor: 1 }, { id: 'd', portion_factor: 1 }]);
    check('the plate offers 1 to 6, with everyone named', ch.length === 6 && ch.find((c) => c.value === 4).label === 'Everyone (4)' && ch[0].label === 'Just me (1)');
    check('a family of eight adds everyone', PP.sizeChoices(Array.from({ length: 8 }, (_, i) => ({ id: String(i), portion_factor: 1 }))).at(-1).label === 'Everyone (8)');
    const chosen = await MP.addPlanEntry({ meal_id: mealId, day_of_week: 'tue', slot: 'dinner', week_start: '2026-12-07', serves_override: 3 });
    check('Free: a size you choose is kept', chosen.ok && chosen.data.serves_override === 3);
    hearth.setHearthForTests(true);
    const fam = await MP.addPlanEntry({ meal_id: mealId, day_of_week: 'wed', slot: 'dinner', week_start: '2026-12-07' });
    check('Hearth: sized for the household', fam.ok && (fam.data.serves_override == null));
    for (const e of [free, chosen, fam]) if (e.ok) await MP.removePlanEntry(e.data.id);
  } else {
    check('a meal to plan with exists in the test data', false);
  }
}

// ---- 4 Dec 2026: a meal is a plate ------------------------------------------
{
  const P = await imp('js/lib/plate.js');
  check('a plate has one address per day and meal', P.plateHref('2026-12-02', 'dinner') === '#/plan-plate?d=2026-12-02&s=dinner' && JSON.stringify(P.readPlace('#/plan-plate?d=2026-12-02&s=dinner')) === '{"iso":"2026-12-02","slot":"dinner"}');
  check('a made-up address is refused', P.readPlace('#/plan-plate?d=2026-13-40&s=dinner') === null && P.readPlace('#/plan-plate?d=2026-12-02&s=supper') === null);
  check('the chooser comes back to the plate', (await imp('js/lib/planDraft.js')).returnPathFor({ origin: P.plateOrigin('2026-12-02', 'drink') }) === 'plan-plate?d=2026-12-02&s=drink' && P.placeFromOrigin('plate:2026-12-02:dinner').slot === 'dinner' && P.placeFromOrigin('plate:2026-12-02:x') === null);
  const t = P.timeline([
    { id: 'a', name: 'Wellington', steps: [{ instruction: 'Fry', duration_min: 12 }, { instruction: 'Bake', duration_min: 35 }] },
    { id: 'b', name: 'Broccoli', steps: [{ instruction: 'Cut', duration_min: 2 }, { instruction: 'Steam', duration_min: 4 }] },
    { id: 'c', name: 'Roast potatoes', steps: [] }]);
  check('one recipe: the longest part starts first', t.total === 47 && t.rows[0].part === 'Wellington' && t.rows[0].at === 0);
  check('and every part finishes together', t.rows[t.rows.length - 1].part === 'Broccoli' && t.rows[t.rows.length - 1].at + 4 === 47);
  check('a part with no steps is listed as missing', t.missing.length === 1 && t.missing[0].name === 'Roast potatoes');
  check('a step\'s own words give its time', P.saidMinutes('Bake for 20–25 minutes') === 25 && P.saidMinutes('Simmer for 1 hour') === 60 && P.stepMinutes({ instruction: 'Stir' }) === 0);
  check('typed steps are tidied, empty ones dropped', JSON.stringify(P.cleanSteps([{ instruction: ' Cut into florets ', minutes: '2' }, { instruction: '', minutes: '5' }])) === '[{"instruction":"Cut into florets","duration_min":2}]');
  check('times read as a clock', P.atWords(65) === '1:05' && P.clockWords(70) === '1 hr 10 min' && P.clockWords(45) === '45 min');
  const lib = [{ slug: 'basic-steamed-broccoli', name: 'Steamed broccoli' }, { slug: 'basic-roast-broccoli', name: 'Roast broccoli' },
    { slug: 'broccoli-almonds', name: 'Broccoli with toasted almonds' }, { slug: 'part-x-salsa-verde', name: 'Salsa verde (from Sea bass)', part_of: { slug: 'x' } },
    { slug: 'basic-boiled-basmati-rice', name: 'Boiled basmati rice' }];
  check('typing finds ready-made basics, not whole dishes', JSON.stringify(P.readyMatches(lib, 'broccoli').map((r) => r.slug)) === '["basic-roast-broccoli","basic-steamed-broccoli"]');
  check('and parts of dishes, and plurals', P.readyMatches(lib, 'salsa verde')[0].slug === 'part-x-salsa-verde' && P.readyMatches(lib, 'rices').length === 1 && P.readyMatches(lib, 'b').length === 0);
  check('basics and parts sit beside the main', P.isSideMeal({ library_ref: 'basic-steamed-broccoli' }) && P.isSideMeal({ library_ref: 'part-x-salsa-verde' }) && !P.isSideMeal({ library_ref: 'basic-pan-fried-chicken-breasts' }) && !P.isSideMeal({ library_ref: 'sea-bass-salsa-verde' }));
  const PP = await imp('js/views/planPlate.js');
  const idea = (await imp('js/data/mealIdeas.js')).IDEA_NOTE;
  check('a part says what it is', PP.partNote({ meals: { name: 'Roast potatoes', method_note: idea } }, []) === 'Just the name · add steps or a recipe'
    && PP.partNote({ meals: { name: 'Broccoli', method_note: idea } }, [{ duration_min: 2 }, { duration_min: 4 }]) === 'Your 2 steps · 6 min'
    && PP.partNote({ meals: { name: 'Wellington', prep_minutes: 25, cook_minutes: 45 } }) === 'Recipe · 1 hr 10 min');

  hearth.setHearthForTests(true);
  await open('#/plan-plate?d=2026-12-02&s=dinner', 'planPlate.js');
  await settle(200);
  check('the plate is named for its day and meal', $('h1') && $('h1').textContent === 'Wednesday dinner');
  check('type anything, with a label', !!$('#plate-type') && !!document.querySelector('label[for="plate-type"]'));
  check('+ Meal, + Item and + Out', ['+ Meal', '+ Item', '+ Out'].every((w) => $$('.plate-add-main').some((n) => n.textContent === w)));
  check('an empty plate has nothing to open', !!$('.plate-foot a.btn-primary') && $('.plate-foot a.btn-primary').hidden);
  // 13 Dec 2026 (friction trace N1, N2): one door per meal, everywhere.
  const D = await imp('js/data/mealDoor.js');
  const soup = { id: 'e1', meals: { id: 'm1', name: 'Soup', library_ref: 'xmas-leek-potato-stilton-soup' } };
  const spuds = { id: 'e2', meals: { id: 'm2', name: 'New potatoes', library_ref: 'basic-boiled-new-potatoes' } };
  const one = D.mealDoor([soup], '2026-12-13', 'dinner');
  check('one recipe opens that recipe, as tapping it does', one.kind === 'recipe' && one.text === 'Open the recipe' && one.href === '#/recipe?r=xmas-leek-potato-stilton-soup&e=e1');
  const two = D.mealDoor([spuds, soup], '2026-12-13', 'dinner');
  check('two or more open the timeline, and the main leads', two.kind === 'timeline' && two.text === 'Cook it all, in order' && /plan-cook\?d=2026-12-13&s=dinner/.test(two.href) && two.main === soup);
  check('nothing to cook, nothing to open', D.mealDoor([], '2026-12-13', 'dinner').kind === 'none');
  const C = await imp('js/lib/cameFrom.js');
  check('back names the plate by its day', C.backLabel('#/plan-plate?d=2026-12-13&s=dinner&pick=1') === 'Sunday dinner' && C.backLabel('#/dashboard') === 'Today' && C.backLabel('#/recipe-edit') === null);
  check('going back never reopens a chooser', C.cleanBack('#/plan-plate?d=2026-12-13&s=dinner&pick=1') === '#/plan-plate?d=2026-12-13&s=dinner');
  $$('.plate-add').find((b) => /\+ Item/.test(b.textContent)).click();
  await settle();
  check('+ Item asks how: a name, quick steps or a recipe', !!sheet() && sheet().querySelectorAll('input[type="radio"][name="plate-how"]').length === 3 && !!sheet().querySelector('#plate-item-name'));
  const stepsRadio = sheet() && sheet().querySelector('#plate-how-steps');
  if (stepsRadio) { stepsRadio.checked = true; stepsRadio.dispatchEvent(new window.Event('change')); await settle(); }
  check('quick steps: a step and its minutes, each labelled', !!sheet() && !sheet().querySelector('.plate-steps').hidden && [...sheet().querySelectorAll('.plate-step input')].every((i) => !!sheet().querySelector(`label[for="${i.id}"]`)));
  const closeP = sheet() && sheet().querySelector('.sheet-close, [aria-label="Close"]');
  if (closeP) closeP.click();
  await settle();
  await open('#/plan-cook?d=2026-12-02&s=dinner', 'planCook.js');
  await settle(200);
  check('the meal in order opens, back to the plate', !!$('h1') && !!$('.back-link') && /plan-plate/.test($('.back-link').getAttribute('href')));
  await open('#/plan-plate?d=nonsense&s=dinner', 'planPlate.js');
  await settle();
  check('a broken address says so', /could not be found/.test($('h1').textContent));
}

// ---- 16 Dec 2026: a thing on a list gets its recipe, on the plan too ----------
{
  const p2 = (n) => String(n).padStart(2, '0');
  const ahead = (k) => { const d = new Date(); d.setDate(d.getDate() + k); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
  const made = await L.createList({ title: 'Fish week' });
  await L.addItems(made.data.id, 'Fish pie');
  const item = L.itemsOf(L.readListsNow().items, made.data.id)[0];
  await L.placeItems([item.id], { iso: ahead(4), slot: 'dinner' });
  const placed = L.itemsOf(L.readListsNow().items, made.data.id)[0];
  const oldEntry = placed.placed_entry_id;
  check('placed as an idea first', !!oldEntry && plan.some((r) => r.id === oldEntry));
  const res = await L.linkRecipe(item.id, { id: 'meal-fish-pie', name: 'Fish pie with leeks', from: 'Yours' });
  const after = L.itemsOf(L.readListsNow().items, made.data.id)[0];
  check('linking swaps the plan’s idea for the recipe, same day and slot',
    res.ok && after.meal_id === 'meal-fish-pie' && after.placed_entry_id !== oldEntry && !plan.some((r) => r.id === oldEntry)
    && plan.some((r) => r.id === after.placed_entry_id && r.meal_id === 'meal-fish-pie' && r.slot === 'dinner'), JSON.stringify(after));
  check('and the list shows the recipe’s name', after.name === 'Fish pie with leeks' && after.placed_on === ahead(4));
  await L.relinkEntry(after.placed_entry_id, 'entry-new', { meal_id: 'meal-other', name: 'Smoked fish pie' });
  const relinked = L.itemsOf(L.readListsNow().items, made.data.id)[0];
  check('a recipe chosen on the plate moves the list item with it', relinked.placed_entry_id === 'entry-new' && relinked.meal_id === 'meal-other' && relinked.name === 'Smoked fish pie');

  // The page: choose it, Find a recipe.
  await L.addItems(made.data.id, 'Chicken curry');
  const curry = L.itemsOf(L.readListsNow().items, made.data.id).find((i) => i.name === 'Chicken curry');
  await open(`#/plan-list?id=${made.data.id}`, 'planList.js');
  await settle(300);
  const pill = $$('[data-item]').find((b) => b.dataset.item === curry.id);
  pill.click();
  await settle();
  const find = byText('.list-actions button', /^Find a recipe$/);
  check('choosing a thing with no recipe offers Find a recipe', !!find && !find.hidden);
  find.click();
  await settle(300);
  check('the sheet looks for its name at once, and offers to write one', !!sheet() && /Chicken curry/.test(sheet().textContent)
    && /recipe-edit\?name=Chicken%20curry&list=.+&item=/.test(byText('a', /Write it/, sheet()).getAttribute('href')), sheet() && sheet().textContent);
  const R = await imp('js/views/recipeEditor.js');
  check('the editor reads where to link back', JSON.stringify(R.linkFromHash('#/recipe-edit?name=X&list=L1&item=I1')) === '{"list":"L1","item":"I1"}' && R.linkFromHash('#/recipe-edit?name=X') === null);
  const closeF = sheet() && sheet().querySelector('.sheet-close, [aria-label="Close"]');
  if (closeF) closeF.click();
  await settle();
}

if (typeof cleanup === 'function') cleanup();
if (failures.length) {
  console.log(`FAIL — ${failures.length} of ${checks} checks`);
  for (const f of failures) console.log(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`PASS — ${checks} checks`);
process.exit(0);
