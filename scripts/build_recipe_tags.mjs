// scripts/build_recipe_tags.mjs — 10 Dec 2026 v1
// v1: the tags behind Healthy meals, Bake & make, the card marks and the
//     new filters (Graeme, 10 Dec 2026).
//
// Writes data/recipe_tags.json: one entry per library recipe, keyed by slug.
// The recipe files are never touched, so this runs beside the 3-hourly
// detail rewrite without either one getting in the other's way.
//
// Run from the repo root:  node scripts/build_recipe_tags.mjs [--report]
//   --report   print how many recipes each collection has, and stop there
//
// ---- What each tag means ----
// cost    1 £ budget, 2 ££ everyday, 3 £££ special (the recipe's budget_tier).
// knives  1 kids can help, 2 steady, 3 tricky. Read from the method:
//         a skill technique or a long hands-on time makes it 3; hot fat,
//         searing or a long method makes it 2; otherwise 1.
// kcal, protein, fibre, carbs, fat
//         per serving, from the app's own recipeNutrition() and the food
//         list, the same figures the recipe page shows. Never typed in.
// high-protein  at least 20% of the energy from protein (the UK "high
//         protein" claim rule) and at least 15 g a serving.
// high-fibre    at least 3 g of fibre per 100 kcal (the UK "high fibre"
//         claim rule, per energy) and at least 5 g a serving.
// healthy-*     a breakfast, lunch, main or snack under its slot's ceiling
//         (450 / 550 / 650 / 250 kcal) that is high in protein or fibre.
// before-sport  400–750 kcal, over half the energy from carbohydrate and
//         under 30% from fat: fuel 2–3 hours before a match.
// after-sport   at least 25 g protein and 40 g carbohydrate: refuelling.
// bag-proof     a lunch-box food that stays whole in a school bag: no soup,
//         no loose leaves, nothing that melts, drips or must stay hot.
// Bake & make collections are read from the name, file and course.
//
// These are rules, not judgement calls, so they are the same every time
// and anyone can read why a recipe is where it is.

import { readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const REPO = process.env.GATE_REPO || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
globalThis.__HOME_OS_SUPABASE_STUB__ = globalThis.__HOME_OS_SUPABASE_STUB__ || {};
const REPORT = process.argv.includes('--report');

const read = async (rel) => JSON.parse(await readFile(path.join(REPO, rel), 'utf8'));
const { recipeNutrition } = await import(pathToFileURL(path.join(REPO, 'js/data/nutrition.js')).href);
const reference = await read('data/food_reference.json');
const bySlug = new Map(reference.foods.map((f) => [f.slug, f]));

const COST = { budget: 1, everyday: 2, special: 3 };

const TRICKY_TECH = new Set(['roux', 'blind-bake', 'whisk-egg-whites', 'knead', 'poach-egg', 'make-gravy', 'make-omelette']);
const HOT_TECH = new Set(['pan-fry-fish', 'pan-fry-chicken', 'cook-steak', 'stir-fry', 'brown-meat', 'brown-mince',
  'drain-safely', 'grill-safely', 'fry-egg', 'oven-chips', 'roast-potatoes', 'rest-meat', 'check-chicken', 'check-fish']);
const TRICKY_WORDS = /\b(deep[- ]fr|(make|making|cook) (a |the )?caramel|sugar thermometer|temper(ed|ing)? (the )?chocolate|soft-ball|laminat|souffl|choux|hot sugar)/i;
const HOT_WORDS = /\b(hot oil|sear|sizzl|spits?|shallow[- ]fr|flambé|blowtorch)/i;

export function knivesOf(r) {
  const steps = r.steps || [];
  const text = steps.map((s) => `${s.instruction || ''} ${s.how || ''}`).join(' ');
  const techs = new Set(steps.map((s) => s.technique).filter(Boolean));
  // Simmering and baking time is not skill, so only a technique, a word in
  // the method or a very long method makes a recipe tricky.
  if ([...techs].some((t) => TRICKY_TECH.has(t)) || TRICKY_WORDS.test(text) || steps.length > 20) return 3;
  if ([...techs].some((t) => HOT_TECH.has(t)) || HOT_WORDS.test(text) || (Number(r.prep_minutes) || 0) > 30 || steps.length > 12) return 2;
  return 1;
}

// 11 Dec 2026: the new-recipe runbook puts festive nibbles and traybakes in
// bake_make.json, named or noted as Christmas, Halloween, Bonfire Night or Easter.
const FESTIVE = /\b(christmas|festive|halloween|bonfire night|easter)\b/;
const NAME = (r) => `${r.name || ''}`.toLowerCase();
const BAKE = [
  ['protein-bars', (r, n) => /\bprotein\b.*\b(bar|bite|ball|square|flapjack)s?\b|\b(bar|bite|ball)s?\b.*\bprotein\b/.test(NAME(r)) || (/\b(oat|seed|nut|date)\b.*\b(bars?|squares?)\b/.test(NAME(r)) && n.protein_share >= 0.15)],
  ['cakes', (r, n, file) => (/\btraybake\b/.test(NAME(r)) ? (r.course === 'pudding' || file === 'bakes.json' || file === 'birthday.json' || file === 'bake_make.json') : true) && /\b(cake|cakes|loaf|bundt|traybake|brownies?|blondies?|muffins?|cupcakes?|sponge|drizzle|banana bread|gingerbread|torte|roulade|madeleines?|friands?|teabread|bakewell|victoria)\b/.test(NAME(r)) && !/\b(fish ?cakes?|crab|salmon|tuna|cod|haddock|prawn|potato|rice cakes?|pan ?cakes?|oatcakes?|spring onion|bubble|thai|lentil|bean|egg|feta|cheese|spinach|bacon|savoury|flapjacks?|truffles?)\b/.test(NAME(r))],
  ['flapjacks', (r) => /\bflapjacks?\b/.test(NAME(r))],
  ['festive-nibbles', (r, n, file) => (file === 'christmas.json' || file === 'halloween.json' || (file === 'bake_make.json' && FESTIVE.test(`${NAME(r)} ${r.method_note || ''}`.toLowerCase()))) && (/\b(bites?|nibbles?|canap|blinis?|pigs in blankets|mince pies?|mince pie stars|crostini|vol[- ]au[- ]vents?|devils on horseback|sausage rolls?|cheese straws?|chocolate truffles?|biscuits?|cookies?)\b/.test(NAME(r))) && !/\btruffle oil\b/.test(NAME(r)) && n.kcal < 300],
  // Chocolate truffles, not the fungus: truffle oil and truffle butter stay out.
  ['truffles', (r) => (/\btruffles?\b/.test(NAME(r)) && (r.course === 'pudding' || /\b(chocolate|ganache|brandy|rum|pudding|caramel|coconut|orange)\b/.test(NAME(r))) && !/\b(risotto|pasta|cacio|carpaccio|chicken|truffle butter|truffle oil|tartlets?|mushroom)\b/.test(NAME(r)))
    || /\b(energy balls?|bliss balls?|protein balls?|rocky road|chocolate bark|coconut ice|peppermint creams?|honeycomb|cinder toffee|turkish delight|marzipan fruits?)\b/.test(NAME(r)) || (/\bfudge\b/.test(NAME(r)) && !/\bcake\b/.test(NAME(r)))],
  ['savoury-nibbles', (r, n) => /\b(cheese straws?|sausage rolls?|oatcakes?|crackers?|nibbles?|spiced nuts?|nut mix|roasted chickpeas|crisps|bhajis?|pakoras?|arancini|samosas?|bites?|scones?|breadsticks?|grissini|popcorn|marinated olives)\b/.test(NAME(r)) && !/\b(chocolate|sweet(?! potato)|caramel|jam|fruit scones?|cherry|apricot|honey|date|protein|coconut|lemon)\b/.test(NAME(r)) && n.kcal < 400],
  ['lunch-boxes', (r, n, file) => file === 'grab_and_go.json' || (!/\bvictoria\b/.test(NAME(r)) && /\b(wraps?|pinwheels?|sandwich(es)?|pittas?|bagels?|rolls?|pasta (salad|pot)|frittatas?|muffins?|onigiri|rice balls?|sushi|crackers? box|bento|box|jar|pots?)\b/.test(NAME(r)) && (r.default_slot === 'lunch' || r.default_slot === 'snack' || file === 'nocook.json' || file === 'lunch.json'))],
  ['grazing-boards', (r) => /\b(board|platter|grazing|mezze|antipasti|ploughman)\b/.test(NAME(r))]
];

const NOT_BAG_PROOF = /\b(soup|broth|ice|ices|ice cream|lolly|smoothie|mousse|fool|trifle|jelly|cream|custard|yoghurt pots?|leaves|lettuce|little gem|cos|rocket|tomato sandwich|hot|chilli con|curry|stew|noodle soup|ramen)\b/;
const BAG_FOODS = /\b(wraps?|pinwheels?|sandwich(es)?|pittas?|bagels?|rolls?|pasta (salad|pot)|frittatas?|muffins?|flapjacks?|bars?|crackers?|onigiri|rice balls?|scones?|bites?|energy balls?|oatcakes?|tortillas?|quesadillas?|pots?|jars?|box|bento|sausage rolls?|cheese straws?|traybake|loaf|banana bread)\b/;

const SLOT_CEILING = { breakfast: 450, lunch: 550, main: 650, snack: 250 };

function healthySlot(r, file) {
  if (r.default_slot === 'drink' || r.course === 'pudding' || r.course === 'starter') return null;
  if (r.default_slot === 'breakfast' || file === 'breakfast.json') return 'breakfast';
  if (r.default_slot === 'lunch' || file === 'lunch.json') return 'lunch';
  if (r.default_slot === 'snack' || file === 'snacks.json') return 'snack';
  if (r.course === 'main' || r.default_slot === 'dinner') return 'main';
  return null;
}

const out = {};
const counts = {};
const bump = (k) => { counts[k] = (counts[k] || 0) + 1; };

const files = (await readdir(path.join(REPO, 'data', 'recipe_library')))
  .filter((n) => n.endsWith('.json') && n !== 'index.json').sort();

for (const file of files) {
  const doc = await read(`data/recipe_library/${file}`);
  for (const r of doc.recipes || []) {
    const part = Boolean(r.part_of); // a dish's sauce or batter on its own
    const ps = recipeNutrition(r, bySlug).perServing;
    const kcal = Math.round(ps.calories || 0);
    const n = {
      kcal,
      protein: Math.round((ps.protein_g || 0) * 10) / 10,
      fibre: Math.round((ps.fibre_g || 0) * 10) / 10,
      carbs: Math.round((ps.carbs_g || 0) * 10) / 10,
      fat: Math.round((ps.fat_g || 0) * 10) / 10
    };
    n.protein_share = kcal ? (n.protein * 4) / kcal : 0;
    const carbShare = kcal ? (n.carbs * 4) / kcal : 0;
    const fatShare = kcal ? (n.fat * 9) / kcal : 0;

    const flags = [];
    const isDrink = r.default_slot === 'drink';
    const highProtein = !isDrink && n.protein >= 15 && n.protein_share >= 0.2;
    const highFibre = !isDrink && n.fibre >= 5 && kcal > 0 && (n.fibre / kcal) * 100 >= 3;
    if (highProtein) flags.push('high-protein');
    if (highFibre) flags.push('high-fibre');

    const collections = [];
    if (!part) {
    const slot = healthySlot(r, file);
    if (slot && kcal > 0 && kcal <= SLOT_CEILING[slot] && (highProtein || highFibre)) collections.push(`healthy-${slot}`);
    for (const [key, test] of BAKE) if (!isDrink && test(r, n, file)) collections.push(key);
    }

    const name = NAME(r);
    if (collections.includes('lunch-boxes') || collections.includes('flapjacks') || collections.includes('protein-bars')) {
      if (BAG_FOODS.test(name) && !NOT_BAG_PROOF.test(name)) flags.push('bag-proof');
    }
    if (!part && !isDrink && r.course !== 'pudding' && kcal >= 400 && kcal <= 750 && carbShare > 0.5 && fatShare < 0.3) flags.push('before-sport');
    if (!part && !isDrink && r.course !== 'pudding' && n.protein >= 25 && n.carbs >= 40) flags.push('after-sport');

    const tag = {
      cost: COST[r.budget_tier] || 2,
      knives: knivesOf(r),
      prep: Number(r.prep_minutes) || 0,
      cook: Number(r.cook_minutes) || 0,
      kcal, protein: n.protein, fibre: n.fibre, carbs: n.carbs, fat: n.fat
    };
    if (collections.length) tag.collections = collections;
    if (flags.length) tag.flags = flags;
    out[r.slug] = tag;

    collections.forEach(bump);
    flags.forEach(bump);
    bump(`knives-${tag.knives}`);
  }
}

if (REPORT) {
  console.log(`${Object.keys(out).length} recipes`);
  for (const [k, v] of Object.entries(counts).sort()) console.log(`${k.padEnd(20)} ${v}`);
} else {
  const doc = {
    version: 1,
    built: new Date().toISOString().slice(0, 10),
    note: 'Built by scripts/build_recipe_tags.mjs from the recipe files and the food list. Do not edit by hand: run the script.',
    recipes: out
  };
  await writeFile(path.join(REPO, 'data', 'recipe_tags.json'), JSON.stringify(doc) + '\n');
  console.log(`data/recipe_tags.json: ${Object.keys(out).length} recipes`);
}
