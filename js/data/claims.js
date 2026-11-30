// js/data/claims.js — 30 Nov 2026 v1
// v1: who is cooking, and who is doing the shop (revision 38).
//
// Anyone can claim a job; everyone sees it. Claims are read and written
// here, not through listPlan, so a database without migration 038 changes
// nothing else: until it runs, a claim is kept on this phone and said to be.

import { supabase } from '../supabaseClient.js';
import { isOffline } from '../lib/net.js';

const PLAN = 'weekly_meal_plan';
const LOCAL_KEY = 'home-os-claims';
let columnMissing = false;
const missing = (e) => Boolean(e) && (e.code === '42703' || e.code === 'PGRST204' || /cook_member_id|shopper_member_id/.test(e.message || ''));

function readLocal() {
  try { return JSON.parse(globalThis.localStorage.getItem(LOCAL_KEY) || '{}') || {}; } catch { return {}; }
}
function writeLocal(map) {
  try { globalThis.localStorage.setItem(LOCAL_KEY, JSON.stringify(map)); } catch { /* fine */ }
}

/** Who is cooking each of these plan entries: Map entry id → member id. */
export async function cooksFor(entryIds = []) {
  const local = readLocal();
  const out = new Map(entryIds.filter((id) => local[id]).map((id) => [id, local[id]]));
  if (!entryIds.length || columnMissing || isOffline()) return out;
  const { data, error } = await supabase.from(PLAN).select('id, cook_member_id').in('id', entryIds);
  if (error) { if (missing(error)) columnMissing = true; return out; }
  for (const row of data || []) {
    if (row.cook_member_id) out.set(row.id, row.cook_member_id); else if (!local[row.id]) out.delete(row.id);
  }
  return out;
}

/**
 * Says who is cooking these entries (null: nobody yet).
 * @returns {{ ok: true, where: 'household'|'phone' } | { ok: false, error }}
 */
export async function setCook(entryIds = [], memberId = null) {
  const local = readLocal();
  if (!columnMissing && !isOffline()) {
    const { error } = await supabase.from(PLAN).update({ cook_member_id: memberId }).in('id', entryIds);
    if (!error) {
      for (const id of entryIds) delete local[id];
      writeLocal(local);
      return { ok: true, where: 'household' };
    }
    if (!missing(error)) return { ok: false, error };
    columnMissing = true;
  }
  for (const id of entryIds) { if (memberId) local[id] = memberId; else delete local[id]; }
  writeLocal(local);
  return { ok: true, where: 'phone' };
}

/** "Graeme's cooking", "Nobody's cooking yet". Pure. */
export function cookWords(memberId, members = [], meId = null) {
  if (!memberId) return 'Nobody’s cooking yet';
  if (meId && memberId === meId) return 'You’re cooking';
  const m = members.find((x) => x.id === memberId);
  return m ? `${m.display_name}’s cooking` : 'Someone’s cooking';
}

/** "Graeme's going", "You're going", "Nobody's said yet". Pure. */
export function shopperWords(memberId, members = [], meId = null) {
  if (!memberId) return 'Nobody’s said yet';
  if (meId && memberId === meId) return 'You’re going';
  const m = members.find((x) => x.id === memberId);
  return m ? `${m.display_name}’s going` : 'Someone’s going';
}

export function resetClaimsForTests() { columnMissing = false; }
