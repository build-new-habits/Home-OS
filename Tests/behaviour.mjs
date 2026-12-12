// Phase 6 behavioural tests. These EXECUTE the code; they are not a
// syntax check. Run against the shadow repo so modules that import
// supabaseClient.js resolve without a network.

import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const REPO = process.env.GATE_REPO || '/tmp/gate-repo';

let pass = 0;
const failures = [];

function check(name, condition, detail = '') {
  if (condition) { pass += 1; console.log(`  PASS  ${name}`); }
  else { failures.push(`${name}${detail ? ' — ' + detail : ''}`); console.log(`  FAIL  ${name}  ${detail}`); }
}

function eq(name, actual, expected) {
  check(name, Object.is(actual, expected), `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

// MUST be set before the first import that pulls in supabaseClient.js: the
// shadow copy's stub reads this global at module-evaluation time, so setting
// it afterwards leaves `supabase` bound to undefined.
// data/calendar.js reaches the client on its happy path, so the last
// assertion below needs one. Minimal on purpose: the guard clauses are what
// is under test, not the query.
globalThis.__HOME_OS_SUPABASE_STUB__ = {
  from: () => {
    const b = {};
    for (const m of ['select', 'in', 'lte', 'eq', 'order']) b[m] = () => b;
    b.then = (res) => Promise.resolve({ data: [], error: null }).then(res);
    return b;
  }
};

const { computeMacros, toGrams, formatIngredientQuantity, isValidUnit, MACROS } = await import(`${REPO}/js/data/meals.js`);
const { normaliseBarcode, barcodeCandidates } = await import(`${REPO}/js/lib/barcode.js`);
const { energyKcalPer100g, mapProductToFood, missingMacroFields, suggestCategory } = await import(`${REPO}/js/lib/openFoodFacts.js`);
const { describeDependents } = await import(`${REPO}/js/data/foods.js`);
const { listEvents, EVENT_TYPES, assertSupportedRule } = await import(`${REPO}/js/data/calendar.js`);
const { formatRange, nightsBetween, describeChildren } = await import(`${REPO}/js/data/holidays.js`);
const { expand, describe, cadence } = await import(`${REPO}/js/lib/rrule.js`);
const { freshness, describeFreshness, useSoon, defaultShelfLife, needsAmount, defaultUnitFor } = await import(`${REPO}/js/data/pantry.js`);
const { parsePackSize } = await import(`${REPO}/js/lib/openFoodFacts.js`);
const { computeShortfall, describeShortfall, stockForMeal, describeStockForMeal } = await import(`${REPO}/js/lib/shortfall.js`);
const { formatQuantity, formatPackQuantity, pluraliseLabel, toStorage, toSpoons, ENTRY_UNITS, packsFor } = await import(`${REPO}/js/lib/units.js`);
const { tokenise, similarity, buildClaimPatch, describeClaim, MAX_CANDIDATES } = await import(`${REPO}/js/data/foodClaim.js`);
const { describeRestock, RESTOCK, planDepletion, describeDepletion } = await import(`${REPO}/js/data/restock.js`);
const { describeListSync } = await import(`${REPO}/js/data/listSync.js`);
const { lineCost, estimateList, describeEstimate, formatMoney, isStalePrice } = await import(`${REPO}/js/data/cost.js`);
const { dueForReorder, describeReorder, describeUsualInterval, STARTER_STAPLES } = await import(`${REPO}/js/data/staples.js`);
const { useSoonMessage, shoppingReadyMessage, describePermission, notificationsSupported, describeDelivery, exercisesLeftMessage, waterSoFarMessage } = await import(`${REPO}/js/lib/notify.js`);
const { LEVELS, LEVEL_LABELS, levelIsStale, effectiveLevel, levelLifespanDays } = await import(`${REPO}/js/data/pantry.js`);
const { visibleNav, NAV_ITEMS, FOCUS_AREAS } = await import(`${REPO}/js/navConfig.js`);
const { servingsFor, describeMember, ROLES, generateCode, describeRedeem } = await import(`${REPO}/js/data/household.js`);
const { referencePatch, hasMacros, describeOffer, describeBackfill } = await import(`${REPO}/js/data/foodReference.js`);
const { checkStyle, resolveTokens, unresolvedTokens, slugifyFoodName, MAX_STEP_WORDS } = await import(`${REPO}/js/data/mealSteps.js`);
const { groupIngredientOptions, optionLabel, shoppableIngredients } = await import(`${REPO}/js/data/meals.js`);
const { servingsForEntry, describeDiners, membersFor, remainingMembers, dietaryConflicts } = await import(`${REPO}/js/data/mealPlan.js`);
const { scoreMeals, classifyIngredient, filterByIngredient, describeGaps, describeAssumptions, STATE, BAND } = await import(`${REPO}/js/data/pantryMatch.js`);
const { filterRecipes, describeAdd } = await import(`${REPO}/js/data/recipeLibrary.js`);
// icons.js builds DOM. Only its PURE surface is testable here: this gate
// runs in plain node with no `document`, and importing was fine but calling
// was not. The DOM assertions moved to the a11y gate, which has jsdom.
const { iconNames } = await import(`${REPO}/js/lib/icons.js`);
const refDoc = JSON.parse(await (await import('node:fs/promises')).readFile(`${REPO}/data/food_reference.json`, 'utf8'));

// ============ Macros, against a hand calculation ============
console.log('\nMacros');

const oats = { name: 'Rolled oats', calories_per_100g: 379, protein_g: 13.2, fat_g: 8.1, carbs_g: 60.1 };
const stock = { name: 'Home-made stock', calories_per_100g: null, protein_g: null, fat_g: null, carbs_g: null };
const milk = { name: 'Semi-skimmed milk', calories_per_100g: 50, protein_g: 3.6, fat_g: 1.8, carbs_g: 4.8 };

// By hand: 80 g of oats at 379 kcal/100 g = 0.80 x 379 = 303.2 kcal.
// 200 g of milk at 50 kcal/100 g = 2.00 x 50 = 100 kcal. Total 403.2 kcal.
// Protein 0.80x13.2 = 10.56 plus 2.00x3.6 = 7.2 -> 17.76, shown as 17.8.
// Fat 0.80x8.1 = 6.48 plus 2.00x1.8 = 3.6 -> 10.08, shown as 10.1.
// Carbs 0.80x60.1 = 48.08 plus 2.00x4.8 = 9.6 -> 57.68, shown as 57.7.
const complete = computeMacros(
  [{ quantity_g: 80, foods: oats }, { quantity_g: 200, foods: milk }],
  { serves: 2 }
);
eq('calories total matches hand calculation', complete.totals.calories, 403.2);
eq('protein total matches hand calculation', complete.totals.protein_g, 17.8);
eq('fat total matches hand calculation', complete.totals.fat_g, 10.1);
eq('carbs total matches hand calculation', complete.totals.carbs_g, 57.7);
eq('per serving halves the total at serves 2', complete.perServing.calories, 201.6);
// Every CORE field. Fibre is optional by design (meals.js v8) and is
// covered in Tests/nutrition.mjs.
check('a fully-known meal reports every field complete',
  MACROS.every((m) => complete.complete[m.key]));
eq('a fully-known meal reports nothing incomplete', complete.incompleteCount, 0);

// A null macro must be INCOMPLETE, not zero.
const partial = computeMacros(
  [{ quantity_g: 80, foods: oats }, { quantity_g: 200, foods: stock }],
  { serves: 2 }
);
eq('an unknown ingredient does not change the total', partial.totals.calories, 303.2);
eq('the incomplete ingredient is counted', partial.incompleteCount, 1);
eq('the incomplete ingredient is named', partial.incompleteNames[0], 'Home-made stock');
check('every field is flagged incomplete when one food knows nothing',
  Object.values(partial.complete).every((v) => v === false));

// Zero is a real measurement, not missing data.
const water = { name: 'Water', calories_per_100g: 0, protein_g: 0, fat_g: 0, carbs_g: 0 };
const zeroed = computeMacros([{ quantity_g: 500, foods: water }], { serves: 1 });
eq('zero is treated as known, not unknown', zeroed.incompleteCount, 0);
eq('zero contributes zero', zeroed.totals.calories, 0);
check('zero leaves the field complete', zeroed.complete.protein_g === true);

// serves_override changes per-serving figures only.
const oneServing = computeMacros([{ quantity_g: 80, foods: oats }], { serves: 1 });
const fourServings = computeMacros([{ quantity_g: 80, foods: oats }], { serves: 4 });
eq('the whole-meal total is unaffected by servings', oneServing.totals.calories, fourServings.totals.calories);
eq('per serving divides by the servings given', fourServings.perServing.calories, 75.8);

// Degenerate inputs must not throw.
eq('no ingredients gives a zero total', computeMacros([], { serves: 2 }).totals.calories, 0);
eq('undefined ingredients is survivable', computeMacros(undefined).ingredientCount, 0);
eq('serves of 0 falls back to 1 rather than dividing by zero',
  computeMacros([{ quantity_g: 100, foods: oats }], { serves: 0 }).perServing.calories, 379);

// ============ Ingredient units (schema revision 4) ============
// Nutrition is per 100 GRAMS, so every quantity must reach grams first.
// A missing conversion factor makes the ingredient INCOMPLETE, never
// guessed: 1 ml of water is 1 g, oil is ~0.9, flour is neither.
console.log('\nIngredient units');

const milkMl = { name: 'Milk', calories_per_100g: 50, protein_g: 3.6, fat_g: 1.8, carbs_g: 4.8, grams_per_ml: 1.03 };
const eggs = { name: 'Egg', calories_per_100g: 143, protein_g: 12.6, fat_g: 9.5, carbs_g: 0.7, grams_per_item: 60 };
const noFactor = { name: 'Olive oil', calories_per_100g: 884, protein_g: 0, fat_g: 100, carbs_g: 0 };

eq('grams pass through untouched', toGrams(250, 'g', {}).grams, 250);
eq('an absent unit is treated as grams', toGrams(250, undefined, {}).grams, 250);
eq('millilitres convert by grams_per_ml', toGrams(200, 'ml', milkMl).grams, 206);
eq('items convert by grams_per_item', toGrams(2, 'item', eggs).grams, 120);
eq('ml with no factor refuses rather than assuming 1:1', toGrams(15, 'ml', noFactor).grams, null);
check('and says what is missing',
  /millilitre/.test(toGrams(15, 'ml', noFactor).reason), toGrams(15, 'ml', noFactor).reason);
eq('items with no factor refuse too', toGrams(2, 'item', noFactor).grams, null);
eq('an unknown unit refuses', toGrams(1, 'cups', milkMl).grams, null);
eq('a zero quantity refuses', toGrams(0, 'g', milkMl).grams, null);
check('the CHECK values are the accepted ones',
  isValidUnit('g') && isValidUnit('ml') && isValidUnit('item') && !isValidUnit('cups'));
eq('quantities format with their unit', formatIngredientQuantity(250, 'g'), '250 g');
eq('millilitres too', formatIngredientQuantity(500, 'ml'), '500 ml');
eq('items pluralise', formatIngredientQuantity(2, 'item'), '2 items');
eq('one item is singular', formatIngredientQuantity(1, 'item'), '1 item');

// Hand calculation across three units:
//   200 ml milk x 1.03 = 206 g -> 206/100 x 50   = 103.0 kcal
//   2 eggs x 60         = 120 g -> 120/100 x 143 = 171.6 kcal
//   15 ml oil, no factor        -> contributes NOTHING
const mixed = computeMacros([
  { quantity_g: 200, unit: 'ml', foods: milkMl },
  { quantity_g: 2, unit: 'item', foods: eggs },
  { quantity_g: 15, unit: 'ml', foods: noFactor }
], { serves: 2 });
eq('mixed units total matches the hand calculation', mixed.totals.calories, 274.6);
eq('the unconvertible ingredient is counted incomplete', mixed.incompleteCount, 1);
eq('and named', mixed.incompleteNames[0], 'Olive oil');
eq('with a reason the UI can show', mixed.unconvertible.length, 1);
check('the reason names the missing factor',
  /millilitre/.test(mixed.unconvertible[0].reason), mixed.unconvertible[0].reason);
// The critical one: it must not have silently contributed 15 g of oil.
check('an unconvertible ingredient contributes ZERO, not a guess',
  mixed.totals.fat_g === Math.round((200 * 1.03 / 100 * 1.8 + 120 / 100 * 9.5) * 10) / 10,
  String(mixed.totals.fat_g));

// ============ Barcode normalisation ============
console.log('\nBarcode normalisation');

eq('EAN-13 passes through', normaliseBarcode('5000159407236'), '5000159407236');
// This is the case the Node decode run exposed: a UPC-A symbol comes back
// as 12 digits from BOTH engines, but the databases key on the 13.
eq('UPC-A 12 digits gains the leading zero', normaliseBarcode('123456789050'), '0123456789050');
eq('GTIN-14 with a leading zero is trimmed to 13', normaliseBarcode('05000159407236'), '5000159407236');
eq('EAN-8 passes through', normaliseBarcode('40170725'), '40170725');
eq('spaces and hyphens are stripped', normaliseBarcode(' 5000-159 407236 '), '5000159407236');
eq('a wrong-length number is refused', normaliseBarcode('12345'), null);
eq('text is refused', normaliseBarcode('not a barcode'), null);
eq('null is refused', normaliseBarcode(null), null);
eq('an empty string is refused', normaliseBarcode(''), null);

const candidates = barcodeCandidates('123456789050');
check('candidates try the EAN-13 form first', candidates[0] === '0123456789050');
check('candidates keep the raw form as a fallback', candidates.includes('123456789050'));
eq('candidates do not repeat themselves', barcodeCandidates('5000159407236').length, 1);

// ============ Open Food Facts mapping ============
console.log('\nOpen Food Facts mapping');

eq('an explicit kcal figure is used as-is',
  energyKcalPer100g({ 'energy-kcal_100g': 379 }), 379);
// The trap: reading a bare energy value as kcal overstates by 4.184x.
eq('kilojoules are converted, not copied',
  energyKcalPer100g({ 'energy-kj_100g': 1590 }), 380.02);
eq('a bare energy value is assumed to be kJ, which is what OFF stores',
  energyKcalPer100g({ energy_100g: 1590 }), 380.02);
eq('a bare energy value stated as kcal is trusted',
  energyKcalPer100g({ energy_100g: 379, energy_unit: 'kcal' }), 379);
eq('no energy data gives null, not zero', energyKcalPer100g({}), null);
eq('kcal wins over kJ when both are present',
  energyKcalPer100g({ 'energy-kcal_100g': 379, 'energy-kj_100g': 9999 }), 379);

const mapped = mapProductToFood({
  product_name: 'Baked Beans',
  brands: 'Heinz',
  quantity: '415g',
  nutriments: { 'energy-kcal_100g': '78', proteins_100g: '4.7', fat_100g: '0.2', carbohydrates_100g: '12.9' }
}, '5000157024671');
eq('the brand is prefixed to the name', mapped.name.startsWith('Heinz Baked Beans'), true);
eq('the pack size is kept in the name', mapped.name.includes('(415g)'), true);
eq('string numbers are coerced', mapped.protein_g, 4.7);
eq('the source is recorded as openfoodfacts', mapped.source, 'openfoodfacts');
eq('the barcode is carried through', mapped.barcode, '5000157024671');

const noBrandDupe = mapProductToFood({ product_name: 'Heinz Baked Beans', brands: 'Heinz', nutriments: {} }, '1');
eq('a brand already in the name is not repeated', noBrandDupe.name, 'Heinz Baked Beans');

eq('a nameless product is refused rather than saved blank',
  mapProductToFood({ brands: 'Heinz', nutriments: {} }, '1'), null);
eq('a missing product object is refused', mapProductToFood(null, '1'), null);

const sparse = mapProductToFood({ product_name: 'Mystery jar', nutriments: { proteins_100g: 2 } }, '1');
eq('absent macros stay null, never zero', sparse.fat_g, null);
const missing = missingMacroFields(sparse);
check('missing fields are reported for honest UI copy',
  missing.includes('calories') && missing.includes('fat') && missing.includes('carbohydrate')
  && !missing.includes('protein'), JSON.stringify(missing));

// ============ Category suggestion from a barcode ============
// A SUGGESTION, never a saved default. OFF's tags are community-maintained
// and inconsistent, and it barely covers non-food — so the view must make
// the user confirm. These assertions pin the mapping, not the policy.
console.log('\nCategory suggestion');

eq('beverages suggest drink', suggestCategory({ categories_tags: ['en:beverages'] }), 'drink');
eq('frozen wins over the food type it also carries',
  suggestCategory({ categories_tags: ['en:meals', 'en:frozen-foods'] }), 'food_frozen');
eq('dairy suggests fresh', suggestCategory({ categories_tags: ['en:dairies', 'en:milks'] }), 'food_fresh');
eq('tinned suggests cupboard', suggestCategory({ categories_tags: ['en:canned-foods'] }), 'food_ambient');
eq('shampoo suggests personal care', suggestCategory({ categories_tags: ['en:shampoos'] }), 'personal');
eq('an unrecognised tag suggests nothing', suggestCategory({ categories_tags: ['en:widgets'] }), null);
eq('no tags suggest nothing', suggestCategory({ categories_tags: [] }), null);
eq('a missing product suggests nothing', suggestCategory(null), null);

const scanned = mapProductToFood({
  product_name: 'Semi Skimmed Milk', brands: 'Tesco',
  categories_tags: ['en:dairies', 'en:milks'], nutriments: { 'energy-kcal_100g': 50 }
}, '5000000000000');
eq('a mapped product carries the suggestion', scanned.suggestedCategory, 'food_fresh');
check('and does NOT carry a ready-to-save category field',
  !('category' in scanned), JSON.stringify(Object.keys(scanned)));

// ============ Dependent descriptions ============
console.log('\nDelete confirmations');

eq('no dependents gives an empty description',
  describeDependents({ meal_ingredients: 0, pantry_stock: 0, shopping_list_items: 0, total: 0 }), '');
eq('one dependent reads naturally',
  describeDependents({ meal_ingredients: 3, pantry_stock: 0, shopping_list_items: 0, total: 3 }), '3 meals');
eq('a single dependent is singular',
  describeDependents({ meal_ingredients: 1, pantry_stock: 0, shopping_list_items: 0, total: 1 }), '1 meal');
// Counting only meals would have said "0 meals" then hit a raw FK error.
eq('non-meal dependents are named too',
  describeDependents({ meal_ingredients: 2, pantry_stock: 1, shopping_list_items: 1, total: 4 }),
  '2 meals, 1 pantry entry and 1 shopping list item');

// ============ calendar_events is shared: the filter is not optional ============
// Regression guard. listEvents() v1 returned EVERY event type, and
// views/chores.js rendered all of them as chores. Invisible while chores
// were the only writer; it would have started corrupting the chores
// calendar the moment Phase 8 wrote its first work_location row.
console.log('\ncalendar_events type filter');

const noFilter = await listEvents('2026-08-01', '2026-11-01');
check('listEvents refuses to run without eventTypes', noFilter.ok === false);
check('and says what the caller should pass',
  /eventTypes/.test(noFilter.error.message), noFilter.error && noFilter.error.message);

const emptyFilter = await listEvents('2026-08-01', '2026-11-01', { eventTypes: [] });
check('an empty eventTypes array is refused too', emptyFilter.ok === false);

const badFilter = await listEvents('2026-08-01', '2026-11-01', { eventTypes: ['chore', 'nonsense'] });
check('an unknown event type is refused', badFilter.ok === false);
check('the unknown type is named', /nonsense/.test(badFilter.error.message));

const good = await listEvents('2026-08-01', '2026-11-01', { eventTypes: ['chore'] });
check('a valid call succeeds', good.ok === true);

check('EVENT_TYPES matches the CHECK constraint exactly',
  JSON.stringify(EVENT_TYPES) === JSON.stringify(['chore', 'holiday', 'work_location', 'custom']),
  JSON.stringify(EVENT_TYPES));

// ============ Bounded repeats ============
// These were CHARACTERISATION tests: they asserted that UNTIL and COUNT were
// silently ignored, so the trap was documented rather than rediscovered.
// rrule.js v2 honours both, so they are now correctness tests. An end date
// the app accepts and then ignores is worse than one it refuses.
console.log('\nrrule honours UNTIL and COUNT');

const bounded = expand('FREQ=DAILY;UNTIL=20260828', '2026-08-24', '2026-08-24', '2026-09-07');
eq('UNTIL stops the series — 5 dates, not 15', bounded.length, 5);
eq('and the last one is the UNTIL date itself (inclusive)', bounded[bounded.length - 1], '2026-08-28');
const counted = expand('FREQ=DAILY;COUNT=7', '2026-08-24', '2026-08-24', '2026-09-07');
eq('COUNT stops the series — 7 dates, not 15', counted.length, 7);

// The trap this replaces: COUNT must be counted from the RULE's start, not
// from the start of whatever window is being rendered. Otherwise a series
// that finished in August reappears the moment September is opened.
eq('a spent COUNT does not refill in a later window',
  expand('FREQ=DAILY;COUNT=7', '2026-08-24', '2026-09-01', '2026-09-07').length, 0);
eq('a window opening mid-series only gets what is left',
  expand('FREQ=DAILY;COUNT=7', '2026-08-24', '2026-08-28', '2026-09-07').length, 3);
eq('a window entirely after UNTIL is empty',
  expand('FREQ=DAILY;UNTIL=20260828', '2026-08-24', '2026-08-29', '2026-09-07').length, 0);
eq('UNTIL accepts the extended date form too',
  expand('FREQ=DAILY;UNTIL=2026-08-26', '2026-08-24', '2026-08-24', '2026-09-07').length, 3);

// An end that is honoured must also be SAID, or the preview lies.
check('describe states an UNTIL', /until 2026-12-25/.test(describe('FREQ=WEEKLY;BYDAY=MO;UNTIL=20261225')));
check('describe states a COUNT', /3 times/.test(describe('FREQ=DAILY;COUNT=3')));

// Nonsense must be refused, not absorbed.
let rejected = false;
try { expand('FREQ=DAILY;UNTIL=soon', '2026-08-24', '2026-08-24', '2026-09-07'); } catch { rejected = true; }
check('an unreadable UNTIL is refused rather than ignored', rejected);
let bothRefused = false;
try { expand('FREQ=DAILY;UNTIL=20260828;COUNT=3', '2026-08-24', '2026-08-24', '2026-09-07'); } catch { bothRefused = true; }
check('UNTIL and COUNT together are refused as ambiguous', bothRefused);

console.log('\nCadence is derived from the rule, never stored');
// A cadence column would be a second source for a fact the rule already
// determines, and the two would drift the first time a rule was edited.
eq('daily', cadence('FREQ=DAILY'), 'daily');
eq('every 7 days is really weekly', cadence('FREQ=DAILY;INTERVAL=7'), 'weekly');
eq('weekly', cadence('FREQ=WEEKLY;BYDAY=MO'), 'weekly');
eq('every 4 weeks is really monthly', cadence('FREQ=WEEKLY;BYDAY=MO;INTERVAL=4'), 'monthly');
eq('monthly', cadence('FREQ=MONTHLY;BYMONTHDAY=1'), 'monthly');
eq('every 3 months is seasonal', cadence('FREQ=MONTHLY;BYMONTHDAY=1;INTERVAL=3'), 'seasonal');
eq('a task with no rule is a one-off', cadence(null), 'once');
eq('an unreadable rule is a one-off rather than a crash', cadence('FREQ=NONSENSE'), 'once');

console.log('\nassertSupportedRule defers to the engine');
check('a plain weekly rule is accepted',
  assertSupportedRule('FREQ=WEEKLY;INTERVAL=1;BYDAY=TU,TH').ok === true);
check('a null rule is accepted (a one-off has no rule)', assertSupportedRule(null).ok === true);
// These two were refused while the engine ignored them. It does not now.
check('UNTIL is accepted now the engine honours it',
  assertSupportedRule('FREQ=DAILY;UNTIL=20260828').ok === true);
check('COUNT is accepted now the engine honours it',
  assertSupportedRule('FREQ=DAILY;COUNT=7').ok === true);
check('lower case is still refused', assertSupportedRule('freq=daily;until=20260828').ok === false);
check('a rule the engine cannot read is still refused',
  assertSupportedRule('FREQ=HOURLY').ok === false);
// Phase 4's rules must survive the guard, or cleared code breaks.
for (const rule of ['FREQ=WEEKLY;INTERVAL=2;BYDAY=MO', 'FREQ=MONTHLY;INTERVAL=1;BYMONTHDAY=15', 'FREQ=DAILY;INTERVAL=3']) {
  check(`Phase 4 chores rule still accepted: ${rule}`, assertSupportedRule(rule).ok === true);
}

// ============ Holiday ranges ============
console.log('\nHoliday ranges');

eq('a range inside one month reads naturally', formatRange('2026-08-24', '2026-08-31'), '24 to 31 August 2026');
eq('a range across months spells both', formatRange('2026-08-30', '2026-09-02'), '30 August to 2 September 2026');
eq('a single day has no range', formatRange('2026-08-24', '2026-08-24'), '24 August 2026');
eq('days are inclusive of both ends', nightsBetween('2026-08-24', '2026-08-31'), 8);
eq('a one-day holiday is one day', nightsBetween('2026-08-24', '2026-08-24'), 1);
eq('a bad date gives null rather than NaN', nightsBetween('nonsense', '2026-08-31'), null);

eq('no children gives an empty description',
  describeChildren({ checklist: 0, purchases: 0, total: 0 }), '');
eq('both child kinds are named',
  describeChildren({ checklist: 8, purchases: 5, total: 13 }), '8 checklist items and 5 things to buy');
eq('singulars are singular',
  describeChildren({ checklist: 1, purchases: 0, total: 1 }), '1 checklist item');

// ============ Pantry freshness (Phase 7) ============
// Pure, and tested against FIXED dates rather than whatever today is.
// last_restocked + shelf_life_days -- never updated_at, which moves when a
// row is edited for any reason and would silently reset freshness.
console.log('\nPantry freshness');

eq('well within shelf life is fresh',
  freshness({ last_restocked: '2026-08-20', shelf_life_days: 5 }, '2026-08-21').state, 'fresh');
eq('near the end is worth using up',
  freshness({ last_restocked: '2026-08-18', shelf_life_days: 5 }, '2026-08-21').state, 'soon');
eq('past its time says so',
  freshness({ last_restocked: '2026-08-10', shelf_life_days: 5 }, '2026-08-21').state, 'past');
eq('no restock date is UNKNOWN, not fresh',
  freshness({ last_restocked: null, shelf_life_days: 5 }, '2026-08-21').state, 'unknown');
eq('no shelf life is UNKNOWN, not fresh',
  freshness({ last_restocked: '2026-08-20', shelf_life_days: null }, '2026-08-21').state, 'unknown');
check('unknown says WHICH piece is missing',
  /no date stocked/.test(freshness({ last_restocked: null, shelf_life_days: 5 }, '2026-08-21').reason));

// ---- A printed use-by beats a calculated one, and reads differently -----
// shelf_life_days is a guess: N days from whenever it was stocked. use_by
// is what the jar says. The wording must never let one pass for the other,
// because an estimate shown as a hard date gets trusted at the fridge.
eq('a use-by date wins over the shelf-life estimate',
  freshness({ use_by: '2026-08-24', last_restocked: '2026-08-01', shelf_life_days: 365 }, '2026-08-21').daysLeft, 3);
eq('and it is reported as coming from the label',
  freshness({ use_by: '2026-08-24', last_restocked: '2026-08-01', shelf_life_days: 365 }, '2026-08-21').source, 'label');
eq('with no use-by, the estimate is used and says so',
  freshness({ last_restocked: '2026-08-20', shelf_life_days: 5 }, '2026-08-21').source, 'estimate');
eq('a use-by in the past is PAST even with shelf life left',
  freshness({ use_by: '2026-08-19', last_restocked: '2026-08-01', shelf_life_days: 365 }, '2026-08-21').state, 'past');
eq('a use-by today is worth using up, not past',
  freshness({ use_by: '2026-08-21' }, '2026-08-21').state, 'soon');
check('a real date is stated WITHOUT the word "about"',
  !/about/i.test(describeFreshness(freshness({ use_by: '2026-09-03' }, '2026-08-21'))),
  describeFreshness(freshness({ use_by: '2026-09-03' }, '2026-08-21')));
check('an estimate KEEPS the word "about"',
  /about/i.test(describeFreshness(freshness({ last_restocked: '2026-08-20', shelf_life_days: 40 }, '2026-08-21'))));
check('a real date is written unambiguously, never 03/09',
  /3 September 2026/.test(describeFreshness(freshness({ use_by: '2026-09-03' }, '2026-08-21'))));

console.log('\nShortfall — the meal plan minus the pantry');
// Hand-calculated. Porridge serves 2: 100 g oats, 200 ml milk, 2 eggs.
const sfOats = { id: 'f1', name: 'Oats' };
const sfMilk = { id: 'f2', name: 'Milk', grams_per_ml: 1.03 };
const sfEggs = { id: 'f3', name: 'Eggs' };
const sfFoods = [sfOats, sfMilk, sfEggs];
const sfPlan = [{ meal_id: 'm1', serves_override: null, meals: { id: 'm1', name: 'Porridge', default_serves: 2 } }];
const sfIngredients = [
  { meal_id: 'm1', food_id: 'f1', quantity_g: 100, unit: 'g', foods: sfOats },
  { meal_id: 'm1', food_id: 'f2', quantity_g: 200, unit: 'ml', foods: sfMilk },
  { meal_id: 'm1', food_id: 'f3', quantity_g: 2, unit: 'item', foods: sfEggs }
];
const sf = (pantry, plan = sfPlan) => computeShortfall({
  plan, ingredients: sfIngredients, pantry, foods: sfFoods, todayISO: '2026-08-27'
});
const find = (result, name) => result.items.find((i) => i.food.name === name);

eq('an empty pantry needs all three', sf([]).items.length, 3);

// RULE 1: enough stock produces NO line. This is the difference between a
// shopping list and an inventory printout.
check('a food with enough stock does not appear at all',
  !find(sf([{ food_id: 'f1', current_qty: 500, unit: 'g', foods: sfOats }]), 'Oats'));

// RULE 2: no pantry row means zero, not unknown.
eq('a food with no pantry row is needed in full', find(sf([]), 'Oats').shortfall, 100);

eq('partial stock is subtracted',
  find(sf([{ food_id: 'f1', current_qty: 60, unit: 'g', foods: sfOats }]), 'Oats').shortfall, 40);

// RULE 3: NULL is "not recorded" and is NOT zero and NOT enough.
const unrecorded = find(sf([{ food_id: 'f1', current_qty: null, unit: 'g', foods: sfOats }]), 'Oats');
check('an unrecorded amount is listed but flagged as not comparable', !unrecorded.comparable);
check('and the line says why', /never recorded/.test(describeShortfall(unrecorded)));

// RULE 5: past its use-by is not stock — you cannot cook with it.
const expired = find(sf([{ food_id: 'f1', current_qty: 500, unit: 'g', use_by: '2026-08-20', foods: sfOats }]), 'Oats');
check('stock past its use-by is not counted', !!expired && expired.shortfall === 100);
check('and the line says it is out of date rather than pretending the cupboard is empty',
  /past its use-by/.test(describeShortfall(expired)));

// A serves_override scales the requirement.
eq('doubling the servings doubles what is needed',
  find(sf([], [{ meal_id: 'm1', serves_override: 4, meals: { id: 'm1', name: 'Porridge', default_serves: 2 } }]), 'Oats').shortfall, 200);

// THE POISON CASE: dividing by zero would make every figure Infinity.
const broken = sf([], [{ meal_id: 'm1', serves_override: null, meals: { id: 'm1', name: 'Broken', default_serves: 0 } }]);
eq('a meal with zero servings poisons nothing', broken.items.length, 0);
eq('and it is reported as skipped rather than dropped', broken.skipped.length, 1);

// Arithmetic in grams, shopping in the unit you buy in.
const milkShort = find(sf([{ food_id: 'f2', current_qty: 50, unit: 'ml', foods: sfMilk }]), 'Milk');
eq('milk is shopped for in millilitres, not grams', milkShort.unit, 'ml');
eq('and the shortfall is right', milkShort.shortfall, 150);
check('what you already hold is stated, not reported as none',
  /you have 50 ml/.test(describeShortfall(milkShort)), describeShortfall(milkShort));

// No conversion factor: list the full amount and SAY SO. Never guess.
const sfNoFactor = find(sf([{ food_id: 'f3', current_qty: 6, unit: 'item', foods: sfEggs }]), 'Eggs');
check('a unit that cannot be converted is flagged, never silently converted',
  !sfNoFactor || !sfNoFactor.comparable || sfNoFactor.unit === 'item');

console.log('\nCan I cook this? — per-recipe stock');
const smStock = (pantry, serves = 2) => stockForMeal({
  ingredients: sfIngredients, pantry, foods: sfFoods,
  serves, defaultServes: 2, todayISO: '2026-08-27'
});
eq('an empty pantry has none of it', smStock([]).inStock, 0);
eq('and names every missing ingredient', smStock([]).missing.length, 3);
eq('enough of one ingredient counts it',
  smStock([{ food_id: 'f1', current_qty: 500, unit: 'g', foods: sfOats }]).inStock, 1);
eq('not enough of one does NOT count it',
  smStock([{ food_id: 'f1', current_qty: 10, unit: 'g', foods: sfOats }]).inStock, 0);
// Cooking for more people changes the answer — that is the point of scaling.
eq('doubling the servings can turn "have it" into "short"',
  smStock([{ food_id: 'f1', current_qty: 150, unit: 'g', foods: sfOats }], 4).inStock, 0);
// Same rules as the shortfall, answered per recipe.
eq('stock past its use-by is not counted as had',
  smStock([{ food_id: 'f1', current_qty: 500, unit: 'g', use_by: '2026-08-01', foods: sfOats }]).expiring.length, 1);
eq('an unrecorded amount is "cannot be counted", not "missing"',
  smStock([{ food_id: 'f1', current_qty: null, unit: 'g', foods: sfOats }]).unknown.length, 1);
check('the line NAMES what is short rather than only counting it',
  /short of/.test(describeStockForMeal(smStock([]))), describeStockForMeal(smStock([])));

console.log('\nPack size is read from the label, or refused');
// A wrong pack size becomes the amount you are recorded as having, and the
// shopping list then buys the wrong quantity. Refusing beats guessing.
eq('grams', parsePackSize('330g').amount, 330);
eq('millilitres, with the estimate mark', parsePackSize('150 ml e').unit, 'ml');
eq('litres become millilitres', parsePackSize('1L').amount, 1000);
eq('kilos become grams', parsePackSize('0,5 kg').amount, 500);
eq('centilitres become millilitres', parsePackSize('75cl').amount, 750);
eq('a multipack is REFUSED, not multiplied', parsePackSize('4 x 125g'), null);
eq('two numbers is refused — which one is the size?', parsePackSize('330g (drained 240g)'), null);
eq('"1 pack" is not a measurement', parsePackSize('1 pack'), null);
eq('nothing at all is refused', parsePackSize(''), null);
eq('days left is exact',
  freshness({ last_restocked: '2026-08-18', shelf_life_days: 5 }, '2026-08-21').daysLeft, 2);
// A long shelf life needs a proportionally longer warning than two days.
eq('a tin gets a proportional warning window, not a fixed one',
  freshness({ last_restocked: '2026-01-01', shelf_life_days: 365 }, '2026-11-01').state, 'soon');

check('the description is neutral, never alarming',
  !/expired|warning|bad|throw/i.test(
    describeFreshness(freshness({ last_restocked: '2026-08-10', shelf_life_days: 5 }, '2026-08-21'))),
  describeFreshness(freshness({ last_restocked: '2026-08-10', shelf_life_days: 5 }, '2026-08-21')));

const soonList = useSoon([
  { id: 'a', last_restocked: '2026-08-20', shelf_life_days: 5 },
  { id: 'b', last_restocked: '2026-08-18', shelf_life_days: 5 },
  { id: 'c', last_restocked: '2026-08-10', shelf_life_days: 5 },
  { id: 'd', last_restocked: null, shelf_life_days: null }
], '2026-08-21');
eq('only soon and past appear in the use-up list', soonList.length, 2);
eq('most urgent first', soonList[0].row.id, 'c');
check('an unknown row is NOT listed as needing using up',
  !soonList.some((e) => e.row.id === 'd'));
// 30 Nov 2026: Today mentions fresh food only, and goes quiet a few days
// after the date (Graeme: flour "use by 31 October", an avocado "46 days ago").
{
  const { useSoonFresh } = await import(pathToFileURL(path.join(REPO, 'js/data/pantry.js')).href);
  const fresh = useSoonFresh([
    { id: 'b', last_restocked: '2026-08-18', shelf_life_days: 5 },
    { id: 'c', last_restocked: '2026-08-10', shelf_life_days: 5 },
    { id: 'flour', use_by: '2026-08-01', shelf_life_days: 365 },
    { id: 'tofu', last_restocked: '2026-05-01', shelf_life_days: 60 }
  ], '2026-08-21');
  eq('Today: fresh food near its date', fresh.map((e) => e.row.id).join(','), 'b');
}

eq('fresh food gets a short default shelf life', defaultShelfLife('food_fresh'), 5);
eq('cupboard food gets a long one', defaultShelfLife('food_ambient'), 365);
eq('things that do not expire get no default', defaultShelfLife('home'), null);
eq('an unknown category gets no default', defaultShelfLife('nonsense'), null);

console.log('\nA missing amount is not zero');
// This shipped: "How much" was left blank on seven scanned jars and every one
// was stored as 0. To the shortfall, 0 and "no pantry row" mean the same
// thing — you have none — so a captured shelf would have been rebought in
// full. NULL is a third state and has to survive as one.
const noneRecorded = { id: 'a', current_qty: null, unit: 'item' };
const explicitZero = { id: 'b', current_qty: 0, unit: 'item' };
const hasSome = { id: 'c', current_qty: 2, unit: 'item' };
eq('a null amount is flagged as needing one', needsAmount([noneRecorded]).length, 1);
eq('a zero amount is flagged too — it may be the old bug', needsAmount([explicitZero]).length, 1);
eq('a real amount is not flagged', needsAmount([hasSome]).length, 0);
eq('only the incomplete rows come back', needsAmount([noneRecorded, explicitZero, hasSome]).length, 2);
eq('an empty pantry flags nothing', needsAmount([]).length, 0);
check('null is not silently read as zero', needsAmount([noneRecorded])[0].current_qty === null);

console.log('\nNew stock starts in the unit you buy it in');
// You buy a JAR of harissa, not 180 grams of it — the pack size is already
// in the name. Loose fresh food is the exception worth weighing.
eq('a cupboard item starts as items', defaultUnitFor('food_ambient'), 'item');
eq('a household item starts as items', defaultUnitFor('household'), 'item');
eq('fresh food starts in grams', defaultUnitFor('food_fresh'), 'g');
eq('an unknown category still gets a usable unit', defaultUnitFor('nonsense'), 'item');

console.log('\nQuantity formatting');
eq('grams below a kilo stay grams', formatQuantity(250, 'g'), '250 g');
eq('grams above a kilo become kg', formatQuantity(2400, 'g'), '2.4 kg');
eq('millilitres above a litre become litres', formatQuantity(1500, 'ml'), '1.5 l');
eq('one item is singular', formatQuantity(1, 'item'), '1 item');
eq('items pluralise', formatQuantity(3, 'item'), '3 items');
check('a unit is ALWAYS present', /[a-z]/.test(formatQuantity(500, 'g')));

// ============ Phase 11: claiming a scan into an existing food ============
console.log('\nClaim ranking');

// The food you typed is nearly always shorter than the name on the packet.
// Scoring against the smaller token set is what stops that being punished.
check('a typed name matches a longer packet name',
  similarity('Chorizo', 'Unearthed Spanish Cooking Chorizo Ring') === 1);
check('an unrelated food scores nothing',
  similarity('Chorizo', 'Semi Skimmed Milk') === 0);
check('the supermarket name alone is not a match',
  similarity('Tesco Chopped Tomatoes', 'Tesco Semi Skimmed Milk') === 0,
  'stopwords must strip the retailer');
check('a partial match scores between the two',
  similarity('Chopped tomatoes', 'Napolina Chopped Tomatoes Tin') === 1);
check('short filler words are dropped', !tokenise('Tin of the Best Ham').includes('the'));
check('an empty name cannot match anything', similarity('', 'Chorizo') === 0);
eq('the list stays short enough to glance at', MAX_CANDIDATES, 5);

console.log('\nClaim merges, and never overwrites');

const typedFood = {
  id: 'f1', name: 'Chorizo', barcode: null,
  calories_per_100g: null, protein_g: null, fat_g: null, carbs_g: null,
  grams_per_item: null, grams_per_ml: null
};
const scan = {
  barcode: '5012345678900', source: 'openfoodfacts',
  calories_per_100g: 455, protein_g: 24.1, fat_g: 38.2, carbs_g: 1.9
};
const filled = buildClaimPatch(typedFood, scan);
eq('the barcode is attached', filled.barcode, '5012345678900');
eq('calories are filled in', filled.calories_per_100g, 455);
eq('the source becomes Open Food Facts', filled.source, 'openfoodfacts');

// The failure this guards against: Open Food Facts has gaps, and a merge
// that wrote null over a real figure would make scanning something you
// learn to avoid.
const partlyKnown = { ...typedFood, protein_g: 25, calories_per_100g: 450 };
const gapped = buildClaimPatch(partlyKnown, {
  barcode: '5012345678900', source: 'openfoodfacts',
  calories_per_100g: null, protein_g: undefined, fat_g: 38.2, carbs_g: 1.9
});
check('an existing figure is never overwritten', gapped.protein_g === undefined);
check('a null from the scan does not clear a real value', gapped.calories_per_100g === undefined);
eq('a genuinely missing figure is still filled', gapped.fat_g, 38.2);

const barcodeOnly = buildClaimPatch(typedFood, { barcode: '5012345678900', source: 'openfoodfacts' });
eq('a barcode-only scan still attaches the barcode', barcodeOnly.barcode, '5012345678900');
check('but does not claim Open Food Facts as a source', barcodeOnly.source === undefined,
  'source must only change when data actually arrived');

const packSized = buildClaimPatch(typedFood, { barcode: '5012345678900', grams_per_item: 400 });
eq('a pack size lands as grams per item', packSized.grams_per_item, 400);
check('a negative figure is rejected outright',
  buildClaimPatch(typedFood, { barcode: '5012345678900', protein_g: -3 }).protein_g === undefined);

check('the claim is described in plain words',
  describeClaim({ name: 'Chorizo' }, ['calories_per_100g', 'protein_g']).includes('Chorizo'));
check('a barcode-only claim says the nutrition is unchanged',
  describeClaim({ name: 'Chorizo' }, []).includes('unchanged'));

console.log('\nBought means it is in the cupboard');

// Units disagreeing is the corruption case: 4 items added to 1600 grams is
// silently wrong and only surfaces weeks later as a nonsense list.
const mismatch = describeRestock(RESTOCK.UNIT_MISMATCH, {
  foodName: 'Chopped tomatoes', listUnit: 'item', stockUnit: 'g'
});
check('a unit mismatch names both units', mismatch.includes('item') && mismatch.includes('g'));
check('and says the pantry was left alone', /left alone/.test(mismatch));
check('an increase reads as a fact, not a congratulation',
  !/well done|great|nice/i.test(describeRestock(RESTOCK.INCREASED, { foodName: 'Rice' })));
check('a missing amount still says the date was recorded',
  describeRestock(RESTOCK.NO_AMOUNT, { foodName: 'Rice' }).includes('restocked'));
check('every outcome produces a sentence',
  Object.values(RESTOCK).every((o) => typeof describeRestock(o, { foodName: 'X' }) === 'string'
    && describeRestock(o, { foodName: 'X' }).length > 0));

console.log('');

// ============ Phase 18: households ============
console.log('\nServings across a household');

// Cooking slightly too much is a leftover. Cooking slightly too little is
// someone going without. The rounding is asymmetric on purpose.
const adult = { portion_factor: 1, role: 'adult', dietary_tags: [] };
const child = { portion_factor: 0.6, role: 'child', dietary_tags: [] };

eq('two adults need two servings', servingsFor([adult, adult]), 2);
eq('two adults and a child round UP, never down', servingsFor([adult, adult, child]), 3);
eq('one adult and one child land on a half', servingsFor([adult, child]), 2);
eq('a lone child still gets a whole serving', servingsFor([child]), 1);
eq('nobody named means cook for one, not for nobody', servingsFor([]), 1);
check('a missing portion_factor is treated as a full adult',
  servingsFor([{ }, { }]) === 2, 'a null must never silently shrink the shop');

console.log('\nDescribing a member');
check('a member with no sign-in says so',
  describeMember({ display_name: 'Sam', role: 'child', portion_factor: 0.6, user_id: null,
    dietary_tags: [] }).includes('No sign-in'));
check('a non-standard portion is spelled out, not left as a bare number',
  describeMember({ display_name: 'Sam', role: 'child', portion_factor: 0.6, user_id: null,
    dietary_tags: [] }).includes('adult portion'));
check('a full portion is not mentioned at all',
  !describeMember({ display_name: 'A', role: 'adult', portion_factor: 1, user_id: 'u1',
    dietary_tags: [] }).includes('portion'),
  'stating the default is noise');
check('dietary tags are named in plain words',
  describeMember({ display_name: 'A', role: 'adult', portion_factor: 1, user_id: 'u1',
    dietary_tags: ['vegetarian'] }).includes('Vegetarian'));
check('the three roles are exactly owner, adult, child',
  ROLES.map((r) => r.value).join(',') === 'owner,adult,child');

console.log('');

// ============ Phase 12: pack labels and household measures ============
console.log('\nPack labels');

const tin = { item_label: 'tin', grams_per_item: 400 };

eq('four tins say tins, and say what they weigh',
  formatPackQuantity(4, 'item', tin), '4 tins (1.6 kg)');
eq('one tin is singular', formatPackQuantity(1, 'item', tin), '1 tin (400 g)');
eq('no label falls back to the old wording',
  formatPackQuantity(4, 'item', {}), '4 items');
// The bracket is DERIVED. Without a weight there is nothing honest to put
// in it, and an invented total gets trusted standing in an aisle.
eq('an unknown item weight omits the total, never guesses it',
  formatPackQuantity(4, 'item', { item_label: 'jar' }), '4 jars');
eq('irregular plurals are looked up, not inferred',
  pluraliseLabel('loaf', 2), 'loaves');
eq('a label already plural is left alone', pluraliseLabel('greens', 3), 'greens');
eq('one of anything stays singular', pluraliseLabel('slice', 1), 'slice');
eq('a blank label still produces a word', pluraliseLabel('', 3), 'items');

console.log('\nTeaspoons and tablespoons are display units');

eq('two tablespoons are stored as thirty millilitres',
  JSON.stringify(toStorage(2, 'tbsp')), '{"value":30,"unit":"ml"}');
eq('two teaspoons are stored as ten millilitres',
  JSON.stringify(toStorage(2, 'tsp')), '{"value":10,"unit":"ml"}');
eq('grams pass through untouched',
  JSON.stringify(toStorage(250, 'g')), '{"value":250,"unit":"g"}');
check('a non-number is refused rather than stored as NaN', toStorage('abc', 'g') === null);
check('no entry unit is ever stored as itself',
  ENTRY_UNITS.every((u) => ['g', 'ml', 'item'].includes(u.store)),
  'schema.md forbids storing display units');

eq('thirty millilitres reads back as two tablespoons',
  formatPackQuantity(30, 'ml'), '2 tbsp');
eq('ten millilitres reads back as two teaspoons',
  formatPackQuantity(10, 'ml'), '2 tsp');
// A conversion producing a fraction nobody would measure is a worse label
// than the number it replaced.
eq('two hundred millilitres of milk stays millilitres',
  formatPackQuantity(200, 'ml'), '200 ml');
check('a non-multiple is not forced into spoons', toSpoons(23) === null);
check('½ tsp of seeds reads as a spoon, not ml', toSpoons(2.5) && toSpoons(2.5).text === '½ tsp');
check('¼ tsp reads as a spoon', toSpoons(1.25) && toSpoons(1.25).text === '¼ tsp');
check('1½ tbsp reads as a spoon', toSpoons(22.5) && toSpoons(22.5).text === '1½ tbsp');
check('7.5 ml reads as 1½ tsp', toSpoons(7.5) && toSpoons(7.5).text === '1½ tsp');
check('nothing at or above the ceiling becomes spoons', toSpoons(60) === null);

// Regression, found on a real pantry screen 01 Sep: the form label said
// "Amount in items" while the list above it said "4 tins". The label has to
// reach the form, not only the summary line.
eq('the unit word beside an input uses the label too',
  pluraliseLabel('tin', 2), 'tins');

check('the original two-argument call still works',
  formatQuantity(2400, 'g') === '2.4 kg', 'three views still call it');

console.log('');

// ============ Phase 13: reference food data ============
console.log('\nThe reference file itself');

check('the file parses and has entries', Array.isArray(refDoc.foods) && refDoc.foods.length > 150);
check('every entry has a slug and a name',
  refDoc.foods.every((f) => f.slug && f.name));
check('slugs are unique',
  new Set(refDoc.foods.map((f) => f.slug)).size === refDoc.foods.length);
// An alias matching two foods would make the app pick one silently. It
// must pick neither, so the collision has to be designed out of the data.
const aliasIndex = new Map();
let collisions = 0;
for (const f of refDoc.foods) {
  for (const a of f.aliases || []) {
    const k = a.toLowerCase();
    if (aliasIndex.has(k)) collisions += 1;
    aliasIndex.set(k, f.slug);
  }
}
eq('no alias points at two different foods', collisions, 0);
check('an item weight always comes with a word for the item',
  refDoc.foods.every((f) => f.grams_per_item === undefined || f.item_label !== undefined));
check('macros are all-or-nothing per entry',
  refDoc.foods.every((f) => f.calories_per_100g === undefined
    || (f.protein_g !== undefined && f.fat_g !== undefined && f.carbs_g !== undefined)),
  'a half-filled entry would report a false total');
check('non-food entries carry no calories',
  refDoc.foods.filter((f) => ['household', 'personal', 'home', 'pet'].includes(f.category))
    .every((f) => f.calories_per_100g === undefined));

console.log('\nReference values fill blanks only');

const eggEntry = {
  slug: 'egg-medium', name: 'Egg, medium', category: 'food_fresh',
  grams_per_item: 58, item_label: 'egg',
  calories_per_100g: 143, protein_g: 12.6, fat_g: 9.5, carbs_g: 0.7
};

const onEmpty = referencePatch(eggEntry, {});
eq('an empty food gets the calories', onEmpty.calories_per_100g, 143);
eq('and the item weight', onEmpty.grams_per_item, 58);
eq('and the word for one of them', onEmpty.item_label, 'egg');
eq('and is marked as an estimate', onEmpty.source, 'reference');

// A published average must never overwrite a figure read off a real packet.
const onScanned = referencePatch(eggEntry, { calories_per_100g: 139, protein_g: 12 });
check('a scanned calorie figure survives', onScanned.calories_per_100g === undefined);
check('a scanned protein figure survives', onScanned.protein_g === undefined);
eq('but a genuinely empty field is still filled', onScanned.fat_g, 9.5);
check('an empty string counts as empty, not as data',
  referencePatch(eggEntry, { calories_per_100g: '' }).calories_per_100g === 143);

// Copying a category says nothing about where numbers came from.
const labelOnly = { slug: 'x', name: 'Toilet roll', category: 'household', item_label: 'roll' };
check('a non-food entry does not claim a nutrition source',
  referencePatch(labelOnly, {}).source === undefined);
check('hasMacros is false for a non-food', hasMacros(labelOnly) === false);

check('the offer says the values are averages',
  /average|typical/i.test(describeOffer(eggEntry)));
check('the offer says how to replace them',
  /scan/i.test(describeOffer(eggEntry)));

console.log('');

// ============ Phase 15: method steps ============
console.log('\nStep style checks (advisory, never blocking)');

eq('a short single-action step is clean',
  checkStyle('Add the 400 g tin of chopped tomatoes.').length, 0);
check('two actions joined by "and" are flagged',
  checkStyle('Chop the onion and fry it in oil').some((i) => i.rule === 1));
check('"meanwhile" is flagged',
  checkStyle('Meanwhile cook the spaghetti').some((i) => i.rule === 2));
check('an over-long step is flagged',
  checkStyle('one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty twentyone')
    .some((i) => i.rule === 6));
eq('the ceiling is twenty words', MAX_STEP_WORDS, 20);
// Rule 11: these all tell someone that struggling is their fault.
for (const word of ['simply', 'just', 'obviously', 'quickly', 'easy']) {
  check(`"${word}" is flagged as shaming`,
    checkStyle(`${word} stir the sauce`).some((i) => i.rule === 11));
}
check('the checker returns issues, never throws on empty input',
  Array.isArray(checkStyle('')));

console.log('\nIngredient tokens');

const stepIngredients = [
  { quantity_g: 400, unit: 'g', foods: { name: 'Chopped tomatoes', item_label: 'tin', grams_per_item: 400 } },
  { quantity_g: 2, unit: 'item', foods: { name: 'Egg, medium', item_label: 'egg', grams_per_item: 58 } }
];

// Worklist B1. A weight that is a whole number of packs reads as the packs:
// it is what somebody standing at a cupboard would say.
eq('a whole number of packs reads as packs',
  resolveTokens('Add the {{ing:chopped-tomatoes}}.', stepIngredients, 1),
  'Add the 1 tin of chopped tomatoes.');
// The label is the noun, with the food's own words in front: "2 medium
// eggs" (3 Oct 2026, was "2 eggs"). Never "2 eggs (116 g) egg, medium",
// and never a bare "2 fillets" that does not say of what.
eq('an item label reads as the phrase, with what it is',
  resolveTokens('Crack in {{ing:egg-medium}}.', stepIngredients, 1),
  'Crack in 2 medium eggs.');
eq('and scales without picking up the gram total',
  resolveTokens('Crack in {{ing:egg-medium}}.', stepIngredients, 2),
  'Crack in 4 medium eggs.');
eq('scaling a recipe scales the step text too',
  resolveTokens('Add the {{ing:chopped-tomatoes}}.', stepIngredients, 2),
  'Add the 2 tins of chopped tomatoes.');
// An awkward amount stays in grams rather than becoming "1.8 tins", which
// would leave you doing the sum with a decimal in your head.
eq('an amount that is not a whole pack stays in grams',
  resolveTokens('Add the {{ing:chopped-tomatoes}}.',
    [{ quantity_g: 730, unit: 'g', foods: { name: 'Chopped tomatoes', item_label: 'tin', grams_per_item: 400 } }], 1),
  'Add the 730 g chopped tomatoes.');

// Showing {{ing:butter}} to someone mid-cook is worse than showing "butter".
eq('an unknown token degrades to a plain name, never to braces',
  resolveTokens('Melt the {{ing:butter}}.', stepIngredients, 1),
  'Melt the butter.');
check('no raw braces ever survive rendering',
  !resolveTokens('{{ing:nope}} and {{ing:chopped-tomatoes}}', stepIngredients, 1).includes('{{'));
eq('the editor can name what did not resolve',
  unresolvedTokens('Melt the {{ing:butter}}.', stepIngredients).join(','), 'butter');
eq('a resolvable token is not reported as missing',
  unresolvedTokens('{{ing:chopped-tomatoes}}', stepIngredients).length, 0);
eq('slugs are stable across punctuation and case',
  slugifyFoodName('Egg, medium'), 'egg-medium');

console.log('');

// ============ Phase 19: ingredient options and swaps ============
console.log('\nGrouping options');

const bagel = { id: 'a', option_group: 'Base', is_selected: true,
  foods: { name: 'Bagel, plain', calories_per_100g: 257 } };
const pitta = { id: 'b', option_group: 'Base', is_selected: false,
  foods: { name: 'Pitta bread', calories_per_100g: 275 } };
const cheese = { id: 'c', option_group: null, is_selected: true,
  foods: { name: 'Cottage cheese', calories_per_100g: 98 } };

const grouped = groupIngredientOptions([bagel, pitta, cheese]);
eq('a group collapses to one row plus the plain ingredient', grouped.length, 2);
eq('the group keeps both options', grouped[0].options.length, 2);
eq('and knows which is chosen', grouped[0].selected.id, 'a');
eq('a plain ingredient stays plain', grouped[1].kind, 'single');

// A group whose chosen row was deleted must not leave the recipe with no
// base at all.
const orphaned = groupIngredientOptions([
  { ...bagel, is_selected: false }, { ...pitta, is_selected: false }
]);
check('a group with nothing selected falls back to its first option',
  orphaned[0].selected !== null && orphaned[0].selected.id === 'a');

eq('option_label wins over the food name',
  optionLabel({ option_label: 'Cottage cheese', foods: { name: 'Cottage cheese, plain' } }),
  'Cottage cheese');
eq('the food name is the fallback',
  optionLabel({ foods: { name: 'Pitta bread' } }), 'Pitta bread');

console.log('\nOnly the chosen option counts');

const withOptions = [bagel, pitta, cheese];
eq('the shopping list gets the chosen option only',
  shoppableIngredients(withOptions).length, 2);
check('and specifically not the unchosen one',
  !shoppableIngredients(withOptions).some((r) => r.id === 'b'));

// Two ideas that must stay apart: an unselected option is not missing
// data, it is a road not taken. Counting it as incomplete would fill the
// gap line with noise until people stopped reading it.
const macroRows = [
  { quantity_g: 100, unit: 'g', option_group: 'Base', is_selected: true,
    foods: { name: 'Bagel', calories_per_100g: 257, protein_g: 10, fat_g: 1.5, carbs_g: 50 } },
  { quantity_g: 100, unit: 'g', option_group: 'Base', is_selected: false,
    foods: { name: 'Pitta', calories_per_100g: null, protein_g: null, fat_g: null, carbs_g: null } }
];
const optMacros = computeMacros(macroRows, { serves: 1 });
eq('only the chosen option is counted', optMacros.ingredientCount, 1);
eq('an unchosen option with no data is NOT reported as incomplete',
  optMacros.incompleteCount, 0);
eq('the totals come from the chosen option', Math.round(optMacros.totals.calories), 257);

console.log('');

// ============ Phase 20: who is eating what ============
console.log('\nServings follow the people');

const mum = { id: 'm1', display_name: 'Alex', portion_factor: 1, role: 'adult', dietary_tags: [] };
const dad = { id: 'm2', display_name: 'Graeme', portion_factor: 1, role: 'owner', dietary_tags: [] };
const kid1 = { id: 'm3', display_name: 'Sam', portion_factor: 0.6, role: 'child', dietary_tags: ['vegetarian'] };
const kid2 = { id: 'm4', display_name: 'Ellie', portion_factor: 0.6, role: 'child', dietary_tags: [] };
const house = [mum, dad, kid1, kid2];

const seaBass = { member_ids: ['m1', 'm2'], serves_override: null, meals: { default_serves: 4 } };
const sausages = { member_ids: ['m3', 'm4'], serves_override: null, meals: { default_serves: 4 } };
const family = { member_ids: [], serves_override: null, meals: { default_serves: 4 } };

eq('two adults need two servings', servingsForEntry(seaBass, house), 2);
// 1.2 rounds UP to 1.5, because too little means somebody goes without.
eq('two children at 0.6 round up to a half', servingsForEntry(sausages, house), 1.5);
eq('an unnamed entry feeds the whole household', servingsForEntry(family, house), 3.5);

// The manual escape hatch must never be quietly overruled.
eq('serves_override wins outright',
  servingsForEntry({ ...seaBass, serves_override: 6 }, house), 6);
eq('with no household loaded it falls back to the meal default',
  servingsForEntry(family, []), 4);
eq('a null portion counts as a full adult, never as nothing',
  servingsForEntry({ member_ids: ['m1'], serves_override: null, meals: { default_serves: 4 } },
    [{ id: 'm1', display_name: 'X', portion_factor: null }]), 1);
eq('a lone child still gets a whole serving',
  servingsForEntry({ member_ids: ['m3'], serves_override: null, meals: { default_serves: 4 } }, house), 1);

console.log('\nStale members and naming');

// A member removed after the plan was made must not become a missing
// person. Past plans keep their record.
const stale = { member_ids: ['m3', 'gone'], serves_override: null, meals: { default_serves: 4 } };
eq('an unknown member id is ignored, not counted', membersFor(stale, house).length, 1);
eq('and does not distort the servings', servingsForEntry(stale, house), 1);

eq('an unnamed entry reads as everyone', describeDiners(family, house), 'Everyone');
eq('naming every member also reads as everyone',
  describeDiners({ member_ids: ['m1', 'm2', 'm3', 'm4'] }, house), 'Everyone');
eq('two people are joined with "and"', describeDiners(sausages, house), 'Sam and Ellie');
eq('one person is just their name', describeDiners({ member_ids: ['m1'] }, house), 'Alex');

// Splitting a cell: naming the kids on the new meal should narrow the
// existing one to the adults without a second edit.
eq('the remainder is everyone not named',
  remainingMembers(house, ['m3', 'm4']).join(','), 'm1,m2');

console.log('\nDietary needs: reported as unconfirmed, never as blocked');

// Tags say what a meal IS, not what it isn't. An untagged meal is absence
// of information, not evidence of a problem — and flagging it would fire
// on every meal until the whole library were tagged.
eq('an untagged meal reports nothing', dietaryConflicts(family, house, []).length, 0);

const unconfirmed = dietaryConflicts(family, house, ['gluten_free']);
check('a vegetarian is flagged against a meal tagged something else',
  unconfirmed.some((c) => c.member.id === 'm3'));
check('and nobody without restrictions is ever flagged',
  !unconfirmed.some((c) => c.member.id === 'm1'));
eq('a meal carrying the needed tag produces nothing',
  dietaryConflicts(family, house, ['vegetarian']).length, 0);
eq('only the unmet tag is named',
  dietaryConflicts(family, house, ['gluten_free'])[0].unmet.join(','), 'vegetarian');

console.log('');

// ============ Phase 14: cook from what you have ============
console.log('\nClassifying an ingredient against the cupboard');

const salmonFood = { id: 'f1', name: 'Salmon fillet', grams_per_item: 130, item_label: 'fillet' };
const riceFood = { id: 'f2', name: 'Rice, basmati' };
const stockMap = new Map([
  ['f1', { food_id: 'f1', current_qty: 4, unit: 'item' }],
  // null is "amount not recorded" (schema.md) — a different and truer
  // thing than zero.
  ['f2', { food_id: 'f2', current_qty: null, unit: 'g' }]
]);

eq('enough in the cupboard reads as have',
  classifyIngredient({ food_id: 'f1', quantity_g: 2, unit: 'item', foods: salmonFood }, stockMap).state,
  STATE.HAVE);
eq('not enough reads as short',
  classifyIngredient({ food_id: 'f1', quantity_g: 6, unit: 'item', foods: salmonFood }, stockMap).state,
  STATE.SHORT);
eq('nothing in the pantry reads as missing',
  classifyIngredient({ food_id: 'f9', quantity_g: 1, unit: 'item', foods: { id: 'f9' } }, stockMap).state,
  STATE.MISSING);

// You not having written down how much rice is in the jar is not evidence
// that there is none.
eq('an unrecorded amount is unknown, never missing',
  classifyIngredient({ food_id: 'f2', quantity_g: 100, unit: 'g', foods: riceFood }, stockMap).state,
  STATE.UNKNOWN);
eq('units that cannot be reconciled are unknown, never missing',
  classifyIngredient({ food_id: 'f1', quantity_g: 100, unit: 'ml', foods: salmonFood }, stockMap).state,
  STATE.UNKNOWN);
eq('a converted comparison works across units',
  classifyIngredient({ food_id: 'f1', quantity_g: 200, unit: 'g', foods: salmonFood }, stockMap).state,
  STATE.HAVE);

console.log('\nRanking meals');

const mealA = { id: 'ma', name: 'Salmon and rice' };
const mealB = { id: 'mb', name: 'Something missing' };
const mealC = { id: 'mc', name: 'A whole shop' };
const ing = new Map([
  ['ma', [
    { food_id: 'f1', quantity_g: 2, unit: 'item', foods: salmonFood },
    { food_id: 'f2', quantity_g: 100, unit: 'g', foods: riceFood }
  ]],
  ['mb', [
    { food_id: 'f1', quantity_g: 2, unit: 'item', foods: salmonFood },
    { food_id: 'f9', quantity_g: 1, unit: 'item', foods: { id: 'f9', name: 'Capers' } }
  ]],
  ['mc', [
    { food_id: 'x1', quantity_g: 1, unit: 'item', foods: { id: 'x1', name: 'One' } },
    { food_id: 'x2', quantity_g: 1, unit: 'item', foods: { id: 'x2', name: 'Two' } },
    { food_id: 'x3', quantity_g: 1, unit: 'item', foods: { id: 'x3', name: 'Three' } }
  ]]
]);
const stockRows = [...stockMap.values()];
const ranked = scoreMeals([mealC, mealB, mealA], ing, stockRows);

eq('the meal needing nothing comes first', ranked[0].meal.id, 'ma');
// UNKNOWN must never demote. Assuming the worst about an unrecorded jar
// would push half the recipes into "needs a shop" on paperwork alone.
eq('and an unrecorded ingredient does not stop it being ready',
  ranked[0].band, BAND.READY);
eq('one gap is nearly there', ranked[1].band, BAND.NEARLY);
eq('three gaps is a shop', ranked[2].band, BAND.SHOP);

// A meal nobody has listed ingredients for is not "ready now" — nobody
// said what it takes.
eq('a meal with no ingredients is not scored at all',
  scoreMeals([{ id: 'empty', name: 'Empty' }], new Map(), stockRows).length, 0);

// Phase 19: an alternative you decided against is not a reason to say you
// cannot cook something.
const withOption = new Map([['mo', [
  { food_id: 'f1', quantity_g: 2, unit: 'item', foods: salmonFood, option_group: 'Fish', is_selected: true },
  { food_id: 'f9', quantity_g: 1, unit: 'item', foods: { id: 'f9', name: 'Cod' }, option_group: 'Fish', is_selected: false }
]]]);
eq('an unchosen option is not counted as a gap',
  scoreMeals([{ id: 'mo', name: 'Fish thing' }], withOption, stockRows)[0].band, BAND.READY);

console.log('\nHow it is worded');
eq('nothing missing says so plainly', describeGaps(ranked[0]), 'You have everything.');
check('a gap names the thing', describeGaps(ranked[1]).toLowerCase().includes('capers'));
// The difference between "assumes you have rice" and "you have not
// recorded your rice" is the whole no-shame principle in one sentence.
check('an unrecorded amount is phrased as an assumption',
  describeAssumptions(ranked[0]).startsWith('Assumes'));
check('and never as something you failed to do',
  !/you have not|you did not|missing/i.test(describeAssumptions(ranked[0])));
eq('no unknowns means no footnote at all',
  describeAssumptions({ unknown: [] }), '');

eq('filtering by ingredient narrows the list',
  filterByIngredient(ranked, 'capers').length, 1);
eq('a one-letter term does not filter', filterByIngredient(ranked, 'c').length, ranked.length);

console.log('');

// ============ Phase 16: recipe library ============
console.log('\nFiltering the library');

const libRecipes = [
  { slug: 'a', name: 'Spaghetti puttanesca', cuisine: 'Italian', budget_tier: 'budget',
    default_slot: 'dinner', dietary_tags: [],
    ingredients: [{ ref: 'chopped-tomatoes-tinned' }, { ref: 'spaghetti-dry' }] },
  { slug: 'b', name: 'Dhal', cuisine: 'Indian', budget_tier: 'budget',
    default_slot: 'dinner', dietary_tags: ['vegetarian', 'vegan', 'gluten_free'],
    ingredients: [{ ref: 'lentils-red-dry' }] },
  { slug: 'c', name: 'Leek and potato soup', cuisine: 'British', budget_tier: 'budget',
    default_slot: 'lunch', dietary_tags: ['vegetarian'],
    ingredients: [{ ref: 'leek' }] }
];

eq('no filters returns everything', filterRecipes(libRecipes, {}).length, 3);
eq('cuisine narrows', filterRecipes(libRecipes, { cuisine: 'Italian' }).length, 1);
// 4 Dec 2026: parts of recipes are found by searching or asked for.
{
  const withPart = [...libRecipes, { slug: 'part-x-salsa-verde', name: 'Salsa verde (from Sea bass)', part: 'Salsa verde', part_of: { slug: 'x', name: 'Sea bass' }, cuisine: 'Italian', budget_tier: 'special', default_slot: 'dinner', dietary_tags: [], ingredients: [{ ref: 'fresh-parsley' }] }];
  eq('browsing leaves parts out', filterRecipes(withPart, {}).length, 3);
  eq('searching finds a part', filterRecipes(withPart, { term: 'salsa verde' }).length, 1);
  eq('asking for parts gives only parts', filterRecipes(withPart, { parts: 'only' }).length, 1);
  eq('everything when asked', filterRecipes(withPart, { parts: 'all' }).length, 4);
}
{
  const H = await import(`${REPO}/js/data/hearth.js`);
  const slugs = Array.from({ length: 40 }, (_, i) => `dish-${i}`);
  const month = H.libraryThisMonth(slugs, new Date('2026-12-04'), 5);
  const withParts = [...slugs, ...slugs.map((s) => `part-${s}-sauce`)];
  eq('parts never take a dish\'s place in Free\'s month', JSON.stringify(H.libraryThisMonth(withParts, new Date('2026-12-04'), 5)), JSON.stringify(month));
  eq('the Basics never take a dish\'s place either', JSON.stringify(H.libraryThisMonth([...slugs, 'basic-steamed-broccoli'], new Date('2026-12-04'), 5)), JSON.stringify(month));
  eq('and are open to everyone', H.libraryOpen('basic-steamed-broccoli', slugs), true);
}
eq('slot narrows', filterRecipes(libRecipes, { default_slot: 'lunch' }).length, 1);
eq('filters combine', filterRecipes(libRecipes, { cuisine: 'Indian', default_slot: 'dinner' }).length, 1);

// Asking for vegan means vegan, not "vegan or vegetarian". A recipe must
// carry EVERY tag asked for, or the filter would serve someone a soup with
// cream in it.
eq('a dietary filter requires the tag', filterRecipes(libRecipes, { dietary: ['vegan'] }).length, 1);
eq('several dietary tags must ALL be present',
  filterRecipes(libRecipes, { dietary: ['vegan', 'gluten_free'] }).length, 1);
eq('a vegetarian-only recipe is excluded from a vegan search',
  filterRecipes(libRecipes, { dietary: ['vegan'] })[0].slug, 'b');

eq('search matches the name', filterRecipes(libRecipes, { term: 'puttanesca' }).length, 1);
eq('search also matches an ingredient', filterRecipes(libRecipes, { term: 'leek' }).length, 1);
eq('a one-letter term does not filter', filterRecipes(libRecipes, { term: 'p' }).length, 3);

console.log('\nAdding says what it did');
const added = describeAdd({ ok: true, data: { name: 'Puttanesca' }, reused: 3, created: 4, steps: 11 });
check('the sentence names the recipe', added.includes('Puttanesca'));
check('and says what was reused', added.includes('3'));
check('and what was created', added.includes('4'));
check('a failed add produces nothing', describeAdd({ ok: false }) === '');

console.log('');

// ============ Phase 26: design foundations ============
console.log('\nIcon set');

// The DOM-building assertions for icons live in the a11y gate. What is
// testable without a document is the catalogue itself.
check('the icon set is not empty', iconNames().length > 0);
check('every freshness state has an icon',
  ['fresh', 'soon', 'past', 'unknown'].every((n) => iconNames().includes(n)));
check('names are unique', new Set(iconNames()).size === iconNames().length);

console.log('');

// ============ Phase 22: the list is never wrong ============
console.log('\nWhat the list sync says');

eq('a successful sync names the count',
  describeListSync({ ok: true, count: 6 }), 'Shopping list updated — 6 things to buy.');
eq('one thing is singular',
  describeListSync({ ok: true, count: 1 }), 'Shopping list updated — 1 thing to buy.');
eq('nothing to buy still says something',
  describeListSync({ ok: true, count: 0 }), 'Shopping list updated — nothing to buy.');
// Offline must never read as an error. The list will be right later.
check('offline is stated as a delay, not a failure',
  /back online/.test(describeListSync({ ok: false, reason: 'offline' })));
check('and never as something you did wrong',
  !/error|failed|wrong/i.test(describeListSync({ ok: false, reason: 'offline' })));
eq('a coalesced call says nothing at all',
  describeListSync({ ok: false, reason: 'busy' }), '');

console.log('\nDepletion after cooking');

const stockRowsForCook = [
  { id: 's1', food_id: 'f1', current_qty: 1000, unit: 'g' },
  { id: 's2', food_id: 'f2', current_qty: 4, unit: 'item' },
  { id: 's3', food_id: 'f3', current_qty: null, unit: 'g' },
  { id: 's4', food_id: 'f4', current_qty: 500, unit: 'g' }
];
const cooked = [
  { food_id: 'f1', quantity_g: 300, unit: 'g', foods: { name: 'Rice' } },
  { food_id: 'f2', quantity_g: 1, unit: 'item', foods: { name: 'Tin of tomatoes' } },
  { food_id: 'f3', quantity_g: 100, unit: 'g', foods: { name: 'Flour' } },
  // Units disagree: converting silently here is the same corruption the
  // bought-to-pantry path refuses to commit.
  { food_id: 'f4', quantity_g: 100, unit: 'ml', foods: { name: 'Oil' } },
  { food_id: 'f9', quantity_g: 50, unit: 'g', foods: { name: 'Not in the pantry' } }
];

const plannedDepletion = planDepletion(cooked, stockRowsForCook, 1);
eq('only the rows it can honestly change are touched', plannedDepletion.length, 2);
eq('grams come off correctly', plannedDepletion[0].after, 700);
eq('items come off correctly', plannedDepletion[1].after, 3);
check('an unrecorded amount is left alone',
  !plannedDepletion.some((c) => c.stockId === 's3'));
check('a unit mismatch is left alone',
  !plannedDepletion.some((c) => c.stockId === 's4'));

// A negative cupboard is not a thing, and it would make the shortfall diff
// ask for more than you need.
const over = planDepletion(
  [{ food_id: 'f1', quantity_g: 5000, unit: 'g', foods: { name: 'Rice' } }],
  stockRowsForCook, 1);
eq('you cannot go below zero', over[0].after, 0);

// Phase 19: an option you did not choose was never cooked.
const withUnchosen = planDepletion([
  { food_id: 'f1', quantity_g: 100, unit: 'g', option_group: 'Base', is_selected: false, foods: { name: 'Rice' } }
], stockRowsForCook, 1);
eq('an unchosen option is not deducted', withUnchosen.length, 0);

eq('scaling a recipe scales what comes out',
  planDepletion([{ food_id: 'f1', quantity_g: 100, unit: 'g', foods: { name: 'Rice' } }],
    stockRowsForCook, 2)[0].after, 800);

check('the offer names what it would take', describeDepletion(plannedDepletion).includes('rice'));
eq('nothing to take means no offer at all', describeDepletion([]), '');

console.log('');

// ============ Phase 25: the whole home ============
console.log('\nRunning low');

const stapleStock = [
  { food_id: 'a', current_qty: 1, reorder_at: 1, unit: 'item' },   // at the line
  { food_id: 'b', current_qty: 0, reorder_at: 0, unit: 'item' },   // ran out
  { food_id: 'c', current_qty: 5, reorder_at: 1, unit: 'item' },   // plenty
  { food_id: 'd', current_qty: 0, reorder_at: null, unit: 'item' },// opted out
  { food_id: 'e', current_qty: null, reorder_at: 1, unit: 'item' } // not recorded
];
const due = dueForReorder(stapleStock).map((r) => r.food_id);

check('at the line counts as due', due.includes('a'));
check('below the line counts as due', due.includes('b'));
check('plenty left is not due', !due.includes('c'));
// Null is the default and means never remind. If this ever returned true,
// every pantry row in the app would land on the shopping list at once.
check('null never triggers a reminder', !due.includes('d'));
// Zero is a real threshold — "tell me when it is gone" — and must not be
// collapsed into null by a falsy check.
eq('zero is a threshold, not an opt-out', due.length, 2);
// Not knowing is not evidence of running low, same as everywhere else.
check('an unrecorded amount never triggers a reminder', !due.includes('e'));

eq('opting out is stated plainly',
  describeReorder({ reorder_at: null, unit: 'item' }, 'Shampoo'),
  'Shampoo is not on the reminder list.');
check('a zero threshold reads as "when it runs out"',
  /runs out/.test(describeReorder({ reorder_at: 0, unit: 'item' }, 'Shampoo')));

console.log('\nHow often you usually buy it');

// A prediction from one or two data points is a fabrication.
check('nothing is claimed from one restock',
  describeUsualInterval(['2026-08-01'], '2026-09-01') === null);
check('nothing is claimed from two',
  describeUsualInterval(['2026-08-01', '2026-08-22'], '2026-09-01') === null);

const weekly = describeUsualInterval(
  ['2026-07-11', '2026-08-01', '2026-08-22'], '2026-09-01');
check('three restocks produce a sentence', typeof weekly === 'string');
check('a tidy interval reads in weeks', /every 3 weeks/.test(weekly));
check('and it says when you last bought it', /last bought 10 days ago/i.test(weekly));

const odd = describeUsualInterval(['2026-08-01', '2026-08-06', '2026-08-11'], '2026-08-15');
check('an untidy interval reads in days, not a fraction of a week',
  /every 5 days/.test(odd));
check('duplicate restock dates do not distort the average',
  describeUsualInterval(['2026-08-01', '2026-08-01', '2026-08-08', '2026-08-15'], '2026-08-16')
    .includes('7 days'));

console.log('\nStarter staples');
check('the starter list is household-first, not a food list',
  STARTER_STAPLES.filter((s) => s.category !== 'food_fresh').length > STARTER_STAPLES.length / 2);
check('every staple has a category', STARTER_STAPLES.every((s) => s.category));
check('names are unique',
  new Set(STARTER_STAPLES.map((s) => s.name)).size === STARTER_STAPLES.length);

console.log('');

// ============ Phase 32: notifications that arrive ============
console.log('\nWhat a notification says');

const soon = useSoonMessage([{ name: 'Milk' }, { name: 'Bread' }]);
check('two items are joined with "and"', soon.body === 'milk and bread.');
eq('one item stands alone', useSoonMessage([{ name: 'Milk' }]).body, 'milk.');
check('more than three are summarised',
  useSoonMessage([{name:'a'},{name:'b'},{name:'c'},{name:'d'},{name:'e'}]).body.includes('2 more'));
eq('nothing going off means no notification at all', useSoonMessage([]), null);

// Throwing food away is not a moral failure and the app has no view on it.
check('use-soon never moralises',
  !/waste|wasting|should|guilt|don.t forget/i.test(JSON.stringify(soon)));

const ready = shoppingReadyMessage(6);
check('the list notification states the count', ready.body.includes('6 things'));
eq('one thing is singular', shoppingReadyMessage(1).body.includes('1 thing'), true);
// A notification for an empty list is a buzz with no content.
eq('an empty list sends nothing', shoppingReadyMessage(0), null);

// The fastest way to lose this audience is to become another app that
// buzzes. Nothing here may be re-engagement.
for (const m of [soon, ready]) {
  check(`"${m.title}" is a fact, not a nudge`,
    !/miss you|come back|streak|keep it up|don.t break/i.test(`${m.title} ${m.body}`));
}

console.log('\nPermission is explained, never just refused');

// "Blocked" alone leaves someone stuck, because the setting is not in this
// app. Every state has to say what to do next.
check('denied says where to change it',
  /browser settings/i.test(describePermission('denied')));
check('denied also says the switches stay off',
  /stay off/i.test(describePermission('denied')));
check('unsupported reassures that the rest still works',
  /still works/i.test(describePermission('unsupported')));
check('the default state explains that a switch triggers the prompt',
  /permission/i.test(describePermission('default')));
check('granted is a plain statement',
  describePermission('granted').length > 0
  && !/error|sorry|unfortunately/i.test(describePermission('granted')));
check('feature detection does not throw without a window',
  typeof notificationsSupported() === 'boolean');

// Tom: "So it tells me things I'd have seen anyway." He was right, and the
// fix that was available was to stop letting people discover it.
check('delivery timing is stated up front',
  /when you open the app/i.test(describeDelivery()));
check('and the reason is given, not hidden',
  /server/i.test(describeDelivery()));
check('without blaming the browser or the person',
  !/your browser|you should|sorry/i.test(describeDelivery()));

console.log('');

// ============ Phase 31: a pantry that can be vague ============
console.log('\nRough levels');

eq('three levels, worst to best', LEVELS.join(','), 'none,low,plenty');
check('every level has a plain label',
  LEVEL_LABELS.every((l) => LEVELS.includes(l.value) && l.label.length > 0));
// "None left" must not read as a telling-off.
check('no label blames anyone',
  !LEVEL_LABELS.some((l) => /forgot|empty again|you/i.test(l.label)));

const roughFood = { id: 'r1', name: 'Rice' };
const roughStock = (level, qty = null) =>
  new Map([['r1', { food_id: 'r1', current_qty: qty, unit: 'g', level }]]);
const needsRice = { food_id: 'r1', quantity_g: 100, unit: 'g', foods: roughFood };

eq('plenty means you have enough',
  classifyIngredient(needsRice, roughStock('plenty')).state, STATE.HAVE);
eq('low means it reaches the shopping list',
  classifyIngredient(needsRice, roughStock('low')).state, STATE.SHORT);
eq('none means missing',
  classifyIngredient(needsRice, roughStock('none')).state, STATE.MISSING);

// The mistake that would matter most: null level is "nothing said", NOT
// "none". Collapsing them puts the whole cupboard on the shopping list.
eq('nothing said stays unknown, never missing',
  classifyIngredient(needsRice, roughStock(null)).state, STATE.UNKNOWN);

// Precision beats approximation when both exist.
eq('a real number overrides a rough level',
  classifyIngredient(needsRice, roughStock('none', 500)).state, STATE.HAVE);
eq('and does so even when the number is the worse answer',
  classifyIngredient(needsRice, roughStock('plenty', 10)).state, STATE.SHORT);

check('a rough answer is marked as rough',
  classifyIngredient(needsRice, roughStock('plenty')).rough === true);
check('and a counted one is not',
  classifyIngredient(needsRice, roughStock(null, 500)).rough === undefined);

// A rough level must not demote a meal that was otherwise ready.
const roughMeal = scoreMeals(
  [{ id: 'rm', name: 'Rice thing' }],
  new Map([['rm', [needsRice]]]),
  [{ food_id: 'r1', current_qty: null, unit: 'g', level: 'plenty' }]
);
eq('a meal whose ingredients are all "plenty" is ready now', roughMeal[0].band, BAND.READY);

console.log('');

// ============ Phase 30: household invites ============
console.log('\nInvite codes');

const codes = Array.from({ length: 200 }, () => generateCode());
check('codes are eight characters', codes.every((c) => c.length === 8));

// Read aloud down a phone, written on paper, typed in a hurry. A character
// that looks like another character is a support ticket.
check('no character can be misread as another',
  codes.every((c) => !/[0O1IL]/.test(c)),
  'the alphabet must exclude 0, O, 1, I and L');
check('codes are upper case only', codes.every((c) => c === c.toUpperCase()));
// A guessable invite is a stranger in your shopping list.
check('codes do not repeat', new Set(codes).size === codes.length);
check('the alphabet is actually varied',
  new Set(codes.join('').split('')).size > 20,
  'a narrow alphabet would make guessing cheap');

console.log('\nWhat a failed redemption says');

// Expired and used are told apart on purpose. Someone typing a code needs
// to know which, and neither leaks anything — they already had the code.
check('expired and used are different messages',
  describeRedeem('expired') !== describeRedeem('used'));
check('expired says to ask for a new one', /new one/.test(describeRedeem('expired')));
check('used says so plainly', /already been used/.test(describeRedeem('used')));
check('a typo is suggested before anything else',
  /typo/i.test(describeRedeem('not-found')));
check('already a member is not treated as an error to fix',
  !/expired|used|typo/i.test(describeRedeem('already-a-member')));
check('every reason produces a sentence',
  ['ok','not-found','expired','used','already-a-member','not-signed-in','nonsense']
    .every((r) => typeof describeRedeem(r) === 'string' && describeRedeem(r).length > 0));
// Nothing here may blame the person holding the code.
check('no message blames the person',
  ['not-found','expired','used'].every((r) => !/you should|you failed|invalid/i.test(describeRedeem(r))));

console.log('');

// ============ Phase 31 part three: levels go stale ============
console.log('\nA level that never ages is drift in a different hat');

const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString();
const NOW = new Date().toISOString();

check('a level set today is not stale',
  levelIsStale({ level: 'plenty', level_set_at: NOW }, NOW) === false);
check('a level set three weeks ago is stale',
  levelIsStale({ level: 'plenty', level_set_at: daysAgo(30) }, NOW) === true);

// Shelf life is the best guide available: "plenty" of tins is still roughly
// true in a month, "plenty" of milk is not true on Friday.
eq('a short shelf life shortens the level too',
  levelLifespanDays({ shelf_life_days: 5 }), 5);
eq('a long shelf life is capped', levelLifespanDays({ shelf_life_days: 365 }), 28);
eq('no shelf life falls back to three weeks', levelLifespanDays({}), 21);
check('milk marked plenty a week ago is already stale',
  levelIsStale({ level: 'plenty', level_set_at: daysAgo(7), shelf_life_days: 5 }, NOW));
check('tins marked plenty a week ago are not',
  !levelIsStale({ level: 'plenty', level_set_at: daysAgo(7), shelf_life_days: 365 }, NOW));

// Nothing said cannot go out of date.
check('no level is never stale', !levelIsStale({ level: null }, NOW));
// Rows set before this shipped must not all expire at once.
check('an unstamped level gets the benefit of the doubt',
  !levelIsStale({ level: 'plenty', level_set_at: null }, NOW));

console.log('\nWhat stale degrades TO');

eq('a fresh level is acted on',
  effectiveLevel({ level: 'plenty', level_set_at: NOW }, NOW), 'plenty');
// The critical one. If stale became "none", every forgotten item would land
// on the shopping list at once, and the fix for under-buying would become a
// worse over-buying problem.
eq('a stale level becomes nothing-said, never none',
  effectiveLevel({ level: 'plenty', level_set_at: daysAgo(60) }, NOW), null);

const staleStock = new Map([['r1', {
  food_id: 'r1', current_qty: null, unit: 'g', level: 'plenty', level_set_at: daysAgo(60)
}]]);
const staleNeed = { food_id: 'r1', quantity_g: 100, unit: 'g', foods: { id: 'r1', name: 'Rice' } };
eq('a stale level reads as unknown, not missing',
  classifyIngredient(staleNeed, staleStock).state, STATE.UNKNOWN);
// Unknown never demotes a recipe — that rule has held since Phase 14 and
// holds here.
eq('and so it still does not demote the meal',
  scoreMeals([{ id: 'sm', name: 'Rice thing' }], new Map([['sm', [staleNeed]]]),
    [...staleStock.values()])[0].band, BAND.READY);
check('the staleness is reported so the sweep can offer it',
  classifyIngredient(staleNeed, staleStock).stale === true);

console.log('');

// ============ Worklist A1: what did you come for ============
console.log('\nFocus areas');

// Empty means everything, and that is the default every existing account
// has. If this ever filtered on empty, everyone would lose their nav.
eq('no choice shows the whole nav', visibleNav(NAV_ITEMS, []).length, NAV_ITEMS.length);
eq('and so does a missing value', visibleNav(NAV_ITEMS, undefined).length, NAV_ITEMS.length);

const kitchenOnly = visibleNav(NAV_ITEMS, ['kitchen']);
check('choosing food shows the kitchen', kitchenOnly.some((i) => i.path === 'kitchen'));
check('and hides health', !kitchenOnly.some((i) => i.path === 'health'));
check('and hides chores and calendar',
  !kitchenOnly.some((i) => ['chores', 'calendar'].includes(i.path)));

// An app you can navigate yourself out of is a bug, not a preference.
check('the dashboard can never be hidden',
  visibleNav(NAV_ITEMS, ['health']).some((i) => i.path === 'dashboard'));
check('nor by an unknown area name',
  visibleNav(NAV_ITEMS, ['nonsense']).some((i) => i.path === 'dashboard'));
eq('an unknown area hides everything else rather than crashing',
  visibleNav(NAV_ITEMS, ['nonsense']).length, 1);

eq('home covers both chores and calendar',
  visibleNav(NAV_ITEMS, ['home']).filter((i) => !i.always).length, 2);
check('every focus area has a label and a blurb',
  FOCUS_AREAS.every((a) => a.value && a.label && a.blurb));
check('every nav item is either always-on or in a known area',
  NAV_ITEMS.every((i) => i.always || FOCUS_AREAS.some((a) => a.value === i.area)),
  'an item in no area would be unreachable once anyone chose');

console.log('');

// ============ Worklist A3: water and exercise reminders ============
console.log('\nThe wording is the whole design');

const ex = exercisesLeftMessage(3, 5);
eq('exercises state what is left', ex.body, '3 of 5 still to do today.');
// "Don't forget" is a nag; "you've only done 2 of 5" is a scoreline. Both
// make a missed day feel like a failing.
check('no nagging', !/don'?t forget|remember to|make sure/i.test(`${ex.title} ${ex.body}`));
check('no scoreline framing', !/only|just|behind|still haven/i.test(`${ex.title} ${ex.body}`));
eq('nothing left means no notification', exercisesLeftMessage(0, 5), null);

const waterMsg = waterSoFarMessage(500, 2000, (v) => `${v} ml`);
// "500 ml so far" and "you are 1.5 litres short" are the same arithmetic
// and completely different sentences.
check('water states what you HAVE had', /500 ml so far/.test(waterMsg.body));
check('and never what you have not',
  !/short|remaining|left to|need|behind/i.test(waterMsg.body));
check('no target is framed as a duty',
  !/should|must|goal|target of/i.test(waterMsg.body));
eq('a missing total sends nothing', waterSoFarMessage(null, 2000), null);
// Zero is a real reading and worth stating; it is not an absence.
check('zero still produces a message', waterSoFarMessage(0, 2000, (v) => `${v} ml`) !== null);

console.log('');

// ============ Worklist B: tins, not grams ============
console.log('\nGrams that are a whole number of packs');

const tinFood = { item_label: 'tin', grams_per_item: 400 };

eq('800 g of a 400 g tin is two tins', packsFor(800, tinFood).count, 2);
eq('and it is pluralised', packsFor(800, tinFood).label, 'tins');
eq('400 g is one tin', packsFor(400, tinFood).count, 1);
eq('and stays singular', packsFor(400, tinFood).label, 'tin');
// 790 is close enough to be useful; 730 is not.
eq('a near miss still reads as two tins', packsFor(790, tinFood).count, 2);
check('an awkward amount says nothing', packsFor(730, tinFood) === null,
  '"1.8 tins" leaves you doing the sum with a decimal in your head');
check('less than one pack says nothing', packsFor(150, tinFood) === null);
check('a food with no pack size says nothing', packsFor(800, {}) === null);
check('and neither does one with no label',
  formatPackQuantity(800, 'g', { grams_per_item: 400 }) === '800 g');

// Marcus, three traces: "Eight hundred grams. I still don't know how many
// tins that is."
eq('the shopping list says both', formatPackQuantity(800, 'g', tinFood), '800 g (2 tins)');
eq('and plain grams when it cannot help', formatPackQuantity(730, 'g', tinFood), '730 g');

console.log('\nFilling in what we already know');
check('a backfill names what it would do',
  /tin/.test(describeBackfill({ item_label: 'tin', grams_per_item: 400 })));
check('and says how many nutrition values, not just "3 fields"',
  /nutrition value/.test(describeBackfill({ calories_per_100g: 32, protein_g: 1.6 })));
eq('nothing to change says so', describeBackfill({}), 'No change.');

console.log('');

// ============ Worklist C: the unwired things ============
console.log('\nDietary filtering, now reachable');

// C1. Ren: "You've written the function and not the dropdown."
// A single choice becomes a one-element list, so filterRecipes needs no
// special case and "every tag must match" still holds.
eq('one dietary choice filters', filterRecipes(libRecipes, { dietary: ['vegan'] }).length, 1);
eq('an empty choice does not filter',
  filterRecipes(libRecipes, { dietary: [] }).length, libRecipes.length);

console.log('\nCooking for a different number');

const scaleIngredients = [
  { quantity_g: 400, unit: 'g', foods: { name: 'Chopped tomatoes', item_label: 'tin', grams_per_item: 400 } }
];
// C10. resolveTokens honoured a scale from Phase 15 and nothing ever set
// one, so every recipe cooked at its default however many were eating.
eq('doubling doubles the step', resolveTokens('{{ing:chopped-tomatoes}}', scaleIngredients, 2),
  '2 tins of chopped tomatoes');
eq('halving halves it', resolveTokens('{{ing:chopped-tomatoes}}', scaleIngredients, 0.5),
  '200 g chopped tomatoes');
eq('a scale of one is unchanged', resolveTokens('{{ing:chopped-tomatoes}}', scaleIngredients, 1),
  '1 tin of chopped tomatoes');

console.log('\nDietary notes on the plan');

// C4. Tags say what a meal IS. "Not marked vegetarian" is honest;
// "contains meat" would be a claim the data cannot support.
const vegMember = { id: 'v1', display_name: 'Sam', portion_factor: 1, dietary_tags: ['vegetarian'] };
const flagged = dietaryConflicts({ member_ids: [] }, [vegMember], ['gluten_free']);
eq('an unmet need is reported', flagged.length, 1);
eq('and names only what is unmet', flagged[0].unmet.join(','), 'vegetarian');
eq('a meal carrying the tag reports nothing',
  dietaryConflicts({ member_ids: [] }, [vegMember], ['vegetarian']).length, 0);
eq('an untagged meal reports nothing at all',
  dietaryConflicts({ member_ids: [] }, [vegMember], []).length, 0);

console.log('');

// ============ Worklist C: fields that would have vanished ============
console.log('\nDestructured signatures discard what they do not name');

// C3 and C9 both shipped editors for columns whose update functions took a
// destructured object that never mentioned them. Both would have looked
// like they saved and changed nothing — no error, no clue.
//
// This asserts the signatures name the fields, since a silent discard is
// invisible to every other gate.
const mealsSrc = await (await import('node:fs/promises'))
  .readFile(`${REPO}/js/data/meals.js`, 'utf8');
check('updateMeal accepts method_note',
  /export async function updateMeal\([^)]*method_note/.test(mealsSrc));
check('updateIngredient accepts option_label',
  /export async function updateIngredient\([^)]*option_label/.test(mealsSrc));
check('method_note is trimmed to null, not an empty string',
  /patch\.method_note = note \|\| null/.test(mealsSrc),
  'an empty string is a note that exists and is blank');
check('option_label is trimmed to null too',
  /patch\.option_label = label \|\| null/.test(mealsSrc));

console.log('');

// ============ Worklist D1: what this list comes to ============
console.log('\nCosting a line');

const tinPriced = { name: 'Chopped tomatoes', typical_price: 0.65, grams_per_item: 400, item_label: 'tin' };

eq('items multiply by the price',
  lineCost({ qty_needed: 3, unit: 'item', foods: tinPriced }), 1.95);
// A price is per tin, so grams have to become whole tins first — you cannot
// buy 1.5 tins.
eq('grams round UP to whole packs',
  lineCost({ qty_needed: 500, unit: 'g', foods: tinPriced }), 1.30);
eq('a staple with no quantity assumes one',
  lineCost({ qty_needed: null, unit: 'item', foods: tinPriced }), 0.65);

// The worst thing this feature could do to somebody deciding whether they
// can afford a shop is quietly understate it.
check('no price returns null, never zero',
  lineCost({ qty_needed: 2, unit: 'item', foods: { name: 'Mystery' } }) === null);
check('a negative price is refused',
  lineCost({ qty_needed: 1, unit: 'item', foods: { typical_price: -3 } }) === null);

console.log('\nTotalling a list');

const listItems = [
  { qty_needed: 2, unit: 'item', status: 'needed', foods: tinPriced },
  { qty_needed: 1, unit: 'item', status: 'needed', foods: { name: 'Milk', typical_price: 1.20 } },
  { qty_needed: 1, unit: 'item', status: 'needed', foods: { name: 'Capers' } },
  { qty_needed: 1, unit: 'item', status: 'bought', foods: { name: 'Bread', typical_price: 1.10 } }
];
const est = estimateList(listItems, new Date().toISOString());

eq('only what is still needed is counted', est.pricedCount, 2);
eq('the total is right', est.total, 2.50);
check('something already bought is left out',
  !est.unpricedNames.includes('Bread'));
eq('and what cannot be priced is counted too', est.unpricedCount, 1);
check('an incomplete total is not called complete', est.complete === false);

// "About £2.50" over two of three items is a wrong number. "At least" is
// the honest word, because the real figure can only be higher.
const partialCost = describeEstimate(est);
check('an incomplete total says "at least"', /at least/i.test(partialCost));
check('and names how many are unpriced', /1 still to price/.test(partialCost));

const full = describeEstimate(estimateList(listItems.slice(0, 2), new Date().toISOString()));
check('a complete total says "about"', /about/i.test(full),
  'it is still an estimate and pretending otherwise gets you caught at the till');

// It is not a budget. Nothing here may read as a verdict.
for (const text of [partialCost, full]) {
  check(`"${text.slice(0, 24)}…" passes no judgement`,
    !/too much|over|budget|afford|overspend|expensive|cheap/i.test(text));
}
eq('no prices at all is an offer, not an error',
  /add what you usually pay/i.test(describeEstimate(estimateList([], null))), true);

eq('money is never rounded up to look tidier', formatMoney(2.5), '£2.50');
check('a three-month-old price is stale',
  isStalePrice({ price_updated_at: new Date(Date.now() - 120 * 86400000).toISOString() },
    new Date().toISOString()));
check('and a price never set is not stale', !isStalePrice({}, new Date().toISOString()));

// ---- Recipe timings (7 Sep 2026) ---------------------------------------
// Mushroom risotto reported "30 min prep, 10 min cooking, plus chilling or
// resting time" for ten minutes of chopping and half an hour at the hob.
// Every fault below is one of the three that produced that line.
{
  const { estimateRecipeTime, describeRecipeTime } =
    await import(pathToFileURL(path.join(REPO, 'js/lib/recipeTime.js')).href);

  // 1. Standing over a pan is cooking, whatever verb the step leads with.
  const stirring = estimateRecipeTime({
    steps: [{ instruction: 'Keep adding stock a ladle at a time, stirring, for about 18 minutes.' }]
  });
  check('stirring at a hob counts as cooking, not preparation',
    stirring.cook === 20 && stirring.prep === 0,
    JSON.stringify(stirring));

  // 2. A two-minute rest is not a reason to start the night before.
  const shortRest = estimateRecipeTime({
    steps: [{ instruction: 'Grate parmesan in. Stir once and rest 2 minutes.' }]
  });
  check('a two-minute rest does not raise a chilling warning',
    shortRest.needsWaiting === false, JSON.stringify(shortRest));

  // 3. Overnight is never effort, and always worth saying.
  const overnight = estimateRecipeTime({
    steps: [{ instruction: 'Cover and chill overnight.' }]
  });
  check('an overnight chill is flagged and adds nothing to the total',
    overnight.needsWaiting === true && overnight.total === 0,
    JSON.stringify(overnight));

  // 4. Nothing stated is still something done.
  const bare = estimateRecipeTime({ steps: [{ instruction: 'Chop the onion.' }] });
  check('a step with no stated time still costs something', bare.total > 0);

  // 5. Across the whole library: every recipe gets a number, and no
  // recipe silently loses attended minutes it told us about.
  const dir = path.join(REPO, 'data/recipe_library');
  let checked = 0;
  let worst = null;
  for (const file of readdirSync(dir)) {
    if (!file.endsWith('.json') || file === 'index.json') continue;
    const doc = JSON.parse(readFileSync(path.join(dir, file), 'utf8'));
    for (const recipe of doc.recipes || []) {
      const t = estimateRecipeTime(recipe);
      if (t.total <= 0 && !t.needsWaiting) worst = recipe.name;
      // Attended minutes only: chilling is excluded on purpose.
      const attended = (recipe.steps || [])
        .filter((st) => !/\b(overnight|chill|refrigerate|marinate|prove|rise|soak)\b/i
          .test(st.instruction))
        .reduce((sum, st) => sum + [...String(st.instruction)
          .matchAll(/(\d+)\s*(minute|minutes|min|mins)\b/gi)]
          .reduce((a, m) => a + Number(m[1]), 0), 0);
      if (t.total + 5 < attended) worst = `${recipe.name} (${t.total} < ${attended})`;
      checked += 1;
    }
  }
  check(`all ${checked} library recipes produce a sane estimate`, worst === null, worst || '');
  check('every recipe gets a time line',
    typeof describeRecipeTime({ steps: [{ instruction: 'Chop it.' }] }) === 'string');
}

// ---- A list in things you buy (persona re-trace 3, 4 Oct 2026) ----
{
  const { buyable, roundUpNice } = await import(pathToFileURL(path.join(REPO, 'js/lib/buyable.js')).href);
  const item = (qty, label, per, name = 'X') => ({ qty_needed: qty, unit: 'item', foods: { name, item_label: label, grams_per_item: per } });
  eq('a quarter of a sweet potato is one sweet potato', buyable(item(0.25, 'sweet potato', 200), 'veg').text, '1 sweet potato');
  eq('the recipe amount is kept as a detail', buyable(item(0.25, 'sweet potato', 200), 'veg').detail, 'Recipes use ¼ sweet potato');
  eq('one and a half thighs is two', buyable(item(1.5, 'thigh', 90), 'meat').text, '2 thighs');
  eq('what goes in the pantry is what you bought', buyable(item(1.5, 'thigh', 90), 'meat').qty, 2);
  eq('garlic is bought by the bulb', buyable(item(0.75, 'clove', 5), 'veg').text, '1 bulb');
  eq('810 g of tins is two tins, not three', buyable({ qty_needed: 810, unit: 'g', foods: { item_label: 'tin', grams_per_item: 400 } }, 'tinned').text, '2 tins');
  eq('a spice is a question, not a quantity', buyable({ qty_needed: 0.6, unit: 'ml', foods: { name: 'Chilli powder' } }, 'spices').kind, 'check');
  eq('stock is a cupboard check', buyable({ qty_needed: 100, unit: 'ml', foods: { name: 'Stock, chicken' } }, 'other').kind, 'check');
  eq('a check line puts no amount in the pantry', buyable({ qty_needed: 3.8, unit: 'ml', foods: { name: 'Oil' } }, 'sauces').qty, null);
  eq('a spoonful reads as spoons', buyable({ qty_needed: 3.8, unit: 'ml', foods: { name: 'Oil' } }, 'sauces').detail, 'Recipes use about 1 tsp');
  eq('loose milk rounds up', buyable({ qty_needed: 330, unit: 'ml', foods: { name: 'Milk' } }, 'dairy').text, '350 ml');
  eq('300 g of flour is real shopping', buyable({ qty_needed: 300, unit: 'g', foods: { name: 'Flour' } }, 'baking').kind, 'weigh');
  eq('round up to a counter amount', roundUpNice(132), 150);
  eq('fresh basil is a pack, not a check', buyable({ qty_needed: 4, unit: 'g', foods: { name: 'Fresh basil' } }, 'spices').text, '1 pack');
  eq('fresh ginger is a piece', buyable({ qty_needed: 15, unit: 'g', foods: { name: 'Ginger, fresh' } }, 'veg').text, '1 piece');
  // v4 (12 Dec 2026 ratings trace): nothing a shop can't sell.
  eq('67 ml of coconut milk is one tin', buyable({ qty_needed: 67, unit: 'ml', foods: { name: 'Coconut milk, tinned' } }, 'tinned').text, '1 tin');
  eq('a tin goes in the pantry whole', buyable({ qty_needed: 67, unit: 'ml', foods: { name: 'Coconut milk, tinned' } }, 'tinned').qty, 400);
  eq('17 g of dried lentils is a cupboard check', buyable({ qty_needed: 17, unit: 'g', foods: { name: 'Lentils, green, dry' } }, 'dried').kind, 'check');
  eq('600 g of pasta is two bags', buyable({ qty_needed: 600, unit: 'g', foods: { name: 'Pasta, dried' } }, 'dried').text, '2 bags');
  eq('dried noodles come in a pack', buyable({ qty_needed: 200, unit: 'g', foods: { name: 'Rice noodles, dry' } }, 'dried').text, '1 pack');
  eq('50 g of swede is one swede', buyable({ qty_needed: 50, unit: 'g', foods: { name: 'Swede' } }, 'other').text, '1 swede');
  eq('frozen peas are a bag', buyable({ qty_needed: 160, unit: 'g', foods: { name: 'Peas, frozen' } }, 'frozen').text, '1 bag');
  eq('25 g of butter is a cupboard check', buyable({ qty_needed: 25, unit: 'g', foods: { name: 'Unsalted butter' } }, 'dairy').kind, 'check');
  eq('beansprouts come in a pack', buyable({ qty_needed: 25, unit: 'g', foods: { name: 'Beansprouts' } }, 'veg').text, '1 pack');
  eq('cheddar comes in a pack', buyable({ qty_needed: 60, unit: 'g', foods: { name: 'Cheddar, mature' } }, 'dairy').text, '1 pack');
  eq('tomato purée is a tube', buyable({ qty_needed: 30, unit: 'g', foods: { name: 'Tomato purée' } }, 'tinned').text, '1 tube or jar');
  const { pluraliseLabel } = await import(pathToFileURL(path.join(REPO, 'js/lib/units.js')).href);
  eq('sweet potatoes, not potatos', pluraliseLabel('sweet potato', 2), 'sweet potatoes');
  eq('bunches', pluraliseLabel('bunch', 3), 'bunches');
}

// ---- Fill the week for me, and the list's window (re-trace 3) ----
{
  const W = await import(pathToFileURL(path.join(REPO, 'js/data/weekIdeas.js')).href);
  const { DAYS } = await import(pathToFileURL(path.join(REPO, 'js/data/mealPlan.js')).href);
  const step = (min) => ({ instruction: `Cook ${min} minutes, until done.` });
  const r = (slug, extra = {}) => ({ slug, name: slug, default_slot: 'dinner', cuisine: 'British', budget_tier: 'budget', dietary_tags: [], ingredients: [{ ref: 'onion' }], steps: [step(20)], ...extra });
  const recipes = [
    r('veg-a', { dietary_tags: ['vegetarian'], cuisine: 'Indian' }),
    r('veg-b', { dietary_tags: ['vegan'], cuisine: 'Thai' }),
    r('meat-a', { ingredients: [{ ref: 'chicken-thigh' }] }),
    r('slow-veg', { dietary_tags: ['vegetarian'], steps: [step(90)] }),
    r('pud', { dietary_tags: ['vegetarian'], course: 'pudding' }),
    r('nutty', { dietary_tags: ['vegan'], ingredients: [{ ref: 'peanut-butter' }] })
  ];
  const c = W.candidatesFrom({ meals: [], recipes });
  const veg = W.planWeek({ candidates: c, diet: new Set(['vegetarian']), days: DAYS, slots: ['dinner'], seed: 'x' });
  check('a vegetarian household is only offered vegetarian or vegan food', veg.every((p) => !p.pick.key.includes('meat')));
  check('vegan food counts as vegetarian', veg.some((p) => p.pick.key === 'recipe:veg-b'));
  check('puddings are never a main meal idea', veg.every((p) => p.pick.key !== 'recipe:pud'));
  check('nothing twice in a week', new Set(veg.map((p) => p.pick.key)).size === veg.length);
  check('weekday dinners stay quick', veg.filter((p) => ['mon', 'tue', 'wed', 'thu'].includes(p.day)).every((p) => p.pick.key !== 'recipe:slow-veg'));
  const nutFree = W.planWeek({ candidates: c, diet: new Set(['nut_free']), days: DAYS, slots: ['dinner'], seed: 'y' });
  check('nut free leaves out peanut butter', nutFree.every((p) => p.pick.key !== 'recipe:nutty'));
  const fav = W.candidatesFrom({ meals: [{ id: 'm1', name: 'Our curry', default_slot: 'dinner', is_favourite: true }], recipes });
  const withFav = W.planWeek({ candidates: fav, days: DAYS, slots: ['dinner'], seed: 'z' });
  check('a favourite of yours is offered', withFav.some((p) => p.pick.key === 'meal:m1'));
  const taken = W.planWeek({ entries: [{ day_of_week: 'mon', slot: 'dinner', meal_id: 'zz' }], candidates: c, days: DAYS, slots: ['dinner'], seed: 'q' });
  check('a planned meal is left alone', taken.every((p) => !(p.day === 'mon' && p.slot === 'dinner')));
  eq('the same seed gives the same week', JSON.stringify(W.planWeek({ candidates: c, days: DAYS, seed: 's' }).map((p) => p.pick.key)), JSON.stringify(W.planWeek({ candidates: c, days: DAYS, seed: 's' }).map((p) => p.pick.key)));

  const F = W;
  const starters = F.starterDinners(recipes, new Set(['vegetarian']));
  check('first run offers only dinners that suit the table', starters.length > 0 && starters.every((x) => (x.dietary_tags || []).some((t) => t === 'vegetarian' || t === 'vegan')));
  check('first run offers quick dinners', starters.every((x) => x.slug !== 'slow-veg'));
  const days = F.nextSevenDays(new Date(2026, 9, 4, 9)); // a Sunday
  eq('days count from today', days.slice(0, 2).map((d) => d.label).join(','), 'Today,Tomorrow');
  eq('today on a Sunday is in this week', days[0].weekStart, '2026-09-28');
  eq('tomorrow on a Sunday is in next week', days[1].weekStart, '2026-10-05');
  const O = await import(pathToFileURL(path.join(REPO, 'js/lib/oven.js')).href);
  eq('an oven reads in every form', O.ovenWords('Heat the oven to 200C.'), 'Heat the oven to 200°C (180°C fan, gas 6).');
  eq('180C is gas 4', O.ovenWords('Bake at 180C'), 'Bake at 180°C (160°C fan, gas 4)');
  eq('a temperature already explained is left alone', O.ovenWords('200°C (180°C fan)'), '200°C (180°C fan)');
  eq('other numbers are left alone', O.ovenWords('Cook 20 minutes, 2 C of rice'), 'Cook 20 minutes, 2 C of rice');
  const L = await import(pathToFileURL(path.join(REPO, 'js/data/listWindow.js')).href);
  const wed = new Date(2026, 9, 7, 12); // a Wednesday
  const left = L.stillToCome([{ week_start: '2026-10-05', day_of_week: 'mon' }, { week_start: '2026-10-05', day_of_week: 'wed' }, { week_start: '2026-10-05', day_of_week: 'sun' }], wed).map((e) => e.day_of_week);
  eq('the list leaves out days already gone', left.join(','), 'wed,sun');
  const FW = await import(pathToFileURL(path.join(REPO, 'js/lib/foodWeek.js')).href);
  const fri = FW.foodWeekDays(new Date(2026, 9, 7, 12), 0, 'fri');
  eq('a Friday food week runs Friday to Thursday', fri.map((d) => d.short).join(' '), 'Fri Sat Sun Mon Tue Wed Thu');
  eq('it starts on the Friday before a Wednesday', fri[0].iso, '2026-10-02');
  eq('it crosses two calendar weeks', FW.mondaysOf(fri).join(','), '2026-09-28,2026-10-05');
  check('Thursday is the night to shop for a Friday week', FW.looksAhead(new Date(2026, 9, 8, 20), 'fri'));
  check('Wednesday is not', !FW.looksAhead(new Date(2026, 9, 7, 20), 'fri'));
  check('a Monday week looks ahead on Sunday', FW.looksAhead(new Date(2026, 9, 4, 10), 'mon'));
  eq('next food week starts a week later', FW.foodWeekDays(new Date(2026, 9, 7), 1, 'fri')[0].iso, '2026-10-09');
  check('an entry is placed by its own Monday', FW.inDays({ week_start: '2026-09-28', day_of_week: 'sat' }, fri) && !FW.inDays({ week_start: '2026-10-05', day_of_week: 'sat' }, fri));
  const { weekendLooksAhead } = await import(pathToFileURL(path.join(REPO, 'js/lib/weeks.js')).href);
  check('Sunday plans next week', weekendLooksAhead(new Date(2026, 9, 4, 10)));
  check('Saturday morning is still this week', !weekendLooksAhead(new Date(2026, 9, 3, 10)));
  check('Saturday evening plans next week', weekendLooksAhead(new Date(2026, 9, 3, 19)));
  check('a Wednesday is this week', !weekendLooksAhead(wed));
}

// ---- Try it on this phone: the local client (re-trace 3) ----
{
  const store = new Map();
  const hadStorage = 'localStorage' in globalThis;
  const before = globalThis.localStorage;
  globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  const { localClient } = await import(pathToFileURL(path.join(REPO, 'js/lib/localClient.js')).href);
  const db = localClient();
  const food = await db.from('foods').insert({ name: 'Onion' }).select().single();
  check('a trial phone saves a food', food.data && food.data.id && !food.error);
  const meal = await db.from('meals').insert({ name: 'Soup', default_serves: 2 }).select().single();
  await db.from('meal_ingredients').insert({ meal_id: meal.data.id, food_id: food.data.id, quantity_g: 100, unit: 'g' });
  const rows = await db.from('meal_ingredients').select('id, meal_id, foods(id, name)').eq('meal_id', meal.data.id);
  eq('embedded tables come back joined', rows.data[0].foods.name, 'Onion');
  const head = await db.from('meals').select('id', { count: 'exact', head: true });
  eq('head counts count', head.count, 1);
  await db.from('user_settings').upsert({ theme: 'dusk' }, { onConflict: 'user_id' });
  await db.from('user_settings').upsert({ theme: 'default' }, { onConflict: 'user_id' });
  const settings = await db.from('user_settings').select('*');
  eq('upsert on user_id keeps one row', settings.data.length, 1);
  const none = await db.from('meals').select('*').eq('id', 'missing').maybeSingle();
  check('maybeSingle with nothing is not an error', none.data === null && none.error === null);
  const members = await db.from('household_members').select('*');
  eq('a trial starts with one person at home', members.data.length, 1);
  const rpc = await db.rpc('redeem_household_invite', {});
  check('server-only things say so in words', rpc.error && /account/.test(rpc.error.message));
  if (hadStorage) globalThis.localStorage = before; else delete globalThis.localStorage;
}

// ---- Nothing lost to a row limit (Graeme, 4 Oct 2026, second report) ----
{
  const { readAll } = await import(pathToFileURL(path.join(REPO, 'js/lib/readAll.js')).href);
  const table = Array.from({ length: 2345 }, (_, i) => ({ id: i }));
  const capped = (cap, overflowError = false) => () => ({
    range: async (a, b) => {
      if (overflowError && a >= table.length) return { data: null, error: { code: 'PGRST103', message: 'Requested range not satisfiable' } };
      return { data: table.slice(a, Math.min(b + 1, a + cap)), error: null };
    }
  });
  eq('every row comes back under a 1,000 cap', (await readAll(capped(1000))).data.length, 2345);
  eq('every row comes back under a smaller cap than asked for', (await readAll(capped(500))).data.length, 2345);
  eq('a "range not satisfiable" after the last page is the end, not a failure', (await readAll(capped(1000, true))).data.length, 2345);
  const D = await import(pathToFileURL(path.join(REPO, 'js/data/drinks.js')).href);
  eq('an IPA typed in counts as a pint of IPA', D.drinkNutritionItems([{ kind: 'other', name: 'IPA' }])[0].perServing.calories, 245);
  eq('a latte counts as a coffee', D.drinkNutritionItems([{ kind: 'other', name: 'Latte' }])[0].perServing.calories, 19);
  check('an unknown drink stays unknown', D.drinkNutritionItems([{ kind: 'other', name: 'Kombucha' }])[0].complete.calories === false);
  const PI = await import(pathToFileURL(path.join(REPO, 'js/data/plannedIngredients.js')).href);
  const rows = PI.stand_inRows('m1', { ingredients: [{ ref: 'oats-rolled', quantity: 100, unit: 'g' }, { ref: 'honey', quantity: 1, unit: 'tbsp' }] }, new Map([['oats-rolled', { name: 'Oats', calories_per_100g: 379 }]]));
  eq('a meal with no rows is counted from its library recipe', rows.length, 2);
  eq('stand-in spoons are stored as ml', rows[1].unit, 'ml');
  eq('stand-ins carry the reference food', rows[0].foods.calories_per_100g, 379);
}

// ---- meal_ingredients.display_text is not null in the live database ----
// (schema revision 26). Its absence made every library add fail for three
// weeks without a single gate noticing. Every insert must name it.
{
  const dir = path.join(REPO, 'js/data');
  const offenders = [];
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.js'))) {
    const src = readFileSync(path.join(dir, file), 'utf8');
    for (const m of src.matchAll(/from\((?:'meal_ingredients'|INGREDIENTS)\)\s*\.insert\(/g)) {
      const body = src.slice(m.index, m.index + 900);
      const viaRows = /\.insert\(rows\)/.test(body.slice(0, 80));
      const named = viaRows ? /display_text/.test(src) : /display_text/.test(body.split(').select(')[0].split('});')[0] + '}');
      if (!named) offenders.push(file);
    }
  }
  eq('every meal_ingredients insert sends display_text', offenders.join(', '), '');
  const { ingredientLine } = await import(pathToFileURL(path.join(REPO, 'js/lib/units.js')).href);
  eq('an ingredient line reads like a recipe', ingredientLine(250, 'g', { name: 'dried chickpeas' }), '250 g dried chickpeas');
  eq('an ingredient with no amount is its name', ingredientLine(null, 'g', { name: 'Salt' }), 'Salt');
}

// ---- The UK food tables (CoFID), 4 Oct 2026 ----
{
  const C = await import(pathToFileURL(path.join(REPO, 'js/data/cofid.js')).href);
  const doc = JSON.parse(readFileSync(path.join(REPO, 'data/cofid.json'), 'utf8'));
  check('the food tables ship with thousands of foods', doc.foods.length > 2500, String(doc.foods.length));
  check('the licence travels with the data', /Open Government Licence/.test(doc.licence));
  const foods = C.indexFoods(doc.foods);
  const first = (q) => (C.searchFoods(foods, q, 1)[0] || {}).name || '';
  check('"Chips" finds potato chips', /^Potato chips/.test(first('Chips')), first('Chips'));
  check('"Frozen peas" finds frozen peas', /^Peas, frozen/.test(first('Frozen peas')), first('Frozen peas'));
  check('"Breaded fish" finds fish in crumbs', /crumbs/i.test(first('Breaded Fish')), first('Breaded Fish'));
  check('brands and pack sizes are ignored', /Mayonnaise/.test(first("Hellmann's Light Mayonnaise")), first("Hellmann's Light Mayonnaise"));
  check('"courgette" finds raw courgette', /^Courgette, raw/.test(first('courgette')), first('courgette'));
  eq('nothing typed, nothing found', C.searchFoods(foods, '   ').length, 0);
}

// ---- Nutrition filled in by itself (4 Oct 2026) ----
{
  const R = await import(pathToFileURL(path.join(REPO, 'js/data/nutritionRepair.js')).href);
  eq('a shop and a pack size come off a name', R.cleanFoodName('Tesco Capers (190g)'), 'capers');
  eq('a brand comes off a name', R.cleanFoodName("Hellmann's Light Mayonnaise"), 'light mayonnaise');
  eq('multipacks come off a name', R.cleanFoodName('müller Strawberry Shortcake x3'), 'strawberry shortcake');
  const ref = JSON.parse(readFileSync(path.join(REPO, 'data/food_reference.json'), 'utf8')).foods;
  const names = new Map();
  for (const f of ref) { for (const k of [f.name, ...(f.aliases || [])]) names.set(k.toLowerCase(), f); }
  for (const want of ['pizza', 'kebab', 'burger', 'bacon', 'frozen lasagne', 'crumpet', 'crisps', 'peanut butter', 'sandwich', 'chocolate bar', 'cereal bar', 'breaded fish', 'chips', 'fish fingers', 'light mayonnaise']) {
    const hit = names.get(want);
    check(`the reference knows "${want}"`, Boolean(hit && hit.calories_per_100g > 0), want);
  }
  check('everyday foods carry no brand names', ref.filter((f) => f.everyday).every((f) => !/tesco|sainsbury|heinz|mcdonald|big mac|kellogg|walkers|cadbury|nutella|weetabix/i.test(`${f.name} ${(f.aliases || []).join(' ')}`)));
  check('breaded fish has a usual portion', (names.get('breaded fish') || {}).portion_g > 0);
  const C = await import(pathToFileURL(path.join(REPO, 'js/data/cofid.js')).href);
  const foods = C.indexFoods(JSON.parse(readFileSync(path.join(REPO, 'data/cofid.json'), 'utf8')).foods);
  check('frozen peas match the tables with confidence', C.bestMatch(foods, 'frozen peas').confident);
  check('a brand-only name is not matched with confidence', !C.bestMatch(foods, 'strawberry shortcake corner').confident || /strawberr/i.test(C.bestMatch(foods, 'strawberry shortcake corner').food.name));
}

// ---- Ten thousand foods to search (4 Oct 2026) ----
{
  const C = await import(pathToFileURL(path.join(REPO, 'js/data/cofid.js')).href);
  const FS = await import(pathToFileURL(path.join(REPO, 'js/data/foodSearch.js')).href);
  const words = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean).map((w) => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w));
  const ref = JSON.parse(readFileSync(path.join(REPO, 'data/food_reference.json'), 'utf8')).foods
    .filter((f) => f.calories_per_100g != null).map((f) => ({ ...f, source: 'app', words: words(f.name), phrases: [f.name, ...(f.aliases || [])].map(words) }));
  const all = [...ref, ...C.indexFoods(JSON.parse(readFileSync(path.join(REPO, 'data/cofid.json'), 'utf8')).foods, 'uk'),
    ...C.indexFoods(JSON.parse(readFileSync(path.join(REPO, 'data/usda.json'), 'utf8')).foods, 'us')];
  check('over ten thousand foods to search offline', all.length > 10000, String(all.length));
  const top = (q) => (C.searchFoods(all, q, 1)[0] || {}).name || '';
  check('baby spinach', /spinach/i.test(top('baby spinach')), top('baby spinach'));
  check('bagels', /bagel/i.test(top('bagels')), top('bagels'));
  check('protein bagel', /protein bagel/i.test(top('protein bagel')), top('protein bagel'));
  check('fake chicken finds plant-based chicken', /plant-based chicken/i.test(top('fake chicken')), top('fake chicken'));
  check('perinaise', /peri-peri mayonnaise/i.test(top('perinaise')), top('perinaise'));
  check('courgette finds a courgette, UK first', /^Courgette/.test(top('courgette')), top('courgette'));
  const product = FS.fromProduct({ code: '1', product_name: 'Perinaise', brands: "Nando's", quantity: '265 g', nutriments: { 'energy-kcal_100g': 470, proteins_100g: 1.2, fat_100g: 48, carbohydrates_100g: 8 } });
  eq('a shop product reads as brand and name', product.name, "Nando's Perinaise");
  eq('and keeps its label figures', product.calories_per_100g, 470);
  check('a product with no energy is not offered', FS.fromProduct({ product_name: 'Mystery', nutriments: {} }) === null);
}

// ---- Make a plate (5 Oct 2026) ----
{
  const P = await import(pathToFileURL(path.join(REPO, 'js/data/plate.js')).href);
  const N = await import(pathToFileURL(path.join(REPO, 'js/data/nutrition.js')).href);
  const foods = JSON.parse(readFileSync(path.join(REPO, 'data/food_reference.json'), 'utf8')).foods;
  const refMap = new Map(foods.map((f) => [f.slug, f]));
  const missing = P.PLATE_GROUPS.flatMap((g) => g.items).filter((i) => !refMap.has(i.ref)).map((i) => i.ref);
  eq('every plate item is a known food', missing.join(','), '');
  const items = P.plateItems();
  eq('two carrots', P.amountWords(items.get('carrot-medium'), 2), '2 carrots');
  eq('a portion of hummus in spoons', P.amountWords(items.get('hummus'), 1), '2 tablespoons (30 g)');
  eq('two portions of hummus in grams', P.amountWords(items.get('hummus'), 2), '60 g');
  eq('radishes', P.amountWords(items.get('radish'), 1), '4 radishes');
  const picked = [
    { item: items.get('eggs-boiled'), portions: 2 },
    { item: items.get('carrot-medium'), portions: 1 },
    { item: items.get('mangetout'), portions: 1 },
    { item: items.get('baby-corn'), portions: 1 },
    { item: items.get('hummus'), portions: 1 },
    { item: items.get('olives-pitted'), portions: 1 }
  ];
  const kcal = N.recipeNutrition(P.plateRecipe(picked), refMap).perServing.calories;
  // 2 eggs 143 + carrot 25 + mangetout 16 + baby corn 16 + hummus 50 + olives 44: about 290.
  check('a crudités plate adds up to a believable lunch', kcal > 250 && kcal < 340, String(kcal));
  const draft = P.plateDraft(picked, { name: 'Crudités', kind: 'lunch', refMap });
  eq('the saved meal uses the reference names', draft.ingredients[0].name, 'Boiled egg');
  eq('two eggs saved as two items', `${draft.ingredients[0].quantity} ${draft.ingredients[0].unit}`, '2 item');
  eq('vegetables get a cutting step', draft.steps.length, 2);
  eq('serves one', draft.serves, 1);
  const extra = P.extraItem(refMap.get('pork-pie'));
  eq('something typed in comes as one item when it is counted', `${extra.qty} ${extra.unit}`, '1 item');
  eq('or as its usual portion in grams', P.extraItem(refMap.get('coleslaw')).qty, 50);
}

// ---- What you said about a planned meal (Graeme, 15 Oct 2026) ----
// "I know we have some ingredients but I don't want to have to remember
// them, go to the shopping list, add or remove them, then come back."
{
  const plan = [{ id: 'e1', meal_id: 'm1', serves_override: null, meals: { id: 'm1', name: 'Porridge', default_serves: 2 } }];
  const run = (overrides, pantry = []) => computeShortfall({
    plan, ingredients: sfIngredients, pantry, foods: sfFoods, todayISO: '2026-08-27', overrides
  });
  check('"we have it" takes it off the list', !find(run({ e1: { f1: { mode: 'have', amount: null } } }), 'Oats'));
  eq('the rest of the meal is still listed', run({ e1: { f1: { mode: 'have', amount: null } } }).items.length, 2);
  eq('"we have some" lists only the rest', find(run({ e1: { f2: { mode: 'have', amount: 80, unit: 'ml' } } }), 'Milk').shortfall, 120);
  check('having more than enough takes it off', !find(run({ e1: { f1: { mode: 'have', amount: 500, unit: 'g' } } }), 'Oats'));
  const asked = find(run({ e1: { f1: { mode: 'buy' } } }, [{ food_id: 'f1', current_qty: 500, unit: 'g', foods: sfOats }]), 'Oats');
  check('"buy it anyway" lists it even with plenty in the pantry', asked && asked.shortfall === 100);
  check('and the line says you asked', asked && /asked for it/.test(describeShortfall(asked)), asked && describeShortfall(asked));
  check('what you said about one planned meal does not touch another',
    find(run({ e9: { f1: { mode: 'have', amount: null } } }), 'Oats').shortfall === 100);
  const two = [...plan, { id: 'e2', meal_id: 'm1', serves_override: null, meals: plan[0].meals }];
  const both = computeShortfall({ plan: two, ingredients: sfIngredients, pantry: [], foods: sfFoods, todayISO: '2026-08-27',
    overrides: { e1: { f1: { mode: 'have', amount: null } } } });
  eq('the same recipe on another day is still shopped for', find(both, 'Oats').shortfall, 100);
  eq('no overrides changes nothing', run(undefined).items.length, 3);

  const store = new Map();
  const hadStorage = 'localStorage' in globalThis;
  const before = globalThis.localStorage;
  globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  const H = await import(pathToFileURL(path.join(REPO, 'js/data/plannedHave.js')).href);
  H.setOverride('e1', 'f1', { mode: 'have', amount: null });
  H.setOverride('e1', 'f2', { mode: 'have', amount: 30, unit: 'ml' });
  eq('a planned meal remembers what you said', Object.keys(H.overridesFor('e1')).length, 2);
  eq('in the shape the shortfall reads', H.readOverrides().e1.f2.amount, 30);
  H.setOverride('e1', 'f1', null);
  check('clearing puts it back to the pantry as usual', !H.overridesFor('e1').f1);
  eq('"I have none" is not stored as an override', H.cleanOverride({ mode: 'have', amount: 0 }), null);
  check('a nonsense mode is refused', H.cleanOverride({ mode: 'steal' }) === null);
  const old = { e5: { at: '2026-01-01T00:00:00Z', foods: { f1: { mode: 'buy' } } } };
  eq('six weeks on, it is forgotten', Object.keys(H.pruneHave(old, Date.parse('2026-03-01'))).length, 0);
  H.forgetEntry('e1');
  eq('a meal taken off the plan forgets', Object.keys(H.readOverrides()).length, 0);
  if (hadStorage) globalThis.localStorage = before; else delete globalThis.localStorage;
}

console.log('');

if (failures.length) {
  console.log(`BEHAVIOUR TESTS FAILED — ${failures.length} of ${pass + failures.length}`);
  for (const f of failures) console.log('  - ' + f);
  process.exit(1);
}
console.log(`BEHAVIOUR TESTS PASSED — ${pass}/${pass} assertions`);
