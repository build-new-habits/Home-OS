// Tests/upkeep.mjs — 28 Nov 2026 v1
// Gate 21. Phase 46: Upkeep. The coach's rules, pinned to the cases in
// Docs/Current/prototypes/upkeep-prototype.html. Rules, not AI: the same
// inputs give the same day, every time.

import path from 'node:path';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const REPO = process.env.GATE_REPO || process.cwd();
globalThis.__HOME_OS_SUPABASE_STUB__ = globalThis.__HOME_OS_SUPABASE_STUB__ || {};
const failures = [];
let checks = 0;
function check(label, ok, detail = '') { checks += 1; if (!ok) failures.push(`${label}${detail ? ` — ${detail}` : ''}`); }

const c = await import(pathToFileURL(path.join(REPO, 'js/lib/choreCoach.js')).href);
const TODAY = '2026-11-28'; // a Saturday

// ---- The prototype's seven jobs. Interval 20 days, so "fresh" = days/20. ----
function job(id, title, o) {
  return { id, title, room: o.room || 'Kitchen', tier: o.tier, minutes: o.minutes, energy: o.energy,
    body_demand: o.body ? 'demanding' : 'gentle', interval_days: 20, slack_days: o.slack ?? 2,
    schedule_mode: 'rolling', job_kind: 'do', quick: o.quick || null };
}
const jobs = [
  job('bath', 'Bathroom clean', { tier: 'hygiene', minutes: 25, energy: 'full', body: true,
    quick: { title: 'Toilet and sink', minutes: 8, energy: 'low', body_demand: 'gentle' } }),
  job('kit', 'Wipe kitchen surfaces and hob', { tier: 'hygiene', minutes: 7, energy: 'low' }),
  job('bed', 'Change the bedding', { tier: 'hygiene', minutes: 20, energy: 'steady', body: true,
    quick: { title: 'Pillowcases only', minutes: 5, energy: 'low', body_demand: 'gentle' } }),
  job('hoov', 'Hoover downstairs', { tier: 'comfort', minutes: 15, energy: 'steady', body: true }),
  job('wash', 'Put a wash on', { tier: 'comfort', minutes: 5, energy: 'low' }),
  job('dust', 'Dust the living room', { tier: 'tidy', minutes: 10, energy: 'low', slack: 3 }),
  job('win', 'Inside windows', { tier: 'tidy', minutes: 30, energy: 'full', body: true })
];
const ago = { bath: 20, kit: 18, bed: 20, hoov: 17, wash: 16, dust: 18, win: 14 };
const done = Object.entries(ago).map(([job_id, days]) => ({ job_id, on: c.addDaysIso(TODAY, -days), kind: 'full' }));
const titles = (p) => p.picked.map((x) => x.title);

// ---- Freshness ------------------------------------------------------------------
check('a job done 18 of 20 days ago is 0.9', Math.abs(c.freshness(jobs[1], done, TODAY).value - 0.9) < 1e-9);
check('nothing known is null, never overdue', c.freshness({ id: 'x', interval_days: 7 }, [], TODAY).value === null);
check('unknown reads "Not known yet"', c.stateLabel(null) === 'Not known yet');
check('labels never say overdue', ['Fresh', 'Fine', 'Due a look', 'Ready when you are'].every((l) => !/overdue|missed/i.test(l)));
const part = [{ job_id: 'kit', on: TODAY, kind: 'part' }];
check('part done today → bar at halfway', c.freshness(jobs[1], part, TODAY).value === 0.5);
check('part done is 3 of 5 segments', c.segments(0.5) === 3);
const guess = [{ job_id: 'kit', on: TODAY, kind: 'guess' }];
const g = c.freshness(jobs[1], guess, TODAY);
check('"Not sure" is a guess', g.guess === true && g.value === 0.6);
const realAfter = [...guess, { job_id: 'kit', on: TODAY, kind: 'full' }];
check('a real completion replaces the guess', c.freshness(jobs[1], realAfter, TODAY).guess === false);

// ---- One day ---------------------------------------------------------------------
const low20 = c.planDay(jobs, done, { todayIso: TODAY, energy: 'low', minutes: 20 });
check('low energy, 20 min → toilet and sink, pillowcases, kitchen surfaces',
  JSON.stringify(titles(low20)) === JSON.stringify(['Toilet and sink', 'Pillowcases only', 'Wipe kitchen surfaces and hob']), titles(low20).join(' / '));
check('low energy, 20 min uses 20 minutes', low20.used === 20, String(low20.used));
check('quick version says why', /quick version/.test(low20.picked[0].reason));

const gentle = c.planDay(jobs, done, { todayIso: TODAY, energy: 'full', minutes: 60, gentle: true });
check('full energy, 60 min, Go gently → five jobs, 35 min', gentle.picked.length === 5 && gentle.used === 35, `${gentle.picked.length} / ${gentle.used}`);
check('Go gently picks nothing demanding', gentle.picked.every((p) => p.version === 'quick' || p.job.body_demand !== 'demanding'));
check('Go gently says it is the gentle version', gentle.picked.some((p) => /gentle version/.test(p.reason)));
const hoover = gentle.waiting.find((w) => w.job.id === 'hoov');
check('the hoover waits for a day your body is up to it', hoover && /body/.test(hoover.reason), hoover && hoover.reason);
const dust = low20.waiting.find((w) => w.job.id === 'dust');
check('a tidy job that can wait gets a calm reason', dust && !/overdue|missed/i.test(dust.reason));

const withDone = c.planDay(jobs, [...done, { job_id: 'kit', on: TODAY, kind: 'full' }], { todayIso: TODAY, energy: 'low', minutes: 20 });
check('a job done today keeps its place on the day', withDone.picked.some((p) => p.job.id === 'kit' && p.done));
check('a day with nothing ready picks nothing', c.planDay(jobs, [], { todayIso: TODAY }).picked.length === 0);
check('same inputs, same day', JSON.stringify(titles(c.planDay(jobs, done, { todayIso: TODAY, energy: 'low', minutes: 20 }))) === JSON.stringify(titles(low20)));

// ---- Fixed jobs ------------------------------------------------------------------
const bins = { id: 'bins', title: 'Bins out', tier: 'hygiene', minutes: 5, energy: 'low', body_demand: 'gentle',
  schedule_mode: 'fixed', weekdays: [6], job_kind: 'do', interval_days: 7, slack_days: 0 };
check('a fixed job is ready on its day', c.freshness(bins, [], '2026-11-29').value === 1);
check('and fresh on other days', c.freshness(bins, [], '2026-11-28').value === 0);

// ---- A week ---------------------------------------------------------------------
const weekJobs = jobs.map((j) => ({ ...j, interval_days: 7 }));
const MON = '2026-11-30';
const weekDone = weekJobs.map((j, k) => ({ job_id: j.id, on: c.addDaysIso(MON, -7 + 1 + k), kind: 'full' }));
const asFalls = c.shapeWeek(weekJobs, weekDone, { weekStartIso: MON, even: false });
const evened = c.shapeWeek(weekJobs, weekDone, { weekStartIso: MON, even: true });
check('evening out keeps every minute', asFalls.total === evened.total, `${asFalls.total} vs ${evened.total}`);
check('evening out never makes the busiest day busier', evened.busiest <= asFalls.busiest);
check('a weekly job comes round once a week', evened.days.flatMap((d) => d.jobs).filter((j) => j.id === 'kit').length === 1);
const lighter = c.shapeWeek(weekJobs, weekDone, { weekStartIso: MON, even: true, lightDays: [0] });
check('Make Monday lighter keeps the week’s total', lighter.total === evened.total);
check('a light day holds only hygiene jobs, within its cap',
  lighter.days[0].jobs.every((j) => j.tier === 'hygiene') && lighter.days[0].minutes <= 15, JSON.stringify(lighter.days[0]));
check('the light day really is lighter', lighter.days[0].minutes < evened.days[0].minutes, `${lighter.days[0].minutes} vs ${evened.days[0].minutes}`);

// ---- Seasons -----------------------------------------------------------------------
const winter = { opens_month: 11, closes_month: 2 };
check('a winter pack opens a month early (October)', c.packOpen(winter, 10));
check('and stays a month after (March)', c.packOpen(winter, 3));
check('but not in June', !c.packOpen(winter, 6));
check('in season in January (wraps the year)', c.packInSeason(winter, 1) && !c.packInSeason(winter, 10));
const sats = c.nextSaturdays(TODAY, 4);
check('next Saturdays from a Saturday start that day', sats[0] === '2026-11-28' && sats[1] === '2026-12-05');
const pack = [
  { title: 'Bleed the radiators', short_label: 'radiators', minutes: 20, energy: 'steady' },
  { title: 'Test smoke and CO alarms', short_label: 'alarms', minutes: 10, energy: 'low' },
  { title: 'Cover the outside tap', short_label: 'outside tap', minutes: 15, energy: 'low' },
  { title: 'Clear gutters and drains', short_label: 'gutters', minutes: 60, energy: 'full' }
];
const spread = c.spreadPack(pack, sats);
check('lighter jobs share a Saturday up to 45 minutes', spread[0].label === 'Radiators, alarms, outside tap', spread[0].label);
check('full-energy jobs go last, if it’s dry', /if it’s dry$/.test(spread[spread.length - 1].label));

// ---- Setup ------------------------------------------------------------------------
const templates = [
  { id: 't-bath', title: 'Clean the bathroom', applies_when: 'per_bathroom', minutes: 25, interval_days: 7, schedule_mode: 'rolling' },
  { id: 't-bed', title: 'Change the bedding', applies_when: 'per_bedroom', minutes: 20, interval_days: 14, schedule_mode: 'rolling' },
  { id: 't-hoov', title: 'Hoover downstairs', applies_when: 'always', minutes: 15, interval_days: 6, schedule_mode: 'rolling' },
  { id: 't-lawn', title: 'Mow the lawn', applies_when: 'garden', minutes: 30, interval_days: 14, schedule_mode: 'rolling' }
];
const home = c.jobsForHome(templates, { bedrooms: 3, bathrooms: 1, garden: false, pets: true, kids: false });
check('one bathroom job per bathroom, three bedding jobs for three bedrooms', home.filter((j) => j.template_id === 't-bed').length === 3 && home.filter((j) => j.template_id === 't-bath').length === 1);
check('bedroom jobs are named by room', home.some((j) => j.title === 'Bedroom 2: change the bedding'));
const fourBeds = c.jobsForHome([{ ...templates[1], tier: 'hygiene', energy: 'low', body_demand: 'gentle', quick: { title: 'Pillowcases only', minutes: 5, energy: 'low', body_demand: 'gentle' } }],
  { bedrooms: 4, bathrooms: 1 });
check('quick versions are named by room too', fourBeds[1].quick.title === 'Bedroom 2: pillowcases only');
const fourReady = fourBeds.map((j) => ({ job_id: j.id, on: c.addDaysIso(TODAY, -30), kind: 'full' }));
check('at most two of the same job in a day', c.planDay(fourBeds, fourReady, { todayIso: TODAY, energy: 'full', minutes: 120 }).picked.length === 2);
check('no garden, no lawn', !home.some((j) => j.template_id === 't-lawn'));
check('pets: hoovering comes round twice as often', home.find((j) => j.template_id === 't-hoov').interval_days === 3);
check('ids are unique', new Set(home.map((j) => j.id)).size === home.length);
check('"Not sure" records a guess', c.setupRecord(jobs[1], 'unsure', TODAY).kind === 'guess');
check('"A while ago" makes the job ready', c.freshness(jobs[1], [c.setupRecord(jobs[1], 'while', TODAY)], TODAY).value === 1);

// ---- Kitchen links (Hearth) -------------------------------------------------------------
{
  const oven = { ...job('oven', 'Clean the oven', { tier: 'comfort', minutes: 45, energy: 'full', body: true,
    quick: { title: 'Wipe the oven door and hob', minutes: 10, energy: 'low', body_demand: 'gentle' } }), template_id: 'k-oven', interval_days: 60 };
  const fridge = { ...job('fridge', 'Wipe out the fridge', { tier: 'hygiene', minutes: 15, energy: 'steady' }), template_id: 'k-fridge', interval_days: 14 };
  const kd = [{ job_id: 'oven', on: c.addDaysIso(TODAY, -10), kind: 'full' }, { job_id: 'fridge', on: c.addDaysIso(TODAY, -8), kind: 'full' }];
  const links = c.kitchenLinks([oven, fridge], kd, { todayIso: TODAY, yesterday: ['Roast chicken', 'Porridge'], shopToday: true });
  check('a roast yesterday puts the oven on today', Boolean(links.boost.oven) && /roast chicken/.test(links.boost.oven));
  check('shop day puts the fridge wipe on today', Boolean(links.boost.fridge));
  check('kitchen links say so in words', links.notes.length === 2);
  const lowDay = c.planDay([oven, fridge], kd, { todayIso: TODAY, energy: 'low', minutes: 20, boost: links.boost });
  check('on a low day the oven link offers the quick wipe, with both reasons', lowDay.picked.some((p) => p.title === 'Wipe the oven door and hob' && p.linked && /roast/.test(p.reason)), JSON.stringify(lowDay.picked.map((p) => p.title)));
  check('porridge leaves the oven alone', !c.kitchenLinks([oven], kd, { todayIso: TODAY, yesterday: ['Porridge'] }).boost.oven);
  const wipedYesterday = [...kd, { job_id: 'oven', on: c.addDaysIso(TODAY, -1), kind: 'full' }];
  check('an oven cleaned since needs no reminder', !c.kitchenLinks([oven], wipedYesterday, { todayIso: TODAY, yesterday: ['Roast chicken'] }).boost.oven);
  const freshFridge = [{ job_id: 'fridge', on: c.addDaysIso(TODAY, -2), kind: 'full' }];
  check('a fridge wiped two days ago is left alone on shop day', !c.kitchenLinks([fridge], freshFridge, { todayIso: TODAY, shopToday: true }).boost.fridge);
  check('no shop day, no fridge link', !c.kitchenLinks([fridge], kd, { todayIso: TODAY, shopToday: false }).boost.fridge);
}

// ---- App-wide: no "overdue" or "missed" in anything a person reads (46b) ----------------------
{
  const dirs = ['js/views', 'js/views/pantry', 'js/views/meals', 'js/components', 'js/data', 'js/lib'];
  const hits = [];
  for (const dir of dirs) {
    let files = [];
    try { files = fs.readdirSync(path.join(REPO, dir)).filter((f) => f.endsWith('.js')); } catch { continue; }
    for (const f of files) {
      const src = fs.readFileSync(path.join(REPO, dir, f), 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .split('\n').map((l) => l.replace(/(^|[^:'"`])\/\/.*$/, '$1')).join('\n');
      for (const m of src.matchAll(/(['"`])((?:\\.|(?!\1)[^\\\n])*)\1/g)) {
        const words = m[2];
        if (/\b(overdue|missed)\b/i.test(words) && /\s/.test(words)) hits.push(`${dir}/${f}: ${words.slice(0, 60)}`);
        else if (/^(overdue|missed)$/i.test(words.trim()) && /^[A-Z]/.test(words.trim())) hits.push(`${dir}/${f}: ${words}`);
      }
    }
  }
  check('no screen says "overdue" or "missed"', hits.length === 0, hits.join(' | '));
}

// ---- Today leads with food at tea time, jobs otherwise (46b) ------------------------------------
{
  // upkeepParts imports the DOM helper, so the one pure function is read from source.
  const src = fs.readFileSync(path.join(REPO, 'js/components/upkeepParts.js'), 'utf8');
  const fn = new Function(`${src.match(/export function cookingHours[\s\S]*?\n}\n/)[0].replace('export ', '')}; return cookingHours;`)();
  const at = (h) => new Date(2026, 10, 28, h, 30);
  check('tea time is 4pm to 8pm', fn(at(16)) && fn(at(19)) && !fn(at(15)) && !fn(at(20)));
}

// ---- Sharing jobs (46b, Hearth) ----------------------------------------------------------------
{
  const shared = jobs.map((j) => (j.id === 'kit' ? { ...j, assignee_member_id: 'sam' } : j.id === 'wash' ? { ...j, assignee_member_id: 'me' } : j));
  const mineDay = c.planDay(shared, done, { todayIso: TODAY, energy: 'low', minutes: 60, member: 'me' });
  check('a job someone else is on is not in my day', !mineDay.picked.some((p) => p.job.id === 'kit') && !mineDay.waiting.some((w) => w.job.id === 'kit'));
  check('my own job and anyone\'s jobs are', mineDay.picked.some((p) => p.job.id === 'wash') && mineDay.picked.some((p) => p.job.id === 'bath'));
  check('with nobody chosen, everyone\'s jobs show', c.planDay(shared, done, { todayIso: TODAY, energy: 'low', minutes: 60 }).picked.some((p) => p.job.id === 'kit'));
}

// ---- Months ------------------------------------------------------------------------
const lawn = { ...jobs[4], id: 'lawn', months: [3, 4, 5, 6, 7, 8, 9, 10] };
check('no mowing in November', !c.planDay([lawn], [{ job_id: 'lawn', on: '2026-11-01', kind: 'full' }], { todayIso: TODAY, energy: 'full', minutes: 60 }).picked.length);
check('mowing comes back in spring', c.planDay([lawn], [{ job_id: 'lawn', on: '2027-04-01', kind: 'full' }], { todayIso: '2027-04-25', energy: 'full', minutes: 60 }).picked.length === 1);

// ---- The shipped content: every step in the house style ------------------------------
const T = JSON.parse(fs.readFileSync(path.join(REPO, 'data/upkeep/templates.json'), 'utf8')).templates;
const P = JSON.parse(fs.readFileSync(path.join(REPO, 'data/upkeep/packs.json'), 'utf8')).packs;
const BANNED = ['simply', 'just', 'obviously', 'quickly', 'easy', 'easily', 'merely', 'overdue', 'missed', 'should'];
const ROOMS = ['kitchen', 'bathroom', 'bedrooms', 'living', 'utility', 'hall', 'outside', 'whole_house'];
const WHEN = ['always', 'per_bedroom', 'per_bathroom', 'garden', 'pets', 'kids'];
function stepsOk(id, steps) {
  check(`${id} has steps`, Array.isArray(steps) && steps.length >= 1 && steps.length <= 8, String(steps && steps.length));
  for (const [k, st] of (steps || []).entries()) {
    const words = String(st.text || '').trim().split(/\s+/).length;
    check(`${id} step ${k + 1} is 20 words or fewer`, words <= 20, `${words}: ${st.text}`);
    check(`${id} step ${k + 1} has a finish signal`, typeof st.done_when === 'string' && st.done_when.length > 2);
    const text = `${st.text} ${st.done_when}`;
    const bad = BANNED.filter((w) => new RegExp(`\\b${w}\\b`, 'i').test(text));
    check(`${id} step ${k + 1} has no shaming words`, bad.length === 0, bad.join(','));
  }
}
function jobOk(id, j) {
  check(`${id} room is real`, ROOMS.includes(j.room), j.room);
  check(`${id} tier is real`, ['hygiene', 'comfort', 'tidy'].includes(j.tier), j.tier);
  check(`${id} energy is real`, ['low', 'steady', 'full'].includes(j.energy), j.energy);
  check(`${id} body is real`, ['gentle', 'demanding'].includes(j.body_demand), j.body_demand);
  check(`${id} minutes 1–240`, j.minutes >= 1 && j.minutes <= 240);
  check(`${id} title has no shaming words`, !BANNED.some((w) => new RegExp(`\\b${w}\\b`, 'i').test(j.title)));
  stepsOk(id, j.steps);
  if (j.quick) {
    check(`${id} quick version is smaller`, j.quick.minutes < j.minutes);
    check(`${id} quick version is gentle and low`, j.quick.body_demand === 'gentle' && j.quick.energy === 'low');
    stepsOk(`${id} (quick)`, j.quick.steps);
  }
}
check('about forty starter jobs', T.length >= 35 && T.length <= 50, String(T.length));
check('template ids are unique', new Set(T.map((t) => t.id)).size === T.length);
for (const t of T) {
  jobOk(t.id, t);
  check(`${t.id} applies_when is real`, WHEN.includes(t.applies_when), t.applies_when);
  check(`${t.id} interval 1–730`, t.interval_days >= 1 && t.interval_days <= 730);
  check(`${t.id} slack 0–30`, t.slack_days >= 0 && t.slack_days <= 30);
}
check('five jobs are asked about in setup', T.filter((t) => t.ask).length === 5, String(T.filter((t) => t.ask).length));
check('every demanding hygiene job has a gentle version', T.filter((t) => t.tier === 'hygiene' && t.body_demand === 'demanding').every((t) => t.quick || t.id === 'b-floor'));
for (const p of P) {
  check(`${p.id} months are real`, p.opens_month >= 1 && p.opens_month <= 12 && p.closes_month >= 1 && p.closes_month <= 12);
  for (const i of p.items) { jobOk(`${p.id}/${i.id}`, i); check(`${i.id} has a short label`, typeof i.short_label === 'string' && i.short_label.length > 1); }
}
const typical = c.jobsForHome(T, { bedrooms: 3, bathrooms: 1, garden: true, pets: false, kids: true });
check('a three-bedroom family home gets 30–50 jobs', typical.length >= 30 && typical.length <= 50, String(typical.length));
const mins = c.weeklyMinutes(typical);
check('and roughly 2–8 hours a week, honestly counted', mins >= 120 && mins <= 480, String(mins));

// ---- The data layer: phone first, before migration 032 ------------------------------
{
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  globalThis.fetch = async (url) => {
    const file = new URL(url).pathname;
    try { const text = fs.readFileSync(file, 'utf8'); return { ok: true, status: 200, json: async () => JSON.parse(text) }; }
    catch { return { ok: false, status: 404, json: async () => ({}) }; }
  };
  const missing = { data: null, error: { code: '42P01', message: 'relation "upkeep_jobs" does not exist' } };
  const builder = () => {
    const b = { select: () => b, gte: () => b, eq: () => b, upsert: () => b, delete: () => b, insert: () => b,
      then: (res) => Promise.resolve(missing).then(res) };
    return b;
  };
  globalThis.__HOME_OS_SUPABASE_STUB__.from = builder;
  const u = await import(pathToFileURL(path.join(REPO, 'js/data/upkeep.js')).href);
  const first = await u.loadUpkeep();
  check('before 032, Upkeep loads from the phone', first.ok && first.data.from === 'phone' && first.data.jobs.length === 0);
  const made = await u.setUpHome({ bedrooms: 2, bathrooms: 1, garden: false, pets: false, kids: false, binDay: 0 },
    { 'b-clean': 'week', 'k-oven': 'while' }, TODAY);
  check('setup makes this home\'s jobs', made.ok && made.data.jobs.length > 20, made.ok ? String(made.data.jobs.length) : String(made.error));
  check('setup keeps them on the phone until 032 runs', made.ok && made.data.where === 'phone');
  const jobsNow = made.data.jobs;
  const bins = jobsNow.find((j) => j.template_id === 'h-bins');
  check('bin day becomes the bins job\'s weekday', bins && JSON.stringify(bins.weekdays) === '[0]');
  const bath = jobsNow.find((j) => j.template_id === 'b-clean');
  const oven = jobsNow.find((j) => j.template_id === 'k-oven');
  const again = await u.loadUpkeep();
  check('the jobs are still there next time', again.data.jobs.length === jobsNow.length);
  check('"This week" for the bathroom reads as fine, not ready', c.freshness(bath, again.data.done, TODAY).value < 0.8);
  check('"A while ago" for the oven reads as ready', c.freshness(oven, again.data.done, TODAY).value === 1);
  const fridge = jobsNow.find((j) => j.template_id === 'k-fridge');
  check('a job nobody was asked about starts as a labelled guess', c.freshness(fridge, again.data.done, TODAY).guess === true);
  const p1 = await u.markDone(oven.id, 'part', TODAY);
  const p2 = await u.markDone(oven.id, 'full', TODAY);
  check('part then the rest on one day becomes full', p2.data.entry.kind === 'full' && p1.data.entry.kind === 'part');
  const p3 = await u.markDone(oven.id, 'part', TODAY);
  check('full is never knocked back to part', p3.data.entry.kind === 'full');
  const sink = jobsNow.find((j) => j.template_id === 'k-sink');
  const before = c.freshness(sink, (await u.loadUpkeep()).data.done, TODAY).value;
  const d = await u.markDone(sink.id, 'full', TODAY);
  await u.undoDone(sink.id, TODAY, d.data.previous);
  check('Undo puts the bar back exactly', c.freshness(sink, (await u.loadUpkeep()).data.done, TODAY).value === before);
  const bad = await u.saveJob({ title: '', minutes: 10, interval_days: 7 });
  check('a job with no name is refused, with a reason', !bad.ok && /name/.test(bad.error.message));
  const added = await u.saveJob({ title: 'Water the plants', room: 'living', tier: 'comfort', minutes: 5, energy: 'low', body_demand: 'gentle', interval_days: 4, slack_days: 2, schedule_mode: 'rolling', steps: [] });
  check('a job added by hand is kept', added.ok && (await u.loadUpkeep()).data.jobs.some((j) => j.title === 'Water the plants'));
  const remade = await u.setUpHome({ bedrooms: 1, bathrooms: 1, garden: false, pets: false, kids: false, binDay: null }, {}, TODAY);
  check('setting up again keeps jobs added by hand', remade.data.jobs.some((j) => j.title === 'Water the plants'));
  const winterPack = P.find((x) => x.id === 'winter-ready');
  const plan = c.spreadPack(winterPack.items, c.nextSaturdays(TODAY, 4));
  const packed = await u.addPackJobs(winterPack, plan);
  check('a pack\'s jobs land on their Saturdays', packed.ok && packed.data.jobs.every((j) => plan.some((p) => p.iso === j.due_on)));
  const firstSat = packed.data.jobs.find((j) => j.due_on === plan[0].iso);
  check('a pack job is ready on its Saturday', c.freshness(firstSat, [], plan[0].iso).value === 1);
  check('and done for good once done', c.freshness(firstSat, [{ job_id: firstSat.id, on: plan[0].iso, kind: 'full' }], c.addDaysIso(plan[0].iso, 30)).value === 0);
}

// ---- These can wait, grouped (29 Nov 2026) ----
{
  const w = (reason, done = false) => ({ job: { title: reason }, reason, done });
  const groups = c.groupWaiting([
    w('Fine for a while yet'), w('Tomorrow, if there’s time'), w('Saved for a fuller day'),
    w('Fine until Saturday'), w('Fine until next week'), w('Saved for a day your body’s up to it'), w('Done today', true)
  ]);
  check('waiting jobs fall into groups in order', groups.map((g) => g.key).join() === 'next,fuller,body,week,later,done');
  check('every job lands in one group', groups.reduce((n, g) => n + g.items.length, 0) === 7);
  check('a job saved for your body has its own group', groups.find((g) => g.key === 'body').items.length === 1);
  check('empty groups are left out', c.groupWaiting([w('Fine until Monday')]).length === 1);
  check('not known yet counts as not for a while', c.waitGroupOf(w('Not known yet. Mark it done next time and the bar starts')) === 'later');
}

// ---- Planning the week (29 Nov 2026) ----
{
  const mk = (i, tier) => ({ id: `p${i}`, title: `Job ${i}`, tier, minutes: 20, interval_days: 7, slack_days: 2 });
  const js = Array.from({ length: 20 }, (_, i) => mk(i, i % 3 ? 'tidy' : 'hygiene'));
  const dn = js.map((j, i) => ({ job_id: j.id, on: `2026-11-${String(24 + (i % 6)).padStart(2, '0')}`, kind: 'full' }));
  const capped = c.shapeWeek(js, dn, { weekStartIso: '2026-11-30', even: true, capacity: [30, 30, 30, 30, 30, 90, 60] });
  const hygieneTotal = js.filter((j) => j.tier === 'hygiene').length;
  const placedHygiene = capped.days.flatMap((d) => d.jobs).filter((j) => j.tier === 'hygiene').length;
  check('hygiene is never moved to next week', placedHygiene === hygieneTotal && capped.later.every((j) => j.tier !== 'hygiene'));
  check('a day without hygiene over it stays inside its time', capped.days.every((d) => d.over === 0 || d.jobs.some((j) => j.tier === 'hygiene')));
  check('what does not fit is listed, with its minutes', capped.later.length > 0 && capped.laterMinutes === capped.later.length * 20);
  const all = c.shapeWeek(js, dn, { weekStartIso: '2026-11-30', even: true });
  check('nothing is lost: placed plus later is the whole week',
    capped.days.reduce((n, d) => n + d.jobs.length, 0) + capped.later.length === all.days.reduce((n, d) => n + d.jobs.length, 0));
  check('no limit set means nothing moves to next week', all.later.length === 0);
  const oven = { id: 'ov', title: 'Clean the oven', minutes: 45, interval_days: 30, month_week: 1, weekdays: [5] };
  const w = c.monthWindow(oven, 2026, 12);
  check('first Saturday of December 2026 is the 5th', w.from === '2026-12-05' && w.to === '2026-12-05');
  check('last week of February runs to the 28th', c.monthWindow({ month_week: 5 }, 2026, 2).to === '2026-02-28');
  check('a monthly job is not ready before its week', c.freshness(oven, [], '2026-12-01').value < 0.8);
  check('and is ready on its day', c.freshness(oven, [], '2026-12-05').value === 1);
  check('done this month, it waits for next month', c.freshness(oven, [{ job_id: 'ov', on: '2026-12-05', kind: 'full' }], '2026-12-20').value === 0);
  check('the week shows it on its Saturday', c.shapeWeek([oven], [], { weekStartIso: '2026-11-30' }).days[5].jobs.length === 1);
  const soon = c.seasonSoon([{ id: 'winter-ready', title: 'Ready for winter', opens_month: 12 }], [], '2026-11-26');
  check('a season five days away is flagged', soon && soon.days === 5 && soon.startsOn === '2026-12-01');
  check('a season planned already is not flagged', !c.seasonSoon([{ id: 'winter-ready', opens_month: 12 }],
    [{ template_id: 'winter-ready/x', due_on: '2026-12-05' }], '2026-11-26'));
  check('a season a month away is not flagged yet', !c.seasonSoon([{ id: 'a', opens_month: 1 }], [], '2026-11-26'));
}

// ---- 13 Dec 2026: the coach follows a balanced week ----
{
  const home = { bedrooms: 3, bathrooms: 1, garden: true, pets: false, kids: false };
  const jobs = c.jobsForHome(T, home).map((t) => ({ ...t, id: t.id }));
  const start = '2026-12-14';
  // Everyone answered "Not sure": spread guesses, then a fortnight followed
  // day by day, doing whatever Today offers on a normal day at 30 minutes.
  let done = jobs.filter((j) => j.schedule_mode !== 'fixed').map((j) => c.setupRecord(j, 'unsure', start));
  const offs = new Set(done.map((d) => d.on));
  check('"Not sure" guesses are spread, not all on one day', offs.size >= 3);
  const firstDay = c.planToday(jobs, done, { todayIso: start, daily: 45, minutes: 45, coach: true });
  check('day one has real jobs to do', firstDay.picked.length >= 2);
  const seen = new Set(); let biggest = 0;
  for (let k = 0; k < 28; k += 1) {
    const day = c.addDaysIso(start, k);
    const p = c.planToday(jobs, done, { todayIso: day, daily: 45, minutes: 45 });
    biggest = Math.max(biggest, p.used);
    for (const x of p.picked) { seen.add(x.job.template_id); done = done.concat({ job_id: x.job.id, on: day, kind: x.version === 'quick' ? 'part' : 'full' }); }
  }
  for (const t of ['l-hoover', 'b-clean', 'bed-bedding', 'bed-dust', 'k-floor', 'h-stairs', 'bed-hoover']) check(`four normal weeks at 45 minutes include ${t}`, seen.has(t));
  check('no day over the daily time on a normal day', biggest <= 45);
  check('Low and 15 minutes make the day smaller', c.planToday(jobs, done, { todayIso: '2027-01-11', energy: 'low', daily: 45, minutes: 15 }).used <= 15);
  const shared = c.jobsForHome(T, { homeType: 'shared', bedrooms: 1, bathrooms: 1 });
  check('a shared house says "Your room"', shared.some((j) => j.title.startsWith('Your room: ')) && !shared.some((j) => j.template_id === 'h-stairs'));
  // Free: no coach, jobs when due, a calm note about a heavy day.
  const free = c.planToday(jobs, jobs.filter((j) => j.schedule_mode !== 'fixed').map((j) => c.setupRecord(j, 'unsure', start)), { todayIso: start, daily: 30, minutes: 30, coach: false });
  check('Free: today still has jobs when due', free.picked.length >= 1);
  check('Free: the heavy-day note never points at today', !free.heavy || free.heavy.iso !== start);
  const home3 = { homeType: 'shared', sharers: 3, names: ['Sam', 'Alex'] };
  const three = c.jobsForHome(T, { ...home3, bedrooms: 1, bathrooms: 1 });
  const rooms = [...new Set(three.map((j) => j.room))];
  const rota = c.rotaFor(home3, rooms, '2026-12-14', 3);
  check('the rota names everyone', ['You', 'Sam', 'Alex'].every((p) => Object.values(rota[0].rooms).includes(p)));
  check('your room is never on the rota', !('bedrooms' in rota[0].rooms));
  check('rooms move round each week', rota[0].rooms.kitchen !== rota[1].rooms.kitchen);
  check('everyone gets the kitchen in three weeks', new Set(rota.map((w) => w.rooms.kitchen)).size === 3);
  check('the same week gives the same rota any day of it', JSON.stringify(c.rotaFor(home3, rooms, '2026-12-17', 1)[0].rooms) === JSON.stringify(rota[0].rooms));
  check('no names given: Housemate 2 and 3', c.rotaPeople({ sharers: 3 }).join() === 'You,Housemate 2,Housemate 3');
  check('the bathroom is little and often', T.find((t) => t.id === 'b-clean').interval_days === 3);
}

if (failures.length) {
  console.log(`FAIL — ${failures.length} of ${checks} checks`);
  for (const f of failures) console.log(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`PASS — ${checks} checks`);
