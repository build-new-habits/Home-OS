// js/data/weekIdeas.js — 13 Dec 2026 v9
// v9: "for two" recipes aren't offered to a bigger household (Fill knows
//     how many people); sides marked in the library (Bombay potatoes).
// v8 (13 Dec trace: a busy parent got halibut with prawns, mussels and
//     plant-sausage hot dogs): a school night leans to familiar food. A
//     well-known cuisine scores a little higher, and shellfish or a costly
//     fish is kept for the weekend unless it's yours or a favourite.
// v7: each day's feel (time, mood, cost, batch) shapes Fill the week; school
//     nights lean everyday; at most two season or occasion dishes lead a week.
// v6: a part of a dish (part_of) reads course 'part', never 'main' (persona trace J4).
// v5: a month either side of a season counts too, with half the lift (Phase 42).
// v4: seasons (Phase 41): a season's or occasion's recipe is only an idea in
// its months (your own meals always are), and in-season food comes a little first.
// v3: a library recipe marked side (roast potatoes, gravy, cranberry sauce)
// is never offered as a meal on its own: its course reads 'side'.
// v2: starterDinners() and nextSevenDays() for the first run.
// v1: Fill the week for me — ideas for every open meal from your own meals
// AND the library, chosen the way a person would plan a week.
//
// Persona re-trace 3: "Fill the open meals" drew only on your own meals, so
// a new household with one saved meal and 214 library recipes was told
// "Nothing to fill". Mealime and Samsung Food sell on exactly this button.
//
// ---- How a week is chosen ----
// For each open meal, in day order, every candidate that suits the slot is
// scored and the best taken:
//
//   + your favourite meals first, then your own meals
//   + uses something in the cupboard that needs using up
//   + a little chance, so the same week does not come back every time
//   - the same cuisine as the day before
//   - the same main protein (meat, fish, neither) as the day before
//   - more than two "special" recipes in a week
//
// Hard rules, never scored away:
//   - the household's diet: if anyone is vegetarian, vegan, gluten free,
//     dairy free or nut free, every idea is (a shared meal has to suit the
//     whole table; swaps are still offered on the recipe)
//   - Monday to Thursday dinners take 45 minutes or less of hands-on time
//   - starters, puddings, sides and drinks are courses, never a main meal idea
//   - nothing twice in one week
//
// No database calls: the view hands in what it has already read.

import { estimateRecipeTime } from '../lib/recipeTime.js';
import { courseOf } from './courses.js';
import { proteinsOf } from './recipeLibrary.js';
import { DAYS } from './mealPlan.js';
import { mondayOf } from '../lib/weeks.js';
import { seasonAllows, seasonState, occasionOf } from './seasons.js';
import { feelFor, feelScore, maxMinutes } from './dayFeel.js';

/** A side goes beside a main; it is not a meal idea by itself. Pure.
 *  A part of a dish (its sauce, batter, custard) is not a meal either:
 *  its course reads 'part', so no idea engine offers it as dinner. */
export function courseOrSide(recipe) {
  if (recipe && recipe.part_of) return 'part';
  return recipe && recipe.side === true ? 'side' : courseOf(recipe);
}

export const WEEKDAY_MAX_MINUTES = 45;
const WEEKDAYS = new Set(['mon', 'tue', 'wed', 'thu']);
const NUTS = /\b(peanut|almond|cashew|walnut|pistachio|hazelnut|pecan|macadamia|nut)s?\b/i;

/** One rule set for the table: every diet anyone in the household has. */
export function householdDiet(members = []) {
  const tags = new Set();
  for (const m of members || []) for (const t of m.dietary_tags || []) tags.add(t);
  return tags;
}

/** Does a recipe (or meal) suit every diet at the table? */
export function suitsDiet(item, diet, ingredientRefs = null) {
  if (!diet || diet.size === 0) return true;
  const tags = new Set(item.dietary_tags || []);
  // Vegan food is vegetarian food, whether or not it says both.
  if (tags.has('vegan')) tags.add('vegetarian');
  for (const need of diet) {
    if (need === 'nut_free') {
      const refs = ingredientRefs || (item.ingredients || []).map((i) => i.ref || i.name || '');
      if (refs.some((r) => NUTS.test(String(r).replace(/-/g, ' ')))) return false;
      continue;
    }
    if (!tags.has(need)) return false;
  }
  return true;
}

/** Small seeded random, so "Different ideas" moves on and a reload does not. */
export function seeded(seed) {
  let a = 0;
  for (const ch of String(seed)) a = (a * 31 + ch.charCodeAt(0)) >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function proteinKey(item) {
  const p = item.ingredients ? proteinsOf(item) : [];
  return p.includes('fish') ? 'fish' : p.includes('meat') ? 'meat' : 'none';
}

/**
 * Turn your meals and the library into one list of candidates.
 * A library recipe you have already added is represented once, by your meal.
 */
export function candidatesFrom({ meals = [], recipes = [], useSoonNames = [] } = {}) {
  const soon = useSoonNames.map((n) => String(n).toLowerCase()).filter(Boolean);
  const mine = new Map();
  const out = [];
  for (const m of meals) {
    if (m.library_ref) mine.set(m.library_ref, m);
  }
  const bySlug = new Map(recipes.map((r) => [r.slug, r]));
  for (const m of meals) {
    const recipe = m.library_ref ? bySlug.get(m.library_ref) : null;
    out.push({
      key: `meal:${m.id}`,
      name: m.name,
      meal: m,
      recipe,
      slot: m.default_slot || m.meal_type || (recipe && recipe.default_slot) || null,
      course: recipe ? courseOrSide(recipe) : (m.course || 'main'),
      cuisine: m.cuisine || (recipe && recipe.cuisine) || '',
      budget: m.budget_tier || (recipe && recipe.budget_tier) || '',
      minutes: recipe ? estimateRecipeTime(recipe).total : null,
      dietary_tags: m.dietary_tags || (recipe && recipe.dietary_tags) || [],
      ingredients: recipe ? recipe.ingredients : null,
      protein: recipe ? proteinKey(recipe) : 'none',
      own: true,
      favourite: Boolean(m.is_favourite),
      usesSoon: recipe ? usesAny(recipe, soon) : false
    });
  }
  for (const r of recipes) {
    if (mine.has(r.slug)) continue;
    out.push({
      key: `recipe:${r.slug}`,
      name: r.name,
      meal: null,
      recipe: r,
      slot: r.default_slot,
      course: courseOrSide(r),
      cuisine: r.cuisine || '',
      budget: r.budget_tier || '',
      minutes: estimateRecipeTime(r).total,
      dietary_tags: r.dietary_tags || [],
      ingredients: r.ingredients,
      protein: proteinKey(r),
      own: false,
      favourite: false,
      usesSoon: usesAny(r, soon)
    });
  }
  return out;
}

function usesAny(recipe, soonLower) {
  if (!soonLower.length) return false;
  const refs = (recipe.ingredients || []).map((i) => String(i.ref || i.name || '').replace(/-/g, ' ').toLowerCase());
  return soonLower.some((name) => {
    const head = name.split(',')[0].trim();
    return head.length > 2 && refs.some((r) => r.includes(head) || head.includes(r));
  });
}

/**
 * @param {object} o
 * @param {Array} o.entries        plan rows for the week (day_of_week, slot, meal_id, meals)
 * @param {Array} o.candidates     from candidatesFrom()
 * @param {Set}   o.diet           from householdDiet()
 * @param {number} o.fromDayIndex  0 for a whole week, today's index for this week
 * @param {string[]} o.slots       which meals to fill, e.g. ['dinner']
 * @param {string|number} o.seed
 * @param {Set<string>} [o.avoid]  candidate keys not to offer (swapped away)
 * @returns {Array<{ day, slot, pick }>}
 */
export function planWeek({ entries = [], candidates = [], diet = new Set(), days, fromDayIndex = 0, slots = ['dinner'], seed = 1, avoid = new Set(), feels = {}, people = 0 }) {
  const rand = seeded(seed);
  const used = new Set();
  for (const e of entries) {
    if (e.meal_id) used.add(`meal:${e.meal_id}`);
    const ref = e.meals && e.meals.library_ref;
    if (ref) used.add(`recipe:${ref}`);
  }
  let specials = 0;
  let occasions = 0;
  const lastBySlot = new Map();
  const proposals = [];
  for (const d of days.slice(fromDayIndex)) {
    for (const slot of slots) {
      const taken = entries.find((e) => e.day_of_week === d.value && e.slot === slot);
      if (taken) {
        const recipe = taken.meals && taken.meals.library_ref ? candidates.find((c) => c.recipe && c.recipe.slug === taken.meals.library_ref) : null;
        lastBySlot.set(slot, { cuisine: (recipe && recipe.cuisine) || (taken.meals && taken.meals.cuisine) || '', protein: recipe ? recipe.protein : 'none' });
        continue;
      }
      const prev = lastBySlot.get(slot) || null;
      const pick = bestFor({ d, slot, prev, candidates, diet, used, avoid, rand, specials, occasions, feel: feelFor(feels, d.value), people });
      if (!pick) continue;
      used.add(pick.key);
      if (pick.recipe) used.add(`recipe:${pick.recipe.slug}`);
      if (pick.budget === 'special') specials += 1;
      if (occasionOf(pick.cuisine)) occasions += 1;
      lastBySlot.set(slot, { cuisine: pick.cuisine, protein: pick.protein });
      proposals.push({ day: d.value, slot, pick });
    }
  }
  return proposals;
}

/** The single best idea for one open meal. Exported for "Another idea". */
export function bestFor({ d, slot, prev = null, candidates, diet, used = new Set(), avoid = new Set(), rand = Math.random, specials = 0, occasions = 0, feel = null, people = 0 }) {
  // v7: the day's feel (data/dayFeel.js) sets the time limit when there is
  // one; without it, a weeknight dinner is 45 minutes as before.
  const cap = feel ? maxMinutes(feel, d.value) : (WEEKDAYS.has(d.value) ? WEEKDAY_MAX_MINUTES : null);
  let best = null;
  let bestScore = -Infinity;
  for (const c of candidates) {
    if (used.has(c.key) || avoid.has(c.key)) continue;
    if (c.recipe && used.has(`recipe:${c.recipe.slug}`)) continue;
    if (c.slot !== slot) continue;
    if (c.course && c.course !== 'main') continue;
    if (!suitsDiet(c, diet, c.ingredients ? null : [])) continue;
    if (slot === 'dinner' && cap !== null && c.minutes !== null && c.minutes > cap) continue;
    if (!seasonAllows(c, d.iso || null)) continue;
    let score = rand() * 2;
    const season = seasonState(c.cuisine, d.iso || null);
    if (season === 'in') score += 1;
    else if (season === 'near') score += 0.5;
    if (c.favourite) score += 4;
    else if (c.own) score += 1.5;
    if (c.usesSoon) score += 2.5;
    if (prev && c.cuisine && prev.cuisine && c.cuisine === prev.cuisine) score -= 2;
    if (prev && slot === 'dinner' && c.protein === prev.protein && c.protein !== 'none') score -= 1;
    if (c.budget === 'special' && specials >= 2) score -= 5;
    // v7 (quick-use trace): a school night is everyday food. Beef fillet and
    // Armagnac were being chosen for a Tuesday.
    if (c.budget === 'special' && WEEKDAYS.has(d.value)) score -= 3;
    // A season's or occasion's dish lifts a week; it does not take it over.
    if (occasionOf(c.cuisine) && !c.own && !c.favourite && occasions >= 2) score -= 4;
    if (feel) score += feelScore(c, feel);
    // v9: "for two" is for two. A bigger household isn't offered it unless
    // it's one of theirs.
    if (people > 2 && FOR_TWO.test(String(c.name || '')) && !c.own && !c.favourite) score -= 6;
    // v8: Monday to Friday is familiar food; the adventurous dish is welcome
    // at the weekend, or any time it's yours.
    if (WEEKDAYS.has(d.value) && !c.own && !c.favourite) {
      if (FAMILIAR.includes(c.cuisine)) score += 1.5;
      if (LUXURY.test(String(c.name || ''))) score -= 3;
    }
    if (score > bestScore) { bestScore = score; best = c; }
  }
  return best;
}

/** "Wednesday dinner · Thai · 35 min · uses up spinach"-style detail. */
export function describeIdea(pick) {
  const parts = [];
  if (pick.favourite) parts.push('a favourite');
  else if (pick.own) parts.push('one of yours');
  if (pick.cuisine && !['Breakfast', 'Lunch', 'Snacks', 'Budget', 'Vegetarian', 'Special'].includes(pick.cuisine)) parts.push(pick.cuisine);
  if (pick.minutes) parts.push(`${pick.minutes} min`);
  if (pick.usesSoon) parts.push('uses something to use up');
  return parts.join(' · ');
}

// ---- For the first run (v2) ----

/** Cuisines most British households already cook, offered first. */
const FOR_TWO = /\bfor (two|2)\b/i;
const LUXURY = /\b(halibut|turbot|monkfish|sea bass|scallops?|mussels|clams|lobster|crab|oysters?|langoustines?|prawns?|fillet steak|beef fillet|venison|duck breast|lamb rack)\b/i;
const FAMILIAR = ['British', 'Italian', 'Budget', 'Indian', 'Mexican', 'Chinese', 'Vegetarian', 'Spanish', 'Greek', 'Thai'];

/**
 * Six quick dinners that suit the table, from different cuisines, familiar
 * ones first. Exported for the gates.
 */
export function starterDinners(recipes = [], diet = new Set(), seed = 'first-run') {
  const rand = seeded(seed);
  const pool = candidatesFrom({ recipes })
    .filter((c) => c.slot === 'dinner' && c.course === 'main')
    .filter((c) => suitsDiet(c, diet))
    .filter((c) => c.minutes === null || c.minutes <= WEEKDAY_MAX_MINUTES)
    .map((c) => {
      const rank = FAMILIAR.indexOf(c.cuisine);
      return { c, score: (rank === -1 ? 0 : (FAMILIAR.length - rank)) + rand() * 4 };
    })
    .sort((a, b) => b.score - a.score);
  const out = [];
  const cuisines = new Set();
  for (const { c } of pool) {
    if (cuisines.has(c.cuisine)) continue;
    cuisines.add(c.cuisine);
    out.push(c.recipe);
    if (out.length === 6) break;
  }
  for (const { c } of pool) {
    if (out.length === 6) break;
    if (!out.includes(c.recipe)) out.push(c.recipe);
  }
  return out;
}

const JS_DAY = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

/** The next seven days from today, each with its plan day and its week. */
export function nextSevenDays(now = new Date()) {
  const out = [];
  for (let i = 0; i < 7; i += 1) {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    const label = i === 0 ? 'Today'
      : i === 1 ? 'Tomorrow'
        : date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' });
    const dayName = (DAYS.find((d) => d.value === JS_DAY[date.getDay()]) || {}).label;
    out.push({ label, dayName, day: JS_DAY[date.getDay()], weekStart: mondayOf(date), offset: i });
  }
  return out;
}

