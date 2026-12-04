// js/data/linkedHomes.js — 4 Dec 2026 v1
// Linked homes (Hearth). Migration 046. The canvas "Linked accounts", 4 Dec 2026.
//
// Graeme: "different user account experiences (like children living away)".
// A linked home is its own household: its own plan, Upkeep and shopping. The
// home that invites shares its family recipes and can send meals. The linked
// home shares its recipes back only if it chooses. Each side changes only its
// own sharing. Either side can unlink. Up to 3 linked homes.
//
// Usuals and smart choices are kept on each phone, so they are not shared.
// A planned or saved recipe is copied into your home (copy_linked_meal), so
// unlinking never breaks a plan. Browsing their recipes stays live.
//
// Before 046 runs, every read says "nothing linked" and every write says the
// database needs its update. Nothing is kept on the phone: a link only means
// anything when both homes can see it.

import { supabase } from '../supabaseClient.js';
import { getHousehold, generateCode } from './household.js';
import { LINK_ROUTE, LINKED_HOME_ROUTE } from '../lib/linkRoutes.js';

export const MAX_LINKS = 3;
export { LINK_ROUTE, LINKED_HOME_ROUTE };
const NEEDS_UPDATE = 'Linked homes need a database update first. It is on its way.';

/** True when the error means 046 has not been run. Pure. */
export function isMissingLinks(error) {
  if (!error) return false;
  const code = String(error.code || '');
  return code === '42P01' || code === '42883' || code === 'PGRST202' || code === 'PGRST205'
    || /does not exist|could not find the (function|table)/i.test(error.message || '');
}

/** The address someone opens to accept. Pure. */
export function linkHref(code) {
  return `${LINK_ROUTE}?code=${encodeURIComponent(String(code || '').trim().toUpperCase())}`;
}

/** The full link to send, for the share sheet. */
export function linkUrl(code, loc = globalThis.location) {
  const base = loc ? `${loc.origin}${loc.pathname}` : '';
  return `${base}${linkHref(code)}`;
}

/** The code in an address like #/link?code=ABCD2345. Pure. */
export function codeFromHash(hash = '') {
  const q = String(hash).split('?')[1] || '';
  const code = new URLSearchParams(q).get('code') || '';
  return code.trim().toUpperCase();
}

export function linkedHomeHref(id) {
  return `${LINKED_HOME_ROUTE}?id=${encodeURIComponent(id)}`;
}

/**
 * One link, seen from my side. Pure.
 * side 'home': I invited them. side 'linked': they invited me.
 */
export function linkSide(link, myHouseholdId) {
  if (!link) return null;
  const home = link.home_id === myHouseholdId;
  return {
    id: link.id,
    side: home ? 'home' : 'linked',
    name: home ? link.linked_name : link.home_name,
    where: home ? (link.where_words || '') : '',
    // What I share with them, and what they share with me.
    iShareRecipes: home ? Boolean(link.share_recipes) : Boolean(link.back_recipes),
    theyShareRecipes: home ? Boolean(link.back_recipes) : Boolean(link.share_recipes),
    iSendMeals: home && Boolean(link.send_meals),
    theySendMeals: !home && Boolean(link.send_meals),
    otherId: home ? link.linked_id : link.home_id,
    since: link.created_at || null
  };
}

/** The short line under a linked home's name. Pure. */
export function linkSummary(seen) {
  if (!seen) return '';
  const bits = [];
  if (seen.where) bits.push(seen.where);
  if (seen.side === 'home') {
    bits.push(seen.iSendMeals ? 'You can send meals' : 'Sending meals is off');
    if (seen.theyShareRecipes) bits.push('they share recipes back');
  } else {
    bits.push(seen.theyShareRecipes ? 'Their family recipes' : 'Recipes not shared');
    if (seen.theySendMeals) bits.push('they can send you meals');
  }
  return bits.join(' · ');
}

/** What went wrong with a link code, in words. Pure. */
export function describeLinkReason(reason) {
  switch (reason) {
    case 'ok': return 'Linked.';
    case 'not-found': return 'That link was not recognised. Ask them to send it again.';
    case 'expired': return 'That link has expired. Links last 7 days. Ask for a new one.';
    case 'used': return 'That link has already been used. Ask for a new one.';
    case 'same-home': return 'That link is from your own home. Send it to the person you want to link.';
    case 'already-linked': return 'Your homes are already linked.';
    case 'full': return `That home already has ${MAX_LINKS} linked homes, the most it can have.`;
    case 'no-household': return 'Set up your home first, then open the link again.';
    case 'not-signed-in': return 'Sign in first, then open the link again.';
    case 'missing': return NEEDS_UPDATE;
    default: return 'That link could not be used just now. Try again.';
  }
}

async function myHouseholdId() {
  const res = await getHousehold().catch(() => null);
  return res && res.ok && res.data ? res.data.id : null;
}

/** My links, each seen from my side. */
export async function listLinks() {
  const [mine, res] = await Promise.all([
    myHouseholdId(),
    supabase.from('household_links').select('*').order('created_at', { ascending: true })
  ]);
  if (res.error) {
    if (isMissingLinks(res.error)) return { ok: true, data: [], missing: true };
    return { ok: false, error: res.error };
  }
  const seen = (res.data || []).map((l) => linkSide(l, mine)).filter(Boolean);
  return { ok: true, data: seen, mine };
}

export async function getLink(id) {
  const res = await listLinks();
  if (!res.ok) return res;
  const one = res.data.find((l) => l.id === id);
  return one ? { ok: true, data: one, missing: res.missing } : { ok: false, error: new Error('That linked home could not be found.') };
}

/** Homes I invited (those count towards the 3). Pure. */
export function homesILinked(seen = []) {
  return seen.filter((l) => l.side === 'home');
}

/** A link to send. Lasts 7 days. */
export async function createLinkInvite({ linkedName, where = '', shareRecipes = true, sendMeals = true, fromName = '' } = {}) {
  const name = String(linkedName || '').trim().slice(0, 60);
  if (!name) return { ok: false, error: new Error('Say whose home it is.') };
  const row = {
    code: generateCode(),
    linked_name: name,
    where_words: String(where || '').trim().slice(0, 40) || null,
    share_recipes: Boolean(shareRecipes),
    send_meals: Boolean(sendMeals)
  };
  const from = String(fromName || '').trim().slice(0, 60);
  if (from) row.from_name = from;
  const { data, error } = await supabase.from('household_link_invites').insert(row).select().single();
  if (error) return { ok: false, error: isMissingLinks(error) ? new Error(NEEDS_UPDATE) : error };
  return { ok: true, data };
}

/** Links I have sent that nobody has used yet. */
export async function listLinkInvites() {
  const { data, error } = await supabase.from('household_link_invites').select('*').is('redeemed_at', null).order('created_at', { ascending: false });
  if (error) return isMissingLinks(error) ? { ok: true, data: [] } : { ok: false, error };
  return { ok: true, data: (data || []).filter((i) => new Date(i.expires_at) > new Date()) };
}

export async function cancelLinkInvite(id) {
  const { error } = await supabase.from('household_link_invites').delete().eq('id', id);
  return error ? { ok: false, error } : { ok: true };
}

/** What a link says, before accepting. */
export async function peekLinkInvite(code) {
  const clean = String(code || '').trim().toUpperCase();
  if (!clean) return { ok: false, reason: 'not-found' };
  const { data, error } = await supabase.rpc('peek_link_invite', { invite_code: clean });
  if (error) return { ok: false, reason: isMissingLinks(error) ? 'missing' : 'failed' };
  if (!data || data.reason !== 'ok') return { ok: false, reason: (data && data.reason) || 'failed' };
  return { ok: true, data };
}

export async function acceptLink(code, shareBack = false) {
  const clean = String(code || '').trim().toUpperCase();
  const { data, error } = await supabase.rpc('redeem_link_invite', { invite_code: clean, share_back: Boolean(shareBack) });
  if (error) return { ok: false, reason: isMissingLinks(error) ? 'missing' : 'failed' };
  return data === 'ok' ? { ok: true } : { ok: false, reason: data };
}

/** Changes my side's sharing only. meals is ignored for the linked side. */
export async function setLinkSharing(linkId, { recipes = null, meals = null } = {}) {
  const { data, error } = await supabase.rpc('set_link_sharing', { link: linkId, recipes, meals });
  if (error) return { ok: false, error: isMissingLinks(error) ? new Error(NEEDS_UPDATE) : error };
  return data === 'ok' ? { ok: true } : { ok: false, error: new Error('That could not be changed just now.') };
}

/** Either side can unlink. Copies already made stay in each home. */
export async function unlink(linkId) {
  const { error } = await supabase.from('household_links').delete().eq('id', linkId);
  return error ? { ok: false, error } : { ok: true };
}

// ---- Their recipes ----------------------------------------------------------

/** Their own recipes (not library copies), live. Empty if they do not share. */
export async function theirRecipes(householdId) {
  if (!householdId) return { ok: true, data: [] };
  const { data, error } = await supabase.from('meals')
    .select('id, name, cuisine, prep_minutes, cook_minutes, library_ref, meal_type, course')
    .eq('household_id', householdId).is('library_ref', null).order('name', { ascending: true });
  if (error) return isMissingLinks(error) ? { ok: true, data: [] } : { ok: false, error };
  return { ok: true, data: (data || []).filter((m) => m.meal_type !== 'going_out' && m.name) };
}

/** A recipe from a linked home, copied into mine. Returns the new meal id. */
export async function copyLinkedMeal(mealId) {
  const { data, error } = await supabase.rpc('copy_linked_meal', { source: mealId });
  if (error) return { ok: false, error: isMissingLinks(error) ? new Error(NEEDS_UPDATE) : new Error('That recipe could not be copied just now.') };
  return { ok: true, data };
}

// ---- Meals sent --------------------------------------------------------------

export const NOTE_MAX = 300;

/** Sends one of my meals to a home I linked. */
export async function sendMeal({ linkId, toHousehold, mealId, mealName, note = '', fromName = '' } = {}) {
  if (!linkId || !toHousehold || !mealId) return { ok: false, error: new Error('Choose a meal to send.') };
  const row = {
    link_id: linkId,
    to_household: toHousehold,
    meal_id: mealId,
    meal_name: String(mealName || 'A meal').slice(0, 200),
    note: String(note || '').trim().slice(0, NOTE_MAX) || null
  };
  const from = String(fromName || '').trim().slice(0, 60);
  if (from) row.from_name = from;
  const { error } = await supabase.from('sent_meals').insert(row);
  if (error) return { ok: false, error: isMissingLinks(error) ? new Error(NEEDS_UPDATE) : error };
  return { ok: true };
}

/** Meals sent to me that I have not dealt with: new first, then saved. */
export async function sentToMe() {
  const mine = await myHouseholdId();
  if (!mine) return { ok: true, data: [] };
  const { data, error } = await supabase.from('sent_meals').select('*')
    .eq('to_household', mine).in('status', ['new', 'saved']).order('created_at', { ascending: false });
  if (error) return isMissingLinks(error) ? { ok: true, data: [] } : { ok: false, error };
  return { ok: true, data: sortSent(data || []) };
}

/** New ones first, newest first within each. Pure. */
export function sortSent(rows = []) {
  const rank = (s) => (s === 'new' ? 0 : 1);
  return [...rows].sort((a, b) => rank(a.status) - rank(b.status) || String(b.created_at).localeCompare(String(a.created_at)));
}

/** What I have sent to one home, lately. */
export async function sentOnLink(linkId, limit = 5) {
  const { data, error } = await supabase.from('sent_meals').select('*').eq('link_id', linkId).order('created_at', { ascending: false }).limit(limit);
  if (error) return isMissingLinks(error) ? { ok: true, data: [] } : { ok: false, error };
  return { ok: true, data: data || [] };
}

/** How a sent meal stands, in words. Pure. */
export function sentWords(row) {
  switch (row && row.status) {
    case 'planned': return 'On their plan';
    case 'saved': return 'Saved for later';
    case 'dismissed': return 'Not this time';
    default: return 'Not opened yet';
  }
}

/** Answers a sent meal: planned, saved or dismissed. */
export async function answerSent(id, status, copiedMealId = null) {
  const patch = { status };
  if (copiedMealId) patch.copied_meal_id = copiedMealId;
  const { error } = await supabase.from('sent_meals').update(patch).eq('id', id);
  return error ? { ok: false, error } : { ok: true };
}

/**
 * The recipe I keep from a sent meal: the copy if there is one, otherwise a
 * new copy. One copy per sent meal, so planning it twice does not make two.
 */
export async function keepSent(row) {
  if (row && row.copied_meal_id) return { ok: true, data: row.copied_meal_id };
  const made = await copyLinkedMeal(row.meal_id);
  if (!made.ok) return made;
  row.copied_meal_id = made.data;
  return made;
}
