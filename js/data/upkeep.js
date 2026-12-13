// js/data/upkeep.js — 13 Dec 2026 v4
// v4: readDailyMinutes / writeDailyMinutes (about how long a day).
// v3 (Graeme, 1 Dec 2026: "I want to change the frequency ... maybe 5-7 days
// or every 3-5 days or every week (then choose which day)"): max_days, the
// top of a "roughly every" range (migration 044; kept on the phone until it
// runs). interval_days is the bottom, slack_days the gap, so the coach is
// unchanged. stoppedJobs() lists what was stopped, so it can come back.
// v2: month_week (which week of the month a monthly job comes round; needs
// migration 034, and until it runs it is kept on the phone and the rest
// still syncs), addOneOff (a job on a date, with its steps: "Put up the
// Christmas tree"), moveOneOff (do a seasonal job early), and each
// weekday's time (kept on the phone, like light days).
// Phase 46 (Upkeep). Where jobs and what was done are kept.
//
// ---- The phone first, the household second ----
// Marking a job done is a one-tap daily action and must work with no signal
// and before migration 032 has run. So the phone keeps the working copy
// (localStorage), every change lands there first, and each change is then
// mirrored to upkeep_jobs / upkeep_done. A change that can't be mirrored is
// kept as pending and pushed on the next load. Ids are made on the phone
// (crypto.randomUUID), so the same row has the same id in both places and
// a replay is an upsert, never a duplicate.
//
// ---- Contract ----
// Same as every data module: { ok, data|error } returns, nothing thrown at
// views, the error field always checked, no user_id or household_id on
// writes (the columns default; RLS scopes them).
//
// ---- What is never written anywhere ----
// Today's energy, time, "Go gently on my body" and "Take today off". They
// belong to the view's session state, by design (schema §0aa).

import { supabase } from '../supabaseClient.js';
import { attemptWrite, isOffline, withTimeout } from '../lib/net.js';
import { jobsForHome, setupRecord } from '../lib/choreCoach.js';
import { listFoods, createFood } from './foods.js';
import { addItem } from './shopping.js';

const JOBS = 'upkeep_jobs';
const DONE = 'upkeep_done';
const LOCAL_KEY = 'home-os-upkeep';

export const ROOM_LABELS = Object.freeze({
  kitchen: 'Kitchen', bathroom: 'Bathroom', bedrooms: 'Bedrooms', living: 'Living room',
  utility: 'Utility', hall: 'Hall and stairs', outside: 'Outside', whole_house: 'Whole house'
});
export const ROOM_ORDER = ['bathroom', 'kitchen', 'bedrooms', 'living', 'utility', 'hall', 'whole_house', 'outside'];

const JOB_FIELDS = ['id', 'template_id', 'title', 'room', 'tier', 'minutes', 'energy', 'body_demand',
  'interval_days', 'slack_days', 'schedule_mode', 'weekdays', 'months', 'job_kind', 'help_ok',
  'steps', 'quick', 'supplies', 'due_on', 'archived', 'assignee_member_id', 'month_week', 'turn_member_ids', 'max_days'];

// v2: columns added after 032. Until their migration runs, the household
// copy is read and written without them and the phone keeps them.
const LATE_FIELDS = ['month_week', 'turn_member_ids', 'max_days'];
let lateColumns = true;
const jobFields = () => (lateColumns ? JOB_FIELDS : JOB_FIELDS.filter((f) => !LATE_FIELDS.includes(f)));
function missingColumn(error) {
  return Boolean(error) && (error.code === '42703' || error.code === 'PGRST204' || LATE_FIELDS.some((f) => String(error.message || '').includes(f)));
}
const stripLate = (row) => { const out = { ...row }; for (const f of LATE_FIELDS) delete out[f]; return out; };

function missingTable(error) {
  return Boolean(error) && (error.code === '42P01' || error.code === 'PGRST205' || /does not exist|schema cache/i.test(error.message || ''));
}

function newId() {
  try { if (globalThis.crypto && globalThis.crypto.randomUUID) return globalThis.crypto.randomUUID(); } catch { /* fall through */ }
  // RFC 4122 v4 shape, for the rare browser without randomUUID.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = Math.floor(Math.random() * 16);
    return (ch === 'x' ? r : (r % 4) + 8).toString(16);
  });
}

// ---- The phone's copy ---------------------------------------------------

function emptyState() { return { home: null, jobs: [], done: [], pendingJobs: [], pendingDone: [], setupOn: null }; }

function readLocal() {
  try {
    const raw = JSON.parse(globalThis.localStorage.getItem(LOCAL_KEY) || 'null');
    if (!raw || typeof raw !== 'object') return emptyState();
    return { ...emptyState(), ...raw };
  } catch { return emptyState(); }
}

function writeLocal(state) {
  try { globalThis.localStorage.setItem(LOCAL_KEY, JSON.stringify(state)); } catch { /* storage full or blocked: the session still works */ }
}

function cleanJob(job) {
  const out = {};
  for (const f of JOB_FIELDS) if (job[f] !== undefined) out[f] = job[f];
  out.weekdays = Array.isArray(out.weekdays) ? out.weekdays : [];
  out.months = Array.isArray(out.months) ? out.months : [];
  out.turn_member_ids = Array.isArray(out.turn_member_ids) ? out.turn_member_ids : [];
  out.supplies = Array.isArray(out.supplies) ? out.supplies : [];
  out.steps = Array.isArray(out.steps) ? out.steps.slice(0, 8) : [];
  out.quick = out.quick || null;
  out.due_on = out.due_on || null;
  out.archived = Boolean(out.archived);
  out.help_ok = Boolean(out.help_ok);
  out.assignee_member_id = out.assignee_member_id || null;
  const mw = Number(out.month_week);
  out.month_week = mw >= 1 && mw <= 5 ? mw : null;
  const top = Math.round(Number(out.max_days));
  out.max_days = top > Number(out.interval_days) && top <= 730 ? top : null;
  return out;
}

// 30 Nov 2026 (migration 040): who ticked it and when, so a household can
// see what is already done and work around it. Until 040 runs, ticks are
// sent without them and the phone keeps its own.
let doneByColumn = true;
const isDoneByMissing = (e) => Boolean(e) && (e.code === '42703' || e.code === 'PGRST204' || /done_by|done_at/.test(String(e.message || '')));
const toRow = (d) => (doneByColumn
  ? { job_id: d.job_id, on_date: d.on, kind: d.kind, done_by: d.by || null, done_at: d.at || null }
  : { job_id: d.job_id, on_date: d.on, kind: d.kind });
const fromRow = (r) => ({ job_id: r.job_id, on: r.on_date, kind: r.kind, by: r.done_by || null, at: r.done_at || null });

// ---- Content (shipped with the app) --------------------------------------

let content = null;
/** Starter templates and seasonal packs. Fetched once per session. */
export async function loadContent() {
  if (content) return { ok: true, data: content };
  try {
    const [t, p, x] = await Promise.all(['templates', 'packs', 'extras'].map(async (name) => {
      const res = await fetch(new URL(`../../data/upkeep/${name}.json`, import.meta.url).href);
      if (!res.ok) throw new Error(`data/upkeep/${name}.json returned ${res.status}`);
      return res.json();
    }));
    // 1 Dec 2026: extras.json — pet care by pet, and times-of-year jobs.
    content = { templates: t.templates || [], packs: p.packs || [], pets: x.pets || {}, yearly: x.yearly || [] };
    return { ok: true, data: content };
  } catch (error) {
    console.error('Upkeep content unavailable:', error);
    return { ok: false, error };
  }
}

// ---- Mirroring ---------------------------------------------------------

let tablesMissing = false;

async function pushPending(state) {
  if (tablesMissing) return;
  if (state.pendingJobs.length) {
    const rows = state.jobs.filter((j) => state.pendingJobs.includes(j.id)).map(cleanJob);
    if (rows.length) {
      let { error } = await supabase.from(JOBS).upsert(lateColumns ? rows : rows.map(stripLate), { onConflict: 'id' });
      if (error && lateColumns && missingColumn(error)) {
        lateColumns = false;
        ({ error } = await supabase.from(JOBS).upsert(rows.map(stripLate), { onConflict: 'id' }));
      }
      if (error) { if (missingTable(error)) tablesMissing = true; return; }
    }
    state.pendingJobs = [];
  }
  if (state.pendingDone.length) {
    const keep = [];
    for (const p of state.pendingDone) {
      const q = p.remove
        ? supabase.from(DONE).delete().eq('job_id', p.job_id).eq('on_date', p.on)
        : supabase.from(DONE).upsert(toRow(p), { onConflict: 'job_id,on_date' });
      let { error } = await q;
      if (error && !p.remove && doneByColumn && isDoneByMissing(error)) {
        doneByColumn = false;
        ({ error } = await supabase.from(DONE).upsert(toRow(p), { onConflict: 'job_id,on_date' }));
      }
      if (error) { if (missingTable(error)) { tablesMissing = true; return; } keep.push(p); }
    }
    state.pendingDone = keep;
  }
}

/**
 * Everything Upkeep needs, from the household when it can, else the phone.
 * @returns {{ ok: true, data: { home, jobs, done, setupOn, from: 'household'|'phone' } }}
 */
export async function loadUpkeep() {
  const state = readLocal();
  const out = (from) => ({ ok: true, data: { home: state.home, jobs: state.jobs, done: state.done, setupOn: state.setupOn, from } });
  if (isOffline()) return out('phone');
  try {
    await withTimeout(pushPending(state));
    if (tablesMissing) { writeLocal(state); return out('phone'); }
    const since = new Date(Date.now() - 400 * 86400000).toISOString().slice(0, 10);
    let [jobsRes, doneRes] = await withTimeout(Promise.all([
      supabase.from(JOBS).select(jobFields().join(', ')),
      supabase.from(DONE).select(doneByColumn ? 'job_id, on_date, kind, done_by, done_at' : 'job_id, on_date, kind').gte('on_date', since)
    ]));
    if (doneRes.error && doneByColumn && isDoneByMissing(doneRes.error)) {
      doneByColumn = false;
      doneRes = await withTimeout(supabase.from(DONE).select('job_id, on_date, kind').gte('on_date', since));
    }
    if (jobsRes.error && lateColumns && missingColumn(jobsRes.error)) {
      lateColumns = false;
      jobsRes = await withTimeout(supabase.from(JOBS).select(jobFields().join(', ')));
    }
    if (jobsRes.error || doneRes.error) {
      if (missingTable(jobsRes.error) || missingTable(doneRes.error)) tablesMissing = true;
      writeLocal(state);
      return out('phone');
    }
    // Without the late columns, the phone's values for them are kept.
    const localById = new Map(state.jobs.map((j) => [j.id, j]));
    const remoteJobs = (jobsRes.data || []).map((r) => {
      if (lateColumns) return cleanJob(r);
      const mine = localById.get(r.id) || {};
      const merged = { ...r };
      for (const f of LATE_FIELDS) merged[f] = mine[f];
      return cleanJob(merged);
    });
    if (!remoteJobs.length && state.jobs.length) {
      // 032 has just arrived: the phone's jobs go up first.
      state.pendingJobs = state.jobs.map((j) => j.id);
      state.pendingDone = state.done.slice();
      await pushPending(state);
      writeLocal(state);
      return out('household');
    }
    if (remoteJobs.length) {
      state.jobs = remoteJobs;
      // Without 040, keep who-ticked-it from this phone's own records.
      const mineBy = new Map(state.done.filter((d) => d.by).map((d) => [`${d.job_id}|${d.on}`, d]));
      state.done = (doneRes.data || []).map(fromRow).map((d) => (d.by ? d : { ...d, by: (mineBy.get(`${d.job_id}|${d.on}`) || {}).by || null, at: (mineBy.get(`${d.job_id}|${d.on}`) || {}).at || null }));
      if (!state.setupOn) state.setupOn = since;
    }
    writeLocal(state);
    return out('household');
  } catch {
    writeLocal(state);
    return out('phone');
  }
}

async function mirrorJobs(state, ids) {
  state.pendingJobs = [...new Set([...state.pendingJobs, ...ids])];
  writeLocal(state);
  if (tablesMissing) return 'phone';
  try {
    await attemptWrite(async () => {
      await pushPending(state);
      return { data: null, error: null };
    });
  } catch { /* stays pending */ }
  writeLocal(state);
  return state.pendingJobs.length ? 'phone' : 'household';
}

async function mirrorDone(state, entry) {
  state.pendingDone = state.pendingDone.filter((p) => !(p.job_id === entry.job_id && p.on === entry.on)).concat(entry);
  writeLocal(state);
  if (tablesMissing) return 'phone';
  try {
    await attemptWrite(async () => {
      await pushPending(state);
      return { data: null, error: null };
    });
  } catch { /* stays pending */ }
  writeLocal(state);
  return state.pendingDone.length ? 'phone' : 'household';
}

// ---- Setup ----------------------------------------------------------------

/**
 * Makes this home's jobs from the templates.
 * @param home     { bedrooms, bathrooms, garden, pets, kids, binDay: 0-6|null }
 * @param answers  { [template_id]: 'week'|'while'|'unsure' } for the asked jobs
 * Jobs nobody was asked about start as a labelled guess, so they surface
 * gradually rather than all at once, and say so.
 */
export async function setUpHome(home, answers, todayIso) {
  const got = await loadContent();
  if (!got.ok) return got;
  const state = readLocal();
  const made = jobsForHome(got.data.templates, home).map((t) => {
    const job = cleanJob({ ...t, id: newId(), template_id: t.template_id });
    if (t.template_id === 'h-bins') job.weekdays = Number.isInteger(home.binDay) ? [home.binDay] : [];
    return { job, template: t.template_id };
  });
  const records = [];
  for (const { job, template } of made) {
    if (job.schedule_mode === 'fixed') continue;
    const answer = answers && answers[template];
    records.push(setupRecord(job, answer || 'unsure', todayIso));
  }
  state.home = { ...home };
  state.jobs = [...state.jobs.filter((j) => !j.template_id), ...made.map((m) => m.job)];
  const ids = new Set(state.jobs.map((j) => j.id));
  state.done = [...state.done.filter((d) => ids.has(d.job_id)), ...records];
  state.setupOn = todayIso;
  state.pendingDone = [...state.pendingDone, ...records];
  const where = await mirrorJobs(state, made.map((m) => m.job.id));
  return { ok: true, data: { jobs: state.jobs, done: state.done, where } };
}

// ---- Done, part done, undo ----------------------------------------------------

const RANK = { guess: 0, setup: 1, part: 2, full: 3 };

/**
 * Records a job as done (or part done) on a day. A part then the rest on
 * the same day becomes full; full is never knocked back to part.
 * @returns {{ ok, data: { previous: object|null, where } }} — previous is
 *   what Undo puts back.
 */
export async function markDone(jobId, kind, onIso, by = null) {
  const state = readLocal();
  const previous = state.done.find((d) => d.job_id === jobId && d.on === onIso) || null;
  const finalKind = previous && RANK[previous.kind] > RANK[kind] ? previous.kind : kind;
  const entry = { job_id: jobId, on: onIso, kind: finalKind,
    by: (previous && previous.by) || by || null, at: (previous && previous.at) || new Date().toISOString() };
  state.done = state.done.filter((d) => !(d.job_id === jobId && d.on === onIso)).concat(entry);
  const where = await mirrorDone(state, entry);
  return { ok: true, data: { previous, entry, done: state.done, where } };
}

/** Undo: puts back exactly what was there before (or nothing). */
export async function undoDone(jobId, onIso, previous) {
  const state = readLocal();
  state.done = state.done.filter((d) => !(d.job_id === jobId && d.on === onIso));
  if (previous) state.done.push(previous);
  const entry = previous ? { ...previous } : { job_id: jobId, on: onIso, remove: true };
  const where = await mirrorDone(state, entry);
  return { ok: true, data: { done: state.done, where } };
}

// ---- Jobs ------------------------------------------------------------------

export function validateJob(job) {
  const errors = [];
  if (!job.title || !String(job.title).trim()) errors.push('A job needs a name.');
  if (!(job.minutes >= 1 && job.minutes <= 240)) errors.push('Minutes must be between 1 and 240.');
  if (!(job.interval_days >= 1 && job.interval_days <= 730)) errors.push('How often must be between 1 day and 2 years.');
  for (const [k, st] of (job.steps || []).entries()) {
    if (String(st.text || '').trim().split(/\s+/).length > 20) errors.push(`Step ${k + 1} is over 20 words.`);
  }
  return errors;
}

/** Adds or changes a job. */
export async function saveJob(input) {
  const job = cleanJob({ ...input, id: input.id || newId() });
  const errors = validateJob(job);
  if (errors.length) return { ok: false, error: new Error(errors.join(' ')) };
  const state = readLocal();
  state.jobs = state.jobs.filter((j) => j.id !== job.id).concat(job);
  const where = await mirrorJobs(state, [job.id]);
  return { ok: true, data: { job, where } };
}

/**
 * v2: a job on one date, with its steps ("Put up the Christmas tree":
 * move the furniture, hoover behind it, wipe behind it…).
 * @param input { title, due_on, minutes, room?, tier?, energy?, body_demand?, steps? }
 */
export async function addOneOff(input) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(input.due_on || ''))) return { ok: false, error: new Error('Choose the day it’s for.') };
  return saveJob({ room: 'whole_house', tier: 'comfort', energy: 'steady', body_demand: 'gentle', ...input,
    interval_days: 365, slack_days: 7, schedule_mode: 'rolling', job_kind: 'do' });
}

/** v2: bring a one-off (a seasonal job) forward, or put it back. */
export async function moveOneOff(jobId, dueOn) {
  const state = readLocal();
  const job = state.jobs.find((j) => j.id === jobId);
  if (!job || !job.due_on) return { ok: false, error: new Error('That job is not here.') };
  const previous = job.due_on;
  job.due_on = dueOn;
  const where = await mirrorJobs(state, [jobId]);
  return { ok: true, data: { job, previous, where } };
}

// ---- Time each weekday (v2) -----------------------------------------------
// Minutes for Monday…Sunday, null for "no limit". Kept on the phone: it's
// how much time YOU have, not the household's.
const TIME_KEY = 'home-os-upkeep-week-time';
export function readWeekTime() {
  try {
    const v = JSON.parse(globalThis.localStorage.getItem(TIME_KEY) || 'null');
    return Array.isArray(v) && v.length === 7 ? v.map((x) => (x == null ? null : Math.max(0, Number(x) || 0))) : null;
  } catch { return null; }
}
export function writeWeekTime(times) {
  try {
    if (!times || times.every((x) => x == null)) globalThis.localStorage.removeItem(TIME_KEY);
    else globalThis.localStorage.setItem(TIME_KEY, JSON.stringify(times));
  } catch { /* fine */ }
}

// v4 (13 Dec 2026): about how long a day, asked in setup. Today starts
// from it; the balanced week fills each day to it.
const DAILY_KEY = 'home-os-upkeep-daily';
export const DAILY_CHOICES = [15, 30, 45, 60];
export function readDailyMinutes() {
  try {
    const v = Number(globalThis.localStorage.getItem(DAILY_KEY));
    return DAILY_CHOICES.includes(v) ? v : 30;
  } catch { return 30; }
}
export function writeDailyMinutes(m) {
  try { globalThis.localStorage.setItem(DAILY_KEY, String(m)); } catch { /* fine */ }
}

/** Stops a job coming round without deleting its history. */
export async function archiveJob(jobId, archived = true) {
  const state = readLocal();
  const job = state.jobs.find((j) => j.id === jobId);
  if (!job) return { ok: false, error: new Error('That job is not here.') };
  job.archived = archived;
  const where = await mirrorJobs(state, [jobId]);
  return { ok: true, data: { job, where } };
}

/** A job for a pet: in Pets, or one of the setup's bowls, tray and bed. Pure. */
export function isPetJob(j) {
  return j.room === 'pets' || ['p-bowls', 'p-tray', 'p-bed'].includes(j.template_id) || String(j.template_id || '').startsWith('pet-');
}

/**
 * Jobs that were stopped (a room removed, a pet job unticked, Stop doing this
 * job), by room then name. One-offs
 * whose day has gone are left out: there is nothing to bring back. Pure.
 */
export function stoppedJobs(jobs = [], todayIso = new Date().toISOString().slice(0, 10)) {
  return jobs.filter((j) => j.archived && (!j.due_on || j.due_on >= todayIso))
    .sort((a, b) => String(a.room).localeCompare(String(b.room)) || String(a.title).localeCompare(String(b.title)));
}

/**
 * Adds a seasonal pack's ticked jobs as one-offs on their Saturdays.
 * @param plan  spreadPack() output: [{ iso, items }]
 */
export async function addPackJobs(pack, plan) {
  const state = readLocal();
  const made = [];
  for (const day of plan || []) {
    for (const item of day.items) {
      made.push(cleanJob({ ...item, id: newId(), template_id: `${pack.id}/${item.id}`, due_on: day.iso,
        interval_days: 365, slack_days: 7, schedule_mode: 'rolling', job_kind: item.job_kind || 'do' }));
    }
  }
  state.jobs = state.jobs.concat(made);
  const where = await mirrorJobs(state, made.map((j) => j.id));
  return { ok: true, data: { jobs: made, where } };
}

/** Takes a pack's jobs back off (Undo straight after adding). */
export async function removePackJobs(ids) {
  const state = readLocal();
  for (const j of state.jobs) if (ids.includes(j.id)) j.archived = true;
  const where = await mirrorJobs(state, ids);
  return { ok: true, data: { where } };
}

/** Starts setup again (keeps history of jobs added by hand). */
export function resetSetup() {
  const state = readLocal();
  state.setupOn = null;
  writeLocal(state);
  return { ok: true };
}

// ---- Running low → Shop (Hearth) ---------------------------------------------

/**
 * Puts cleaning supplies on the shopping list by name. An existing food of
 * that name is used; otherwise one is made on the Household shelf, so it
 * lands in the household part of the list.
 * @returns {{ ok, data: { added: string[], notAdded: string[] } }}
 */
export async function addSupplies(names) {
  const wanted = [...new Set((names || []).map((n) => String(n).trim()).filter(Boolean))];
  if (!wanted.length) return { ok: true, data: { added: [], notAdded: [] } };
  const foodsRes = await listFoods();
  const foods = foodsRes && foodsRes.ok ? foodsRes.data : [];
  const added = []; const notAdded = [];
  for (const name of wanted) {
    let food = foods.find((f) => String(f.name).trim().toLowerCase() === name.toLowerCase());
    if (!food) {
      const made = await createFood({ name, category: 'household', source: 'manual' });
      food = made.ok && !made.queued ? made.data : null;
    }
    if (!food || String(food.id).startsWith('pending-')) { notAdded.push(name); continue; }
    const res = await addItem({ food_id: food.id, unit: 'item', source: 'usual' });
    (res.ok ? added : notAdded).push(name);
  }
  return { ok: true, data: { added, notAdded } };
}
