// js/data/household.js — 05 Dec 2026 v3
// v3: personLabel on each diet, for the person form ("Is vegetarian (no meat or fish)"); describeMember says "eats 0.5 of an adult portion".
// Phase 18. Who is in this house.
//
// ---- What changed underneath this ----
// Revision 8 moved thirteen tables from per-user to per-household access.
// The cupboard, the shopping list, the meal plan, the chores, the calendar
// and the holidays are now shared by everyone in the household. Weight,
// water, exercises, exercise logs and settings stay personal, and this
// module does not touch them.
//
// ---- Why nothing here writes household_id ----
// `household_id` carries `default my_household_id()` in the database,
// exactly mirroring `default auth.uid()` on `user_id`. So the standing
// rule holds unchanged: inserts pass nothing, the database supplies it.
// A data module that started sending household_id would be one place that
// could send the WRONG one.
//
// ---- Members without accounts ----
// `user_id` is nullable. A child who eats the meals and has portions
// planned for them is a real member; they do not need a login. Everything
// here has to cope with a member who can never sign in, because that is
// the common case for the people this feature exists for.

import { supabase } from '../supabaseClient.js';

export const ROLES = [
  { value: 'owner', label: 'Owner' },
  { value: 'adult', label: 'Adult' },
  { value: 'child', label: 'Child' }
];

export const DIETARY_TAGS = [
  { value: 'vegetarian', label: 'Vegetarian', personLabel: 'Is vegetarian (no meat or fish)' },
  { value: 'vegan', label: 'Vegan', personLabel: 'Is vegan (no animal foods)' },
  { value: 'gluten_free', label: 'Gluten free', personLabel: 'Needs gluten free' },
  { value: 'dairy_free', label: 'Dairy free', personLabel: 'Needs dairy free' },
  { value: 'nut_free', label: 'Nut free', personLabel: 'Needs nut free' }
];

/**
 * Cached in module scope: this is read on nearly every screen eventually,
 * and it changes about twice a year. Invalidated explicitly on write and
 * on sign-out — never on a timer, which would only ever be wrong slowly.
 */
let cache = null;

export function clearHouseholdCache() {
  cache = null;
}

/**
 * The household this account belongs to, with its members.
 *
 * RLS means this can only ever return your own, so there is no id to pass
 * and no way to ask for someone else's.
 */
export async function getHousehold({ force = false } = {}) {
  if (cache && !force) return { ok: true, data: cache };

  const households = await supabase.from('households').select('*').limit(1);
  if (households.error) return { ok: false, error: households.error };

  const household = (households.data && households.data[0]) || null;
  if (!household) {
    // Should be impossible: signup creates one in a trigger. If it happens,
    // say so plainly rather than rendering an empty box — an account with
    // no household can see no rows at all, and that needs a real message.
    return {
      ok: false,
      error: new Error('This account is not in a household yet. Sign out and back in, and tell Graeme if it persists.')
    };
  }

  const members = await supabase
    .from('household_members')
    .select('*')
    .order('created_at', { ascending: true });
  if (members.error) return { ok: false, error: members.error };

  cache = { ...household, members: members.data || [] };
  return { ok: true, data: cache };
}

// ---- How the household shares jobs (30 Nov 2026, migration 040) ----------
// Graeme: "writing a job on the white board and just doing them, crossing
// them off ... My wife just does whatever and I guess jobs around hers."
//   board — a shared board: anyone writes a job, anyone does it (default);
//   own   — we each have our jobs;
//   turns — jobs take turns between people (Hearth; built next).
// Until 040 runs the choice is kept on this phone.
export const SHARE_STYLES = Object.freeze([
  { value: 'board', label: 'A shared board', blurb: 'Anyone writes a job, anyone does it, it’s crossed off.' },
  { value: 'own', label: 'We each have our jobs', blurb: 'Jobs can belong to someone, and you see your own first.' },
  { value: 'turns', label: 'We take turns', blurb: 'Jobs go round between people, a week each. Upkeep keeps track.', hearth: true }
]);
const SHARE_KEY = 'home-os-share-style';

/** The household's sharing style. Pure apart from storage. */
export function shareStyleOf(household) {
  const v = (household && household.share_style) || (() => { try { return globalThis.localStorage.getItem(SHARE_KEY); } catch { return null; } })();
  return SHARE_STYLES.some((s) => s.value === v) ? v : 'board';
}

/** Has this household been asked yet? (On this phone.) */
export function shareStyleAsked() {
  try { return Boolean(globalThis.localStorage.getItem(SHARE_KEY)); } catch { return true; }
}

export async function setShareStyle(style) {
  if (!SHARE_STYLES.some((s) => s.value === style)) return { ok: false, error: new Error('Choose a way to share.') };
  try { globalThis.localStorage.setItem(SHARE_KEY, style); } catch { /* private mode */ }
  const current = await getHousehold().catch(() => null);
  if (!current || !current.ok) return { ok: true, where: 'phone' };
  const { error } = await supabase.from('households').update({ share_style: style }).eq('id', current.data.id);
  clearHouseholdCache();
  if (error) return { ok: true, where: 'phone' };
  return { ok: true, where: 'household' };
}

export async function renameHousehold(name) {
  const clean = String(name || '').trim();
  if (!clean) return { ok: false, error: new Error('A household needs a name.') };

  const current = await getHousehold();
  if (!current.ok) return current;

  const { data, error } = await supabase
    .from('households')
    .update({ name: clean })
    .eq('id', current.data.id)
    .select()
    .single();
  if (error) return { ok: false, error };

  clearHouseholdCache();
  return { ok: true, data };
}

/**
 * Adds someone who does not have an account.
 *
 * This is how a child, or anyone who is fed but does not use the app,
 * becomes a member. A second adult with their own phone uses an invite
 * code instead — see createInvite / redeemInvite below.
 */
export async function addMember({ display_name, role = 'adult', portion_factor = 1, dietary_tags = [] }) {
  const name = String(display_name || '').trim();
  if (!name) return { ok: false, error: new Error('Give them a name.') };
  if (!ROLES.some((r) => r.value === role)) {
    return { ok: false, error: new Error(`"${role}" is not a role.`) };
  }
  const factor = Number(portion_factor);
  if (!Number.isFinite(factor) || factor <= 0 || factor > 3) {
    return { ok: false, error: new Error('A portion has to be more than nothing and less than three helpings.') };
  }

  const current = await getHousehold();
  if (!current.ok) return current;

  // household_id IS passed here, unlike everywhere else, because this row
  // defines membership rather than depending on it — the column has no
  // default on this table for exactly that reason.
  const { data, error } = await supabase
    .from('household_members')
    .insert({
      household_id: current.data.id,
      user_id: null,
      display_name: name,
      role,
      portion_factor: Math.round(factor * 100) / 100,
      dietary_tags: cleanTags(dietary_tags)
    })
    .select()
    .single();
  if (error) return { ok: false, error };

  clearHouseholdCache();
  return { ok: true, data };
}

export async function updateMember(memberId, patch = {}) {
  const next = {};

  if (patch.display_name !== undefined) {
    const name = String(patch.display_name).trim();
    if (!name) return { ok: false, error: new Error('A member needs a name.') };
    next.display_name = name;
  }
  if (patch.role !== undefined) {
    if (!ROLES.some((r) => r.value === patch.role)) {
      return { ok: false, error: new Error(`"${patch.role}" is not a role.`) };
    }
    next.role = patch.role;
  }
  if (patch.portion_factor !== undefined) {
    const factor = Number(patch.portion_factor);
    if (!Number.isFinite(factor) || factor <= 0 || factor > 3) {
      return { ok: false, error: new Error('A portion has to be more than nothing and less than three helpings.') };
    }
    next.portion_factor = Math.round(factor * 100) / 100;
  }
  if (patch.dietary_tags !== undefined) {
    next.dietary_tags = cleanTags(patch.dietary_tags);
  }

  if (Object.keys(next).length === 0) return { ok: false, error: new Error('Nothing to change.') };

  const { data, error } = await supabase
    .from('household_members')
    .update(next)
    .eq('id', memberId)
    .select()
    .single();
  if (error) return { ok: false, error };

  clearHouseholdCache();
  return { ok: true, data };
}

/**
 * Removes a member.
 *
 * ---- Their data stays ----
 * The shared rows they created belong to the HOUSEHOLD, not to them, so
 * nothing is deleted here. A person leaving must not empty the cupboard.
 * Their personal rows — weight, water, exercises — are keyed on user_id
 * and are untouched by this and invisible to everyone else anyway.
 */
export async function removeMember(memberId) {
  const current = await getHousehold();
  if (!current.ok) return current;

  const member = current.data.members.find((m) => m.id === memberId);
  if (!member) return { ok: false, error: new Error('That member is not in this household.') };

  // The last owner cannot be removed. A household with no owner is one
  // nobody can administer, and the recovery for that is a support ticket.
  if (member.role === 'owner') {
    const owners = current.data.members.filter((m) => m.role === 'owner');
    if (owners.length <= 1) {
      return { ok: false, error: new Error('This is the only owner. Make someone else an owner first.') };
    }
  }

  const { error } = await supabase.from('household_members').delete().eq('id', memberId);
  if (error) return { ok: false, error };

  clearHouseholdCache();
  return { ok: true };
}

/** Which member row is this signed-in account? Null for a member with no login. */
export function findSelf(household, userId) {
  if (!household || !userId) return null;
  return household.members.find((m) => m.user_id === userId) || null;
}

/**
 * How many servings to cook for a set of members.
 *
 * Rounded UP to the nearest half and floored at 1: cooking slightly too
 * much is a leftover, cooking slightly too little is someone going without.
 * The asymmetry is deliberate.
 */
export function servingsFor(members = []) {
  if (members.length === 0) return 1;
  const total = members.reduce((sum, m) => sum + Number(m.portion_factor || 1), 0);
  return Math.max(1, Math.ceil(total * 2) / 2);
}

/** Plain description of a member, for a list row. */
export function describeMember(member) {
  if (!member) return '';
  const parts = [];
  const role = ROLES.find((r) => r.value === member.role);
  if (role) parts.push(role.label);
  if (Number(member.portion_factor) !== 1) {
    parts.push(`eats ${member.portion_factor} of an adult portion`);
  }
  if (!member.user_id) parts.push('No sign-in');
  for (const tag of member.dietary_tags || []) {
    const t = DIETARY_TAGS.find((d) => d.value === tag);
    if (t) parts.push(t.label);
  }
  return parts.join(' · ');
}

function cleanTags(tags) {
  const allowed = new Set(DIETARY_TAGS.map((t) => t.value));
  return [...new Set((tags || []).filter((t) => allowed.has(t)))];
}


// ---- Phase 30: invites -------------------------------------------------
// The largest gap between what the app claimed and what it did. A partner
// could not join without somebody running SQL, which left one person as the
// household's bottleneck — the exact position they downloaded the app to
// get out of.

/**
 * Alphabet without 0/O or 1/I/L.
 *
 * This code gets read aloud down a phone, written on a scrap of paper, and
 * typed by somebody in a hurry. A character that looks like another
 * character is a support ticket.
 */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 8;

export function generateCode() {
  const bytes = new Uint32Array(CODE_LENGTH);
  // crypto, not Math.random: a guessable invite is a stranger in your
  // shopping list.
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < CODE_LENGTH; i += 1) {
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return out;
}

/** Codes for this household that are still usable. */
export async function listInvites() {
  const { data, error } = await supabase
    .from('household_invites')
    .select('*')
    .is('redeemed_at', null)
    .order('created_at', { ascending: false });
  if (error) return { ok: false, error };
  const live = (data || []).filter((i) => new Date(i.expires_at) > new Date());
  return { ok: true, data: live };
}

/**
 * Makes a code.
 *
 * household_id and created_by both come from column defaults, so this
 * follows the standing rule: inserts pass nothing the database can supply.
 */
export async function createInvite() {
  const { data, error } = await supabase
    .from('household_invites')
    .insert({ code: generateCode() })
    .select()
    .single();
  if (error) return { ok: false, error };
  clearHouseholdCache();
  return { ok: true, data };
}

/** Cancels a code that has not been used. */
export async function revokeInvite(inviteId) {
  const { error } = await supabase.from('household_invites').delete().eq('id', inviteId);
  if (error) return { ok: false, error };
  return { ok: true };
}

/**
 * Redeems a code.
 *
 * Goes through a SECURITY DEFINER function because the caller is not yet a
 * member of the household whose row they need to read. The function returns
 * a reason, never the invite, so a wrong guess reveals nothing.
 */
export async function redeemInvite(code) {
  const clean = String(code || '').trim().toUpperCase();
  if (!clean) return { ok: false, reason: 'not-found', error: new Error('Enter the code you were sent.') };

  const { data, error } = await supabase.rpc('redeem_household_invite', { invite_code: clean });
  if (error) return { ok: false, reason: 'failed', error };

  if (data === 'ok') {
    clearHouseholdCache();
    return { ok: true };
  }
  return { ok: false, reason: data, error: new Error(describeRedeem(data)) };
}

/**
 * What went wrong, in words.
 *
 * Expired and used are told apart on purpose: someone typing a code needs
 * to know which, and neither leaks anything — they already had the code.
 */
export function describeRedeem(reason) {
  switch (reason) {
    case 'ok': return 'You are in.';
    case 'not-found': return "That code was not recognised. Check for a typo — it is eight characters.";
    case 'expired': return 'That code has expired. Ask for a new one.';
    case 'used': return 'That code has already been used. Ask for a new one.';
    case 'already-a-member': return 'You are already in that household.';
    case 'not-signed-in': return 'Sign in first, then use the code.';
    default: return 'That code could not be used just now.';
  }
}

/**
 * Leaves the household you are in.
 *
 * Nothing shared is deleted. The cupboard, the list and the plan belong to
 * the household, and a person leaving must not empty them.
 */
export async function leaveHousehold() {
  const current = await getHousehold();
  if (!current.ok) return current;

  const me = current.data.members.find((m) => m.user_id);
  if (!me) return { ok: false, error: new Error('You are not a member of this household.') };

  const owners = current.data.members.filter((m) => m.role === 'owner');
  if (me.role === 'owner' && owners.length <= 1) {
    return { ok: false, error: new Error('You are the only owner. Make someone else an owner first.') };
  }

  const { error } = await supabase.from('household_members').delete().eq('id', me.id);
  if (error) return { ok: false, error };
  clearHouseholdCache();
  return { ok: true };
}
