// js/data/settleUp.js — 12 Dec 2026 v1
// v1: the plan is assumed to have happened (Graeme, 12 Dec 2026).
//
// "There's too much reliance on me putting the meal into the plan and then
// ticking it done for it to update the pantry. We need to assume that people
// have followed the plan … and ask if there was anything from last week's
// plan that wasn't covered." And: "assume that we have made it for the
// number of people in the family, unless we're told otherwise."
//
// So: any meal on a day that has gone by (the last seven days, not today)
// and was not ticked takes its ingredients out of the pantry by itself,
// scaled to who it was for (everyone, unless the plan says otherwise). The
// Plan and the Shop then show what was assumed, once, and "Didn't make it"
// puts that meal's food back. Leftovers, ideas and eating out take nothing.

import { listPlan, isLeftover } from './mealPlan.js';
import { getHousehold } from './household.js';
import { wasTaken, planForEntry, takeForEntry, markTaken, putBack } from './pantryTaken.js';
import { planKeys, addDays } from './planLists.js';
import { isIdea } from './mealIdeas.js';
import { isGoingOut } from './goingOut.js';
import { todayIso } from '../lib/dates.js';

const KEY = 'home-os-assumed';
const LOOK_BACK = 7;

function readAll() {
  try { return JSON.parse(globalThis.localStorage.getItem(KEY) || '{}') || {}; } catch { return {}; }
}
function writeAll(all) {
  try { globalThis.localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* fine */ }
}

/** The days that have gone by and still count: yesterday back seven. Pure. */
export function pastDays(today = todayIso()) {
  const out = [];
  for (let i = 1; i <= LOOK_BACK; i += 1) {
    const iso = addDays(today, -i);
    if (iso) out.push({ iso, ...planKeys(iso) });
  }
  return out;
}

/** Whether a plan entry is a meal that would have used food. Pure. */
export function usesFood(entry) {
  if (!entry || !entry.meal_id) return false;
  if (isLeftover(entry)) return false;
  const meal = entry.meals || {};
  if (isIdea(meal) || isGoingOut(meal)) return false;
  return true;
}

/**
 * Takes the food out for every past meal not yet accounted for.
 * Safe to call on every visit: anything already taken, or marked as not
 * made, is left alone. Returns how many meals were newly assumed.
 */
export async function settlePast(today = todayIso()) {
  const days = pastDays(today);
  const mondays = [...new Set(days.map((d) => d.week_start))];
  const [plans, household] = await Promise.all([
    Promise.all(mondays.map((m) => listPlan(m).catch(() => ({ ok: false })))),
    getHousehold().catch(() => null)
  ]);
  const members = household && household.ok ? ((household.data && household.data.members) || []) : [];
  const entries = plans.flatMap((r) => (r && r.ok ? r.data || [] : []));
  const all = readAll();
  let added = 0;
  for (const day of days) {
    const onDay = entries.filter((e) => e.week_start === day.week_start && e.day_of_week === day.day_of_week);
    for (const entry of onDay) {
      if (!usesFood(entry) || wasTaken(entry.id) || all[entry.id]) continue;
      const plan = await planForEntry(entry, members);
      if (!plan.ok) continue; // try again next visit
      if (plan.data.length) await takeForEntry(entry, plan.data); else markTaken(entry);
      all[entry.id] = {
        name: (entry.meals && entry.meals.name) || 'A meal', iso: day.iso, slot: entry.slot,
        at: new Date().toISOString(), seen: false, skipped: false,
        entry: { id: entry.id, meal_id: entry.meal_id, slot: entry.slot, serves_override: entry.serves_override ?? null,
          member_ids: entry.member_ids || [], is_leftover: false,
          meals: { id: entry.meal_id, name: (entry.meals && entry.meals.name) || '', default_serves: (entry.meals && entry.meals.default_serves) || 1 } }
      };
      added += 1;
    }
  }
  // Forget anything older than three weeks.
  const cutoff = addDays(today, -21);
  for (const [id, rec] of Object.entries(all)) if (!rec || rec.iso < cutoff) delete all[id];
  writeAll(all);
  return added;
}

/** Meals assumed and not yet looked at, oldest first. */
export function assumedToShow() {
  return Object.entries(readAll())
    .filter(([, r]) => r && !r.seen)
    .map(([id, r]) => ({ id, ...r }))
    .sort((a, b) => String(a.iso).localeCompare(String(b.iso)) || String(a.slot).localeCompare(String(b.slot)));
}

/** "Didn't make it": the food goes back. Pressed again, it comes out again. */
export async function setNotMade(id, notMade) {
  const all = readAll();
  const rec = all[id];
  if (!rec) return { ok: false, error: new Error('That meal has gone.') };
  if (notMade) {
    const res = await putBack(id);
    if (!res.ok) return res;
    markTaken({ id }); // so it is not assumed again
  } else if (rec.entry) {
    await putBack(id); // clears the "nothing taken" mark
    const household = await getHousehold().catch(() => null);
    const members = household && household.ok ? ((household.data && household.data.members) || []) : [];
    const entry = rec.entry;
    const plan = await planForEntry(entry, members);
    if (plan.ok && plan.data.length) await takeForEntry(entry, plan.data); else markTaken(entry);
  }
  rec.skipped = Boolean(notMade);
  writeAll(all);
  return { ok: true };
}

/** "That's right": the list is put away. */
export function markSeen() {
  const all = readAll();
  for (const rec of Object.values(all)) if (rec) rec.seen = true;
  writeAll(all);
}
