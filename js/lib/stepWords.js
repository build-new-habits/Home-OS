// js/lib/stepWords.js — 14 Dec 2026 v1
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
export function cookingName(name) {
  const parts = String(name || '').split(',').map((p) => p.trim()).filter(Boolean);
  if (parts.length !== 2) return String(name || '');
  const turned = `${parts[1]} ${parts[0].charAt(0).toLowerCase()}${parts[0].slice(1)}`;
  return turned.charAt(0).toUpperCase() + turned.slice(1);
}

/** A library step in words: each {{ing:ref}} is the food's cooking name. Pure. */
export function stepWords(text, refMap = new Map()) {
  return ovenWords(String(text || '').replace(/\{\{ing:([a-z0-9-]+)\}\}/gi, (_, slug) => {
    const entry = refMap.get(slug);
    return entry ? cookingName(entry.name).toLowerCase() : slug.replace(/-/g, ' ');
  }));
}
