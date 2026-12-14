// js/views/upkeep.js — 14 Dec 2026 v16
// v16: a Seasons row under The week, its way in now the tab strip has gone.
// v15: one big button: "Add" beside Write a job is an ordinary button (friction trace N9).
// v14: a shared house's weekly room rota; Send our rota.
// v13:
// v13: the heavy-day note offers to move the jobs, in one tap (Free).
// v12: the coach plans the week on Hearth; Free gets jobs when due and a
//      calm "looks heavy" note to move things yourself.
// v11 (Graeme, 13 Dec 2026: always the same 3 jobs): Today follows the
// balanced week at your daily time; nothing is chosen for today until you
// choose; Low and the minutes only shrink the day when you pick them.
// v10 (Graeme: "this doesn't look like the design"): built to the canvas.
// Today feels / Minutes are chip rows in the head; Go gently, Did something
// else, How we share and Take today off live under •••; each job says its
// room, and only a real reason; These can wait is one folded row; the board
// follows today's jobs. Every fold starts folded.
// v9 (Graeme, 30 Nov 2026: "writing a job on the white board and just
// doing them, crossing them off ... My wife just does whatever and I guess
// jobs around hers"). Sharing, the household's way:
//   • On the board: write a job in one line; anyone does it; it's crossed
//     off, with who and when, and gone tomorrow. No names needed;
//   • Done today: what everyone has done, with who and when, so you can
//     work around each other (households of more than one);
//   • How does your home share jobs? Asked once, changeable from the foot:
//     a shared board (default) or we each have our jobs (Mine / Everyone's,
//     and Who does it on a job). Free: this is you deciding.
// v8 (Graeme, 30 Nov 2026: "I can't decide what is fine for each room or
// how often ... I can't swap days, or hybrid between do x, and y for the
// remaining time"). From the canvas, "Upkeep: your say, its help":
//   • + Choose a job for today: what you pick comes first and stays, and
//     Upkeep fills the rest of your minutes (choreCoach.planDay, chosen);
//   • tap a job: How often, Move to another day, Not today, Mark done, Do
//     it with me (components/upkeepJobSheet.js);
//   • each room's How clean is fine spaces its jobs out or brings them
//     closer (data/upkeepRooms.js), applied before the day is planned;
//   • Rooms and The week are two plain rows at the foot, saying what they
//     are for, instead of tabs.
// v7 (quality review, wave 2, from the canvas): the shared head; today's
// jobs as one group of rows with a round tick each, the reason under the
// job, and a chevron into Do it with me. Big cards and bars are gone.
// v6: Today follows moves made on the week (data/upkeepMoves.js): a job
// moved away waits ("Moved to Thu 3 Dec"); one moved onto today is in it.
// v5: a week before a season starts, Today says so, with a way to plan its
// jobs in Seasons (Graeme, 29 Nov 2026: "flag the task a week before the
// season starts").
// v4: "These can wait" in folded groups by when (Next up, more energy,
// later this week, not for a while), only Next up open. Each group says how
// many. Graeme, 29 Nov 2026: "nearly smart and then it gets overwhelming".
// v3 (46b): sharing (Hearth). "Mine and anyone's" or "Everyone's"; a job
// says who is on it. Never who did most.
// v2 (46b): kitchen links (Hearth). A roast yesterday puts the oven wipe on
// today; the shop day puts the fridge wipe on. Said in a "From your
// kitchen" card, and in the job's own reason.
// Phase 46. Upkeep › Today (#/upkeep). Reference design:
// Docs/Current/prototypes/upkeep-prototype.html, the Today screen.
//
// How's today looking? (energy, time, Go gently) → the jobs that fit, each
// with its bar, why it's today's, Do it with me and Mark done → These can
// wait, each with Already done → Did something else? and Take today off.
// One primary action: Start with the first job not yet done.
//
// Rules, not AI (lib/choreCoach.js). The choices at the top are held in
// memory only (components/upkeepParts.js) and never stored.

import { showHearthCard } from '../components/hearthCard.js';
import { withTurns, whoseTurn } from '../data/upkeepShare.js';
import { SHARE_STYLES, setShareStyle, shareStyleAsked } from '../data/household.js';
import { openJobSheet } from '../components/upkeepJobSheet.js';
import { applyStandards } from '../data/upkeepRooms.js';
import { pageHead, linkRow } from '../components/pageHead.js';
import { openDetailSheet } from '../components/detailSheet.js';
import { syncMoves, readMovesNow, movedForPlan, setMoves } from '../data/upkeepMoves.js';
import { shortDay } from '../data/planLists.js';
import { el } from '../lib/dom.js';
import { announce } from '../lib/a11y.js';
import { showToast } from '../components/toast.js';
import { createActionBar } from '../components/actionBar.js';
import { loadUpkeep, markDone, undoDone, loadContent, addOneOff, readDailyMinutes } from '../data/upkeep.js';
import { roomName, syncRooms, myRooms } from '../data/homeRooms.js';
import { planToday, suggestMoves, rotaFor, kitchenLinks, groupWaiting, seasonSoon, addDaysIso } from '../lib/choreCoach.js';
import { loadHearth, isHearth } from '../data/hearth.js';
import { listPlan, DAYS } from '../data/mealPlan.js';
import { readBuild } from '../data/favourites.js';
import { mondayOf } from '../lib/weeks.js';
import {
  ROUTES, todaysChoices, isoToday, loadPeople, personName, roomIcon
} from '../components/upkeepParts.js';

// 1 Dec 2026 (Graeme: "this doesn't look like the design"): the canvas's
// two quiet chip rows under the title, not a card of big buttons.
const ENERGY = [{ value: 'low', label: 'Low' }, { value: 'steady', label: 'Okay' }, { value: 'full', label: 'Good' }];
const TIME = [15, 30, 45, 60].map((m) => ({ value: m, label: String(m), aria: `${m} minutes` }));
// The generic why-lines say nothing a room name doesn't; only real reasons show.
const PLAIN_REASONS = new Set(['Hygiene first: this one keeps the house healthy.', 'Five minutes, and the machine does the rest.', 'Next in line, and it fits your time.']);
function chips(label, options, current, onPick, signal) {
  const row = el('div', { class: 'upkeep-chips', role: 'group', 'aria-label': label });
  row.appendChild(el('span', { class: 'upkeep-chips-label', 'aria-hidden': 'true', text: label }));
  for (const o of options) {
    const b = el('button', { type: 'button', class: 'upkeep-chip', 'aria-pressed': String(o.value === current), text: o.label });
    if (o.aria) b.setAttribute('aria-label', o.aria);
    b.addEventListener('click', () => onPick(o.value), { signal });
    row.appendChild(b);
  }
  return row;
}

const BOARD = 'board';

// v13: in a shared house, a shared room is yours in your rota weeks; in
// other weeks its jobs are someone else's and stay off your Today.
let homeInfo = null;
let rotaRooms = [];
function withShare(list, home) {
  homeInfo = home || null;
  if (!home || home.homeType !== 'shared') return list;
  const rooms = [...new Set(list.map((j) => j.room))];
  rotaRooms = rooms;
  const week = rotaFor(home, rooms, isoToday(), 1)[0];
  return list
    .filter((j) => j.room === 'bedrooms' || j.due_on || !week.rooms[j.room] || week.rooms[j.room] === 'You')
    .map((j) => (week.rooms[j.room] === 'You' && !j.due_on ? { ...j, rota_room: roomName(j.room) } : j));
}

export function render(mountEl) {
  const controller = new AbortController();
  const { signal } = controller;
  let destroyed = false;
  const today = isoToday();
  const choices = todaysChoices(today);
  let jobs = [];
  let done = [];
  let yesterdayMeals = [];
  let people = { members: [], self: null, style: 'board' };
  // v4: which "These can wait" groups are open, kept across repaints.
  // 1 Dec 2026: everything that folds starts folded.
  const openWait = new Set();
  let packs = [];

  // 30 Nov 2026 (quality review, wave 2): the shared head, warm on Hearth.
  const headChips = el('div', { class: 'upkeep-head-chips' });
  const head = pageHead({ title: 'Upkeep', sub: 'Jobs that fit today', more: { label: 'More for today', onClick: (b) => openMore(b) }, extra: headChips });
  mountEl.appendChild(head.element);
  loadHearth().catch(() => null).then(() => head.setHearth(isHearth()));
  const status = el('p', { class: 'visually-hidden', role: 'status', 'aria-live': 'polite' });
  const body = el('div', { class: 'upkeep' });
  body.appendChild(el('p', { class: 'field-hint', text: 'Looking at the house…' }));
  const action = createActionBar({ label: 'Start', href: ROUTES.today, signal });
  // 1 Dec 2026 (Graeme: "I need the start button to come at the top"):
  // Start sits under the head, the first thing you can do, not at the foot.
  action.element.classList.add('action-bar--top');
  mountEl.append(status, action.element, body);
  const actionLink = action.element.querySelector('a');

  const say = (words) => { status.textContent = words; announce(words); };

  async function record(job, title) {
    const res = await markDone(job.id, 'full', today, people.self ? people.self.id : null);
    if (destroyed || !res.ok) return;
    done = res.data.done;
    paint();
    showToast(`Done: ${title}.`, {
      undo: async () => {
        const back = await undoDone(job.id, today, res.data.previous);
        if (destroyed || !back.ok) return;
        done = back.data.done;
        paint();
        say(`${title} is back on today.`);
      }
    });
  }

  function welcome() {
    body.replaceChildren();
    const card = el('section', { class: 'card upkeep-welcome', 'aria-labelledby': 'upkeep-welcome-h' });
    card.append(
      el('h2', { id: 'upkeep-welcome-h', text: 'Set up your home in a minute' }),
      el('p', { text: 'Tell us your rooms and who lives there, and Upkeep sets up the jobs, how long they take and how often they come round. Nothing to type.' }),
      el('a', { class: 'btn btn-primary btn-block', href: ROUTES.setup, text: 'Set up my home' }),
      el('a', { class: 'card-link', href: ROUTES.job, text: 'Add jobs myself instead' })
    );
    body.appendChild(card);
    action.element.hidden = true;
  }

  function lastCleaned(roomKey) {
    const ids = new Set(jobs.filter((j) => j.room === roomKey && !j.archived).map((j) => j.id));
    const days = done.filter((d) => ids.has(d.job_id) && (d.kind === 'full' || d.kind === 'part')).map((d) => d.on).sort();
    if (!days.length) return 'Not yet';
    const n = Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${days[days.length - 1]}T12:00:00Z`)) / 86400000);
    return n <= 0 ? 'Cleaned today' : n === 1 ? 'Cleaned yesterday' : `Cleaned ${n} days ago`;
  }

  // v13: the shared house's rota: this week, and Send for the group chat.
  function rotaCard() {
    const weeks = rotaFor(homeInfo, rotaRooms, today, 4);
    const byPerson = {};
    for (const [room, who] of Object.entries(weeks[0].rooms)) (byPerson[who] = byPerson[who] || []).push(roomName(room));
    const card = el('section', { class: 'card upkeep-rota', 'aria-labelledby': 'upkeep-rota-h' });
    card.appendChild(el('h2', { id: 'upkeep-rota-h', class: 'row-group-h', text: 'This week’s rota' }));
    const ul = el('ul', { class: 'upkeep-rota-list' });
    for (const [who, list] of Object.entries(byPerson)) ul.appendChild(el('li', {}, [el('strong', { text: `${who}: ` }), document.createTextNode(list.join(', '))]));
    card.appendChild(ul);
    card.appendChild(el('p', { class: 'field-hint', text: 'Rooms move round one place each Monday. Your own room is always yours.' }));
    const send = el('button', { type: 'button', class: 'btn', text: 'Send our rota' });
    send.addEventListener('click', async () => {
      const lines = ['Our cleaning rota'];
      for (const w of weeks) {
        const per = {};
        for (const [room, who] of Object.entries(w.rooms)) (per[who === 'You' ? 'Me' : who] = per[who === 'You' ? 'Me' : who] || []).push(roomName(room));
        lines.push('', `Week of ${shortDay(w.weekStartIso)}`, ...Object.entries(per).map(([who, l]) => `• ${who}: ${l.join(', ')}`));
      }
      const text = lines.join('\n');
      try {
        if ('share' in navigator) { await navigator.share({ title: 'Our cleaning rota', text }); return; }
        await navigator.clipboard.writeText(text);
        showToast('Copied. Paste it into your house chat.');
      } catch (err) { if (!err || err.name !== 'AbortError') showToast('That didn’t copy. Try again.'); }
    }, { signal });
    card.appendChild(send);
    return card;
  }

  function roomStrip() {
    const section = el('section', { class: 'upkeep-rooms-strip', 'aria-labelledby': 'upkeep-rooms-h' });
    section.appendChild(el('h2', { id: 'upkeep-rooms-h', class: 'row-group-h', text: 'Rooms' }));
    const ul = el('ul', { class: 'upkeep-room-grid' });
    for (const r of myRooms()) {
      const count = jobs.filter((j) => j.room === r.key && !j.archived && !j.due_on).length;
      if (!count && !r.custom) continue;
      const a = el('a', { class: 'upkeep-room-tile', href: `${ROUTES.room}?room=${encodeURIComponent(r.key)}` }, [
        roomIcon(r.key),
        el('span', { class: 'upkeep-room-tile-name', text: r.name }),
        el('span', { class: 'upkeep-room-tile-when', text: lastCleaned(r.key) })
      ]);
      ul.appendChild(el('li', {}, [a]));
    }
    section.appendChild(ul);
    return section;
  }

  function paint() {
    body.replaceChildren();
    action.element.hidden = false;
    // v9: asked once, the first time Upkeep sees more than one person.
    if (people.members.length > 1 && !shareStyleAsked()) {
      const card = el('section', { class: 'card upkeep-share-ask' });
      card.appendChild(shareChooser());
      body.appendChild(card);
    }
    if (choices.off) return paintOff();

    // ---- How's today? Two chip rows in the head (canvas). ----
    headChips.replaceChildren(
      chips('Today feels', ENERGY, choices.energy, (v) => { choices.energy = v; paint(); say(`Today feels ${(ENERGY.find((e) => e.value === v) || {}).label}.`); }, signal),
      chips('Minutes', TIME, choices.minutes ?? readDailyMinutes(), (v) => { choices.minutes = v; paint(); say(`${v} minutes.`); }, signal)
    );
    if (choices.gentle) headChips.appendChild(el('p', { class: 'upkeep-gentle-note', text: 'Going gently: nothing heavy today.' }));
    const ask = headChips;
    // Sharing (Hearth): only when someone is on a job and we know who you are.
    // v9: Mine / Everyone's is the 'each have our jobs' style, Free.
    const sharing = (people.style === 'own' || (people.style === 'turns' && isHearth())) && people.self && people.members.length > 1;
    if (sharing) {
      ask.appendChild(chips('Whose', [{ value: 'mine', label: 'Mine' }, { value: 'all', label: 'Everyone’s' }], choices.who,
        (v) => { choices.who = v; paint(); say(v === 'mine' ? 'Showing your jobs and anyone’s.' : 'Showing everyone’s jobs.'); }, signal));
    }

    // v5: a season starting within the week, before its jobs are planned.
    const soon = seasonSoon(packs, jobs, today);
    if (soon) {
      const note = el('aside', { class: 'card upkeep-season-soon', 'aria-labelledby': 'upkeep-soon-h' });
      const d = Number(soon.startsOn.slice(8, 10));
      const monthName = new Date(`${soon.startsOn}T12:00:00Z`).toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC' });
      note.append(el('h2', { id: 'upkeep-soon-h', text: `${soon.pack.title}: from ${d} ${monthName}` }),
        el('p', { text: `That’s in ${soon.days} day${soon.days === 1 ? '' : 's'}. Plan its jobs now, or start some early.` }),
        el('a', { class: 'btn btn-block', href: ROUTES.seasons, text: `Plan ${soon.pack.title.toLowerCase()}` }));
      body.appendChild(note);
    }

    const links = isHearth()
      ? kitchenLinks(jobs, done, { todayIso: today, yesterday: yesterdayMeals, shopToday: shopIsToday() })
      : { boost: {}, notes: [] };
    const rawById = new Map(jobs.map((j) => [j.id, j]));
    const turnsOn = people.style === 'turns' && isHearth();
    const dayJobs = jobs.filter((j) => j.template_id !== BOARD);
    // v11: Today follows the balanced week (planToday), at your daily time,
    // and a normal day until you say otherwise.
    const plan = planToday(applyStandards(turnsOn ? withTurns(dayJobs, today) : dayJobs), done, { todayIso: today, energy: choices.energy || 'full', minutes: choices.minutes ?? readDailyMinutes(), daily: readDailyMinutes(), gentle: choices.gentle, boost: links.boost, coach: isHearth(),
      member: sharing && choices.who === 'mine' ? people.self.id : null, moved: movedForPlan(moves, shortDay), moves });

    // v12 (13 Dec 2026): on Free the week isn't planned for you, so a day
    // well over your time gets one calm note, and you choose what moves.
    if (plan.heavy) {
      const nudge = el('aside', { class: 'card upkeep-heavy', 'aria-labelledby': 'upkeep-heavy-h' });
      nudge.append(
        el('h2', { id: 'upkeep-heavy-h', class: 'upkeep-heavy-h', text: `${shortDay(plan.heavy.iso)} looks heavy: ${plan.heavy.minutes} minutes` }),
        el('p', { text: 'Move some jobs to a lighter day, or leave it. Hearth spreads the week for you, so no day gets heavy.' }));
      // v13: one tap to move them; you still decide.
      const offer = suggestMoves(plan.week, plan.heavy, readDailyMinutes());
      if (offer) {
        const names = offer.jobs.map((j) => j.title);
        const where = offer.to ? shortDay(offer.to) : 'lighter days';
        const moveIt = el('button', { type: 'button', class: 'btn btn-primary', text: `Move ${names.length === 1 ? names[0] : `${names.length} jobs`} to ${where}` });
        nudge.appendChild(el('p', { class: 'field-hint', text: `${offer.moves.map((x) => `${x.job.title} to ${shortDay(x.to)}`).join(', ')}. ${shortDay(offer.from)} would be ${offer.minutesAfter} minutes.` }));
        moveIt.addEventListener('click', async () => {
          const list = offer.moves.map((x) => ({ jobId: x.job.id, from: offer.from, to: x.to }));
          await setMoves(list);
          moves = readMovesNow(isoToday());
          showToast(offer.to ? `Moved to ${shortDay(offer.to)}.` : 'Moved to lighter days.', { undo: async () => { await setMoves(list.map((x) => ({ ...x, to: null }))); moves = readMovesNow(isoToday()); paint(); } });
          paint();
        }, { signal });
        nudge.appendChild(el('div', { class: 'upkeep-heavy-actions' }, [moveIt, el('a', { class: 'btn', href: ROUTES.week, text: 'See the week' })]));
      } else {
        nudge.appendChild(el('a', { class: 'btn', href: ROUTES.week, text: 'See the week' }));
      }
      body.appendChild(nudge);
    }

    // ---- Today's jobs (wave 2, from the canvas) ----
    // One white group of rows: a round tick to mark a job done, the job and
    // why it is today, and a chevron into Do it with me when it has steps.
    const jobsGroup = el('section', { class: 'row-group upkeep-today', 'aria-labelledby': 'upkeep-today-h' });
    jobsGroup.appendChild(el('h2', { id: 'upkeep-today-h', class: 'row-group-h',
      text: `Today · ${plan.picked.length} ${plan.picked.length === 1 ? 'job' : 'jobs'} · ${plan.used} min` }));
    if (!plan.picked.length) {
      jobsGroup.appendChild(el('p', { class: 'upkeep-none', text: 'Nothing needs doing today, and that’s fine.' }));
    }
    const jobList = el('ul', { class: 'row-group-list' });
    for (const p of plan.picked) {
      const li = el('li', { class: 'upkeep-job', 'aria-labelledby': `job-${p.job.id}` });
      const stepCount = (p.version === 'quick' && p.job.quick ? p.job.quick.steps : p.job.steps) || [];
      const who = personName(people.members, p.job.assignee_member_id);
      const tick = el('button', { type: 'button', class: 'btn-done upkeep-tickbtn', 'aria-pressed': String(p.done),
        'aria-label': p.done ? `Done today: ${p.title}` : `Mark done: ${p.title}` }, [
        el('span', { class: 'visually-hidden', text: p.done ? 'Done today' : 'Mark done' })
      ]);
      if (p.done) tick.disabled = true;
      else tick.addEventListener('click', () => record(p.job, p.title), { signal });
      const open = el('button', { type: 'button', class: 'upkeep-job-open', 'aria-haspopup': 'dialog', text: p.title });
      open.addEventListener('click', () => openJobSheet({ job: rawById.get(p.job.id) || p.job, todayIso: today, done: p.done, people, by: people.self ? people.self.id : null,
        version: p.version, minutes: p.minutes, returnFocusTo: open, onChanged: refresh }), { signal });
      const names = el('div', { class: 'upkeep-job-names' }, [
        el('h3', { id: `job-${p.job.id}` }, [open]),
        ...(p.chosen ? [el('span', { class: 'upkeep-chosen', text: 'Your choice' })] : []),
        el('p', { class: 'row-sub', text: [roomName(p.job.room), PLAIN_REASONS.has(p.reason) ? '' : p.reason].filter(Boolean).join(' · ') }),
        ...(turnsOn && (rawById.get(p.job.id) || {}).turn_member_ids && rawById.get(p.job.id).turn_member_ids.length
          ? [el('span', { class: 'upkeep-chosen', text: whoseTurn(rawById.get(p.job.id), today) === (people.self && people.self.id) ? 'Your turn this week' : `${personName(people.members, whoseTurn(rawById.get(p.job.id), today))}’s turn` })] : [])
      ]);
      const mins = el('span', { class: 'upkeep-job-mins', text: `${p.minutes} min` });
      li.append(tick, names, mins);
      void stepCount; void who;
      if (p.done) li.classList.add('is-complete');
      jobList.appendChild(li);
    }
    if (plan.picked.length) jobsGroup.appendChild(jobList);
    // v8: you choose, Upkeep fills the rest.
    const chooseBtn = el('button', { type: 'button', class: 'shop-add-row upkeep-choose', 'aria-haspopup': 'dialog', text: '+ Choose a job for today' });
    chooseBtn.addEventListener('click', () => openChoose(plan, chooseBtn), { signal });
    jobsGroup.appendChild(chooseBtn);
    body.appendChild(jobsGroup);
    paintBoard();
    paintDoneToday();
    // v11 (Graeme, 13 Dec 2026: "easier to get to other tasks by room …
    // a bit of a hunt"): every room one tap away, with when it was last
    // cleaned, said as a date, never a count (as Move's arc says it).
    if (homeInfo && homeInfo.homeType === 'shared') body.appendChild(rotaCard());
    body.appendChild(roomStrip());
    const placeRows = [
      linkRow({ href: ROUTES.week, title: 'The week', sub: 'See each day, or move a job' }).element,
      // v16: Seasons lost its way in when the tab strip went (friction trace).
      linkRow({ href: ROUTES.seasons, title: 'Seasons', sub: 'The bigger jobs, spread over Saturdays' }).element,
      linkRow({ href: ROUTES.rooms, title: 'Rooms, pets and times of year', sub: 'Rename rooms, how tidy you like them, and how often jobs come round' }).element
    ];
    body.appendChild(el('section', { class: 'row-group' }, [el('ul', { class: 'row-group-list' }, placeRows)]));

    // ---- These can wait: one folded row (canvas), its groups folded inside ----
    const waitAll = el('details', { class: 'row-group upkeep-wait-all' });
    waitAll.open = openWait.has('all');
    waitAll.addEventListener('toggle', () => { if (waitAll.open) openWait.add('all'); else openWait.delete('all'); }, { signal });
    const waitCount = plan.waiting.filter((w) => !w.done).length;
    waitAll.appendChild(el('summary', { class: 'upkeep-wait-summary' }, [
      el('span', { class: 'row-text' }, [el('span', { class: 'row-title', text: 'These can wait' }),
        el('span', { class: 'row-sub', text: `${waitCount} ${waitCount === 1 ? 'job' : 'jobs'}, none of them urgent` })])
    ]));
    const groupsEl = el('div', { class: 'upkeep-wait' });
    waitAll.appendChild(groupsEl);
    for (const group of groupWaiting(plan.waiting)) {
      const fold = el('details', { class: 'upkeep-wait-fold' });
      fold.open = openWait.has(group.key);
      fold.addEventListener('toggle', () => {
        if (fold.open) openWait.add(group.key); else openWait.delete(group.key);
      }, { signal });
      const n = group.items.length;
      fold.appendChild(el('summary', { text: `${group.title} · ${n} job${n === 1 ? '' : 's'}` }));
      const list = el('ul', { class: 'upkeep-list' });
      for (const w of group.items) {
        const li = el('li', { class: 'upkeep-list-row' });
        const words = el('span', { class: 'upkeep-list-words' });
        words.appendChild(el('span', { class: 'upkeep-list-title', text: w.job.title }));
        // The heading already says why for most groups; the day is worth keeping.
        if (group.key === 'week' || group.key === 'later') words.appendChild(el('span', { class: 'field-hint', text: w.reason }));
        li.appendChild(words);
        if (!w.done) {
          const b = el('button', { type: 'button', class: 'btn btn-small', text: 'Already done', 'aria-label': `Already done: ${w.job.title}` });
          b.addEventListener('click', () => record(w.job, w.job.title), { signal });
          li.appendChild(b);
        }
        list.appendChild(li);
      }
      fold.appendChild(list);
      groupsEl.appendChild(fold);
    }
    if (groupsEl.childElementCount) body.appendChild(waitAll);

    if (links.notes.length) {
      const note = el('aside', { class: 'upkeep-kitchen', 'aria-labelledby': 'upkeep-kitchen-h' });
      note.appendChild(el('h2', { id: 'upkeep-kitchen-h', text: 'From your kitchen' }));
      for (const n of links.notes) note.appendChild(el('p', { text: n }));
      body.appendChild(note);
    }


    const next = plan.picked.find((p) => !p.done);
    if (next) {
      actionLink.textContent = `Start with ${next.title.charAt(0).toLowerCase()}${next.title.slice(1)}`;
      actionLink.setAttribute('href', `${ROUTES.guide}?job=${encodeURIComponent(next.job.id)}&v=${next.version}`);
    } else {
      actionLink.textContent = plan.picked.length ? 'That’s today done' : 'See the week';
      actionLink.setAttribute('href', ROUTES.week);
    }
  }

  // ••• : the quieter choices for today, in one sheet.
  function openMore(opener) {
    openDetailSheet({ title: 'Today', returnFocusTo: opener, build(sheet, api) {
      const ul = el('ul', { class: 'plan-home-actions' });
      const add = (text, fn, extra = {}) => {
        const b = el('button', { type: 'button', class: 'plan-home-action', text, ...extra });
        b.addEventListener('click', () => { api.close(); setTimeout(fn, 0); });
        ul.appendChild(el('li', {}, [b]));
      };
      add(choices.gentle ? 'Go gently: on (turn off)' : 'Go gently on my body', () => {
        choices.gentle = !choices.gentle; paint();
        say(choices.gentle ? 'Going gently today. No kneeling, stretching, lifting or ladders.' : 'Every job is back in.');
      }, { 'aria-pressed': String(!!choices.gentle) });
      const log = el('a', { class: 'plan-home-action', href: ROUTES.log, text: 'Did something else?' });
      ul.appendChild(el('li', {}, [log]));
      if (people.members.length > 1) {
        const style = SHARE_STYLES.find((s) => s.value === people.style) || SHARE_STYLES[0];
        add(`How we share jobs: ${style.label}`, () => openShareStyle(opener));
      }
      add('Take today off', () => {
        choices.off = true; paint();
        showToast('Today’s off. Nothing piles up.', { undo: () => { choices.off = false; paint(); } });
      });
      sheet.appendChild(ul);
    } });
  }

  function paintOff() {
    headChips.replaceChildren();
    const card = el('section', { class: 'card', 'aria-labelledby': 'upkeep-off-h' });
    const back = el('button', { type: 'button', class: 'btn btn-primary btn-block', text: 'Bring today back' });
    back.addEventListener('click', () => { choices.off = false; paint(); say('Today is back.'); }, { signal });
    card.append(el('h2', { id: 'upkeep-off-h', text: 'Today’s off' }),
      el('p', { text: 'Nothing piles up. Tomorrow is worked out from what’s due then, as normal.' }), back);
    body.appendChild(card);
    action.element.hidden = true;
  }

  function shopIsToday() {
    const build = readBuild();
    return Boolean(build.on) && new Date().getDay() === build.day;
  }

  // Yesterday's planned meals, for the oven link. Yesterday can be last
  // week (a Monday looks back at Sunday), so its own week is read.
  async function readYesterday() {
    const d = new Date(); d.setDate(d.getDate() - 1);
    const code = DAYS[(d.getDay() + 6) % 7].value;
    const res = await listPlan(mondayOf(d));
    if (!res.ok) return [];
    return (res.data || []).filter((e) => e.day_of_week === code && e.meals && e.meals.name && !e.is_leftover).map((e) => e.meals.name);
  }

  // ---- v9: the board -------------------------------------------------------
  // Written in one line, anyone's, ticked off by whoever does it. A board
  // job is a one-off on today (data/upkeep.js addOneOff) marked BOARD, so
  // it shows on every phone and never enters the day's fitting.
  function whoWords(d) {
    if (!d || !d.by) return '';
    const name = people.self && d.by === people.self.id ? 'you' : personName(people.members, d.by);
    const time = d.at ? new Date(d.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '';
    return [name, time].filter(Boolean).join(', ');
  }

  function paintBoard() {
    const doneOn = (id) => done.find((d) => d.job_id === id && (d.kind === 'full' || d.kind === 'part'));
    const items = jobs.filter((j) => j.template_id === BOARD && !j.archived && j.due_on && j.due_on <= today)
      .filter((j) => { const d = doneOn(j.id); return !d || d.on === today; })
      .sort((a, b) => Number(Boolean(doneOn(a.id))) - Number(Boolean(doneOn(b.id))) || String(a.title).localeCompare(String(b.title)));
    const board = el('section', { class: 'row-group upkeep-board', 'aria-labelledby': 'upkeep-board-h' });
    board.appendChild(el('h2', { id: 'upkeep-board-h', class: 'row-group-h', text: 'Your own jobs' }));
    const list = el('ul', { class: 'row-group-list' });
    for (const j of items) {
      const d = doneOn(j.id);
      const tick = el('button', { type: 'button', class: 'btn-done upkeep-tickbtn', 'aria-pressed': String(Boolean(d)),
        'aria-label': d ? `Done: ${j.title}` : `Mark done: ${j.title}` }, [el('span', { class: 'visually-hidden', text: d ? 'Done' : 'Mark done' })]);
      if (d) tick.disabled = true; else tick.addEventListener('click', () => record(j, j.title), { signal });
      const li = el('li', { class: `upkeep-job${d ? ' is-complete' : ''}` }, [tick,
        el('div', { class: 'upkeep-job-names' }, [el('h3', { text: j.title }),
          el('p', { class: 'row-sub', text: d ? `Done${whoWords(d) ? ` by ${whoWords(d)}` : ''}` : (j.due_on < today ? 'Still on the board' : 'Anyone’s') })])]);
      list.appendChild(li);
    }
    // Write a job: one line and Add, as on a whiteboard.
    const form = el('form', { class: 'upkeep-board-add', novalidate: '' });
    const input = el('input', { id: 'upkeep-board-new', type: 'text', maxlength: '80', autocomplete: 'off', enterkeyhint: 'done', placeholder: 'Write a job' });
    const label = el('label', { for: 'upkeep-board-new', class: 'visually-hidden', text: 'Write a job of your own' });
    form.append(label, input, el('button', { type: 'submit', class: 'btn', text: 'Add' }));
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const title = input.value.trim();
      if (!title) { input.focus(); announce('Write the job first.'); return; }
      const res = await addOneOff({ title, due_on: today, minutes: 10, energy: 'low', room: 'whole_house', template_id: BOARD });
      if (destroyed) return;
      if (!res.ok) { showToast(res.error.message); return; }
      jobs = [...jobs.filter((x) => x.id !== res.data.job.id), res.data.job];
      paint();
      const again = document.getElementById('upkeep-board-new');
      if (again) again.focus();
      say(`${title} is on the board.`);
    }, { signal });
    if (items.length) board.appendChild(list);
    board.appendChild(form);
    body.appendChild(board);
  }

  // ---- v9: done today, by anyone ---------------------------------------------
  function paintDoneToday() {
    if (people.members.length < 2) return;
    const todays = done.filter((d) => d.on === today && (d.kind === 'full' || d.kind === 'part') && d.by && (!people.self || d.by !== people.self.id));
    if (!todays.length) return;
    const titleOf = (id) => { const j = jobs.find((x) => x.id === id); return j ? j.title : 'A job'; };
    const sec = el('section', { class: 'row-group', 'aria-labelledby': 'upkeep-others-h' }, [el('h2', { id: 'upkeep-others-h', class: 'row-group-h', text: 'Already done today' })]);
    const ul = el('ul', { class: 'row-group-list' });
    for (const d of todays.sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')))) {
      ul.appendChild(el('li', { class: 'upkeep-done-row' }, [el('span', { class: 'row-title', text: titleOf(d.job_id) }), el('span', { class: 'row-sub', text: whoWords(d) })]));
    }
    sec.appendChild(ul);
    body.appendChild(sec);
  }

  // ---- v9: how the household shares jobs -----------------------------------------
  function shareChooser(onChosen) {
    const set = el('fieldset', { class: 'days-fill-set upkeep-share' }, [el('legend', { text: 'How does your home share jobs?' })]);
    for (const s of SHARE_STYLES) {
      const id = `upkeep-share-${s.value}`;
      const radio = el('input', { type: 'radio', name: 'upkeep-share', id, value: s.value });
      radio.checked = s.value === people.style;
      radio.addEventListener('change', async () => {
        if (s.hearth && !isHearth()) {
          radio.checked = false;
          const back = document.getElementById(`upkeep-share-${people.style}`);
          if (back) back.checked = true;
          showHearthCard('turns');
          return;
        }
        await setShareStyle(s.value);
        people.style = s.value;
        if (onChosen) onChosen(s);
        paint();
        say(`${s.label}.`);
      });
      set.appendChild(el('label', { for: id, class: 'list-day-option days-fill-option' }, [radio,
        el('span', { class: 'upkeep-share-words' }, [el('strong', { text: s.hearth && !isHearth() ? `${s.label} (Hearth)` : s.label }), el('span', { class: 'field-hint', text: s.blurb })])]));
    }
    return set;
  }

  function openShareStyle(opener) {
    openDetailSheet({ title: 'How we share jobs', returnFocusTo: opener,
      build(sheetBody, api) { sheetBody.appendChild(shareChooser(() => api.close())); } });
  }

  // v8: choose jobs for today. What you tick goes on today, first.
  function openChoose(plan, opener) {
    const open = plan.waiting.filter((w) => !w.done && !w.job.due_on);
    openDetailSheet({
      title: 'Choose a job for today',
      subtitle: 'What you choose comes first. Upkeep fills the rest of your time.',
      returnFocusTo: opener,
      build(sheetBody, api) {
        const picked = new Set();
        const byRoom = new Map();
        for (const w of open) { const r = w.job.room || 'whole_house'; if (!byRoom.has(r)) byRoom.set(r, []); byRoom.get(r).push(w); }
        if (!open.length) sheetBody.appendChild(el('p', { text: 'Everything is already on today.' }));
        for (const [room, list] of byRoom) {
          const set = el('fieldset', { class: 'days-fill-set' }, [el('legend', { text: roomName(room) })]);
          for (const w of list) {
            const id = `upkeep-choose-${w.job.id}`;
            const box = el('input', { type: 'checkbox', id });
            box.addEventListener('change', () => { if (box.checked) picked.add(w.job.id); else picked.delete(w.job.id); });
            set.appendChild(el('label', { for: id, class: 'list-day-option days-fill-option' }, [box,
              el('span', { text: `${w.job.title} · ${w.job.minutes} min` })]));
          }
          sheetBody.appendChild(set);
        }
        const go = el('button', { type: 'button', class: 'btn btn-primary btn-block', text: 'Put on today' });
        go.addEventListener('click', async () => {
          if (!picked.size) { announce('Tick a job first.'); return; }
          const yesterday = addDaysIso(today, -1);
          await setMoves([...picked].map((jobId) => ({ jobId, from: yesterday, to: today })));
          api.close();
          await refresh();
          say(`${picked.size === 1 ? 'It’s' : `${picked.size} jobs are`} on today, first. Upkeep fills the rest of your time.`);
        });
        if (open.length) sheetBody.appendChild(go);
      }
    });
  }

  async function refresh() {
    const [res, m] = await Promise.all([loadUpkeep(), syncMoves(isoToday()).catch(() => readMovesNow(isoToday()))]);
    if (destroyed) return;
    moves = m || readMovesNow(isoToday());
    jobs = withShare(res.data.jobs, res.data.home); done = res.data.done;
    if (!jobs.length) welcome(); else paint();
  }

  let moves = readMovesNow(isoToday());
  Promise.all([loadUpkeep(), loadHearth(), readYesterday().catch(() => []), loadPeople(), loadContent().catch(() => ({ ok: false })), syncMoves(isoToday()).catch(() => moves), syncRooms().catch(() => null)]).then(([res, , meals, who, content, m]) => {
    if (destroyed) return;
    moves = m || moves;
    jobs = withShare(res.data.jobs, res.data.home); done = res.data.done; yesterdayMeals = meals; people = who;
    packs = content && content.ok ? content.data.packs : [];
    if (!jobs.length) welcome(); else paint();
  });

  return () => { destroyed = true; controller.abort(); };
}
