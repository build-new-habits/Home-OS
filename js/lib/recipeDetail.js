// js/lib/recipeDetail.js — 02 Dec 2026 v2
// v2: no time label when the step's own words already say how long
//     ("… About 4 minutes."), so the time is never shown twice.
// The full-detail recipe standard (RECIPE_STEP_STYLE.md v2), read for the
// screen. Pure, except the Simple/Full choice, which is kept on this phone.
//
// Graeme, 1 Dec 2026: "If I'm cooking, I want to know what something is
// supposed to look like." And for students and first-time cooks, the same
// recipe with every step still there but nothing more than the line.
//
// ---- One recipe, two depths ----
// A recipe is written once, in full. Simple shows each instruction with its
// time; Full adds how, what you're looking for and the note. Nothing here
// writes a second, shorter recipe, so the two can never drift apart.

export const DETAIL_LEVELS = Object.freeze(['full', 'simple']);
const DETAIL_KEY = 'home-os-recipe-detail';

/** The phone's choice. Full unless Simple was chosen. */
export function readDetailLevel() {
  try {
    const v = localStorage.getItem(DETAIL_KEY);
    return DETAIL_LEVELS.includes(v) ? v : 'full';
  } catch { return 'full'; }
}

export function writeDetailLevel(value) {
  try { if (DETAIL_LEVELS.includes(value)) localStorage.setItem(DETAIL_KEY, value); } catch { /* private mode */ }
}

function whole(n) {
  const v = Number(n);
  return Number.isFinite(v) && v > 0 ? Math.round(v) : 0;
}

/**
 * Prep, cook, wait and total, in minutes. Uses the recipe's own figures;
 * for a recipe not yet rewritten, falls back to the step timers so there is
 * still a cook time, and says nothing about prep rather than guessing it.
 */
export function recipeTimes(recipe = {}) {
  const prep = whole(recipe.prep_minutes);
  let cook = whole(recipe.cook_minutes);
  const wait = whole(recipe.wait_minutes);
  let estimated = false;
  if (!cook) {
    cook = (recipe.steps || []).reduce((n, s) => n + whole(s.duration_min), 0);
    estimated = cook > 0;
  }
  const total = prep + cook;
  return { prep, cook, wait, total, estimated };
}

/** "1 hr 15 min", "40 min". */
export function minutesWords(n) {
  const m = whole(n);
  if (!m) return '';
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} hr ${r} min` : `${h} hr`;
}

/**
 * The time line under a recipe's title, as facts for the page. Empty when
 * there is nothing honest to say.
 */
export function timeFacts(recipe = {}) {
  const t = recipeTimes(recipe);
  const facts = [];
  if (t.prep) facts.push({ label: 'Prep', value: `about ${minutesWords(t.prep)}` });
  if (t.cook) facts.push({ label: t.estimated ? 'Cooking' : 'Cook', value: `about ${minutesWords(t.cook)}` });
  if (t.prep && t.cook) facts.push({ label: 'Total', value: `about ${minutesWords(t.total)}` });
  if (t.wait) facts.push({ label: 'Plus waiting', value: minutesWords(t.wait) });
  return facts;
}

/** True when the recipe has been written to the full standard. */
export function isFullDetail(recipe = {}) {
  return Number(recipe.detail) >= 2;
}

/** Authored equipment, or null. */
export function authoredEquipment(recipe = {}) {
  const list = Array.isArray(recipe.equipment) ? recipe.equipment.map((s) => String(s || '').trim()).filter(Boolean) : [];
  return list.length ? list : null;
}

/** ", finely chopped" for an ingredient line, or ''. */
export function prepWords(ing = {}) {
  const p = String(ing.prep || '').trim();
  return p ? `, ${p}` : '';
}

/**
 * The parts of a step to show at a level. `instruction` is always there;
 * Full adds how, what to look for, the note and a technique link.
 */
export function stepParts(step = {}, level = 'full') {
  const minutes = whole(step.duration_min) || whole(step.about_min);
  const parts = {
    instruction: String(step.instruction || ''),
    time: !minutes || saysItsTime(step.instruction) ? '' : whole(step.duration_min) ? minutesWords(minutes) : `About ${minutesWords(minutes)}`,
    timed: Boolean(whole(step.duration_min)),
    how: '',
    lookFor: '',
    note: '',
    technique: ''
  };
  if (level === 'full') {
    parts.how = String(step.how || '');
    parts.lookFor = String(step.look_for || '');
    parts.note = String(step.note || '');
    parts.technique = String(step.technique || '');
  }
  return parts;
}

/** True when an instruction already says how long it takes. */
export function saysItsTime(text = '') {
  return /\b\d+(?:[–-]\d+)?\s*(?:minutes?|mins?|hours?|hrs?|seconds?)\b|\bovernight\b/i.test(String(text));
}

/** Steps in their groups, keeping order. A step with no group joins the one before. */
export function groupSteps(steps = []) {
  const groups = [];
  for (const step of steps) {
    const name = step.step_group || (groups.length ? groups[groups.length - 1].name : '');
    const last = groups[groups.length - 1];
    if (last && last.name === name) last.steps.push(step);
    else groups.push({ name, steps: [step] });
  }
  return groups;
}

let techniquesPromise = null;
/** data/techniques.json as a Map by slug. Cached; an empty Map offline. */
export function loadTechniques() {
  if (!techniquesPromise) {
    techniquesPromise = fetch(new URL('../../data/techniques.json', import.meta.url))
      .then((r) => (r.ok ? r.json() : { techniques: [] }))
      .then((d) => new Map((d.techniques || []).map((t) => [t.slug, t])))
      .catch(() => { techniquesPromise = null; return new Map(); });
  }
  return techniquesPromise;
}
