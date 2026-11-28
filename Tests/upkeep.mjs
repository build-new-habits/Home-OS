// Tests/upkeep.mjs — 28 Nov 2026 v1
// Gate 21. Phase 46: Upkeep. The coach's rules, pinned to the cases in
// Docs/Current/prototypes/upkeep-prototype.html. Rules, not AI: the same
// inputs give the same day, every time.

import path from 'node:path';
import { pathToFileURL } from 'node:url';

const REPO = process.env.GATE_REPO || process.cwd();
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
check('no garden, no lawn', !home.some((j) => j.template_id === 't-lawn'));
check('pets: hoovering comes round twice as often', home.find((j) => j.template_id === 't-hoov').interval_days === 3);
check('ids are unique', new Set(home.map((j) => j.id)).size === home.length);
check('"Not sure" records a guess', c.setupRecord(jobs[1], 'unsure', TODAY).kind === 'guess');
check('"A while ago" makes the job ready', c.freshness(jobs[1], [c.setupRecord(jobs[1], 'while', TODAY)], TODAY).value === 1);

if (failures.length) {
  console.log(`FAIL — ${failures.length} of ${checks} checks`);
  for (const f of failures) console.log(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`PASS — ${checks} checks`);
