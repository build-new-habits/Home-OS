// js/data/upkeepMoves.js — 30 Nov 2026 v1
// v1: a chore moved to another day (revision 39).
//
// One move per job: { from, to }. Today and the week both read it, so a
// job moved to Thursday is not on Tuesday's list, and is on Thursday's.
// The household's (upkeep_moves); the phone keeps a copy and sends what it
// did with no signal next time. A move whose day has passed is let go: the
// job comes round as it normally would.

import { supabase } from '../supabaseClient.js';
import { isOffline } from '../lib/net.js';

const TABLE = 'upkeep_moves';
const KEY = 'home-os-upkeep-moves';
let tableMissing = false;
const missing = (e) => Boolean(e) && (e.code === '42P01' || e.code === 'PGRST205' || /does not exist|schema cache/i.test(e.message || ''));

function read() {
  try { const v = JSON.parse(globalThis.localStorage.getItem(KEY) || 'null'); return v && typeof v === 'object' ? { moves: {}, pending: [], ...v } : { moves: {}, pending: [] }; } catch { return { moves: {}, pending: [] }; }
}
function write(state) { try { globalThis.localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* fine */ } }

/** Moves still in force: job id → { from, to }. Pure apart from storage. */
export function readMovesNow(todayIso) {
  const out = {};
  for (const [id, m] of Object.entries(read().moves)) if (!todayIso || m.to >= todayIso) out[id] = m;
  return out;
}

async function push(jobId, move) {
  if (tableMissing || isOffline()) return false;
  const q = move
    ? supabase.from(TABLE).upsert({ job_id: jobId, from_date: move.from, to_date: move.to }, { onConflict: 'household_id,job_id' })
    : supabase.from(TABLE).delete().eq('job_id', jobId);
  const { error } = await q;
  if (error) { if (missing(error)) tableMissing = true; return false; }
  return true;
}

/** Moves (or with to null, un-moves) jobs. [{ jobId, from, to }] */
export async function setMoves(list = []) {
  const state = read();
  for (const { jobId, from, to } of list) {
    if (to && to !== from) state.moves[jobId] = { from, to }; else delete state.moves[jobId];
  }
  write(state);
  for (const { jobId } of list) {
    const sent = await push(jobId, state.moves[jobId] || null);
    if (!sent && !tableMissing) state.pending = [...new Set([...state.pending, jobId])];
  }
  write(state);
  return { ok: true, data: state.moves, where: tableMissing || state.pending.length ? 'phone' : 'household' };
}

/** The household's moves, after sending any made offline. */
export async function syncMoves(todayIso) {
  const state = read();
  if (tableMissing || isOffline()) return readMovesNow(todayIso);
  const still = [];
  for (const id of state.pending) if (!(await push(id, state.moves[id] || null))) still.push(id);
  state.pending = still;
  const { data, error } = await supabase.from(TABLE).select('job_id, from_date, to_date');
  if (error) { if (missing(error)) tableMissing = true; write(state); return readMovesNow(todayIso); }
  const moves = {};
  for (const r of data || []) moves[r.job_id] = { from: r.from_date, to: r.to_date };
  for (const id of still) { if (state.moves[id]) moves[id] = state.moves[id]; else delete moves[id]; }
  state.moves = moves;
  write(state);
  return readMovesNow(todayIso);
}

/** The moves as planDay wants them, with words for "Moved to Thu 3 Dec". */
export function movedForPlan(moves = {}, dayWord = (iso) => iso) {
  const out = {};
  for (const [id, m] of Object.entries(moves)) out[id] = { ...m, words: `Moved to ${dayWord(m.to)}` };
  return out;
}

export function resetMovesForTests() { tableMissing = false; try { globalThis.localStorage.removeItem(KEY); } catch { /* none */ } }
