// js/data/recipeRepair.js — 29 Nov 2026 v1
// v1: recipes saved before the importer knew "heaped tbsp", "cloves garlic",
// "head cauliflower", "small bunch" or "500g carton passata" are read again
// with today's rules, once, and their ingredients fixed where that now
// finds a food with figures.
//
// Graeme, 29 Nov 2026: "How can we fix the recipes I've already done?"
//
// ---- What it touches, and what it never does ----
// Only an ingredient whose food has NO calories: one the importer could not
// match. A food with figures (typed, scanned or from the reference) is
// never changed. The saved row is turned back into the line a cook would
// write ("2 heaped tbsp tikka masala paste", "225 g paneer cut into
// cubes"), parsed again by parseIngredientLine, and matched again by
// resolveName. Only a match to a food with figures is written; anything
// else is left exactly as it was. The old food stays in your foods.
//
// An ingredient the recipe gave no amount for ("raita, to serve") stays
// without one: the original page is the only place that amount could come
// from, and inventing one is the guessing this app does not do.
//
// Runs once per REPAIR_VERSION on this phone. If it cannot finish (offline,
// a write refused), it runs again next time.

import { supabase } from '../supabaseClient.js';
import { readAll } from '../lib/readAll.js';
import { toStorage, ingredientLine } from '../lib/units.js';
import { referenceBySlug } from './foodReference.js';
import { listFoods } from './foods.js';
import { parseIngredientLine, buildNameIndex, resolveName, normalise, foodFor } from './ownRecipe.js';

export const REPAIR_VERSION = 1;
const DONE_KEY = 'home-os-recipe-repair';

/** "1/4 of what?": these rows came from a line with no amount. Pure. */
function unmeasured(row) {
  const line = String(row.display_text || '').trim();
  return row.unit === 'item' && Number(row.quantity_g) === 1 && Boolean(line) && !/^[\d½¼¾⅓⅔⅛]/.test(line);
}

/** The line a cook would have written, rebuilt from a saved row. Pure. */
export function lineFor(row, foodName) {
  const name = String(foodName || '').trim();
  if (!name) return '';
  if (unmeasured(row)) return name;
  const q = Number(row.quantity_g);
  if (!(q > 0)) return name;
  const n = Math.round(q * 100) / 100;
  if (row.unit === 'g') return `${n}g ${name}`;
  if (row.unit === 'ml') return `${n}ml ${name}`;
  return `${n} ${name}`;
}

/**
 * What one row should become, or null to leave it. Pure, given the index.
 * @returns {{ name: string, quantity_g: number, unit: string, entry: object } | null}
 */
export function repairFor(row, food, index) {
  if (!food || food.calories_per_100g !== null && food.calories_per_100g !== undefined) return null;
  const parsed = parseIngredientLine(lineFor(row, food.name));
  if (!parsed || !parsed.name) return null;
  const hit = resolveName(parsed.name, index);
  if (!hit || !hit.entry || hit.entry.calories_per_100g === null || hit.entry.calories_per_100g === undefined) return null;
  if (hit.foodId && hit.foodId === food.id) return null;
  const stored = parsed.quantity === '' ? null : toStorage(parsed.quantity, parsed.unit);
  const quantity_g = stored && stored.value > 0 ? stored.value : 1;
  const unit = stored && stored.value > 0 ? stored.unit : 'item';
  return { name: parsed.name, quantity_g, unit, entry: hit.entry };
}

let running = null;

/**
 * Tidy every saved recipe's unmatched ingredients, once.
 * @returns {Promise<{ ok: boolean, fixed: number, meals: number, skipped?: boolean }>}
 */
export function tidyImported({ force = false } = {}) {
  if (running) return running;
  running = (async () => {
    try { if (!force && localStorage.getItem(DONE_KEY) === String(REPAIR_VERSION)) return { ok: true, fixed: 0, meals: 0, skipped: true }; } catch { /* run */ }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return { ok: false, fixed: 0, meals: 0 };

    const [refs, foods, rows] = await Promise.all([
      referenceBySlug().catch(() => new Map()),
      listFoods().catch(() => ({ ok: false })),
      readAll(() => supabase.from('meal_ingredients')
        .select('id, meal_id, food_id, quantity_g, unit, display_text, foods(id, name, calories_per_100g)')
        .order('created_at', { ascending: true }).order('id', { ascending: true }))
    ]);
    if (!foods || !foods.ok || !rows.ok || !refs.size) return { ok: false, fixed: 0, meals: 0 };

    const index = buildNameIndex([...refs.values()], foods.data || []);
    const foodsByName = new Map((foods.data || []).map((f) => [normalise(f.name), f]));
    let fixed = 0;
    let failed = 0;
    const meals = new Set();
    for (const row of rows.data || []) {
      const change = repairFor(row, row.foods, index);
      if (!change) continue;
      const food = await foodFor(change.name, index, foodsByName);
      if (!food.ok) { failed += 1; continue; }
      const { error } = await supabase.from('meal_ingredients').update({
        food_id: food.id,
        quantity_g: change.quantity_g,
        unit: change.unit,
        display_text: ingredientLine(change.quantity_g, change.unit, change.entry)
      }).eq('id', row.id);
      if (error) { failed += 1; continue; }
      fixed += 1;
      meals.add(row.meal_id);
    }
    if (!failed) { try { localStorage.setItem(DONE_KEY, String(REPAIR_VERSION)); } catch { /* fine */ } }
    return { ok: !failed, fixed, meals: meals.size };
  })().finally(() => { running = null; });
  return running;
}
