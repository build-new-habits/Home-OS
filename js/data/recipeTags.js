// js/data/recipeTags.js — 13 Dec 2026 v2
// v2: "Budget" visible on budget cards.
// v1: cost, knives, prep and cook, kcal and the new collections (Healthy
//     meals, Bake & make) for every library recipe (Graeme, 10 Dec 2026).
//
// The tags live in data/recipe_tags.json, built by
// scripts/build_recipe_tags.mjs from the recipe files and the food list.
// They sit in their own file so that the recipe files, which the 3-hourly
// detail rewrite works through, are never touched by this.
//
// ---- How a card reads ----
// £ / ££ / £££           budget, moderate cost, more expensive
// 1 / 2 / 3 knives       kids can help, steady, tricky
// Prep · Cook            hands-on time, then time on the heat
// kcal                   per serving, from the ingredients
// Every mark has its word beside it, so nothing depends on a symbol alone.
// ("Kids can help", not "Easy": the brand guide never says easy.)

import { el } from '../lib/dom.js';

const TAGS_URL = new URL('../../data/recipe_tags.json', import.meta.url).href;
let cache = null;

/** Every recipe's tags, by slug. Empty if the file cannot be read. */
export async function loadTags() {
  if (cache) return cache;
  try {
    const response = await fetch(TAGS_URL);
    if (!response.ok) return new Map();
    const doc = await response.json();
    cache = new Map(Object.entries((doc && doc.recipes) || {}));
    return cache;
  } catch {
    return new Map();
  }
}

/** For tests: put tags in place without a fetch. */
export function setTagsForTests(entries) {
  cache = entries instanceof Map ? entries : new Map(Object.entries(entries || {}));
}

export const COLLECTIONS = Object.freeze([
  { value: 'healthy-breakfast', label: 'Healthy breakfasts', group: 'Healthy meals' },
  { value: 'healthy-lunch', label: 'Healthy lunches', group: 'Healthy meals' },
  { value: 'healthy-main', label: 'Healthy dinners', group: 'Healthy meals' },
  { value: 'healthy-snack', label: 'Healthy snacks', group: 'Healthy meals' },
  { value: 'protein-bars', label: 'Protein bars', group: 'Bake & make' },
  { value: 'cakes', label: 'Cakes', group: 'Bake & make' },
  { value: 'flapjacks', label: 'Flapjacks', group: 'Bake & make' },
  { value: 'festive-nibbles', label: 'Festive nibbles', group: 'Bake & make' },
  { value: 'truffles', label: 'Truffles and sweet treats', group: 'Bake & make' },
  { value: 'savoury-nibbles', label: 'Savoury nibbles', group: 'Bake & make' },
  { value: 'lunch-boxes', label: 'Lunch boxes', group: 'Bake & make' },
  { value: 'grazing-boards', label: 'Grazing boards', group: 'Bake & make' },
  { value: 'bag-proof', label: 'Bag-proof lunch boxes', group: 'For the day', flag: true },
  { value: 'before-sport', label: 'Before sport', group: 'For the day', flag: true },
  { value: 'after-sport', label: 'After sport', group: 'For the day', flag: true }
]);

export const KCAL_CAPS = Object.freeze([300, 400, 500, 600]);

export const COST_MARKS = Object.freeze(['', '£', '££', '£££']);
export const COST_WORDS = Object.freeze(['', 'Budget', 'Moderate cost', 'More expensive']);
export const KNIFE_WORDS = Object.freeze(['', 'Kids can help', 'Steady', 'Tricky']);

/** Is this recipe in a collection (or carrying a flag such as before-sport)? */
export function inCollection(tag, key) {
  if (!tag || !key) return false;
  return (tag.collections || []).includes(key) || (tag.flags || []).includes(key);
}

export function hasFlag(tag, flag) {
  return Boolean(tag && (tag.flags || []).includes(flag));
}

/** The collections whose name contains every word searched for. */
export function collectionsForTerm(term) {
  const words = String(term || '').toLowerCase().split(/\s+/).filter((w) => w.length > 2);
  if (!words.length) return [];
  return COLLECTIONS.filter((c) => {
    const hay = `${c.label} ${c.group} ${c.value.replace(/-/g, ' ')}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  }).map((c) => c.value);
}

/** "Prep 10 min · Cook 25 min", "No cooking" when there is none. */
export function timeWords(tag) {
  if (!tag) return '';
  const parts = [];
  if (tag.prep) parts.push(`Prep ${tag.prep} min`);
  parts.push(tag.cook ? `Cook ${tag.cook} min` : 'No cooking');
  return parts.join(' · ');
}

const SVG = 'http://www.w3.org/2000/svg';

function knifeIcon() {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('width', '16');
  svg.setAttribute('height', '16');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('focusable', 'false');
  for (const d of ['M4 20l7-7', 'M11 13c3-4 7-8 9-9 0 3-3 9-6 12z']) {
    const p = document.createElementNS(SVG, 'path');
    p.setAttribute('d', d);
    svg.appendChild(p);
  }
  return svg;
}

/**
 * The card marks as one line: £ · knives and their word · times · kcal.
 * The £ and the knives are hidden from screen readers; their words are read.
 */
export function cardMarks(tag) {
  const line = el('span', { class: 'recipe-marks' });
  if (!tag) return line;
  const cost = el('span', { class: 'recipe-mark recipe-mark-cost' });
  cost.appendChild(el('span', { 'aria-hidden': 'true', text: COST_MARKS[tag.cost] || '££' }));
  // v2 (13 Dec 2026): "Budget" is said out loud on the card too, so a
  // cheap dinner stands out when scrolling; the others stay as marks.
  cost.appendChild(el('span', { class: tag.cost === 1 ? '' : 'visually-hidden', text: tag.cost === 1 ? ' Budget' : (COST_WORDS[tag.cost] || 'Moderate cost') }));
  const knives = el('span', { class: 'recipe-mark recipe-mark-knives' });
  const icons = el('span', { class: 'recipe-knives', 'aria-hidden': 'true' });
  for (let i = 0; i < (tag.knives || 1); i++) icons.appendChild(knifeIcon());
  knives.append(icons, el('span', { text: KNIFE_WORDS[tag.knives] || KNIFE_WORDS[1] }));
  line.append(cost, knives, el('span', { class: 'recipe-mark', text: timeWords(tag) }));
  if (tag.kcal) line.appendChild(el('span', { class: 'recipe-mark recipe-mark-kcal', text: `${tag.kcal} kcal` }));
  return line;
}
