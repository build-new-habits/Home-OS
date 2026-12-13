// js/data/upkeepRooms.js — 13 Dec 2026 v3
// v3: jobs set up before 13 Dec keep up with "little and often": a bathroom
// clean still at the old 25 minutes once a week becomes 12 minutes every
// three days (only while it is unchanged from the old default).
// v2: everyWords says a range ("Every 5–7 days") and set days ("Every
// Saturday"); a room's standard scales the top of a range too.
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
const LITTLE_OFTEN_UPGRADE = {
  'b-clean': { from: { minutes: 25, interval_days: 7 }, to: { minutes: 12, interval_days: 3, slack_days: 1, energy: 'steady' } },
  'bed-hoover': { from: { minutes: 10, interval_days: 10 }, to: { interval_days: 7, slack_days: 3 } }
};

/** Old default jobs brought up to the little-and-often defaults. Pure. */
export function upgradeJob(job) {
  const u = job && LITTLE_OFTEN_UPGRADE[job.template_id];
  if (!u) return job;
  const same = Object.entries(u.from).every(([k, v]) => Number(job[k]) === v);
  return same ? { ...job, ...u.to } : job;
}

export function applyStandards(jobs = [], standards = readStandards()) {
  return jobs.map(upgradeJob).map((job) => {
    if (!job || job.due_on || job.schedule_mode === 'fixed' || !Number(job.interval_days)) return job;
    const f = factorFor(job, standards);
    if (f === 1) return job;
    const top = Number(job.max_days) ? Math.max(1, Math.round(Number(job.max_days) * f)) : null;
    return { ...job, interval_days: Math.max(1, Math.round(Number(job.interval_days) * f)), max_days: top };
  });
}

const SHORT_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const LONG_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** "Every day", "Every 3 days", "Every 5–7 days", "Every 1–2 weeks". Pure. */
export function daysWords(low, high = null) {
  const a = Math.max(1, Number(low) || 7);
  const b = Number(high) > a ? Number(high) : null;
  if (b) {
    if (a % 7 === 0 && b % 7 === 0) return `Every ${a / 7}–${b / 7} weeks`;
    if (a % 30 === 0 && b % 30 === 0) return `Every ${a / 30}–${b / 30} months`;
    return `Every ${a}–${b} days`;
  }
  if (a === 1) return 'Every day';
  if (a === 7) return 'Every week';
  if (a === 14) return 'Every fortnight';
  if (a === 365) return 'Once a year';
  if (a % 30 === 0) return a === 30 ? 'Every month' : `Every ${a / 30} months`;
  return `Every ${a} days`;
}

/** "Every Saturday", "Every Mon and Thu", "Every day". 0 = Monday. Pure. */
export function setDaysWords(weekdays = []) {
  const d = [...new Set(weekdays.map(Number))].filter((x) => x >= 0 && x <= 6).sort();
  if (!d.length) return 'Set day not chosen yet';
  if (d.length === 7) return 'Every day';
  if (d.length === 1) return `Every ${LONG_DAYS[d[0]]}`;
  const names = d.map((x) => SHORT_DAYS[x]);
  return `Every ${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** How often a job comes round, in words. Pure. */
export function everyWords(job) {
  if (!job) return '';
  if (job.due_on) return 'Once';
  if (job.schedule_mode === 'fixed') return setDaysWords(job.weekdays || []);
  return daysWords(job.interval_days, job.max_days);
}

/** The "how often" choices offered on a job, as chips. */
export const OFTEN = Object.freeze([
  [1, 'Daily'], [2, 'Every 2 days'], [3, 'Twice a week'], [7, 'Weekly'], [14, 'Fortnightly'], [30, 'Monthly'], [90, 'Every 3 months']
]);
