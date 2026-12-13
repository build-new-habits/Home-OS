// Tests/goesWithDrinks.mjs — 13 Dec 2026 v1
// Gate 36. Make it a meal: the sides that go with a main and the drinks to
// match it, run against every main in the real library and every
// ready-made menu.
//
// Graeme, 13 Dec 2026: "Time based [rule based] is good, but test it
// thoroughly." So this checks, for all of them, that nothing is missing or
// wrong in a way a cook would notice, and for 60 named dishes, what a cook
// would expect. Then the recipe page's section in jsdom: what is ticked,
// that the labels and links are right, that lunch has no alcohol, and that
// Hide drinks with alcohol is remembered.

import { JSDOM } from 'jsdom';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const REPO = process.env.GATE_REPO || process.cwd();
const failures = [];
let checks = 0;
function check(label, ok, detail = '') { checks += 1; if (!ok) failures.push(`${label}${detail ? ` — ${detail}` : ''}`); }
const imp = (p) => import(pathToFileURL(path.join(REPO, p)).href);

// ---- The DOM, for the component ------------------------------------------------
const dom = new JSDOM('<!doctype html><html><body><main id="app-main"></main><div id="live" aria-live="polite"></div></body></html>', { url: 'https://example.github.io/Home-OS/#/recipe?r=x', pretendToBeVisual: true });
const { window } = dom;
global.window = window;
global.document = window.document;
Object.defineProperty(global, 'navigator', { value: window.navigator, configurable: true, writable: true });
for (const k of ['HTMLElement', 'Node', 'CustomEvent', 'Event', 'KeyboardEvent', 'URLSearchParams', 'AbortController']) global[k] = window[k];
global.requestAnimationFrame = (fn) => setTimeout(fn, 0);
const mem = new Map();
global.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };

const { pairDrinks, menuPairingFor, readDish, SOFT, readNoAlcohol } = await imp('js/data/drinkPairing.js');
const { sidesFor, mainKind, bringsCarb, isCarbSide, startingSides, dietOf, SIDE_SLUGS } = await imp('js/data/goesWith.js');
const { recipeMeal, sideWords } = await imp('js/components/recipeMeal.js');

// ---- The library and the menus ----------------------------------------------------
const index = JSON.parse(fs.readFileSync(path.join(REPO, 'data/recipe_library/index.json'), 'utf8'));
const all = [];
for (const f of index.files) {
  const doc = JSON.parse(fs.readFileSync(path.join(REPO, 'data/recipe_library', path.basename(f.path)), 'utf8'));
  all.push(...(doc.recipes || []));
}
const bySlug = new Map(all.map((r) => [r.slug, r]));
const byName = new Map();
for (const r of all) if (!byName.has(r.name)) byName.set(r.name, r); // the first of a name, as the library lists it
const menuDocs = fs.readdirSync(path.join(REPO, 'data/menus')).filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(fs.readFileSync(path.join(REPO, 'data/menus', f), 'utf8')));
// The recipe page offers Make it a meal on these (recipe.js v32, offersMeal).
const mains = all.filter((r) => ['dinner', 'lunch'].includes(r.default_slot) && (r.course || 'main') === 'main'
  && !r.part_of && r.side !== true && !String(r.slug).startsWith('basic-') && !String(r.slug).startsWith('part-'));
check('there are mains to test', mains.length > 1000, `${mains.length}`);

const ALCOHOL = /\b(wine|gin|rum|vodka|cider|lager|ale|prosecco|champagne|cava|port|sherry|brandy|whisky|whiskey|vermouth|liqueur|tequila|aperitivo|bitter orange liqueur|cointreau|kirsch|calvados|sake|bourbon|cognac|armagnac|amaretto|kahl|beer|stout|mezcal|schnapps)\b/i;
const NOT_ALCOHOL = /\b(ginger beer|root beer|alcohol[- ]free|non[- ]alcoholic|wine vinegar|cider vinegar|0\.0|no alcohol)\b/gi;
const BRANDS = /\b(coca[- ]cola|coke|pepsi|fanta|sprite|tango|irn[- ]bru|heineken|corona|peroni|stella|guinness|budweiser|kronenbourg|carlsberg|kingfisher|cobra|asahi|tiger|sapporo|tsingtao|singha|san miguel|estrella|moretti|jacob'?s creek|blossom hill|echo falls|yellow tail|barefoot|casillero|hardys|gallo|fever[- ]tree|schweppes|bacardi|gordon'?s|tanqueray|hendrick'?s|smirnoff|baileys|aperol|campari|pimm'?s|j2o|innocent|tropicana|ribena|robinsons|belvoir|bottlegreen|rubicon|lucozade|red bull|monster)\b/i;

// ---- 1. The soft drinks the rules use ------------------------------------------------
for (const [key, d] of Object.entries(SOFT)) {
  if (!d.recipe) { check(`SOFT.${key} has words`, Boolean(d.text)); continue; }
  const r = bySlug.get(d.recipe);
  check(`SOFT.${key} (${d.recipe}) is in the library`, Boolean(r));
  if (!r) continue;
  check(`SOFT.${key} is a drink`, r.default_slot === 'drink', r.default_slot);
  check(`SOFT.${key} is called what the card says`, r.name === d.text, `${r.name} vs ${d.text}`);
  const ings = (r.ingredients || []).map((i) => `${i.name || ''} ${String(i.ref || '').replace(/-/g, ' ')}`).join(' ; ').replace(NOT_ALCOHOL, ' ');
  check(`SOFT.${key} has no alcohol in it`, !ALCOHOL.test(ings), (ings.match(ALCOHOL) || [])[0]);
  const tags = r.dietary_tags || [];
  check(`SOFT.${key}: dairy marked where there is dairy`, Boolean(d.dairy) === !tags.includes('dairy_free'), tags.join(','));
}

// ---- 2. Every main: a soft drink and a drink with alcohol, both sound ------------------
const tallyAlc = new Map(); const tallySoft = new Map(); let rulesCount = 0; let menuCount = 0;
for (const r of mains) {
  const mp = menuPairingFor(r.slug, menuDocs);
  for (const month of [0, 6]) {
    const p = pairDrinks(r, { menuPairing: mp, month });
    const who = `${r.name} (${r.slug}, month ${month})`;
    check(`${who}: a soft drink`, Boolean(p.soft && p.soft.text));
    check(`${who}: a drink with alcohol`, Boolean(p.alcoholic && p.alcoholic.text));
    if (p.soft.recipe) {
      const d = bySlug.get(p.soft.recipe);
      check(`${who}: its soft drink recipe is in the library`, Boolean(d), p.soft.recipe);
      if (d && p.from === 'rules') {
        const tags = d.dietary_tags || [];
        const dish = readDish(r);
        if (dish.vegan) check(`${who}: a vegan dish gets a vegan soft drink`, tags.includes('vegan'), d.name);
        if (dish.dairyFree) check(`${who}: a dairy-free dish gets a dairy-free soft drink`, tags.includes('dairy_free'), d.name);
      }
    }
    if (p.from === 'rules') {
      check(`${who}: no brands`, !BRANDS.test(`${p.soft.text} ${p.alcoholic.text}`), `${p.soft.text} / ${p.alcoholic.text}`);
      check(`${who}: the soft drink has no alcohol in its words`, !ALCOHOL.test(String(p.soft.text).replace(NOT_ALCOHOL, ' ')), p.soft.text);
      if (readDish(r).vegan) check(`${who}: a vegan dish's wine or beer says to check the label`, /label/i.test(p.alcoholic.text), p.alcoholic.text);
      else check(`${who}: no label note when it isn't vegan`, !/label/i.test(p.alcoholic.text), p.alcoholic.text);
      check(`${who}: reads as a sentence start`, /^[A-Z]/.test(p.alcoholic.text) && /^[A-Z]/.test(p.soft.text));
    }
    if (month === 0) {
      if (p.from === 'rules') { rulesCount += 1; tallyAlc.set(p.alcoholic.text, (tallyAlc.get(p.alcoholic.text) || 0) + 1); tallySoft.set(p.soft.text, (tallySoft.get(p.soft.text) || 0) + 1); }
      else menuCount += 1;
    }
  }
}
check('the ready-made menus\' own pairings are used for their dishes', menuCount > 150, `${menuCount}`);
// Variety: no one suggestion stands in for most of the library.
const topAlc = [...tallyAlc.entries()].sort((a, b) => b[1] - a[1])[0];
const topSoft = [...tallySoft.entries()].sort((a, b) => b[1] - a[1])[0];
check('no drink with alcohol is given to more than 1 in 8 mains', topAlc[1] / rulesCount <= 0.125, `${topAlc[0]}: ${topAlc[1]} of ${rulesCount}`);
check('no soft drink is given to more than 1 in 6 mains', topSoft[1] / rulesCount <= 0.167, `${topSoft[0]}: ${topSoft[1]} of ${rulesCount}`);
check('at least 30 different drinks with alcohol', tallyAlc.size >= 30, `${tallyAlc.size}`);

// ---- 3. Every main: its sides ----------------------------------------------------
const carbWords = /\b(rice|potato|potatoes|chips|mash|noodles|couscous|bulgur|quinoa|wedges|yorkshire|garlic bread)\b/i;
let withSides = 0;
for (const r of mains) {
  const who = `${r.name} (${r.slug})`;
  const sides = sidesFor(r, bySlug, { max: 4 });
  const kind = mainKind(r);
  if (sides.length) withSides += 1;
  check(`${who}: at most four sides`, sides.length <= 4);
  check(`${who}: no side twice`, new Set(sides.map((s) => s.slug)).size === sides.length);
  for (const s of sides) {
    check(`${who}: ${s.slug} is a side the plate knows`, SIDE_SLUGS.has(s.slug));
    check(`${who}: ${s.name} is not the dish itself`, s.slug !== r.slug);
    const key = s.name.toLowerCase().split(/\s+/).pop().replace(/e?s$/, '');
    check(`${who}: ${s.name} is not already in the dish's name`, !(key.length > 3 && r.name.toLowerCase().includes(key)));
  }
  if (kind === 'complete') check(`${who}: complete as it is, so no sides`, sides.length === 0, sides.map((s) => s.name).join(', '));
  // A soup gets bread or a salad; a vegan or gluten-free soup, the salad.
  else if (kind === 'soup') check(`${who}: a soup is offered bread or a salad`, sides.length >= 1 && sides.every((s) => /bread|salad/i.test(s.name)), sides.map((s) => s.name).join(', '));
  else check(`${who}: offered at least two sides`, sides.length >= 2, `${kind}: ${sides.map((s) => s.name).join(', ')}`);
  // A carb with a carb: no rice with a risotto, no chips with a pie.
  if (bringsCarb(r) && kind !== 'roast') {
    const extra = sides.filter((s) => isCarbSide(s.slug) && !((kind === 'italian' || kind === 'soup') && s.slug === 'basic-frozen-garlic-bread'));
    check(`${who}: brings its own carb, so no carb side`, extra.length === 0, extra.map((s) => s.name).join(', '));
  }
  // The diet holds for the whole meal.
  for (const t of dietOf(r)) {
    const off = sides.filter((s) => !(s.dietary_tags || []).includes(t));
    check(`${who}: every side is ${t.replace('_', ' ')}`, off.length === 0, off.map((s) => s.name).join(', '));
  }
  // Gravy and Yorkshire puddings belong to a roast.
  if (sides.some((s) => /gravy|yorkshire/i.test(s.name))) check(`${who}: gravy only with a roast`, kind === 'roast', kind);
  // Ticked to start: one carb and one vegetable at most, and something ticked.
  const on = startingSides(sides, r);
  if (sides.length) check(`${who}: something starts ticked`, on.size >= 1 && on.size <= 2, `${on.size}`);
  const onCarbs = sides.filter((s) => on.has(s.slug) && isCarbSide(s.slug));
  check(`${who}: at most one carb starts ticked`, onCarbs.length <= 1);
  if (bringsCarb(r)) check(`${who}: has its own carb, so no carb starts ticked`, onCarbs.length === 0, onCarbs.map((s) => s.name).join(', '));
  // A vegan version (the page's Make it vegan) keeps vegan sides.
  const veganSides = sidesFor({ ...r, diet: 'vegan' }, bySlug, { max: 4 });
  const notVegan = veganSides.filter((s) => !(s.dietary_tags || []).includes('vegan'));
  check(`${who}: Make it vegan gives vegan sides`, notVegan.length === 0, notVegan.map((s) => s.name).join(', '));
}
check('most mains are offered sides', withSides / mains.length > 0.75, `${withSides} of ${mains.length}`);

// ---- 4. What a cook would expect, for named dishes ----------------------------------------
// [name, kind, soft words, alcohol words, first side (or '' for none), ticked count]
const EXPECT = [
  ['Grilled sea bass with chilli and lime', 'asian', /ginger, lime and lemongrass/i, /riesling|gewürztraminer/i, 'Jasmine rice', 2],
  ['Slow-cooked beef in red wine with mushrooms', 'meat', /red grape/i, /burgundy|pinot noir/i, null, 2],
  ['Chicken tikka masala', 'curry', /lassi/i, /riesling|lager/i, null, null],
  ['Oven fish and chips', 'chippy', /elderflower/i, /sauvignon|pale ale/i, 'Steamed peas', 1],
  ['Chilli con carne', 'mexican', /lime and mint|watermelon/i, /lager/i, 'Boiled basmati rice', 2],
  ['Chicken and mushroom risotto', 'onePot', null, /valpolicella|pinot noir/i, 'Simple green salad', 1],
  ['Fish pie with a mash top', 'onePot', /elderflower/i, /chardonnay|chablis/i, 'Simple green salad', 1],
  ['Thai green chicken curry', 'asian', /ginger, lime/i, /riesling|gewürztraminer/i, 'Jasmine rice', 2],
  ['Margherita pizza', 'pizza', /grapefruit/i, /chianti|lager/i, 'Simple green salad', 1],
  ['Roast chicken with potatoes', 'roast', null, /chardonnay|pinot/i, 'Roast carrots', 1],
  ['Shepherd\'s pie', 'onePot', /red grape/i, /rhône|bitter/i, null, 1],
  ['Chana masala', 'curry', /cucumber, lime and mint/i, /lager|riesling/i, 'Boiled basmati rice', 2],
  ['Spaghetti carbonara', 'italian', /lemonade/i, /chianti/i, 'Simple green salad', 1],
  ['Bangers and mash', 'stew', /apple/i, /bitter|cider/i, null, 1],
  ['Pork chops with green peppercorn sauce', 'meat', /apple/i, /beaujolais/i, 'Mashed potatoes', 2],
  ['Prawn tom yum noodle soup', 'complete', /ginger, lime/i, /riesling|gewürztraminer/i, '', 0],
  ['Classic beef lasagne', 'onePot', /grapefruit/i, /chianti|montepulciano/i, 'Simple green salad', 1],
  ['Ratatouille', 'everyday', null, /label/i, null, 2],
  ['Jacket potatoes with smoked mackerel and horseradish', 'handheld', /elderflower/i, null, 'Simple green salad', 1],
  ['Chicken Caesar salad', 'complete', null, null, '', 0],
  ['Ham and cheese sandwich', 'complete', null, null, '', 0],
  ['Moules marinière with oven frites', null, null, null, null, null],
  ['Crumbed chicken with katsu-style curry sauce', 'asian', /tea/i, /lager|sake/i, null, null],
  ['Lentil, feta and roast beetroot salad', 'complete', null, null, '', 0],
  ['Roast beef topside with mustard', 'roast', /red grape/i, /bordeaux/i, 'Roast potatoes', 2]
];
for (const [name, kind, soft, alc, first, ticked] of EXPECT) {
  const r = byName.get(name);
  check(`named dish is in the library: ${name}`, Boolean(r));
  if (!r) continue;
  const p = pairDrinks(r, { menuPairing: menuPairingFor(r.slug, menuDocs), month: 0 });
  const sides = sidesFor(r, bySlug, { max: 4 });
  if (kind) check(`${name}: a ${kind} dish`, mainKind(r) === kind, mainKind(r));
  if (soft) check(`${name}: soft drink`, soft.test(p.soft.text), p.soft.text);
  if (alc) check(`${name}: with alcohol`, alc.test(p.alcoholic.text), p.alcoholic.text);
  if (first === '') check(`${name}: no sides`, sides.length === 0, sides.map((s) => s.name).join(', '));
  else if (first) check(`${name}: first side`, sides[0] && sides[0].name === first, sides.map((s) => s.name).join(', '));
  if (ticked !== null) check(`${name}: ${ticked} ticked to start`, startingSides(sides, r).size === ticked, `${startingSides(sides, r).size}`);
}
// Dishes that must not read as something they aren't.
const notLike = [
  ['Mushroom stroganoff', (d) => d.protein === 'veg', 'is vegetarian, not beef'],
  ['Pumpkin and black bean chilli', (d) => d.cuisine === 'mexican', 'is a chilli, not Chinese'],
  ['Thai green king prawn curry with lime leaves and galangal', (d) => d.cuisine === 'sea', 'is Thai, not Indian'],
  ['King prawn, chilli and garlic linguine', (d) => d.cuisine === 'italian', 'is Italian: chilli is a flavour here']
];
for (const [name, ok, why] of notLike) {
  const r = byName.get(name);
  if (r) check(`${name} ${why}`, ok(readDish(r)), JSON.stringify(readDish(r)));
}
{
  const r = byName.get('King prawn, chilli and garlic linguine');
  if (r) check('a chilli prawn linguine is not given slaw and corn', !sidesFor(r, bySlug).some((s) => /slaw|corn/i.test(s.name)), sidesFor(r, bySlug).map((s) => s.name).join(', '));
}

// ---- 5. Words ---------------------------------------------------------------------
check('sideWords: one', sideWords([{ name: 'Jasmine rice' }]) === 'Jasmine rice');
check('sideWords: two', sideWords([{ name: 'Jasmine rice' }, { name: 'Stir-fried pak choi' }]) === 'Jasmine rice and stir-fried pak choi');
check('sideWords: three', sideWords([{ name: 'A' }, { name: 'B' }, { name: 'C' }]) === 'A, b and c');

// ---- 6. The section on the recipe page ------------------------------------------------
{
  const r = byName.get('Grilled sea bass with chilli and lime');
  let changed = null;
  const meal = recipeMeal({ recipe: r, library: all, menuDocs, slot: 'dinner', onChange: (c) => { changed = c; } });
  document.body.appendChild(meal.section);
  const s = meal.section;
  check('section: a heading names it', s.querySelector('h2') && s.querySelector('h2').textContent === 'Make it a meal');
  check('section: labelled by its heading', s.getAttribute('aria-labelledby') === s.querySelector('h2').id);
  const boxes = [...s.querySelectorAll('input[type="checkbox"]')];
  check('section: four sides, each a checkbox', boxes.length === 4, `${boxes.length}`);
  for (const b of boxes) {
    const label = s.querySelector(`label[for="${b.id}"]`);
    check(`side ${b.value}: has a visible label`, Boolean(label && label.textContent.trim()));
    check(`side ${b.value}: label is not a link`, !label || !label.querySelector('a'));
  }
  check('section: in a fieldset with a legend', Boolean(s.querySelector('fieldset > legend')));
  check('section: rice and pak choi start ticked', boxes.filter((b) => b.checked).map((b) => b.value).join() === 'basic-jasmine-rice,basic-pan-pak-choi', boxes.filter((b) => b.checked).map((b) => b.value).join());
  check('section: chosen() matches the ticks', meal.chosen().map((x) => x.slug).join() === 'basic-jasmine-rice,basic-pan-pak-choi');
  const hows = [...s.querySelectorAll('a.recipe-side-how')];
  check('section: each side has a How to link', hows.length === 4);
  check('section: How to links say which side', hows.every((a) => /^How to make /.test(a.getAttribute('aria-label') || '') && a.getAttribute('aria-label').includes(a.closest('li').querySelector('.recipe-side-name').textContent)));
  check('section: How to links open the side', hows.every((a) => /^#\/recipe\?r=basic-/.test(a.getAttribute('href'))));
  const ids = [...s.querySelectorAll('[id]')].map((e) => e.id);
  check('section: ids are unique', new Set(ids).size === ids.length);
  // Untick one.
  boxes[0].checked = false; boxes[0].dispatchEvent(new window.Event('change'));
  check('unticking: onChange gets the rest', changed && changed.map((x) => x.slug).join() === 'basic-pan-pak-choi');
  const drinks = [...s.querySelectorAll('.recipe-drink')];
  check('drinks: soft and with alcohol at dinner', drinks.length === 2);
  check('drinks: the soft drink is a link to its recipe', Boolean(drinks[0].querySelector('a[href="#/recipe?r=xmas-ginger-lime-cooler"]')));
  check('drinks: each says what kind', drinks.map((d) => d.querySelector('.recipe-drink-kind').textContent).join('|') === 'Soft|With alcohol');
  const toggle = s.querySelector('.recipe-drinks-toggle');
  check('drinks: a Hide drinks with alcohol button', toggle && toggle.textContent === 'Hide drinks with alcohol' && toggle.getAttribute('type') === 'button');
  toggle.click();
  check('hide: the alcohol row goes', drinks[1].hidden === true);
  check('hide: remembered on this phone', readNoAlcohol() === true);
  check('hide: the button now offers to show them', toggle.textContent === 'Show drinks with alcohol');
  const again = recipeMeal({ recipe: r, library: all, menuDocs, slot: 'dinner' });
  check('hide: a new page keeps them hidden', again.section.querySelectorAll('.recipe-drink')[1].hidden === true);
  toggle.click();
  check('show: the row comes back', drinks[1].hidden === false && readNoAlcohol() === false);
  meal.section.remove();
}
{
  // Lunch: soft only, no toggle.
  const r = byName.get('Ham and cheese sandwich');
  const meal = recipeMeal({ recipe: r, library: all, menuDocs, slot: 'lunch' });
  check('lunch: a soft drink only', meal.section.querySelectorAll('.recipe-drink').length === 1);
  check('lunch: no alcohol toggle', !meal.section.querySelector('.recipe-drinks-toggle'));
  check('a complete meal: no Goes with list', !meal.section.querySelector('fieldset'));
  check('a complete meal: headed To drink with it', meal.section.querySelector('h2').textContent === 'To drink with it' && !meal.section.querySelector('h3'));
}
{
  // Make it vegan: sides and drink follow.
  const r = byName.get('Chicken tikka masala');
  const meal = recipeMeal({ recipe: { ...r, diet: 'vegan', dietary_tags: ['vegetarian', 'vegan', 'dairy_free'] }, library: all, menuDocs, slot: 'dinner' });
  const text = meal.section.textContent;
  check('vegan version: no lassi', !/lassi/i.test(text), text);
  check('vegan version: wine label note', /label/i.test(text));
  const sides = [...meal.section.querySelectorAll('input[type="checkbox"]')].map((b) => bySlug.get(b.value));
  check('vegan version: every side vegan', sides.every((s) => (s.dietary_tags || []).includes('vegan')), sides.map((s) => s.name).join(', '));
}

console.log(`goesWithDrinks: ${checks} checks, ${failures.length} failed`);
console.log(`  mains ${mains.length}; with sides ${withSides}; drinks from menus ${menuCount}, from rules ${rulesCount}; ${tallyAlc.size} drinks with alcohol, ${tallySoft.size} soft`);
if (failures.length) {
  for (const f of failures.slice(0, 80)) console.log(`  FAIL ${f}`);
  if (failures.length > 80) console.log(`  … and ${failures.length - 80} more`);
  process.exit(1);
}
