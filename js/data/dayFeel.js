// js/data/dayFeel.js — 12 Dec 2026 v2
// v2: cost (keep it cheap, a treat) and feelScore() for the planner (quick-use trace).
// v1: each day of the week has a feel, set by the household (persona trace).
//
// Graeme, 11 Dec 2026: "Wednesday and Thursday are our more flexible midweek
// try-things days. Needs to be easy and short." And: "that's MY schedule —
// other people have other things." So the app does not know anyone's week.
// It offers a few building blocks per weekday, set once, changed any time:
//
//   time  quick (30 min or less) · normal (45 on a weeknight) · long (no limit)
//   mood  familiar (what you already cook) · explore (something new)
//   job   batch (cook extra for the freezer or lunches) · bake · lunches
//
// Kept inside the Week Shaper's rules (week_shapes.rules.days), so the whole
// household shares it and no migration is needed. Free sets it by hand;
// learning it from what you plan is for Hearth, later.
//
// Pure. No network, no DOM.

export const TIMES = Object.freeze([
  { value: '', label: 'Any time' },
  { value: 'quick', label: 'Quick, 30 minutes or less' },
  { value: 'normal', label: 'Normal' },
  { value: 'long', label: 'More time' }
]);
export const MOODS = Object.freeze([
  { value: '', label: 'Either' },
  { value: 'familiar', label: 'Familiar favourites' },
  { value: 'explore', label: 'Try something new' }
]);
export const COSTS = Object.freeze([
  { value: '', label: 'Any cost' },
  { value: 'cheap', label: 'Keep it cheap' },
  { value: 'treat', label: 'A treat' }
]);
export const JOBS = Object.freeze([
  { value: '', label: 'Nothing extra' },
  { value: 'batch', label: 'Batch cook: extra for the freezer or lunches' },
  { value: 'bake', label: 'Bake something' }
]);

const DAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const WEEKNIGHTS = new Set(['mon', 'tue', 'wed', 'thu']);
const pick = (list, v) => (list.some((x) => x.value === v) ? v : '');

/** A day's feel, made safe. */
export function normaliseFeel(raw = {}) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return { time: pick(TIMES, r.time), mood: pick(MOODS, r.mood), cost: pick(COSTS, r.cost), job: pick(JOBS, r.job) };
}

/** Every weekday's feel: { mon: {...}, ... }. Days with nothing set are left out. */
export function normaliseFeels(raw = {}) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const key of DAY_KEYS) {
    const f = normaliseFeel(raw[key]);
    if (f.time || f.mood || f.cost || f.job) out[key] = f;
  }
  return out;
}

export function feelFor(feels = {}, dayKey) {
  return normaliseFeel((feels || {})[dayKey]);
}

/** "Quick · Try something new · Batch cook", or '' when nothing is set. */
export function feelWords(feel) {
  const f = normaliseFeel(feel);
  const words = [];
  if (f.time === 'quick') words.push('Quick');
  if (f.time === 'long') words.push('More time');
  if (f.mood === 'familiar') words.push('Familiar favourites');
  if (f.mood === 'explore') words.push('Try something new');
  if (f.cost === 'cheap') words.push('Keep it cheap');
  if (f.cost === 'treat') words.push('A treat');
  if (f.job === 'batch') words.push('Batch cook');
  if (f.job === 'bake') words.push('Bake something');
  return words.join(' · ');
}

/** The longest a dinner may take on this day, or null for no limit. */
export function maxMinutes(feel, dayKey) {
  const f = normaliseFeel(feel);
  if (f.time === 'quick') return 30;
  if (f.time === 'long') return null;
  return WEEKNIGHTS.has(dayKey) ? 45 : null;
}

const BATCHABLE = /\b(stew|casserole|chilli|chili|curry|dal|dhal|bolognese|ragu|ragù|soup|lasagne|pie|tagine|goulash|meatballs|bake|hotpot|chowder|braise|braised|pulled)\b/i;

/** Cooks well in quantity and keeps: a stew, a chilli, a curry, a soup. Pure. */
export function isBatchable(candidate) {
  const name = String((candidate && candidate.name) || '');
  return BATCHABLE.test(name);
}

/**
 * How much a day's feel likes one idea: added to the planner's own score
 * (weekIdeas.bestFor), so Fill the week, the plate's ideas and the first
 * run all follow the same day. Pure.
 */
export function feelScore(c, feel, { recent = new Set() } = {}) {
  const f = normaliseFeel(feel);
  let s = 0;
  if (f.mood === 'familiar') s += (c.favourite ? 3 : 0) + (c.own ? 2 : 0) + (recent.has(c.key) ? 1 : 0);
  if (f.mood === 'explore') s += (c.own ? -2 : 1) + (recent.has(c.key) ? -3 : 0);
  if (f.job === 'batch') s += isBatchable(c) ? 3 : 0;
  if (f.time === 'quick' && Number.isFinite(c.minutes)) s += c.minutes <= 20 ? 1 : 0;
  if (f.cost === 'cheap') s += c.budget === 'budget' ? 3 : c.budget === 'special' ? -5 : 0;
  if (f.cost === 'treat') s += c.budget === 'special' ? 3 : 0;
  return s;
}

/**
 * Orders ideas for a day by its feel. Ideas that break the time limit go;
 * the mood and the job reorder what is left, never empty it.
 * @param {Array} ideas  candidates (weekIdeas.candidatesFrom shape: name, minutes, own, favourite)
 * @param {object} feel
 * @param {string} dayKey 'mon'…'sun'
 * @param {{ recent?: Set<string> }} [o] candidate keys planned lately (explore avoids them)
 */
export function orderByFeel(ideas = [], feel, dayKey, { recent = new Set() } = {}) {
  const f = normaliseFeel(feel);
  const cap = maxMinutes(f, dayKey);
  const fits = ideas.filter((c) => cap === null || c.minutes === null || c.minutes === undefined || c.minutes <= cap);
  const pool = fits.length ? fits : ideas;
  const score = (c) => feelScore(c, f, { recent });
  return pool.map((c, i) => ({ c, i, s: score(c) }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.c);
}
