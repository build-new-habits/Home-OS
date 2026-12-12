// js/data/toMake.js — 12 Dec 2026 v1
// v1: things to make, which are not a meal on a day (Graeme, 12 Dec 2026).
//
// "I don't get the option of just doing some baking or some cooking, which
// is not a lunch or a dinner or a breakfast." "I might make today's dinner
// and Wednesday's at the same time." "I might want to make some mince pies,
// but I won't want to eat them today." "I want to make something this week;
// I haven't decided which day."
//
// So cooking and eating are two things. A recipe can go on "To make" for a
// day (the day you cook or bake it), or for this week with no day yet. If
// it is a meal you will eat on another day, that day gets it as already
// cooked (a leftover entry), so it is bought and cooked once.
//
// Kept as a household "To make" list in plan_lists (kind 'things', so it is
// not in the eating pool), synced like any list, with no new database
// column: the day lives in the item's group, as a date ("2026-12-13") or
// "this-week". Ticked done once made. Its ingredients join the shopping list
// (data/listSync.js) until it is made.

import { readListsNow, loadLists, createList, addItems, setGroup, setItemsDone, removeItems, itemsOf, planKeys, addDays } from './planLists.js';

export const TO_MAKE_TITLE = 'To make';
export const THIS_WEEK = 'this-week';
const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** The day an item is made on, or '' for this week, no day yet. Pure. */
export function makeDayOf(item) {
  const g = String((item && item.group_name) || '');
  return ISO.test(g) ? g : '';
}

/** The To make list in a lists state, or null. Pure. */
export function toMakeListOf(lists = []) {
  return lists.find((l) => !l.archived && l.title === TO_MAKE_TITLE && l.kind === 'things') || null;
}

/** Everything still to make, soonest first; "this week" ones last. Made ones within the last day stay, ticked. Pure. */
export function toMakeItems(state, todayIso) {
  const list = toMakeListOf(state.lists || []);
  if (!list) return [];
  const yesterday = addDays(todayIso, -1);
  return itemsOf(state.items || [], list.id)
    .filter((i) => {
      const day = makeDayOf(i);
      if (i.done) return day ? day >= yesterday : false;
      // Not made and its day has gone: it is still to make, shown today.
      return true;
    })
    .sort((a, b) => String(makeDayOf(a) || '9999').localeCompare(String(makeDayOf(b) || '9999')));
}

/** To make on one day (anything overdue and not made shows on today). Pure. */
export function makeOn(items, iso, todayIso) {
  return items.filter((i) => {
    const day = makeDayOf(i);
    if (!day) return false;
    if (day === iso) return true;
    return iso === todayIso && day < todayIso && !i.done;
  });
}

/** This week, no day yet. Pure. */
export function makeSometime(items) {
  return items.filter((i) => !makeDayOf(i) && !i.done);
}

async function ensureList() {
  await loadLists().catch(() => null);
  const have = toMakeListOf(readListsNow().lists || []);
  if (have) return { ok: true, data: have };
  return createList({ title: TO_MAKE_TITLE, kind: 'things' });
}

/**
 * Puts something on To make.
 * @param {{ id?: string, name: string, slug?: string }} meal
 * @param {string} on  the day it is made (ISO), or '' for this week, no day yet
 */
export async function addToMake(meal, on = '') {
  if (!meal || !meal.name) return { ok: false, error: new Error('Nothing to make.') };
  const list = await ensureList();
  if (!list.ok) return list;
  return addItems(list.data.id, '', {
    group_name: ISO.test(on) ? on : THIS_WEEK,
    meal: { id: meal.id || null, name: meal.name, slug: meal.slug || null }
  });
}

/** Sets or clears the day something is made. */
export function setMakeDay(id, on = '') {
  return setGroup([id], ISO.test(on) ? on : THIS_WEEK);
}

export function markMade(id, made = true) {
  return setItemsDone([id], made);
}

export function dropFromMake(id) {
  return removeItems([id]);
}

/**
 * What the shopping list should buy for To make: not made yet, with a
 * recipe, made today or later (or this week). Shaped like plan entries, so
 * the shortfall maths treats them like any meal. Pure.
 */
export function makeEntries(state, todayIso) {
  return toMakeItems(state, todayIso)
    .filter((i) => !i.done && i.meal_id)
    .map((i) => {
      const day = makeDayOf(i) && makeDayOf(i) >= todayIso ? makeDayOf(i) : todayIso;
      const keys = planKeys(day);
      return {
        id: `make:${i.id}`, meal_id: i.meal_id, slot: 'dinner', day_of_week: keys.day_of_week,
        // Made as the recipe is written (a tray of 12 mince pies, a pot of
        // chilli for later), so scaled by 1, not by who is eating today.
        week_start: keys.week_start, is_leftover: false, serves_override: 4,
        meals: { id: i.meal_id, name: i.name, library_ref: i.library_slug || null, default_serves: 4 }
      };
    });
}
