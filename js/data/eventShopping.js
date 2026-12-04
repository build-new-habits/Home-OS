// js/data/eventShopping.js — 4 Dec 2026 v1
// v1: shopping days for an event list (Graeme, 4 Dec 2026: "Lists are for
// events like planning meals over Christmas, but I should be able to assign
// shopping days too").
//
// ---- What it does ----
// A list's meals that are on days (Christmas Eve fish pie, Christmas dinner,
// Boxing Day leftovers) need buying. You set the days you will shop for
// them: a big shop on the 19th, fresh things on the 23rd. Each thing the
// meals need goes on one of those days, and you can move any of them. When
// you are ready, "Put on the shopping list" adds that day's things.
//
// Which day: anything you moved yourself stays where you put it. Otherwise
// on Free, the first shopping day that is not after the meal. On Hearth,
// fresh things (herbs, fish, salad) go on the latest day that is still
// close enough for them to be at their best; everything else on the first.
//
// The meals of a list with shopping days are bought this way, not by the
// everyday list built from the plan (data/planShopping.js leaves them out),
// so nothing is bought twice.

import { listPlan } from './mealPlan.js';
import { ingredientsForEntries } from './plannedIngredients.js';
import { listStock } from './pantry.js';
import { listFoods } from './foods.js';
import { getHousehold } from './household.js';
import { addItem } from './shopping.js';
import { computeShortfall } from '../lib/shortfall.js';
import { keepsFor, entryIso } from '../lib/prepAhead.js';
import { itemsOf, isPlaced, planKeys, daysFrom, updateList, cleanShopping, readListsNow } from './planLists.js';
import { requestListSync } from './listSync.js';

/** Plan entry ids of every list that has shopping days. Pure. */
export function eventEntryIds(lists = [], items = []) {
  const ids = new Set();
  for (const list of lists) {
    if (list.archived || !list.shopping || !list.shopping.days || !list.shopping.days.length) continue;
    for (const item of itemsOf(items, list.id)) if (isPlaced(item)) ids.add(item.placed_entry_id);
  }
  return ids;
}

/** The same, from the phone's copy of the lists. */
export function eventEntryIdsNow() {
  try {
    const { lists, items } = readListsNow();
    return eventEntryIds(lists, items);
  } catch { return new Set(); }
}

/**
 * Which shopping day a thing goes on. Pure.
 * @param {string} foodId
 * @param {string|null} need  the first day it is eaten
 * @param {object[]} days  the list's shopping days, soonest first
 * @param {object} moved  { foodId: dayId }
 * @param {{ keeps?: number|null, auto?: boolean }} opts
 * @returns {string} a day id
 */
export function dayFor(foodId, need, days = [], moved = {}, { keeps = null, auto = false } = {}) {
  if (!days.length) return '';
  if (moved[foodId] && days.some((d) => d.id === moved[foodId])) return moved[foodId];
  const before = need ? days.filter((d) => d.on <= need) : days;
  if (!before.length) return days[0].id;
  if (!auto || !keeps || !need) return before[0].id;
  // Hearth: the earliest day that is still close enough for it to keep.
  const fresh = before.find((d) => daysFrom(d.on, need) <= keeps);
  return (fresh || before[before.length - 1]).id;
}

/** "1 Saturday shop, 12 things" words for a day. Pure. */
export function countWords(n) {
  return n === 0 ? 'nothing yet' : `${n} ${n === 1 ? 'thing' : 'things'}`;
}

/**
 * Everything a list's meals need, each on its shopping day.
 * @returns {Promise<{ ok: boolean, data?: { lines: object[], byDay: Map, noRecipe: string[], unplaced: number }, error?: Error }>}
 */
export async function eventShopping(list, allItems, { auto = false } = {}) {
  const shopping = cleanShopping(list && list.shopping);
  const items = itemsOf(allItems, list.id);
  const placed = items.filter(isPlaced);
  const unplaced = items.length - placed.length;
  if (!shopping) return { ok: true, data: { lines: [], byDay: new Map(), noRecipe: [], unplaced } };
  const weeks = [...new Set(placed.map((i) => (planKeys(i.placed_on) || {}).week_start).filter(Boolean))];
  const wanted = new Set(placed.map((i) => i.placed_entry_id));
  const entries = [];
  for (const week of weeks) {
    const res = await listPlan(week);
    if (!res.ok) return res;
    for (const e of res.data || []) if (wanted.has(e.id)) entries.push(e);
  }
  const [ings, pantry, foods, household] = await Promise.all([
    ingredientsForEntries(entries, { awaitRepair: true }), listStock(), listFoods(), getHousehold().catch(() => ({ ok: false }))
  ]);
  if (!ings.ok || !pantry.ok || !foods.ok) return { ok: false, error: ings.error || pantry.error || foods.error };
  const { items: needs } = computeShortfall({
    plan: entries, ingredients: ings.data || [], pantry: pantry.data || [], foods: foods.data || [],
    todayISO: new Date().toISOString().slice(0, 10), householdMembers: household.ok ? household.data.members : []
  });
  // When each food is first eaten.
  const dayOfMeal = new Map();
  for (const e of entries) {
    const iso = entryIso(e);
    if (iso && (!dayOfMeal.has(e.meal_id) || iso < dayOfMeal.get(e.meal_id))) dayOfMeal.set(e.meal_id, iso);
  }
  const firstNeed = new Map();
  for (const row of ings.data || []) {
    const iso = dayOfMeal.get(row.meal_id);
    if (iso && row.food_id && (!firstNeed.has(row.food_id) || iso < firstNeed.get(row.food_id))) firstNeed.set(row.food_id, iso);
  }
  const withIngredients = new Set((ings.data || []).map((r) => r.meal_id));
  const noRecipe = entries.filter((e) => !withIngredients.has(e.meal_id)).map((e) => (e.meals && e.meals.name) || 'A meal');
  const lines = needs.filter((n) => n.food && n.food.id && n.shortfall > 0).map((n) => {
    const need = firstNeed.get(n.food.id) || null;
    const day = dayFor(n.food.id, need, shopping.days, shopping.moved, { keeps: keepsFor(n.food.name || ''), auto });
    return { food: n.food, unit: n.unit, qty: n.shortfall, need, day };
  });
  const byDay = new Map(shopping.days.map((d) => [d.id, []]));
  for (const line of lines) if (byDay.has(line.day)) byDay.get(line.day).push(line);
  return { ok: true, data: { lines, byDay, noRecipe: [...new Set(noRecipe)], unplaced } };
}

// ---- Changing the days -------------------------------------------------------

function nextShopping(list) {
  return cleanShopping(list.shopping) || { days: [], moved: {} };
}

export async function addShopDay(list, { on, label }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(on || ''))) return { ok: false, error: new Error('Choose a day.') };
  const s = nextShopping(list);
  if (s.days.length >= 4) return { ok: false, error: new Error('Four shopping days at most.') };
  if (s.days.some((d) => d.on === on)) return { ok: false, error: new Error('There is already a shopping day then.') };
  s.days.push({ id: `${on}-${Math.random().toString(36).slice(2, 6)}`, on, label: String(label || '').trim() || 'Shop', sent_at: null });
  const res = await updateList(list.id, { shopping: s });
  requestListSync();
  return res;
}

export async function removeShopDay(list, dayId) {
  const s = nextShopping(list);
  s.days = s.days.filter((d) => d.id !== dayId);
  const res = await updateList(list.id, { shopping: s.days.length ? s : null });
  requestListSync();
  return res;
}

export async function moveToDay(list, foodIds = [], dayId) {
  const s = nextShopping(list);
  for (const id of foodIds) s.moved[id] = dayId;
  return updateList(list.id, { shopping: s });
}

/** Puts a day's things on the shopping list, and notes that it has. */
export async function sendDay(list, dayId, lines = []) {
  let added = 0;
  for (const line of lines) {
    const res = await addItem({ food_id: line.food.id, qty_needed: line.qty, unit: line.unit, source: 'holiday' });
    if (res.ok) added += 1;
  }
  const s = nextShopping(list);
  const day = s.days.find((d) => d.id === dayId);
  if (day && added) day.sent_at = new Date().toISOString();
  await updateList(list.id, { shopping: s });
  return { ok: added > 0 || !lines.length, data: { added } };
}
