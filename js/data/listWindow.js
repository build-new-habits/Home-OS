// js/data/listWindow.js — 15 Dec 2026 v4
// v4: with shopping days set (data/shopTrips.js v5), the list also covers
// the meals up to a week after the last of them, so Christmas Day's food is
// on the list for the shop on the 22nd. At most four weeks ahead.
// v3 (persona trace J3, 12 Dec 2026): the list also covers every day the
// Plan shows (today and the six after). A dinner on Wednesday, seen on the
// Plan on a Friday, stayed off the list until Sunday and Shop said the list
// was clear. Anything you can see planned is now on the list.
// v2: follows YOUR food week (lib/foodWeek.js). The list is for meals still
// to come this food week, and on its last day (the night you shop) for the
// whole of the next one too. A Monday week behaves as v1 did on a Sunday.
// v1: which planned meals the shopping list is for.
//
// Persona re-trace 3 found two faults in the list's reach:
//
//   1. It counted the whole of this week, past days included. Once a meal
//      is cooked, We cooked it takes its ingredients out of the pantry, so
//      the next rebuild saw Monday's chicken as missing and put it back on
//      the list on Tuesday.
//   2. On a Sunday it ignored next week entirely, though Sunday is when
//      most households plan and shop.

import { listPlan } from './mealPlan.js';
import { isEaten } from './eaten.js';
import { foodWeekDays, planDays, mondaysOf, inDays, looksAhead, entryDate } from '../lib/foodWeek.js';
import { readTrips, liveTrips } from './shopTrips.js';

const MAX_AHEAD = 28;

/** Days from today to a week after the last shopping day, at most four weeks. Pure. */
export function shopReach(now = new Date(), lastShop = null) {
  if (!lastShop) return [];
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const last = new Date(`${lastShop}T12:00:00`);
  const n = Math.min(MAX_AHEAD, Math.round((last - today) / 86400000) + 7);
  if (!(n > 0)) return [];
  const weeks = Math.ceil(n / 7);
  return Array.from({ length: weeks }, (_, w) => planDays(now, w)).flat().slice(0, n);
}

function lastShopDay(now) {
  const p = (x) => String(x).padStart(2, '0');
  const iso = `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
  const live = liveTrips(readTrips(), iso);
  return live.length ? live[live.length - 1].on : null;
}

/** Keep only meals still to come (today or later), not ticked Eaten. Pure. */
export function stillToCome(entries = [], now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return (entries || []).filter((e) => {
    const d = entryDate(e);
    return d && d.getTime() >= today && !isEaten(e);
  });
}

/**
 * @param {{ includeNext?: boolean, now?: Date }} [opts]
 * @returns {Promise<{ ok: true, data: object[] } | { ok: false, error: any }>}
 */
export async function planForList({ includeNext = false, now = new Date() } = {}) {
  const days = [...foodWeekDays(now, 0)];
  if (includeNext || looksAhead(now)) days.push(...foodWeekDays(now, 1));
  for (const d of planDays(now)) if (!days.some((x) => x.iso === d.iso)) days.push(d);
  for (const d of shopReach(now, lastShopDay(now))) if (!days.some((x) => x.iso === d.iso)) days.push(d);
  const mondays = mondaysOf(days);
  const reads = await Promise.all(mondays.map((monday) => listPlan(monday)));
  const failed = reads.find((r) => !r.ok);
  if (failed) return failed;
  const all = reads.flatMap((r, i) => (r.data || []).map((e) => (e.week_start ? e : { ...e, week_start: mondays[i] })))
    .filter((e) => inDays(e, days));
  return { ok: true, data: stillToCome(all, now) };
}
