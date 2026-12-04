// js/data/mealIdeas.js — 4 Dec 2026 v3
// v3: an item on a plate can carry your own quick steps (meal_steps rows).
// v1: an idea on the plan, without a recipe (Hearth). Graeme, 29 Nov 2026:
// "I need to put ideas down for foods even if I don't have a recipe. This is
// particularly for future meals."
//
// An idea is a meal row marked by its method_note (IDEA_NOTE), so it sits
// on the board, Today and the list like any meal. It may carry what it
// needs, one line each ("turkey crown", "1.5kg potatoes"): those go on the
// shopping list when its week comes. It is never counted in nutrition — a
// name and a few things to buy are not a portion — and the plan says so.
// "Find a recipe" swaps the idea for a recipe; the idea row is left for
// history, and kept out of every list of your meals.

import { supabase } from '../supabaseClient.js';
import { emptyDraft, newIngredient, parseIngredientLine, saveDraft, buildNameIndex } from './ownRecipe.js';
import { referenceBySlug } from './foodReference.js';
import { listFoods } from './foods.js';

export const IDEA_NOTE = 'An idea for the plan, not a recipe yet.';
const MAX_NEEDS = 12;

/** True for an idea, by its note. Pure. */
export function isIdea(meal) {
  return Boolean(meal) && meal.method_note === IDEA_NOTE;
}

/** "turkey crown\n\n1.5kg potatoes" → parsed lines, at most 12. Pure. */
export function needsFrom(text) {
  return String(text || '').split(/\n+/).map((t) => t.trim()).filter(Boolean).slice(0, MAX_NEEDS)
    .map((line) => {
      const p = parseIngredientLine(line);
      return p && p.name ? { name: p.name, quantity: p.quantity, unit: p.unit } : { name: line, quantity: '', unit: 'item' };
    });
}

/** The recipe draft an idea is saved as. Pure. */
export function ideaDraft(name, needs) {
  return { ...emptyDraft(), name: String(name || '').trim().slice(0, 120), serves: 1, note: IDEA_NOTE,
    ingredients: needs.map((n) => newIngredient({ name: n.name, quantity: n.quantity, unit: n.unit || 'item' })), steps: [] };
}

/**
 * Save an idea.
 * @returns {Promise<{ ok: boolean, data?: object, error?: Error }>}
 */
export async function createIdea(name, needsText = '') {
  const title = String(name || '').trim().slice(0, 120);
  if (!title) return { ok: false, error: new Error('Give the idea a name.') };
  const needs = needsFrom(needsText);
  if (!needs.length) {
    const made = await supabase.from('meals').insert({
      name: title, default_serves: 1, meal_type: null, default_slot: null, dietary_tags: [], method_note: IDEA_NOTE
    }).select('id, name, default_serves, dietary_tags, library_ref, method_note').single();
    if (made.error) return { ok: false, error: made.error };
    return { ok: true, data: made.data };
  }
  const [refs, foods] = await Promise.all([referenceBySlug().catch(() => new Map()), listFoods().catch(() => ({ ok: false }))]);
  const index = buildNameIndex([...refs.values()], foods && foods.ok ? foods.data : []);
  const out = await saveDraft(ideaDraft(title, needs), index);
  if (!out.ok) return out;
  return { ok: true, data: { id: out.data.id, name: out.data.name || title, default_serves: 1, dietary_tags: [], library_ref: null, method_note: IDEA_NOTE } };
}

/**
 * v2: a side for the plan (chips, peas, a salad). The same name is reused,
 * so "Chips" is one idea however often it is planned, not one a night.
 * @returns {Promise<{ ok: boolean, data?: object, error?: Error }>}
 */
export async function sideIdea(name) {
  const title = String(name || '').trim().slice(0, 120);
  if (!title) return { ok: false, error: new Error('Give the side a name.') };
  try {
    const found = await supabase.from('meals').select('id, name, default_serves, dietary_tags, library_ref, method_note')
      .eq('method_note', IDEA_NOTE).ilike('name', title.replace(/[%_\\]/g, (c) => `\\${c}`)).limit(1);
    if (!found.error && found.data && found.data[0]) return { ok: true, data: found.data[0] };
  } catch { /* make a new one */ }
  return createIdea(title);
}

/**
 * v3: your own quick steps for an item ("cut into florets", 2 min). They
 * replace whatever the item had, so the steps are remembered with the name.
 * @param {string} mealId  an idea's meal id
 * @param {{ instruction: string, duration_min: number|null }[]} steps  from cleanSteps
 */
export async function saveIdeaSteps(mealId, steps = []) {
  if (!mealId) return { ok: false, error: new Error('No item to save steps for.') };
  const gone = await supabase.from('meal_steps').delete().eq('meal_id', mealId);
  if (gone.error) return { ok: false, error: gone.error };
  if (!steps.length) return { ok: true, data: [] };
  const rows = steps.map((s, i) => ({ meal_id: mealId, step_number: i + 1, instruction: s.instruction, duration_min: s.duration_min || null }));
  const made = await supabase.from('meal_steps').insert(rows).select();
  if (made.error) return { ok: false, error: made.error };
  return { ok: true, data: made.data || [] };
}
