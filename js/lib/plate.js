// js/lib/plate.js — 12 Dec 2026 v3
// v3: a side offered by Goes with counts as a side, not a second main.
// v2: the Basics and parts of recipes count as sides on a plate (isSideMeal).
// v1: a meal is a plate (Graeme's sketch, 4 Dec 2026). One screen per meal:
// type anything, + Meal, + Item, + Out. Each part is a recipe, your own
// quick steps, or just a name; together they make one recipe for the meal,
// timed so everything is ready at once. Pure: addresses and the timeline.

import { SIDE_SLUGS } from '../data/goesWith.js';

export const PLATE_SLOTS = Object.freeze(['breakfast', 'lunch', 'dinner', 'snack', 'drink']);
export const PLATE_WORDS = Object.freeze({ breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snacks', drink: 'Drinks' });

const ISO = /^\d{4}-\d{2}-\d{2}$/;

function okIso(iso) {
  return ISO.test(String(iso || '')) && Number.isFinite(Date.parse(`${iso}T12:00:00Z`));
}

const PLATE_ROUTE = '#/plan-plate';
const COOK_ROUTE = '#/plan-cook';

/** The plate's address. */
export function plateHref(iso, slot) {
  return `${PLATE_ROUTE}?d=${encodeURIComponent(iso)}&s=${encodeURIComponent(slot)}`;
}

/** The whole meal's recipe. */
export function cookHref(iso, slot) {
  return `${COOK_ROUTE}?d=${encodeURIComponent(iso)}&s=${encodeURIComponent(slot)}`;
}

/** { iso, slot } from an address, or null when either is not one we know. */
export function readPlace(hash = '') {
  const params = new URLSearchParams(String(hash).split('?')[1] || '');
  const iso = params.get('d');
  const slot = params.get('s');
  if (!okIso(iso) || !PLATE_SLOTS.includes(slot)) return null;
  return { iso, slot };
}

/** The chooser's origin for a plate, and back again. */
export function plateOrigin(iso, slot) {
  return `plate:${iso}:${slot}`;
}

export function placeFromOrigin(origin = '') {
  const m = /^plate:(\d{4}-\d{2}-\d{2}):([a-z]+)$/.exec(String(origin || ''));
  if (!m || !okIso(m[1]) || !PLATE_SLOTS.includes(m[2])) return null;
  return { iso: m[1], slot: m[2] };
}

/** Minutes a step's own words give: "for 10 minutes", "20–25 mins", "1 hour". Pure. */
export function saidMinutes(text = '') {
  const t = String(text || '');
  const h = /(\d+(?:\.\d+)?)\s*(?:hours?|hrs?)\b/i.exec(t);
  const m = /(\d+)(?:\s*[–-]\s*(\d+))?\s*(?:minutes?|mins?)\b/i.exec(t);
  return Math.round((h ? Number(h[1]) * 60 : 0) + (m ? Number(m[2] || m[1]) : 0));
}

/** Whole minutes a step takes: its timer, its rough time, or its words. 0 when unknown. */
export function stepMinutes(step = {}) {
  const n = Number(step.duration_min || step.about_min || step.minutes || 0) || saidMinutes(step.instruction);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
}

// A step that says nothing about time still takes some: two minutes, as the
// recipe time estimate counts it (lib/recipeTime.js).
const UNKNOWN_STEP = 2;

/** "1 hr 10 min", "45 min". Pure. */
export function clockWords(min = 0) {
  const n = Math.max(0, Math.round(min));
  if (n < 60) return `${n} min`;
  const h = Math.floor(n / 60);
  const m = n % 60;
  return m ? `${h} hr ${m} min` : `${h} hr`;
}

/** "0:00", "1:05". Pure. */
export function atWords(min = 0) {
  const n = Math.max(0, Math.round(min));
  return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
}

/**
 * One recipe for the meal. Each part starts so it finishes with the longest,
 * so everything is ready at once. A part with no steps is listed as missing.
 * parts: [{ id, name, steps: [{ instruction, duration_min|about_min }] }]
 * @returns {{ total: number, rows: object[], missing: object[] }}
 */
export function timeline(parts = []) {
  const timed = [];
  const missing = [];
  for (const part of parts) {
    const steps = (part.steps || []).filter((s) => String(s.instruction || '').trim());
    if (!steps.length) { missing.push(part); continue; }
    const length = steps.reduce((sum, s) => sum + (stepMinutes(s) || UNKNOWN_STEP), 0);
    timed.push({ part, steps, length });
  }
  const total = timed.reduce((m, t) => Math.max(m, t.length), 0);
  const rows = [];
  timed.forEach((t, order) => {
    let at = total - t.length;
    t.steps.forEach((s, i) => {
      const minutes = stepMinutes(s);
      rows.push({ at, minutes, instruction: String(s.instruction).trim(), part: t.part.name, partId: t.part.id, order, i });
      at += minutes || UNKNOWN_STEP;
    });
  });
  rows.sort((a, b) => a.at - b.at || a.order - b.order || a.i - b.i);
  return { total, rows, missing };
}

/** Steps typed on the plate: lines of words and minutes, empty ones dropped. Pure. */
export function cleanSteps(rows = []) {
  return rows
    .map((r) => ({ instruction: String(r.instruction || '').replace(/\s+/g, ' ').trim().slice(0, 300), duration_min: Math.max(0, Math.min(1440, Math.round(Number(r.minutes) || 0))) || null }))
    .filter((r) => r.instruction)
    .slice(0, 12);
}

// v2: a basic that is a meal's main part (chicken, salmon, eggs, mince…).
const BASIC_MAINS = /^basic-(pan-fried-(chicken|salmon|pork|steak|prawns|tofu)|roast-chicken|baked-(salmon|cod)|oven-(sausages|fish-fingers)|grilled-bacon|browned-mince|fried-halloumi|.*eggs|plain-omelette|toast)/;

/** True for something that goes beside a meal: an idea, a basic side, or a part of a recipe. Pure. */
export function isSideMeal(meal, isIdea = () => false) {
  if (!meal) return false;
  if (isIdea(meal)) return true;
  const ref = String(meal.library_ref || '');
  if (ref.startsWith('part-')) return true;
  // 12 Dec 2026: a side offered by Goes with (Simple green salad, Rainbow
  // slaw) is a side, not a second main.
  if (SIDE_SLUGS.has(ref)) return true;
  return ref.startsWith('basic-') && !BASIC_MAINS.test(ref);
}

/** Words typed → library basics and parts whose names hold every word, best first, at most n. Pure. */
export function readyMatches(recipes = [], text = '', n = 6) {
  const words = String(text || '').toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter((w) => w.length >= 2);
  if (!words.length) return [];
  const stem = (w) => w.replace(/(es|s)$/, '');
  const hits = recipes.filter((r) => (String(r.slug || '').startsWith('basic-') || r.part_of) && words.every((w) => String(r.name || '').toLowerCase().includes(stem(w))));
  // Basics before parts, then shorter names (the plainer one) first.
  return hits.sort((a, b) => (a.part_of ? 1 : 0) - (b.part_of ? 1 : 0) || a.name.length - b.name.length).slice(0, n);
}
