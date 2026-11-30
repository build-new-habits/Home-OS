// js/data/prepJobs.js — 30 Nov 2026 v2
// v2 (revision 37): a tick is shared with the household (prep_done), so
// whoever defrosts the turkey ticks it for everyone. The phone keeps a copy
// and pushes any tick made with no signal on the next load.
// v1: the jobs before your meals, loaded (step 4). The working-out is
// lib/prepAhead.js; this reads what it needs — the plan for the coming
// days, each meal's steps and ingredients, what came from the freezer —
// and keeps which jobs are done on this phone.
//
// Done is kept on the phone for now: a tick is a note to yourself, and the
// job disappears on its own once its meal has passed.

import { listPlan } from './mealPlan.js';
import { listStepsForMeals } from './mealSteps.js';
import { ingredientsForEntries } from './plannedIngredients.js';
import { loadAllRecipes } from './recipeLibrary.js';
import { readListsNow, planKeys, addDays, shortDay } from './planLists.js';
import { prepJobs } from '../lib/prepAhead.js';
import { supabase } from '../supabaseClient.js';
import { isOffline } from '../lib/net.js';

const TABLE = 'prep_done';
const PENDING_KEY = 'home-os-prep-pending';
let tableMissing = false;
const missing = (e) => Boolean(e) && (e.code === '42P01' || e.code === 'PGRST205' || /does not exist|schema cache/i.test(e.message || ''));
function readPending() { try { return JSON.parse(globalThis.localStorage.getItem(PENDING_KEY) || '[]') || []; } catch { return []; } }
function writePending(list) { try { globalThis.localStorage.setItem(PENDING_KEY, JSON.stringify(list.slice(-200))); } catch { /* fine */ } }

async function pushTick(key, done, onDate) {
  if (tableMissing || isOffline()) return false;
  const q = done
    ? supabase.from(TABLE).upsert({ job_key: key, on_date: onDate }, { onConflict: 'household_id,job_key' })
    : supabase.from(TABLE).delete().eq('job_key', key);
  const { error } = await q;
  if (error) { if (missing(error)) tableMissing = true; return false; }
  return true;
}

const DONE_KEY = 'home-os-prep-done';
export const PREP_DAYS = 8;

function readDone() {
  try { return JSON.parse(globalThis.localStorage.getItem(DONE_KEY) || '{}') || {}; } catch { return {}; }
}

/** True when this job is ticked. */
export function isDone(key) {
  return Boolean(readDone()[key]);
}

/** Ticks or unticks a job. Old ticks (over three weeks) are let go. */
export function setDone(key, done, todayIso) {
  const all = readDone();
  if (done) all[key] = todayIso; else delete all[key];
  const cutoff = addDays(todayIso, -21);
  for (const [k, on] of Object.entries(all)) if (on < cutoff) delete all[k];
  try { globalThis.localStorage.setItem(DONE_KEY, JSON.stringify(all)); } catch { /* fine */ }
  // Shared with the household; kept to push later if it cannot go now.
  pushTick(key, done, todayIso).then((sent) => {
    if (!sent && !tableMissing) writePending([...readPending().filter((p) => p.key !== key), { key, done, on: todayIso }]);
  });
}

/** The household's ticks folded into the phone's, after pushing any waiting. */
async function syncTicks(todayIso) {
  if (tableMissing || isOffline()) return;
  const waiting = readPending();
  const still = [];
  for (const p of waiting) { if (!(await pushTick(p.key, p.done, p.on))) still.push(p); }
  writePending(still);
  const { data, error } = await supabase.from(TABLE).select('job_key, on_date').gte('on_date', addDays(todayIso, -21));
  if (error) { if (missing(error)) tableMissing = true; return; }
  const all = readDone();
  const remote = new Set((data || []).map((r) => r.job_key));
  for (const r of data || []) all[r.job_key] = r.on_date;
  // Unticked elsewhere: a local tick not waiting to go up, and not there.
  for (const k of Object.keys(all)) if (!remote.has(k) && !still.some((p) => p.key === k)) delete all[k];
  try { globalThis.localStorage.setItem(DONE_KEY, JSON.stringify(all)); } catch { /* fine */ }
}

/**
 * The jobs from today, for the next PREP_DAYS days of meals.
 * @param {string} todayIso
 * @param {object[]} [known] plan entries already read, to save a read
 * @returns {Promise<{ ok: true, data: object[] } | { ok: false, error }>}
 */
export async function loadPrepJobs(todayIso, known = null) {
  try {
    await syncTicks(todayIso).catch(() => null);
    let entries = known;
    if (!entries) {
      const mondays = [...new Set(Array.from({ length: PREP_DAYS }, (_, i) => planKeys(addDays(todayIso, i)).week_start))];
      const reads = await Promise.all(mondays.map((m) => listPlan(m)));
      if (reads.some((r) => !r.ok)) return { ok: false, error: (reads.find((r) => !r.ok) || {}).error };
      entries = reads.flatMap((r) => r.data || []);
    }
    const until = addDays(todayIso, PREP_DAYS);
    const ids = [...new Set(entries.map((e) => e.meal_id).filter(Boolean))];
    const [steps, ingredients] = await Promise.all([
      listStepsForMeals(ids),
      ingredientsForEntries(entries, { repair: false, standIns: true })
    ]);
    const stepsByMeal = steps.ok ? steps.data : new Map();
    // Library meals with no steps of their own: the library's.
    const needLibrary = entries.filter((e) => e.meals && e.meals.library_ref && !stepsByMeal.has(e.meal_id));
    if (needLibrary.length) {
      const lib = await loadAllRecipes().catch(() => null);
      const bySlug = new Map(((lib && lib.ok && lib.data) || []).map((r) => [r.slug, r]));
      for (const e of needLibrary) {
        const recipe = bySlug.get(e.meals.library_ref);
        if (recipe) stepsByMeal.set(e.meal_id, recipe.steps || []);
      }
    }
    const foodsByMeal = new Map();
    for (const row of (ingredients.ok ? ingredients.data : [])) {
      const name = (row.foods && row.foods.name) || row.food_name || '';
      if (!name) continue;
      if (!foodsByMeal.has(row.meal_id)) foodsByMeal.set(row.meal_id, []);
      const list = foodsByMeal.get(row.meal_id);
      if (!list.includes(name)) list.push(name);
    }
    const jobs = prepJobs({
      entries, stepsByMeal, foodsByMeal, listItems: readListsNow().items, todayIso, dayWord: shortDay
    }).filter((j) => j.iso <= until);
    return { ok: true, data: jobs.map((j) => ({ ...j, done: isDone(j.key) })) };
  } catch (error) {
    return { ok: false, error };
  }
}
