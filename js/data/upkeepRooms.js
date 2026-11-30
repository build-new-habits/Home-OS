// js/data/upkeepRooms.js — 30 Nov 2026 v1
// How clean is fine, room by room (Graeme, 30 Nov 2026: "I can't decide
// what is fine for each room or how often I would like to do it").
//
// Three words a person would use, not percentages:
//   Lived-in   — jobs come round half as often again (× 1.5);
//   Just right — as set (the default);
//   Spotless   — jobs come round sooner (× 0.75).
// Cleaning that keeps a household healthy (tier 'hygiene': the toilet, the
// kitchen surfaces) never comes round LESS often than set, whatever the
// room says. A standard only changes when a job is due; each job's own
// "how often" is untouched, so changing your mind loses nothing.
//
// Kept on this phone, like the other Upkeep choices.

export const STANDARDS = Object.freeze([
  { value: 'lived', label: 'Lived-in', factor: 1.5 },
  { value: 'usual', label: 'Just right', factor: 1 },
  { value: 'spotless', label: 'Spotless', factor: 0.75 }
]);
const KEY = 'home-os-upkeep-rooms';

/** room → standard value. Never throws. */
export function readStandards() {
  try {
    const raw = JSON.parse(globalThis.localStorage.getItem(KEY) || '{}');
    const out = {};
    for (const [room, v] of Object.entries(raw || {})) if (STANDARDS.some((s) => s.value === v)) out[room] = v;
    return out;
  } catch { return {}; }
}

export function writeStandard(room, value) {
  const all = readStandards();
  if (value === 'usual' || !STANDARDS.some((s) => s.value === value)) delete all[room]; else all[room] = value;
  try { globalThis.localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* private mode */ }
  return all;
}

/** The factor for a job in a room. Hygiene never relaxes. Pure. */
export function factorFor(job, standards = {}) {
  const s = STANDARDS.find((x) => x.value === standards[job && job.room]) || STANDARDS[1];
  return job && job.tier === 'hygiene' ? Math.min(1, s.factor) : s.factor;
}

/**
 * Jobs as the day planner should see them: each repeating job's interval
 * scaled by its room's standard. Fixed-day and one-off jobs are left alone.
 * Returns new objects; the stored jobs are never changed. Pure.
 */
export function applyStandards(jobs = [], standards = readStandards()) {
  return jobs.map((job) => {
    if (!job || job.due_on || job.schedule_mode === 'fixed' || !Number(job.interval_days)) return job;
    const f = factorFor(job, standards);
    if (f === 1) return job;
    return { ...job, interval_days: Math.max(1, Math.round(Number(job.interval_days) * f)) };
  });
}

/** "Every week", "Every 3 days". Pure. */
export function everyWords(job) {
  if (!job) return '';
  if (job.due_on) return 'Once';
  if (job.schedule_mode === 'fixed') return job.weekdays && job.weekdays.length ? 'On a set day each week' : 'Set day not chosen yet';
  const d = Number(job.interval_days) || 7;
  if (d === 1) return 'Every day';
  if (d === 7) return 'Every week';
  if (d === 14) return 'Every fortnight';
  if (d === 365) return 'Once a year';
  if (d % 30 === 0) return d === 30 ? 'Every month' : `Every ${d / 30} months`;
  return `Every ${d} days`;
}

/** The "how often" choices offered on a job, as chips. */
export const OFTEN = Object.freeze([
  [1, 'Daily'], [2, 'Every 2 days'], [3, 'Twice a week'], [7, 'Weekly'], [14, 'Fortnightly'], [30, 'Monthly'], [90, 'Every 3 months']
]);
