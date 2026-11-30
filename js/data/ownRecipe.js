// js/data/ownRecipe.js — 30 Nov 2026 v9
// v9 (the macro audit): a tin is read as a tin. "1 tin lentils" was 400 g of
// DRY red lentils (1,272 kcal); "1 tin tuna" was 400 g of tuna (a tin is
// 145 g, 102 g drained); "400g tin of plum tomatoes" was fresh tomatoes; and
// "2 x 400g tins chickpeas" matched nothing. Now the name says "tinned", a
// food you drain (beans, chickpeas, lentils, tuna, sweetcorn) is counted in
// tins so its drained weight is used, and "2 x 400g" is read.
// v7: parseIngredientLine keeps the measure a cook wrote. "2 heaped tbsp
// paste" is 2 tbsp (was 2 items of "heaped tbsp paste"); "2 cloves garlic"
// is "garlic cloves" and "1 head cauliflower" "cauliflower head", so they
// match the foods that know their own count word; "500g carton passata" is
// passata; "paneer cut into cubes" puts the cutting after a comma so the
// food still matches. foodFor is exported for data/recipeRepair.js.
// Graeme, 29 Nov 2026: "1/4 of what?"
// v8: a weight in brackets is used ("4 potatoes (600g)" is 600 g).
// v6: resolveName finds "large onion" as "Onion, large" and "garlic cloves,
// finely chopped" as a garlic clove (data/ingredientMatch.js); a food matched
// in the offline tables saves its figures, source 'reference'.
// v5: an imported recipe (data/recipeImport.js) saves where it came from:
// meals.source (the site's name), source_url (migration 027), prep and cook minutes.
// v4: ingredient rows send display_text and sort_order (schema revision 26); every food is read.
// v3: draftToRecipe carries course, tip, swaps and step notes, so a recipe
// kept on the phone (data/localRecipes.js) shows in full.
// v2: a recipe has a course (starter, main, pudding), stored once migration
// 026 adds meals.course; saving works the same before it.
// Kitchen rebuild. "Make my own recipe": the whole recipe written in one
// place, then saved as one of your meals.
//
// ---- Why a draft ----
// The old way was a name, a serving count and a kind of meal, then into the
// meal's sheet to add ingredients one at a time and steps one at a time,
// each a round trip to the database. Writing a recipe that way felt like
// filling in a form about a recipe. Here the recipe is a plain object (a
// "draft") in the same shape as a library recipe until you press Save, so
// the page can show its nutrition and what you have WHILE you write it,
// and nothing half-written ever reaches the database.
//
// ---- Saving an edit without losing anything ----
// New ingredient and step rows are written first, and the old rows are
// removed only once every new one is in. If the connection drops halfway,
// the meal has its old rows plus some new ones: untidy, never empty.
// Nothing references a meal_ingredients or meal_steps row by id
// (schema.md), so replacing them loses nothing.
//
// ---- Swaps ----
// A swap is an alternative ingredient: "use tofu instead of chicken". It is
// stored the way the meal sheet has always stored alternatives: the main
// ingredient and its swaps share an option_group, and only the chosen one
// (is_selected) reaches the shopping list and the nutrition.

import { supabase } from '../supabaseClient.js';
import { referencePatch } from './foodReference.js';
import { toStorage, ENTRY_UNITS } from '../lib/units.js';
import { COURSES, isMissingColumnError } from './courses.js';
import { ingredientLine } from '../lib/units.js';
import { readAll } from '../lib/readAll.js';
import { candidateKeys, sortedKey, cleanName, fromATin, isDryFood } from './ingredientMatch.js';
import { measureWord, toMetric } from '../lib/kitchenMeasures.js';

let courseColumn = null; // meals.course: null = not known yet (migration 026)
let sourceUrlColumn = null; // meals.source_url: null = not known yet (migration 027)

export const DIET_TAGS = [
  { value: 'vegetarian', label: 'Vegetarian' },
  { value: 'vegan', label: 'Vegan' },
  { value: 'gluten_free', label: 'Gluten free' },
  { value: 'dairy_free', label: 'Dairy free' }
];

export const KINDS = [
  { value: 'breakfast', label: 'Breakfast' },
  { value: 'lunch', label: 'Lunch' },
  { value: 'dinner', label: 'Dinner' },
  { value: 'snack', label: 'Snack' },
  { value: 'drink', label: 'Drink' }
];

export const MAX_NOTE = 200;
export const MAX_STEP = 300;

let keySeq = 0;
/** A key for a row while it is being edited. Never stored. */
function nextKey() { keySeq += 1; return `k${keySeq}`; }

export function normalise(value) {
  return String(value || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

export function emptyDraft() {
  return {
    mealId: null,
    name: '',
    kind: 'dinner',
    course: 'main',
    serves: 4,
    tags: [],
    note: '',
    ingredients: [newIngredient()],
    steps: [newStep()]
  };
}

export function newIngredient(partial = {}) {
  return { key: nextKey(), name: '', quantity: '', unit: 'g', swaps: [], ...partial };
}

export function newSwap(partial = {}) {
  return { key: nextKey(), name: '', quantity: '', unit: 'g', label: '', ...partial };
}

export function newStep(partial = {}) {
  return { key: nextKey(), instruction: '', minutes: '', ...partial };
}

// ---- Reading pasted text ------------------------------------------------

const UNIT_WORDS = [
  [/^(g|gr|gram|grams|gramme|grammes)$/i, 'g', 1],
  [/^(kg|kilo|kilos|kilogram|kilograms)$/i, 'g', 1000],
  [/^(ml|millilitre|millilitres|milliliter|milliliters)$/i, 'ml', 1],
  [/^(l|litre|litres|liter|liters)$/i, 'ml', 1000],
  [/^(tsp|teaspoon|teaspoons)$/i, 'tsp', 1],
  [/^(tbsp|tbs|tablespoon|tablespoons)$/i, 'tbsp', 1]
];

const FRACTIONS = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 };

function readNumber(text) {
  const t = String(text).trim();
  if (FRACTIONS[t] !== undefined) return FRACTIONS[t];
  const mixed = t.match(/^(\d+)\s*([½¼¾⅓⅔])$/);
  if (mixed) return Number(mixed[1]) + FRACTIONS[mixed[2]];
  const slash = t.match(/^(\d+)\/(\d+)$/);
  if (slash && Number(slash[2]) > 0) return Number(slash[1]) / Number(slash[2]);
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/**
 * One line of a pasted ingredient list, as a cook writes it.
 *   "200g rice"            → 200 g rice
 *   "2 tbsp olive oil"     → 2 tbsp olive oil
 *   "1.5 kg potatoes"      → 1500 g potatoes
 *   "3 eggs"               → 3 item eggs
 *   "- a pinch of salt"    → salt, no amount
 * Bullets and numbering at the start are dropped. Never throws.
 */
const SIZE_WORDS = /^(small|large|big|generous|good|heaped|level|rounded)$/i;

/**
 * v6: a kitchen measure ("cup", "handful", "oz", "tin") becomes grams or ml
 * (lib/kitchenMeasures.js). `converted` keeps what the recipe said, so a
 * screen can show "1 cup → 125 g". Null when the word is not a measure.
 */
function measured(amount, word, rest) {
  // v9: "1 tin chickpeas", "a can of tuna": tins have their own rule.
  if (measureWord(word) === 'tin') {
    const tin = tinLine(amount, null, 'g', String(rest || '').replace(/^of\s+/i, ''), word);
    if (tin) return tin;
  }
  let w = word;
  let tail = String(rest || '').trim();
  // "1 small bunch coriander": the size belongs to the measure.
  if (SIZE_WORDS.test(w || '')) {
    const next = tail.match(/^(\S+)\s+(?:of\s+)?(.+)$/);
    if (next && measureWord(next[1])) { w = next[1]; tail = next[2]; } else return null;
  }
  // "8 fl oz milk"
  if (/^fl$/i.test(w || '') && /^oz\.?\s/i.test(tail)) { w = 'floz'; tail = tail.replace(/^oz\.?\s+/i, ''); }
  const canon = measureWord(w);
  if (!canon) return null;
  const name = tail.replace(/^of\s+/i, '').trim();
  if (!name) return null;
  const metric = toMetric(amount, canon, name);
  // v9: whatever a tin holds, the name says it came from a tin.
  const named = canon === 'tin' ? tinnedName(name) : name;
  if (!metric) return { quantity: Number(amount) > 0 ? Number(amount) : '', unit: 'item', name: named, converted: '' };
  return { quantity: metric.quantity, unit: metric.unit, name: named, converted: metric.converted };
}

// ---- v9: tins ---------------------------------------------------------------
// The weight on a tin is the whole contents. Beans, chickpeas, lentils, tuna
// and sweetcorn are drained first and their figures are for the drained food,
// so they are counted in tins and the food's own tin weight (its drained
// weight) is used. Tomatoes, coconut milk and soup are eaten whole, so the
// weight on the tin is right.
const DRAINED = /\b(beans?|chickpeas?|lentils?|tuna|sweetcorn|sardines?|peas|artichokes?|jackfruit|pulses|cannellini|borlotti|haricot|pinto|flageolet)\b/i;
const TIN_WORD = /^(tins?|cans?)\s+(?:of\s+)?/i;

/** "plum tomatoes" from a tin is "tinned plum tomatoes". */
function tinnedName(name) {
  const n = String(name || '').trim();
  return /\b(tinned|canned)\b/i.test(n) ? n : `tinned ${n}`;
}

/**
 * A line that counts tins. `weight` is the weight one tin says, or null.
 * @returns the parsed line, or null to fall back to the general measures.
 */
function tinLine(count, weight, unit, name, said) {
  const n = Number(count) > 0 ? Number(count) : 1;
  const what = String(name || '').trim();
  if (!what) return null;
  const tinned = tidyName(tinnedName(what));
  const words = `${n} ${n === 1 ? 'tin' : 'tins'}`;
  const converted = weight ? `${n === 1 ? '' : `${n} x `}${weight} ${unit} ${n === 1 ? 'tin' : 'tins'}`.trim() : words;
  if (DRAINED.test(what)) return { quantity: n, unit: 'item', name: tinned, converted };
  if (weight) return { quantity: Math.round(n * weight * 100) / 100, unit, name: tinned, converted };
  return null;
}

/** "2 x 400g tins chickpeas", "4 x 125g balls mozzarella", "2 x 400g chopped tomatoes". */
const TIMES_WEIGHT = /^(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*(g|kg|ml|l)\.?\s+(.+)$/i;
function timesWeight(text) {
  const m = String(text).match(TIMES_WEIGHT);
  if (!m) return null;
  const count = Number(m[1]);
  const per = m[3].toLowerCase();
  const unit = per === 'kg' || per === 'g' ? 'g' : 'ml';
  const weight = Number(m[2]) * (per === 'kg' || per === 'l' ? 1000 : 1);
  const rest = m[4].trim();
  if (TIN_WORD.test(rest)) {
    const tin = tinLine(count, weight, unit, rest.replace(TIN_WORD, ''), 'tin');
    if (tin) return tin;
  }
  return { quantity: Math.round(count * weight * 100) / 100, unit, name: tidyName(rest, unit), converted: `${m[1]} x ${m[2]}${m[3]}` };
}

export function parseIngredientLine(line) {
  const out = parseLine(line);
  return out ? withBracketWeight(out, line) : out;
}

/**
 * v8: "4 medium waxy potatoes (600g)", "1 large whole sea bass (1.5-2kg, net
 * weight)", "2 chicken breasts (about 150g each)": the recipe has told us
 * the weight, so use it rather than guessing from a count. A range is its
 * middle. "each" multiplies by the count. Only for counted items.
 * Graeme, 29 Nov 2026: a whole sea bass came out at 1,202 kcal.
 */
const BRACKET_WEIGHT = /\(\s*(?:about|approx\.?|roughly|around|c\.)?\s*(\d+(?:\.\d+)?)\s*(?:[-–]|to)?\s*(\d+(?:\.\d+)?)?\s*(kg|g)\b([^)]*)\)/i;
function withBracketWeight(out, line) {
  if (out.unit !== 'item' || out.quantity === '') return out;
  // v9: "1 tin chickpeas (400g)": the tin's drained weight is the food's own.
  if (/^tinned\b/i.test(out.name) && /\b(tins?|cans?)\b/i.test(String(line || ''))) return out;
  const m = String(line || '').match(BRACKET_WEIGHT);
  if (!m) return out;
  const low = Number(m[1]);
  const high = m[2] ? Number(m[2]) : low;
  const per = m[3].toLowerCase() === 'kg' ? 1000 : 1;
  let grams = ((low + high) / 2) * per;
  if (/\beach\b/i.test(m[4])) grams *= Number(out.quantity) || 1;
  if (!(grams > 0)) return out;
  const name = out.name.replace(BRACKET_WEIGHT, '').replace(/\s+,/g, ',').replace(/\s{2,}/g, ' ').replace(/^,\s*|,\s*$/g, '').trim();
  return { quantity: Math.round(grams), unit: 'g', name: name || out.name, converted: `${String(line).trim().split('(')[0].trim()} (${m[0].slice(1, -1).trim()})` };
}

function parseLine(line) {
  let text = String(line || '').replace(/^\s*([-*•·]|\d+[.)])\s+/, '').trim();
  if (!text) return null;
  // v9: "thumb-sized piece of ginger" is a knob of ginger (about 15 g).
  text = text.replace(/^(a\s+)?thumb[- ]sized\s+(piece|knob|chunk)\b/i, 'a knob');
  const times = timesWeight(text);
  if (times) return times;
  // v6: "a handful of basil", "a small knob of butter", "one cup of milk"
  const worded = text.match(/^(a|an|one)\s+(\S+)\s+(.+)$/i);
  if (worded) {
    const hit = measured(1, worded[2], worded[3]);
    if (hit) return hit;
  }
  // v7: "small bunch coriander", "large handful spinach": no number, one measure.
  const sized = text.match(/^(small|large|big|generous|good)\s+(\S+\s+.+)$/i);
  if (sized) {
    const hit = measured(1, sized[1], sized[2]);
    if (hit) return { ...hit, name: tidyName(hit.name) };
  }
  const m = text.match(/^((?:\d+(?:\.\d+)?)?\s*[½¼¾⅓⅔]|\d+\/\d+|\d+(?:\.\d+)?)\s*([a-zA-Z]+)?\.?\s+(?:of\s+)?(.+)$/);
  if (!m) {
    // v9: "handful basil leaves", "knob of butter": a measure with no number is one.
    const bare = text.match(/^(\S+)\s+(.+)$/);
    if (bare && measureWord(bare[1]) && !/^(pinch|dash)/i.test(bare[1])) {
      const hit = measured(1, bare[1], bare[2]);
      if (hit) return { ...hit, name: tidyName(hit.name) };
    }
    const pinch = text.replace(/^(a\s+)?(pinch|handful|dash|splash|few)\s+(of\s+)?/i, '');
    return { quantity: '', unit: 'item', name: pinch };
  }
  const qty = readNumber(m[1].replace(/\s+/g, ''));
  let word = m[2] || '';
  let rest = m[3];
  const asMeasure = word ? measured(qty, word, rest) : null;
  if (asMeasure) return { ...asMeasure, name: tidyName(asMeasure.name) };
  // v7: "2 heaped tbsp paste": the size belongs to the spoon.
  let said = '';
  if (SIZE_WORDS.test(word)) {
    const next = rest.match(/^(\S+?)\.?\s+(?:of\s+)?(.+)$/);
    if (next && UNIT_WORDS.some(([pattern]) => pattern.test(next[1]))) {
      said = `${word.toLowerCase()} ${next[1]}`;
      word = next[1];
      rest = next[2];
    }
  }
  for (const [pattern, unit, factor] of UNIT_WORDS) {
    if (pattern.test(word)) {
      // v9: "400g tin chickpeas", "400ml can of coconut milk".
      if ((unit === 'g' || unit === 'ml') && qty !== null && TIN_WORD.test(rest)) {
        const tin = tinLine(1, Math.round(qty * factor * 100) / 100, unit, rest.replace(TIN_WORD, ''), 'tin');
        if (tin) return tin;
      }
      const out = { quantity: qty === null ? '' : Math.round(qty * factor * 100) / 100, unit, name: tidyName(rest, unit) };
      if (said) out.converted = `${m[1].trim()} ${said}`;
      return out;
    }
  }
  // v7: "2 cloves garlic" → "garlic cloves"; "1 head cauliflower" → "cauliflower head".
  if (COUNT_WORDS.test(word)) {
    const name = tidyName(rest);
    const cut = name.indexOf(',');
    const main = cut === -1 ? name : name.slice(0, cut);
    const tail = cut === -1 ? '' : name.slice(cut);
    return { quantity: qty === null ? '' : qty, unit: 'item', name: `${main} ${word.toLowerCase()}${tail}` };
  }
  // No unit word: "3 eggs", or "2 large onions" where the word is part of the name.
  const name = tidyName(`${word ? `${word} ` : ''}${rest}`);
  return { quantity: qty === null ? '' : qty, unit: 'item', name };
}

/** Words that count a thing; the food's own item label says them back. */
// v9: rashers and nests too: "6 rashers bacon", "2 nests egg noodles".
const COUNT_WORDS = /^(cloves?|heads?|bulbs?|rashers?|nests?)$/i;

/** Packaging after a weight: "500g carton passata" is passata. */
const PACKAGING = /^(cartons?|tins?|cans?|jars?|pots?|packs?|packets?|bags?|bottles?|tubs?|punnets?|blocks?|balls?)\s+(?:of\s+)?/i;

/**
 * v7: the name a food is matched by. Packaging is dropped after a weight or
 * volume, and "cut into cubes" / "broken into florets" / "to serve" goes
 * after a comma, which is where preparation is read from.
 */
function tidyName(text, unit) {
  let name = String(text || '').trim();
  if (unit === 'g' || unit === 'ml') name = name.replace(PACKAGING, '');
  if (!name.includes(',')) {
    name = name.replace(/\s+((?:cut|broken|torn|sliced|chopped|diced|pulled|separated|shredded)\s+(?:into|in)\b.*|to serve\b.*|for serving\b.*)$/i, ', $1');
  }
  return name.trim();
}

/** A pasted method: one step per line, bullets and numbers dropped. */
export function parseMethod(text) {
  return String(text || '')
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*([-*•·]|(step\s*)?\d+[.):]?)\s*/i, '').trim())
    .filter(Boolean)
    .map((instruction) => newStep({ instruction: instruction.slice(0, MAX_STEP) }));
}

/**
 * Advisory only, never blocking, and never a telling-off: a long step is
 * a suggestion that it might read better as two.
 */
export function stepHint(instruction) {
  const words = String(instruction || '').trim().split(/\s+/).filter(Boolean).length;
  if (words > 20) return 'This step is quite long. It may be easier to follow as two.';
  return '';
}

// ---- Names to nutrition -------------------------------------------------

/**
 * One lookup for every name the picker knows: reference foods (names and
 * aliases) and your own foods. Your own come second and win, because a
 * figure read off your actual packet beats a published average.
 *
 * @returns {{ byName: Map<string, {key, entry, foodId?, ref?}>, names: string[] }}
 */
export function buildNameIndex(referenceFoods = [], ownFoods = []) {
  const byName = new Map();
  // v6: the same words in any order, singular (data/ingredientMatch.js).
  const byKey = new Map();
  const names = new Set();
  for (const food of referenceFoods) {
    if (!food || !food.slug || !food.name) continue;
    const hit = { key: food.slug, ref: food.slug, entry: food };
    byName.set(normalise(food.name), hit);
    names.add(food.name);
    if (!byKey.has(sortedKey(food.name))) byKey.set(sortedKey(food.name), hit);
    for (const alias of food.aliases || []) {
      const k = normalise(alias);
      if (!byName.has(k)) byName.set(k, hit);
      if (!byKey.has(sortedKey(alias))) byKey.set(sortedKey(alias), hit);
    }
  }
  // v8: "green and black olives" is also found as "black green olives",
  // the way a line with "and" is cleaned before matching. v9: the same for
  // "in" and "of" ("tuna in brine" as "brine tuna"), in a second pass so a
  // cleaned alias never takes a key a real name or alias owns, and never
  // for an alias whose cleaning drops the tin ("tins of plum tomatoes" must
  // not become "plum tomatoes", which are fresh).
  for (const food of referenceFoods) {
    if (!food || !food.slug || !food.name) continue;
    const hit = { key: food.slug, ref: food.slug, entry: food };
    for (const alias of food.aliases || []) {
      if (!/\b(and|in|of)\b/.test(alias) || /\b(tins?|cans?|jars?|packs?|packets?|bags?|tubs?)\b/i.test(alias)) continue;
      const cleaned = sortedKey(cleanName(alias));
      if (cleaned && !byKey.has(cleaned)) byKey.set(cleaned, hit);
    }
  }
  for (const food of ownFoods) {
    if (!food || !food.name) continue;
    const k = normalise(food.name);
    const existing = byName.get(k);
    const hasFigures = food.calories_per_100g !== null && food.calories_per_100g !== undefined;
    // Your own food with no figures yet should not hide the reference's.
    if (existing && !hasFigures) { byName.set(k, { ...existing, foodId: food.id }); continue; }
    const own = { key: `food-${food.id}`, foodId: food.id, entry: food, ref: existing ? existing.ref : undefined };
    byName.set(k, own);
    byKey.set(sortedKey(food.name), own);
    names.add(food.name);
  }
  return { byName, byKey, names: [...names].sort((a, b) => a.localeCompare(b)) };
}

/**
 * The food a name means. Exact first; then, v6, the same words in any
 * order with preparation words removed and a size defaulted to medium
 * where the food comes in sizes. See data/ingredientMatch.js.
 */
export function resolveName(name, index) {
  if (!index || !index.byName) return null;
  const exact = index.byName.get(normalise(name));
  if (exact) return exact;
  if (!index.byKey) return null;
  // v9: a tinned name never lands on a dry food ("tinned lentils" is not
  // dry red lentils, which weigh in at three times the energy).
  const tinned = fromATin(name);
  for (const key of candidateKeys(name)) {
    const hit = index.byKey.get(key);
    if (hit && !(tinned && isDryFood(hit.entry))) return hit;
  }
  return null;
}

function quantityFor(row) {
  const stored = toStorage(row.quantity, row.unit);
  return stored && stored.value > 0 ? stored : null;
}

/**
 * The draft as a library-shaped recipe, for the live preview: nutrition
 * (recipeNutrition) and what you have (coverage) take this directly.
 * Swaps are left out: the preview is the recipe as written.
 */
export function draftToRecipe(draft, index) {
  const refMap = new Map();
  const ingredients = [];
  for (const row of draft.ingredients || []) {
    const name = String(row.name || '').trim();
    if (!name) continue;
    const hit = resolveName(name, index);
    const key = hit ? hit.key : `new-${normalise(name).replace(/\s/g, '-')}`;
    refMap.set(key, hit ? hit.entry : { name });
    const stored = quantityFor(row);
    ingredients.push({ ref: key, name, quantity: stored ? stored.value : 0, unit: stored ? stored.unit : 'item' });
  }
  const recipe = {
    slug: null,
    name: String(draft.name || '').trim() || 'Your recipe',
    default_serves: Number(draft.serves) > 0 ? Number(draft.serves) : 1,
    default_slot: draft.kind || null,
    dietary_tags: draft.tags || [],
    course: draft.course || null,
    method_note: String(draft.note || '').trim() || null,
    ingredients,
    // Swaps you wrote, then any carried over from a library recipe this
    // was copied from (those are text, not rows).
    swaps: [
      ...(draft.ingredients || []).flatMap((row) => (row.swaps || [])
        .filter((sw) => String(sw.name || '').trim() && String(row.name || '').trim())
        .map((sw) => ({ instead: String(row.name).trim(), text: swapLabel(sw) || String(sw.name).trim() }))),
      ...(Array.isArray(draft.librarySwaps) ? draft.librarySwaps : [])
    ],
    steps: (draft.steps || []).filter((s) => String(s.instruction || '').trim())
      .map((s) => ({ instruction: s.instruction.trim(), duration_min: Number(s.minutes) || null, note: s.note || null }))
  };
  return { recipe, refMap };
}

/**
 * Ingredients whose nutrition cannot be worked out, by name. One with no
 * amount ("salt") is not counted and not listed: there is nothing to count.
 */
export function unknownNutrition(draft, index) {
  const out = [];
  for (const row of draft.ingredients || []) {
    const name = String(row.name || '').trim();
    const stored = quantityFor(row);
    if (!name || !stored) continue;
    const hit = resolveName(name, index);
    const entry = hit && hit.entry;
    const known = entry && entry.calories_per_100g !== null && entry.calories_per_100g !== undefined;
    if (!known
      || (stored.unit === 'item' && !(Number(entry.grams_per_item) > 0))
      || (stored.unit === 'ml' && !(Number(entry.grams_per_ml) > 0))) out.push(name);
  }
  return out;
}

/** The recipe as nutrition sees it: only ingredients with an amount. */
export function measuredOnly(recipe) {
  return { ...recipe, ingredients: (recipe.ingredients || []).filter((i) => Number(i.quantity) > 0) };
}

// ---- Checking before saving -----------------------------------------------

/**
 * @returns {Array<{ field: string, message: string }>} empty when it can be saved.
 *   `field` is the id of the input to focus, so the summary can link to it.
 */
export function validateDraft(draft) {
  const problems = [];
  if (!String(draft.name || '').trim()) problems.push({ field: 'own-name', message: 'Give the recipe a name.' });
  const serves = Number(draft.serves);
  if (!Number.isInteger(serves) || serves < 1 || serves > 50) {
    problems.push({ field: 'own-serves', message: 'Serves needs to be a whole number from 1 to 50.' });
  }
  const named = (draft.ingredients || []).filter((r) => String(r.name || '').trim());
  if (named.length === 0) problems.push({ field: 'own-ing-name-0', message: 'Add at least one ingredient.' });
  (draft.ingredients || []).forEach((row, i) => {
    if (!String(row.name || '').trim()) return;
    if (row.quantity !== '' && row.quantity !== null && !(Number(row.quantity) > 0)) {
      problems.push({ field: `own-ing-qty-${i}`, message: `${row.name}: the amount needs to be a number above 0, or left blank.` });
    }
    (row.swaps || []).forEach((swap, j) => {
      if (String(swap.name || '').trim() && swap.quantity !== '' && swap.quantity !== null && !(Number(swap.quantity) > 0)) {
        problems.push({ field: `own-swap-qty-${i}-${j}`, message: `${swap.name}: the amount needs to be a number above 0, or left blank.` });
      }
    });
  });
  (draft.steps || []).forEach((step, i) => {
    if (String(step.instruction || '').trim().length > MAX_STEP) {
      problems.push({ field: `own-step-${i}`, message: `Step ${i + 1} is over ${MAX_STEP} characters. Split it into two.` });
    }
    const minutes = step.minutes;
    if (minutes !== '' && minutes !== null && minutes !== undefined) {
      const n = Number(minutes);
      if (!Number.isFinite(n) || n < 1 || n > 1440) {
        problems.push({ field: `own-step-min-${i}`, message: `Step ${i + 1}: a timer is between 1 and 1440 minutes, or left blank.` });
      }
    }
  });
  if (String(draft.note || '').length > MAX_NOTE) {
    problems.push({ field: 'own-note', message: `The tip is over ${MAX_NOTE} characters.` });
  }
  return problems;
}

// ---- To rows and back -----------------------------------------------------

/**
 * The ingredient rows to write, in order. Pure, so it can be tested
 * without a database. `foodName` is resolved to a food id when saving.
 */
export function ingredientSpecs(draft) {
  const specs = [];
  for (const row of draft.ingredients || []) {
    const name = String(row.name || '').trim();
    if (!name) continue;
    const swaps = (row.swaps || []).filter((s) => String(s.name || '').trim());
    // option_group is 1–40 characters (schema.md).
    const group = swaps.length ? name.slice(0, 40) : null;
    const stored = quantityFor(row);
    specs.push({
      foodName: name,
      quantity_g: stored ? stored.value : null,
      unit: stored ? stored.unit : (row.unit === 'tsp' || row.unit === 'tbsp' ? 'ml' : row.unit || 'g'),
      option_group: group,
      option_label: null,
      is_selected: true
    });
    for (const swap of swaps) {
      const s = quantityFor(swap);
      specs.push({
        foodName: String(swap.name).trim(),
        quantity_g: s ? s.value : (stored ? stored.value : null),
        unit: s ? s.unit : (stored ? stored.unit : 'g'),
        option_group: group,
        option_label: swapLabel(swap),
        is_selected: false
      });
    }
  }
  return specs;
}

/**
 * option_label REPLACES the food name on screen (meals.optionLabel), so a
 * swap's reason travels with its name: "Tofu, to make it vegan". 1–60
 * characters (schema.md).
 */
export function swapLabel(swap) {
  const name = String(swap.name || '').trim();
  const why = String(swap.label || '').trim();
  return why ? `${name}, ${why}`.slice(0, 60) : null;
}

/** The reverse of swapLabel, for editing. */
export function splitSwapLabel(label, foodName) {
  const text = String(label || '');
  const name = String(foodName || '');
  if (!text) return '';
  if (name && text.toLowerCase().startsWith(`${name.toLowerCase()}, `)) return text.slice(name.length + 2);
  return text === name ? '' : text;
}

export function stepSpecs(draft) {
  return (draft.steps || [])
    .map((s) => ({ instruction: String(s.instruction || '').trim(), minutes: s.minutes }))
    .filter((s) => s.instruction)
    .map((s, i) => ({
      step_number: i + 1,
      instruction: s.instruction.slice(0, MAX_STEP),
      duration_min: Number(s.minutes) >= 1 ? Math.min(1440, Math.round(Number(s.minutes))) : null
    }));
}

/** Stored ml back to spoons where that is how it was written (exact multiples). */
export function forEditing(quantity, unit) {
  const q = Number(quantity);
  if (!(q > 0)) return { quantity: '', unit: unit || 'g' };
  if (unit === 'ml' && q < 60) {
    if (q % 15 === 0) return { quantity: q / 15, unit: 'tbsp' };
    if (q % 5 === 0) return { quantity: q / 5, unit: 'tsp' };
  }
  return { quantity: q, unit: unit || 'g' };
}

/** One of your meals, back into a draft for editing. */
export function draftFromMeal(meal, ingredientRows = [], stepRows = []) {
  const ingredients = [];
  const groups = new Map();
  for (const row of ingredientRows) {
    const name = (row.foods && row.foods.name) || '';
    const amount = forEditing(row.quantity_g, row.unit);
    if (row.option_group == null) {
      ingredients.push(newIngredient({ name, ...amount }));
      continue;
    }
    if (!groups.has(row.option_group)) {
      const main = newIngredient({ name: '', quantity: '', unit: 'g' });
      groups.set(row.option_group, main);
      ingredients.push(main);
    }
    const main = groups.get(row.option_group);
    if (row.is_selected !== false && !main.name) Object.assign(main, { name, ...amount });
    else main.swaps.push(newSwap({ name, ...amount, label: splitSwapLabel(row.option_label, name) }));
  }
  // A group where nothing was chosen: the first swap becomes the main one.
  for (const main of groups.values()) {
    if (!main.name && main.swaps.length) {
      const first = main.swaps.shift();
      Object.assign(main, { name: first.name, quantity: first.quantity, unit: first.unit });
    }
  }
  const steps = [...stepRows]
    .sort((a, b) => (a.step_number || 0) - (b.step_number || 0))
    .map((s) => newStep({ instruction: s.instruction || '', minutes: s.duration_min || '' }));
  const kind = meal.meal_type || meal.default_slot || 'dinner';
  return {
    mealId: meal.id,
    name: meal.name || '',
    kind,
    course: meal.course || 'main',
    serves: meal.default_serves || 4,
    tags: [...(meal.dietary_tags || [])],
    note: meal.method_note || '',
    ingredients: ingredients.length ? ingredients : [newIngredient()],
    steps: steps.length ? steps : [newStep()]
  };
}

// ---- Saving ---------------------------------------------------------------

/** v7: exported for data/recipeRepair.js. */
export async function foodFor(name, index, foodsByName) {
  const hit = resolveName(name, index);
  if (hit && hit.foodId) return { ok: true, id: hit.foodId };
  const existing = foodsByName.get(normalise(name)) || (hit && hit.entry && foodsByName.get(normalise(hit.entry.name)));
  if (existing) return { ok: true, id: existing.id };

  // A reference food, or (v6) a food matched in the offline tables: either
  // way its published figures go with it, marked 'reference'.
  const entry = hit && (hit.ref || hit.tableMatch) ? hit.entry : null;
  const patch = entry ? referencePatch(entry, {}) : {};
  if (hit && hit.tableMatch && entry && entry.calories_per_100g != null) patch.source = 'reference';
  const { data, error } = await supabase.from('foods').insert({
    // A table match keeps the cook's word ("red lentils"), not the table's
    // ("Lentils, red, split, dried, raw"), which would read badly on the list.
    name: entry && !hit.tableMatch ? entry.name : String(name).split(/,| - /)[0].trim() || name,
    category: (entry && entry.category) || 'food_ambient',
    source: patch.source || 'manual',
    calories_per_100g: patch.calories_per_100g ?? null,
    protein_g: patch.protein_g ?? null,
    fat_g: patch.fat_g ?? null,
    carbs_g: patch.carbs_g ?? null,
    grams_per_ml: patch.grams_per_ml ?? null,
    grams_per_item: patch.grams_per_item ?? null,
    item_label: patch.item_label ?? null
  }).select().single();
  if (error) return { ok: false, error };
  foodsByName.set(normalise(data.name), data);
  foodsByName.set(normalise(name), data);
  return { ok: true, id: data.id };
}

/**
 * Writes the draft as one of your meals: a new one, or the one it was
 * opened from. Needs a connection — a meal must have a real id before its
 * ingredients can point at it.
 *
 * @returns {{ ok: true, data: { id, name } } | { ok: false, error }}
 */
export async function saveDraft(draft, index) {
  const problems = validateDraft(draft);
  if (problems.length) return { ok: false, error: new Error(problems[0].message), problems };

  const kind = KINDS.some((k) => k.value === draft.kind) ? draft.kind : null;
  const mealFields = {
    name: String(draft.name).trim(),
    default_serves: Number(draft.serves),
    meal_type: kind,
    // default_slot cannot be 'drink' until migration 026.
    default_slot: kind === 'drink' ? null : kind,
    dietary_tags: (draft.tags || []).filter((t) => DIET_TAGS.some((d) => d.value === t)),
    method_note: String(draft.note || '').trim().slice(0, MAX_NOTE) || null
  };

  let mealId = draft.mealId;
  const course = COURSES.some((c) => c.value === draft.course) ? draft.course : 'main';
  // meals.course arrives with migration 026. Sent while it may not exist,
  // and the write repeated without it if the database says so.
  const writeMeal = (withCourse) => {
    const table = supabase.from('meals');
    if (mealId) {
      return (withCourse
        ? table.update({
          name: mealFields.name, default_serves: mealFields.default_serves, meal_type: mealFields.meal_type,
          default_slot: mealFields.default_slot, dietary_tags: mealFields.dietary_tags,
          method_note: mealFields.method_note, course
        })
        : table.update({
          name: mealFields.name, default_serves: mealFields.default_serves, meal_type: mealFields.meal_type,
          default_slot: mealFields.default_slot, dietary_tags: mealFields.dietary_tags,
          method_note: mealFields.method_note
        })).eq('id', mealId).select().single();
    }
    return (withCourse
      ? table.insert({
        name: mealFields.name, default_serves: mealFields.default_serves, meal_type: mealFields.meal_type,
        default_slot: mealFields.default_slot, dietary_tags: mealFields.dietary_tags,
        method_note: mealFields.method_note, course
      })
      : table.insert({
        name: mealFields.name, default_serves: mealFields.default_serves, meal_type: mealFields.meal_type,
        default_slot: mealFields.default_slot, dietary_tags: mealFields.dietary_tags,
        method_note: mealFields.method_note
      })).select().single();
  };
  let written = await writeMeal(courseColumn !== false);
  let courseSaved = courseColumn !== false && !written.error;
  if (written.error && courseColumn !== false && isMissingColumnError(written.error, 'course')) {
    courseColumn = false;
    written = await writeMeal(false);
    courseSaved = false;
  } else if (!written.error && courseColumn === null) {
    courseColumn = true;
  }
  if (written.error) return { ok: false, error: written.error };
  const mealRow = written.data;
  mealId = mealRow.id;

  // ---- Where an imported recipe came from (Phase 33) ----
  // Written only for a NEW recipe that was imported: changing a recipe
  // later never touches its credit. A separate write, after the meal is
  // safely in, so a problem here can only lose the credit line, never the
  // recipe. The URL column arrives with migration 027; before that the
  // site's name still goes in meals.source, which has existed since 13 Sep.
  const sourceSaved = !draft.mealId && draft.imported
    ? await saveSource(mealId, draft)
    : null;

  // Old rows, so they can go once the new ones are safely in.
  const [oldIngredients, oldSteps] = draft.mealId
    ? await Promise.all([
      supabase.from('meal_ingredients').select('id').eq('meal_id', mealId),
      supabase.from('meal_steps').select('id').eq('meal_id', mealId)
    ])
    : [{ data: [] }, { data: [] }];
  if (oldIngredients.error) return { ok: false, error: oldIngredients.error };
  if (oldSteps.error) return { ok: false, error: oldSteps.error };

  const foodList = await readAll(() => supabase.from('foods').select('*').order('created_at', { ascending: true }).order('id', { ascending: true }));
  if (foodList.error) return { ok: false, error: foodList.error };
  const foodsByName = new Map((foodList.data || []).map((f) => [normalise(f.name), f]));

  const rows = [];
  for (const spec of ingredientSpecs(draft)) {
    const food = await foodFor(spec.foodName, index, foodsByName);
    if (!food.ok) return { ok: false, error: food.error };
    const { foodName, ...rest } = spec;
    // quantity_g is not nullable for every household's data; an unmeasured
    // ingredient ("salt") is stored as 1 item, which is what it means.
    const qty = rest.quantity_g === null ? 1 : rest.quantity_g;
    const unit = rest.quantity_g === null ? 'item' : rest.unit;
    rows.push({ meal_id: mealId, food_id: food.id, ...rest,
      quantity_g: qty,
      unit,
      // Not null in the live database since 13 Sep 2026 (schema revision 26).
      display_text: rest.quantity_g === null ? String(food.name || foodName) : ingredientLine(qty, unit, { ...food, name: food.name || foodName }),
      sort_order: rows.length + 1 });
  }
  if (rows.length) {
    const written = await supabase.from('meal_ingredients').insert(rows);
    if (written.error) return { ok: false, error: written.error };
  }
  const steps = stepSpecs(draft).map((s) => ({ meal_id: mealId, ...s }));
  if (steps.length) {
    const written = await supabase.from('meal_steps').insert(steps);
    if (written.error) return { ok: false, error: written.error };
  }

  const oldIngIds = (oldIngredients.data || []).map((r) => r.id);
  const oldStepIds = (oldSteps.data || []).map((r) => r.id);
  if (oldIngIds.length) {
    const gone = await supabase.from('meal_ingredients').delete().in('id', oldIngIds);
    if (gone.error) return { ok: false, error: gone.error };
  }
  if (oldStepIds.length) {
    const gone = await supabase.from('meal_steps').delete().in('id', oldStepIds);
    if (gone.error) return { ok: false, error: gone.error };
  }
  return { ok: true, data: { id: mealId, name: mealRow.name }, courseSaved, sourceSaved };
}

function minutesOrNull(value) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 && n <= 2880 ? n : null;
}

/** meals.source, source_url, prep_minutes, cook_minutes for an imported recipe. Never fails the save. */
async function saveSource(mealId, draft) {
  const name = String(draft.sourceName || '').trim().slice(0, 80) || null;
  const url = /^https?:\/\//i.test(String(draft.sourceUrl || '')) ? String(draft.sourceUrl).slice(0, 2000) : null;
  const prep = minutesOrNull(draft.prepMinutes);
  const cook = minutesOrNull(draft.cookMinutes);
  const write = (withUrl) => (withUrl
    ? supabase.from('meals').update({ source: name, source_url: url, prep_minutes: prep, cook_minutes: cook })
    : supabase.from('meals').update({ source: name, prep_minutes: prep, cook_minutes: cook })
  ).eq('id', mealId);
  let result = await write(Boolean(url) && sourceUrlColumn !== false);
  if (result.error && url && sourceUrlColumn !== false && isMissingColumnError(result.error, 'source_url')) {
    sourceUrlColumn = false;
    result = await write(false);
  } else if (result.error && url && result.error.code === '23505') {
    // Already imported into this household: the recipe is saved, without
    // the link, rather than failing. The import screen checks first, so
    // this only happens when two phones import the same page at once.
    result = await write(false);
  } else if (!result.error && url && sourceUrlColumn === null) {
    sourceUrlColumn = true;
  }
  if (result.error) console.error('Saving where a recipe came from failed:', result.error);
  return !result.error;
}

export { ENTRY_UNITS };
