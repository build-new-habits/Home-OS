// js/data/smartChoice.js — 4 Dec 2026 v1
// v1: confirming a smart choice on Shop (Hearth; rules in lib/smartChoice.js).
// The vague line becomes the kinds chosen, the amount shared between them,
// and the choice is remembered for the next list built from the plan.

import { supabase } from '../supabaseClient.js';
import { listFoods, createFood } from './foods.js';
import { addItem } from './shopping.js';
import { writeChoice, shareOf } from '../lib/smartChoice.js';

function norm(name = '') {
  return String(name || '').toLowerCase().replace(/[^a-z\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Each name's food, made the first time it is needed. */
export async function foodsNamed(names = [], category = null) {
  const all = await listFoods();
  if (!all.ok) return all;
  const byName = new Map((all.data || []).map((f) => [norm(f.name), f]));
  const out = [];
  for (const name of names) {
    let food = byName.get(norm(name));
    if (!food) {
      const made = await createFood({ name, category: category || undefined });
      if (!made.ok || made.queued) return { ok: false, error: made.error || new Error('Adding that needs a signal.') };
      food = made.data;
      byName.set(norm(name), food);
    }
    out.push(food);
  }
  return { ok: true, data: out };
}

/**
 * The line becomes the kinds chosen.
 * @param {object} line  a shopping_list_items row with foods embedded
 * @param {string} key   the vague word ('potatoes')
 * @param {string[]} names  the kinds chosen, 1 to 4
 */
export async function confirmChoice(line, key, names = []) {
  if (!line || !names.length) return { ok: false, error: new Error('Choose one first.') };
  const foods = await foodsNamed(names, line.foods && line.foods.category);
  if (!foods.ok) return foods;
  const qty = shareOf(line.qty_needed, foods.data.length);
  const first = await supabase.from('shopping_list_items')
    .update({ food_id: foods.data[0].id, qty_needed: line.qty_needed == null ? null : qty })
    .eq('id', line.id).select().single();
  if (first.error) return { ok: false, error: first.error };
  for (const food of foods.data.slice(1)) {
    const more = await addItem({ food_id: food.id, qty_needed: line.qty_needed == null ? null : qty, unit: line.unit || 'item', source: line.source || 'usual' });
    if (!more.ok) return more;
  }
  writeChoice(key, names);
  return { ok: true, data: foods.data };
}
