// js/lib/choreCoach.js — 13 Dec 2026 v9
// v9: suggestMoves() — a heavy day's one-tap offer on Free.
// v8:
// v8: planToday({ coach }) — the balanced week is Hearth; without it, jobs
//     come when due and heavyDay() finds a day to nudge about.
// v7 (Graeme, 13 Dec 2026: "I always get served just 3 jobs, and they're
// always the same … I would never hoover, clean the bathroom, dust, change
// beds"):
//   - planDay takes `planned`: the jobs the balanced week puts on today.
//     They come first after your own choices and the kitchen links, even a
//     day or two early, so the week's arc is followed and no day gets heavy.
//   - setupRecord: "Not sure" guesses are spread across each job's interval,
//     so day one has a real day and the first week isn't one big pile.
//   - Little and often: a short reason when a job is kept small by doing it
//     more often (the bathroom twice a week is 12 minutes, not 40).
//   - planToday(): the whole of Today's choice in one pure function.
// v6: moved jobs (revision 39). planDay takes `moved` (job id → { from, to,
// words }): moved away from today → waiting, "Moved to Thu 3 Dec"; moved
// onto today → in today's plan, "You put this on today". applyMoves does
// the same to a shaped week.
// v5: weekOccurrences/shapeWeek take todayIso; a week more than a week
// ahead projects each rolling job forward from when it's next due.
// v4 (Graeme, 29 Nov 2026, planning the week): shapeWeek takes `capacity`
// (minutes each weekday; hygiene never waits, other jobs slip later in the
// week or to next week, listed); month_week (which week of the month a
// monthly job comes round, monthWindow); seasonSoon (a season a week away).
// v3: groupWaiting — "These can wait" in four short groups, not one long
// list (Graeme, 29 Nov 2026: "nearly smart and then it gets overwhelming").
// v2 (46b): kitchen links. planDay takes `boost` (job id → reason): a job
// the kitchen has made ready today (the oven after a roast, the fridge on
// shop day). kitchenLinks() works out which, from the plan. Hearth.
// Phase 46 (Upkeep). The coach: which jobs today, which can wait, how a week
// evens out, when a seasonal pack's jobs go. See Docs/Current/
// phase46_build_brief.md and Docs/Current/prototypes/upkeep-prototype.html.
//
// ---- Rules, not AI ----
// Plain functions over plain objects. Same inputs, same answer, every time:
// ties are broken by title, and nothing here is random. Every reason this
// file writes says why in plain words ("Hygiene first…"), which an AI
// planner could not.
//
// ---- Pure ----
// No imports from data/, no Supabase, no DOM, no clock. Today is always
// passed in as an ISO date, so the gate can pin it.
//
// ---- No shame ----
// Nothing is ever "overdue" or "missed". A job is Fresh, Fine, Due a look or
// Ready when you are. Unknown is never treated as overdue: a job nobody has
// told us about is "unknown", and stays out of the way.
//
// ---- The shapes ----
// job: { id, title, room, tier: 'hygiene'|'comfort'|'tidy', minutes,
//        energy: 'low'|'steady'|'full', body_demand: 'gentle'|'demanding',
//        interval_days, slack_days, schedule_mode: 'rolling'|'fixed',
//        weekdays?: [0-6] (fixed jobs: 0 = Monday), job_kind: 'do'|'book',
//        quick?: { title, minutes, energy, body_demand },
//        months?: [1-12] (only comes round in these months: mowing, weeding) }
// done: { job_id, on: 'YYYY-MM-DD', kind: 'full'|'part'|'setup'|'guess' }

export const TIER_WEIGHT = { hygiene: 3, comfort: 2, tidy: 1 };
export const ENERGY_LEVEL = { low: 1, steady: 2, full: 3 };
export const STATE_LABELS = ['Fresh', 'Fine', 'Due a look', 'Ready when you are'];
export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

// ---- Dates (ISO, UTC arithmetic, never local-time parsing) ---------------

function toDate(iso) {
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
function toIso(date) { return date.toISOString().slice(0, 10); }
export function addDaysIso(iso, n) { const d = toDate(iso); d.setUTCDate(d.getUTCDate() + n); return toIso(d); }
export function daysBetween(fromIso, toIsoDate) { return Math.round((toDate(toIsoDate) - toDate(fromIso)) / 86400000); }
/** 0 = Monday … 6 = Sunday. */
export function weekdayOf(iso) { return (toDate(iso).getUTCDay() + 6) % 7; }
export function monthOf(iso) { return Number(String(iso).slice(5, 7)); }

/** Out of its months (no mowing in December), a job sits quietly. */
export function inMonths(job, iso) {
  return !Array.isArray(job.months) || !job.months.length || job.months.includes(monthOf(iso));
}

// ---- Freshness ------------------------------------------------------------

/**
 * How far a completion of each kind puts the clock back, as a share of the
 * interval already used up on that date. A full clean leaves 0 used; a part
 * clean leaves half; "Not sure" in setup is a guess at 60%.
 */
const USED_AT = { full: 0, setup: 0, part: 0.5, guess: 0.6 };

/**
 * @returns {{ value: number|null, guess: boolean, last: string|null }}
 *   value: 0 (just done) … 1 (ready), or null when nothing is known.
 */
export function freshness(job, doneList, todayIso) {
  const mine = (doneList || []).filter((d) => d.job_id === job.id && d.on <= todayIso);
  if (job.due_on) return oneOffFreshness(job, mine, todayIso);
  if (job.schedule_mode === 'fixed') return fixedFreshness(job, mine, todayIso);
  if (job.month_week) return monthFreshness(job, mine, todayIso);
  if (!mine.length) return { value: null, guess: false, last: null };
  const interval = Math.max(1, Number(job.interval_days) || 7);
  // The most recent record wins. A real completion on the same day as a
  // guess beats the guess.
  const rank = { full: 3, part: 2, setup: 1, guess: 0 };
  const latest = mine.slice().sort((a, b) => (a.on === b.on ? rank[b.kind] - rank[a.kind] : (a.on < b.on ? 1 : -1)))[0];
  const used = (USED_AT[latest.kind] ?? 0) + daysBetween(latest.on, todayIso) / interval;
  return { value: Math.min(1, Math.max(0, used)), guess: latest.kind === 'guess', last: latest.on };
}

// A one-off (a seasonal job's Saturday, a booking): ready from its date
// until it's done, then fresh for good.
function oneOffFreshness(job, mine, todayIso) {
  const done = mine.some((d) => d.on >= job.due_on && (d.kind === 'full' || d.kind === 'part'));
  return { value: !done && todayIso >= job.due_on ? 1 : 0, guess: false, last: done ? mine.map((d) => d.on).sort().pop() : null };
}

// ---- Which week of the month (v4) ----------------------------------------

function daysInMonth(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }

/**
 * The dates a month_week job may be done in a given month: days 1-7 for the
 * first week, 8-14, 15-21, 22-28, or the last seven days for "last". With a
 * weekday, just that day in the window. Pure.
 * @returns {{ from: string, to: string }}
 */
export function monthWindow(job, year, month) {
  const n = daysInMonth(year, month);
  const week = Number(job.month_week) || 1;
  const start = week >= 5 ? n - 6 : (week - 1) * 7 + 1;
  const pad = (d) => `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const from = pad(start); const to = pad(start + 6);
  const wd = Array.isArray(job.weekdays) && job.weekdays.length ? Number(job.weekdays[0]) : null;
  if (wd == null) return { from, to };
  for (let k = 0; k < 7; k += 1) {
    const iso = addDaysIso(from, k);
    if (weekdayOf(iso) === wd) return { from: iso, to: iso };
  }
  return { from, to };
}

/** Ready from its window in this month until done; months it skips stay fresh. */
function monthFreshness(job, mine, todayIso) {
  const y = Number(todayIso.slice(0, 4)); const m = monthOf(todayIso);
  const every = Math.max(1, Math.round((Number(job.interval_days) || 30) / 30));
  const last = mine.length ? mine.map((d) => d.on).sort().pop() : null;
  const win = monthWindow(job, y, m);
  const monthStart = `${todayIso.slice(0, 7)}-01`;
  const doneThisMonth = Boolean(last && last >= monthStart);
  // Every 2 or 3 months: a month inside the gap since the last time is skipped.
  const monthsSince = last ? (y - Number(last.slice(0, 4))) * 12 + (m - monthOf(last)) : every;
  if (doneThisMonth || monthsSince < every) return { value: 0, guess: false, last };
  if (todayIso >= win.from) return { value: 1, guess: false, last };
  // Before its week it shows as coming, never as ready (Today picks from 0.8).
  return { value: Math.min(0.7, Math.max(0, 1 - daysBetween(todayIso, win.from) / 30)), guess: false, last };
}

function fixedFreshness(job, mine, todayIso) {
  const weekdays = Array.isArray(job.weekdays) ? job.weekdays : [];
  if (!weekdays.length) return { value: null, guess: false, last: null };
  const doneToday = mine.some((d) => d.on === todayIso && (d.kind === 'full' || d.kind === 'part'));
  const dueToday = weekdays.includes(weekdayOf(todayIso));
  const last = mine.length ? mine.map((d) => d.on).sort().pop() : null;
  return { value: dueToday && !doneToday ? 1 : 0, guess: false, last };
}

/** Five segments filled, for the bar. Unknown draws as none. */
export function segments(value) { return value == null ? 0 : Math.round(value * 5); }

/** The bar's words. Never "overdue". */
export function stateLabel(value) {
  if (value == null) return 'Not known yet';
  if (value >= 1) return STATE_LABELS[3];
  if (value >= 0.8) return STATE_LABELS[2];
  if (value >= 0.5) return STATE_LABELS[1];
  return STATE_LABELS[0];
}

/** Higher first. Unknown scores nothing, so it never pushes a known job out. */
export function score(job, value) {
  if (value == null) return 0;
  return (TIER_WEIGHT[job.tier] || 1) * value;
}

// ---- One day -------------------------------------------------------------

function allowed(version, level, gentle) {
  return (ENERGY_LEVEL[version.energy] || 1) <= level && !(gentle && version.body_demand === 'demanding');
}

/**
 * The version of a job that fits today, or null.
 * A hygiene job that doesn't fit falls back to its quick version.
 */
export function fitVersion(job, { energy = 'low', gentle = false, anyTier = false } = {}) {
  const level = ENERGY_LEVEL[energy] || 1;
  if (allowed(job, level, gentle)) return { version: 'full', title: job.title, minutes: job.minutes, why: null };
  if ((job.tier === 'hygiene' || anyTier) && job.quick && allowed(job.quick, level, gentle)) {
    const gentleReason = gentle && job.body_demand === 'demanding';
    return {
      version: 'quick', title: job.quick.title, minutes: job.quick.minutes,
      why: gentleReason
        ? 'The gentle version: no kneeling or lifting, and the hygiene part still gets done.'
        : job.tier === 'hygiene' ? 'The quick version, so the hygiene part still gets done today.' : 'The quick version fits today.'
    };
  }
  return null;
}

/** v7: jobs kept small by doing them often, and why (plain words). */
export const LITTLE_OFTEN = {
  'b-clean': 'Little and often: twice a week keeps it to 12 minutes, with no grime to scrub.',
  'k-floor': 'Little and often: a quick mop each week, so it never needs a scrub.',
  'l-hoover': 'Little and often: a quick hoover, so dust never builds up.',
  'bed-hoover': 'Little and often: a quick hoover, so dust never builds up.',
  'b-floor': 'Little and often: a quick mop keeps the bathroom fresh.'
};

function reasonFor(job, fit) {
  if (fit.why) return fit.why;
  if (job.rota_room) return `Your week for the ${job.rota_room.toLowerCase()} on the rota.`;
  if (fit.version === 'full' && LITTLE_OFTEN[job.template_id]) return LITTLE_OFTEN[job.template_id];
  if (job.tier === 'hygiene') return 'Hygiene first: this one keeps the house healthy.';
  if (fit.minutes <= 5) return 'Five minutes, and the machine does the rest.';
  return 'Next in line, and it fits your time.';
}

/** When a job that can wait will be ready: "Fine until Tuesday". */
export function fineUntil(job, value, todayIso) {
  if (value == null) return 'Not known yet. Mark it done next time and the bar starts';
  const interval = Math.max(1, Number(job.interval_days) || 7);
  const slack = Math.max(0, Number(job.slack_days) || 0);
  const days = Math.ceil((1 - value) * interval) + slack;
  if (days <= 1) return 'Tomorrow, if there’s time';
  if (days < 7) return `Fine until ${DAY_NAMES[weekdayOf(addDaysIso(todayIso, days))]}`;
  if (days < 14) return 'Fine until next week';
  return 'Fine for a while yet';
}

/**
 * Today's plan.
 * @param jobs      job[]
 * @param doneList  done[]
 * @param opts      { todayIso, energy, minutes, gentle }
 * @returns {{ picked: object[], used: number, waiting: object[], doneToday: string[] }}
 */
export function planDay(jobs, doneList, { todayIso, energy = 'steady', minutes = 30, gentle = false, boost: linkBoost = {}, member = null, moved = {}, planned = null } = {}) {
  const onPlan = planned instanceof Set ? planned : new Set(planned || []);
  // Moved onto today: as sure as a kitchen link. Moved away: not today.
  const boost = { ...linkBoost };
  const away = new Map();
  // 30 Nov 2026 (Graeme: "hybrid between do x, and y for the remaining
  // time"): a job you put on today is YOUR choice. It always comes first and
  // always stays, even past your minutes; the rest of the time is filled.
  const chosen = new Set();
  for (const [id, m] of Object.entries(moved || {})) {
    if (!m || !m.to) continue;
    if (m.to === todayIso) { boost[id] = boost[id] || 'You put this on today.'; chosen.add(id); }
    else if (m.to > todayIso && m.from <= todayIso) away.set(id, m);
  }
  const level = ENERGY_LEVEL[energy] || 1;
  const doneToday = new Set((doneList || []).filter((d) => d.on === todayIso && d.kind !== 'guess' && d.kind !== 'setup').map((d) => d.job_id));
  // Sharing (Hearth): a job someone else is on isn't in your day. A job with
  // nobody on it is anyone's. With no member given, everything shows.
  const mine = (j) => !member || !j.assignee_member_id || j.assignee_member_id === member;
  const rows = (jobs || []).filter((j) => (j.job_kind !== 'book' || j.due_on) && !j.archived && inMonths(j, todayIso) && mine(j)).map((job) => {
    const f = freshness(job, doneList, todayIso);
    // A kitchen link makes a job ready today, whatever its bar says.
    if (boost[job.id] && !doneToday.has(job.id)) f.value = 1;
    // v7: the week put it on today, so it's ready today (a day or two early
    // at most, which keeps the heavy days light).
    if (onPlan.has(job.id) && !doneToday.has(job.id)) f.value = Math.max(f.value ?? 0, 0.8);
    const fit = fitVersion(job, { energy, gentle, anyTier: Boolean(boost[job.id]) })
      || (chosen.has(job.id) ? { version: 'full', title: job.title, minutes: Number(job.minutes) || 10, why: '' } : null);
    return { job, f, fit };
  });
  // Ready (or nearly) and fitting, best first. Jobs done today keep their
  // place so the day's picture stays readable (principle 3).
  const eligible = rows
    .filter((r) => !away.has(r.job.id) || doneToday.has(r.job.id))
    .filter((r) => r.fit && r.f.value != null && (r.f.value >= 0.8 || doneToday.has(r.job.id)))
    .sort((a, b) => {
      // A kitchen link is timely (a wipe while it's fresh), so it goes first.
      const ca = chosen.has(a.job.id) ? 1 : 0; const cb = chosen.has(b.job.id) ? 1 : 0;
      if (ca !== cb) return cb - ca;
      // v7: a job already done today keeps its place on the day.
      const da = doneToday.has(a.job.id) ? 1 : 0; const db = doneToday.has(b.job.id) ? 1 : 0;
      if (da !== db) return db - da;
      const la = boost[a.job.id] ? 1 : 0; const lb = boost[b.job.id] ? 1 : 0;
      if (la !== lb) return lb - la;
      const pa = onPlan.has(a.job.id) ? 1 : 0; const pb = onPlan.has(b.job.id) ? 1 : 0;
      if (pa !== pb) return pb - pa;
      const sa = score(a.job, doneToday.has(a.job.id) ? 1 : a.f.value);
      const sb = score(b.job, doneToday.has(b.job.id) ? 1 : b.f.value);
      // Ties: the job that comes round more often matters more for
      // hygiene (the bathroom before pillowcases), then by name.
      return sb - sa || (a.job.interval_days || 7) - (b.job.interval_days || 7)
        || String(a.job.title).localeCompare(String(b.job.title));
    });
  let used = 0;
  const picked = [];
  const pickedIds = new Set();
  // At most two of the same job a day: four bedrooms' bedding is a day's
  // worth on its own, and a day of one thing four times isn't a plan.
  const perTemplate = new Map();
  for (const r of eligible) {
    // v7: a kitchen link is timely (the oven while it's fresh), so like your
    // own choice it stays even past your minutes.
    if (used + r.fit.minutes > minutes && !chosen.has(r.job.id) && !boost[r.job.id]) continue;
    const key = r.job.template_id || r.job.id;
    if (!doneToday.has(r.job.id) && (perTemplate.get(key) || 0) >= 2) continue;
    perTemplate.set(key, (perTemplate.get(key) || 0) + 1);
    used += r.fit.minutes;
    pickedIds.add(r.job.id);
    const reason = boost[r.job.id] ? (r.fit.why ? `${boost[r.job.id]} ${r.fit.why}` : boost[r.job.id]) : reasonFor(r.job, r.fit);
    picked.push({ job: r.job, ...r.fit, value: r.f.value, guess: r.f.guess,
      reason, done: doneToday.has(r.job.id), linked: Boolean(boost[r.job.id]), chosen: chosen.has(r.job.id) });
  }
  const waiting = rows.filter((r) => !pickedIds.has(r.job.id)).map((r) => {
    let reason;
    if (doneToday.has(r.job.id)) reason = 'Done today';
    else if (away.has(r.job.id)) reason = away.get(r.job.id).words || 'Moved to another day';
    else if (gentle && r.job.body_demand === 'demanding' && !r.fit) reason = 'Saved for a day your body’s up to it';
    else if (!r.fit) reason = 'Saved for a fuller day';
    else if (r.f.value != null && r.f.value >= 0.8) reason = 'Tomorrow, if there’s time';
    else reason = fineUntil(r.job, r.f.value, todayIso);
    return { job: r.job, value: r.f.value, guess: r.f.guess, reason, done: doneToday.has(r.job.id) };
  }).sort((a, b) => (b.value ?? -1) - (a.value ?? -1) || String(a.job.title).localeCompare(String(b.job.title)));
  return { picked, used, waiting, doneToday: [...doneToday] };
}

/**
 * "These can wait", sorted into a few groups by when. Pure.
 * Order is the order you'd reach for them; empty groups are left out.
 * @returns {{ key: string, title: string, items: object[] }[]}
 */
export const WAIT_GROUPS = [
  { key: 'next', title: 'Next up, if there’s time' },
  { key: 'fuller', title: 'For a day with more energy' },
  { key: 'body', title: 'For a day your body’s up to it' },
  { key: 'week', title: 'Later this week' },
  { key: 'later', title: 'Not for a while' },
  { key: 'done', title: 'Done today' }
];

export function waitGroupOf(w) {
  const r = String(w.reason || '');
  if (w.done || r === 'Done today') return 'done';
  if (r.startsWith('Tomorrow')) return 'next';
  if (r.startsWith('Saved for a day your body')) return 'body';
  if (r.startsWith('Saved for')) return 'fuller';
  if (/^Fine until (Mon|Tue|Wed|Thu|Fri|Sat|Sun)/.test(r)) return 'week';
  return 'later';
}

export function groupWaiting(waiting = []) {
  const by = new Map(WAIT_GROUPS.map((g) => [g.key, []]));
  for (const w of waiting) by.get(waitGroupOf(w)).push(w);
  return WAIT_GROUPS.map((g) => ({ ...g, items: by.get(g.key) })).filter((g) => g.items.length);
}

// ---- Kitchen links (Hearth) -------------------------------------------------

/** Meals that leave the oven needing a wipe. By name, so it works for any meal. */
export const OVEN_MEAL = /\b(roast(ed)?|traybake|tray bake|lasagne|lasagna|moussaka|pie|bake|baked|crumble|pizza|toad in the hole|yorkshire)\b/i;

/**
 * Which jobs the kitchen has made ready today.
 * @param jobs           the home's jobs (template_id says which is which)
 * @param doneList       done records
 * @param opts.yesterday meal names planned yesterday
 * @param opts.shopToday true when today is the household's shop day
 * @returns {{ boost: {[jobId]: string}, notes: string[] }}
 */
export function kitchenLinks(jobs, doneList, { todayIso, yesterday = [], shopToday = false } = {}) {
  const boost = {}; const notes = [];
  const recent = (job, days) => (doneList || []).some((d) => d.job_id === job.id && (d.kind === 'full' || d.kind === 'part') && daysBetween(d.on, todayIso) < days);
  const oven = (jobs || []).find((j) => j.template_id === 'k-oven' && !j.archived);
  const ovenMeal = (yesterday || []).find((name) => OVEN_MEAL.test(String(name)));
  if (oven && ovenMeal && !recent(oven, 2)) {
    boost[oven.id] = `Yesterday’s ${String(ovenMeal).toLowerCase()} used the oven. A wipe now, while it’s fresh, saves a deep clean later.`;
    notes.push(`${ovenMeal} was yesterday, so the oven is on today’s list.`);
  }
  const fridge = (jobs || []).find((j) => j.template_id === 'k-fridge' && !j.archived);
  if (fridge && shopToday) {
    const f = freshness(fridge, doneList, todayIso);
    if (f.value == null || f.value >= 0.5) {
      boost[fridge.id] = 'The shop is today. A wiped fridge has room for it, and anything past its date goes first.';
      notes.push('The shop is today, so the fridge wipe is on today’s list.');
    }
  }
  return { boost, notes };
}

// ---- A week ------------------------------------------------------------

/**
 * Every time a job comes round in the seven days from weekStartIso, with the
 * days it may move to and still stay inside its interval.
 * Rolling jobs come round from their freshness; fixed jobs on their weekdays.
 */
export function weekOccurrences(jobs, doneList, weekStartIso, todayIso = null) {
  const out = [];
  for (const job of jobs || []) {
    if (job.archived || !inMonths(job, weekStartIso)) continue;
    if (job.due_on) {
      const k = daysBetween(weekStartIso, job.due_on);
      const done = (doneList || []).some((d) => d.job_id === job.id && d.on >= job.due_on);
      if (k >= 0 && k < 7 && !done) out.push({ job, due: k, earliest: k, latest: k });
      continue;
    }
    if (job.job_kind === 'book') continue;
    if (job.month_week && job.schedule_mode !== 'fixed') {
      // v4: its window in whichever month(s) this week touches.
      const lastIso = addDaysIso(weekStartIso, 6);
      const mine = (doneList || []).filter((d) => d.job_id === job.id).map((d) => d.on).sort();
      const every = Math.max(1, Math.round((Number(job.interval_days) || 30) / 30));
      for (const iso of new Set([weekStartIso.slice(0, 7), lastIso.slice(0, 7)])) {
        const y = Number(iso.slice(0, 4)); const m = Number(iso.slice(5, 7));
        const win = monthWindow(job, y, m);
        const last = mine.filter((d) => d < `${iso}-01`).pop() || null;
        const doneIn = mine.some((d) => d.slice(0, 7) === iso);
        const since = last ? (y - Number(last.slice(0, 4))) * 12 + (m - monthOf(last)) : every;
        if (doneIn || since < every) continue;
        const a = Math.max(0, daysBetween(weekStartIso, win.from));
        const b = Math.min(6, daysBetween(weekStartIso, win.to));
        if (a > 6 || b < 0 || a > b) continue;
        out.push({ job, due: a, earliest: a, latest: b });
      }
      continue;
    }
    if (job.schedule_mode === 'fixed') {
      for (let k = 0; k < 7; k += 1) {
        const day = addDaysIso(weekStartIso, k);
        if ((job.weekdays || []).includes(weekdayOf(day))) out.push({ job, due: k, earliest: k, latest: k });
      }
      continue;
    }
    const interval = Math.max(1, Number(job.interval_days) || 7);
    let due;
    // v8: any week after today is projected from today, so next week's
    // Monday isn't a pile of everything due now (the Free week showed 259
    // minutes on one Monday).
    if (todayIso && daysBetween(todayIso, weekStartIso) > 0) {
      // v5: a week further ahead. Assume each time comes round when due from
      // today, rather than every overdue job piling onto that Monday.
      const f = freshness(job, doneList, todayIso);
      if (f.value == null) continue;
      const first = addDaysIso(todayIso, Math.max(0, Math.ceil((1 - f.value) * interval)));
      const gap = daysBetween(first, weekStartIso);
      const steps = gap > 0 ? Math.ceil(gap / interval) : 0;
      due = daysBetween(weekStartIso, addDaysIso(first, steps * interval));
    } else {
      const f = freshness(job, doneList, weekStartIso);
      if (f.value == null) continue;
      due = Math.max(0, Math.ceil((1 - f.value) * interval));
    }
    while (due < 7) {
      // May come forward up to two days, or slip by its slack, never past the week.
      // v7: forward by a third of its interval at most (a three-day job one
      // day early, never every day).
      out.push({ job, due, earliest: Math.max(0, due - Math.min(2, Math.floor(interval / 3))), latest: Math.min(6, due + Math.max(0, Number(job.slack_days) || 0)) });
      due += interval;
    }
  }
  return out;
}

/**
 * The week as it falls (every job on its due day) or evened out (the
 * busiest day as light as possible). Light days hold only hygiene jobs and
 * at most lightCap minutes.
 *
 * v4: `capacity` is minutes for each weekday (0 = Monday), null for no
 * limit. With it, a day is filled to its time and no further, except by
 * hygiene; comfort and tidy jobs may slip to any later day this week (the
 * weekend you gave more time to), and what still doesn't fit is returned
 * in `later`: it comes round again next week. Hygiene never waits.
 * @returns {{ days: {index, iso, name, minutes, cap, over, jobs: object[], light}[], total, busiest, later: object[], laterMinutes }}
 */
export function shapeWeek(jobs, doneList, { weekStartIso, even = true, lightDays = [], lightCap = 15, capacity = null, todayIso = null } = {}) {
  const occ = weekOccurrences(jobs, doneList, weekStartIso, todayIso);
  const capFor = (iso) => {
    if (!Array.isArray(capacity)) return null;
    const c = capacity[weekdayOf(iso)];
    return c == null || c === '' ? null : Math.max(0, Number(c) || 0);
  };
  const days = Array.from({ length: 7 }, (_, k) => {
    const iso = addDaysIso(weekStartIso, k);
    return { index: k, iso, name: DAY_NAMES[weekdayOf(iso)], minutes: 0, cap: capFor(iso), over: 0, jobs: [], light: lightDays.includes(weekdayOf(iso)) };
  });
  const later = [];
  const place = (o, k) => { days[k].jobs.push(o.job); days[k].minutes += Number(o.job.minutes) || 0; };
  const limited = days.some((d) => d.cap != null);
  if (!even && !limited) {
    for (const o of occ) place(o, o.due);
  } else {
    // Hygiene first, then longest first, onto the allowed day with the most
    // room: the standard greedy for keeping the busiest day small.
    const ordered = occ.slice().sort((a, b) => ((a.job.tier === 'hygiene' ? 0 : 1) - (b.job.tier === 'hygiene' ? 0 : 1))
      || (b.job.minutes - a.job.minutes) || (a.due - b.due) || String(a.job.title).localeCompare(String(b.job.title)));
    const room = (d) => (d.cap == null ? Infinity : d.cap - d.minutes);
    for (const o of ordered) {
      const mins = Number(o.job.minutes) || 0;
      const hygiene = o.job.tier === 'hygiene';
      const lastDay = limited && !hygiene ? 6 : o.latest;
      const firstDay = even ? o.earliest : o.due;
      let best = null;
      for (let k = firstDay; k <= lastDay; k += 1) {
        const d = days[k];
        if (d.light && (!hygiene || d.minutes + mins > lightCap)) continue;
        if (room(d) < mins) continue;
        if (!even) { best = k; break; }
        if (best == null || d.minutes - (d.cap ?? 0) < days[best].minutes - (days[best].cap ?? 0)) best = k;
      }
      if (best != null) { place(o, best); continue; }
      if (hygiene || !limited) {
        // Nowhere with room: it stays on the day in its window with the most
        // room. Hygiene doesn't wait; light means lighter, not empty.
        // v7: a lighter day is the last place it goes.
        let k2 = o.due;
        const better = (k) => (days[k2].light && !days[k].light) || (days[k].light === days[k2].light && room(days[k]) > room(days[k2]));
        for (let k = o.earliest; k <= o.latest; k += 1) if (better(k)) k2 = k;
        place(o, k2);
      } else {
        later.push(o.job);
      }
    }
  }
  for (const d of days) {
    d.jobs.sort((a, b) => String(a.title).localeCompare(String(b.title)));
    d.over = d.cap == null ? 0 : Math.max(0, d.minutes - d.cap);
  }
  later.sort((a, b) => String(a.title).localeCompare(String(b.title)));
  const total = days.reduce((s, d) => s + d.minutes, 0);
  return { days, total, busiest: Math.max(...days.map((d) => d.minutes)), later,
    laterMinutes: later.reduce((n, j) => n + (Number(j.minutes) || 0), 0) };
}

/**
 * A shaped week with your moves applied: each moved job leaves the day it
 * was on (its `from`, or wherever it fell this week) and lands on its `to`
 * if that is this week, or in `later` if it is after. Minutes follow. Pure.
 */
export function applyMoves(shaped, moved = {}, weekStartIso) {
  const weekEnd = addDaysIso(weekStartIso, 6);
  const days = shaped.days.map((d) => ({ ...d, jobs: d.jobs.slice() }));
  const later = shaped.later.slice();
  const byId = new Map();
  for (const d of days) for (const j of d.jobs) byId.set(j.id, j);
  for (const [id, m] of Object.entries(moved || {})) {
    if (!m || !m.to) continue;
    let job = byId.get(id);
    // Off the day it was on: its from day if it is there, else its first day this week.
    const fromDay = days.find((d) => d.iso === m.from && d.jobs.some((j) => j.id === id)) || days.find((d) => d.jobs.some((j) => j.id === id));
    if (fromDay) {
      const i = fromDay.jobs.findIndex((j) => j.id === id);
      job = fromDay.jobs[i];
      fromDay.jobs.splice(i, 1);
      fromDay.minutes -= Number(job.minutes) || 0;
    }
    if (!job) continue;
    if (m.to >= weekStartIso && m.to <= weekEnd) {
      const to = days.find((d) => d.iso === m.to);
      if (!to.jobs.some((j) => j.id === id)) { to.jobs.push({ ...job, moved: true }); to.minutes += Number(job.minutes) || 0; }
    } else if (m.to > weekEnd && fromDay && !later.some((j) => j.id === id)) {
      later.push({ ...job, moved: true });
    }
  }
  for (const d of days) {
    d.jobs.sort((a, b) => String(a.title).localeCompare(String(b.title)));
    d.over = d.cap == null ? 0 : Math.max(0, d.minutes - d.cap);
  }
  return { ...shaped, days, later, busiest: Math.max(...days.map((d) => d.minutes)),
    laterMinutes: later.reduce((n, j) => n + (Number(j.minutes) || 0), 0) };
}

/**
 * A seasonal pack whose season starts in the next seven days and has
 * nothing of yours planned yet: Today says so a week ahead. Pure.
 * @returns {{ pack: object, startsOn: string, days: number } | null}
 */
export function seasonSoon(packs, jobs, todayIso) {
  for (const pack of packs || []) {
    const m = Number(pack.opens_month);
    let y = Number(todayIso.slice(0, 4));
    let startsOn = `${y}-${String(m).padStart(2, '0')}-01`;
    if (startsOn < todayIso) { y += 1; startsOn = `${y}-${String(m).padStart(2, '0')}-01`; }
    const days = daysBetween(todayIso, startsOn);
    if (days < 1 || days > 7) continue;
    const planned = (jobs || []).some((j) => !j.archived && String(j.template_id || '').startsWith(`${pack.id}/`) && j.due_on && j.due_on >= todayIso);
    if (!planned) return { pack, startsOn, days };
  }
  return null;
}

// ---- Seasons -----------------------------------------------------------

/**
 * Is a pack offered in this month (1–12)? From a month before it opens to a
 * month after it closes, wrapping the year (Nov–Feb works).
 */
export function packOpen(pack, month) {
  const open = ((Number(pack.opens_month) - 2 + 12) % 12) + 1;
  const close = (Number(pack.closes_month) % 12) + 1;
  return open <= close ? month >= open && month <= close : month >= open || month <= close;
}

/** In its own months (not the month either side)? */
export function packInSeason(pack, month) {
  const o = Number(pack.opens_month); const c = Number(pack.closes_month);
  return o <= c ? month >= o && month <= c : month >= o || month <= c;
}

/** The next n Saturdays on or after fromIso. */
export function nextSaturdays(fromIso, n = 4) {
  const first = addDaysIso(fromIso, (5 - weekdayOf(fromIso) + 7) % 7);
  return Array.from({ length: n }, (_, k) => addDaysIso(first, k * 7));
}

/**
 * Spread the ticked jobs over Saturdays, at most capMinutes each. Lighter
 * jobs first; full-energy and outdoor jobs last, each on its own day, "if
 * it's dry".
 * @returns {{ iso, items: object[], label }[]}
 */
export function spreadPack(items, saturdays, capMinutes = 45) {
  const ticked = (items || []).filter((i) => i.on !== false);
  const light = ticked.filter((i) => i.energy !== 'full');
  const heavy = ticked.filter((i) => i.energy === 'full');
  const groups = [];
  let cur = []; let mins = 0;
  for (const i of light) {
    if (cur.length && mins + i.minutes > capMinutes) { groups.push(cur); cur = []; mins = 0; }
    cur.push(i); mins += i.minutes;
  }
  if (cur.length) groups.push(cur);
  for (const i of heavy) groups.push([i]);
  return groups.slice(0, saturdays.length).map((g, k) => {
    const words = g.map((i) => i.short_label || i.title.toLowerCase());
    const heavyOnly = g.length === 1 && g[0].energy === 'full';
    const text = words.join(', ') + (heavyOnly ? ', if it’s dry' : '');
    return { iso: saturdays[k], items: g, label: text.charAt(0).toUpperCase() + text.slice(1) };
  });
}

// ---- Setup ----------------------------------------------------------------

/**
 * The jobs a home gets from the starter templates.
 * home: { bedrooms, bathrooms, garden, pets, kids }
 * A per_bedroom template becomes one job per bedroom ("Bedroom 2: change
 * the bedding"); the rest come once, or not at all.
 */
export function jobsForHome(templates, home) {
  const out = [];
  // v7: where you live. A flat has no stairs or wheelie bins to rinse; in a
  // shared house Upkeep is your room and your share of the rest.
  const type = home.homeType || 'house';
  const SKIP = {
    flat: new Set(['h-stairs', 'o-wheelie']),
    shared: new Set(['h-stairs', 'o-wheelie', 'h-skirting', 'h-windows', 'k-oven', 'u-machine', 'c-toys', 'c-uniform', 'c-table'])
  };
  for (const t of templates || []) {
    if (SKIP[type] && SKIP[type].has(t.id)) continue;
    const when = t.applies_when || 'always';
    if (when === 'garden' && !home.garden) continue;
    if (when === 'pets' && !home.pets) continue;
    if (when === 'kids' && !home.kids) continue;
    const count = when === 'per_bedroom' ? Math.max(0, Number(home.bedrooms) || 0)
      : when === 'per_bathroom' ? Math.max(0, Number(home.bathrooms) || 0) : 1;
    for (let k = 1; k <= count; k += 1) {
      const n = count > 1 ? ` ${k}` : '';
      const prefix = when === 'per_bedroom' && type === 'shared' ? 'Your room: '
        : when === 'per_bedroom' && count > 1 ? `Bedroom${n}: ` : when === 'per_bathroom' && count > 1 ? `Bathroom${n}: ` : '';
      const named = (title) => (prefix ? prefix + title.charAt(0).toLowerCase() + title.slice(1) : title);
      out.push({ ...t, template_id: t.id, id: count > 1 ? `${t.id}-${k}` : t.id, title: named(t.title),
        quick: t.quick ? { ...t.quick, title: named(t.quick.title) } : t.quick });
    }
  }
  // v9: a shared house keeps each job's own pace; who does a shared room is
  // a weekly rota (rotaFor), so Today shows the rooms that are yours.
  // Pets: hoovering comes round twice as often.
  if (home.pets) for (const j of out) if (/hoover/i.test(j.title)) j.interval_days = Math.max(1, Math.round(j.interval_days / 2));
  return out;
}

/** Roughly how much a set of jobs asks of a week, in minutes. */
export function weeklyMinutes(jobs) {
  return Math.round((jobs || []).reduce((s, j) => {
    if (j.job_kind === 'book') return s;
    if (j.schedule_mode === 'fixed') return s + j.minutes * (j.weekdays || []).length;
    return s + j.minutes * (7 / Math.max(1, j.interval_days || 7));
  }, 0));
}

/**
 * What "When did you last…?" records. "This week" is three days ago,
 * "A while ago" is a full interval back (ready), "Not sure" is a guess.
 */
export function setupRecord(job, answer, todayIso) {
  // v7: "This week" means recently: a few days ago, or less for a job that
  // comes round every few days (the bathroom, little and often).
  if (answer === 'week') return { job_id: job.id, on: addDaysIso(todayIso, -Math.min(3, Math.floor((Number(job.interval_days) || 7) / 2))), kind: 'setup' };
  if (answer === 'while') return { job_id: job.id, on: addDaysIso(todayIso, -Math.max(1, job.interval_days || 7)), kind: 'setup' };
  // v7: spread the guesses. Each job gets its own place in its interval
  // (the same place every time for the same job), so some come round today,
  // some tomorrow and some next week, never all on one day.
  const interval = Math.max(1, Number(job.interval_days) || 7);
  const back = Math.round(spreadOf(job) * 0.4 * interval);
  return { job_id: job.id, on: addDaysIso(todayIso, -back), kind: 'guess' };
}

/** A stable number from 0 to just under 1 for a job. Pure. */
export function spreadOf(job) {
  const key = String(job.template_id || '') + String(job.title || '') + String(job.room || '');
  let h = 0;
  for (let i = 0; i < key.length; i += 1) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return (h % 1000) / 1000;
}

/**
 * More jobs than time (v7): the cleaning that keeps you healthy keeps its
 * pace, and the rest come round a little less often, so every job still
 * comes round and none is starved. Pure.
 */
export function fitToTime(jobs, daily = 30) {
  const live = (jobs || []).filter((j) => !j.archived && !j.due_on && j.schedule_mode !== 'fixed' && j.job_kind !== 'book');
  const week = weeklyMinutes(live);
  const cap = Math.max(1, Number(daily) || 30) * 7;
  if (week <= cap) return jobs;
  const hygiene = weeklyMinutes(live.filter((j) => j.tier === 'hygiene'));
  const room = Math.max(cap - hygiene, cap * 0.3);
  const f = Math.max(1, (week - hygiene) / room);
  return (jobs || []).map((j) => (live.includes(j) && j.tier !== 'hygiene'
    ? { ...j, interval_days: Math.max(1, Math.round((Number(j.interval_days) || 7) * f)) } : j));
}

/**
 * Today's jobs, following the balanced week (v7). The week from today is
 * shaped with your daily time; today's share of it is planned, then the day
 * is filled to your minutes and energy. Pure.
 */
export function planToday(jobs, doneList, { todayIso, energy = 'full', minutes = 30, daily = 30, gentle = false, boost = {}, member = null, moved = {}, coach = true, moves = null } = {}) {
  // v8 (Graeme, 13 Dec 2026: "the automated coach is Hearth; seeing the plan
  // and adapting it yourself is Free"). Without the coach, jobs come on the
  // day they're due and the week is shown as it comes, for you to move.
  if (!coach) {
    const raw = shapeWeek(jobs, doneList, { weekStartIso: todayIso, even: false, todayIso });
    const week = moves ? applyMoves(raw, moves, todayIso) : raw;
    return { ...planDay(jobs, doneList, { todayIso, energy, minutes, gentle, boost, member, moved }), week, heavy: heavyDay(week, daily) };
  }
  jobs = fitToTime(jobs, daily);
  const week = shapeWeek(jobs, doneList, { weekStartIso: todayIso, even: true, capacity: Array(7).fill(daily), todayIso });
  const planned = new Set((week.days[0] ? week.days[0].jobs : []).map((j) => j.id));
  return { ...planDay(jobs, doneList, { todayIso, energy, minutes, gentle, boost, member, moved, planned }), week, heavy: null };
}

/** The first day in a week well over your daily time, for a gentle nudge. Pure. */
// ---- A shared house's rota (v9) ---------------------------------------
export const ROTA_ROOMS = ['kitchen', 'bathroom', 'living', 'whole_house', 'hall', 'utility', 'outside'];

/** Everyone on the rota, you first ("You", then names or "Housemate 2"…). */
export function rotaPeople(home = {}) {
  const n = Math.max(2, Math.min(8, Number(home.sharers) || 3));
  const given = (Array.isArray(home.names) ? home.names : []).map((x) => String(x).trim()).filter(Boolean);
  const out = ['You'];
  for (let i = 1; i < n; i += 1) out.push(given[i - 1] || `Housemate ${i + 1}`);
  return out;
}

/** Monday on or before a date. Pure. */
export function mondayOf(iso) { return addDaysIso(iso, -weekdayOf(iso)); }

/**
 * Who has each shared room, week by week. Rooms move round one place a
 * week, so everyone gets every room in turn. Pure.
 * @returns {{weekStartIso: string, rooms: Object<string,string>}[]}
 */
export function rotaFor(home, rooms, todayIso, weeks = 4) {
  const people = rotaPeople(home);
  const list = ROTA_ROOMS.filter((r) => (rooms || []).includes(r));
  const first = mondayOf(todayIso);
  const base = Math.floor(daysBetween('2024-01-01', first) / 7);
  const out = [];
  for (let w = 0; w < weeks; w += 1) {
    const map = {};
    list.forEach((r, i) => { map[r] = people[(i + base + w) % people.length]; });
    out.push({ weekStartIso: addDaysIso(first, w * 7), rooms: map });
  }
  return out;
}

/**
 * One-tap help for a heavy day on Free (v9): which jobs to move, and where.
 * Only jobs that aren't hygiene, biggest first, to the lightest later day,
 * until the heavy day is back near your time. You accept it; nothing moves
 * by itself. Pure.
 */
export function suggestMoves(week, heavy, daily = 30) {
  if (!week || !heavy) return null;
  const days = (week.days || []).map((d) => ({ ...d }));
  const from = days.find((d) => d.iso === heavy.iso);
  if (!from) return null;
  const others = days.filter((d, k) => k > 0 && d.iso !== heavy.iso);
  if (!others.length) return null;
  const cap = Math.round((Number(daily) || 30) * 1.2);
  // A day it moves to can take it up to the week's average (or 1.5 × your
  // time, if that's more): the heavy day comes down, no other day goes up much.
  const avg = Math.ceil(days.slice(1).reduce((t, d) => t + d.minutes, 0) / Math.max(1, days.length - 1));
  const roomCap = Math.max(Math.round((Number(daily) || 30) * 1.5), avg);
  let left = from.minutes;
  const moves = [];
  const movable = from.jobs.filter((j) => j.tier !== 'hygiene' && !j.due_on).sort((a, b) => (Number(b.minutes) || 0) - (Number(a.minutes) || 0));
  for (const j of movable) {
    if (left <= Math.max(cap, avg)) break;
    const m = Number(j.minutes) || 0;
    // The lightest day that still has room for it.
    const to = others.filter((d) => d.minutes + m <= roomCap).sort((a, b) => a.minutes - b.minutes)[0];
    if (!to) continue;
    moves.push({ job: j, to: to.iso, toName: to.name });
    to.minutes += m; left -= m;
  }
  if (!moves.length) return null;
  const toDays = [...new Set(moves.map((x) => x.to))];
  return { from: from.iso, moves, jobs: moves.map((x) => x.job), to: toDays.length === 1 ? toDays[0] : null, minutesAfter: left };
}

export function heavyDay(week, daily = 30) {
  const limit = Math.max(30, Math.round((Number(daily) || 30) * 1.5));
  const d = (week && week.days || []).slice(1).find((x) => x.minutes > limit);
  return d ? { iso: d.iso, name: d.name, minutes: d.minutes } : null;
}
