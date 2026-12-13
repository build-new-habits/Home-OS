// Tests/upkeepFlow.mjs — 3 Dec 2026 v3
// v3: the clock is fixed at Monday 7 Dec 2026, 09:00. Since the Week page
// opens on this week (1 Dec), from Thursday on Monday is already past and
// "Make Monday lighter" has nothing to move, so the gate failed Thu–Sun and
// passed Mon–Wed. Every check is unchanged; only the day it runs on is fixed.
// v2: how often (ranges, set days, Undo), Change on pet jobs, Jobs you’ve stopped.
// Gate 22. Phase 46: Upkeep, walked end to end through the real views in
// jsdom, the way it's used on a phone, before migration 032 has run:
// set up the home → Today on a low day → Do it with me → stop partway →
// Undo → Already done → Did something else → Take today off → the week
// evened out and a lighter Monday → a room → a job added → a seasonal pack.
// The render and snapshot gates only see empty states; this sees the flow.

import { JSDOM } from 'jsdom';
import path from 'node:path';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

// v3: a fixed Monday, so the result does not depend on the day the gate runs.
{
  const RealDate = Date;
  const FIXED = new RealDate(2026, 11, 7, 9, 0, 0).getTime();
  class FixedDate extends RealDate {
    constructor(...a) { if (a.length === 0) super(FIXED); else super(...a); }
    static now() { return FIXED; }
  }
  globalThis.Date = FixedDate;
}

const REPO = process.env.GATE_REPO || process.cwd();
const failures = [];
let checks = 0;
function check(label, ok, detail = '') { checks += 1; if (!ok) failures.push(`${label}${detail ? ` — ${detail}` : ''}`); }

const dom = new JSDOM('<!doctype html><html><body><main id="app-main"></main></body></html>', {
  url: 'https://example.github.io/Home-OS/#/upkeep', pretendToBeVisual: true
});
const { window } = dom;
global.window = window;
global.document = window.document;
Object.defineProperty(global, 'navigator', { value: window.navigator, configurable: true, writable: true });
for (const k of ['HTMLElement', 'Node', 'CustomEvent', 'Event', 'URLSearchParams', 'AbortController']) global[k] = window[k];
global.requestAnimationFrame = (fn) => setTimeout(fn, 0);
global.indexedDB = undefined;
window.matchMedia = window.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
const mem = new Map();
global.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
global.fetch = async (url) => {
  const file = new URL(url).pathname;
  try { const t = fs.readFileSync(file, 'utf8'); return { ok: true, status: 200, json: async () => JSON.parse(t) }; }
  catch { return { ok: false, status: 404, json: async () => ({}) }; }
};

// Before 032: every Upkeep table is missing. Everything else answers empty.
const missing = { data: null, error: { code: '42P01', message: 'relation does not exist' } };
const writes = [];
function builder(table) {
  const b = {};
  for (const m of ['select', 'insert', 'update', 'delete', 'upsert', 'eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'order', 'limit', 'range', 'in', 'is', 'not', 'or', 'match', 'filter']) {
    b[m] = (...a) => { if (['insert', 'upsert', 'update', 'delete'].includes(m)) writes.push({ table, m, a }); return b; };
  }
  b.single = () => b; b.maybeSingle = () => b;
  b.then = (res) => Promise.resolve(table.startsWith('upkeep_') ? missing : { data: [], error: null }).then(res);
  return b;
}
globalThis.__HOME_OS_SUPABASE_STUB__ = { from: builder, auth: { getSession: async () => ({ data: { session: null }, error: null }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } };

const imp = (p) => import(pathToFileURL(path.join(REPO, p)).href);
const hearth = await imp('js/data/hearth.js');
hearth.setHearthForTests(true);
const coach = await imp('js/lib/choreCoach.js');
const parts = await imp('js/components/upkeepParts.js');
const TODAY = parts.isoToday();

const mount = document.getElementById('app-main');
let cleanup = null;
const settle = (ms = 30) => new Promise((r) => setTimeout(r, ms));
async function open(hash, file) {
  if (typeof cleanup === 'function') cleanup();
  mount.replaceChildren();
  window.location.hash = hash;
  const mod = await imp(`js/views/${file}`);
  cleanup = mod.render(mount, {});
  await settle();
  if (axe) {
    const r = await axe.run(mount, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
    for (const v of r.violations) axeFound.push(`${hash}: ${v.id} (${v.nodes.length}) ${v.nodes[0].html.slice(0, 120)}`);
  }
}
// Optional, by hand: UPKEEP_AXE=1 also runs axe-core on every screen, with
// real data in it (axe-core isn't part of the harness, so it's not a gate).
let axe = null; const axeFound = [];
if (process.env.UPKEEP_AXE) {
  try {
    const src = fs.readFileSync(path.join(REPO, 'node_modules/axe-core/axe.min.js'), 'utf8');
    window.eval(src); axe = window.axe;
  } catch (e) { console.log('axe-core not installed; skipping'); }
}
const $ = (sel) => mount.querySelector(sel);
const $$ = (sel) => [...mount.querySelectorAll(sel)];
const byText = (sel, re) => $$(sel).find((n) => re.test(n.textContent));
const text = () => mount.textContent;
const toastText = () => [...document.querySelectorAll('.toast')].map((t) => t.textContent).join(' | ');

// ---- First visit: nothing yet ------------------------------------------------
await open('#/upkeep', 'upkeep.js');
check('first visit offers the one-minute setup', /Set up your home in a minute/.test(text()));
check('and a way to add jobs by hand', !!byText('a', /Add jobs myself/));

// ---- Setup, step 1 ----------------------------------------------------------
await open('#/upkeep-setup', 'upkeepSetup.js');
check('setup counts the jobs and the time, live', /That’s \d+ jobs, about /.test(text()), $('.upkeep-total') && $('.upkeep-total').textContent);
const before = $('.upkeep-total').textContent;
document.querySelector('button[aria-label="One more: bedrooms"]').click();
await settle();
check('one more bedroom changes the count', $('.upkeep-total').textContent !== before);
const pets = document.getElementById('upkeep-flag-pets');
pets.click(); await settle();
check('the pets switch says it is on', pets.getAttribute('aria-checked') === 'true');
const bin = document.getElementById('upkeep-bin-day');
bin.value = '1'; bin.dispatchEvent(new window.Event('change')); // Tuesday collection
check('every control on step 1 has a name', $$('button, select, output').every((n) => (n.getAttribute('aria-label') || n.getAttribute('aria-labelledby') || n.id && mount.querySelector(`label[for="${n.id}"]`) || n.textContent.trim())));

// ---- Setup, step 2 ----------------------------------------------------------
await open('#/upkeep-last', 'upkeepLast.js');
const groups = $$('fieldset.upkeep-last-q');
check('five "When did you last…?" questions', groups.length === 5, String(groups.length));
check('each is a real radio group with a legend', groups.every((g) => g.querySelector('legend') && g.querySelectorAll('input[type=radio]').length === 3));
const pick = (title, value) => {
  const g = groups.find((x) => x.querySelector('legend').textContent === title);
  const input = g.querySelector(`input[value="${value}"]`); input.checked = true; input.dispatchEvent(new window.Event('change'));
};
pick('Clean the bathroom', 'while');
pick('Change the bedding', 'while');
pick('Clean the oven', 'week');
document.querySelector('.action-bar button').click();
await settle(80);
check('setting up goes to Today', window.location.hash === '#/upkeep');
check('and says how many jobs', /Your \d+ jobs are set up\./.test(toastText()), toastText());

// ---- Today on a low day -------------------------------------------------------
await open('#/upkeep', 'upkeep.js');
check('Today asks how the day feels, in two chip rows', !!$('[role=group][aria-label="Today feels"]') && !!$('[role=group][aria-label="Minutes"]'));
const energyLow = byText('.upkeep-chips button', /^Low$/);
check('nothing is chosen for today until you choose (13 Dec 2026)', $$('[aria-label="Today feels"] button').every((b) => b.getAttribute('aria-pressed') === 'false'));
check('a normal day plans the full bathroom clean, little and often', $$('.upkeep-job h3').some((h) => h.textContent === 'Clean the bathroom'), $$('.upkeep-job h3').map((h) => h.textContent).join(' / '));
energyLow.click(); await settle();
byText('.upkeep-chips button', /^15$/).click(); await settle();
const picked = $$('.upkeep-job h3').map((h) => h.textContent);
check('a low 15 minutes picks the quick bathroom, not the full clean', picked.includes('Toilet and sink') && !picked.includes('Clean the bathroom'), picked.join(' / '));
check('the plan fits in 15 minutes', /· (\d+) min/.test(text()) && Number(text().match(/jobs? · (\d+) min/)[1]) <= 15);
check('every picked job says its room', $$('.upkeep-job').every((c) => c.querySelector('p') && c.querySelector('p').textContent.length > 2));
check('no generic why-line repeated down the list', !/Hygiene first: this one keeps/.test(text()));
check('These can wait starts folded', !!$('.upkeep-wait-all') && !$('.upkeep-wait-all').open && $$('.upkeep-wait-fold').every((f) => !f.open));
check('every bar has words for screen readers', $$('.upkeep-bar').every((b) => /of 5$/.test(b.getAttribute('aria-label'))));
check('nothing says overdue or missed', !/overdue|missed/i.test(text()));
const startLink = document.querySelector('.action-bar a');
check('Start sits at the top, before the jobs', !!startLink && !!document.querySelector('.upkeep-tickbtn, .upkeep-job') && (startLink.compareDocumentPosition(document.querySelector('.upkeep-tickbtn, .upkeep-job')) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0);
check('the one primary action starts the first job', /^Start with toilet and sink/.test(startLink.textContent) && /upkeep-guide\?job=/.test(startLink.getAttribute('href')), startLink.textContent);

// Go gently on my body (under •••)
const inDoc = (sel, re) => [...document.querySelectorAll(sel)].find((n) => re.test(n.textContent));
const fromMore = async (re) => { $('.page-head-more').click(); await settle(); inDoc('.plan-home-action', re).click(); await settle(30); };
await fromMore(/^Go gently on my body$/);
check('Go gently switches on, and says so', /Going gently/.test($('.upkeep-head-chips').textContent));
byText('.upkeep-chips button', /^Good$/).click(); await settle();
byText('.upkeep-chips button', /^60$/).click(); await settle();
const store = JSON.parse(mem.get('home-os-upkeep'));
const gentleTitles = $$('.upkeep-job h3').map((h) => h.textContent);
const demanding = store.jobs.filter((j) => j.body_demand === 'demanding').map((j) => j.title);
check('Go gently picks nothing that kneels, lifts or climbs', !gentleTitles.some((t) => demanding.includes(t)), gentleTitles.join(' / '));
check('a demanding job waits for a day your body is up to it', /For a day your body’s up to it/.test(text()));
check('energy, time and Go gently are never stored', !/gentle|energy/.test(mem.get('home-os-upkeep').replace(/"body_demand":"[a-z]+"|"energy":"[a-z]+"|"quick":\{[^}]*\}/g, '')));
await fromMore(/^Go gently: on/);
byText('.upkeep-chips button', /^Low$/).click(); await settle();
byText('.upkeep-chips button', /^15$/).click(); await settle();

// ---- Do it with me, stop partway, undo ------------------------------------------
const bathJob = store.jobs.find((j) => j.template_id === 'b-clean');
await open(`#/upkeep-guide?job=${bathJob.id}&v=quick`, 'upkeepGuide.js');
check('Do it with me shows one step', /Step 1 of 5/.test(text()) && !!$('.cook-instruction'));
check('with what done looks like', /Done when/.test(text()));
check('Back is off on step 1', byText('button', /^Back a step$/).disabled);
byText('button', /^Next step$/).click(); await settle();
byText('button', /^Next step$/).click(); await settle();
check('Next moves on a step', /Step 3 of 5/.test(text()));
byText('button', /^Stop here$/).click(); await settle(60);
check('stopping partway still counts', /Part done, and that still counts: 2 of 5 steps/.test(text()), text().slice(0, 200));
check('with a Part done stamp', /Part done/i.test($('.stamp') && $('.stamp').textContent));
let done = JSON.parse(mem.get('home-os-upkeep')).done.filter((d) => d.job_id === bathJob.id && d.on === TODAY);
check('it is recorded as part', done.length === 1 && done[0].kind === 'part');
check('the bar is back to halfway', coach.freshness(bathJob, JSON.parse(mem.get('home-os-upkeep')).done, TODAY).value === 0.5);
check('Running low offers the job\'s supplies', /Running low on anything\?/.test(text()) && !!byText('button', /^Toilet cleaner$/));
byText('button', /^That wasn’t right: undo$/).click(); await settle(60);
done = JSON.parse(mem.get('home-os-upkeep')).done.filter((d) => d.job_id === bathJob.id && d.on === TODAY);
check('Undo takes the part done away again', done.length === 0);

// Stop on step 1 records nothing
await open(`#/upkeep-guide?job=${bathJob.id}&v=quick`, 'upkeepGuide.js');
byText('button', /^Stop here$/).click(); await settle(40);
check('stopping on step 1 records nothing', !JSON.parse(mem.get('home-os-upkeep')).done.some((d) => d.job_id === bathJob.id && d.on === TODAY));

// Finish the whole thing
await open(`#/upkeep-guide?job=${bathJob.id}&v=quick`, 'upkeepGuide.js');
for (let k = 0; k < 4; k += 1) { byText('button', /^Next step$/).click(); await settle(5); }
check('the last step says Finish', !!byText('button', /^Finish$/));
byText('button', /^Finish$/).click(); await settle(60);
check('finishing stamps it complete', /Complete/i.test($('.stamp').textContent) && /The bar is back to Fresh/.test(text()));

// ---- Back on Today: the done job keeps its place ------------------------------------
await open('#/upkeep', 'upkeep.js');
const doneCard = $$('.upkeep-job').find((c) => c.querySelector('h3').textContent === 'Toilet and sink');
check('a job done today stays on the day, stamped', doneCard && doneCard.classList.contains('is-complete'));
check('and the primary action moves to the next job', !/toilet and sink/i.test(document.querySelector('.action-bar a').textContent));

// Mark done + Undo
const markBtn = $$('.upkeep-job .btn-done').find((b) => !b.disabled);
const markTitle = markBtn.closest('.upkeep-job').querySelector('h3').textContent;
markBtn.click(); await settle(40);
check('Mark done says so, with Undo', new RegExp(`Done: ${markTitle}`).test(toastText()) && !!document.querySelector('.toast button'));
const undoBtn = [...document.querySelectorAll('.toast button')].find((b) => /Undo/.test(b.textContent));
undoBtn.click(); await settle(60);
const markJob = JSON.parse(mem.get('home-os-upkeep')).jobs.find((j) => j.title === markTitle || (j.quick && j.quick.title === markTitle));
check('Undo puts it back', !JSON.parse(mem.get('home-os-upkeep')).done.some((d) => d.job_id === markJob.id && d.on === TODAY && d.kind === 'full'));

// Already done from These can wait
const already = $$('.upkeep-list-row button').find((b) => /^Already done$/.test(b.textContent));
check('waiting jobs offer Already done', !!already);
const alreadyName = already.getAttribute('aria-label');
already.click(); await settle(40);
check('Already done names the job for screen readers', /^Already done: /.test(alreadyName));

// Take today off
await fromMore(/^Take today off$/);
check('Take today off clears the day, calmly', /Today’s off/.test(text()) && /Nothing piles up/.test(text()));
byText('button', /^Bring today back$/).click(); await settle();
check('and the day comes back', !!$('[role=group][aria-label="Today feels"]'));

// ---- Did something else ---------------------------------------------------------------
await open('#/upkeep-log', 'upkeepLog.js');
check('Did something else lists jobs by room', $$('h2').length >= 4 && $$('.upkeep-list-row button').length > 10);
const logBtn = $$('.upkeep-list-row button')[0];
const logName = logBtn.getAttribute('aria-label').replace('Count as done: ', '');
logBtn.click(); await settle(40);
check('a logged job reads Done today', byText('.upkeep-list-row', new RegExp(`${logName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}Done today`)) !== undefined);

// ---- The week ----------------------------------------------------------------------
await open('#/upkeep-week', 'upkeepWeek.js');
check('the week shows seven days', $$('.upkeep-day').length === 7);
check('each day folds (details with a summary)', $$('.upkeep-day').every((d) => d.tagName === 'DETAILS' && d.querySelector(':scope > summary')));
check('today is marked, once', $$('.upkeep-day.is-today').length === 1 && /Today/.test($$('.upkeep-day.is-today')[0].querySelector('summary').textContent));
const evenTotal = $$('.upkeep-day-mins').reduce((s, n) => s + Number((n.textContent.match(/\d+/) || [0])[0]), 0);
byText('button', /^As they come$/).click(); await settle();
const fallTotal = $$('.upkeep-day-mins').reduce((s, n) => s + Number((n.textContent.match(/\d+/) || [0])[0]), 0);
check('spread out never adds minutes (what does not fit waits, listed)', evenTotal <= fallTotal, `${evenTotal} vs ${fallTotal}`);
byText('button', /^Spread out$/).click(); await settle();
const monBefore = Number(($$('.upkeep-day-mins')[0].textContent.match(/\d+/) || [0])[0]);
byText('button', /^Make Monday lighter$/).click(); await settle();
const monAfter = Number(($$('.upkeep-day-mins')[0].textContent.match(/\d+/) || [0])[0]);
const lightTotal = $$('.upkeep-day-mins').reduce((s, n) => s + Number((n.textContent.match(/\d+/) || [0])[0]), 0);
check('Make Monday lighter makes Monday lighter', monAfter < monBefore, `${monBefore} → ${monAfter}`);
const monJobs = [...$$('.upkeep-day')[0].querySelectorAll('.list-pill-name')].map((n) => n.textContent);
const allJobs = JSON.parse(mem.get('home-os-upkeep')).jobs;
check('a light day keeps only the hygiene basics, or jobs that can\'t move', monJobs.every((t) => { const j = allJobs.find((x) => x.title === t); return j && (j.tier === 'hygiene' || j.interval_days <= 3); }), monJobs.join(' / '));
check('and says it is a light day', /light day/.test($$('.upkeep-day')[0].textContent));
check('and keeps the week\'s total', lightTotal === evenTotal, `${lightTotal} vs ${evenTotal}`);
byText('button', /^Back to normal on Monday$/).click(); await settle();

// ---- Moving a chore: the planning model in Upkeep ----------------------------------
const coach2 = await imp('js/lib/choreCoach.js');
const firstDay = $$('.upkeep-day').find((d) => d.querySelector('.list-pill'));
const pillA = firstDay.querySelector('.list-pill');
const movedTitle = pillA.querySelector('.list-pill-name').textContent;
check('each chore is a toggle you can choose', pillA.getAttribute('aria-pressed') === 'false');
pillA.click(); await settle();
check('chosen: tick, and Move / Next week appear', byText('.list-pill', new RegExp(movedTitle)).getAttribute('aria-pressed') === 'true' && !document.querySelector('.list-actions').hidden);
byText('.list-actions button', /^Next week$/).click(); await settle(60);
check('moved on a week: off its day, in The week after', !byText('.upkeep-day .list-pill-name', new RegExp(`^${movedTitle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`)) || /\(moved\)/.test(text()), text().slice(0, 80));
check('said, with Undo', /Moved on a week/.test(toastText()));
const movedJobs = JSON.parse(mem.get('home-os-upkeep-moves')).moves;
check('the move is kept (on the phone before 039)', Object.keys(movedJobs).length >= 1);
// planDay follows: moved away is waiting with words; moved onto today is in.
const jobX = { id: 'jx', title: 'Hoover', minutes: 10, tier: 'comfort', energy: 'low', body_demand: 'gentle', interval_days: 7, slack_days: 2, schedule_mode: 'rolling', months: [], weekdays: [] };
const doneX = [{ job_id: 'jx', on: '2026-11-20', kind: 'full' }];
const away = coach2.planDay([jobX], doneX, { todayIso: '2026-11-30', energy: 'full', minutes: 60, moved: { jx: { from: '2026-11-30', to: '2026-12-03', words: 'Moved to Thu 3 Dec' } } });
check('moved away from today: waiting, in words', !away.picked.length && away.waiting[0].reason === 'Moved to Thu 3 Dec');
const onto = coach2.planDay([jobX], [{ job_id: 'jx', on: '2026-11-29', kind: 'full' }], { todayIso: '2026-12-03', energy: 'full', minutes: 60, moved: { jx: { from: '2026-12-05', to: '2026-12-03' } } });
check('moved onto today: in today\'s plan, though not due', onto.picked.length === 1 && /You put this on today/.test(onto.picked[0].reason));
const shapedX = { days: Array.from({ length: 7 }, (_, k) => ({ index: k, iso: coach2.addDaysIso('2026-11-30', k), minutes: k === 1 ? 10 : 0, cap: null, jobs: k === 1 ? [jobX] : [] })), later: [] };
const appliedX = coach2.applyMoves(shapedX, { jx: { from: '2026-12-01', to: '2026-12-04' } }, '2026-11-30');
check('a week with a move: off Tuesday, on Friday, minutes follow', !appliedX.days[1].jobs.length && appliedX.days[4].jobs[0].moved && appliedX.days[4].minutes === 10 && appliedX.days[1].minutes === 0);

// ---- Rooms, a room, a job ------------------------------------------------------------
await open('#/upkeep-rooms', 'upkeepRooms.js');
const roomLinks = $$('a.upkeep-room-link');
check('Rooms shows each room as a card that opens a page', roomLinks.length >= 6 && roomLinks.every((a) => /upkeep-room\?room=/.test(a.getAttribute('href'))));
check('room icons are decorative, names are text', $$('.upkeep-room-icon').every((i) => i.getAttribute('aria-hidden') === 'true'));
check('guesses are said in words', /is a guess|are guesses/.test(text()));
await open('#/upkeep-room?room=kitchen', 'upkeepRoom.js');
check('a room lists its jobs, each one row that opens its choices', $$('.upkeep-job button.upkeep-room-job').length >= 5 && $$('.upkeep-job button.upkeep-room-job').every((b) => /Change pace or job$/.test(b.getAttribute('aria-label')) && b.querySelector('.row-pace')));
// ---- 30 Nov 2026: how clean is fine, and how often --------------------------------
{
  const R = await imp('js/data/upkeepRooms.js');
  check('a room says how clean is fine, Just right to start', byText('.upkeep-standard-opt', /^Just right$/).getAttribute('aria-pressed') === 'true');
  byText('.upkeep-standard-opt', /^Lived-in$/).click(); await settle(30);
  check('Lived-in is kept for the room', R.readStandards().kitchen === 'lived' && byText('.upkeep-standard-opt', /^Lived-in$/).getAttribute('aria-pressed') === 'true');
  check('Lived-in spaces a job out', R.applyStandards([{ room: 'kitchen', tier: 'comfort', interval_days: 14 }], { kitchen: 'lived' })[0].interval_days === 21);
  check('but cleaning that keeps you healthy never gets less often', R.applyStandards([{ room: 'kitchen', tier: 'hygiene', interval_days: 2 }], { kitchen: 'lived' })[0].interval_days === 2);
  check('Spotless brings a job closer', R.applyStandards([{ room: 'kitchen', tier: 'hygiene', interval_days: 8 }], { kitchen: 'spotless' })[0].interval_days === 6);
  byText('.upkeep-standard-opt', /^Just right$/).click(); await settle(30);
  const firstJob = $('.upkeep-room-job');
  const jobTitle = firstJob.querySelector('.row-title').textContent;
  firstJob.click(); await settle(40);
  check('tapping a job opens its choices', !!document.querySelector('.sheet') && /How often/.test(document.querySelector('.sheet').textContent) && /Move to another day/.test(document.querySelector('.sheet').textContent));
  const monthly = [...document.querySelectorAll('.sheet .chip-toggle')].find((b) => b.textContent === 'Every month');
  monthly.click(); await settle(60);
  const saved = JSON.parse(mem.get('home-os-upkeep')).jobs.find((j) => j.title === jobTitle);
  check('How often is one tap, kept for good', saved && saved.interval_days === 30, saved && saved.interval_days);
  // 1 Dec 2026 (Graeme: "maybe 5-7 days or every 3-5 days or every week (then choose which day)").
  [...document.querySelectorAll('.sheet .chip-toggle')].find((b) => b.textContent === 'Every 5–7 days').click(); await settle(60);
  const ranged = JSON.parse(mem.get('home-os-upkeep')).jobs.find((j) => j.title === jobTitle);
  check('a range: soonest 5, latest 7, the coach may slip it 2', ranged.interval_days === 5 && ranged.max_days === 7 && ranged.slack_days === 2 && ranged.schedule_mode === 'rolling', JSON.stringify(ranged));
  check('a change says what it is, with Undo', /every 5–7 days from now on/.test(toastText()) && [...document.querySelectorAll('.toast button')].some((b) => /Undo/.test(b.textContent)), toastText());
  [...document.querySelectorAll('.sheet .upkeep-standard-opt')].find((b) => b.textContent === 'On set days').click(); await settle(30);
  check('set days asks for a day before saving anything', /Pick at least one day/.test(document.querySelector('.sheet').textContent)
    && JSON.parse(mem.get('home-os-upkeep')).jobs.find((j) => j.title === jobTitle).schedule_mode === 'rolling');
  [...document.querySelectorAll('.sheet .upkeep-pace-days .chip-toggle')].find((b) => b.getAttribute('aria-label') === 'Saturday').click(); await settle(60);
  const sat = JSON.parse(mem.get('home-os-upkeep')).jobs.find((j) => j.title === jobTitle);
  check('every week, on Saturday', sat.schedule_mode === 'fixed' && JSON.stringify(sat.weekdays) === '[5]' && sat.max_days == null, JSON.stringify(sat));
  [...document.querySelectorAll('.toast')].filter((t) => /every saturday/i.test(t.textContent)).pop().querySelector('button').click(); await settle(80);
  const back = JSON.parse(mem.get('home-os-upkeep')).jobs.find((j) => j.title === jobTitle);
  check('Undo puts the range back', back.schedule_mode === 'rolling' && back.interval_days === 5 && back.max_days === 7, JSON.stringify(back));
  const R2 = await imp('js/data/upkeepRooms.js');
  check('pace in words', R2.everyWords({ interval_days: 3, max_days: 5 }) === 'Every 3–5 days' && R2.everyWords({ interval_days: 7, max_days: 14 }) === 'Every 1–2 weeks'
    && R2.everyWords({ schedule_mode: 'fixed', weekdays: [5] }) === 'Every Saturday' && R2.everyWords({ schedule_mode: 'fixed', weekdays: [0, 3] }) === 'Every Mon and Thu');
  check('a room’s standard scales the whole range', R2.applyStandards([{ room: 'kitchen', tier: 'comfort', interval_days: 4, max_days: 6 }], { kitchen: 'lived' })[0].max_days === 9);
  const closeBtn = document.querySelector('.sheet .sheet-close'); if (closeBtn) closeBtn.click(); await settle();
  // You choose, Upkeep fills the rest.
  const C = await imp('js/lib/choreCoach.js');
  const day = C.planDay([
    { id: 'a', title: 'Big one', room: 'living', tier: 'comfort', minutes: 45, energy: 'low', body_demand: 'gentle', interval_days: 30 },
    { id: 'b', title: 'Quick wipe', room: 'kitchen', tier: 'hygiene', minutes: 5, energy: 'low', body_demand: 'gentle', interval_days: 1 }
  ], [{ job_id: 'a', on: TODAY, kind: 'setup' }, { job_id: 'b', on: C.addDaysIso(TODAY, -3), kind: 'full' }], { todayIso: TODAY, minutes: 20, moved: { a: { from: C.addDaysIso(TODAY, -1), to: TODAY } } });
  check('a job you choose comes first and stays, even past your minutes', day.picked[0] && day.picked[0].job.id === 'a' && day.picked[0].chosen === true);
  check('and Upkeep still fills what it can', day.picked.some((p) => p.job.id === 'b') || day.used >= 45, JSON.stringify(day.picked.map((p) => p.job.id)));
}
// ---- 1 Dec 2026: your rooms, your pets, times of year ---------------------------
{
  const H = await imp('js/data/homeRooms.js');
  const inDoc2 = (sel, re) => [...document.querySelectorAll(sel)].find((n) => re.test(n.textContent));
  await open('#/upkeep-rooms', 'upkeepRooms.js');
  check('Your rooms leads with pets and times of year', !!byText('a', /Your pets/) && !!byText('a', /Times of year/));
  check('each room says how tidy', /How tidy: /.test(text()));
  // Rename a room
  await open('#/upkeep-room?room=outside', 'upkeepRoom.js');
  byText('button', /^Edit$/).click(); await settle();
  const nameIn = document.getElementById('room-name');
  check('Edit offers the room’s name to change', !!nameIn && nameIn.value === 'Outside');
  nameIn.value = 'Garden';
  nameIn.closest('form').dispatchEvent(new window.Event('submit', { cancelable: true })); await settle(40);
  check('renamed: the page and every list say Garden', $('h1').textContent === 'Garden' && H.roomName('outside') === 'Garden');
  // Remove the utility room, then undo
  const utilJobs = () => JSON.parse(mem.get('home-os-upkeep')).jobs.filter((j) => j.room === 'utility');
  check('the test home has a utility room with jobs', utilJobs().some((j) => !j.archived));
  await open('#/upkeep-room?room=utility', 'upkeepRoom.js');
  byText('button', /^Edit$/).click(); await settle();
  inDoc2('.sheet button', /^Remove this room$/).click(); await settle(80);
  check('removed: off your list, its jobs stop coming round', !H.myRooms().some((r) => r.key === 'utility') && utilJobs().every((j) => j.archived));
  check('it says so, with Undo', /Utility removed/.test(toastText()) && !!inDoc2('.toast button', /Undo/));
  [...document.querySelectorAll('.toast')].filter((t) => /Utility removed/.test(t.textContent)).pop().querySelector('button').click(); await settle(120);
  check('Undo brings the room and its jobs back', H.myRooms().some((r) => r.key === 'utility') && utilJobs().some((j) => !j.archived));
  await H.removeRoom('utility');
  // Add a room of your own
  await open('#/upkeep-rooms', 'upkeepRooms.js');
  byText('button', /Add a room/).click(); await settle();
  const newIn = document.getElementById('new-room-name');
  newIn.closest('form').dispatchEvent(new window.Event('submit', { cancelable: true })); await settle(30);
  check('a room needs a name, said plainly', /needs a name/.test(document.querySelector('.sheet').textContent) && newIn.getAttribute('aria-invalid') === 'true');
  newIn.value = 'Snug';
  newIn.closest('form').dispatchEvent(new window.Event('submit', { cancelable: true })); await settle(30);
  const snug = H.myRooms().find((r) => r.name === 'Snug');
  check('a room of your own, then straight to it', !!snug && /^r-/.test(snug.key) && window.location.hash.includes(snug.key));
  await open(window.location.hash, 'upkeepRoom.js');
  check('its page has its name and a way to add jobs', $('h1').textContent === 'Snug' && /Add a job to snug/.test(text()));
  await open(`#/upkeep-job?room=${snug.key}`, 'upkeepJob.js');
  check('the job form offers your room', document.getElementById('job-room').value === snug.key);
  // Pets: a guinea pig, its jobs ticked, the cat-and-dog ones stopped
  await open('#/upkeep-pets', 'upkeepPets.js');
  check('Pets asks who lives with you', /Who lives with you\?/.test(text()) && !!byText('.upkeep-chip', /^Guinea pig$/));
  byText('.upkeep-chip', /^Guinea pig$/).click(); await settle(40);
  check('the guinea pig’s jobs, none ticked until you choose', /Guinea pig jobs/.test(text()) && $$('.upkeep-pet-job input').length >= 5 && $$('.upkeep-pet-job input').every((b) => !b.checked));
  const hay = $$('.upkeep-pet-job label').find((l) => /Fresh hay and water/.test(l.textContent)).querySelector('input');
  hay.checked = true; hay.dispatchEvent(new window.Event('change')); await settle(60);
  const hayJob = JSON.parse(mem.get('home-os-upkeep')).jobs.find((j) => j.template_id === 'pet-gp-hay');
  check('ticked: hay and water comes round every day, in Pets', hayJob && !hayJob.archived && hayJob.interval_days === 1 && hayJob.room === 'pets');
  check('the setup’s pet bowls are listed, to stop', /Other pet jobs you have/.test(text()) && !!byText('button', /^Stop$/));
  [...$$('.upkeep-list-row').find((r) => /pet bowls/i.test(r.textContent)).querySelectorAll('button')].find((b) => b.textContent === 'Stop').click(); await settle(60);
  check('stopped: no more washing pet bowls', JSON.parse(mem.get('home-os-upkeep')).jobs.filter((j) => j.template_id === 'p-bowls').every((j) => j.archived));
  // 1 Dec 2026 (Graeme: "I can't edit. I can remove but not change ... I accidentally removed something I can't undo").
  await open('#/upkeep-pets', 'upkeepPets.js');
  const hayRow = $$('.upkeep-pet-job').find((l) => /Fresh hay and water/.test(l.textContent));
  check('a ticked pet job has Change', !!hayRow.querySelector('.upkeep-pet-change') && /Change Fresh hay and water/.test(hayRow.querySelector('.upkeep-pet-change').getAttribute('aria-label')));
  hayRow.querySelector('.upkeep-pet-change').click(); await settle(40);
  [...document.querySelectorAll('.sheet .chip-toggle')].find((b) => b.textContent === 'Every 2–3 days').click(); await settle(60);
  check('a pet job’s pace changes', JSON.parse(mem.get('home-os-upkeep')).jobs.find((j) => j.template_id === 'pet-gp-hay').max_days === 3);
  { const c = document.querySelector('.sheet .sheet-close'); if (c) c.click(); await settle(40); }
  check('the list shows your pace, not the starter one', /Every 2–3 days/.test($$('.upkeep-pet-job').find((l) => /Fresh hay and water/.test(l.textContent)).textContent));
  const hay2 = $$('.upkeep-pet-job label').find((l) => /Fresh hay and water/.test(l.textContent)).querySelector('input');
  hay2.checked = false; hay2.dispatchEvent(new window.Event('change')); await settle(60);
  check('unticking says so, with Undo', /Stopped: Fresh hay and water/.test(toastText()) && [...document.querySelectorAll('.toast button')].some((b) => /Undo/.test(b.textContent)), toastText());
  check('stopped pet jobs can be found again', !!byText('a', /Pet jobs you’ve stopped/));
  await open('#/upkeep-stopped?room=pets', 'upkeepStopped.js');
  check('Jobs you’ve stopped lists them', /Fresh hay and water/.test(text()) && /pet bowls/i.test(text()), text().slice(0, 300));
  $$('.upkeep-list-row').find((r) => /Fresh hay and water/.test(r.textContent)).querySelector('.upkeep-bring-back').click(); await settle(80);
  const hayBack = JSON.parse(mem.get('home-os-upkeep')).jobs.find((j) => j.template_id === 'pet-gp-hay');
  check('Bring back: it comes round again, its pace kept', !hayBack.archived && hayBack.max_days === 3 && /is back/.test(toastText()));
  await open('#/upkeep-stopped', 'upkeepStopped.js');
  check('a removed room’s job comes back in Whole house', (() => {
    const row = $$('.upkeep-list-row').find((r) => r.closest('section') && /removed/.test(r.closest('section').querySelector('h2').textContent));
    if (!row) return false;
    const title = row.querySelector('.upkeep-list-title').textContent;
    row.querySelector('.upkeep-bring-back').click();
    return title;
  })());
  await settle(80);
  check('and says where it went', /in Whole house now/.test(toastText()));
  // Times of year
  await open('#/upkeep-year', 'upkeepYear.js');
  const Y = await imp('js/views/upkeepYear.js');
  check('months in words', Y.monthWords([3, 4]) === 'March to April' && Y.monthWords([4, 9]) === 'April and September' && Y.monthWords([11]) === 'November');
  byText('button', /Add a job for a time of year/).click(); await settle();
  document.getElementById('yr-name').value = 'Power-wash the patio';
  document.getElementById('yr-name').closest('form').dispatchEvent(new window.Event('submit', { cancelable: true })); await settle(30);
  check('a time-of-year job needs its months', /Choose at least one month/.test(document.querySelector('.sheet').textContent));
  inDoc2('.sheet .upkeep-chip', /^Apr$/).click(); inDoc2('.sheet .upkeep-chip', /^May$/).click();
  document.getElementById('yr-where').value = 'outside';
  document.getElementById('yr-name').closest('form').dispatchEvent(new window.Event('submit', { cancelable: true })); await settle(60);
  const patio = JSON.parse(mem.get('home-os-upkeep')).jobs.find((j) => j.title === 'Power-wash the patio');
  check('added: April and May, once a year, in the garden', patio && patio.months.join() === '4,5' && patio.interval_days === 365 && patio.room === 'outside');
  check('listed under Spring, with its months and room', /Spring/.test(text()) && /April to May · Garden/.test(text()));
  const C2 = await imp('js/lib/choreCoach.js');
  check('it sits quietly out of its months', !C2.planDay([patio], [], { todayIso: '2026-12-01', minutes: 600, energy: 'full' }).picked.some((p) => p.job.id === patio.id));
}
await open('#/upkeep-job?room=living', 'upkeepJob.js');
check('Add a job starts in the room it came from', document.getElementById('job-room').value === 'living');
check('every field on the job form has a label', $$('input, select').every((n) => mount.querySelector(`label[for="${n.id}"]`)));
document.querySelector('.action-bar button').click(); await settle(40);
check('a job with no name is refused, with a reason', /needs a name/.test($('.field-error').textContent));
document.getElementById('job-name').value = 'Water the plants';
document.querySelector('.action-bar button').click(); await settle(60);
check('a new job is added and you land in its room', window.location.hash === '#/upkeep-room?room=living' && JSON.parse(mem.get('home-os-upkeep')).jobs.some((j) => j.title === 'Water the plants'));

// ---- Steps for your own job (46b) ---------------------------------------------------------
const plants = JSON.parse(mem.get('home-os-upkeep')).jobs.find((j) => j.title === 'Water the plants');
await open(`#/upkeep-job?job=${plants.id}`, 'upkeepJob.js');
check('a job with no steps offers Add steps', !!byText('a', /Add steps/));
await open(`#/upkeep-steps?job=${plants.id}`, 'upkeepSteps.js');
check('the steps page starts with one empty step', $$('.upkeep-step-edit').length === 1);
const t0 = document.getElementById('step-0-text');
t0.value = 'Fill the watering can at the kitchen tap and carry it to the living room window, then water each plant slowly until done';
t0.dispatchEvent(new window.Event('input'));
check('the word count says when a step is over 20', /over the 20/.test(document.getElementById('step-0-count').textContent));
document.querySelector('.action-bar button').click(); await settle(30);
check('a step over 20 words is refused, with a reason', /over 20 words/.test($('.field-error').textContent));
t0.value = 'Fill the watering can at the kitchen tap.'; t0.dispatchEvent(new window.Event('input'));
document.querySelector('.action-bar button').click(); await settle(30);
check('a step without Done when is refused, with a reason', /needs “Done when…”/.test($('.field-error').textContent));
const d0 = document.getElementById('step-0-done'); d0.value = 'it is full'; d0.dispatchEvent(new window.Event('input'));
byText('button', /^Add a step$/).click(); await settle();
check('Add a step adds one and puts you in it', $$('.upkeep-step-edit').length === 2 && document.activeElement === document.getElementById('step-1-text'));
const t1 = document.getElementById('step-1-text'); t1.value = 'Water each plant until it drips.'; t1.dispatchEvent(new window.Event('input'));
const d1 = document.getElementById('step-1-done'); d1.value = 'the saucers have water'; d1.dispatchEvent(new window.Event('input'));
byText('button', /^Move up$/) && $$('.upkeep-step-edit')[1].querySelector('button').click(); await settle();
check('Move up swaps two steps', document.getElementById('step-0-text').value === 'Water each plant until it drips.');
$$('.upkeep-step-edit')[0].querySelectorAll('button')[1].click(); await settle();
check('every step field has a label', $$('.upkeep-step-edit textarea, .upkeep-step-edit input').every((n) => mount.querySelector(`label[for="${n.id}"]`)));
document.querySelector('.action-bar button').click(); await settle(60);
const saved = JSON.parse(mem.get('home-os-upkeep')).jobs.find((j) => j.id === plants.id);
check('steps are saved in order', saved.steps.length === 2 && saved.steps[0].text === 'Fill the watering can at the kitchen tap.' && saved.steps[1].done_when === 'the saucers have water');
check('and Do it with me is ready for it', /Do it with me is ready/.test(toastText()));

// ---- Kitchen links (46b, Hearth) --------------------------------------------------------------
{
  const st = JSON.parse(mem.get('home-os-upkeep'));
  const oven = st.jobs.find((j) => j.template_id === 'k-oven');
  st.done = st.done.filter((d) => d.job_id !== oven.id).concat({ job_id: oven.id, on: coach2.addDaysIso(TODAY, -5), kind: 'full' });
  mem.set('home-os-upkeep', JSON.stringify(st));
  const realFrom = globalThis.__HOME_OS_SUPABASE_STUB__.from;
  const y = new Date(); y.setDate(y.getDate() - 1);
  const code = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'][(y.getDay() + 6) % 7];
  globalThis.__HOME_OS_SUPABASE_STUB__.from = (table) => {
    if (table !== 'weekly_meal_plan') return realFrom(table);
    const b = realFrom(table);
    b.then = (res) => Promise.resolve({ data: [{ id: 'p1', day_of_week: code, slot: 'dinner', meals: { id: 'm1', name: 'Roast chicken' } }], error: null }).then(res);
    return b;
  };
  await open('#/upkeep', 'upkeep.js');
  check('a roast yesterday puts the oven wipe on a low day', $$('.upkeep-job h3').some((h) => h.textContent === 'Wipe the oven door and hob'), $$('.upkeep-job h3').map((h) => h.textContent).join(' / '));
  check('and says why, from the kitchen', /From your kitchen/.test(text()) && /Roast chicken was yesterday/.test(text()));
  hearth.setHearthForTests(false);
  await open('#/upkeep', 'upkeep.js');
  check('Free sees no kitchen links', !/From your kitchen/.test(text()));
  hearth.setHearthForTests(true);
  globalThis.__HOME_OS_SUPABASE_STUB__.from = realFrom;
}

// ---- Sharing jobs (46b, Hearth) ----------------------------------------------------------------
{
  const store = await imp('js/lib/store.js');
  store.setSession({ user: { id: 'u1' } });
  const realFrom = globalThis.__HOME_OS_SUPABASE_STUB__.from;
  globalThis.__HOME_OS_SUPABASE_STUB__.from = (table) => {
    const rows = table === 'households' ? [{ id: 'h1', name: 'Home' }]
      : table === 'household_members' ? [{ id: 'm-me', user_id: 'u1', display_name: 'Graeme' }, { id: 'm-sam', user_id: null, display_name: 'Sam' }] : null;
    if (!rows) return realFrom(table);
    const b = realFrom(table);
    b.then = (res) => Promise.resolve({ data: rows, error: null }).then(res);
    return b;
  };
  const sink = JSON.parse(mem.get('home-os-upkeep')).jobs.find((j) => j.template_id === 'k-sink');
  await open(`#/upkeep-job?job=${sink.id}`, 'upkeepJob.js');
  const whoSel = document.getElementById('job-who');
  check('a household of two can say who is on a job', !!whoSel && whoSel.options.length === 3);
  whoSel.value = 'm-sam';
  document.querySelector('.action-bar button').click(); await settle(60);
  check('the job keeps who is on it', JSON.parse(mem.get('home-os-upkeep')).jobs.find((j) => j.id === sink.id).assignee_member_id === 'm-sam');
  await open('#/upkeep-room?room=kitchen', 'upkeepRoom.js');
  check('the room says Sam is on it', /Sam is on it/.test(text()));
  // 30 Nov 2026: the first time Upkeep sees two people, it asks how the home shares jobs.
  mem.delete('home-os-share-style');
  await open('#/upkeep', 'upkeep.js');
  check('asked once: how does your home share jobs?', /How does your home share jobs\?/.test(text()) && !!document.getElementById('upkeep-share-board'));
  check('a shared board is the default', document.getElementById('upkeep-share-board').checked);
  const own = document.getElementById('upkeep-share-own');
  own.checked = true; own.dispatchEvent(new window.Event('change')); await settle(60);
  check('the choice is kept', mem.get('home-os-share-style') === 'own');
  check('Today offers Mine and anyone\'s, or Everyone\'s', !!byText('.upkeep-chips button', /^Mine$/));
  check('nothing keeps score', !/most|points|leader|score|streak/i.test(text()));
  // The board: write a job, tick it, see who did it.
  mem.set('home-os-share-style', 'board');
  await open('#/upkeep', 'upkeep.js');
  check('on the board style, Mine / Everyone\'s is not asked', !byText('.upkeep-chips button', /^Mine$/));
  const boardIn = document.getElementById('upkeep-board-new');
  check('the board: one line to write a job', !!boardIn);
  boardIn.value = 'Fix the bathroom door';
  boardIn.closest('form').dispatchEvent(new window.Event('submit', { cancelable: true })); await settle(80);
  const boardRow = $$('.upkeep-board .upkeep-job').find((li) => /Fix the bathroom door/.test(li.textContent));
  check('it is on the board, anyone’s', !!boardRow && /Anyone’s/.test(boardRow.textContent));
  boardRow.querySelector('.upkeep-tickbtn').click(); await settle(80);
  const boardDone = $$('.upkeep-board .upkeep-job').find((li) => /Fix the bathroom door/.test(li.textContent));
  check('ticked: crossed off, with who did it', !!boardDone && boardDone.classList.contains('is-complete') && /Done by you/.test(boardDone.textContent), boardDone && boardDone.textContent);
  const tick = JSON.parse(mem.get('home-os-upkeep')).done.find((d) => d.by === 'm-me');
  check('the tick keeps who and when', !!tick && !!tick.at);
  const board = JSON.parse(mem.get('home-os-upkeep')).jobs.find((j) => j.title === 'Fix the bathroom door');
  // Taking turns (Hearth): whose turn comes from the date, a week each.
  const T = await imp('js/data/upkeepShare.js');
  const bins = { turn_member_ids: ['m-me', 'm-sam'] };
  check('turns: a week each, then round again', T.whoseTurn(bins, '2026-11-30') !== T.whoseTurn(bins, '2026-12-07') && T.whoseTurn(bins, '2026-11-30') === T.whoseTurn(bins, '2026-12-14'));
  check('turns: the same all week', T.whoseTurn(bins, '2026-11-30') === T.whoseTurn(bins, '2026-12-06'));
  check('turns: a job that takes turns is this week\'s person\'s', T.withTurns([{ id: 'x', ...bins }], '2026-11-30')[0].assignee_member_id === T.whoseTurn(bins, '2026-11-30'));
  $('.page-head-more').click(); await settle();
  check('the question offers taking turns too', !!document.getElementById('upkeep-share-turns') || !!inDoc('.plan-home-action', /How we share jobs/));
  document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await settle();
  check('a board job never enters the day\'s fitting', !$$('.upkeep-today .upkeep-job h3').some((h) => h.textContent === 'Fix the bathroom door') && board.template_id === 'board');
  globalThis.__HOME_OS_SUPABASE_STUB__.from = realFrom;
  store.setSession(null);
}

// ---- Seasons ----------------------------------------------------------------------------
await open('#/upkeep-seasons', 'upkeepSeasons.js');
const month = Number(TODAY.slice(5, 7));
const packs = JSON.parse(fs.readFileSync(path.join(REPO, 'data/upkeep/packs.json'), 'utf8')).packs;
const openPacks = packs.filter((p) => coach.packOpen(p, month));
check('the packs open this month are shown', $$('.upkeep-pack').length === openPacks.length, `${$$('.upkeep-pack').length} vs ${openPacks.length}`);
if (openPacks.length) {
  const firstPack = $$('.upkeep-pack')[0];
  const boxes = [...firstPack.querySelectorAll('input[type=checkbox]')];
  check('every pack job is a labelled checkbox', boxes.every((b) => mount.querySelector(`label[for="${b.id}"]`)));
  const sumBefore = firstPack.querySelector('.upkeep-pack-sum').textContent;
  boxes[0].checked = false; boxes[0].dispatchEvent(new window.Event('change')); await settle();
  check('unticking a job changes the total', $$('.upkeep-pack')[0].querySelector('.upkeep-pack-sum').textContent !== sumBefore);
  const addBtn = [...$$('.upkeep-pack')[0].querySelectorAll('button')].find((b) => /to my calendar/.test(b.textContent));
  addBtn.click(); await settle(60);
  check('adding a pack puts its jobs on Saturdays', JSON.parse(mem.get('home-os-upkeep')).jobs.some((j) => j.due_on && coach.weekdayOf(j.due_on) === 5));
  check('and says so, with Undo', /is on your calendar/.test(toastText()));
}

// ---- Before 032, nothing was lost and nothing was written to a missing table twice ---------
const state = JSON.parse(mem.get('home-os-upkeep'));
check('everything is still on the phone', state.jobs.length > 30 && state.done.length > 30);
check('the bins go out the evening before Tuesday collection', state.jobs.find((j) => j.template_id === 'h-bins').weekdays[0] === 0);

if (typeof cleanup === 'function') cleanup();
if (axe) console.log(axeFound.length ? `axe:\n  ${axeFound.join('\n  ')}` : 'axe: no violations on any screen');
// ---- Planning the week (29 Nov 2026) ----
{
  const jobView = await import(pathToFileURL(path.join(REPO, 'js/views/upkeepJob.js')).href);
  check('steps from text: one per line, blanks dropped', jobView.stepsFromText('Move the sofa\n\nHoover behind it\n').length === 2);
  check('at most 8 steps', jobView.stepsFromText(Array(12).fill('Step').join('\n')).length === 8);
  const tree = jobView.ONE_OFF_IDEAS.find((i) => /Christmas tree/.test(i.title));
  check('the Christmas tree idea hoovers and wipes behind the furniture', tree && tree.steps.some((st) => /Hoover behind/.test(st.text)) && tree.steps.some((st) => /Wipe/.test(st.text)));
  check('every idea step is 20 words or fewer with a finish signal', jobView.ONE_OFF_IDEAS.every((i) => i.steps.every((st) => st.text.split(/\s+/).length <= 20 && st.done_when)));
  const weekView = await import(pathToFileURL(path.join(REPO, 'js/views/upkeepWeek.js')).href);
  const up = weekView.comingUp([{ id: 'a', title: 'Tree', due_on: '2026-12-13' }, { id: 'b', title: 'Old', due_on: '2026-12-01' }, { id: 'c', title: 'Far', due_on: '2027-03-01' }], [], '2026-12-06');
  check('coming up lists the next eight weeks only', up.length === 1 && up[0].id === 'a');
  check('dates read short', weekView.shortDate('2026-12-13') === 'Sun 13 Dec');
}

// ---- Planning further ahead (29 Nov 2026) ----
{
  const occ = await imp('js/lib/occasions.js');
  const coach = await imp('js/lib/choreCoach.js');
  check('Easter Sunday 2027 is 28 March', occ.easterSunday(2027) === '2027-03-28');
  check('Easter Sunday 2026 is 5 April', occ.easterSunday(2026) === '2026-04-05');
  const xmas = occ.OCCASIONS.find((o) => o.id === 'christmas');
  check('next Christmas from 29 Nov 2026', occ.nextDate(xmas, '2026-11-29') === '2026-12-25');
  check('after Christmas, next year', occ.nextDate(xmas, '2026-12-26') === '2027-12-25');
  const plan = occ.occasionPlan(xmas, '2026-12-25', '2026-11-29', []);
  const tree = plan.find((p) => p.slug === 'tree-up');
  check('the tree goes up on 5 December', tree.on === '2026-12-05' && !tree.past && !tree.planned);
  check('plan is in date order', plan.every((p, k) => k === 0 || plan[k - 1].on <= p.on));
  const late = occ.occasionPlan(xmas, '2026-12-25', '2026-12-10', []);
  check('days already gone are marked past', late.find((p) => p.slug === 'tree-up').past === true);
  const again = occ.occasionPlan(xmas, '2026-12-25', '2026-11-29', [{ template_id: tree.template_id }]);
  check('a job already planned is not planned twice', again.find((p) => p.slug === 'tree-up').planned === true);
  const allSteps = occ.OCCASIONS.flatMap((o) => o.jobs).flatMap((j) => j.steps || []);
  check('every occasion step is 20 words or fewer with a finish signal', allSteps.every((st) => st.text.split(/\s+/).length <= 20 && st.done_when));
  check('every occasion job is 240 minutes or less', occ.OCCASIONS.every((o) => o.jobs.every((j) => j.minutes >= 1 && j.minutes <= 240)));
  const oneOff = occ.toOneOff(tree);
  check('a planned job is a one-off with its steps', oneOff.due_on === '2026-12-05' && oneOff.steps.length === 6 && oneOff.template_id.startsWith('occasion/christmas-2026-12-25/'));
  const view = await imp('js/views/upkeepOccasion.js');
  check('5 December is in 1 week from 29 November (Sunday)', view.weekOffsetFor('2026-12-05', '2026-11-29') === 1);
  check('25 December is 4 weeks ahead', view.weekOffsetFor('2026-12-25', '2026-11-29') === 4);
  const weekly = { id: 'wk', title: 'Weekly', minutes: 20, interval_days: 7, slack_days: 2 };
  const far = coach.weekOccurrences([weekly], [{ job_id: 'wk', on: '2026-11-27', kind: 'full' }], '2027-01-04', '2026-11-29');
  check('a weekly job comes once in a week a month ahead, not piled up', far.length === 1);
  const fort = { id: 'ft', title: 'Fortnightly', minutes: 20, interval_days: 14, slack_days: 2 };
  const a = coach.weekOccurrences([fort], [{ job_id: 'ft', on: '2026-11-27', kind: 'full' }], '2026-12-14', '2026-11-29').length;
  const b = coach.weekOccurrences([fort], [{ job_id: 'ft', on: '2026-11-27', kind: 'full' }], '2026-12-21', '2026-11-29').length;
  check('a fortnightly job comes every other week ahead', a + b === 1);
  const week = await imp('js/views/upkeepWeek.js');
  check('days say their date', week.dayMonth('2026-12-25') === '25 Dec');
}

// ---- Planning weeks ahead on the meal plan (29 Nov 2026) ----
{
  const fut = await imp('js/views/planFuture.js');
  const wk = fut.weeksAhead(new Date(2026, 10, 29), 8);
  check('twelve weeks list from this week', wk[0].title.startsWith('This week') && wk[1].title.startsWith('Next week'));
  check('the week with 25 December says Christmas', wk.some((w) => /Christmas/.test(w.title)), wk.map((w) => w.title).join(' | '));
  check('the week with 1 January says New Year', wk.some((w) => /New Year’s Day/.test(w.title)));
  const kp = await imp('js/views/kitchenPlan.js');
  check('week addresses', kp.weekHref(0) === '#/plan-this-week?week=this' && kp.weekHref(1) === '#/plan-next-week' && kp.weekHref(4) === '#/plan-next-week?w=4');
  check('week titles', kp.weekTitle(3) === 'In 3 weeks');
  const pd = await imp('js/lib/planDraft.js');
  check('a meal chosen for a week ahead returns to that week', pd.returnPathFor({ origin: 'ahead-4' }) === 'plan-next-week?w=4');
  check('and nothing else gets through', pd.returnPathFor({ origin: 'ahead-x' }) === 'plan-this-week' && pd.returnPathFor({ origin: 'ahead-99' }) === 'plan-this-week');
  const go = await imp('js/data/goingOut.js');
  check('Going out, with and without a place', go.goingOutName('') === 'Going out' && go.goingOutName(' Nando’s ') === 'Going out · Nando’s');
  check('Going out is known by name, and a recipe is not', go.isGoingOut('Going out · Nando’s') && go.isGoingOut({ name: 'Going out' }) && !go.isGoingOut('Going outdoors stew'));
  check('the place comes back', go.placeOf('Going out · Nando’s') === 'Nando’s');
}

// ---- Ideas on the plan, without a recipe (29 Nov 2026) ----
{
  const ideas = await imp('js/data/mealIdeas.js');
  check('an idea is known by its note', ideas.isIdea({ method_note: ideas.IDEA_NOTE }) && !ideas.isIdea({ method_note: 'Serve with rice.' }) && !ideas.isIdea(null));
  const needs = ideas.needsFrom('turkey crown\n\n1.5kg potatoes\n2 tbsp goose fat');
  check('what it needs: one per line, blanks dropped', needs.length === 3);
  check('amounts are read when given', needs[1].quantity === 1.5 || needs[1].quantity === 1500, JSON.stringify(needs[1]));
  check('no amount stays no amount', needs[0].quantity === '' && needs[0].name === 'turkey crown');
  check('at most twelve', ideas.needsFrom(Array(20).fill('salt').join('\n')).length === 12);
  const d = ideas.ideaDraft('Roast turkey', needs);
  check('an idea is saved with its note, serving one', d.note === ideas.IDEA_NOTE && d.serves === 1 && d.ingredients.length === 3 && d.steps.length === 0);
}

if (failures.length) {
  console.log(`FAIL — ${failures.length} of ${checks} checks`);
  for (const f of failures) console.log(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`PASS — ${checks} checks`);
process.exit(0);
