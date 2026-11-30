// Tests/import.mjs — 30 Nov 2026 v7
// v7: the macro audit. Tins read as tins (drained foods counted in tins),
// "2 x 400g", meat on the bone, raw chicken, dried means dry.
// v6: ready meals (a branded pack as a meal).
// v5: weights in brackets, whole fish, plum tomatoes (sea bass, 29 Nov 2026).
// v4: saved recipes tidied (data/recipeRepair.js).
// v3: measures a cook writes keep their unit ("1/4 of what?", 29 Nov 2026).
// v2 (Phase 34): kitchen measures to grams, matching ingredient lines to
// foods without asking, the Meals tab's Recently added, and the copy of the
// two new screens.
// Gate 12. Phase 33: a recipe shared in from somewhere else.
//
// The Edge Function extracts; js/data/recipeImport.js interprets. Both are
// checked here end to end against invented pages in Tests/fixtures/import:
// page HTML → extractRecipes → pickRecipe → jsonLdToDraft. Then pasted
// captions, the share-link reading, the social-host list (which must agree
// between the function and the app), and the function's address guard.
//
// No network. The function's handler is never called here; its pure parts
// are imported directly (Node strips the TypeScript annotations).

import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const REPO = process.env.GATE_REPO || process.cwd();
globalThis.__HOME_OS_SUPABASE_STUB__ = globalThis.__HOME_OS_SUPABASE_STUB__ || {};

const failures = [];
let checks = 0;
function check(label, condition, detail = '') {
  checks += 1;
  if (!condition) failures.push(`${label}${detail ? ` — ${detail}` : ''}`);
}

const imp = await import(pathToFileURL(path.join(REPO, 'js/data/recipeImport.js')).href);
let fn;
try {
  fn = await import(pathToFileURL(path.join(REPO, 'supabase/functions/import-recipe/index.ts')).href);
} catch (err) {
  console.log(`  ✗ the Edge Function did not load under Node: ${err.message}`);
  console.log('    It must stay JavaScript-compatible TypeScript (erasable annotations only).');
  process.exit(1);
}

// ---- 1. Fixtures, page to draft ------------------------------------------
const FIX = path.join(REPO, 'Tests/fixtures/import');
const pages = readdirSync(FIX).filter((f) => f.endsWith('.html')).sort();
check('at least 8 page fixtures', pages.length >= 8, `${pages.length}`);

for (const page of pages) {
  const html = readFileSync(path.join(FIX, page), 'utf8');
  const want = JSON.parse(readFileSync(path.join(FIX, page.replace(/\.html$/, '.json')), 'utf8'));
  const recipes = fn.extractRecipes(html);
  const recipe = imp.pickRecipe(recipes);
  const siteName = fn.siteNameFrom(html, recipe, 'www.example.test');
  const draft = recipe && imp.jsonLdToDraft(recipe, { sourceUrl: 'https://www.example.test/r/1', siteName });

  if (want.none) {
    check(`${page}: no recipe found`, !draft, draft ? draft.name : '');
    continue;
  }
  if (!draft) { check(`${page}: produces a draft`, false); continue; }
  const counts = imp.draftCounts(draft);
  check(`${page}: name`, draft.name === want.name, `got "${draft.name}"`);
  check(`${page}: serves`, draft.serves === want.serves, `got ${draft.serves}`);
  if ('kind' in want) check(`${page}: kind`, (want.kind || 'dinner') === draft.kind, `got ${draft.kind}`);
  check(`${page}: ingredient count`, counts.ingredients === want.ingredients, `got ${counts.ingredients}`);
  check(`${page}: step count`, counts.steps === want.steps, `got ${counts.steps}`);
  if (want.siteName) check(`${page}: site name`, siteName === want.siteName, `got "${siteName}"`);
  if (want.prep) check(`${page}: prep minutes`, draft.prepMinutes === want.prep, `got ${draft.prepMinutes}`);
  if (want.cook) check(`${page}: cook minutes`, draft.cookMinutes === want.cook, `got ${draft.cookMinutes}`);
  for (const [name, qty, unit] of want.lines || []) {
    const row = draft.ingredients.find((r) => r.name === name);
    check(`${page}: ingredient "${name}"`, row && Number(row.quantity) === qty && row.unit === unit,
      row ? `got ${row.quantity} ${row.unit}` : `names: ${draft.ingredients.map((r) => r.name).join(' | ')}`);
  }
  for (const [i, text] of want.stepContains || []) {
    const step = draft.steps[i];
    check(`${page}: step ${i + 1} reads "${text}"`, step && step.instruction.includes(text), step ? step.instruction : 'missing');
  }
  check(`${page}: source kept`, draft.sourceUrl === 'https://www.example.test/r/1');
  check(`${page}: no HTML left in steps`, draft.steps.every((s) => !/[<>]/.test(s.instruction)));
  check(`${page}: marked imported`, draft.imported === true);
}

// ---- 2. Pasted captions -----------------------------------------------------
const captions = [
  {
    label: 'headed caption',
    text: 'Easy Garlic Noodles 🍜\nSo good on a weeknight!\n\nIngredients:\n• 200g noodles\n• 3 garlic cloves, crushed\n• 2 tbsp soy sauce\n\nMethod:\n1. Cook the noodles.\n2. Fry the garlic for 1 minute.\n3. Toss everything together.\n#noodles #dinner',
    name: 'Easy Garlic Noodles', ingredients: 3, steps: 3
  },
  {
    label: 'unheaded caption',
    text: 'Quick Beans on Toast\n1 tin baked beans\n2 slices bread\nToast the bread.\nWarm the beans.',
    name: 'Quick Beans on Toast', ingredients: 2, steps: 2
  },
  {
    label: 'emoji bullets',
    text: 'Berry Smoothie\n🫐 150g blueberries\n🍌 1 banana\n🥛 200ml milk\n➡️ Blend until smooth.',
    name: 'Berry Smoothie', ingredients: 3, steps: 1
  },
  {
    label: 'numbered steps under "Directions"',
    text: 'Simple Omelette\nIngredients\n2 eggs\n10g butter\nDirections\nStep 1: Beat the eggs.\nStep 2: Melt the butter.\nStep 3: Cook for 2 minutes.',
    name: 'Simple Omelette', ingredients: 2, steps: 3
  },
  {
    label: 'one long paragraph',
    text: 'Grandma soup is the best thing ever, you take whatever is in the fridge and cook it slowly for an hour.',
    name: 'Grandma soup is the best thing ever, you take whatever is in the fridge and cook it slowly for an hour.', ingredients: 0, steps: 0
  }
];
for (const c of captions) {
  const draft = imp.textToDraft(c.text);
  if (!draft) { check(`${c.label}: produces a draft`, false); continue; }
  const counts = imp.draftCounts(draft);
  check(`${c.label}: name`, draft.name === c.name.slice(0, 80), `got "${draft.name}"`);
  check(`${c.label}: ingredients`, counts.ingredients === c.ingredients, `got ${counts.ingredients}: ${draft.ingredients.map((r) => r.name).join(' | ')}`);
  check(`${c.label}: steps`, counts.steps === c.steps, `got ${counts.steps}: ${draft.steps.map((s) => s.instruction).join(' | ')}`);
}
check('empty paste gives no draft', imp.textToDraft('   \n  ') === null);

// ---- 3. Reading a share ----------------------------------------------------
const shares = [
  [{ url: 'https://a.test/x' }, 'https://a.test/x'],
  [{ text: 'Look at this https://b.test/recipe/pie. Yum' }, 'https://b.test/recipe/pie'],
  [{ title: 'https://c.test/y', text: 'no link here' }, 'https://c.test/y'],
  [{ text: 'nothing to see', title: 'still nothing' }, ''],
  [{ url: 'javascript:alert(1)', text: '' }, '']
];
for (const [params, want] of shares) {
  check(`extractUrl ${JSON.stringify(params)}`, imp.extractUrl(params) === want, `got "${imp.extractUrl(params)}"`);
}

// ---- 4. Social hosts: the function and the app must agree ------------------
check('social host lists are identical in the function and the app',
  JSON.stringify(fn.SOCIAL_HOSTS) === JSON.stringify(imp.SOCIAL_HOSTS));
for (const h of ['www.instagram.com', 'm.facebook.com', 'vm.tiktok.com', 'youtu.be', 'uk.pinterest.com', 'pinterest.co.uk', 'x.com']) {
  check(`social: ${h}`, imp.isSocialHost(h) && fn.isSocialHost(h));
}
for (const h of ['www.bbcgoodfood.com', 'example.com', 'notinstagram.com', 'box.com']) {
  check(`not social: ${h}`, !imp.isSocialHost(h) && !fn.isSocialHost(h));
}

// ---- 5. The function's address guard ---------------------------------------
const guard = [
  ['https://www.example.com/recipe', ''],
  ['http://example.com/', ''],
  ['https://localhost/x', 'blocked'],
  ['http://127.0.0.1:54321/', 'blocked'],
  ['http://10.1.2.3/', 'blocked'],
  ['http://169.254.169.254/latest/meta-data', 'blocked'],
  ['http://192.168.0.1/', 'blocked'],
  ['http://[::1]/', 'blocked'],
  ['http://[::ffff:10.0.0.1]/', 'blocked'],
  ['http://db.internal/', 'blocked'],
  ['ftp://example.com/', 'bad-url'],
  ['https://user:pw@example.com/', 'bad-url'],
  ['https://www.instagram.com/p/abc', 'social']
];
for (const [url, want] of guard) {
  check(`checkUrl ${url}`, fn.checkUrl(url) === want, `got "${fn.checkUrl(url)}"`);
}

// ---- 6. Small readers --------------------------------------------------------
check('isoMinutes PT1H30M', imp.isoMinutes('PT1H30M') === 90);
check('isoMinutes PT45M', imp.isoMinutes('PT45M') === 45);
check('isoMinutes nonsense', imp.isoMinutes('45 mins') === '');
check('servesFrom "Makes 24"', imp.servesFrom('Makes 24') === 24);
check('servesFrom nothing → 4', imp.servesFrom(undefined) === 4);
check('kindFrom never invents', imp.kindFrom('Italian') === '');

// ---- 7. No-shame copy in the new screens ------------------------------------
for (const file of ['recipeImport.js', 'recipeCheck.js', 'mealsHome.js']) {
  const view = readFileSync(path.join(REPO, 'js/views', file), 'utf8');
  const strings = [...view.matchAll(/(['"`])((?:(?!\1)[^\\]|\\.)*)\1/g)].map((m) => m[2]).filter((s) => /\s/.test(s));
  for (const word of ['simply', 'just', 'obviously', 'quickly', 'easy', 'easily', 'merely', 'failed', 'error']) {
    const hit = strings.find((s) => new RegExp(`\\b${word}\\b`, 'i').test(s));
    check(`${file} copy avoids "${word}"`, !hit, hit);
  }
}

// ---- 8. Kitchen measures (Phase 34) -----------------------------------------
const own = await import(pathToFileURL(path.join(REPO, 'js/data/ownRecipe.js')).href);
const measures = [
  ['1 cup plain flour', 125, 'g', 'plain flour'],
  ['1/2 cup sugar', 100, 'g', 'sugar'],
  ['2 cups whole milk', 480, 'ml', 'whole milk'],
  ['a handful of fresh basil', 15, 'g', 'fresh basil'],
  ['a handful of almonds', 30, 'g', 'almonds'],
  // v7: the name says it came from a tin, so it finds the tinned food.
  ['1 tin coconut milk', 400, 'g', 'tinned coconut milk'],
  ['1 small bunch coriander', 30, 'g', 'coriander'],
  ['a small knob of butter', 10, 'g', 'butter'],
  ['1 knob of ginger', 15, 'g', 'ginger'],
  ['8oz mushrooms', 225, 'g', 'mushrooms'],
  ['1 lb ground beef', 455, 'g', 'ground beef'],
  ['1 pint stock', 570, 'ml', 'stock'],
  ['8 fl oz double cream', 225, 'ml', 'double cream'],
  ['1 cup peanut butter', 250, 'g', 'peanut butter'],
  ['1 cup mystery powder', 240, 'ml', 'mystery powder'],
  ['2 garlic cloves', 2, 'item', 'garlic cloves'],
  ['2 tbsp olive oil', 2, 'tbsp', 'olive oil'],
  ['200g rice', 200, 'g', 'rice']
];
for (const [line, qty, unit, name] of measures) {
  const p = own.parseIngredientLine(line);
  check(`measure "${line}"`, p && Number(p.quantity) === qty && p.unit === unit && p.name === name,
    p ? `got ${p.quantity} ${p.unit} "${p.name}"` : 'null');
}

// ---- 9. Matching without asking (Phase 34) -----------------------------------
const reference = JSON.parse(readFileSync(path.join(REPO, 'data/food_reference.json'), 'utf8')).foods;
const index = own.buildNameIndex(reference, []);
const matches = [
  ['large onion', 'Onion, large'],
  ['garlic cloves, crushed', 'Garlic clove'],
  ['carrots, peeled and diced', 'Carrot, medium'],
  ['extra virgin olive oil', 'Olive oil'],
  ['medium potatoes', 'Potato, medium'],
  ['eggs', 'Egg, medium'],
  ['ground beef', null],
  ['cilantro', null],
  ['spring onions, sliced', 'Spring onion']
];
for (const [name, want] of matches) {
  const hit = own.resolveName(name, index);
  check(`matches "${name}"`, hit && (want === null || hit.entry.name === want), hit ? hit.entry.name : 'nothing');
}
const im = await import(pathToFileURL(path.join(REPO, 'js/data/ingredientMatch.js')).href);
const table = [{ code: 'T1', name: 'Lentils, red, split, dried, raw', source: 'uk', words: ['lentil', 'red', 'split', 'dried', 'raw'], calories_per_100g: 318, protein_g: 23.8, fat_g: 1.3, carbs_g: 56.3 }];
const tidx = own.buildNameIndex([], []);
const auto = await im.autoMatch(['red split lentils', 'salt and pepper', 'unicorn dust'], tidx, own.resolveName, { foods: table });
check('table match found', auto.matched.includes('red split lentils'), JSON.stringify(auto));
check('"salt and pepper" is not guessed', auto.unmatched.includes('salt and pepper'));
check('no match is not invented', auto.unmatched.includes('unicorn dust'));
check('table match resolves afterwards', own.resolveName('red split lentils', tidx)?.entry.calories_per_100g === 318);

// ---- 10. Meals tab (Phase 34) ------------------------------------------------
const home = await import(pathToFileURL(path.join(REPO, 'js/views/mealsHome.js')).href);
const rows = home.recentlyAdded([
  { id: 'a', name: 'Old stew', created_at: '2026-01-01T00:00:00Z' },
  { id: 'b', name: 'Pie', created_at: '2026-11-24T10:00:00Z', source_url: 'https://x.test', source: 'Pie Site' },
  { id: 'c', name: 'Library curry', created_at: '2026-06-01T00:00:00Z', library_ref: 'curry' }
], [{ id: 'l1', name: 'Phone soup', savedAt: '2026-11-20T00:00:00Z', draft: {} }]);
check('recently added is newest first', rows.map((r) => r.name).join(',') === 'Pie,Phone soup,Library curry,Old stew', rows.map((r) => r.name).join(','));
check('imported says where from', rows[0].origin === 'Imported from Pie Site', rows[0].origin);

// ---- v3: every amount says what it is of (Graeme, 29 Nov 2026) ----
{
  const p = (line) => own.parseIngredientLine(line);
  const spoon = p('2 heaped tbsp tikka masala paste');
  check('heaped tbsp is a spoon', spoon.unit === 'tbsp' && spoon.quantity === 2 && spoon.name === 'tikka masala paste', JSON.stringify(spoon));
  check('cloves garlic reads garlic cloves', p('2 cloves garlic').name === 'garlic cloves', JSON.stringify(p('2 cloves garlic')));
  const cauli = p('1 head cauliflower broken into small florets');
  check('head cauliflower reads cauliflower head', cauli.name === 'cauliflower head, broken into small florets', JSON.stringify(cauli));
  check('carton dropped after a weight', p('500g carton passata').name === 'passata');
  check('cutting goes after a comma', p('225g paneer cut into cubes').name === 'paneer, cut into cubes');
  const bunch = p('small bunch coriander');
  check('small bunch with no number is a bunch', bunch.unit === 'g' && bunch.quantity > 0 && bunch.name === 'coriander', JSON.stringify(bunch));
  check('1 medium onion unchanged', p('1 medium onion').name === 'medium onion' && p('1 medium onion').unit === 'item');
  const ref = JSON.parse(readFileSync(path.join(REPO, 'data/food_reference.json'), 'utf8'));
  const idx = own.buildNameIndex(ref.foods || ref, []);
  check('garlic cloves match the garlic clove', own.resolveName('garlic cloves', idx)?.entry.slug === 'garlic-clove');
  check('cauliflower head matches', own.resolveName('cauliflower head, broken into small florets', idx)?.entry.slug === 'cauliflower-head');
  const view = await import(pathToFileURL(path.join(REPO, 'js/views/recipe.js')).href);
  check('unmeasured row is noticed', view.isUnmeasured({ unit: 'item', quantity_g: 1, display_text: 'Raita or your favourite chutney' }));
  check('one onion is measured', !view.isUnmeasured({ unit: 'item', quantity_g: 1, display_text: '1 medium onion' }));
  check('grams are measured', !view.isUnmeasured({ unit: 'g', quantity_g: 1, display_text: 'Salt' }));
  const { recipe } = view.ownMealAsRecipe({ id: 'm', name: 'Curry', servings: 4 }, [
    { id: 'r1', food_id: 'f1', quantity_g: 1, unit: 'item', display_text: 'Fresh coriander', foods: { id: 'f1', name: 'Fresh coriander' } }
  ], []);
  check('unmeasured carried to the page', recipe.ingredients[0].unmeasured === true);
}

// ---- v4: recipes saved before v3, tidied once ----
{
  const rr = await import(pathToFileURL(path.join(REPO, 'js/data/recipeRepair.js')).href);
  const ref = JSON.parse(readFileSync(path.join(REPO, 'data/food_reference.json'), 'utf8'));
  const idx = own.buildNameIndex(ref.foods || ref, []);
  const fix = (row, name, kcal = null) => rr.repairFor(row, { id: 'old', name, calories_per_100g: kcal }, idx);
  const garlic = fix({ quantity_g: 2, unit: 'item', display_text: '2 cloves garlic' }, 'cloves garlic');
  check('saved cloves garlic becomes 2 garlic cloves', garlic && garlic.entry.slug === 'garlic-clove' && garlic.quantity_g === 2 && garlic.unit === 'item');
  const passata = fix({ quantity_g: 500, unit: 'g', display_text: '500 g carton passata' }, 'carton passata');
  check('saved carton passata becomes 500 g passata', passata && passata.entry.slug === 'passata' && passata.quantity_g === 500 && passata.unit === 'g');
  const bunch = fix({ quantity_g: 1, unit: 'item', display_text: 'small bunch coriander' }, 'small bunch coriander');
  check('saved unmeasured bunch becomes grams', bunch && bunch.unit === 'g' && bunch.quantity_g > 0);
  check('unmeasured with no measure is left', fix({ quantity_g: 1, unit: 'item', display_text: 'raita or your favourite chutney' }, 'raita or your favourite chutney') === null);
  check('a food with figures is never touched', fix({ quantity_g: 2, unit: 'item', display_text: '2 cloves garlic' }, 'cloves garlic', 120) === null);
}

// ---- v5: the whole sea bass (Graeme, 29 Nov 2026: 1,202 kcal a serving) ----
{
  const p = (line) => own.parseIngredientLine(line);
  const ref = JSON.parse(readFileSync(path.join(REPO, 'data/food_reference.json'), 'utf8'));
  const idx = own.buildNameIndex(ref.foods || ref, []);
  const r = (name) => own.resolveName(name, idx)?.entry.slug;
  const fish = p('1 large whole sea bass (1.5-2kg, net weight), scaled and gutted');
  check('a weight range in brackets is used: 1750 g', fish.unit === 'g' && fish.quantity === 1750, JSON.stringify(fish));
  check('the bracket leaves the name', !/\(/.test(fish.name));
  check('a whole sea bass is the whole fish, not a fillet', r(fish.name) === 'sea-bass-whole', r(fish.name));
  check('a sea bass fillet is still a fillet', r('sea bass fillets') === 'sea-bass-fillet' || r('sea bass') === 'sea-bass-fillet');
  const pots = p('4 medium waxy potatoes (600g), cut into 2mm thick slices');
  check('4 potatoes (600g) is 600 g of potato', pots.unit === 'g' && pots.quantity === 600 && r(pots.name) === 'potato-medium', JSON.stringify(pots));
  const each = p('2 chicken breasts (about 150g each)');
  check('"150g each" times two is 300 g', each.unit === 'g' && each.quantity === 300, JSON.stringify(each));
  const toms = p('7 plum tomatoes, cut into 5mm slices');
  check('7 plum tomatoes are fresh, not 7 tins', r(toms.name) === 'tomato-plum' && toms.unit === 'item');
  check('a tin of plum tomatoes is still a tin', r('tinned plum tomatoes') === 'chopped-tomatoes-tinned');
  check('green and black olives are olives', r(p('200g green and black olives, pitted').name) === 'olives-pitted');
  const whole = (ref.foods || ref).find((f) => f.slug === 'sea-bass-whole');
  const fillet = (ref.foods || ref).find((f) => f.slug === 'sea-bass-fillet');
  check('a whole fish counts half its weight as flesh', Math.abs(whole.protein_g - fillet.protein_g / 2) < 0.1 && /Half the weight/.test(whole.basis));
}

// ---- v6: a ready meal is one pack of a food, shared by who it serves ----
{
  const rm = await import(pathToFileURL(path.join(REPO, 'js/views/readyMeal.js')).href);
  check('pack size in grams', rm.packGrams({ amount: 400, unit: 'g' }) === 400 && rm.packGrams({ amount: 1.2, unit: 'kg' }) === 1200);
  check('a pack in ml has no weight to guess', rm.packGrams({ amount: 500, unit: 'ml' }) === null && rm.packGrams(null) === null);
  check('the pack size leaves the meal name', rm.mealName('Cook Lasagne (400 g)') === 'Cook Lasagne');
  const d = rm.readyDraft({ name: 'Cook Lasagne', foodName: 'Cook Lasagne (400 g)', kind: 'dinner', serves: 2 });
  check('a ready meal is one pack of its food', d.ingredients.length === 1 && d.ingredients[0].quantity === 1 && d.ingredients[0].unit === 'item' && d.ingredients[0].name === 'Cook Lasagne (400 g)');
  check('it serves who the pack serves', d.serves === 2 && d.kind === 'dinner');
  check('its one step says piping hot', d.steps.length === 1 && /piping hot/.test(d.steps[0].instruction));
  check('the draft passes the recipe rules', own.validateDraft(d).length === 0, JSON.stringify(own.validateDraft(d)));
}


// ---- v7: the macro audit (30 Nov 2026) --------------------------------------
// Each check is a line that used to count the wrong food or the wrong weight.
{
  const p = (line) => own.parseIngredientLine(line);
  const ref = JSON.parse(readFileSync(path.join(REPO, 'data/food_reference.json'), 'utf8'));
  const idx = own.buildNameIndex(ref.foods || ref, []);
  const r = (line) => own.resolveName(p(line).name, idx)?.entry.slug;
  // A tin of lentils was 400 g of DRY red lentils: 1,272 kcal instead of about 230.
  const lentils = p('1 tin lentils');
  check('a tin of lentils is tinned lentils, counted in tins', lentils.unit === 'item' && lentils.quantity === 1 && r('1 tin lentils') === 'lentils-tinned', JSON.stringify(lentils));
  check('a tinned name never lands on a dry food', own.resolveName('tinned red lentils', idx)?.entry.slug !== 'lentils-red-dry');
  // A tin of tuna was 400 g of tuna; a tin is 145 g, 102 g drained.
  check('a tin of tuna is one tin', p('1 tin tuna').unit === 'item' && r('1 tin tuna') === 'tuna-tinned-in-spring-water');
  check('"1 can tuna in brine" finds the tuna', r('1 can tuna in brine') === 'tuna-tinned-in-spring-water');
  // The weight on a tin of beans is not what is eaten once it is drained.
  const chick = p('400g tin chickpeas, drained and rinsed');
  check('a 400 g tin of chickpeas is one tin, so its drained weight counts', chick.unit === 'item' && chick.quantity === 1 && r('400g tin chickpeas, drained and rinsed') === 'chickpeas-tinned', JSON.stringify(chick));
  const two = p('2 x 400g tins kidney beans');
  check('"2 x 400g tins" is two tins', two.unit === 'item' && two.quantity === 2 && r('2 x 400g tins kidney beans') === 'kidney-beans-tinned', JSON.stringify(two));
  const toms = p('2 x 400g cans chopped tomatoes');
  check('"2 x 400g cans" of tomatoes is 800 g, eaten whole', toms.unit === 'g' && toms.quantity === 800 && r('2 x 400g cans chopped tomatoes') === 'chopped-tomatoes-tinned', JSON.stringify(toms));
  check('"2 x 125g balls mozzarella" is 250 g of mozzarella', p('2 x 125g balls mozzarella').quantity === 250 && r('2 x 125g balls mozzarella') === 'mozzarella');
  // "400g tin of plum tomatoes" matched FRESH plum tomatoes once "plum tomatoes" meant fresh.
  check('a tin of plum tomatoes is tinned', r('400g tin of plum tomatoes') === 'chopped-tomatoes-tinned' && r('2 tins plum tomatoes') === 'chopped-tomatoes-tinned');
  check('fresh plum tomatoes stay fresh', r('7 plum tomatoes, cut into 5mm slices') === 'tomato-plum');
  check('a tin of baked beans is still baked beans', r('1 tin baked beans') === 'baked-beans');
  check('a tin of coconut milk is the whole 400 g', p('1 tin coconut milk').quantity === 400 && r('1 tin coconut milk') === 'coconut-milk-tinned');
  // Cooks write "dried"; the food list says "dry".
  check('dried red lentils are the dry ones', r('250g dried red lentils') === 'lentils-red-dry');
  // "skin on, bone in" after a comma was cut away, and a boneless fillet matched.
  check('chicken thighs, skin on, bone in, are on the bone', r('6 chicken thighs, skin on, bone in') === 'chicken-thigh-bone-in');
  check('boneless thighs stay boneless', r('8 boneless skinless chicken thighs') === 'chicken-thigh-boneless');
  // Names that matched the wrong thing or nothing.
  check('a baguette is a baguette, not a 60 g roll', r('1 baguette') === 'baguette');
  check('a head of garlic is a bulb, not a clove', r('1 head of garlic') === 'garlic-bulb');
  check('rashers of back bacon are back bacon', r('6 rashers smoked back bacon') === 'bacon-rasher-back');
  check('nests of noodles have a weight', r('2 nests egg noodles') === 'egg-noodles-dry' && Number((ref.foods || ref).find((f) => f.slug === 'egg-noodles-dry').grams_per_item) > 0);
  for (const [line, slug] of [['1 tbsp tikka masala paste', 'curry-paste'], ['250g fusilli', 'penne-dry'], ['100g mature cheddar', 'cheddar-cheese'],
    ['500g stewing beef', 'beef-braising'], ['1 chicken stock cube', 'stock-cube'], ['3 tbsp mango chutney', 'mango-chutney'],
    ['1 tsp English mustard', 'mustard-english'], ['50g light brown soft sugar', 'sugar-soft-brown'], ['1 tbsp tomato puree', 'tomato-purée'],
    ['600g diced lamb', 'lamb-diced'], ['1.5kg leg of lamb', 'lamb-leg'], ['2 pheasants', 'pheasant-whole'], ['handful basil leaves', 'fresh-basil']]) {
    check(`"${line}" finds ${slug}`, r(line) === slug, r(line) || 'nothing');
  }
  // Measures with no number, and a bunch that is not herbs.
  check('a bunch of spring onions is about 100 g', p('1 bunch spring onions').unit === 'g' && p('1 bunch spring onions').quantity === 100);
  check('a thumb-sized piece of ginger is a knob', p('thumb-sized piece of ginger').unit === 'g' && p('thumb-sized piece of ginger').quantity === 15);
  check('"handful basil leaves" is a handful', p('handful basil leaves').unit === 'g' && p('handful basil leaves').quantity > 0);
}

console.log(`  ${checks} checks`);
if (failures.length) {
  for (const f of failures) console.log(`  ✗ ${f}`);
  process.exit(1);
}
console.log('  ✓ import: pages, captions, shares, hosts and the address guard all behave');
