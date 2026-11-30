// js/data/shopTrips.js — 30 Nov 2026 v3
// v3 (revision 37): trips and moves are shared with the household
// (shop_trips, shop_trip_moves), so whoever goes on the top-up sees the
// same split. The phone keeps a copy; a change made with no signal is
// marked dirty and sent on the next pullTrips().
// v2: placing fresh things on the later trip by themselves is Hearth's
// (auto); on Free, trips are set and filled by hand.
// v1: shopping trips (step 5 of the new planning).
//
// Graeme, 30 Nov 2026: "cooking with fresh herbs later in the week, don't
// get them 5 days before needed. Present a question, 'do you want to buy
// these nearer the time? They might not be at their best by the time you
// plan to use them' (only if in a plan)". And the research: households do
// a big shop and a top-up, and Christmas is about three trips.
//
// ---- What a trip is ----
// A day you shop. With one trip (or none) the list is as it always was.
// With two, each thing goes on one of them: fresh things for meals further
// off than they keep go on the later trip; everything else on the first.
// Anyone can move a thing between trips, and that choice wins.
//
// The list itself is rebuilt from the plan all the time (data/listSync.js),
// so which trip a thing is on is not written on the list's rows. It is
// worked out each time from when the thing is first needed, plus anything
// you moved by hand. Kept on this phone for now.

import { planForList } from './listWindow.js';
import { ingredientsForEntries } from './plannedIngredients.js';
import { keepsFor, entryIso } from '../lib/prepAhead.js';
import { addDays, daysFrom, shortDay } from './planLists.js';
import { supabase } from '../supabaseClient.js';
import { isOffline } from '../lib/net.js';

const TRIPS = 'shop_trips';
const MOVES = 'shop_trip_moves';
let tablesMissing = false;
const missing = (e) => Boolean(e) && (e.code === '42P01' || e.code === 'PGRST205' || /does not exist|schema cache/i.test(e.message || ''));

const KEY = 'home-os-shop-trips';
export const MAX_TRIPS = 2;

function empty() { return { trips: [], moved: {}, declined: [], dirty: false }; }

export function readTrips() {
  try {
    const raw = JSON.parse(globalThis.localStorage.getItem(KEY) || 'null');
    return raw && typeof raw === 'object' ? { ...empty(), ...raw } : empty();
  } catch { return empty(); }
}

function write(state) {
  try { globalThis.localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* fine */ }
}

/** Trips that have not passed, soonest first. Pure. */
export function liveTrips(state, todayIso) {
  return (state.trips || []).filter((t) => t.on >= todayIso).sort((a, b) => a.on.localeCompare(b.on)).slice(0, MAX_TRIPS);
}

/** Writes the phone's trips and moves to the household. True when sent. */
async function pushTrips(state) {
  if (tablesMissing || isOffline()) return false;
  try {
    let { error } = await supabase.from(TRIPS).delete().gte('position', 0);
    if (!error && state.trips.length) {
      ({ error } = await supabase.from(TRIPS).insert(state.trips.slice(0, MAX_TRIPS).map((t, i) => ({ position: i, on_date: t.on, label: t.label }))));
    }
    if (!error) ({ error } = await supabase.from(MOVES).delete().gte('trip', 0));
    const moves = Object.entries(state.moved || {}).map(([food_id, trip]) => ({ food_id, trip }));
    if (!error && moves.length) ({ error } = await supabase.from(MOVES).insert(moves));
    if (error) { if (missing(error)) tablesMissing = true; return false; }
    return true;
  } catch { return false; }
}

async function save(state) {
  state.dirty = true;
  write(state);
  if (await pushTrips(state)) { state.dirty = false; write(state); }
  return state;
}

/**
 * The household's trips, folded into the phone's. A change made here with
 * no signal goes up first.
 */
export async function pullTrips() {
  const state = readTrips();
  if (tablesMissing || isOffline()) return state;
  if (state.dirty) {
    if (await pushTrips(state)) { state.dirty = false; write(state); }
    return state;
  }
  try {
    const [t, m] = await Promise.all([
      supabase.from(TRIPS).select('position, on_date, label').order('position', { ascending: true }),
      supabase.from(MOVES).select('food_id, trip')
    ]);
    if (t.error || m.error) { if (missing(t.error) || missing(m.error)) tablesMissing = true; return state; }
    state.trips = (t.data || []).map((r) => ({ on: r.on_date, label: r.label }));
    state.moved = Object.fromEntries((m.data || []).map((r) => [r.food_id, r.trip]));
    write(state);
  } catch { /* keep the phone's */ }
  return state;
}

/** Sets the trips: a big shop and a top-up. Moves made by hand are kept. */
export function setTrips(bigIso, topUpIso) {
  const state = readTrips();
  state.trips = [{ on: bigIso, label: 'Big shop' }];
  if (topUpIso && topUpIso > bigIso) state.trips.push({ on: topUpIso, label: 'Top-up' });
  write(state);
  save(state);
  return state;
}

/** Back to one list. */
export function clearTrips() {
  const state = readTrips();
  state.trips = [];
  state.moved = {};
  write(state);
  save(state);
  return state;
}

/** Moves things (by food) to a trip: 0 the first, 1 the second. */
export function moveFoods(foodIds = [], to = 0) {
  const state = readTrips();
  for (const id of foodIds) state.moved[id] = to;
  write(state);
  save(state);
  return state;
}

/** "No, buy them now": not asked again about these same things. */
export function declineFresh(foodIds = []) {
  const state = readTrips();
  const key = [...foodIds].sort().join(',');
  if (!state.declined.includes(key)) state.declined = [...state.declined.slice(-19), key];
  write(state);
  return state;
}

export function wasDeclined(state, foodIds = []) {
  return (state.declined || []).includes([...foodIds].sort().join(','));
}

/**
 * When each food on the list is first needed: food id → 'YYYY-MM-DD',
 * from the meals the list is for.
 */
export async function firstNeeds() {
  const plan = await planForList();
  if (!plan.ok) return { ok: false, error: plan.error };
  const ingredients = await ingredientsForEntries(plan.data || [], { repair: false, standIns: true });
  if (!ingredients.ok) return { ok: false, error: ingredients.error };
  const datesByMeal = new Map();
  for (const entry of plan.data || []) {
    if (entry.is_leftover) continue;
    const iso = entryIso(entry);
    if (!iso) continue;
    const prev = datesByMeal.get(entry.meal_id);
    if (!prev || iso < prev) datesByMeal.set(entry.meal_id, iso);
  }
  const out = new Map();
  for (const row of ingredients.data || []) {
    const iso = datesByMeal.get(row.meal_id);
    if (!iso || !row.food_id) continue;
    const prev = out.get(row.food_id);
    if (!prev || iso < prev) out.set(row.food_id, iso);
  }
  return { ok: true, data: out };
}

const nameOf = (item) => (item.foods && item.foods.name) || '';

/**
 * Fresh things on the list that would be past their best if bought now:
 * [{ item, need, keeps, from }]. Only things the plan needs. Pure.
 */
export function freshFlags(items = [], needs = new Map(), todayIso) {
  const out = [];
  for (const item of items) {
    if (item.status !== 'needed' || item.source !== 'meal_plan') continue;
    const need = needs.get(item.food_id);
    const keeps = keepsFor(nameOf(item));
    if (!need || !keeps) continue;
    if (daysFrom(todayIso, need) <= keeps) continue;
    out.push({ item, need, keeps, from: addDays(need, -keeps) });
  }
  return out.sort((a, b) => a.need.localeCompare(b.need));
}

/**
 * The best day for a top-up: late enough that every flagged thing is still
 * at its best on its day, and no later than the day before the first of
 * them is needed. Pure.
 */
export function topUpDay(flags = [], todayIso) {
  if (!flags.length) return null;
  const latestFrom = flags.reduce((a, f) => (f.from > a ? f.from : a), flags[0].from);
  const firstNeed = flags.reduce((a, f) => (f.need < a ? f.need : a), flags[0].need);
  const ceiling = addDays(firstNeed, -1);
  let day = latestFrom <= ceiling ? latestFrom : ceiling;
  if (day <= todayIso) day = addDays(todayIso, 1);
  return day;
}

/**
 * Which trip a thing is on: 0 the first, 1 the second. A move by hand
 * wins; then a fresh thing needed after the top-up goes on it. Pure.
 */
export function tripOf(item, state, trips, needs = new Map(), { auto = true } = {}) {
  if (trips.length < 2) return 0;
  const moved = (state.moved || {})[item.food_id];
  if (moved === 0 || moved === 1) return moved;
  if (!auto) return 0;
  const need = needs.get(item.food_id);
  const keeps = keepsFor(nameOf(item));
  if (need && keeps && need >= trips[1].on && daysFrom(trips[0].on, need) > keeps) return 1;
  return 0;
}

/** "Coriander and salmon". Pure. */
export function foodWords(flags = []) {
  const names = [...new Set(flags.map((f) => nameOf(f.item).toLowerCase()))];
  if (names.length <= 2) return names.join(' and ');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** "Fri 4 Dec and Sat 5 Dec". Pure. */
export function needWords(flags = []) {
  const days = [...new Set(flags.map((f) => f.need))].sort().map(shortDay);
  if (days.length <= 2) return days.join(' and ');
  return `${days.slice(0, -1).join(', ')} and ${days[days.length - 1]}`;
}
