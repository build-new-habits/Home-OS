// js/data/homeRooms.js — 1 Dec 2026 v1
// Your rooms and your pets (Graeme: "I don't have a utility room. I need to
// be able to edit rooms ... I also have extra rooms with different things
// in it, and we call it different names ... It's a guinea pig").
//
// The built-in rooms keep their keys (kitchen, utility…) so every job that
// already says room: 'utility' still finds its room. On top of them:
//   • rooms[key] = { name?, hidden? }  a built-in room renamed or removed;
//   • custom = [{ key: 'r-…', name }]  a room you added;
//   • pets = ['guinea_pig', …]         who lives with you.
// The household's copy is upkeep_home (migration 042). The phone keeps its
// own and sends it next time, so nothing waits on a signal or on 042.

import { supabase } from '../supabaseClient.js';
import { isOffline } from '../lib/net.js';
import { ROOM_LABELS, ROOM_ORDER, loadUpkeep, archiveJob } from './upkeep.js';

const KEY = 'home-os-rooms';
const TABLE = 'upkeep_home';
let tableMissing = false;
const missing = (e) => Boolean(e) && (e.code === '42P01' || e.code === 'PGRST205' || /does not exist|schema cache/i.test(e.message || ''));

/** Built-in rooms, in order. Pets is its own room once you have pet jobs. */
export const BUILT_IN = [...ROOM_ORDER, 'pets'];
const BUILT_IN_NAMES = { ...ROOM_LABELS, pets: 'Pets' };

export const PET_TYPES = Object.freeze([
  { value: 'dog', label: 'Dog' },
  { value: 'cat', label: 'Cat' },
  { value: 'guinea_pig', label: 'Guinea pig' },
  { value: 'rabbit', label: 'Rabbit' },
  { value: 'fish', label: 'Fish' },
  { value: 'other', label: 'Something else' }
]);

function empty() { return { rooms: {}, custom: [], pets: [], pending: false }; }
function read() {
  try {
    const v = JSON.parse(globalThis.localStorage.getItem(KEY) || 'null');
    return v && typeof v === 'object' ? { ...empty(), ...v } : empty();
  } catch { return empty(); }
}
function write(state) { try { globalThis.localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* the session still works */ } }

const clean = (name) => String(name || '').replace(/\s+/g, ' ').trim().slice(0, 40);

/** Every room, built-in then yours: [{ key, name, custom, hidden }]. */
export function allRooms(state = read()) {
  const out = BUILT_IN.map((key) => ({ key, name: clean(state.rooms[key] && state.rooms[key].name) || BUILT_IN_NAMES[key],
    custom: false, hidden: Boolean(state.rooms[key] && state.rooms[key].hidden) }));
  for (const r of state.custom) {
    out.push({ key: r.key, name: clean(r.name) || 'A room', custom: true, hidden: Boolean(state.rooms[r.key] && state.rooms[r.key].hidden) });
  }
  return out;
}

/** The rooms you have (not removed). */
export function myRooms() { return allRooms().filter((r) => !r.hidden); }

/** A room's name, yours if you renamed it. */
export function roomName(key) {
  const r = allRooms().find((x) => x.key === key);
  return r ? r.name : (BUILT_IN_NAMES[key] || 'Whole house');
}

export function isRoom(key) { return allRooms().some((r) => r.key === key); }

async function push(state) {
  if (tableMissing || isOffline()) return false;
  const { error } = await supabase.from(TABLE).upsert({ rooms: state.rooms, custom_rooms: state.custom, pets: state.pets }, { onConflict: 'household_id' });
  if (error) { if (missing(error)) tableMissing = true; return false; }
  return true;
}

async function save(state) {
  state.pending = true;
  write(state);
  if (await push(state)) { state.pending = false; write(state); }
  return { ok: true, data: state, where: state.pending ? 'phone' : 'household' };
}

/** The household's rooms and pets, after sending any change made offline. */
export async function syncRooms() {
  const state = read();
  if (tableMissing || isOffline()) return state;
  if (state.pending) { if (await push(state)) { state.pending = false; write(state); } else return state; }
  const { data, error } = await supabase.from(TABLE).select('rooms, custom_rooms, pets').maybeSingle();
  if (error) { if (missing(error)) tableMissing = true; return state; }
  if (!data) return state;
  const next = { rooms: data.rooms || {}, custom: Array.isArray(data.custom_rooms) ? data.custom_rooms : [], pets: Array.isArray(data.pets) ? data.pets : [], pending: false };
  write(next);
  return next;
}

export async function renameRoom(key, name) {
  const n = clean(name);
  if (!n) return { ok: false, error: new Error('A room needs a name.') };
  const state = read();
  const custom = state.custom.find((r) => r.key === key);
  if (custom) custom.name = n;
  else state.rooms[key] = { ...(state.rooms[key] || {}), name: n };
  return save(state);
}

function newKey() {
  const rand = (globalThis.crypto && globalThis.crypto.randomUUID) ? globalThis.crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10);
  return `r-${rand}`;
}

/** Adds a room of your own. Returns its key. */
export async function addRoom(name) {
  const n = clean(name);
  if (!n) return { ok: false, error: new Error('A room needs a name.') };
  const state = read();
  if (allRooms(state).some((r) => !r.hidden && r.name.toLowerCase() === n.toLowerCase())) return { ok: false, error: new Error(`You already have ${n}.`) };
  const key = newKey();
  state.custom.push({ key, name: n });
  const res = await save(state);
  return { ...res, data: { key, name: n } };
}

/**
 * Removes a room: it leaves your list and its jobs stop coming round
 * (archived, with their history kept). Returns what undo needs.
 */
export async function removeRoom(key) {
  const state = read();
  state.rooms[key] = { ...(state.rooms[key] || {}), hidden: true };
  await save(state);
  const res = await loadUpkeep();
  const ids = res.ok ? res.data.jobs.filter((j) => j.room === key && !j.archived).map((j) => j.id) : [];
  for (const id of ids) await archiveJob(id, true);
  return { ok: true, data: { key, jobIds: ids } };
}

/** Puts a removed room back, with the jobs it had. */
export async function restoreRoom(key, jobIds = []) {
  const state = read();
  if (state.rooms[key]) { delete state.rooms[key].hidden; }
  await save(state);
  for (const id of jobIds) await archiveJob(id, false);
  return { ok: true, data: { key } };
}

// ---- Pets ------------------------------------------------------------------

export function readPets() { return read().pets.slice(); }

export async function setPets(list = []) {
  const state = read();
  state.pets = [...new Set(list)].filter((p) => PET_TYPES.some((t) => t.value === p));
  return save(state);
}

export function resetRoomsForTests() { tableMissing = false; try { globalThis.localStorage.removeItem(KEY); } catch { /* none */ } }
