// js/views/upkeep.js — 30 Nov 2026 v8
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
import { loadUpkeep, markDone, undoDone, loadContent, ROOM_LABELS } from '../data/upkeep.js';
import { planDay, kitchenLinks, groupWaiting, seasonSoon, addDaysIso } from '../lib/choreCoach.js';
import { loadHearth, isHearth } from '../data/hearth.js';
import { listPlan, DAYS } from '../data/mealPlan.js';
import { readBuild } from '../data/favourites.js';
import { mondayOf } from '../lib/weeks.js';
import {
  ROUTES, todaysChoices, isoToday, choiceRow, switchRow, loadPeople, personName
} from '../components/upkeepParts.js';

const ENERGY = [{ value: 'low', label: 'Low' }, { value: 'steady', label: 'Steady' }, { value: 'full', label: 'Full' }];
const TIME = [10, 20, 45, 60].map((m) => ({ value: m, label: `${m} min` }));

export function render(mountEl) {
  const controller = new AbortController();
  const { signal } = controller;
  let destroyed = false;
  const today = isoToday();
  const choices = todaysChoices(today);
  let jobs = [];
  let done = [];
  let yesterdayMeals = [];
  let people = { members: [], self: null };
  // v4: which "These can wait" groups are open, kept across repaints.
  const openWait = new Set(['next']);
  let packs = [];

  // 30 Nov 2026 (quality review, wave 2): the shared head, warm on Hearth.
  const head = pageHead({ title: 'Upkeep', sub: 'Jobs that fit today' });
  mountEl.appendChild(head.element);
  loadHearth().catch(() => null).then(() => head.setHearth(isHearth()));
  const status = el('p', { class: 'visually-hidden', role: 'status', 'aria-live': 'polite' });
  const body = el('div', { class: 'upkeep' });
  body.appendChild(el('p', { class: 'field-hint', text: 'Looking at the house…' }));
  mountEl.append(status, body);
  const action = createActionBar({ label: 'Start', href: ROUTES.today, signal });
  mountEl.appendChild(action.element);
  const actionLink = action.element.querySelector('a');

  const say = (words) => { status.textContent = words; announce(words); };

  async function record(job, title) {
    const res = await markDone(job.id, 'full', today);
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

  function paint() {
    body.replaceChildren();
    action.element.hidden = false;
    if (choices.off) return paintOff();

    // ---- How's today looking? ----
    const ask = el('section', { class: 'card upkeep-ask', 'aria-labelledby': 'upkeep-ask-h' });
    ask.append(
      el('h2', { id: 'upkeep-ask-h', text: 'How’s today looking?' }),
      choiceRow('Energy', ENERGY, choices.energy, (v) => { choices.energy = v; paint(); say(`Energy: ${v}.`); }, { signal }),
      choiceRow('Time you have', TIME, choices.minutes, (v) => { choices.minutes = v; paint(); say(`${v} minutes.`); }, { signal }),
      switchRow('Go gently on my body', 'No kneeling, stretching, lifting or ladders today.', choices.gentle,
        (on) => { choices.gentle = on; paint(); say(on ? 'Going gently today.' : 'Every job is back in.'); }, { signal, id: 'upkeep-gentle' })
    );
    // Sharing (Hearth): only when someone is on a job and we know who you are.
    const sharing = isHearth() && people.self && jobs.some((j) => j.assignee_member_id);
    if (sharing) {
      ask.appendChild(choiceRow('Whose jobs', [{ value: 'mine', label: 'Mine and anyone’s' }, { value: 'all', label: 'Everyone’s' }], choices.who,
        (v) => { choices.who = v; paint(); say(v === 'mine' ? 'Showing your jobs and anyone’s.' : 'Showing everyone’s jobs.'); }, { signal }));
    }
    body.appendChild(ask);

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
    const plan = planDay(applyStandards(jobs), done, { todayIso: today, energy: choices.energy, minutes: choices.minutes, gentle: choices.gentle, boost: links.boost,
      member: sharing && choices.who === 'mine' ? people.self.id : null, moved: movedForPlan(moves, shortDay) });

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
      const tick = el('button', { type: 'button', class: 'btn-done upkeep-tick', 'aria-pressed': String(p.done),
        'aria-label': p.done ? `Done today: ${p.title}` : `Mark done: ${p.title}` }, [
        el('span', { class: 'visually-hidden', text: p.done ? 'Done today' : 'Mark done' })
      ]);
      if (p.done) tick.disabled = true;
      else tick.addEventListener('click', () => record(p.job, p.title), { signal });
      const open = el('button', { type: 'button', class: 'upkeep-job-open', 'aria-haspopup': 'dialog', text: p.title });
      open.addEventListener('click', () => openJobSheet({ job: rawById.get(p.job.id) || p.job, todayIso: today, done: p.done,
        version: p.version, minutes: p.minutes, returnFocusTo: open, onChanged: refresh }), { signal });
      const names = el('div', { class: 'upkeep-job-names' }, [
        el('h3', { id: `job-${p.job.id}` }, [open]),
        ...(p.chosen ? [el('span', { class: 'upkeep-chosen', text: 'Your choice' })] : []),
        el('p', { class: 'row-sub', text: p.reason })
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
    const places = el('section', { class: 'row-group' }, [el('ul', { class: 'row-group-list' }, [
      linkRow({ href: ROUTES.rooms, title: 'Rooms', sub: 'How clean is fine, and how often each job comes round' }).element,
      linkRow({ href: ROUTES.week, title: 'The week', sub: 'Move jobs, or swap two days' }).element
    ])]);
    body.appendChild(places);

    // ---- These can wait (v4: folded groups, by when) ----
    const waitH = el('h2', { text: 'These can wait' });
    const groupsEl = el('div', { class: 'upkeep-wait' });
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
    if (groupsEl.childElementCount) body.append(waitH, groupsEl);

    if (links.notes.length) {
      const note = el('aside', { class: 'upkeep-kitchen', 'aria-labelledby': 'upkeep-kitchen-h' });
      note.appendChild(el('h2', { id: 'upkeep-kitchen-h', text: 'From your kitchen' }));
      for (const n of links.notes) note.appendChild(el('p', { text: n }));
      body.appendChild(note);
    }

    const more = el('div', { class: 'upkeep-more' });
    const off = el('button', { type: 'button', class: 'btn btn-quiet', text: 'Take today off' });
    off.addEventListener('click', () => {
      choices.off = true; paint();
      showToast('Today’s off. Nothing piles up.', { undo: () => { choices.off = false; paint(); } });
    }, { signal });
    more.append(el('a', { class: 'card-link', href: ROUTES.log, text: 'Did something else?' }), off);
    body.appendChild(more);

    const next = plan.picked.find((p) => !p.done);
    if (next) {
      actionLink.textContent = `Start with ${next.title.charAt(0).toLowerCase()}${next.title.slice(1)}`;
      actionLink.setAttribute('href', `${ROUTES.guide}?job=${encodeURIComponent(next.job.id)}&v=${next.version}`);
    } else {
      actionLink.textContent = plan.picked.length ? 'That’s today done' : 'See the week';
      actionLink.setAttribute('href', ROUTES.week);
    }
  }

  function paintOff() {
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
          const set = el('fieldset', { class: 'days-fill-set' }, [el('legend', { text: ROOM_LABELS[room] || room })]);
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
    jobs = res.data.jobs; done = res.data.done;
    if (!jobs.length) welcome(); else paint();
  }

  let moves = readMovesNow(isoToday());
  Promise.all([loadUpkeep(), loadHearth(), readYesterday().catch(() => []), loadPeople(), loadContent().catch(() => ({ ok: false })), syncMoves(isoToday()).catch(() => moves)]).then(([res, , meals, who, content, m]) => {
    if (destroyed) return;
    moves = m || moves;
    jobs = res.data.jobs; done = res.data.done; yesterdayMeals = meals; people = who;
    packs = content && content.ok ? content.data.packs : [];
    if (!jobs.length) welcome(); else paint();
  });

  return () => { destroyed = true; controller.abort(); };
}
