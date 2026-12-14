// js/lib/stepWords.js — 14 Dec 2026 v2
// v2: names that turned round badly. "Butter, block" read "block butter";
//     now "butter". How it's sold (block, jar, takeaway) is dropped; a long
//     note ("Tuna, tinned in spring water") stays after the food in the
//     ingredients and is left out of the steps ("drain the tuna").
// v1 (friction trace N7): one way to read a library step's {{ing:…}} words,
// shared by the recipe page and the cook-it-all timeline. Before, the
// timeline had no names to hand and printed the library's internal ones
// ("potato large", "stock vegetable", "butter block"), while the recipe
// page said "large potato" and "vegetable stock" for the same step.

import { ovenWords } from './oven.js';

/**
 * Reference names are written for a shopping list: "Oats, rolled",
 * "Milk, semi-skimmed". In a recipe they read "rolled oats". One comma is
 * turned round; anything more complicated is left exactly as written. Pure.
 */
export function cookingName(name, { inStep = false } = {}) {
  const whole = String(name || '');
  if (RENAMED[whole]) return RENAMED[whole];
  const parts = whole.split(',').map((p) => p.trim()).filter(Boolean);
  if (parts.length !== 2) return whole;
  const [food, note] = parts;
  if (HOW_SOLD.has(note.toLowerCase())) return food;
  // "tinned in spring water", "made from granules": too long to go in front.
  if (/\b(in|from|with)\b/i.test(note)) return inStep ? food : `${food} (${note.toLowerCase()})`;
  const turned = `${note} ${food.charAt(0).toLowerCase()}${food.slice(1)}`;
  return turned.charAt(0).toUpperCase() + turned.slice(1);
}

/** How a food is sold, which a recipe does not need to say. */
const HOW_SOLD = new Set(['block', 'jar', 'ready meal', 'takeaway', 'from the chip shop']);

/** Names no rule reads well. */
const RENAMED = {
  'Bread, white sliced loaf': 'White sliced bread',
  'Beer, lager': 'Lager'
};

/** A library step in words: each {{ing:ref}} is the food's cooking name. Pure. */
export function stepWords(text, refMap = new Map()) {
  return ovenWords(String(text || '').replace(/\{\{ing:([a-z0-9-]+)\}\}/gi, (_, slug) => {
    const entry = refMap.get(slug);
    return entry ? cookingName(entry.name, { inStep: true }).toLowerCase() : slug.replace(/-/g, ' ');
  }));
}
