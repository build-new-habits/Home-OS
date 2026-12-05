// js/lib/menuMatch.js — 5 Dec 2026 v1
// Choosing a dish for your own menu, smartly. Pure.
//
// Graeme, 5 Dec 2026: "+ Build a menu isn't very smart, it's just a long
// list. What about by type, budget, light or rich, difficulty, goes well
// with xyz?"
//
// ---- What each dish gets ----
// facts(): type (meat, fish, vegetarian, vegan), budget, feel (light, rich,
// or between) and effort (easy, some effort, a project). Feel and effort are
// read against the dish's own course, so a "light" main is light for a main:
// the bottom third of mains by energy per serving, the top third "rich".
// Effort is steps, time and equipment, in thirds the same way.
//
// ---- Goes well with ----
// No AI and nothing invented: goesWith() scores a dish against the courses
// already on your menu, from
//   - the 280 ready-made menus: put together in the same menu (strong), or
//     served for the same occasion;
//   - the same cuisine;
//   - balance: light beside rich, and not two projects in one meal;
//   - not the same star ingredient twice (apple soup, then apple crumble);
//   - not fish then fish, or meat then meat, unless that is the table;
//   - a vegetarian or vegan main means the rest suits that table too.
// Each score comes with its reasons, in words, so the list can say why.

import { proteinsOf } from '../data/recipeLibrary.js';

export const TYPES = Object.freeze([
  { value: '', label: 'Any' }, { value: 'meat', label: 'Meat' }, { value: 'fish', label: 'Fish' },
  { value: 'vegetarian', label: 'Vegetarian' }, { value: 'vegan', label: 'Vegan' }
]);
export const FEELS = Object.freeze([{ value: '', label: 'Any' }, { value: 'light', label: 'Light' }, { value: 'rich', label: 'Rich' }]);
export const EFFORTS = Object.freeze([{ value: '', label: 'Any' }, { value: 'easy', label: 'Easy' }, { value: 'some', label: 'Some effort' }, { value: 'project', label: 'A project' }]);
export const BUDGETS = Object.freeze([{ value: '', label: 'Any' }, { value: 'budget', label: 'Budget' }, { value: 'everyday', label: 'Everyday' }, { value: 'special', label: 'Special' }]);

// Everyday things a star ingredient is never: sharing these says nothing.
const STAPLE = /^(salt|pepper|black-pepper|white-pepper|oil|olive-oil|vegetable-oil|rapeseed-oil|sunflower-oil|butter|unsalted-butter|salted-butter|block-butter|onion|onions|red-onion|shallot|garlic|stock|chicken-stock|vegetable-stock|beef-stock|flour|plain-flour|self-raising-flour|sugar|caster-sugar|icing-sugar|brown-sugar|light-brown-sugar|egg|eggs|egg-medium|egg-large|milk|whole-milk|double-cream|single-cream|cream|water|lemon|lemon-juice|parsley|thyme|bay-leaf|bay-leaves|vanilla|vanilla-extract|baking-powder|cornflour|honey|mustard|vinegar|wine-vinegar|white-wine-vinegar)/;

/** fish, meat, vegan, vegetarian. Pure. */
export function typeOf(recipe) {
  if (!recipe) return 'vegetarian';
  const tags = recipe.dietary_tags || [];
  if (recipe.own) {
    if (tags.includes('vegan')) return 'vegan';
    if (tags.includes('vegetarian')) return 'vegetarian';
    const n = String(recipe.name || '').toLowerCase();
    if (/\b(salmon|cod|haddock|bass|tuna|prawn|fish|mackerel|scallop|crab|mussel)/.test(n)) return 'fish';
    return 'meat';
  }
  const p = proteinsOf(recipe);
  if (p.includes('fish')) return 'fish';
  if (p.includes('meat')) return 'meat';
  return tags.includes('vegan') ? 'vegan' : 'vegetarian';
}

/** The star ingredients: refs that are not staples. Pure. */
export function starsOf(recipe) {
  return new Set(((recipe && recipe.ingredients) || [])
    .map((i) => String(i.ref || '').toLowerCase())
    .filter((r) => r && !STAPLE.test(r) && !r.startsWith('stock-')));
}

function effortScore(r) {
  return (r.steps || []).length + ((Number(r.prep_minutes) || 0) + (Number(r.cook_minutes) || 0)) / 20 + (r.equipment || []).length / 2;
}

/**
 * Facts for every dish, feel and effort in thirds within each course.
 * @param {object[]} recipes  library recipes (and own ones, marked own)
 * @param {(r) => number|null} kcalOf  energy per serving, or null when unknown
 * @returns {Map<object, { type, budget, feel, effort, minutes, kcal }>}
 */
export function facts(recipes = [], kcalOf = () => null) {
  const out = new Map();
  const byCourse = new Map();
  for (const r of recipes) {
    const k = r.course || 'other';
    if (!byCourse.has(k)) byCourse.set(k, []);
    byCourse.get(k).push(r);
  }
  const thirds = (vals) => {
    const v = vals.filter(Number.isFinite).sort((a, b) => a - b);
    return v.length ? [v[Math.floor(v.length / 3)], v[Math.floor((v.length * 2) / 3)]] : [Infinity, Infinity];
  };
  for (const list of byCourse.values()) {
    const kcals = new Map(list.map((r) => [r, r.own ? null : kcalOf(r)]));
    const efforts = new Map(list.map((r) => [r, r.own ? null : effortScore(r)]));
    const [k1, k2] = thirds([...kcals.values()]);
    const [e1, e2] = thirds([...efforts.values()]);
    for (const r of list) {
      const kcal = kcals.get(r);
      const eff = efforts.get(r);
      out.set(r, {
        type: typeOf(r),
        budget: r.budget_tier || '',
        feel: Number.isFinite(kcal) ? (kcal <= k1 ? 'light' : kcal >= k2 ? 'rich' : '') : '',
        effort: Number.isFinite(eff) ? (eff <= e1 ? 'easy' : eff >= e2 ? 'project' : 'some') : '',
        minutes: (Number(r.prep_minutes) || 0) + (Number(r.cook_minutes) || 0),
        kcal: Number.isFinite(kcal) ? Math.round(kcal) : null
      });
    }
  }
  return out;
}

/** "Light · Easy · 25 min · Fish". Pure. */
export function factLine(f) {
  if (!f) return '';
  const words = [];
  if (f.feel) words.push(f.feel === 'light' ? 'Light' : 'Rich');
  if (f.effort) words.push(EFFORTS.find((e) => e.value === f.effort).label);
  if (f.minutes) words.push(`${f.minutes} min`);
  words.push(TYPES.find((t) => t.value === f.type).label);
  return words.join(' · ');
}

/** Does a dish pass the chosen filters? Unknown feel or effort fails that filter. Pure. */
export function passes(f, { type = '', feel = '', effort = '', budget = '' } = {}) {
  if (!f) return false;
  if (type === 'vegetarian' && !(f.type === 'vegetarian' || f.type === 'vegan')) return false;
  if (type && type !== 'vegetarian' && f.type !== type) return false;
  if (feel && f.feel !== feel) return false;
  if (effort && f.effort !== effort) return false;
  if (budget && f.budget !== budget) return false;
  return true;
}

/**
 * What the ready-made menus say about dishes together.
 * @returns {{ together: Map<slug, Set<slug>>, occasions: Map<slug, Set<string>> }}
 */
export function menuLinks(docsByOccasion = {}) {
  const together = new Map();
  const occasions = new Map();
  const add = (m, k, v) => { if (!m.has(k)) m.set(k, new Set()); m.get(k).add(v); };
  for (const [occ, doc] of Object.entries(docsByOccasion)) {
    for (const menu of (doc && doc.menus) || []) {
      const dishes = (menu.courses || []).map((c) => c.recipe).filter(Boolean);
      for (const d of dishes) {
        add(occasions, d, occ);
        for (const e of dishes) if (e !== d) add(together, d, e);
      }
    }
  }
  return { together, occasions };
}

const SHORT = (name) => String(name || '').split(/ with | and |,/)[0].trim().toLowerCase();

/**
 * How well a dish goes with what is on the menu already.
 * @param {object} cand  candidate recipe
 * @param {object[]} chosen  recipes on the menu (other courses)
 * @param {{ factsOf: Map, links: object }} ctx
 * @returns {{ score: number, reasons: string[] }}
 */
export function goesWith(cand, chosen = [], { factsOf = new Map(), links = { together: new Map(), occasions: new Map() } } = {}) {
  let score = 0;
  const reasons = [];
  if (!cand || !chosen.length) return { score, reasons };
  const fc = factsOf.get(cand) || {};
  const stars = starsOf(cand);
  for (const other of chosen) {
    const fo = factsOf.get(other) || {};
    const otherName = SHORT(other.name);
    if (cand.slug && other.slug && (links.together.get(other.slug) || new Set()).has(cand.slug)) {
      score += 6; reasons.push(`served with ${otherName} in a ready-made menu`);
    } else if (cand.slug && other.slug) {
      const a = links.occasions.get(cand.slug); const b = links.occasions.get(other.slug);
      const shared = a && b ? [...a].filter((x) => b.has(x)) : [];
      if (shared.length) { score += 2; reasons.push(`the same ${shared[0] === 'bbq' ? 'barbecue' : shared[0]} table`); }
    }
    if (cand.cuisine && other.cuisine && cand.cuisine === other.cuisine) { score += 1.5; reasons.push(`${cand.cuisine} like ${otherName}`); }
    if (fo.feel === 'rich' && fc.feel === 'light') { score += 2; reasons.push(`light beside a rich ${other.course || 'dish'}`); }
    if (fo.feel === 'rich' && fc.feel === 'rich') score -= 2;
    if (fo.effort === 'project' && fc.effort === 'project') score -= 1.5;
    if (fo.effort === 'project' && fc.effort === 'easy') { score += 1; reasons.push(`easy, with ${otherName} to cook`); }
    const veggieTable = fo.type === 'vegetarian' || fo.type === 'vegan';
    if (other.course === 'main' && veggieTable && (fc.type === 'meat' || fc.type === 'fish')) score -= 10;
    if (other.course === 'main' && fo.type === 'vegan' && fc.type === 'vegetarian') score -= 3;
    if ((fc.type === 'fish' || fc.type === 'meat') && fc.type === fo.type) score -= 1;
    const shared = [...starsOf(other)].filter((s) => stars.has(s));
    if (shared.length) score -= Math.min(3, shared.length * 1.5);
  }
  return { score, reasons: [...new Set(reasons)].slice(0, 2) };
}

/**
 * The list for a course: filtered, searched, best first.
 * With dishes on the menu already, best means goes-well; otherwise dishes
 * the ready-made menus use come first, then by name.
 */
export function rankDishes(recipes = [], { course = '', term = '', filters = {}, chosen = [], factsOf = new Map(), links = { together: new Map(), occasions: new Map() }, limit = 40 } = {}) {
  const q = String(term || '').trim().toLowerCase();
  const scored = [];
  for (const r of recipes) {
    if (!r || !r.name) continue;
    // Your own: by the course you gave it (none reads as a main), or any course when you search by name.
    if (r.own ? ((r.course || 'main') !== course && !q) : r.course !== course) continue;
    if (q && !r.name.toLowerCase().includes(q)) continue;
    const f = factsOf.get(r);
    if (!passes(f, filters)) continue;
    const g = goesWith(r, chosen, { factsOf, links });
    const known = r.slug && links.occasions.has(r.slug) ? 0.5 : 0;
    const starts = q && r.name.toLowerCase().startsWith(q) ? 1 : 0;
    scored.push({ recipe: r, facts: f, score: g.score + known + starts - (r.own ? 0.25 : 0), reasons: g.reasons });
  }
  return scored.sort((a, b) => b.score - a.score || a.recipe.name.localeCompare(b.recipe.name)).slice(0, limit);
}
