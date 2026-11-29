// js/data/goingOut.js — 29 Nov 2026 v1
// v1: Going out, on the plan. Graeme, 29 Nov 2026: "I also need the option
// to add 'going out' to plans."
//
// A planned meal must point at a meal (weekly_meal_plan.meal_id is not
// null), so Going out is a meal of its own: no ingredients, no steps. That
// way it sits on the board, the list and Today like any other meal, and
// everything that reads ingredients already does the right thing with it:
// nothing goes on the shopping list, and the day's nutrition leaves it out
// (unknown, never zero) and says so.
//
// "Going out" alone, or "Going out · Nando's" with a place. One meal row per
// place, found again by name, so planning the same place twice reuses it.
// Kept out of every list of your meals (listMeals) — it isn't a recipe.

import { supabase } from '../supabaseClient.js';

export const GOING_OUT = 'Going out';
const SEP = ' · ';

/** True for a Going out meal, by its name. Pure. */
export function isGoingOut(mealOrName) {
  const name = typeof mealOrName === 'string' ? mealOrName : (mealOrName && mealOrName.name) || '';
  return name === GOING_OUT || name.startsWith(`${GOING_OUT}${SEP}`);
}

/** "Going out" or "Going out · Nando's". Pure. */
export function goingOutName(place = '') {
  const p = String(place || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  return p ? `${GOING_OUT}${SEP}${p}` : GOING_OUT;
}

/** The place, from the meal's name ('' for plain Going out). Pure. */
export function placeOf(name) {
  return isGoingOut(name) && name.includes(SEP) ? name.slice(name.indexOf(SEP) + SEP.length) : '';
}

/**
 * The Going out meal for a place, made the first time.
 * @returns {Promise<{ ok: boolean, data?: object, error?: Error }>}
 */
export async function goingOutMeal(place = '') {
  const name = goingOutName(place);
  const found = await supabase.from('meals').select('id, name, default_serves, dietary_tags, library_ref').eq('name', name).limit(1);
  if (found.error) return { ok: false, error: found.error };
  if (found.data && found.data.length) return { ok: true, data: found.data[0] };
  const made = await supabase.from('meals').insert({
    name, default_serves: 1, meal_type: null, default_slot: null, dietary_tags: [],
    method_note: 'Eating out: nothing to buy, and not counted in nutrition.'
  }).select('id, name, default_serves, dietary_tags, library_ref').single();
  if (made.error) return { ok: false, error: made.error };
  return { ok: true, data: made.data };
}
