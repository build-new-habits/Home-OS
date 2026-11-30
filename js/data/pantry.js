// js/data/pantry.js — 04 Oct 2026 v9
// v9: listStock reads every page.
// v8: a row with a level and no amount does not need an amount.
// v3: use_by (revision 7). freshness() prefers the printed date over the
// shelf-life estimate, and describeFreshness() words them differently on
// purpose — see the comment there.
// v2: a blank amount is NULL ("not recorded"), never 0. See normaliseQty.
//     Adds needsAmount() and defaultUnitFor().
// All Supabase access for `pantry_stock`. Shared data-access contract:
// { ok, data|error } returns, error always checked, nothing thrown at views,
// no user_id on inserts (the column defaults to auth.uid(); RLS scopes it).
//
// ---- This holds NON-FOOD too ----
// `foods` is "things you buy" since schema revision 3, so 3 spare light
// bulbs is a legitimate pantry row. Quantities therefore carry a `unit`
// (g/ml/item) and `item` is what makes non-food work at all.
//
// ---- Near-expiry ----
// last_restocked + shelf_life_days. NEVER updated_at, which moves whenever
// a row is edited for any reason — fixing a typo in a location would have
// silently reset an item's apparent freshness. That was the workaround
// revision 3 existed to kill, and it must not creep back.
//
// Both fields are nullable and "I don't know when I bought this" is a real
// state. When either is missing, near-expiry is simply NOT CALCULATED and
// the view says "date not recorded". A guessed date is worse than none:
// it looks like knowledge.
//
// ---- Offline ----
// Pantry edits are not queued. Stocktaking is a kitchen-table activity, and
// an insert needs a real food_id to point at. The view says so plainly when
// offline rather than failing silently (conventions §9).

import { supabase } from '../supabaseClient.js';
import { readAll } from '../lib/readAll.js';

/**
 * Phase 31. A rough amount, for when a number is more precision than the
 * question deserves.
 *
 * Ordered worst to best on purpose: several places want "is this at or
 * below low", and an ordered list makes that a comparison rather than a
 * set of special cases.
 */
export const LEVELS = ['none', 'low', 'plenty'];

export const LEVEL_LABELS = [
  { value: 'plenty', label: 'Plenty' },
  { value: 'low', label: 'Running low' },
  { value: 'none', label: 'None left' }
];

const TABLE = 'pantry_stock';

/** Matches the unit CHECK constraint on pantry_stock. */
export const STOCK_UNITS = [
  { value: 'g', label: 'grams (g)' },
  { value: 'ml', label: 'millilitres (ml)' },
  { value: 'item', label: 'items' }
];

const UNIT_VALUES = STOCK_UNITS.map((u) => u.value);

export function isValidUnit(value) {
  return UNIT_VALUES.includes(value);
}

/**
 * A sensible starting shelf life per category, in days.
 *
 * A DEFAULT THE USER CAN OVERWRITE, never a value written silently. Offered
 * when a row is created so stocktaking a whole cupboard does not mean typing
 * a number sixty times; every one of them is visible in the form first.
 * Null means "no sensible default" — bulbs and stationery do not expire.
 */
export const DEFAULT_SHELF_LIFE_DAYS = {
  food_fresh: 5,
  food_frozen: 90,
  food_ambient: 365,
  drink: 180,
  household: 730,
  personal: 730,
  home: null,
  pet: 180,
  other: null
};

export function defaultShelfLife(category) {
  const value = DEFAULT_SHELF_LIFE_DAYS[category];
  return value === undefined ? null : value;
}

/** Everything in the pantry, each row with its food embedded. */
export async function listStock() {
  // Every page (4 Oct 2026): a pantry past the per-request limit lost its newest rows.
  return readAll(() => supabase
    .from(TABLE)
    .select('id, food_id, default_location, shelf_life_days, current_qty, unit, last_restocked, reorder_at, use_by, level, level_set_at, '
      + 'foods(id, name, category, barcode, calories_per_100g, protein_g, fat_g, carbs_g, grams_per_ml, grams_per_item, item_label)')
    .order('created_at', { ascending: true })
    .order('id', { ascending: true }));
}

/** The pantry row for a food, or null. Used to stop duplicate entries. */
export async function findByFood(foodId) {
  const { data, error } = await supabase
    .from(TABLE)
    .select('*')
    .eq('food_id', foodId)
    .limit(1);
  if (error) return { ok: false, error };
  return { ok: true, data: (data && data[0]) || null };
}

function normaliseDate(value) {
  if (!value) return null;
  const text = String(value).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  return Number.isNaN(Date.parse(`${text}T00:00:00Z`)) ? null : text;
}

// ---- "How much" has three answers, not two ----
// A blank amount used to be written as 0, and 0 means "you have none": the
// shortfall treats it exactly like no pantry row at all, so a scanned shelf
// of jars would have gone straight back onto the shopping list. Blank now
// stores NULL — "amount not recorded" — which is a third, visible state.
// Only a deliberately typed 0 means none.
function normaliseQty(value) {
  if (value === '' || value === null || value === undefined) return null;
  const qty = Number(value);
  if (!Number.isFinite(qty) || qty < 0) return null;
  return Math.round(qty * 100) / 100;
}

function buildPayload(input) {
  const shelf = input.shelf_life_days === '' || input.shelf_life_days == null
    ? null
    : Number(input.shelf_life_days);
  return {
    food_id: input.food_id,
    current_qty: normaliseQty(input.current_qty),
    unit: isValidUnit(input.unit) ? input.unit : 'g',
    default_location: String(input.default_location || '').trim() || null,
    shelf_life_days: Number.isInteger(shelf) && shelf > 0 ? shelf : null,
    last_restocked: normaliseDate(input.last_restocked),
    // Null means "not recorded" and the estimate is used instead. Never
    // filled in from restocked + shelf life: a fabricated date is
    // indistinguishable from one read off a label once it is stored.
    use_by: normaliseDate(input.use_by)
  };
}

/**
 * Stock whose amount is missing or zero — nothing usable to diff against.
 *
 * Surfaced at the top of the pantry so a stocktake that skipped the amount
 * can be finished, rather than quietly producing a shopping list that
 * rebuys everything.
 */
export function needsAmount(rows, nowISO) {
  // A row with a level ("plenty", "low") already answers "have I got
  // enough", so it needs no amount (3 Oct 2026: the quick start adds a
  // cupboard's worth of staples this way, and listing all of them as
  // "to fix" would undo the point of it).
  return (rows || []).filter((row) => (row.current_qty == null || Number(row.current_qty) === 0)
    && !(row.current_qty == null && effectiveLevel(row, nowISO)));
}

/**
 * The unit a new pantry row should start in, by category.
 *
 * You buy a JAR of harissa, not 180 grams of it — the pack size is already
 * in the name. `item` is right for almost everything on a shelf; loose fresh
 * food is the exception worth weighing. A starting point the user can
 * change, never a silent decision.
 */
export function defaultUnitFor(category) {
  return category === 'food_fresh' ? 'g' : 'item';
}

export async function addStock(input) {
  if (!input || !input.food_id) {
    return { ok: false, error: new Error('Pick what this is first.') };
  }
  if (!isValidUnit(input.unit)) {
    return { ok: false, error: new Error(`"${input.unit}" is not a unit this app understands.`) };
  }
  const { data, error } = await supabase
    .from(TABLE)
    .insert(buildPayload(input))
    .select()
    .single();
  if (error) return { ok: false, error };
  return { ok: true, data };
}

export async function updateStock(stockId, patch = {}) {
  const next = {};
  if (patch.current_qty !== undefined) {
    // '' clears the amount back to "not recorded" rather than to zero.
    if (patch.current_qty === '' || patch.current_qty === null) {
      next.current_qty = null;
    } else {
      const qty = Number(patch.current_qty);
      if (!Number.isFinite(qty) || qty < 0) {
        return { ok: false, error: new Error('Enter a quantity of zero or more.') };
      }
      next.current_qty = Math.round(qty * 100) / 100;
    }
  }
  if (patch.unit !== undefined) {
    if (!isValidUnit(patch.unit)) {
      return { ok: false, error: new Error(`"${patch.unit}" is not a unit this app understands.`) };
    }
    next.unit = patch.unit;
  }
  if (patch.default_location !== undefined) {
    next.default_location = String(patch.default_location).trim() || null;
  }
  if (patch.level !== undefined) {
    // Phase 31 part three. Stamped here and nowhere else, so it always
    // matches the value it describes. updated_at cannot do this job:
    // schema.md warns it moves on any edit, so changing an item's location
    // would report its level as fresh.
    next.level_set_at = patch.level ? new Date().toISOString() : null;
    // Null is "nothing said", and it is NOT 'none'. Collapsing those two
    // would put the whole cupboard on the shopping list at once.
    if (patch.level === '' || patch.level === null) {
      next.level = null;
    } else if (!LEVELS.includes(patch.level)) {
      return { ok: false, error: new Error(`"${patch.level}" is not a level.`) };
    } else {
      next.level = patch.level;
    }
  }
  if (patch.reorder_at !== undefined) {
    // Null means never remind, and that is the default. Zero is a real
    // threshold — "tell me when it is gone" — so it must not be collapsed
    // into null by a falsy check.
    if (patch.reorder_at === '' || patch.reorder_at === null) {
      next.reorder_at = null;
    } else {
      const at = Number(patch.reorder_at);
      if (!Number.isFinite(at) || at < 0) {
        return { ok: false, error: new Error('A reminder level cannot be negative.') };
      }
      next.reorder_at = Math.round(at * 100) / 100;
    }
  }
  if (patch.shelf_life_days !== undefined) {
    if (patch.shelf_life_days === '' || patch.shelf_life_days === null) {
      next.shelf_life_days = null;
    } else {
      const days = Number(patch.shelf_life_days);
      if (!Number.isInteger(days) || days <= 0) {
        return { ok: false, error: new Error('Shelf life must be a whole number of days.') };
      }
      next.shelf_life_days = days;
    }
  }
  if (patch.use_by !== undefined) {
    next.use_by = normaliseDate(patch.use_by);
  }
  if (patch.last_restocked !== undefined) {
    next.last_restocked = normaliseDate(patch.last_restocked);
  }

  const { data, error } = await supabase
    .from(TABLE)
    .update(next)
    .eq('id', stockId)
    .select()
    .single();
  if (error) return { ok: false, error };
  return { ok: true, data };
}

export async function removeStock(stockId) {
  const { error } = await supabase.from(TABLE).delete().eq('id', stockId);
  if (error) return { ok: false, error };
  return { ok: true };
}

/** Today as an ISO date, for defaulting "last restocked" to now. */
export function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * How a stock row is doing on freshness.
 *
 * PURE — no clock of its own beyond the date passed in, so it can be tested
 * against fixed dates rather than whatever today happens to be.
 *
 * @returns {{ state: 'unknown'|'fresh'|'soon'|'past', daysLeft: number|null,
 *             daysSince: number|null, reason: string }}
 *   `unknown` is a first-class answer, not a failure: without both a restock
 *   date and a shelf life there is nothing to work out, and the UI must say
 *   so rather than imply the item is fine.
 */
export function freshness(row, todayISO = todayIso()) {
  const restocked = normaliseDate(row && row.last_restocked);
  const shelf = row && Number(row.shelf_life_days);
  const useBy = normaliseDate(row && row.use_by);
  const day = 86400000;

  // ---- A printed date beats a calculation, always ----
  // shelf_life_days is a guess: N days from whenever you happened to stock
  // it. use_by is what the jar says. When both exist the jar wins, and
  // `source` travels with the result so the wording can stay honest about
  // which one it is — an estimate shown as a hard date gets trusted in
  // front of an open fridge.
  if (useBy) {
    const daysLeft = Math.round((Date.parse(`${useBy}T00:00:00Z`) - Date.parse(`${todayISO}T00:00:00Z`)) / day);
    const daysSince = restocked
      ? Math.round((Date.parse(`${todayISO}T00:00:00Z`) - Date.parse(`${restocked}T00:00:00Z`)) / day)
      : null;
    // A fixed five-day window, not a fifth of the shelf life: with a real
    // date there is no shelf life to take a fifth OF, and five days is
    // about one shop.
    let state = 'fresh';
    if (daysLeft < 0) state = 'past';
    else if (daysLeft <= 5) state = 'soon';
    return { state, daysLeft, daysSince, useBy, source: 'label', reason: '' };
  }

  if (!restocked && !Number.isFinite(shelf)) {
    return { state: 'unknown', daysLeft: null, daysSince: null, source: 'none', reason: 'no use-by date or shelf life recorded' };
  }
  if (!restocked) {
    return { state: 'unknown', daysLeft: null, daysSince: null, source: 'none', reason: 'no use-by date, and no date stocked' };
  }
  if (!Number.isFinite(shelf) || shelf <= 0) {
    return { state: 'unknown', daysLeft: null, daysSince: null, source: 'none', reason: 'no use-by date or shelf life recorded' };
  }

  const daysSince = Math.round((Date.parse(`${todayISO}T00:00:00Z`) - Date.parse(`${restocked}T00:00:00Z`)) / day);
  const daysLeft = shelf - daysSince;

  // "Soon" is a fifth of the shelf life, minimum two days: two days is
  // meaningful warning for fresh food, a fifth is meaningful for a tin.
  const window = Math.max(2, Math.round(shelf / 5));
  let state = 'fresh';
  if (daysLeft < 0) state = 'past';
  else if (daysLeft <= window) state = 'soon';

  return { state, daysLeft, daysSince, useBy: null, source: 'estimate', reason: '' };
}

/**
 * Plain words for a freshness result. Never a colour, never an icon alone —
 * and never alarming: this is food you HAVE, not a mistake you made
 * (principle 1).
 */
export function describeFreshness(result) {
  if (!result || result.state === 'unknown') {
    return result && result.reason ? `Freshness unknown — ${result.reason}` : 'Freshness unknown';
  }
  const { state, daysSince, daysLeft } = result;

  // A real date is stated as one. NO "about" anywhere in this branch: the
  // whole point of reading it off the label is that it is not a guess.
  if (result.source === 'label') {
    const on = `Use by ${formatUseBy(result.useBy)}`;
    if (state === 'past') {
      const over = Math.abs(daysLeft);
      return `${on} — that was ${over} day${over === 1 ? '' : 's'} ago. Worth a look.`;
    }
    if (daysLeft === 0) return `${on} — that is today. Good one to use up.`;
    if (state === 'soon') {
      return `${on} — ${daysLeft} day${daysLeft === 1 ? '' : 's'} left. Good one to use up.`;
    }
    return `${on} — ${daysLeft} days left.`;
  }

  const since = `Stocked ${daysSince === 0 ? 'today' : `${daysSince} day${daysSince === 1 ? '' : 's'} ago`}`;
  if (state === 'past') {
    const over = Math.abs(daysLeft);
    return `${since} — past its usual ${daysSince + daysLeft} days by ${over} day${over === 1 ? '' : 's'}. Worth a look.`;
  }
  if (state === 'soon') {
    return `${since} — about ${daysLeft} day${daysLeft === 1 ? '' : 's'} left. Good one to use up.`;
  }
  return `${since} — about ${daysLeft} days left.`;
}

/** "3 September 2026", so a date is never ambiguous between 03/09 and 09/03. */
function formatUseBy(iso) {
  const months = ['January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'];
  const [y, m, d] = String(iso).split('-').map(Number);
  if (!y || !m || !d) return iso;
  return `${d} ${months[m - 1]} ${y}`;
}

// ---- Fresh food only (30 Nov 2026) -----------------------------------------
// Graeme: Use soon nagged about flour "used by 31 October" and an avocado
// "stocked 46 days ago". Neither helps: flour keeps, and the avocado was
// eaten weeks ago. So Use soon speaks only about fresh food (a shelf life of
// a month or less), and goes quiet a few days after the date: by then it has
// been used or thrown away, and saying so again is nagging.
export const FRESH_DAYS = 30;
export const PAST_GRACE_DAYS = 3;

/** Food that goes off within a month. Pure. */
export function isFreshFood(row) {
  const shelf = Number(row && row.shelf_life_days);
  return Number.isFinite(shelf) && shelf > 0 && shelf <= FRESH_DAYS;
}

/** Stock worth using up soon, most urgent first. The Phase 7 "use soon" signal. */
export function useSoon(rows, todayISO = todayIso()) {
  return (rows || [])
    .map((row) => ({ row, freshness: freshness(row, todayISO) }))
    .filter((entry) => entry.freshness.state === 'soon' || entry.freshness.state === 'past')
    .sort((a, b) => (a.freshness.daysLeft ?? 0) - (b.freshness.daysLeft ?? 0));
}

/**
 * What Today and the reminder mention: fresh food only, and nothing more
 * than a few days past its date. The Worth using up page keeps the full
 * list for anyone who wants to go through the cupboards. Pure.
 */
export function useSoonFresh(rows, todayISO = todayIso()) {
  return useSoon(rows, todayISO)
    .filter((entry) => isFreshFood(entry.row))
    .filter((entry) => entry.freshness.state !== 'past' || (entry.freshness.daysLeft ?? 0) >= -PAST_GRACE_DAYS);
}


// ---- Phase 31 part three: levels go stale --------------------------------
// The Round 1 re-trace found the flaw the handoff had feared. Jodie marked
// everything "plenty" in week one, ate most of it, and by week three the
// list was UNDER-buying — which is worse than over-buying, because you find
// out at the hob.
//
// A level that never ages is drift wearing a different hat.

/** How long a rough level stays believable, with no shelf life to go on. */
const DEFAULT_LEVEL_DAYS = 21;

/** Nothing stays believable longer than this, however long it keeps. */
const MAX_LEVEL_DAYS = 28;

/**
 * How long this item's level should be trusted.
 *
 * Shelf life is the best available guide: "plenty" of tinned tomatoes is
 * still roughly true in a month; "plenty" of milk is not true on Friday.
 */
export function levelLifespanDays(row) {
  const shelf = Number(row && row.shelf_life_days);
  if (Number.isFinite(shelf) && shelf > 0) return Math.min(shelf, MAX_LEVEL_DAYS);
  return DEFAULT_LEVEL_DAYS;
}

/**
 * Is this rough level too old to act on?
 *
 * False when there is no level at all — nothing said cannot go stale.
 * False when it was never stamped: rows set before this shipped are given
 * the benefit of the doubt rather than all expiring at once.
 */
export function levelIsStale(row, nowISO) {
  if (!row || !row.level) return false;
  if (!row.level_set_at) return false;
  const set = Date.parse(row.level_set_at);
  const now = Date.parse(nowISO || new Date().toISOString());
  if (!Number.isFinite(set) || !Number.isFinite(now)) return false;
  const days = (now - set) / 86400000;
  return days > levelLifespanDays(row);
}

/**
 * The level to actually act on: the stored one, or null once it is stale.
 *
 * ---- What stale degrades TO, and why it matters ----
 * A stale "plenty" becomes UNKNOWN, never MISSING.
 *
 * Unknown never demotes a recipe and never reaches the shopping list
 * (Phase 14), so nothing floods. If stale degraded to missing, every
 * forgotten item would land on the list at once and the fix for
 * under-buying would become a worse over-buying problem.
 *
 * Not knowing is not evidence of absence. That rule has held everywhere
 * else in this app and it holds here.
 */
export function effectiveLevel(row, nowISO) {
  if (!row || !row.level) return null;
  return levelIsStale(row, nowISO) ? null : row.level;
}

/** Rows whose level has aged out, for the sweep to offer. */
export function staleLevels(stock = [], nowISO) {
  return stock.filter((row) => levelIsStale(row, nowISO));
}
