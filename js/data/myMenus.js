// js/data/myMenus.js — 5 Dec 2026 v1
// Your own menus. Migration 047 (my_menus).
//
// Graeme, 5 Dec 2026: "I like the look of starters in one menu and mains in
// another and puddings in a third. I'd like to build my own menu. I also
// like the drink pairings, so I want to keep that too."
//
// ---- What a menu is ----
// The same shape as the ready-made menus (data/menus.js), so one page can
// show both: { course, recipe (library slug) | meal_id (your recipe), name,
// sides: [slug], pairing: { soft: { text, recipe }, alcoholic: { text, recipe } } }.
// Starter and pudding are optional; a menu needs at least one course.
//
// ---- Drinks to match ----
// No guessing and no AI. The ready-made menus hold 723 courses, each with a
// soft drink and a drink with alcohol chosen for that dish. For a dish you
// pick, the suggestions are, in order: the pairings chosen for that very
// dish; then those chosen for dishes of the same course and kind (fish,
// meat, or neither). You can pick another, or write your own.
//
// ---- Where it is kept ----
// In the household (my_menus) once 047 runs. Before that, on this phone,
// and moved up the first time the app sees the table.
//
// Free keeps one menu of its own; Hearth as many as you like.

import { supabase } from '../supabaseClient.js';
import { proteinsOf } from './recipeLibrary.js';
import { OCCASIONS, loadMenus } from './menus.js';

export const COURSES = Object.freeze(['starter', 'main', 'pudding']);
export const FREE_MENUS = 1;
export const MY_MENU_ROUTE = '#/my-menu';
const PHONE_KEY = 'home-os-my-menus';
const COLUMNS = 'id, name, serves, courses, from_menu, created_at, updated_at';

let tableState = null; // null unknown, true there, false missing

export function isMissingTable(error) {
  if (!error) return false;
  const code = String(error.code || '');
  return code === '42P01' || code === 'PGRST205' || /does not exist|could not find the table/i.test(error.message || '');
}

export function myMenuHref(id) {
  return id ? `${MY_MENU_ROUTE}?id=${encodeURIComponent(id)}` : MY_MENU_ROUTE;
}

// ---- Pure: shape ------------------------------------------------------------

function cleanDrink(d) {
  if (!d || typeof d !== 'object') return { text: '' };
  const out = { text: String(d.text || '').trim().slice(0, 160) };
  if (d.recipe) out.recipe = String(d.recipe).slice(0, 120);
  return out;
}

/** One course, tidied. Null when it holds no dish. Pure. */
export function cleanCourse(c) {
  if (!c || !COURSES.includes(c.course)) return null;
  const recipe = c.recipe ? String(c.recipe).slice(0, 120) : null;
  const mealId = c.meal_id ? String(c.meal_id) : null;
  if (!recipe && !mealId) return null;
  return {
    course: c.course,
    recipe,
    meal_id: mealId,
    name: String(c.name || '').trim().slice(0, 200),
    sides: (Array.isArray(c.sides) ? c.sides : []).map(String).filter(Boolean).slice(0, 6),
    pairing: { soft: cleanDrink(c.pairing && c.pairing.soft), alcoholic: cleanDrink(c.pairing && c.pairing.alcoholic) }
  };
}

/** A whole menu, tidied, courses in menu order. Pure. */
export function cleanMenu(m = {}) {
  const courses = (Array.isArray(m.courses) ? m.courses : []).map(cleanCourse).filter(Boolean);
  const ordered = COURSES.map((k) => courses.find((c) => c.course === k)).filter(Boolean);
  return {
    id: m.id || null,
    name: String(m.name || '').trim().slice(0, 80) || 'My menu',
    serves: Math.max(1, Math.min(24, Math.round(Number(m.serves) || 4))),
    courses: ordered,
    from_menu: m.from_menu ? String(m.from_menu).slice(0, 120) : null,
    created_at: m.created_at || null
  };
}

/** A ready-made menu, as a menu of your own to change. Pure. */
export function fromReadyMade(menu, occasion = '', bySlug = new Map()) {
  return cleanMenu({
    name: menu && menu.name ? `${menu.name} (mine)` : 'My menu',
    serves: (menu && menu.serves) || 4,
    from_menu: menu && menu.slug ? `${occasion}:${menu.slug}` : null,
    courses: ((menu && menu.courses) || []).map((c) => ({
      ...c, name: (bySlug.get(c.recipe) || {}).name || ''
    }))
  });
}

/** "Soup · Roast lamb · Crumble". Pure. */
export function myMenuLine(menu) {
  return ((menu && menu.courses) || []).map((c) => c.name).filter(Boolean).join(' · ');
}

/** Every library slug a menu uses: food, then drinks with recipes. Pure. */
export function myMenuSlugs(menu) {
  const food = []; const drink = [];
  for (const c of (menu && menu.courses) || []) {
    if (c.recipe) food.push(c.recipe);
    for (const s of c.sides || []) food.push(s);
    for (const k of ['soft', 'alcoholic']) if (c.pairing && c.pairing[k] && c.pairing[k].recipe) drink.push(c.pairing[k].recipe);
  }
  return { food: [...new Set(food)], drinks: [...new Set(drink)] };
}

// ---- Pure: drinks to match ----------------------------------------------------

/** fish, meat or veg, for pairing. Pure. */
export function kindOf(recipe) {
  const p = recipe ? proteinsOf(recipe) : [];
  if (p.includes('fish')) return 'fish';
  if (p.includes('meat')) return 'meat';
  return 'veg';
}

/**
 * Every pairing in the ready-made menus, as { course, dish, kind, soft, alcoholic }.
 * @param {object[]} docs  menu documents ({ menus: [...] })
 */
export function pairingPool(docs = [], bySlug = new Map()) {
  const out = [];
  for (const doc of docs) {
    for (const menu of (doc && doc.menus) || []) {
      for (const c of menu.courses || []) {
        if (!c.pairing || !c.recipe) continue;
        out.push({ course: c.course, dish: c.recipe, kind: kindOf(bySlug.get(c.recipe)), soft: cleanDrink(c.pairing.soft), alcoholic: cleanDrink(c.pairing.alcoholic) });
      }
    }
  }
  return out;
}

/**
 * Drinks to suggest for one dish: chosen for this dish first, then for the
 * same course and kind. Unique by words. { soft: [...], alcoholic: [...] }. Pure.
 */
export function suggestDrinks(course, dishSlug, recipe, pool = [], limit = 5) {
  const kind = course === 'pudding' ? null : kindOf(recipe);
  const exact = pool.filter((p) => p.dish === dishSlug);
  const alike = pool.filter((p) => p.dish !== dishSlug && p.course === course && (kind === null || p.kind === kind));
  const pick = (side) => {
    const seen = new Set(); const list = [];
    for (const p of [...exact, ...alike]) {
      const d = p[side];
      const key = String(d.text || '').toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key); list.push(d);
      if (list.length >= limit) break;
    }
    return list;
  };
  return { soft: pick('soft'), alcoholic: pick('alcoholic'), exact: exact.length > 0 };
}

/** Loads every ready-made menu, for the pairing pool. */
export async function loadAllMenuDocs() {
  const docs = await Promise.all(Object.keys(OCCASIONS).map((k) => loadMenus(k).catch(() => ({ ok: false }))));
  return docs.filter((d) => d && d.ok).map((d) => d.data);
}

// ---- Phone copy (before 047) ------------------------------------------------

function readPhone() {
  try { const v = JSON.parse(globalThis.localStorage.getItem(PHONE_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}
function writePhone(list) {
  try { globalThis.localStorage.setItem(PHONE_KEY, JSON.stringify(list)); return true; } catch { return false; }
}
function phoneId() {
  return `phone-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
export function resetMyMenusForTests() { tableState = null; try { globalThis.localStorage.removeItem(PHONE_KEY); } catch { /* fine */ } }

/** Moves phone menus up once the table is there. */
async function moveUp() {
  const phone = readPhone();
  if (!phone.length) return;
  const rows = phone.map((m) => { const c = cleanMenu(m); return { name: c.name, serves: c.serves, courses: c.courses, from_menu: c.from_menu }; });
  const { error } = await supabase.from('my_menus').insert(rows);
  if (!error) writePhone([]);
}

// ---- Reading and writing ------------------------------------------------------

export async function listMyMenus() {
  const res = await supabase.from('my_menus').select(COLUMNS).order('created_at', { ascending: false });
  if (res.error) {
    if (!isMissingTable(res.error)) return { ok: false, error: res.error };
    tableState = false;
    return { ok: true, data: readPhone().map(cleanMenu), onPhone: true };
  }
  tableState = true;
  if (readPhone().length) {
    await moveUp();
    const again = await supabase.from('my_menus').select(COLUMNS).order('created_at', { ascending: false });
    if (!again.error) return { ok: true, data: (again.data || []).map(cleanMenu) };
  }
  return { ok: true, data: (res.data || []).map(cleanMenu) };
}

export async function getMyMenu(id) {
  const all = await listMyMenus();
  if (!all.ok) return all;
  const one = all.data.find((m) => m.id === id);
  return one ? { ok: true, data: one, onPhone: all.onPhone } : { ok: false, error: new Error('That menu could not be found.') };
}

/** Saves a menu; returns it with its id. */
export async function saveMyMenu(menu) {
  const clean = cleanMenu(menu);
  if (!clean.courses.length) return { ok: false, error: new Error('Choose at least one course.') };
  const row = { name: clean.name, serves: clean.serves, courses: clean.courses, from_menu: clean.from_menu };
  if (tableState === null) await listMyMenus().catch(() => null);
  if (tableState === false || (clean.id && String(clean.id).startsWith('phone-'))) {
    const list = readPhone();
    const id = clean.id || phoneId();
    const saved = { ...clean, id, created_at: clean.created_at || new Date().toISOString() };
    const i = list.findIndex((m) => m.id === id);
    if (i >= 0) list[i] = saved; else list.unshift(saved);
    return writePhone(list) ? { ok: true, data: saved, onPhone: true } : { ok: false, error: new Error('This phone could not keep that menu.') };
  }
  const q = clean.id
    ? supabase.from('my_menus').update(row).eq('id', clean.id).select(COLUMNS).single()
    : supabase.from('my_menus').insert(row).select(COLUMNS).single();
  const { data, error } = await q;
  if (error) return { ok: false, error };
  return { ok: true, data: cleanMenu(data) };
}

export async function deleteMyMenu(id) {
  if (String(id).startsWith('phone-')) {
    writePhone(readPhone().filter((m) => m.id !== id));
    return { ok: true };
  }
  const { error } = await supabase.from('my_menus').delete().eq('id', id);
  return error ? { ok: false, error } : { ok: true };
}
