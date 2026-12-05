// js/data/mealPlan.js — 5 Dec 2026 v12
// v11: a meal planned on Free is for one until you change it; Hearth sizes it for the household.
// v10: drink is a valid slot (planned from a plate; the grid keeps four rows).
// v9: the meal embed reads method_note, so an idea (data/mealIdeas.js) is known on the plan.
// v8: getPlanEntry() for a recipe opened from the plan; removing an entry
// forgets what you said about its ingredients (data/plannedHave.js).
// v7: listPlan also reads eaten_at (same migration as is_leftover; data/eaten.js).
// v6: leftovers. listPlan reads is_leftover when the column exists
// (migration 026) and quietly does without it until then; addPlanEntry can
// write one; leftoverTargets() suggests where they could go.
// v5: listPlan embeds meals.library_ref so Today can open the recipe page.
// v4: listPlan and addPlanEntry take a week_start (revision 24).
// All Supabase access for `weekly_meal_plan`. Shared data-access contract:
// { ok, data|error }, error always checked, nothing thrown at views, no
// user_id on inserts.
//
// day_of_week and slot both carry CHECK constraints (schema.md), so the
// allowed values are exported from here and the view builds <select>
// controls from them — never free text (standing rule 1, which exists
// because a Phase 3 free-text input violated a check constraint).
//
// The plan is a recurring week, not dated: there is no start_date column,
// and "this week" means the same seven rows every week until they change.
// That is the schema's design and nothing here invents a date.
//
// The schema allows MORE THAN ONE entry per day and slot — there is no
// unique constraint on (day_of_week, slot) — and that is treated as a
// feature rather than worked around: a dinner can legitimately be two
// dishes. Cells therefore hold a list.
//
// serves_override is per-entry and overrides meals.default_serves for that
// instance only (principle 5). Setting it must never touch the meal.

import { supabase } from '../supabaseClient.js';

const TABLE = 'weekly_meal_plan';
import { thisWeekStart, isWeekStart } from '../lib/weeks.js';
import { forgetEntry } from './plannedHave.js';
import { loadHearth, isHearth } from './hearth.js';
import { readCookFor } from '../lib/cookFor.js';

/** Matches the day_of_week CHECK constraint exactly. Order is display order. */
export const DAYS = [
  { value: 'mon', label: 'Monday', short: 'Mon' },
  { value: 'tue', label: 'Tuesday', short: 'Tue' },
  { value: 'wed', label: 'Wednesday', short: 'Wed' },
  { value: 'thu', label: 'Thursday', short: 'Thu' },
  { value: 'fri', label: 'Friday', short: 'Fri' },
  { value: 'sat', label: 'Saturday', short: 'Sat' },
  { value: 'sun', label: 'Sunday', short: 'Sun' }
];

/** Matches the slot CHECK constraint exactly. Order is display order. */
export const SLOTS = [
  { value: 'breakfast', label: 'Breakfast' },
  { value: 'lunch', label: 'Lunch' },
  { value: 'dinner', label: 'Dinner' },
  { value: 'snack', label: 'Snack' }
];

const DAY_VALUES = DAYS.map((d) => d.value);
// v10: drink is a valid slot too (the CHECK has allowed it since revision
// 5). It is planned from a plate (views/planPlate.js), not the grid, which
// keeps its four rows.
const SLOT_VALUES = [...SLOTS.map((s) => s.value), 'drink'];

export function isValidDay(value) {
  return DAY_VALUES.includes(value);
}

export function isValidSlot(value) {
  return SLOT_VALUES.includes(value);
}

/**
 * One week's plan, each entry with its meal embedded.
 *
 * Revision 24 gave the table a week_start, so this now takes one. It
 * DEFAULTS to the current week rather than being required: every existing
 * caller keeps working and keeps meaning what it meant, which is what makes
 * this safe to land before the views are updated.
 *
 * Unfiltered was fine when there was one week in the table. It stops being
 * fine the moment a second exists — the seven-card view would render both
 * weeks' meals on the same Tuesday and neither the count nor the shopping
 * list would be right.
 */
export async function listPlan(weekStart = thisWeekStart()) {
  const base = 'id, day_of_week, slot, serves_override, member_ids, week_start, meal_id';
  const embed = 'meals(id, name, default_serves, dietary_tags, library_ref, method_note)';
  const read = (withLeftover) => supabase
    .from(TABLE)
    .select(withLeftover ? `${base}, is_leftover, eaten_at, ${embed}` : `${base}, ${embed}`)
    .eq('week_start', weekStart)
    .order('created_at', { ascending: true });

  if (leftoverColumn !== false) {
    const { data, error } = await read(true);
    if (!error) { leftoverColumn = true; return { ok: true, data }; }
    if (!isMissingColumn(error)) return { ok: false, error };
    // Migration 026 not applied yet. Remember, and read without it.
    leftoverColumn = false;
  }
  const { data, error } = await read(false);
  if (error) return { ok: false, error };
  return { ok: true, data };
}

// ---- Leftovers (3 Oct 2026) -------------------------------------------
// A leftover is a plan entry for food already cooked: Monday's chilli as
// Tuesday's lunch. It is eaten, so it counts in the day's nutrition; it is
// NOT bought or cooked again, so the shortfall (lib/shortfall.js) and the
// "We cooked it" pantry update both skip it.
//
// The column arrives with migration 026. Until then the app cannot store
// one, so it does not offer to. listPlan finds out which world it is in on
// its first read, and everything else asks leftoversReady().

let leftoverColumn = null; // null = not known yet

/** Postgres 42703 is "undefined column"; PostgREST also names it in the message. */
export function isMissingColumn(error) {
  if (!error) return false;
  return error.code === '42703' || error.code === 'PGRST204'
    || /is_leftover/.test(String(error.message || ''));
}

/** True once a read has shown the database can store leftovers. */
export function leftoversReady() {
  return leftoverColumn === true;
}

export function isLeftover(entry) {
  return Boolean(entry && entry.is_leftover === true);
}

/** For tests only: forget what listPlan learned. */
export function resetLeftoverDetection() {
  leftoverColumn = null;
}

/**
 * Where leftovers from one entry could go: the lunches and dinners after it,
 * for the rest of that week, nearest first. Each says whether it is open,
 * so the sheet can lead with the empty ones without hiding the others
 * (a dinner can be two dishes).
 *
 * @param {object[]} entries  the week's plan
 * @param {{ day_of_week: string, slot: string }} from  the meal being cooked
 * @returns {Array<{ day: string, slot: string, open: boolean }>}
 */
export function leftoverTargets(entries = [], from) {
  if (!from) return [];
  const order = ['lunch', 'dinner'];
  const dayIndex = DAYS.findIndex((d) => d.value === from.day_of_week);
  if (dayIndex === -1) return [];
  const out = [];
  for (let d = dayIndex; d < DAYS.length; d += 1) {
    for (const slot of order) {
      // Not the same meal, and not earlier the same day.
      if (d === dayIndex) {
        const fromRank = ['breakfast', 'lunch', 'dinner', 'snack'].indexOf(from.slot);
        const rank = ['breakfast', 'lunch', 'dinner', 'snack'].indexOf(slot);
        if (rank <= fromRank) continue;
      }
      const day = DAYS[d].value;
      const open = !entries.some((e) => e.day_of_week === day && e.slot === slot);
      out.push({ day, slot, open });
    }
  }
  return out;
}

/** Which weeks have anything in them at all. For a planner's overview. */
export async function listPlannedWeeks() {
  const { data, error } = await supabase
    .from(TABLE)
    .select('week_start')
    .order('week_start', { ascending: true });
  if (error) return { ok: false, error };
  const counts = new Map();
  for (const row of data || []) {
    counts.set(row.week_start, (counts.get(row.week_start) || 0) + 1);
  }
  return { ok: true, data: [...counts].map(([week_start, meals]) => ({ week_start, meals })) };
}

/**
 * Groups plan rows by `${day}:${slot}` so a view can look a cell up in one
 * step instead of filtering the whole list 28 times.
 */
export function groupByCell(entries) {
  const map = new Map();
  for (const entry of entries || []) {
    const key = `${entry.day_of_week}:${entry.slot}`;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(entry);
  }
  return map;
}

export async function addPlanEntry({
  meal_id, day_of_week, slot, serves_override = null, member_ids = [],
  week_start = thisWeekStart(), is_leftover = false
}) {
  if (!meal_id) return { ok: false, error: new Error('Pick a meal first.') };
  // v11 (Graeme, 4 Dec 2026): "free can manually adjust for portions in
  // planning meals, otherwise it's for 1". Hearth sizes a meal for the
  // household; Free plans one portion until you change it.
  if (!is_leftover && normaliseServes(serves_override) === null) {
    await loadHearth().catch(() => null);
    // v12 (5 Dec 2026): Free uses the number set by hand in Settings, else 1.
    if (!isHearth()) serves_override = readCookFor() || 1;
  }
  if (is_leftover && leftoverColumn !== true) {
    return { ok: false, error: new Error('Leftovers can be planned once the next database update is in.') };
  }
  // Guarded here as well as in the UI: a check-constraint violation comes
  // back as an opaque database error, which is not a useful thing to show.
  if (!isValidDay(day_of_week)) {
    return { ok: false, error: new Error(`"${day_of_week}" is not a day of the week.`) };
  }
  if (!isValidSlot(slot)) {
    return { ok: false, error: new Error(`"${slot}" is not a meal slot.`) };
  }
  // Checked here rather than left to the database: the Monday constraint
  // comes back as an opaque violation, and "new row violates check
  // constraint" is not something to put in front of a person.
  if (!isWeekStart(week_start)) {
    return { ok: false, error: new Error(`"${week_start}" is not the Monday of a week.`) };
  }
  const payload = {
    meal_id, day_of_week, slot, week_start,
    serves_override: normaliseServes(serves_override),
    // Empty means everyone. That is the default and it stays the default.
    member_ids: Array.isArray(member_ids) ? member_ids : []
  };
  // Only sent when true: before migration 026 the column does not exist,
  // and naming it at all would fail every ordinary insert.
  if (is_leftover) payload.is_leftover = true;
  const { data, error } = await supabase.from(TABLE).insert(payload).select().single();
  if (error) return { ok: false, error };
  return { ok: true, data };
}

function normaliseServes(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1) return null;
  return n;
}

/**
 * Updates one plan entry. Passing serves_override as null or '' clears the
 * override, so the entry falls back to meals.default_serves.
 */
export async function updatePlanEntry(entryId, { day_of_week, slot, serves_override, member_ids, week_start } = {}) {
  const patch = {};
  // Moving a meal to another week is the same operation as moving it to
  // another day — that is the whole point of keeping both columns.
  if (week_start !== undefined) {
    if (!isWeekStart(week_start)) {
      return { ok: false, error: new Error(`"${week_start}" is not the Monday of a week.`) };
    }
    patch.week_start = week_start;
  }
  if (day_of_week !== undefined) {
    if (!isValidDay(day_of_week)) {
      return { ok: false, error: new Error(`"${day_of_week}" is not a day of the week.`) };
    }
    patch.day_of_week = day_of_week;
  }
  if (slot !== undefined) {
    if (!isValidSlot(slot)) {
      return { ok: false, error: new Error(`"${slot}" is not a meal slot.`) };
    }
    patch.slot = slot;
  }
  if (serves_override !== undefined) patch.serves_override = normaliseServes(serves_override);
  if (member_ids !== undefined) patch.member_ids = Array.isArray(member_ids) ? member_ids : [];

  const { data, error } = await supabase
    .from(TABLE)
    .update(patch)
    .eq('id', entryId)
    .select()
    .single();
  if (error) return { ok: false, error };
  return { ok: true, data };
}

export async function removePlanEntry(entryId) {
  const { error } = await supabase.from(TABLE).delete().eq('id', entryId);
  if (error) return { ok: false, error };
  forgetEntry(entryId);
  return { ok: true };
}

/**
 * One planned meal, with its meal embedded, for a recipe opened from the
 * plan (#/recipe?…&e=<entry id>). data: null when it is no longer planned.
 */
export async function getPlanEntry(entryId) {
  if (!entryId) return { ok: true, data: null };
  const base = 'id, day_of_week, slot, serves_override, member_ids, week_start, meal_id';
  const embed = 'meals(id, name, default_serves, dietary_tags, library_ref, method_note)';
  const read = (withLeftover) => supabase
    .from(TABLE)
    .select(withLeftover ? `${base}, is_leftover, eaten_at, ${embed}` : `${base}, ${embed}`)
    .eq('id', entryId)
    .limit(1);
  let result = leftoverColumn !== false ? await read(true) : null;
  if (!result || (result.error && isMissingColumn(result.error))) result = await read(false);
  if (result.error) return { ok: false, error: result.error };
  return { ok: true, data: (result.data && result.data[0]) || null };
}

/** Servings actually in force for an entry: the override, else the meal's default. */
export function servesFor(entry) {
  if (!entry) return 1;
  if (entry.serves_override !== null && entry.serves_override !== undefined) {
    return entry.serves_override;
  }
  const meal = entry.meals || entry.meal;
  return (meal && meal.default_serves) || 1;
}


// ---- Phase 20: who is eating -------------------------------------------

/**
 * The members an entry is for.
 *
 * Empty member_ids means EVERYONE, which is the common case and stays free
 * of any tap cost. A stale id — a member removed after the plan was made —
 * is ignored rather than treated as a missing person: past plans keep their
 * record of who ate what, and the id simply stops resolving.
 */
export function membersFor(entry, householdMembers = []) {
  const ids = (entry && entry.member_ids) || [];
  if (ids.length === 0) return householdMembers;
  const byId = new Map(householdMembers.map((m) => [m.id, m]));
  return ids.map((id) => byId.get(id)).filter(Boolean);
}

/**
 * Servings to cook, given who is actually eating.
 *
 * serves_override wins outright — it is the manual escape hatch and this
 * must never quietly overrule it.
 *
 * Otherwise: sum of portion_factor, rounded UP to the nearest half, floored
 * at 1. The asymmetry is deliberate. Cooking slightly too much is a
 * leftover; cooking slightly too little is somebody going without.
 */
export function servingsForEntry(entry, householdMembers = []) {
  if (entry && entry.serves_override !== null && entry.serves_override !== undefined) {
    return entry.serves_override;
  }
  const members = membersFor(entry, householdMembers);
  if (members.length === 0) {
    const meal = (entry && (entry.meals || entry.meal)) || {};
    return meal.default_serves || 1;
  }
  const total = members.reduce((sum, m) => {
    const factor = Number(m.portion_factor);
    // A null portion must never silently shrink the shop.
    return sum + (Number.isFinite(factor) && factor > 0 ? factor : 1);
  }, 0);
  return Math.max(1, Math.ceil(total * 2) / 2);
}

/** "Everyone" / "Ellie and Sam" / "Just you" — never a list of raw ids. */
export function describeDiners(entry, householdMembers = []) {
  const ids = (entry && entry.member_ids) || [];
  if (ids.length === 0) return 'Everyone';
  const members = membersFor(entry, householdMembers);
  if (members.length === 0) return 'Nobody in the household any more';
  if (members.length === householdMembers.length) return 'Everyone';
  const names = members.map((m) => m.display_name);
  if (names.length === 1) return names[0];
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/**
 * Splitting a cell: the ids NOT in the new entry.
 *
 * When you add a second meal to a slot that already holds one and say who
 * the new one is for, the existing meal should narrow to the remainder on
 * its own. "Sausage and chips for the kids" should make the sea bass
 * "the adults" without you having to go and edit it too. One action, not
 * two.
 */
export function remainingMembers(householdMembers = [], takenIds = []) {
  const taken = new Set(takenIds);
  return householdMembers.filter((m) => !taken.has(m.id)).map((m) => m.id);
}

/**
 * Dietary needs an entry does not visibly meet.
 *
 * ---- Tags say what a meal IS, not what it isn't ----
 * A meal tagged ['gluten_free'] is not thereby "not vegetarian" — it may
 * simply never have been tagged vegetarian. So this reports UNCONFIRMED,
 * not CONFLICT, and the wording has to match: "not marked vegetarian",
 * never "contains meat".
 *
 * An entirely untagged meal returns nothing. Otherwise this would fire on
 * every meal in the app until the whole library were tagged, and a warning
 * that appears everywhere is one nobody reads.
 *
 * It never blocks. It is your kitchen; maybe Sam is having something else.
 */
export function dietaryConflicts(entry, householdMembers = [], mealTags = []) {
  if (mealTags.length === 0) return [];
  const members = membersFor(entry, householdMembers);
  const out = [];
  for (const member of members) {
    const needs = member.dietary_tags || [];
    const unmet = needs.filter((tag) => !mealTags.includes(tag));
    if (unmet.length > 0) out.push({ member, unmet });
  }
  return out;
}
