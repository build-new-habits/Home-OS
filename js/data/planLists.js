// js/data/planLists.js — 16 Dec 2026 v9
// v9: linkRecipe — a thing on a list gets its recipe, and if it is already
//     on a day the plan swaps the idea for the recipe there too.
//     relinkEntry — when the plate swaps an idea for a recipe, the list item
//     follows (Graeme: "fix items in the list retrospectively").
// v8: addToPool() — a recipe straight into Not on a day yet (persona trace J1.pool).
// v7: ideas lists. A food list named for a meal ("Lunch ideas", "Dinner", "Breakfasts")
// is a standing set of options for that meal: it shows on every plate of that meal,
// picking from it never uses it up, and it does not count towards Free's lists.
// v6 (Graeme, 4 Dec 2026: "Lists are for events like planning meals over
// Christmas, but I should be able to assign shopping days too"): a list's
// shopping days (list.shopping; plan_lists.shopping, migration 045). Until
// 045 runs they stay on the phone.
// v5 (revision 37, the household layer): who can see a list — everyone,
// only whoever made it, or everyone except some members — enforced by the
// database; things lists, ticked off (done); things lists stay out of the
// pool. Until migration 037 runs, a list that is not for everyone is NEVER
// sent to the household: it stays on this phone, so a presents list cannot
// leak by arriving early.
// v4: every change to the plan from here asks the shopping list to follow
// (requestListSync, debounced) — before this, the list only caught up when
// another screen changed the plan. placeItems says which plan entries it made; copyList (use a list
// again, its days moved to the new date if you like).
// v3: cooked, not eaten yet (revision 36): kept (fridge or freezer),
// portions and use_by on an item; addCooked; the pool leads with them,
// soonest first; placed, they go on the plan as leftovers. Until migration
// 036 runs those three stay on the phone and the rest still syncs.
// v2: the pool (what is not on a day yet), and the plan's own moves kept
// in step with the lists: moveEntries, backToPool.
// v1: Lists, the notebook the plan starts from (revision 35).
//
// Graeme, 30 Nov 2026: "What I do is write a list of meals I want to eat
// over Christmas time, Easter or holidays. Then I choose what days they go
// on. The notes in a book should be quick and easy, not necessarily
// assigned — yet." And later: "Select the pills I want, then add those."
//
// ---- What a list is ----
// A title, an optional date ("Christmas", 25 Dec), and items. An item is a
// name first. It may be linked to one of your meals or a library recipe,
// may sit in a group ("Christmas dinner": turkey, roast potatoes, sprouts),
// and may be on a day. Being on a day is a real weekly_meal_plan entry, so
// it shows on the plan, Today and the shopping list like any other meal;
// the item remembers which entry, so it can be moved or taken off again.
// An item with no recipe goes on the plan as an idea (data/mealIdeas.js).
//
// ---- The phone first, the household second ----
// The same shape as data/upkeep.js. Writing a list is a notebook action and
// must work with no signal and before migration 035 has run: every change
// lands on the phone (localStorage), then is mirrored to plan_lists and
// plan_list_items. Ids are made on the phone, so a replay is an upsert.
// Nothing is deleted: a list is archived and an item marked removed, so an
// offline phone replaying later cannot bring back what someone else took
// away.
//
// Putting items on days is the exception: it writes weekly_meal_plan, which
// needs a signal, and says so plainly when there isn't one.
//
// ---- Contract ----
// { ok, data|error } returns, nothing thrown at views, no user_id or
// household_id on writes (the columns default; RLS scopes them).

import { supabase } from '../supabaseClient.js';
import { attemptWrite, isOffline, withTimeout } from '../lib/net.js';
import { mondayOf } from '../lib/weeks.js';
import { addPlanEntry, updatePlanEntry, removePlanEntry } from './mealPlan.js';
import { createIdea } from './mealIdeas.js';
import { addLibraryRecipe } from './recipeLibrary.js';
import { requestListSync } from './listSync.js';
import { loadHearth, isHearth, FREE_LIMITS } from './hearth.js';

const LISTS = 'plan_lists';
const ITEMS = 'plan_list_items';
const LOCAL_KEY = 'home-os-plan-lists';

const LIST_FIELDS = ['id', 'title', 'kind', 'occasion_date', 'archived', 'created_at', 'visibility', 'hidden_from', 'shopping'];
// Read, never written: who made the list (the database fills it in).
const LIST_READ = [...LIST_FIELDS, 'user_id'];
const LIST_LATE = ['visibility', 'hidden_from'];
let lateListColumns = true;
// v6 (migration 045): an event's shopping days. Until 045 runs they stay on
// the phone, and everything else about the list still syncs.
let shoppingColumn = true;
const listFields = () => LIST_READ.filter((f) => (lateListColumns || !LIST_LATE.includes(f)) && (shoppingColumn || f !== 'shopping'));
const stripListLate = (row) => { const out = { ...row }; for (const f of LIST_LATE) delete out[f]; if (!shoppingColumn) delete out.shopping; return out; };
const stripShopping = (row) => { const out = { ...row }; delete out.shopping; return out; };
function missingShoppingColumn(error) {
  return Boolean(error) && (error.code === '42703' || error.code === 'PGRST204') && /shopping/.test(String(error.message || ''));
}
function missingListColumn(error) {
  return Boolean(error) && (error.code === '42703' || error.code === 'PGRST204' || LIST_LATE.some((f) => String(error.message || '').includes(f)));
}
export const VISIBILITY = Object.freeze([
  { value: 'household', label: 'Everyone in the household' },
  { value: 'private', label: 'Only me' },
  { value: 'hidden', label: 'Everyone except…' }
]);
const ITEM_FIELDS = ['id', 'list_id', 'name', 'meal_id', 'library_slug', 'group_name', 'position',
  'placed_entry_id', 'placed_on', 'placed_slot', 'removed', 'kept', 'portions', 'use_by', 'done'];

// v3: columns added after 035. Until 036 runs, the household copy is read
// and written without them and the phone keeps them (the Upkeep pattern).
const LATE_FIELDS = ['kept', 'portions', 'use_by', 'done'];
let lateColumns = true;
const itemFields = () => (lateColumns ? ITEM_FIELDS : ITEM_FIELDS.filter((f) => !LATE_FIELDS.includes(f)));
const stripLate = (row) => { const out = { ...row }; for (const f of LATE_FIELDS) delete out[f]; return out; };
function missingColumn(error) {
  return Boolean(error) && (error.code === '42703' || error.code === 'PGRST204' || LATE_FIELDS.some((f) => String(error.message || '').includes(f)));
}

export const MAX_TITLE = 80;
export const KEPT = Object.freeze([
  { value: 'fridge', label: 'Fridge', days: 2 },
  { value: 'freezer', label: 'Freezer', days: 90 }
]);
export const COOKED_TITLE = 'Cooked, ready to eat';

/**
 * May this household start one more list? Free keeps FREE_LIMITS.lists at a
 * time; Hearth any number. Nothing made is ever taken away.
 * @returns {Promise<{ ok: boolean, used: number, limit: number }>}
 */
export async function mayStartList() {
  await loadHearth().catch(() => null);
  const used = countedLists(readListsNow().lists);
  return { ok: isHearth() || used < FREE_LIMITS.lists, used, limit: FREE_LIMITS.lists };
}

/** Lists that count against Free's limit: yours, live, not the app's own, not ideas lists. Pure. */
export function countedLists(lists = []) {
  return lists.filter((l) => !l.archived && l.title !== COOKED_TITLE && l.title !== 'Not on a day yet' && !ideasSlotOf(l)).length;
}

// ---- Ideas lists (5 Dec 2026) ---------------------------------------------
// Graeme: "I've seen a soup I think would be good for lunch. I add it to my
// list and then I can select them into my meal plans."
export const IDEA_SLOTS = Object.freeze([
  { value: 'breakfast', label: 'Breakfast' },
  { value: 'lunch', label: 'Lunch' },
  { value: 'dinner', label: 'Dinner' },
  { value: 'snack', label: 'Snacks' }
]);
const IDEAS_RE = /^\s*(breakfast|lunch|dinner|snack)(?:es|s)?(?:\s+(?:ideas|options|list))?\s*$/i;

/** The meal a list holds ideas for, from its name, or null. Pure. */
export function ideasSlotOf(list) {
  if (!list || list.kind === 'things' || list.archived) return null;
  const m = String(list.title || '').match(IDEAS_RE);
  return m ? m[1].toLowerCase() : null;
}

/** "Lunch ideas". Pure. */
export function ideasTitle(slot) {
  const s = IDEA_SLOTS.find((x) => x.value === slot);
  return s ? `${s.label === 'Snacks' ? 'Snack' : s.label} ideas` : 'Ideas';
}

/** The ideas list for a meal, if there is one. Pure. */
export function ideasListFor(lists = [], slot) {
  return lists.find((l) => ideasSlotOf(l) === slot) || null;
}
export const MAX_NAME = 120;
export const MAX_GROUP = 60;
export const SLOTS = Object.freeze([
  { value: 'breakfast', label: 'Breakfast' },
  { value: 'lunch', label: 'Lunch' },
  { value: 'dinner', label: 'Dinner' }
]);
const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

/** Lists to start from, so the first visit is not a blank page. */
// Starters for a date (Christmas, presents) are offered only in the eight
// weeks before it (Graeme, 30 Nov 2026: "is it Christmas because the app is
// being smart and knows?" It was not: it showed all year). See startersFor.
export const STARTER_WEEKS = 8;
export const STARTERS = Object.freeze([
  { title: 'Dinners to have soon', blurb: 'The meals you fancy over the next week or two.' },
  { title: 'Lunch options', blurb: 'A few lunches to choose from on the day.' },
  { title: 'Christmas', blurb: 'Every meal and treat for the holidays, placed when you are ready.', occasion: 'christmas' },
  { title: 'Presents', blurb: 'Who to buy for and what, ticked off as you go. Hide it from anyone it would spoil.', kind: 'things', occasion: 'christmas' }
]);

// ---- Small pure helpers ---------------------------------------------------

function newId() {
  try { if (globalThis.crypto && globalThis.crypto.randomUUID) return globalThis.crypto.randomUUID(); } catch { /* fall through */ }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = Math.floor(Math.random() * 16);
    return (ch === 'x' ? r : (r % 4) + 8).toString(16);
  });
}

const tidy = (text, max) => String(text || '').replace(/\s+/g, ' ').trim().slice(0, max);

/** A local date from 'YYYY-MM-DD', at midday so no clock change moves it. Pure. */
export function dateOf(iso) {
  const [y, m, d] = String(iso || '').split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d, 12);
}

/** 'YYYY-MM-DD' for a Date, in local time. Pure. */
export function isoOf(date) {
  const p = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

/** iso plus n days. Pure. */
export function addDays(iso, n) {
  const d = dateOf(iso);
  if (!d) return null;
  d.setDate(d.getDate() + n);
  return isoOf(d);
}

/** Whole days from a to b (b later is positive). Pure. */
export function daysFrom(aIso, bIso) {
  const a = dateOf(aIso); const b = dateOf(bIso);
  if (!a || !b) return null;
  return Math.round((b - a) / 86400000);
}

/** The plan's keys for a date: the Monday of its week and its weekday. Pure. */
export function planKeys(iso) {
  const d = dateOf(iso);
  if (!d) return null;
  return { week_start: mondayOf(d), day_of_week: DAY_KEYS[d.getDay()] };
}

/** "Thu 3 Dec". Pure. */
export function shortDay(iso) {
  const d = dateOf(iso);
  return d ? d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : '';
}

/** "Thursday 3 December". Pure. */
export function longDay(iso) {
  const d = dateOf(iso);
  return d ? d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) : '';
}

/** The days to offer, from today: [{ iso, short, long, isToday }]. Pure. */
export function dayChoices(todayIso, count = 14) {
  return Array.from({ length: count }, (_, i) => {
    const iso = addDays(todayIso, i);
    return { iso, short: i === 0 ? 'Today' : shortDay(iso), long: i === 0 ? `Today, ${longDay(iso)}` : longDay(iso), isToday: i === 0 };
  });
}

export function cleanList(row) {
  const out = {};
  for (const f of LIST_FIELDS) if (row[f] !== undefined) out[f] = row[f];
  out.title = tidy(out.title, MAX_TITLE) || 'List';
  out.kind = out.kind === 'things' ? 'things' : 'food';
  out.occasion_date = out.occasion_date || null;
  out.archived = Boolean(out.archived);
  out.visibility = VISIBILITY.some((v) => v.value === out.visibility) ? out.visibility : 'household';
  out.hidden_from = out.visibility === 'hidden' && Array.isArray(out.hidden_from) ? out.hidden_from.filter(Boolean) : [];
  if (out.visibility === 'hidden' && !out.hidden_from.length) out.visibility = 'household';
  out.user_id = out.user_id || null;
  out.shopping = cleanShopping(out.shopping);
  return out;
}

// ---- v6: an event's shopping days -------------------------------------------
export const MAX_SHOP_DAYS = 4;
export const SHOP_DAY_LABELS = Object.freeze(['Big shop', 'Fresh things', 'Last bits']);

/** { days: [{ id, on, label, sent_at }], moved: { foodId: dayId } } or null. Pure. */
export function cleanShopping(raw) {
  let s = raw;
  if (typeof s === 'string') { try { s = JSON.parse(s); } catch { s = null; } }
  if (!s || typeof s !== 'object' || !Array.isArray(s.days)) return null;
  const days = s.days
    .filter((d) => d && /^\d{4}-\d{2}-\d{2}$/.test(String(d.on || '')))
    .map((d) => ({ id: String(d.id || d.on), on: d.on, label: tidy(d.label, 40) || 'Shop', sent_at: d.sent_at || null }))
    .sort((a, b) => a.on.localeCompare(b.on))
    .filter((d, i, all) => all.findIndex((x) => x.id === d.id) === i)
    .slice(0, MAX_SHOP_DAYS);
  if (!days.length) return null;
  const ids = new Set(days.map((d) => d.id));
  const moved = {};
  for (const [food, day] of Object.entries(s.moved || {})) if (ids.has(day)) moved[food] = day;
  return { days, moved };
}

/** Only sent once the database can keep it from the people it is not for. Pure. */
export function isShared(list) {
  return !list || list.visibility === 'household';
}

/** Whoever made a list decides who sees it. A list made on this phone is yours. Pure. */
export function canManage(list, myId) {
  return Boolean(list) && (!list.user_id || !myId || list.user_id === myId);
}

/** "Only you", "Hidden from Ellie", or '' for everyone. Pure. */
export function visibilityWords(list, members = []) {
  if (!list || list.visibility === 'household') return '';
  if (list.visibility === 'private') return 'Only you';
  const names = members.filter((m) => list.hidden_from.includes(m.id)).map((m) => m.display_name);
  return names.length ? `Hidden from ${names.join(' and ')}` : 'Hidden from some';
}

export function cleanItem(row) {
  const out = {};
  for (const f of ITEM_FIELDS) if (row[f] !== undefined) out[f] = row[f];
  out.name = tidy(out.name, MAX_NAME) || 'Item';
  out.meal_id = out.meal_id || null;
  out.library_slug = out.library_slug || null;
  out.group_name = tidy(out.group_name, MAX_GROUP) || null;
  out.position = Number.isInteger(out.position) ? out.position : 0;
  out.placed_entry_id = out.placed_entry_id || null;
  out.placed_on = out.placed_entry_id ? (out.placed_on || null) : null;
  out.placed_slot = out.placed_entry_id && SLOTS.some((s) => s.value === out.placed_slot) ? out.placed_slot : null;
  out.removed = Boolean(out.removed);
  out.kept = KEPT.some((k) => k.value === out.kept) ? out.kept : null;
  const portions = Number(out.portions);
  out.portions = out.kept && Number.isInteger(portions) && portions >= 1 && portions <= 20 ? portions : null;
  out.use_by = out.kept ? (out.use_by || null) : null;
  out.done = Boolean(out.done);
  return out;
}

/** True when the item is on a day. Pure. */
export function isPlaced(item) {
  return Boolean(item && item.placed_entry_id && item.placed_on);
}

/** A list's items, in the order they were written. Pure. */
export function itemsOf(items = [], listId) {
  return items.filter((i) => i.list_id === listId && !i.removed)
    .sort((a, b) => (a.position - b.position) || String(a.name).localeCompare(String(b.name)));
}

/**
 * Items as they are shown: loose ones first, then each group in the order
 * it was started. Pure.
 * @returns {{ name: string|null, items: object[] }[]}
 */
export function groupsOf(items = []) {
  const loose = items.filter((i) => !i.group_name);
  const named = new Map();
  for (const item of items) {
    if (!item.group_name) continue;
    if (!named.has(item.group_name)) named.set(item.group_name, []);
    named.get(item.group_name).push(item);
  }
  const out = [];
  if (loose.length) out.push({ name: null, items: loose });
  for (const [name, list] of named) out.push({ name, items: list });
  return out;
}

/** "8 things, 3 on days". Pure. */
export function summaryOf(items = []) {
  const n = items.length;
  if (!n) return 'Nothing written yet';
  const placed = items.filter(isPlaced).length;
  const things = `${n} ${n === 1 ? 'thing' : 'things'}`;
  if (!placed) return `${things}, none on a day yet`;
  if (placed === n) return `${things}, all on days`;
  return `${things}, ${placed} on ${placed === 1 ? 'a day' : 'days'}`;
}

/**
 * Lists in the order that matters: dated ones still to come, soonest first;
 * then undated, newest first; then dated ones that have passed. Archived
 * lists are left out. Pure.
 */
export function listOrder(lists = [], todayIso) {
  const live = lists.filter((l) => !l.archived);
  const coming = live.filter((l) => l.occasion_date && l.occasion_date >= todayIso)
    .sort((a, b) => a.occasion_date.localeCompare(b.occasion_date));
  const undated = live.filter((l) => !l.occasion_date)
    .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
  const past = live.filter((l) => l.occasion_date && l.occasion_date < todayIso)
    .sort((a, b) => b.occasion_date.localeCompare(a.occasion_date));
  return [...coming, ...undated, ...past];
}

/** Lines typed or pasted into the notebook: one item per line. Pure. */
export function namesFrom(text) {
  return String(text || '').split(/\n+/).map((t) => tidy(t.replace(/^[-*••]\s*/, ''), MAX_NAME)).filter(Boolean).slice(0, 40);
}

/**
 * Where each chosen item goes. All on one day (they make the meal together)
 * or one a day from that day (a list of dinners across the week). Pure.
 * @returns {{ item, iso: string, slot: string }[]}
 */
export function placementPlan(items = [], { iso, slot = 'dinner', spread = false } = {}) {
  return items.map((item, i) => ({ item, iso: spread ? addDays(iso, i) : iso, slot }));
}

/** The furthest day ahead Free can place on: the coming week, as the plan (FREE_LIMITS.planWeeksAhead 0). */
export const FREE_DAYS_AHEAD = 6;

/** True when a date is beyond Free's reach. Pure. */
export function needsHearth(iso, todayIso) {
  const n = daysFrom(todayIso, iso);
  return n !== null && n > FREE_DAYS_AHEAD;
}

// ---- The phone's copy -----------------------------------------------------

function emptyState() { return { lists: [], items: [], pendingLists: [], pendingItems: [] }; }

function readLocal() {
  try {
    const raw = JSON.parse(globalThis.localStorage.getItem(LOCAL_KEY) || 'null');
    if (!raw || typeof raw !== 'object') return emptyState();
    return { ...emptyState(), ...raw };
  } catch { return emptyState(); }
}

function writeLocal(state) {
  try { globalThis.localStorage.setItem(LOCAL_KEY, JSON.stringify(state)); } catch { /* storage full or blocked */ }
}

// ---- Mirroring ------------------------------------------------------------

let tablesMissing = false;

function missingTable(error) {
  return Boolean(error) && (error.code === '42P01' || error.code === 'PGRST205' || /does not exist|schema cache/i.test(error.message || ''));
}

// A plan entry or meal deleted elsewhere leaves a pointer the database will
// refuse (23503). Clear the plan pointer first, then the meal, rather than
// leaving the row pending for ever.
async function upsertItem(input) {
  const row = lateColumns ? input : stripLate(input);
  let { error } = await supabase.from(ITEMS).upsert(row, { onConflict: 'id' });
  if (error && error.code === '23503' && row.placed_entry_id) {
    Object.assign(row, { placed_entry_id: null, placed_on: null, placed_slot: null });
    ({ error } = await supabase.from(ITEMS).upsert(row, { onConflict: 'id' }));
  }
  if (error && error.code === '23503' && row.meal_id) {
    row.meal_id = null;
    ({ error } = await supabase.from(ITEMS).upsert(row, { onConflict: 'id' }));
  }
  return { error, row };
}

async function pushPending(state) {
  if (tablesMissing) return;
  const heldBack = () => new Set(state.lists.filter((l) => !lateListColumns && !isShared(l)).map((l) => l.id));
  if (state.pendingLists.length) {
    const toRow = (l) => { const r = cleanList(l); delete r.user_id; return r; };
    let held = heldBack();
    let rows = state.lists.filter((l) => state.pendingLists.includes(l.id) && !held.has(l.id)).map(toRow);
    if (rows.length) {
      let { error } = await supabase.from(LISTS).upsert(rows.map((r) => (lateListColumns ? (shoppingColumn ? r : stripShopping(r)) : stripListLate(r))), { onConflict: 'id' });
      if (error && shoppingColumn && missingShoppingColumn(error)) {
        // No 045 yet: the shopping days stay on this phone.
        shoppingColumn = false;
        ({ error } = await supabase.from(LISTS).upsert(rows.map((r) => (lateListColumns ? stripShopping(r) : stripListLate(r))), { onConflict: 'id' }));
      }
      if (error && lateListColumns && missingListColumn(error)) {
        // No 037 yet: send only the lists that are for everyone.
        lateListColumns = false;
        held = heldBack();
        rows = rows.filter((r) => !held.has(r.id));
        ({ error } = rows.length ? await supabase.from(LISTS).upsert(rows.map(stripListLate), { onConflict: 'id' }) : { error: null });
      }
      if (error) { if (missingTable(error)) tablesMissing = true; return; }
    }
    state.pendingLists = state.pendingLists.filter((id) => held.has(id));
  }
  if (state.pendingItems.length) {
    const held = heldBack();
    const rows = state.items.filter((i) => state.pendingItems.includes(i.id) && !held.has(i.list_id)).map(cleanItem);
    if (rows.length) {
      let { error } = await supabase.from(ITEMS).upsert(lateColumns ? rows : rows.map(stripLate), { onConflict: 'id' });
      if (error && lateColumns && missingColumn(error)) {
        lateColumns = false;
        ({ error } = await supabase.from(ITEMS).upsert(rows.map(stripLate), { onConflict: 'id' }));
      }
      if (error) {
        if (missingTable(error)) { tablesMissing = true; return; }
        // One at a time, so one bad row does not hold up the rest.
        const keep = [];
        for (const row of rows) {
          const out = await upsertItem(row);
          if (out.error) keep.push(row.id);
          else {
            const local = state.items.find((i) => i.id === row.id);
            if (local) Object.assign(local, cleanItem({ ...local, ...out.row }));
          }
        }
        state.pendingItems = [...keep, ...state.pendingItems.filter((id) => { const it = state.items.find((i) => i.id === id); return it && held.has(it.list_id); })];
        return;
      }
    }
    state.pendingItems = state.pendingItems.filter((id) => { const it = state.items.find((i) => i.id === id); return it && held.has(it.list_id); });
  }
}

async function mirror(state, { lists = [], items = [] } = {}) {
  state.pendingLists = [...new Set([...state.pendingLists, ...lists])];
  state.pendingItems = [...new Set([...state.pendingItems, ...items])];
  writeLocal(state);
  if (tablesMissing || isOffline()) return 'phone';
  try {
    await attemptWrite(async () => {
      await pushPending(state);
      return { data: null, error: null };
    });
  } catch { /* stays pending */ }
  writeLocal(state);
  return state.pendingLists.length || state.pendingItems.length ? 'phone' : 'household';
}

const view = (state, from) => ({ ok: true, data: { lists: state.lists, items: state.items, from } });

/**
 * Every list and item, from the household when it can, else the phone.
 * @returns {{ ok: true, data: { lists, items, from: 'household'|'phone' } }}
 */
export async function loadLists() {
  const state = readLocal();
  if (isOffline()) return view(state, 'phone');
  try {
    await withTimeout(pushPending(state));
    if (tablesMissing) { writeLocal(state); return view(state, 'phone'); }
    let [listsRes, itemsRes] = await withTimeout(Promise.all([
      supabase.from(LISTS).select(listFields().join(', ')),
      supabase.from(ITEMS).select(itemFields().join(', '))
    ]));
    if (listsRes.error && shoppingColumn && missingShoppingColumn(listsRes.error)) {
      shoppingColumn = false;
      listsRes = await withTimeout(supabase.from(LISTS).select(listFields().join(', ')));
    }
    if (listsRes.error && lateListColumns && missingListColumn(listsRes.error)) {
      lateListColumns = false;
      listsRes = await withTimeout(supabase.from(LISTS).select(listFields().join(', ')));
    }
    if (itemsRes.error && lateColumns && missingColumn(itemsRes.error)) {
      lateColumns = false;
      itemsRes = await withTimeout(supabase.from(ITEMS).select(itemFields().join(', ')));
    }
    if (listsRes.error || itemsRes.error) {
      if (missingTable(listsRes.error) || missingTable(itemsRes.error)) tablesMissing = true;
      writeLocal(state);
      return view(state, 'phone');
    }
    // Without 037, the phone's choices about who sees a list are kept.
    const localLists = new Map(state.lists.map((l) => [l.id, l]));
    const remoteLists = (listsRes.data || []).map((r) => {
      const mine = localLists.get(r.id) || {};
      // Without 045, the phone's shopping days are kept.
      const withShopping = shoppingColumn ? r : { ...r, shopping: mine.shopping };
      if (lateListColumns) return cleanList(withShopping);
      return cleanList({ ...withShopping, visibility: mine.visibility, hidden_from: mine.hidden_from });
    });
    if (!remoteLists.length && state.lists.length) {
      // 035 has just arrived: the phone's lists go up first.
      state.pendingLists = state.lists.map((l) => l.id);
      state.pendingItems = state.items.map((i) => i.id);
      await pushPending(state);
      writeLocal(state);
      return view(state, 'household');
    }
    // Anything still waiting to go up stays as the phone has it.
    const waitingLists = new Set(state.pendingLists);
    const waitingItems = new Set(state.pendingItems);
    const keepLists = state.lists.filter((l) => waitingLists.has(l.id));
    const keepItems = state.items.filter((i) => waitingItems.has(i.id));
    state.lists = [...remoteLists.filter((l) => !waitingLists.has(l.id)), ...keepLists];
    // Without 036, the phone's cooked details are kept on the rows it has.
    const localById = new Map(state.items.map((i) => [i.id, i]));
    const remoteItems = (itemsRes.data || []).map((r) => {
      if (lateColumns) return cleanItem(r);
      const mine = localById.get(r.id) || {};
      const merged = { ...r };
      for (const f of LATE_FIELDS) merged[f] = mine[f];
      return cleanItem(merged);
    });
    state.items = [...remoteItems.filter((i) => !waitingItems.has(i.id)), ...keepItems];
    writeLocal(state);
    return view(state, 'household');
  } catch {
    writeLocal(state);
    return view(state, 'phone');
  }
}

/** The phone's copy, at once, with no network. For a first paint. */
export function readListsNow() {
  const state = readLocal();
  return { lists: state.lists, items: state.items };
}

// ---- Lists ----------------------------------------------------------------

export async function createList({ title, occasion_date = null, kind = 'food', visibility = 'household', hidden_from = [] } = {}) {
  const name = tidy(title, MAX_TITLE);
  if (!name) return { ok: false, error: new Error('Give the list a name.') };
  const state = readLocal();
  const list = cleanList({ id: newId(), title: name, kind, occasion_date: occasion_date || null, archived: false,
    created_at: new Date().toISOString(), visibility, hidden_from, user_id: await myUserId() });
  state.lists.push(list);
  const where = await mirror(state, { lists: [list.id] });
  return { ok: true, data: list, where };
}

export async function updateList(id, patch = {}) {
  const state = readLocal();
  const list = state.lists.find((l) => l.id === id);
  if (!list) return { ok: false, error: new Error('That list has gone.') };
  if (patch.title !== undefined) {
    const name = tidy(patch.title, MAX_TITLE);
    if (!name) return { ok: false, error: new Error('Give the list a name.') };
    list.title = name;
  }
  if (patch.occasion_date !== undefined) list.occasion_date = patch.occasion_date || null;
  if (patch.archived !== undefined) list.archived = Boolean(patch.archived);
  if (patch.shopping !== undefined) list.shopping = cleanShopping(patch.shopping);
  if (patch.visibility !== undefined) {
    // Without 037 the household copy cannot be hidden, so a list already
    // there would stay visible: say so rather than pretend.
    if (!lateListColumns && patch.visibility !== 'household' && !state.pendingLists.includes(id)) {
      return { ok: false, error: new Error('Choosing who sees a list needs the latest database update (037). Until then, everyone in the household can see this one.') };
    }
    Object.assign(list, cleanList({ ...list, visibility: patch.visibility, hidden_from: patch.hidden_from || [] }));
    // Its things go with it, so they are held back or sent together.
    state.pendingItems = [...new Set([...state.pendingItems, ...state.items.filter((i) => i.list_id === id).map((i) => i.id)])];
  }
  const where = await mirror(state, { lists: [id] });
  return { ok: true, data: cleanList(list), where };
}

// ---- Items ----------------------------------------------------------------

/** Adds one item per line, at the end, optionally into a group. */
export async function addItems(listId, text, { group_name = null, meal = null, extra = {} } = {}) {
  const names = meal ? [tidy(meal.name, MAX_NAME)] : namesFrom(text);
  if (!names.length) return { ok: false, error: new Error('Write something to add.') };
  const state = readLocal();
  if (!state.lists.some((l) => l.id === listId)) return { ok: false, error: new Error('That list has gone.') };
  let position = Math.max(-1, ...state.items.filter((i) => i.list_id === listId).map((i) => i.position)) + 1;
  const made = names.map((name) => cleanItem({
    id: newId(), list_id: listId, name, group_name,
    meal_id: meal && meal.id ? meal.id : null,
    library_slug: meal && meal.slug ? meal.slug : null,
    position: position++,
    ...extra
  }));
  state.items.push(...made);
  const where = await mirror(state, { items: made.map((i) => i.id) });
  return { ok: true, data: made, where };
}

export async function updateItem(id, patch = {}) {
  const state = readLocal();
  const item = state.items.find((i) => i.id === id);
  if (!item) return { ok: false, error: new Error('That has gone from the list.') };
  if (patch.name !== undefined) {
    const name = tidy(patch.name, MAX_NAME);
    if (!name) return { ok: false, error: new Error('Give it a name.') };
    item.name = name;
  }
  if (patch.meal_id !== undefined) item.meal_id = patch.meal_id || null;
  if (patch.library_slug !== undefined) item.library_slug = patch.library_slug || null;
  const where = await mirror(state, { items: [id] });
  return { ok: true, data: cleanItem(item), where };
}

/**
 * Gives a list item its recipe. On a day already, the plan's idea is
 * swapped for the recipe on the same day and slot.
 * @param hit { id } one of yours, or { slug, name } from the library
 */
export async function linkRecipe(itemId, hit, libraryBySlug = null) {
  const state = readLocal();
  const item = state.items.find((i) => i.id === itemId);
  if (!item) return { ok: false, error: new Error('That has gone from the list.') };
  const link = { meal_id: hit.id || null, library_slug: hit.slug || null };
  if (item.placed_entry_id && item.placed_on) {
    if (isOffline()) return { ok: false, error: new Error('Changing a meal on a day needs a signal.') };
    const meal = await mealFor({ ...item, ...link }, libraryBySlug);
    if (!meal.ok) return meal;
    const keys = planKeys(item.placed_on);
    const added = await addPlanEntry({ meal_id: meal.id, ...keys, slot: item.placed_slot || 'dinner', is_leftover: Boolean(item.kept) });
    if (!added.ok) return added;
    const old = item.placed_entry_id;
    const gone = await removePlanEntry(old);
    if (!gone.ok && !/not found|no rows/i.test(String(gone.error && gone.error.message))) {
      await removePlanEntry(added.data.id);
      return { ok: false, error: gone.error };
    }
    link.meal_id = meal.id;
    item.placed_entry_id = added.data.id;
  }
  item.meal_id = link.meal_id;
  item.library_slug = link.library_slug;
  if (hit.name) item.name = tidy(hit.name, MAX_NAME) || item.name;
  const where = await mirror(state, { items: [itemId] });
  requestListSync();
  return { ok: true, data: cleanItem(item), where };
}

/** The plate swapped an idea for a recipe: the list item that put it there follows. */
export async function relinkEntry(oldEntryId, newEntryId, { meal_id = null, name = '' } = {}) {
  const state = readLocal();
  const touched = state.items.filter((i) => i.placed_entry_id && i.placed_entry_id === oldEntryId);
  if (!touched.length) return { ok: true, data: { relinked: 0 } };
  for (const item of touched) {
    item.placed_entry_id = newEntryId;
    if (meal_id) { item.meal_id = meal_id; item.library_slug = null; }
    if (name) item.name = tidy(name, MAX_NAME) || item.name;
  }
  await mirror(state, { items: touched.map((i) => i.id) });
  return { ok: true, data: { relinked: touched.length } };
}

/** Ticks things off a things list, or back on. */
export async function setItemsDone(ids = [], done = true) {
  const state = readLocal();
  const touched = state.items.filter((i) => ids.includes(i.id));
  for (const item of touched) item.done = Boolean(done);
  const where = await mirror(state, { items: touched.map((i) => i.id) });
  return { ok: true, data: touched.map(cleanItem), where };
}

let me = undefined;
/** The signed-in person's id, or null. Asked once. */
export async function myUserId() {
  if (me !== undefined) return me;
  try {
    const { data } = await supabase.auth.getSession();
    me = (data && data.session && data.session.user && data.session.user.id) || null;
  } catch { me = null; }
  return me;
}

/** Puts items in a group, or takes them out of one (name empty). */
export async function setGroup(ids = [], name = '') {
  const group = tidy(name, MAX_GROUP) || null;
  const state = readLocal();
  const touched = state.items.filter((i) => ids.includes(i.id));
  for (const item of touched) item.group_name = group;
  const where = await mirror(state, { items: touched.map((i) => i.id) });
  return { ok: true, data: touched.map(cleanItem), where };
}

/** Takes items off the list. Off the plan too, if they were on a day. */
export async function removeItems(ids = []) {
  const state = readLocal();
  const touched = state.items.filter((i) => ids.includes(i.id));
  const off = touched.filter(isPlaced);
  if (off.length) {
    const res = await takeOff(off.map((i) => i.id));
    if (!res.ok) return res;
  }
  const fresh = readLocal();
  for (const item of fresh.items.filter((i) => ids.includes(i.id))) item.removed = true;
  const where = await mirror(fresh, { items: ids });
  return { ok: true, data: { removed: ids.length }, where };
}

/** Brings removed items back (Undo). */
export async function restoreItems(ids = []) {
  const state = readLocal();
  for (const item of state.items.filter((i) => ids.includes(i.id))) item.removed = false;
  const where = await mirror(state, { items: ids });
  return { ok: true, data: { restored: ids.length }, where };
}

// ---- Days -----------------------------------------------------------------

/** The meal an item goes on the plan as: its own, a library one, or an idea. */
async function mealFor(item, libraryBySlug) {
  if (item.meal_id) return { ok: true, id: item.meal_id };
  if (item.library_slug && libraryBySlug && libraryBySlug.has(item.library_slug)) {
    const res = await addLibraryRecipe(libraryBySlug.get(item.library_slug));
    const meal = res.ok ? res.data : res.existing;
    if (meal && meal.id) return { ok: true, id: meal.id };
    return { ok: false, error: res.error || new Error(`Could not add ${item.name}.`) };
  }
  const idea = await createIdea(item.name);
  if (!idea.ok) return idea;
  return { ok: true, id: idea.data.id };
}

/**
 * Puts items on days. An item already on a day is moved, not doubled.
 * Needs a signal: these are real plan entries.
 * @param ids   items, in the order they should go
 * @param where { iso, slot, spread }
 * @param libraryBySlug Map of library recipes, for items linked to one
 * @returns {{ ok, data: { placed: number, failed: string[] } }}
 */
export async function placeItems(ids = [], { iso, slot = 'dinner', spread = false } = {}, libraryBySlug = null) {
  if (isOffline()) return { ok: false, error: new Error('Putting things on days needs a signal. Your list is safe on this phone.') };
  if (!planKeys(iso)) return { ok: false, error: new Error('Choose a day first.') };
  const state = readLocal();
  const chosen = ids.map((id) => state.items.find((i) => i.id === id)).filter(Boolean);
  const failed = [];
  const made = [];
  let placed = 0;
  for (const { item, iso: day, slot: s } of placementPlan(chosen, { iso, slot, spread })) {
    const keys = planKeys(day);
    let entryId = null;
    if (item.placed_entry_id) {
      const moved = await updatePlanEntry(item.placed_entry_id, { ...keys, slot: s });
      if (moved.ok) entryId = item.placed_entry_id;
    }
    if (!entryId) {
      const meal = await mealFor(item, libraryBySlug);
      if (!meal.ok) { failed.push(item.name); continue; }
      item.meal_id = meal.id;
      // Cooked already: a leftover, so it is not bought or cooked again.
      const added = await addPlanEntry({ meal_id: meal.id, ...keys, slot: s, is_leftover: Boolean(item.kept) });
      if (!added.ok) { failed.push(item.name); continue; }
      entryId = added.data.id;
    }
    Object.assign(item, { placed_entry_id: entryId, placed_on: day, placed_slot: s });
    made.push({ id: entryId, iso: day, slot: s });
    placed += 1;
  }
  await mirror(state, { items: chosen.map((i) => i.id) });
  if (placed) requestListSync();
  return { ok: true, data: { placed, failed, entries: made } };
}

/** Takes items off their days. They stay on the list. */
export async function takeOff(ids = []) {
  if (isOffline()) return { ok: false, error: new Error('Taking things off days needs a signal.') };
  const state = readLocal();
  const chosen = state.items.filter((i) => ids.includes(i.id) && i.placed_entry_id);
  for (const item of chosen) {
    const res = await removePlanEntry(item.placed_entry_id);
    // Already gone from the plan is fine: the aim is that it is not there.
    if (!res.ok && !/not found|no rows/i.test(String(res.error && res.error.message))) {
      return { ok: false, error: res.error };
    }
    Object.assign(item, { placed_entry_id: null, placed_on: null, placed_slot: null });
  }
  await mirror(state, { items: chosen.map((i) => i.id) });
  if (chosen.length) requestListSync();
  return { ok: true, data: { taken: chosen.length } };
}

// ---- The pool -------------------------------------------------------------
// Graeme, 30 Nov 2026: "It's more 7 meals, 7 lunch options, not necessarily
// a day." The pool is everything on a list that is not on a day yet, from
// lists with no date (Dinners to have soon, Lunch options) or a date in the
// coming week. Christmas stays in its own list until it is close.

export const POOL_TITLE = 'Not on a day yet';
export const POOL_DAYS = 7;

/** Items for the pool, by list: what is cooked first, soonest to eat first. Pure. */
export function poolOf(lists = [], items = [], todayIso) {
  const until = addDays(todayIso, POOL_DAYS);
  const live = lists.filter((l) => !l.archived && l.kind !== 'things' && (!l.occasion_date || (l.occasion_date >= todayIso && l.occasion_date <= until)));
  const groups = live.map((list) => ({ list, items: itemsOf(items, list.id).filter((i) => !isPlaced(i)) }))
    .filter((g) => g.items.length);
  for (const g of groups) {
    g.cooked = g.items.some(isCooked);
    if (g.cooked) g.items.sort((a, b) => String(a.use_by || '9999').localeCompare(String(b.use_by || '9999')));
  }
  return [...groups.filter((g) => g.cooked), ...groups.filter((g) => !g.cooked)];
}

// ---- Cooked, not eaten yet (revision 36) -----------------------------------

/** True for something already cooked or bought ready: it has a place it is kept. Pure. */
export function isCooked(item) {
  return Boolean(item && item.kept);
}

/**
 * When to eat it by, if nobody says. Leftovers in the fridge: two days, the
 * Food Standards Agency's advice. The freezer: three months, for best
 * quality. Pure.
 */
export function useByDefault(kept, todayIso) {
  const k = KEPT.find((x) => x.value === kept);
  return k ? addDays(todayIso, k.days) : null;
}

/** "Fridge, 2 portions, eat by Wed 2 Dec". Plain words, no colour needed. Pure. */
export function cookedNote(item, todayIso) {
  if (!isCooked(item)) return '';
  const where = (KEPT.find((k) => k.value === item.kept) || { label: '' }).label;
  const portions = item.portions ? `${item.portions} ${item.portions === 1 ? 'portion' : 'portions'}` : '';
  let when = '';
  if (item.use_by) {
    const n = daysFrom(todayIso, item.use_by);
    if (n < 0) when = `eat-by date was ${shortDay(item.use_by)}, check it first`;
    else if (n === 0) when = 'eat today';
    else if (n === 1) when = 'eat by tomorrow';
    else when = item.kept === 'freezer' ? `best by ${shortDay(item.use_by)}` : `eat by ${shortDay(item.use_by)}`;
  }
  return [where, portions, when].filter(Boolean).join(', ');
}

/**
 * Puts something cooked in the pool: Tuesday's spare chilli, a lasagne in
 * the freezer, a ready meal in the fridge.
 */
export async function addCooked({ name, meal_id = null, kept = 'fridge', portions = null, use_by = null } = {}, todayIso) {
  const title = tidy(name, MAX_NAME);
  if (!title) return { ok: false, error: new Error('Say what it is.') };
  if (!KEPT.some((k) => k.value === kept)) return { ok: false, error: new Error('Fridge or freezer?') };
  const state = readLocal();
  let list = state.lists.find((l) => !l.archived && l.title === COOKED_TITLE);
  if (!list) {
    const made = await createList({ title: COOKED_TITLE });
    if (!made.ok) return made;
    list = made.data;
  }
  return addItems(list.id, '', {
    meal: { id: meal_id, name: title },
    extra: { kept, portions: portions ? Number(portions) : null, use_by: use_by || useByDefault(kept, todayIso) }
  });
}

/** The list item a plan entry came from, if any. Pure. */
export function itemForEntry(items = [], entryId) {
  return items.find((i) => i.placed_entry_id === entryId && !i.removed) || null;
}

/**
 * Moves plan entries, keeping any list item that put them there in step.
 * @param moves [{ entry_id, iso, slot }]
 */
export async function moveEntries(moves = []) {
  if (isOffline()) return { ok: false, error: new Error('Moving meals needs a signal.') };
  const state = readLocal();
  const touched = [];
  let moved = 0;
  for (const m of moves) {
    const keys = planKeys(m.iso);
    if (!keys) continue;
    const res = await updatePlanEntry(m.entry_id, { ...keys, ...(m.slot ? { slot: m.slot } : {}) });
    if (!res.ok) return { ok: false, error: res.error, data: { moved } };
    moved += 1;
    const item = itemForEntry(state.items, m.entry_id);
    if (item) { item.placed_on = m.iso; if (m.slot) item.placed_slot = m.slot; touched.push(item.id); }
  }
  if (touched.length) await mirror(state, { items: touched });
  if (moved) requestListSync();
  return { ok: true, data: { moved } };
}

/**
 * Puts a meal in the pool ("Not on a day yet") without it ever going on a
 * day: Add to plan from a recipe, when you know you want it but not when.
 * Persona trace J1.pool. Library recipes keep their slug, so a later
 * placement plans the library recipe.
 * @param {{ id?: string, name: string, slug?: string }} meal
 */
export async function addToPool(meal) {
  if (!meal || !meal.name) return { ok: false, error: new Error('Nothing to add.') };
  await loadLists().catch(() => null);
  const state = readLocal();
  let pool = state.lists.find((l) => !l.archived && l.title === POOL_TITLE);
  if (!pool) {
    const made = await createList({ title: POOL_TITLE });
    if (!made.ok) return made;
    pool = made.data;
  }
  const res = await addItems(pool.id, '', { meal: { id: meal.id || null, name: meal.name, slug: meal.slug || null } });
  if (res.ok) requestListSync();
  return res;
}

/**
 * Takes plan entries off their days and puts them in the pool: back on the
 * list they came from, or onto "Not on a day yet" if they never had one.
 * @param entries plan entries with their meals embedded
 */
export async function backToPool(entries = []) {
  if (isOffline()) return { ok: false, error: new Error('Taking meals off days needs a signal.') };
  let state = readLocal();
  const fromLists = entries.filter((e) => itemForEntry(state.items, e.id));
  if (fromLists.length) {
    const res = await takeOff(fromLists.map((e) => itemForEntry(state.items, e.id).id));
    if (!res.ok) return res;
  }
  const loose = entries.filter((e) => !fromLists.includes(e));
  if (!loose.length) return { ok: true, data: { pooled: entries.length } };
  state = readLocal();
  let pool = state.lists.find((l) => !l.archived && l.title === POOL_TITLE);
  if (!pool) {
    const made = await createList({ title: POOL_TITLE });
    if (!made.ok) return made;
    pool = made.data;
  }
  for (const entry of loose) {
    const res = await removePlanEntry(entry.id);
    if (!res.ok) return { ok: false, error: res.error };
    const meal = entry.meals || { id: entry.meal_id, name: 'A meal' };
    await addItems(pool.id, '', { meal: { id: meal.id, name: meal.name } });
  }
  requestListSync();
  return { ok: true, data: { pooled: entries.length } };
}

// ---- Use a list again ---------------------------------------------------------
// Graeme, 30 Nov 2026: reuse what worked — "copy last Christmas". A copy has
// the same things, groups and recipes, and none of them on a day. With
// keepDays (Hearth), each thing that was on a day goes on the same day
// relative to the list's date: Christmas Eve's dinner on next Christmas Eve.

/** Next year's date for an occasion, or null. Pure. */
export function sameDayNextYear(iso) {
  const d = dateOf(iso);
  if (!d) return null;
  const next = new Date(d.getFullYear() + 1, d.getMonth(), d.getDate(), 12);
  // 29 February has no twin: the 28th.
  if (next.getMonth() !== d.getMonth()) next.setDate(0);
  return isoOf(next);
}

/** Where each placed thing goes on the copy: [{ name, iso, slot }]. Pure. */
export function copiedDays(items = [], fromIso, toIso) {
  const shift = daysFrom(fromIso, toIso);
  if (shift === null) return [];
  return items.filter(isPlaced).map((i) => ({ name: i.name, iso: addDays(i.placed_on, shift), slot: i.placed_slot || 'dinner' }));
}

/**
 * Copies a list.
 * @returns {{ ok, data: { list, placed, failed } }}
 */
export async function copyList(listId, { title, occasion_date = null, keepDays = false } = {}, libraryBySlug = null, todayIso = isoOf(new Date())) {
  const state = readLocal();
  const from = state.lists.find((l) => l.id === listId);
  if (!from) return { ok: false, error: new Error('That list has gone.') };
  const made = await createList({ title: title || from.title, occasion_date, kind: from.kind });
  if (!made.ok) return made;
  const source = itemsOf(readLocal().items, listId);
  const fresh = readLocal();
  const pairs = source.map((item, i) => {
    const copy = cleanItem({
      id: newId(), list_id: made.data.id, name: item.name, meal_id: item.meal_id, library_slug: item.library_slug,
      group_name: item.group_name, position: i
    });
    return { item, copy };
  });
  fresh.items.push(...pairs.map((p) => p.copy));
  await mirror(fresh, { items: pairs.map((p) => p.copy.id) });
  let placed = 0;
  const failed = [];
  if (keepDays && from.occasion_date && occasion_date) {
    const shift = daysFrom(from.occasion_date, occasion_date);
    // One call per day and meal, so things that were together stay together.
    const byDay = new Map();
    for (const { item, copy } of pairs) {
      if (!isPlaced(item)) continue;
      const iso = addDays(item.placed_on, shift);
      if (iso < todayIso) { failed.push(item.name); continue; }
      const key = `${iso}|${item.placed_slot || 'dinner'}`;
      if (!byDay.has(key)) byDay.set(key, []);
      byDay.get(key).push(copy.id);
    }
    for (const [key, ids] of byDay) {
      const [iso, slot] = key.split('|');
      const res = await placeItems(ids, { iso, slot }, libraryBySlug);
      if (!res.ok) return { ok: true, data: { list: made.data, placed, failed: [...failed, ...ids.map(() => '')], error: res.error } };
      placed += res.data.placed;
      failed.push(...res.data.failed);
    }
  }
  return { ok: true, data: { list: made.data, placed, failed } };
}

/** For the gates: start from a clean phone. */
export function resetPlanListsForTests() {
  tablesMissing = false;
  me = undefined;
  try { globalThis.localStorage.removeItem(LOCAL_KEY); } catch { /* none */ }
}
