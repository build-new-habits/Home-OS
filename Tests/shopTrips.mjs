// Tests/shopTrips.mjs — 30 Nov 2026 v2
// v2: Free sees one quiet line; the question and automatic placing are Hearth's.
// Gate 25. Shopping trips and Send to someone, through the real Shop page
// in jsdom: a plan with a curry five days off → the list asks about the
// coriander and salmon, not the onions → Yes makes a top-up → each trip
// shows its own things → Move things → Send just one thing. Plus the pure
// helpers.

import { JSDOM } from 'jsdom';
import path from 'node:path';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const REPO = process.env.GATE_REPO || process.cwd();
const failures = [];
let checks = 0;
function check(label, ok, detail = '') { checks += 1; if (!ok) failures.push(`${label}${detail ? ` — ${detail}` : ''}`); }

const dom = new JSDOM('<!doctype html><html><body><main id="app-main"></main></body></html>', {
  url: 'https://example.github.io/Home-OS/#/shopping', pretendToBeVisual: true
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
global.fetch = async () => ({ ok: false, status: 404, json: async () => ({}) });
let shared = null;
Object.defineProperty(window.navigator, 'share', { value: async (data) => { shared = data; }, configurable: true });

const p2 = (n) => String(n).padStart(2, '0');
const isoOf = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const now = new Date();
const TODAY = isoOf(now);
const plus = (n) => isoOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() + n));
// The food week starts today, so a meal five days off is in it whatever day the gate runs.
const DAY = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
mem.set('home-os-food-week-start', DAY[now.getDay()]);
const curryDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 5);
const monday = (d) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)); return isoOf(x); };
const entry = { id: 'e1', meal_id: 'm1', week_start: monday(curryDay), day_of_week: DAY[curryDay.getDay()], slot: 'dinner', member_ids: [], meals: { id: 'm1', name: 'Fish curry' } };
const food = (id, name, category) => ({ id, name, category, item_label: null, grams_per_item: null });
const list = [
  { id: 's1', food_id: 'f1', qty_needed: 1, unit: 'item', source: 'meal_plan', status: 'needed', foods: food('f1', 'Coriander', 'veg') },
  { id: 's2', food_id: 'f2', qty_needed: 2, unit: 'item', source: 'meal_plan', status: 'needed', foods: food('f2', 'Onions', 'veg') },
  { id: 's3', food_id: 'f3', qty_needed: 2, unit: 'item', source: 'meal_plan', status: 'needed', foods: food('f3', 'Salmon fillets', 'fish') }
];
const ingredients = ['f1', 'f2', 'f3'].map((f, i) => ({ id: `i${i}`, meal_id: 'm1', food_id: f, quantity_g: 100, unit: 'g', foods: list[i].foods }));

function builder(table) {
  const b = {}; const eqs = {};
  for (const m of ['select', 'insert', 'update', 'delete', 'upsert', 'neq', 'gt', 'gte', 'lt', 'lte', 'order', 'limit', 'range', 'in', 'is', 'not', 'or', 'match', 'filter', 'ilike']) b[m] = () => b;
  b.eq = (k, v) => { eqs[k] = v; return b; };
  b.single = () => b; b.maybeSingle = () => b;
  b.then = (res, rej) => {
    let data = [];
    if (table === 'shopping_list_items') data = list;
    else if (table === 'weekly_meal_plan') data = eqs.week_start === entry.week_start ? [entry] : [];
    else if (table === 'meal_ingredients') data = ingredients;
    return Promise.resolve({ data, error: null }).then(res, rej);
  };
  return b;
}
globalThis.__HOME_OS_SUPABASE_STUB__ = { from: builder, auth: { getSession: async () => ({ data: { session: null }, error: null }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } };

const imp = (p) => import(pathToFileURL(path.join(REPO, p)).href);
const T = await imp('js/data/shopTrips.js');
const H = await imp('js/data/hearth.js');

// ---- Pure ---------------------------------------------------------------------
const needs = new Map([['f1', plus(5)], ['f2', plus(5)], ['f3', plus(5)]]);
const flags = T.freshFlags(list, needs, TODAY);
check('only fresh things the plan needs later than they keep', flags.map((f) => f.item.food_id).join() === 'f1,f3', flags.map((f) => f.item.food_id).join());
check('needed tomorrow: no question', T.freshFlags(list, new Map([['f1', plus(1)]]), TODAY).length === 0);
const top = T.topUpDay(flags, TODAY);
check('top-up late enough for both, before the meal', top === plus(3) && top < plus(5), top);
// 15 Dec 2026: shopping days are dates; each thing goes on the shop before its meal.
const trips = [{ on: TODAY, label: 'Shop' }, { on: top, label: 'Shop' }];
check('each thing goes on the last shop before its meal', T.tripOf(list[0], { moved: {} }, trips, needs) === 1 && T.tripOf(list[1], { moved: {} }, trips, needs) === 1);
check('a thing needed before the next shop goes on the shop before', T.tripOf(list[1], { moved: {} }, trips, new Map([['f2', plus(1)]])) === 0);
check('needed before the first shop: today', T.tripOf(list[1], { moved: {} }, [{ on: plus(3) }], new Map([['f2', plus(1)]])) === -1);
check('not from the plan: the first shop', T.tripOf(list[1], { moved: {} }, trips, new Map()) === 0);
check('a move by hand wins', T.tripOf(list[0], { moved: { f1: 0 } }, trips, needs) === 0);
check('one day: everything on it', T.tripOf(list[0], { moved: {} }, trips.slice(0, 1), needs) === 0);
T.setDays([plus(6), plus(2), plus(2), 'nonsense', plus(9), plus(4), plus(12)], TODAY);
check('days: in order, no repeats, four at most', T.shopDays(TODAY).join() === [plus(2), plus(4), plus(6), plus(9)].join(), T.shopDays(TODAY).join());
T.moveFoods(['f1'], 1);
T.removeShopDay(plus(2), TODAY);
check('a move follows its day when days change', T.readTrips().moved.f1 === 0);
T.removeShopDay(plus(4), TODAY);
check('a move to a day removed is forgotten', T.readTrips().moved.f1 === undefined);
T.addShopDay(plus(1), TODAY);
check('add puts a day in order', T.shopDays(TODAY)[0] === plus(1));
T.setDays([]);
check('words for days', (await imp('js/components/shopDays.js')).daysWords(['2026-12-19', '2026-12-22']) === 'Sat 19 Dec and Tue 22 Dec');
const W = await imp('js/data/claims.js');
check('shopper words', W.shopperWords(null) === 'Nobody’s said yet' && W.shopperWords('p1', [], 'p1') === 'You’re going');
T.setShopper(null, 'p1', TODAY);
check('I\'ll do the shop with no trips makes one, today', T.readTrips().trips.length === 1 && T.readTrips().trips[0].shopper === 'p1' && T.readTrips().trips[0].on === TODAY);
T.setDays([]);

// ---- The page -------------------------------------------------------------------
const mount = document.getElementById('app-main');
const settle = (ms = 120) => new Promise((r) => setTimeout(r, ms));
const $$ = (sel, root = mount) => [...root.querySelectorAll(sel)];
const byText = (sel, re, root = mount) => $$(sel, root).find((n) => re.test(n.textContent));
const sheet = () => document.querySelector('.sheet');
const listText = () => mount.querySelector('.shop-groups').textContent;
const mod = await imp('js/views/kitchenShop.js');
// Free first: one quiet line, no question, no trips made for you.
H.setHearthForTests(false);
let cleanup = mod.render(mount, {});
await settle(300);
check('Free: a quiet line, not the question', /Hearth spotted 2 fresh things best bought nearer the day/.test(mount.querySelector('.shop-trips').textContent) && !mount.querySelector('.shop-fresh'));
check('Free: shopping days are there to add', !!byText('.shop-trips button', /^Add shopping days$/));
if (typeof cleanup === 'function') cleanup();
mount.replaceChildren();
H.setHearthForTests(true);
cleanup = mod.render(mount, {});
await settle(300);

const card = mount.querySelector('.shop-fresh');
check('Hearth asks about the fresh things, in few words', card && /Buy these nearer the day\?/.test(card.textContent) && /Coriander and salmon fillets: for /.test(card.textContent) && /Fresher if bought later/.test(card.textContent), card && card.textContent);
check('not about the onions', card && !/onion/i.test(card.textContent));
byText('.shop-fresh button', /^Shop today and/).click();
await settle();
const radios = $$('input[name="shop-trip"]');
check('two shopping days, a labelled radio group', radios.length === 2 && radios.every((r) => mount.querySelector(`label[for="${r.id}"]`)));
check('the days read as dates with counts', /^Today \(0\)$/.test(mount.querySelector('label[for="shop-trip-0"]').textContent) && /\(3\)$/.test(mount.querySelector('label[for="shop-trip-1"]').textContent), mount.querySelector('label[for="shop-trip-0"]').textContent + ' / ' + mount.querySelector('label[for="shop-trip-1"]').textContent);
radios[1].checked = true; radios[1].dispatchEvent(new window.Event('change'));
await settle();
check('the later shop has everything for the curry', /Coriander/.test(listText()) && /Salmon/.test(listText()) && /Onions/.test(listText()));

byText('.shop-trips button', /Move things/).click();
await settle();
check('Move things lists this day\'s things and asks where to', sheet() && /Coriander/.test(sheet().textContent) && !!sheet().querySelector('label[for="shop-move-to"]'));
const onions = $$('input[type="checkbox"]', sheet()).find((b) => /Onions/.test(sheet().querySelector(`label[for="${b.id}"]`).textContent));
onions.checked = true; onions.dispatchEvent(new window.Event('change'));
byText('button', /^Move$/, sheet()).click();
await settle();
check('moved: the later shop keeps the fresh things only', !/Onions/.test(listText()) && /Salmon/.test(listText()), listText());

// 30 Nov 2026: Send to someone lives under Shop's ••• menu.
mount.querySelector('.page-head-more').click();
await settle();
byText('button', /Send to someone/, sheet()).click();
await settle(80);
check('Send asks what to send', sheet() && document.getElementById('shop-send-all'));
const salmonBox = $$('input[type="checkbox"]', sheet()).find((b) => b.id !== 'shop-send-all' && /Salmon/.test(sheet().querySelector(`label[for="${b.id}"]`).textContent));
salmonBox.checked = true; salmonBox.dispatchEvent(new window.Event('change'));
byText('button', /^Send 1$/, sheet()).click();
await settle();
check('sends just that, asking nicely', shared && /^Could you get these\?/.test(shared.text) && /Salmon/.test(shared.text) && !/Onions/.test(shared.text), shared && shared.text);

// ---- 4 Dec 2026: smart choice (Hearth) ------------------------------------
{
  const SC = await imp('js/lib/smartChoice.js');
  check('vague words are known, specific ones are not', SC.vagueKey('Potatoes') === 'potatoes' && SC.vagueKey('potato') === 'potatoes' && SC.vagueKey('Greens') === 'greens' && SC.vagueKey('Maris Piper potatoes') === '' && SC.vagueKey('Broccoli') === '');
  const opts = SC.optionsFor('potatoes', ['Maris Piper potatoes', 'Milk']);
  check('your usual comes first, marked', opts[0].name === 'Maris Piper potatoes' && opts[0].usual === true && opts.filter((o) => o.usual).length === 1);
  check('ticked and typed, tidied, no repeats, at most 4', JSON.stringify(SC.pickedNames(['Kale', 'Peas'], 'kale, spring greens')) === '["Kale","Peas","Spring greens"]');
  check('an amount is shared between kinds', SC.shareOf(1500, 2) === 750 && SC.shareOf(1, 2) === 0.5 && SC.shareOf(null, 2) === null);
  const foods = [{ id: 'f1', name: 'Potatoes' }, { id: 'f2', name: 'Maris Piper potatoes' }, { id: 'f3', name: 'Baby new potatoes' }, { id: 'f4', name: 'Milk' }];
  const items = [{ food: foods[0], unit: 'g', needed: 1500, shortfall: 1500 }, { food: foods[3], unit: 'ml', needed: 1000, shortfall: 1000 }];
  const applied = SC.applyChoices(items, { potatoes: ['Maris Piper potatoes', 'Baby new potatoes'] }, foods);
  check('a remembered choice shapes the next list', applied.length === 3 && applied[0].food.id === 'f2' && applied[0].shortfall === 750 && applied[1].food.id === 'f3' && applied[2].food.id === 'f4');
  check('no choice yet: the line stays as it is', SC.applyChoices(items, {}, foods)[0].food.id === 'f1');
  check('a choice for a kind with no food yet leaves the line', SC.applyChoices(items, { potatoes: ['Purple potatoes'] }, foods)[0].food.id === 'f1');
  SC.writeChoice('potatoes', ['Maris Piper potatoes']);
  check('remembered on this phone', JSON.stringify(SC.readChoices().potatoes) === '["Maris Piper potatoes"]');
  SC.writeChoice('potatoes', []);
  check('and asked again when cleared', !SC.readChoices().potatoes);
  SC.writeChoice('wibble', ['x']);
  check('only known words are remembered', !SC.readChoices().wibble);
}

// ---- 4 Dec 2026: Hearth round — use-by, probably due ---------------------------
{
  const U = await imp('js/lib/useBy.js');
  check('apples keep 10–14 days, bananas 2–5', JSON.stringify(U.keepsDays('Gala apples', 'food_fresh')) === '{"low":10,"high":14,"from":"food"}' && U.keepsDays('Bananas', 'food_fresh').high === 5);
  check('fish keeps a day or two; frozen fish keeps by its kind', U.keepsDays('Salmon fillets', 'food_fresh').low === 1 && U.keepsDays('Fish fingers', 'food_frozen').from === 'kind' && U.keepsDays('Frozen peas', null) === null);
  check('the use-by is the low end from the day bought', U.useByFor('Gala apples', 'food_fresh', '2026-12-04').iso === '2026-12-14');
  check('keeps reads plainly', U.keepsWords({ low: 10, high: 14 }) === 'keeps about 10–14 days' && U.keepsWords({ low: 2, high: 2 }) === 'keeps about 2 days' && U.keepsWords({ low: 365, high: 365 }) === 'keeps for months');
  const B = await imp('js/data/buyHistory.js');
  B.resetBuysForTests();
  for (const d of ['2026-10-01', '2026-10-15', '2026-10-29', '2026-11-12']) B.recordBuy('tp', 'Toilet roll', d);
  B.recordBuy('tp', 'Toilet roll', '2026-11-12');
  for (const d of ['2026-11-01', '2026-11-20']) B.recordBuy('bleach', 'Bleach', d);
  check('a buy is noted once a day', B.readBuys().tp.days.length === 4);
  const due = B.dueSoon(B.readBuys(), '2026-11-25');
  check('bought every 2 weeks: due again near the fortnight', due.length === 1 && due[0].name === 'Toilet roll' && due[0].every === 14);
  check('not yet due, not offered', B.dueSoon(B.readBuys(), '2026-11-15').length === 0);
  check('on the list already, not offered', B.dueSoon(B.readBuys(), '2026-11-25', new Set(['tp'])).length === 0);
  check('two buys are not enough to guess', !B.dueSoon(B.readBuys(), '2026-12-30').some((d) => d.food_id === 'bleach'));
  check('how often reads plainly', B.everyWords(14) === 'every 2 weeks' && B.everyWords(7) === 'every week' && B.everyWords(5) === 'every 5 days');
  B.resetBuysForTests();
  const PC = await imp('js/views/planCook.js');
  check('the ask reads plainly', PC.askWords('Dinner', '2026-12-04', '2026-12-04') === 'Can you cook dinner tonight? Here’s the recipe.' && /^Can you cook lunch on /.test(PC.askWords('Lunch', '2026-12-05', '2026-12-04')));
  const txt = PC.recipeText({ message: 'Can you cook?', title: 'Sea bass', when: 'Friday', plan: { rows: [{ part: 'Sea bass', instruction: 'Bake it', minutes: 12 }] }, link: 'https://x' });
  check('the message carries the steps and a link', /1\. Sea bass: Bake it \(12 min\)/.test(txt) && /Open it in Home: https:\/\/x/.test(txt));
}

if (typeof cleanup === 'function') cleanup();
if (failures.length) {
  console.log(`FAIL — ${failures.length} of ${checks} checks`);
  for (const f of failures) console.log(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`PASS — ${checks} checks`);
process.exit(0);
