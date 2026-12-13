// js/data/mealDoor.js — 13 Dec 2026 v1
// v1 (friction trace N1, N2): one answer, everywhere, to "what does opening
// this meal do?". The plate's big button, Today's card and Kitchen's
// Tonight card all ask here, so a meal never opens one way from one screen
// and another way from the next.
//   • One thing to cook, with a recipe: that recipe's page ("Open the recipe").
//   • Two or more things: the timeline ("Cook it all, in order").
//   • One thing with only quick steps: the timeline, which shows them.
// The main leads: the first real recipe, not a side or a basic.

import { isGoingOut } from './goingOut.js';
import { isIdea } from './mealIdeas.js';
import { isLeftover } from './mealPlan.js';
import { cookHref, isSideMeal } from '../lib/plate.js';

export const OPEN_ONE = 'Open the recipe';
export const OPEN_ALL = 'Cook it all, in order';

/** A planned meal's recipe page, or null when it has none. Leftovers open without &e (nothing to buy). Pure. */
export function recipePageFor(entry) {
  const meal = entry && entry.meals;
  if (!meal || isGoingOut(meal) || isIdea(meal)) return null;
  const planned = entry.id && !isLeftover(entry) ? `&e=${encodeURIComponent(entry.id)}` : '';
  if (meal.library_ref) return `#/recipe?r=${encodeURIComponent(meal.library_ref)}${planned}`;
  if (meal.id) return `#/recipe?m=${encodeURIComponent(meal.id)}${planned}`;
  return null;
}

/** The main of a meal's planned things: the first real recipe, else the first thing. Pure. */
export function mainOf(here = []) {
  const cookable = here.filter((e) => e && !isGoingOut(e.meals));
  return cookable.find((e) => !isSideMeal(e.meals, isIdea)) || cookable[0] || here[0] || null;
}

/**
 * Where "open" goes for one meal (a day's dinner, say), and what the button
 * says. `here` is everything planned in that slot on that day. Pure.
 * → { href, text, kind: 'recipe' | 'timeline' | 'none', main, count }
 */
export function mealDoor(here = [], iso, slot) {
  const toCook = here.filter((e) => e && !isGoingOut(e.meals));
  const main = mainOf(here);
  if (!toCook.length) return { href: null, text: '', kind: 'none', main, count: 0 };
  if (toCook.length === 1) {
    const page = recipePageFor(toCook[0]);
    if (page) return { href: page, text: OPEN_ONE, kind: 'recipe', main, count: 1 };
    return { href: cookHref(iso, slot), text: OPEN_ONE, kind: 'timeline', main, count: 1 };
  }
  return { href: cookHref(iso, slot), text: OPEN_ALL, kind: 'timeline', main, count: toCook.length };
}
