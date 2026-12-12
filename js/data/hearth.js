// js/data/hearth.js — 12 Dec 2026 v11
// v11: HEARTH_PRICE — £3.99 a month or £29.99 a year, first month free.
// v10: Free chooses its own ten library recipes each month (12 Dec 2026 trace:
// the student found the first 12 dinners all locked). The first ten whose
// method you open, or that you plan, are yours until the month ends.
// v9: Free searches the whole library and sees every card; this month's ten
// come with their method, and Free saves up to 5 library recipes (Graeme, 10 Dec 2026).
// v8: a linked home has Hearth while the home that linked it does (046, hearth_via_link).
// v7: parts of recipes never take a place in Free's month; a part is open with its dish.
// v7: the Basics are open to everyone and never take a dish's place.
// v6: Free is a good notebook; Hearth is a second pair of eyes (Graeme, 30 Nov
// 2026). prepAhead and freshTrips: the app thinking ahead for you.
// v5: upkeepOccasion card; the Upkeep week card says Hearth fits the week to your time each day.
// v4: the price comment matches the decision of 27 Nov.
// v3: aiImport — reading photos and captions with AI (Phase 45).
// v2: menus — a whole menu into My meals in one tap (Phase 38).
// Phase 36a. Free and Hearth.
//
// Graeme, 26 Nov 2026: "Free needs to be basic and premium has all features."
// Hearth is the paid tier (COMPETITIVE_POSITION.md v6). £3.99 a month or
// £29.99 a year per household, first month free (Graeme, 12 Dec 2026). No billing yet: a household is switched to
// Hearth by hand in Supabase until the store phase.
//
// ---- Where the answer comes from ----
// household_entitlements (migration 028): one row per household, readable by
// its members, writable by nobody but the database owner. A household can
// read whether it is Hearth; it cannot make itself Hearth. (The households
// table is no place for this: its members may update it.)
//
//   row says hearth, and hearth_until is empty or in the future → Hearth
//   row says free, or no row                                    → Free
//   table not there yet (before 028)                            → Hearth,
//     so the app does not suddenly shrink before the migration is run
//   offline                                                     → the last
//     answer this phone saw; Free if it has never seen one
//
// ---- What is never limited ----
// Accessibility settings, export and backup, cook mode, and anything already
// saved. Past a limit, everything made is still there to read and cook;
// only adding more is limited.

import { supabase } from '../supabaseClient.js';
import { isMissingColumnError } from './courses.js';
import { isLocalMode } from '../lib/localClient.js';

/** The Free limits. One table, so changing a number is one line. */
export const FREE_LIMITS = {
  recipes: 10,          // your own recipes (typed or imported, not library copies)
  importsPerMonth: 3,   // web links or pasted captions
  pantryItems: 30,
  libraryPerMonth: 10,  // Community library recipes with their method each month
  librarySaves: 5,      // library recipes saved into My meals (10 Dec 2026)
  planWeeksAhead: 0,    // this week only
  planSlots: ['dinner'], // dinners only
  lists: 3              // lists at a time (30 Nov 2026); the app's own Cooked and pool lists do not count
};

/** What each limit unlocks, in one sentence, for the Hearth card. */
export const WHAT_HEARTH_ADDS = {
  recipes: 'Hearth keeps as many of your own recipes as you like.',
  imports: 'Hearth imports as many recipes as you like, and reads Instagram, TikTok and cookbook photos too.',
  pantry: 'Hearth keeps your whole pantry, fills it from your shopping and tells you what to use soon.',
  library: 'Hearth opens the method of every recipe in the Community library.',
  librarySaves: 'Hearth saves as many library recipes as you like.',
  planAhead: 'Hearth plans any week ahead, and can repeat a week you liked.',
  planSlots: 'Hearth plans breakfasts, lunches, snacks and drinks as well as dinners.',
  weekShaper: 'Hearth shapes your week from your rules: fish and veggie nights, a match or the gym, what suits everyone, and what is in the pantry.',
  favourites: 'Hearth keeps your favourites and usuals, splits Groceries, Household and Toiletries, and builds your list each week.',
  menus: 'Hearth adds a whole menu to your meals in one tap, drinks included, ready to plan and shop for.',
  upkeepSeasons: 'Hearth adds seasonal jobs to your calendar in one tap, spread over Saturdays so no weekend gets heavy.',
  upkeepWeek: 'Hearth fits your week to the time you have each day, evens it out so no day gets heavy, and makes any day lighter when you need it.',
  upkeepOccasion: 'Hearth plans ahead for Christmas, Easter, guests or a party: the jobs before it, each on its own day, weeks ahead.',
  upkeepSupplies: 'Hearth puts cleaning supplies that are running low on the household part of your shopping list.',
  prepAhead: 'Hearth works out what to do before each meal — soak, marinate, defrost, and when to buy fresh things — and puts it on the right day.',
  reuseDays: 'Hearth copies a list onto the same days next time — Christmas Eve on next Christmas Eve — so last year’s plan is this year’s start.',
  freshTrips: 'Hearth spots fresh things bought too early for their meal, asks if you want them later, and puts them on a top-up shop for you.',
  turns: 'Hearth takes turns for you: a job goes round between people, a week each, and everyone’s Today knows whose turn it is.',
  fillWeek: 'Hearth fills the open meals for you: ideas from your recipes and the library, suited to your household, using up what needs using. You choose which to keep.',
  dayNutrition: 'Hearth adds up the whole day for you: energy, carbs, fat, protein and fibre, against UK reference intakes. Every recipe still shows its own.',
  hiddenLists: 'Hearth keeps a list from someone in the house, like presents, so their phone is never sent it.',
  lists: 'Hearth keeps as many lists as you like: Christmas, birthdays, holidays, presents, all at once.',
  sendRecipe: 'Hearth sends a meal’s recipe to someone, on WhatsApp or anywhere: “Can you cook dinner tonight? Here’s the recipe”, and says who’s cooking on everyone’s plan.',
  myMenus: 'Hearth keeps as many menus of your own as you like: one for Christmas Day, one for birthdays, one for Sunday lunch, each with drinks to match.',
  linkedHomes: 'Hearth links up to 3 homes to yours, like a son or daughter at university: they plan and shop for their own home, you share family recipes and send them meals, and they get Hearth too.',
  aiImport: 'Hearth reads a recipe from a photo of a cookbook page or card, or from a messy caption, and rewrites the steps plainly, with vegetarian and vegan swaps.'
};

const CACHE_KEY = 'home-os-hearth';
const IMPORTS_KEY = 'home-os-imports-month';

let known = null; // { hearth: boolean, until: string|null, from: 'household'|'cache'|'default' }

function readCache() {
  try { return JSON.parse(globalThis.localStorage.getItem(CACHE_KEY) || 'null'); } catch { return null; }
}
function writeCache(value) {
  try { globalThis.localStorage.setItem(CACHE_KEY, JSON.stringify(value)); } catch { /* fine */ }
}

/** Pure: is this entitlement row Hearth today? */
export function rowIsHearth(row, now = new Date()) {
  if (!row || row.plan !== 'hearth') return false;
  if (!row.hearth_until) return true;
  const until = Date.parse(row.hearth_until);
  return Number.isFinite(until) && until > now.getTime();
}

/** Reads the household's tier once per session. */
export async function loadHearth({ force = false } = {}) {
  if (known && !force) return known;
  // The test gates run the whole app against a stub database. They exercise
  // every feature, so under a stub the household is Hearth unless a gate
  // says otherwise (Tests/hearth.mjs sets 'data' to use the real path).
  // Nothing in the app sets either global.
  const tier = globalThis.__HOME_OS_TIER__;
  if (globalThis.__HOME_OS_SUPABASE_STUB__ && tier !== 'data') {
    known = { hearth: tier !== 'free', until: null, from: 'default' };
    return known;
  }
  // Trying it on this phone (no account) is Free.
  if (!supabase || typeof supabase.from !== 'function' || isLocalMode()) {
    known = { hearth: false, until: null, from: 'default' };
    return known;
  }
  try {
    const { data, error } = await supabase.from('household_entitlements').select('plan, hearth_until').limit(1);
    if (error) {
      // Before migration 028 there is no table: keep the app as it was.
      if (error.code === '42P01' || isMissingColumnError(error, 'plan') || /does not exist/i.test(error.message || '')) {
        known = { hearth: true, until: null, from: 'default' };
        return known;
      }
      throw error;
    }
    const row = (data && data[0]) || null;
    known = { hearth: rowIsHearth(row), until: row ? row.hearth_until : null, from: 'household' };
    // v8: Hearth through a linked home. Before 046 the function is missing: Free stays Free.
    if (!known.hearth && typeof supabase.rpc === 'function') {
      const via = await supabase.rpc('hearth_via_link').then((r) => r, () => null);
      if (via && !via.error && via.data === true) known = { hearth: true, until: null, from: 'link' };
    }
    writeCache(known);
    return known;
  } catch {
    const cached = readCache();
    known = cached ? { ...cached, from: 'cache' } : { hearth: false, until: null, from: 'default' };
    return known;
  }
}

/** Synchronous answer after loadHearth() has run; Free until it has. */
export function isHearth() {
  return Boolean(known && known.hearth);
}

/** For tests only. */
export function setHearthForTests(value) {
  known = value === null ? null : { hearth: Boolean(value), until: null, from: 'default' };
}

// ---- Counting what a Free household has ------------------------------------

/** Your own recipes: meals not copied from the library. */
export async function countOwnRecipes() {
  const { count, error } = await supabase.from('meals').select('id', { count: 'exact', head: true }).is('library_ref', null);
  return error ? 0 : (count || 0);
}

export async function countPantry() {
  const { count, error } = await supabase.from('pantry_stock').select('id', { count: 'exact', head: true });
  return error ? 0 : (count || 0);
}

function monthKey(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

/** Imports this calendar month, counted on this phone (Free is one phone). */
export function importsThisMonth(now = new Date()) {
  try {
    const saved = JSON.parse(globalThis.localStorage.getItem(IMPORTS_KEY) || 'null');
    return saved && saved.month === monthKey(now) ? Number(saved.count) || 0 : 0;
  } catch { return 0; }
}

export function countImport(now = new Date()) {
  const count = importsThisMonth(now) + 1;
  try { globalThis.localStorage.setItem(IMPORTS_KEY, JSON.stringify({ month: monthKey(now), count })); } catch { /* fine */ }
  return count;
}

// ---- The checks the screens ask -------------------------------------------

/**
 * May this household add one more of `what`?
 * @param {'recipes'|'imports'|'pantry'} what
 * @returns {Promise<{ ok: boolean, used?: number, limit?: number }>}
 */
export async function canAdd(what) {
  await loadHearth();
  if (isHearth()) return { ok: true };
  if (what === 'recipes') {
    const used = await countOwnRecipes();
    return { ok: used < FREE_LIMITS.recipes, used, limit: FREE_LIMITS.recipes };
  }
  if (what === 'imports') {
    const used = importsThisMonth();
    return { ok: used < FREE_LIMITS.importsPerMonth, used, limit: FREE_LIMITS.importsPerMonth };
  }
  if (what === 'pantry') {
    const used = await countPantry();
    return { ok: used < FREE_LIMITS.pantryItems, used, limit: FREE_LIMITS.pantryItems };
  }
  return { ok: true };
}

// ---- This month's Community library (Free) --------------------------------

function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/**
 * The ten library recipes a Free household sees this month. The same ten
 * for everyone all month, different next month. Pure.
 */
export function libraryThisMonth(slugs = [], now = new Date(), size = FREE_LIMITS.libraryPerMonth) {
  const key = monthKey(now);
  // 4 Dec 2026: parts of recipes (parts.json, slugs 'part-<dish>-…') never
  // take a dish's place in Free's month; a part is open when its dish is.
  return [...new Set(slugs)].filter((x) => !String(x).startsWith('part-') && !String(x).startsWith('basic-')).sort((a, b) => hash(`${key}:${a}`) - hash(`${key}:${b}`) || a.localeCompare(b)).slice(0, size);
}

/** The price, in one place (12 Dec 2026: yearly £29.99, first month free). */
export const HEARTH_PRICE = { month: '£3.99', year: '£29.99', freeMonths: 1 };

// ---- Free's own ten (v10) --------------------------------------------
const MINE_KEY = 'home-os-library-mine';

/** The library recipes this phone has chosen this month. */
export function libraryMine(now = new Date()) {
  try {
    const saved = JSON.parse(globalThis.localStorage.getItem(MINE_KEY) || 'null');
    if (saved && saved.month === monthKey(now) && Array.isArray(saved.slugs)) return saved.slugs;
  } catch { /* fine */ }
  return [];
}

/** How many of this month's ten are still to choose. */
export function libraryLeft(now = new Date()) {
  return Math.max(0, FREE_LIMITS.libraryPerMonth - libraryMine(now).length);
}

/**
 * Makes a library recipe one of this month's ten, if there is room.
 * Hearth, the Basics and recipes already chosen are always fine.
 * @returns {{ok: boolean, left: number, added: boolean}}
 */
export function claimLibrary(slug, now = new Date()) {
  // A part ('part-<dish>-…') is open with its dish; it never takes a place.
  const key = String(slug);
  if (isHearth() || key.startsWith('basic-')) return { ok: true, left: libraryLeft(now), added: false };
  const mine = libraryMine(now);
  if (key.startsWith('part-')) {
    const ok = mine.some((dish) => key.startsWith(`part-${dish}-`));
    return { ok, left: libraryLeft(now), added: false };
  }
  if (mine.includes(key)) return { ok: true, left: libraryLeft(now), added: false };
  if (mine.length >= FREE_LIMITS.libraryPerMonth) return { ok: false, left: 0, added: false };
  const next = [...mine, key];
  try { globalThis.localStorage.setItem(MINE_KEY, JSON.stringify({ month: monthKey(now), slugs: next })); } catch { /* fine */ }
  return { ok: true, left: FREE_LIMITS.libraryPerMonth - next.length, added: true };
}

/** Is a library recipe's method open now (chosen, or Hearth, or a Basic)? */
export function libraryOpen(slug, allSlugs, now = new Date()) {
  if (isHearth()) return true;
  // 4 Dec 2026: the Basics (steamed broccoli, boiled rice) are open to all,
  // a skills resource for first-time cooks; they never take a dish's place.
  if (String(slug).startsWith('basic-')) return true;
  const mine = libraryMine(now);
  if (String(slug).startsWith('part-')) return mine.some((dish) => String(slug).startsWith(`part-${dish}-`));
  return mine.includes(slug);
}

/** Could it be opened: chosen already, or there is room to choose it? */
export function libraryCanOpen(slug, allSlugs, now = new Date()) {
  return libraryOpen(slug, allSlugs, now) || (!String(slug).startsWith('part-') && libraryLeft(now) > 0);
}
