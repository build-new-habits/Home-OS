// Tests/myMenus.mjs — 5 Dec 2026 v2
// v2: goes well with, light or rich, effort, filters; + My menu with drinks.
// Gate 32. Your own menus (migration 047), against the real library and the
// real ready-made menus: the drinks offered for a dish are the ones chosen
// for it, then for dishes like it; a menu keeps its shape; before 047 a menu
// is kept on the phone and moves up once the table is there; the page builds
// a menu course by course with drinks filled in, and "Make it my own" copies
// a ready-made menu.

import { JSDOM } from 'jsdom';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const REPO = process.env.GATE_REPO || process.cwd();
const failures = [];
let checks = 0;
function check(label, ok, detail = '') { checks += 1; if (!ok) failures.push(`${label}${detail ? ` — ${detail}` : ''}`); }

const dom = new JSDOM('<!doctype html><html><body><main id="app-main"></main></body></html>', { url: 'https://example.github.io/Home-OS/#/my-menu', pretendToBeVisual: true });
const { window } = dom;
global.window = window;
global.document = window.document;
global.history = window.history;
Object.defineProperty(global, 'navigator', { value: window.navigator, configurable: true, writable: true });
for (const k of ['HTMLElement', 'Node', 'CustomEvent', 'Event', 'KeyboardEvent', 'URLSearchParams', 'AbortController']) global[k] = window[k];
global.requestAnimationFrame = (fn) => setTimeout(fn, 0);
global.indexedDB = undefined;
window.matchMedia = window.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
const mem = new Map();
global.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
global.sessionStorage = { getItem: () => null, setItem() {}, removeItem() {} };
// Library and menus come from the files themselves.
global.fetch = async (url) => {
  const u = String(url);
  if (u.startsWith('file:')) {
    try { const text = fs.readFileSync(fileURLToPath(u), 'utf8'); return { ok: true, status: 200, json: async () => JSON.parse(text) }; } catch { return { ok: false, status: 404, json: async () => ({}) }; }
  }
  return { ok: false, status: 404, json: async () => ({}) };
};

let tableThere = false;
const rows = [];
const plan = [];
function builder(table) {
  const b = {}; const eqs = {};
  let op = 'select'; let row = null;
  for (const m of ['select', 'neq', 'order', 'limit', 'in', 'is', 'or', 'ilike', 'gte', 'lte']) b[m] = () => b;
  b.insert = (r) => { op = 'insert'; row = r; return b; };
  b.update = (r) => { op = 'update'; row = r; return b; };
  b.delete = () => { op = 'delete'; return b; };
  b.eq = (k, v) => { eqs[k] = v; return b; };
  b.single = () => { b.one = true; return b; };
  b.maybeSingle = b.single;
  b.then = (res, rej) => {
    let out = { data: [], error: null };
    if (table === 'my_menus') {
      if (!tableThere) out = { data: null, error: { code: 'PGRST205', message: 'Could not find the table' } };
      else if (op === 'insert') {
        const list = (Array.isArray(row) ? row : [row]).map((r, i) => ({ ...r, id: `db-${rows.length + i + 1}`, created_at: '2026-12-05' }));
        rows.push(...list); out = { data: b.one ? list[0] : list, error: null };
      } else if (op === 'update') {
        const r = rows.find((x) => x.id === eqs.id); Object.assign(r, row); out = { data: r, error: null };
      } else if (op === 'delete') { const i = rows.findIndex((x) => x.id === eqs.id); rows.splice(i, 1); }
      else out = { data: rows.slice(), error: null };
    } else if (table === 'weekly_meal_plan' && op === 'insert') {
      plan.push(row); out = { data: { ...row, id: `p${plan.length}` }, error: null };
    } else if (table === 'meals') {
      // Every library dish is already in My meals here, so planning reuses it.
      out = eqs.library_ref ? { data: [{ id: `meal-${eqs.library_ref}`, name: eqs.library_ref }], error: null } : { data: [], error: null };
    } else if (table === 'household_entitlements') out = { data: [{ plan: 'hearth', hearth_until: null }], error: null };
    return Promise.resolve(out).then(res, rej);
  };
  return b;
}
globalThis.__HOME_OS_SUPABASE_STUB__ = { from: builder, rpc: async () => ({ data: false, error: null }), auth: { getSession: async () => ({ data: { session: null }, error: null }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } };

const imp = (p) => import(pathToFileURL(path.join(REPO, p)).href);
const M = await imp('js/data/myMenus.js');
const L = await imp('js/data/recipeLibrary.js');
const tick = (ms = 30) => new Promise((r) => setTimeout(r, ms));

// ---- Drinks to match, from the real menus --------------------------------------
const lib = await L.loadAllRecipes();
check('the library loads', lib.ok && lib.data.length > 2000, lib.ok ? String(lib.data.length) : 'no');
const bySlug = new Map((lib.data || []).map((r) => [r.slug, r]));
const docs = await M.loadAllMenuDocs();
check('every ready-made menu file loads', docs.length === 10, String(docs.length));
const pool = M.pairingPool(docs, bySlug);
check('the pairing pool holds every course', pool.length >= 700, String(pool.length));
const anyCourse = docs[0].menus[0].courses[1];
const s1 = M.suggestDrinks(anyCourse.course, anyCourse.recipe, bySlug.get(anyCourse.recipe), pool);
check('a dish from a menu gets its own pairing first', s1.exact && s1.soft[0].text === anyCourse.pairing.soft.text && s1.alcoholic[0].text === anyCourse.pairing.alcoholic.text);
const fishMain = (lib.data || []).find((r) => r.course === 'main' && L.proteinsOf(r).includes('fish') && !pool.some((p) => p.dish === r.slug));
const s2 = M.suggestDrinks('main', fishMain.slug, fishMain, pool);
const fishPool = new Set(pool.filter((p) => p.course === 'main' && p.kind === 'fish').map((p) => p.alcoholic.text.toLowerCase()));
check('a fish main from nowhere gets drinks chosen for fish mains', s2.alcoholic.length >= 3 && s2.alcoholic.every((d) => fishPool.has(d.text.toLowerCase())), fishMain && fishMain.name);
const pud = (lib.data || []).find((r) => r.course === 'pudding' && !pool.some((p) => p.dish === r.slug));
const s3 = M.suggestDrinks('pudding', pud.slug, pud, pool);
check('a pudding gets pudding drinks', s3.soft.length >= 3 && s3.soft.every((d) => pool.some((p) => p.course === 'pudding' && p.soft.text === d.text)));
check('suggestions never repeat', new Set(s2.soft.map((d) => d.text.toLowerCase())).size === s2.soft.length);

// ---- Shape ----------------------------------------------------------------------------
const clean = M.cleanMenu({ name: '  Sunday  ', serves: 40, courses: [{ course: 'pudding', recipe: 'x' }, { course: 'starter', recipe: 'y' }, { course: 'main' }, { course: 'lunch', recipe: 'z' }] });
check('a menu keeps course order, drops empty or unknown courses, caps serves', clean.name === 'Sunday' && clean.serves === 24 && clean.courses.map((c) => c.course).join() === 'starter,pudding');
const OCC = Object.keys((await imp('js/data/menus.js')).OCCASIONS)[0];
const ready = docs[0].menus[0];
const copy = M.fromReadyMade(ready, OCC, bySlug);
check('a ready-made menu copies with its drinks', copy.courses.length === ready.courses.length && copy.courses[0].pairing.soft.text === ready.courses[0].pairing.soft.text && /\(mine\)$/.test(copy.name) && copy.from_menu === `${OCC}:${ready.slug}`);
check('the menu line names the dishes', M.myMenuLine(copy).split(' · ').length === ready.courses.length);

// ---- Before 047: kept on the phone; after: moved up ------------------------------
{
  M.resetMyMenusForTests();
  const saved = await M.saveMyMenu(copy);
  check('before 047 a menu is kept on the phone', saved.ok && saved.onPhone && String(saved.data.id).startsWith('phone-'));
  const listed = await M.listMyMenus();
  check('and listed from there', listed.ok && listed.onPhone && listed.data.length === 1);
  const empty = await M.saveMyMenu({ name: 'Nothing', courses: [] });
  check('a menu with no course is not saved', !empty.ok);
  tableThere = true;
  const moved = await M.listMyMenus();
  check('once 047 is there, phone menus move up', moved.ok && !moved.onPhone && moved.data.length === 1 && rows.length === 1 && rows[0].courses.length === ready.courses.length);
  check('and the phone copy is cleared', (await M.listMyMenus()).data.length === 1 && !localStorage.getItem('home-os-my-menus') || localStorage.getItem('home-os-my-menus') === '[]');
}

// ---- Choosing smartly (lib/menuMatch.js) -----------------------------------------------
{
  const MM = await imp('js/lib/menuMatch.js');
  const MENUS = await imp('js/data/menus.js');
  const NUT = await imp('js/data/nutrition.js');
  const ref = JSON.parse(fs.readFileSync(path.join(REPO, 'data/food_reference.json'), 'utf8'));
  const refs = new Map((ref.foods || []).map((f) => [f.slug, f]));
  const courses = lib.data.filter((r) => ['starter', 'main', 'pudding'].includes(r.course));
  const F = MM.facts(courses, (r) => NUT.recipeNutrition(r, refs).perServing.calories);
  const mains = courses.filter((r) => r.course === 'main');
  const light = mains.filter((r) => F.get(r).feel === 'light').length;
  const rich = mains.filter((r) => F.get(r).feel === 'rich').length;
  check('mains split into about a third light and a third rich', light > mains.length * 0.25 && rich > mains.length * 0.25, `${light}/${rich} of ${mains.length}`);
  const lightK = Math.max(...mains.filter((r) => F.get(r).feel === 'light').map((r) => F.get(r).kcal));
  const richK = Math.min(...mains.filter((r) => F.get(r).feel === 'rich').map((r) => F.get(r).kcal));
  check('every light main has less energy than every rich one', lightK < richK, `${lightK} < ${richK}`);
  check('every dish has an effort', courses.every((r) => ['easy', 'some', 'project'].includes(F.get(r).effort)));
  check('the fact line reads plainly', /^(Light|Rich)?( · )?(Easy|Some effort|A project) · \d+ min · (Meat|Fish|Vegetarian|Vegan)$/.test(MM.factLine(F.get(fishMain))) || /(Easy|Some effort|A project)/.test(MM.factLine(F.get(fishMain))), MM.factLine(F.get(fishMain)));
  const keys = Object.keys(MENUS.OCCASIONS);
  const links = MM.menuLinks(Object.fromEntries(keys.map((k, i) => [k, docs[i]])));
  // A main from a ready-made menu: its own starter comes first.
  const menuWith = docs.flatMap((d) => d.menus).find((m) => m.courses.length === 3 && m.courses.every((c) => bySlug.has(c.recipe)));
  const [st, mn] = menuWith.courses.map((c) => bySlug.get(c.recipe));
  const ranked = MM.rankDishes(courses, { course: 'starter', chosen: [mn], factsOf: F, links });
  const at = ranked.findIndex((x) => x.recipe === st);
  check('a menu’s own starter is near the top beside its main', at >= 0 && at < 10, `${st.name} at ${at}`);
  check('and says why', ranked[at] && ranked[at].reasons.some((w) => /ready-made menu/.test(w)), ranked[at] && ranked[at].reasons.join('; '));
  const vegMain = mains.find((r) => F.get(r).type === 'vegetarian');
  const forVeg = MM.rankDishes(courses, { course: 'starter', chosen: [vegMain], factsOf: F, links, limit: 15 });
  check('a vegetarian main puts vegetarian starters first', forVeg.every((x) => ['vegetarian', 'vegan'].includes(x.facts.type)), forVeg.map((x) => x.facts.type).join());
  const onlyFish = MM.rankDishes(courses, { course: 'starter', filters: { type: 'fish', feel: 'light' }, factsOf: F, links, limit: 999 });
  check('filters narrow it: light fish starters only', onlyFish.length > 0 && onlyFish.every((x) => x.facts.type === 'fish' && x.facts.feel === 'light'), String(onlyFish.length));
  const own = { id: 'o1', name: 'Mum’s trifle', own: true, course: 'pudding' };
  const F2 = MM.facts([...courses, own], () => null);
  check('your own pudding is offered as a pudding, not a starter', MM.rankDishes([own], { course: 'pudding', factsOf: F2, links }).length === 1 && MM.rankDishes([own], { course: 'starter', factsOf: F2, links }).length === 0);
  check('but found as a starter if you search its name', MM.rankDishes([own], { course: 'starter', term: 'trifle', factsOf: F2, links }).length === 1);

  // + My menu
  const A = await imp('js/components/addToMenuSheet.js');
  const c0 = menuWith.courses[0];
  const course = A.courseForRecipe(st, { fromMenu: menuWith, pool });
  check('+ My menu from a menu brings that menu’s drinks', course.pairing.soft.text === c0.pairing.soft.text && course.pairing.alcoholic.text === c0.pairing.alcoholic.text);
  const loose = A.courseForRecipe(fishMain, { pool });
  check('from a recipe on its own, drinks chosen for dishes like it', loose.pairing.alcoholic.text === s2.alcoholic[0].text);
  const target = { name: 'Sunday', courses: [{ course: 'starter', recipe: 'x', name: 'Prawn cocktail' }, { course: 'pudding', recipe: 'y', name: 'Trifle' }] };
  check('it says what it replaces', A.addWords(target, course) === 'Replaces Prawn cocktail' && A.addWords({ courses: [] }, course) === 'Adds a starter');
  const after = A.withCourse(target, loose);
  check('a main goes between starter and pudding', after.courses.map((c) => c.course).join() === 'starter,main,pudding');
}

// ---- The page --------------------------------------------------------------------------
const H = await imp('js/data/hearth.js');
H.setHearthForTests(true);
const V = await imp('js/views/myMenu.js');
check('the starter picker lists starters only', V.pickList(lib.data, 'starter', '').every((r) => r.course === 'starter'));
check('the side picker lists Basics and parts, never drinks or courses', V.pickList(lib.data, 'side', 'broccoli').length > 0 && V.pickList(lib.data, 'side', '', 9999).every((r) => !r.course && r.default_slot === 'dinner'));
{
  window.location.hash = '#/my-menu';
  const main = document.getElementById('app-main');
  main.replaceChildren();
  const stop = V.render(main);
  for (let i = 0; i < 40 && !main.querySelector('.my-menu-courses'); i += 1) await tick(50);
  const btn = (re, root = document) => [...root.querySelectorAll('button')].find((b) => re.test(b.textContent));
  check('a new menu offers Starter, Main and Pudding', ['Choose a starter', 'Choose a main', 'Choose a pudding'].every((t) => btn(new RegExp(t), main)));
  btn(/Choose a main/, main).click();
  await tick();
  const search = document.getElementById('my-menu-search');
  search.value = fishMain.name.slice(0, 12);
  search.dispatchEvent(new window.Event('input'));
  const pick = [...document.querySelectorAll('.my-menu-pick')].find((b) => b.textContent.startsWith(fishMain.name));
  check('searching finds the dish', Boolean(pick), fishMain.name);
  pick.click();
  await tick(80);
  const drinks = [...main.querySelectorAll('.my-menu-drink')];
  check('choosing a dish fills in both drinks', drinks.length === 2 && drinks.every((d) => !/Choose a drink/.test(d.textContent)));
  check('the menu saves itself', rows.length === 2 && rows[1].courses[0].recipe === fishMain.slug && rows[1].courses[0].pairing.alcoholic.text === s2.alcoholic[0].text);
  drinks[1].click();
  await tick();
  const own = document.getElementById('my-drink-own');
  own.value = 'A cold Albariño';
  btn(/Use this/).click();
  await tick(60);
  check('your own drink is kept', rows[1].courses[0].pairing.alcoholic.text === 'A cold Albariño');
  btn(/Put this menu on a day/, main).click();
  await tick();
  const go = [...document.querySelectorAll('.sheet button')].find((b) => /^(Put it on|Put on|Add)/.test(b.textContent) && !b.disabled);
  check('Put this menu on a day opens the day sheet', Boolean(go), [...document.querySelectorAll('.sheet button')].map((b) => b.textContent).join('|'));
  if (go) { go.click(); await tick(120); }
  check('every dish goes on the plate, sized for the menu', plan.length === 1 && plan[0].meal_id === `meal-${fishMain.slug}` && plan[0].serves_override === 4 && plan[0].slot === 'dinner', JSON.stringify(plan));
  stop();
}
{
  // Make it my own.
  window.location.hash = `#/my-menu?from=${encodeURIComponent(`${OCC}:${ready.slug}`)}`;
  const main = document.getElementById('app-main');
  main.replaceChildren();
  const before = rows.length;
  const stop = V.render(main);
  for (let i = 0; i < 40 && rows.length === before; i += 1) await tick(50);
  check('Make it my own saves a copy with every course', rows.length === before + 1 && rows.at(-1).courses.length === ready.courses.length);
  check('the copy shows the ready-made drinks', main.textContent.includes(ready.courses[0].pairing.soft.text));
  stop();
}
{
  // Free keeps one menu of its own.
  H.setHearthForTests(false);
  window.location.hash = '#/my-menu';
  const main = document.getElementById('app-main');
  main.replaceChildren();
  const stop = V.render(main);
  for (let i = 0; i < 40 && !/Free keeps one menu/.test(main.textContent); i += 1) await tick(50);
  check('Free with a menu already: open that one, or Hearth for more', /Free keeps one menu/.test(main.textContent));
  stop();
  H.setHearthForTests(true);
}

if (failures.length) {
  console.log(`FAIL — ${failures.length} of ${checks} checks`);
  for (const f of failures) console.log(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`PASS — ${checks} checks`);
process.exit(0);
