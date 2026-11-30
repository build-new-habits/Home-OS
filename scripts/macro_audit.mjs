// scripts/macro_audit.mjs — 30 Nov 2026 v1
// v1: the macro audit. Every library recipe worked out with the app's own
// functions, every ingredient line the app ships or is tested with read and
// matched, and anything implausible listed for a person to check.
//
// Graeme, 29 Nov 2026: "We need to ensure all recipes have accurate macros."
// A whole sea bass came out at 1,202 kcal a serving because a whole fish
// matched a fillet and 7 plum tomatoes matched 7 tins.
//
// ---- What it is for ----
// A list to read, not a gate. A flag is a reason to open the recipe, not a
// verdict: a roast for eight really can be 900 kcal a serving. What it finds
// is fixed at the root (the food list in scripts/world_pantry.py, an alias,
// the parser or matcher, or a recipe's own amounts), never by special-casing
// one recipe in code. The classes it found are kept as gate checks in
// Tests/pantry.mjs and Tests/import.mjs.
//
// Run from the repo root:  node scripts/macro_audit.mjs [--json out.json] [--all]
//   --all   print every flag, not only the first 40 of each class
//
// Nothing here touches the network or a database. Graeme's own recipes live
// in Supabase behind row-level security and are not read; they are re-matched
// on his phone once per REFERENCE_VERSION (js/data/nutritionRepair.js).

import { readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const REPO = process.env.GATE_REPO || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// ownRecipe.js imports the Supabase client; nothing here calls it.
globalThis.__HOME_OS_SUPABASE_STUB__ = globalThis.__HOME_OS_SUPABASE_STUB__ || {};

const args = process.argv.slice(2);
const SHOW_ALL = args.includes('--all');
const JSON_OUT = args.includes('--json') ? args[args.indexOf('--json') + 1] : null;

const read = async (rel) => JSON.parse(await readFile(path.join(REPO, rel), 'utf8'));
const mod = (rel) => import(pathToFileURL(path.join(REPO, rel)).href);

const reference = await read('data/food_reference.json');
const bySlug = new Map(reference.foods.map((f) => [f.slug, f]));
const { recipeNutrition } = await mod('js/data/nutrition.js');
const { toGrams } = await mod('js/data/meals.js');
const own = await mod('js/data/ownRecipe.js');

// ---- Thresholds (from the brief) -------------------------------------------
export const LIMITS = Object.freeze({
  maxKcal: 1000,     // a serving over this is worth a look
  minMainKcal: 120,  // a main under this is worth a look
  maxProtein: 70,    // g a serving
  maxShare: 0.5,     // one ingredient over half a serving's energy
  maxItemGrams: 1000 // a count that comes to more than 1 kg
});

// Foods whose name says they are cooked/dry/tinned, for the confusion checks.
const DRY = /\b(dry|dried|uncooked)\b/i;
const COOKED = /\b(cooked|boiled|steamed)\b/i;
const STARCH = /\b(rice|pasta|spaghetti|penne|macaroni|noodles?|lentils?|beans?|chickpeas?|couscous|quinoa|bulgur|barley|orzo|fusilli|tagliatelle|linguine|lasagne)\b/i;
const TIN = /\b(tin|tinned|canned|can)\b/i;

const flags = [];
function flag(kind, where, detail) { flags.push({ kind, where, detail }); }

// ---- A. Every library recipe ------------------------------------------------
const libDir = path.join(REPO, 'data', 'recipe_library');
const results = [];
for (const file of (await readdir(libDir)).filter((n) => n.endsWith('.json') && n !== 'index.json').sort()) {
  const doc = JSON.parse(await readFile(path.join(libDir, file), 'utf8'));
  for (const r of doc.recipes || []) {
    const where = `${file}:${r.slug}`;
    const serves = Number(r.default_serves) > 0 ? Number(r.default_serves) : 1;
    const n = recipeNutrition(r, bySlug);
    const ps = n.perServing;
    const isDrink = r.default_slot === 'drink';
    const isMain = r.course === 'main' || (!r.course && r.default_slot === 'dinner');
    results.push({ where, name: r.name, serves, course: r.course || r.default_slot, ...ps });

    for (const ing of r.ingredients || []) {
      const f = bySlug.get(ing.ref);
      if (!f) { flag('unknown', where, `${ing.ref} is not in the food list`); continue; }
      const g = toGrams(ing.quantity, ing.unit === 'tsp' || ing.unit === 'tbsp' ? 'ml' : ing.unit, f);
      if (g.grams === null) flag('no-grams', where, `${ing.quantity} ${ing.unit} ${ing.ref}: ${g.reason}`);
    }
    const incomplete = Object.entries(n.complete).filter(([, v]) => !v).map(([k]) => k);
    if (incomplete.length) flag('incomplete', where, `${incomplete.join(', ')} (${n.incompleteNames.join(', ')})`);

    if (ps.calories > LIMITS.maxKcal) flag('kcal-high', where, `${Math.round(ps.calories)} kcal a serving, serves ${serves}`);
    if (isMain && !isDrink && ps.calories < LIMITS.minMainKcal) flag('kcal-low-main', where, `${Math.round(ps.calories)} kcal a serving, serves ${serves}`);
    if (ps.protein_g > LIMITS.maxProtein) flag('protein-high', where, `${ps.protein_g} g protein a serving, serves ${serves}`);

    // Each ingredient's share of the energy, and its grams.
    const total = n.totals.calories;
    for (const ing of r.ingredients || []) {
      const f = bySlug.get(ing.ref);
      if (!f) continue;
      const unit = ing.unit === 'tsp' ? 'ml' : ing.unit === 'tbsp' ? 'ml' : ing.unit;
      const qty = ing.unit === 'tsp' ? ing.quantity * 5 : ing.unit === 'tbsp' ? ing.quantity * 15 : ing.quantity;
      const g = toGrams(qty, unit, f).grams;
      if (g === null) continue;
      const kcal = (g / 100) * (f.calories_per_100g || 0);
      const perServingG = g / serves;
      if (total > 0 && kcal / total > LIMITS.maxShare && (r.ingredients || []).length > 2 && ps.calories > 500) {
        flag('one-ingredient', where, `${ing.quantity} ${ing.unit} ${ing.ref} = ${Math.round(kcal / total * 100)}% of the energy (${Math.round(ps.calories)} kcal a serving)`);
      }
      if (ing.unit === 'item' && g > LIMITS.maxItemGrams) flag('item-over-1kg', where, `${ing.quantity} × ${ing.ref} (${f.grams_per_item} g each) = ${Math.round(g)} g`);
      const words = `${f.slug} ${f.name}`;
      if (ing.unit === 'item' && TIN.test(words) && ing.quantity >= 3) flag('tin-vs-fresh', where, `${ing.quantity} tins of ${f.name} (${Math.round(g)} g)`);
      if (/\bfillet\b/i.test(words) && ing.unit === 'g' && perServingG > 300) flag('whole-vs-fillet', where, `${Math.round(perServingG)} g of ${f.name} a serving`);
      if (/\bwhole\b/i.test(words) && /\b(fish|bass|bream|trout|mackerel|salmon|snapper)\b/i.test(words) && perServingG < 150) flag('whole-vs-fillet', where, `${Math.round(perServingG)} g of whole ${f.name} a serving is little flesh`);
      if (STARCH.test(words) && DRY.test(words) && perServingG > 150 && !isDrink) flag('dry-vs-cooked', where, `${Math.round(perServingG)} g dry ${f.name} a serving`);
      if (STARCH.test(words) && COOKED.test(words) && perServingG < 40 && !/\bsalad|side\b/i.test(r.name)) flag('dry-vs-cooked', where, `${Math.round(perServingG)} g cooked ${f.name} a serving (dry weight written as cooked?)`);
      if (STARCH.test(words) && !DRY.test(words) && !COOKED.test(words) && !TIN.test(words) && perServingG > 60 && (f.calories_per_100g || 0) > 300) {
        flag('dry-vs-cooked', where, `${Math.round(perServingG)} g of ${f.name} at ${f.calories_per_100g} kcal/100 g a serving`);
      }
    }
  }
}

// ---- B. Every ingredient line ------------------------------------------------
// Lines the app is tested with or ships: the gate lists, the import fixtures,
// and every library food written the way a cook would ("200 g <name>",
// "<alias>"), so a name in the food list that fails to find itself shows up.
async function linesFrom(rel, pattern) {
  const text = await readFile(path.join(REPO, rel), 'utf8');
  const out = [];
  for (const m of text.matchAll(pattern)) out.push(m[1]);
  return out;
}
const pantryText = await readFile(path.join(REPO, 'Tests/pantry.mjs'), 'utf8');
const linesBlock = pantryText.slice(pantryText.indexOf('const LINES = ['), pantryText.indexOf('];', pantryText.indexOf('const LINES = [')));
const pantryLines = [...linesBlock.matchAll(/(['"])((?:\\.|(?!\1).)*)\1/g)].map((m) => m[2].replace(/\\'/g, "'"));
const fixtureLines = [];
const fxDir = path.join(REPO, 'Tests/fixtures/import');
for (const f of (await readdir(fxDir)).filter((n) => n.endsWith('.json'))) {
  const doc = JSON.parse(await readFile(path.join(fxDir, f), 'utf8'));
  const walk = (o) => {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o.ingredients)) for (const x of o.ingredients) if (typeof x === 'string') fixtureLines.push(x);
    if (Array.isArray(o.recipeIngredient)) for (const x of o.recipeIngredient) if (typeof x === 'string') fixtureLines.push(x);
    for (const v of Object.values(o)) walk(v);
  };
  walk(doc);
}
// Lines as UK recipes write them, beyond the ones the gates use: the
// commonest ingredients in the forms sites and cookbooks print them.
const PROBE = [
  "500g beef mince",
  "500g lean beef mince",
  "2 onions, chopped",
  "1 red onion, sliced",
  "3 garlic cloves",
  "2 carrots",
  "2 celery sticks",
  "1 red pepper, deseeded and sliced",
  "1 green pepper",
  "1 courgette",
  "1 aubergine",
  "200g mushrooms, sliced",
  "250g chestnut mushrooms",
  "100g baby spinach",
  "1 head broccoli",
  "1 cauliflower",
  "1 butternut squash",
  "2 sweet potatoes",
  "1kg potatoes",
  "750g floury potatoes, such as Maris Piper",
  "500g new potatoes",
  "2 leeks",
  "1 bunch spring onions",
  "1 cucumber",
  "2 tomatoes",
  "250g cherry tomatoes",
  "1 avocado",
  "2 lemons",
  "1 lime, juiced",
  "thumb-sized piece of ginger",
  "1 red chilli",
  "20g fresh coriander",
  "small bunch flat-leaf parsley",
  "handful basil leaves",
  "2 tbsp vegetable oil",
  "1 tbsp sunflower oil",
  "2 tbsp extra virgin olive oil",
  "25g butter",
  "50g unsalted butter",
  "150ml double cream",
  "200ml single cream",
  "300ml semi-skimmed milk",
  "500ml whole milk",
  "150g Greek yoghurt",
  "100g natural yoghurt",
  "200g crème fraîche",
  "2 large eggs",
  "4 medium eggs",
  "3 egg yolks",
  "200g plain flour",
  "225g self-raising flour",
  "500g strong white bread flour",
  "100g caster sugar",
  "50g light brown soft sugar",
  "100g icing sugar",
  "1 tsp baking powder",
  "1/2 tsp bicarbonate of soda",
  "100g dark chocolate",
  "50g cocoa powder",
  "1 tsp vanilla extract",
  "300g basmati rice",
  "250g long grain rice",
  "200g arborio rice",
  "300g spaghetti",
  "400g penne",
  "250g fusilli",
  "300g dried egg noodles",
  "2 nests egg noodles",
  "200g couscous",
  "150g quinoa",
  "200g red lentils",
  "100g green lentils",
  "400g can chickpeas",
  "2 x 400g cans chopped tomatoes",
  "400g tin chopped tomatoes",
  "500g passata",
  "2 tbsp tomato purée",
  "1 tbsp tomato puree",
  "600ml chicken stock",
  "1 litre vegetable stock",
  "1 chicken stock cube",
  "1 beef stock cube",
  "2 tbsp soy sauce",
  "1 tbsp Worcestershire sauce",
  "1 tbsp honey",
  "2 tbsp maple syrup",
  "1 tbsp Dijon mustard",
  "1 tsp English mustard",
  "2 tbsp mayonnaise",
  "1 tbsp red wine vinegar",
  "2 tbsp balsamic vinegar",
  "150ml red wine",
  "100ml white wine",
  "4 chicken breasts",
  "6 chicken thighs, skin on, bone in",
  "8 boneless skinless chicken thighs",
  "500g diced chicken breast",
  "1 whole chicken, about 1.5kg",
  "400g salmon fillets",
  "4 salmon fillets",
  "2 cod fillets",
  "300g raw king prawns",
  "200g cooked prawns",
  "8 pork sausages",
  "6 rashers smoked back bacon",
  "200g smoked streaky bacon",
  "150g chorizo, sliced",
  "100g pancetta cubes",
  "500g pork mince",
  "4 pork chops",
  "1kg pork shoulder",
  "600g diced lamb",
  "1.5kg leg of lamb",
  "4 lamb shanks",
  "2 sirloin steaks",
  "500g stewing beef",
  "800g braising steak",
  "200g halloumi",
  "150g feta",
  "125g mozzarella",
  "50g parmesan, grated",
  "200g cheddar, grated",
  "100g mature cheddar",
  "200g firm tofu",
  "2 tsp ground cumin",
  "1 tsp ground coriander",
  "1 tsp turmeric",
  "2 tsp paprika",
  "1 tsp chilli flakes",
  "1 tsp dried oregano",
  "2 tsp dried thyme",
  "1 cinnamon stick",
  "1 tsp ground cinnamon",
  "salt and freshly ground black pepper",
  "1 tbsp curry powder",
  "3 tbsp mango chutney",
  "1 tbsp sesame seeds",
  "50g pine nuts",
  "100g cashews",
  "50g flaked almonds",
  "100g walnuts",
  "1 tbsp cornflour",
  "4 tortilla wraps",
  "4 burger buns",
  "1 baguette",
  "4 slices bread",
  "200g frozen peas",
  "150g sweetcorn",
  "100g green beans",
  "100g sugar snap peas",
  "200g pak choi",
  "1 head of garlic",
  "2 shallots",
  "1 star anise",
  "2 bay leaves",
  "400ml coconut milk",
  "1 tin coconut milk",
  "2 tbsp peanut butter",
  "100g raisins",
  "2 apples",
  "3 bananas",
  "150g blueberries",
  "200g strawberries",
  "1 orange, zested and juiced",
  "320g ready-rolled puff pastry",
  "500g shortcrust pastry",
  "1 pack filo pastry",
  "300ml hot chicken stock",
  "1 x 400g tin black beans, drained and rinsed",
  "2 x 400g tins kidney beans",
  "1 can tuna in brine",
];

// Recipe pages in the import fixtures (schema.org recipeIngredient).
for (const f of (await readdir(fxDir)).filter((n) => n.endsWith('.html'))) {
  const html = await readFile(path.join(fxDir, f), 'utf8');
  for (const m of html.matchAll(/"recipeIngredient":\s*(\[[^\]]*\])/g)) {
    try { for (const x of JSON.parse(m[1])) if (typeof x === 'string') fixtureLines.push(x); } catch { /* a broken page is the point of one fixture */ }
  }
}
const testLines = [
  ...await linesFrom('Tests/import.mjs', /p\('([^']+)'\)/g),
  ...await linesFrom('Tests/nutrition.mjs', /p\('([^']+)'\)/g)
];
const index = own.buildNameIndex(reference.foods, []);
const FIVE = ['calories_per_100g', 'protein_g', 'fat_g', 'carbs_g', 'fibre_g'];
const lineReport = { checked: 0, unmatched: [], wrongFood: [], noGrams: [] };

// "Words say a different food": the matched food's name or aliases share no
// main word with the line. Crude on purpose; each hit is read by a person.
const STOP = new Set(['g', 'ml', 'kg', 'tsp', 'tbsp', 'item', 'fresh', 'medium', 'large', 'small', 'raw', 'whole']);
function sharesAWord(name, food) {
  const words = (s) => String(s).toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w))
    .map((w) => w.replace(/(es|s)$/, ''));
  const mine = new Set(words(name));
  const theirs = words([food.name, food.slug.replace(/-/g, ' '), ...(food.aliases || [])].join(' '));
  return theirs.some((w) => mine.has(w));
}
function checkLine(line, source) {
  lineReport.checked += 1;
  const p = own.parseIngredientLine(line);
  if (!p || !p.name) return;
  const hit = own.resolveName(p.name, index);
  const entry = hit && hit.entry;
  if (!entry || !FIVE.every((k) => typeof entry[k] === 'number')) {
    if (!/^(salt|pepper|water|ice|salt and pepper|black pepper)\b/i.test(p.name)) lineReport.unmatched.push({ line, source, read: p.name });
    return;
  }
  if (!sharesAWord(p.name, entry)) lineReport.wrongFood.push({ line, source, read: p.name, food: entry.slug });
  const q = Number(p.quantity);
  if (q > 0) {
    const ok = p.unit === 'g'
      || (['ml', 'tsp', 'tbsp'].includes(p.unit) && Number(entry.grams_per_ml) > 0)
      || (p.unit === 'item' && Number(entry.grams_per_item) > 0);
    if (!ok) lineReport.noGrams.push({ line, source, read: `${p.quantity} ${p.unit} ${p.name}`, food: entry.slug });
  }
}
for (const l of pantryLines) checkLine(l, 'Tests/pantry.mjs');
for (const l of fixtureLines) checkLine(l, 'Tests/fixtures/import');
for (const l of testLines) checkLine(l, 'Tests/import.mjs, Tests/nutrition.mjs');
for (const l of PROBE) checkLine(l, 'common lines (scripts/macro_audit.mjs)');

// Every food and alias finds itself.
const selfMiss = [];
for (const f of reference.foods) {
  for (const name of [f.name, ...(f.aliases || [])]) {
    const hit = own.resolveName(name, index);
    if (!hit || hit.entry.slug !== f.slug) selfMiss.push({ name, want: f.slug, got: hit ? hit.entry.slug : null });
    // Written with an amount, as a cook would.
    const p = own.parseIngredientLine(`200g ${name}`);
    const viaLine = p && own.resolveName(p.name, index);
    if (!viaLine || viaLine.entry.slug !== f.slug) selfMiss.push({ name: `200g ${name}`, want: f.slug, got: viaLine ? viaLine.entry.slug : null });
  }
}

// ---- Report --------------------------------------------------------------------
const byKind = new Map();
for (const fl of flags) { if (!byKind.has(fl.kind)) byKind.set(fl.kind, []); byKind.get(fl.kind).push(fl); }
console.log(`Macro audit — ${results.length} library recipes, ${reference.foods.length} foods (reference v${reference.version})`);
for (const [kind, list] of byKind) {
  console.log(`\n## ${kind}: ${list.length}`);
  if (kind === 'item-over-1kg' && !SHOW_ALL) {
    // Mostly potatoes for a crowd; grouped by food so the odd one stands out.
    const byFood = new Map();
    for (const fl of list) { const food = fl.detail.split(' ')[2]; byFood.set(food, (byFood.get(food) || 0) + 1); }
    for (const [food, n] of [...byFood].sort((a, b) => b[1] - a[1])) console.log(`  ${food}: ${n} recipe${n === 1 ? '' : 's'}`);
    continue;
  }
  for (const fl of (SHOW_ALL ? list : list.slice(0, 40))) console.log(`  ${fl.where} — ${fl.detail}`);
}
console.log(`\n## Ingredient lines: ${lineReport.checked} checked`);
console.log(`  unmatched: ${lineReport.unmatched.length}`);
for (const x of lineReport.unmatched) console.log(`    "${x.line}" read as "${x.read}" (${x.source})`);
console.log(`  a different food than the words say: ${lineReport.wrongFood.length}`);
for (const x of lineReport.wrongFood) console.log(`    "${x.line}" → ${x.food} (${x.source})`);
console.log(`  amount lost (no way to grams): ${lineReport.noGrams.length}`);
for (const x of lineReport.noGrams) console.log(`    "${x.line}" → ${x.food}, ${x.read}`);
console.log(`\n## Food names that do not find their own food: ${selfMiss.length}`);
for (const x of (SHOW_ALL ? selfMiss : selfMiss.slice(0, 60))) console.log(`    "${x.name}" → ${x.got} (should be ${x.want})`);

const worst = [...results].sort((a, b) => b.calories - a.calories).slice(0, 15);
console.log('\n## Highest energy a serving');
for (const r of worst) console.log(`  ${Math.round(r.calories)} kcal, ${r.protein_g} g protein — ${r.where} (serves ${r.serves})`);

if (JSON_OUT) await writeFile(JSON_OUT, JSON.stringify({ results, flags, lineReport, selfMiss }, null, 1));
