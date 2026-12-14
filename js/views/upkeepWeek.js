// js/views/upkeepWeek.js — 14 Dec 2026 v8
// v8: headed "The week", with "‹ Upkeep" in place of the tab strip (friction trace N5, N6).
// v7: Spread out (fitted to your time) is Hearth again; Free sees the week
//     as it comes, moves jobs itself, and can look at Hearth's spread.
// v6: Spread out is Free and fills each day to your daily time; plain words
// (As they come / Spread out / Keep this week).
// v5 (1 Dec 2026): days fold; today marked.
// v4: the planning model in Upkeep (revision 39). Each day's jobs are
// things you can choose (tap, tick and bold, never colour alone), then Move
// to another day, Next week, or Put back; Swap trades two days. Moves are
// the household's (data/upkeepMoves.js) and Today follows them.
// v3 (Graeme, 29 Nov 2026: "plan ahead further than next week… I'll need
// dates on days too"): Earlier and Later move between weeks (this week and
// next are free; further ahead, up to a year, is Hearth). Each day says its
// date. Coming up runs from the week shown, with Plan for an occasion.
// v2 (Graeme, 29 Nov 2026: "The jobs each day could be too much. It needs
// to allow for time available"):
//   - Your time each day: minutes for each weekday. A day is filled to its
//     time; other jobs slip later in the week (to the weekend you gave more
//     time); what still doesn't fit is shown as moving to next week, with
//     its minutes. Hygiene never waits, and says so when it runs over.
//     Setting your time is Hearth (Graeme, 29 Nov 2026); adding jobs and
//     one-offs is free.
//   - Coming up: one-off and seasonal jobs in the next eight weeks, each
//     with Do it this week (skip ahead), and Add a one-off job.
// Phase 46. Upkeep › Week (#/upkeep-week). Next Monday to Sunday.
//
// As it falls (every job on the day it comes round) or Evened out (the
// busiest day as light as possible, each job still inside its interval).
// Make a day lighter takes it down to hygiene basics and shares the rest.
// Same minutes either way: nothing is dropped. Shown, never applied until
// Use this week. Evening out and lighter days are Hearth.

import { applyStandards } from '../data/upkeepRooms.js';
import { el } from '../lib/dom.js';
import { announce } from '../lib/a11y.js';
import { showToast } from '../components/toast.js';
import { createActionBar } from '../components/actionBar.js';
import { showHearthCard } from '../components/hearthCard.js';
import { loadHearth, isHearth } from '../data/hearth.js';
import { loadUpkeep, readWeekTime, writeWeekTime, moveOneOff, readDailyMinutes } from '../data/upkeep.js';
import { shapeWeek, applyMoves, addDaysIso, weekdayOf, DAY_NAMES, fitToTime } from '../lib/choreCoach.js';
import { openDaySheet } from '../components/daySheet.js';
import { openDetailSheet } from '../components/detailSheet.js';
import { readMovesNow, setMoves, syncMoves } from '../data/upkeepMoves.js';
import { longDay } from '../data/planLists.js';
import { ROUTES, isoToday } from '../components/upkeepParts.js';

const LIGHT_KEY = 'home-os-upkeep-light-days';
const TIME_CHOICES = [15, 20, 30, 45, 60, 90, 120, 180, 240];
const FREE_WEEKS = 1;   // this week (0) and next (1)
const MAX_WEEKS = 52;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Sat 6 Dec". Pure. */
export function shortDate(iso) {
  const [, m, d] = iso.split('-').map(Number);
  return `${DAY_NAMES[weekdayOf(iso)].slice(0, 3)} ${d} ${MONTHS[m - 1]}`;
}

/** "1 Dec". Pure. */
export function dayMonth(iso) {
  const [, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}`;
}

/** One-off jobs after the week shown, within eight weeks, not done. Pure. */
export function comingUp(jobs, done, afterIso, weeks = 8) {
  const until = addDaysIso(afterIso, weeks * 7);
  return (jobs || []).filter((j) => !j.archived && j.due_on && j.due_on > afterIso && j.due_on <= until
    && !(done || []).some((d) => d.job_id === j.id && d.on >= j.due_on))
    .sort((a, b) => (a.due_on < b.due_on ? -1 : a.due_on > b.due_on ? 1 : String(a.title).localeCompare(String(b.title))));
}

function readLight() {
  try { const v = JSON.parse(globalThis.localStorage.getItem(LIGHT_KEY) || '[]'); return Array.isArray(v) ? v.filter(Number.isInteger) : []; } catch { return []; }
}
function writeLight(days) { try { globalThis.localStorage.setItem(LIGHT_KEY, JSON.stringify(days)); } catch { /* fine */ } }

export function render(mountEl) {
  const controller = new AbortController();
  const { signal } = controller;
  let destroyed = false;
  const today = isoToday();
  const openDays = new Map(); // iso → open, while on this page
  const thisMonday = addDaysIso(today, -weekdayOf(today));
  const wParam = new URLSearchParams((window.location.hash.split('?')[1]) || '').get('w');
  const asked = wParam === null || wParam === '' ? NaN : Number(wParam);
  // No ?w= means this week (1 Dec 2026: "highlight the day I'm on").
  let offset = Number.isInteger(asked) && asked >= 0 && asked <= MAX_WEEKS ? asked : 0;
  let monday = addDaysIso(thisMonday, offset * 7);
  let jobs = []; let done = [];
  let even = null; // v7: Hearth starts spread out; Free starts as it comes
  let light = readLight();
  let times = readWeekTime();
  let timeOpen = false;
  let moves = readMovesNow(today);
  const chosen = new Set(); // 'jobId|iso'

  // v8 (friction trace): a page of Upkeep like the rest, named for itself.
  // The tab strip here and on Seasons only (not on Upkeep or Rooms) gave two
  // ways round, and its "Today" was not the app's Today.
  mountEl.appendChild(el('a', { class: 'back-link', href: ROUTES.today, text: 'Upkeep' }));
  mountEl.appendChild(el('h1', { text: 'The week' }));
  const status = el('p', { class: 'visually-hidden', role: 'status', 'aria-live': 'polite' });
  const body = el('div', { class: 'upkeep' });
  mountEl.append(status, body);
  // Moving chosen jobs.
  const actions = el('div', { class: 'list-actions', role: 'group', 'aria-label': 'With the chosen jobs' });
  const moveBtn = el('button', { type: 'button', class: 'btn', text: 'Move to another day', 'aria-haspopup': 'dialog' });
  const nextBtn = el('button', { type: 'button', class: 'btn', text: 'Next week' });
  const backBtn = el('button', { type: 'button', class: 'btn', text: 'Put back' });
  actions.append(moveBtn, nextBtn, backBtn);
  actions.hidden = true;
  mountEl.appendChild(actions);
  const action = createActionBar({ label: 'Keep this week', signal, onClick: () => {
    if (even && !isHearth()) { showHearthCard('upkeepWeek'); return; }
    showToast(even ? 'This week is set. Each day’s jobs show in Upkeep on the day.' : 'Each job shows in Upkeep on the day it comes round.');
  } });
  mountEl.appendChild(action.element);
  loadHearth().then(() => { if (!destroyed) { even = null; paint(); } });

  const say = (w) => { status.textContent = w; announce(w); };

  function paint() {
    if (even === null) even = isHearth();
    body.replaceChildren();
    body.appendChild(weekNav());
    if (!jobs.length) {
      body.appendChild(el('p', { class: 'card', text: 'No jobs yet. Set up your home from Today and the week fills itself.' }));
      return;
    }
    const fitted = isHearth() ? fitToTime(applyStandards(jobs), readDailyMinutes()) : applyStandards(jobs);
    const asFalls = shapeWeek(fitted, done, { weekStartIso: monday, even: false, todayIso: today });
    // Your time each day is Hearth: without it the week is shaped as before.
    // v7 (13 Dec 2026, Graeme): the coach that spreads the week to your time
    // is Hearth. Free sees the week as it comes and moves jobs by hand, and
    // can look at how Hearth would spread it.
    const capacity = isHearth() ? (times || Array(7).fill(readDailyMinutes())) : null;
    const shaped = applyMoves(shapeWeek(fitted, done, { weekStartIso: monday, even, lightDays: even ? light : [], capacity, todayIso: today }), moves, monday);
    const card = el('section', { class: 'card', 'aria-labelledby': 'upkeep-week-h' });
    const heavy = asFalls.days.reduce((a, d) => (d.minutes > a.minutes ? d : a), asFalls.days[0]);
    card.append(
      el('h2', { id: 'upkeep-week-h', text: even ? `No day over ${shaped.busiest} minutes` : `${heavy.name} takes ${heavy.minutes} minutes` }),
      el('p', { text: even
        ? `The same ${shaped.total} minutes, spread so no day is heavy and the cleaning that keeps you healthy comes first.`
        : 'Each job on the day it comes round. Spreading it out keeps every day small.' })
    );
    const seg = el('div', { class: 'segmented', role: 'group', 'aria-label': 'Show the week' });
    for (const [value, label] of [[false, 'As they come'], [true, 'Spread out']]) {
      const b = el('button', { type: 'button', class: 'btn segmented-btn', 'aria-pressed': String(even === value), text: label });
      b.addEventListener('click', () => { even = value; paint(); say(label); }, { signal });
      seg.appendChild(b);
    }
    card.appendChild(seg);
    if (even && !isHearth()) card.appendChild(el('p', { class: 'field-hint', text: 'This is how Hearth would spread your week. On Free, open a day and move any job yourself.' }));
    if (capacity) {
      card.appendChild(el('p', { class: 'upkeep-week-fit', text: shaped.later.length
        ? `${shaped.later.length} job${shaped.later.length === 1 ? '' : 's'} (${shaped.laterMinutes} min) don’t fit the time you gave. They move to the week after, listed below.`
        : 'Everything fits the time you gave.' }));
    }
    body.appendChild(card);
    body.appendChild(timePanel());

    const max = Math.max(1, ...asFalls.days.map((d) => d.minutes), ...shaped.days.map((d) => d.cap || 0));
    for (const d of shaped.days) {
      // 1 Dec 2026 (Graeme: "I need each day collapsible. And highlight the
      // day I'm on"): each day folds; today is open and marked Today; a
      // day already gone starts folded. The fold remembers itself while
      // you stay on the page.
      const isToday = d.iso === today;
      const isPast = d.iso < today;
      const day = el('details', { class: `card upkeep-day${isToday ? ' is-today' : ''}${isPast ? ' is-past' : ''}`, 'data-iso': d.iso });
      day.open = openDays.has(d.iso) ? openDays.get(d.iso) : false; // 1 Dec 2026: folds start folded; today is marked, not opened
      day.addEventListener('toggle', () => openDays.set(d.iso, day.open), { signal });
      const summary = el('summary', { class: 'upkeep-day-summary' }, [
        el('h3', { id: `day-${d.index}` }, [
          ...(isToday ? [el('span', { class: 'upkeep-today-badge', text: 'Today' })] : []),
          el('span', { text: `${d.name} ${dayMonth(d.iso)}` }),
          ...(d.light ? [el('span', { class: 'field-hint', text: ' · light day' })] : [])
        ]),
        el('span', { class: 'upkeep-day-meta' }, [
        el('span', { class: 'upkeep-day-count', text: `${d.jobs.length} ${d.jobs.length === 1 ? 'job' : 'jobs'} · ` }),
        el('span', { class: 'upkeep-day-mins', text: d.cap == null ? `${d.minutes} min` : `${d.minutes} of ${d.cap} min` })
      ])
      ]);
      day.appendChild(summary);
      const head = el('div', { class: 'upkeep-plan-head' });
      const bar = el('div', { class: 'upkeep-daybar', 'aria-hidden': 'true' });
      const fill = el('span');
      fill.style.width = `${Math.round((d.minutes / max) * 100)}%`;
      bar.appendChild(fill);
      const swap = el('button', { type: 'button', class: 'btn btn-small days-swap', text: 'Swap', 'aria-haspopup': 'dialog',
        'aria-label': `Swap ${d.name} ${dayMonth(d.iso)} with another day` });
      swap.addEventListener('click', () => openSwap(d, shaped.days, swap), { signal });
      head.appendChild(swap);
      day.append(head, bar);
      if (d.jobs.length) {
        const ul = el('ul', { class: 'list-pills' });
        for (const j of d.jobs) {
          const key = `${j.id}|${d.iso}`;
          const on = chosen.has(key);
          const pill = el('button', { type: 'button', class: 'chip-toggle list-pill', 'aria-pressed': String(on), 'data-pick': key }, [
            el('span', { class: 'list-pill-tick', 'aria-hidden': 'true', text: on ? '✓' : '' }),
            el('span', { class: 'list-pill-name', text: j.title }),
            el('span', { class: 'list-pill-note', text: `${j.minutes} min${j.moved ? ', moved here' : ''}` })
          ]);
          pill.addEventListener('click', () => {
            if (chosen.has(key)) chosen.delete(key); else chosen.add(key);
            paint();
            const again = [...body.querySelectorAll('[data-pick]')].find((n) => n.dataset.pick === key);
            if (again) again.focus();
            say(chosen.size ? `${chosen.size} chosen.` : 'Nothing chosen.');
          }, { signal });
          ul.appendChild(el('li', {}, [pill]));
        }
        day.appendChild(ul);
      } else {
        day.appendChild(el('p', { class: 'field-hint', text: 'Nothing due' }));
      }
      if (d.over) day.appendChild(el('p', { class: 'upkeep-day-over', text: `${d.over} min over your time: hygiene jobs that can’t wait.` }));
      if (even) {
        const wd = weekdayOf(d.iso);
        const isLight = light.includes(wd);
        const b = el('button', { type: 'button', class: 'btn btn-quiet', 'aria-pressed': String(isLight),
          text: isLight ? `Back to normal on ${d.name}` : `Make ${d.name} lighter` });
        b.addEventListener('click', () => {
          if (!isHearth()) { showHearthCard('upkeepWeek'); return; }
          light = isLight ? light.filter((x) => x !== wd) : [...light, wd];
          writeLight(light);
          paint();
          say(isLight ? `${d.name} is back to normal.` : `${d.name} is lighter. The rest moved to other days.`);
        }, { signal });
        day.appendChild(b);
      }
      body.appendChild(day);
    }

    if (shaped.later.length) {
      const nx = el('section', { class: 'card', 'aria-labelledby': 'upkeep-later-h' });
      nx.append(el('h2', { id: 'upkeep-later-h', text: `The week after · ${shaped.laterMinutes} min` }),
        el('p', { class: 'field-hint', text: 'Didn’t fit this week, or you moved it on. Each comes round again the week after.' }),
        el('p', { text: shaped.later.map((j) => (j.moved ? `${j.title} (moved)` : j.title)).join(' · ') }));
      body.appendChild(nx);
    }
    body.appendChild(comingPanel());
    // Chosen jobs no longer in the week (moved elsewhere) are let go.
    const shown = new Set(shaped.days.flatMap((d) => d.jobs.map((j) => `${j.id}|${d.iso}`)));
    for (const k of [...chosen]) if (!shown.has(k)) chosen.delete(k);
    actions.hidden = !chosen.size;
    backBtn.hidden = ![...chosen].some((k) => moves[k.split('|')[0]]);
  }

  // ---- Moving -------------------------------------------------------------
  const pickedList = () => [...chosen].map((k) => { const [jobId, iso] = k.split('|'); return { jobId, iso, job: jobs.find((j) => j.id === jobId) }; }).filter((p) => p.job);

  async function applyMoveList(list, words, undoList = null) {
    const res = await setMoves(list);
    if (destroyed) return;
    moves = readMovesNow(today);
    chosen.clear();
    paint();
    const msg = `${words}${res.where === 'phone' ? ' Kept on this phone until the database update (039) is in.' : ''}`;
    showToast(msg, undoList ? { undo: async () => { await setMoves(undoList); moves = readMovesNow(today); paint(); say('Put back.'); } } : {});
    say(msg);
  }

  const undoFor = (picked) => picked.map((p) => ({ jobId: p.jobId, from: moves[p.jobId] ? moves[p.jobId].from : p.iso, to: moves[p.jobId] ? moves[p.jobId].to : null }));
  const originOf = (p) => (moves[p.jobId] ? moves[p.jobId].from : p.iso);

  moveBtn.addEventListener('click', () => {
    const picked = pickedList();
    if (!picked.length) return;
    openDaySheet({
      opener: moveBtn,
      title: 'Move to another day',
      subtitle: picked.map((p) => p.job.title).join(', '),
      todayIso: today,
      iso: picked[0].iso,
      askSlot: false,
      async onChoose({ iso }) {
        const undo = undoFor(picked);
        await applyMoveList(picked.map((p) => ({ jobId: p.jobId, from: originOf(p), to: iso })), `Moved to ${longDay(iso)}. Today will show ${picked.length === 1 ? 'it' : 'them'} then.`, undo);
        return true;
      }
    });
  }, { signal });

  nextBtn.addEventListener('click', async () => {
    const picked = pickedList();
    if (!picked.length) return;
    const undo = undoFor(picked);
    await applyMoveList(picked.map((p) => ({ jobId: p.jobId, from: originOf(p), to: addDaysIso(p.iso, 7) })), `Moved on a week: ${picked.map((p) => p.job.title).join(', ')}.`, undo);
    action.element.querySelector('button').focus();
  }, { signal });

  backBtn.addEventListener('click', async () => {
    const picked = pickedList().filter((p) => moves[p.jobId]);
    if (!picked.length) return;
    const undo = undoFor(picked);
    await applyMoveList(picked.map((p) => ({ jobId: p.jobId, from: p.iso, to: null })), 'Back where it falls.', undo);
    action.element.querySelector('button').focus();
  }, { signal });

  function openSwap(day, days, opener) {
    openDetailSheet({
      title: `Swap ${day.name} ${dayMonth(day.iso)}`,
      subtitle: 'Its jobs trade places with the other day’s. Jobs on both stay put.',
      returnFocusTo: opener,
      build(sheet, api) {
        const ul = el('ul', { class: 'days-swap-list' });
        for (const other of days.filter((d) => d.iso !== day.iso)) {
          const b = el('button', { type: 'button', class: 'btn days-swap-to' }, [
            el('span', { text: `${other.name} ${dayMonth(other.iso)}` }),
            el('span', { class: 'list-find-from', text: other.jobs.length ? `${other.minutes} min` : 'nothing due' })
          ]);
          b.addEventListener('click', async () => {
            const a = new Set(day.jobs.map((j) => j.id));
            const c = new Set(other.jobs.map((j) => j.id));
            const list = [
              ...day.jobs.filter((j) => !c.has(j.id)).map((j) => ({ jobId: j.id, from: moves[j.id] ? moves[j.id].from : day.iso, to: other.iso, iso: day.iso })),
              ...other.jobs.filter((j) => !a.has(j.id)).map((j) => ({ jobId: j.id, from: moves[j.id] ? moves[j.id].from : other.iso, to: day.iso, iso: other.iso }))
            ];
            if (!list.length) { announce('Nothing to swap.'); return; }
            const undo = undoFor(list);
            api.close();
            await applyMoveList(list.map(({ jobId, from, to }) => ({ jobId, from, to })), `${day.name} and ${other.name} swapped.`, undo);
          }, { signal });
          ul.appendChild(el('li', {}, [b]));
        }
        sheet.appendChild(ul);
      }
    });
  }

  /** "‹ Earlier · Week of Mon 1 Dec · Later ›". Beyond next week is Hearth. */
  function weekNav() {
    const nav = el('nav', { class: 'upkeep-week-nav', 'aria-label': 'Choose the week' });
    const label = offset === 0 ? 'This week' : offset === 1 ? 'Next week' : `In ${offset} weeks`;
    const head = el('h2', { id: 'upkeep-week-of', class: 'upkeep-week-of', tabindex: '-1' });
    head.append(el('span', { text: label }), el('span', { class: 'field-hint', text: `From ${shortDate(monday)} to ${shortDate(addDaysIso(monday, 6))}` }));
    const go = (to) => {
      if (to > FREE_WEEKS && !isHearth()) { showHearthCard('upkeepOccasion'); return; }
      offset = Math.max(0, Math.min(MAX_WEEKS, to));
      monday = addDaysIso(thisMonday, offset * 7);
      try { history.replaceState(null, '', `${ROUTES.week}?w=${offset}`); } catch { /* fine */ }
      paint();
      const again = document.getElementById('upkeep-week-of');
      if (again) again.focus();
      say(`${offset === 0 ? 'This week' : offset === 1 ? 'Next week' : `In ${offset} weeks`}, from ${shortDate(monday)}.`);
    };
    const back = el('button', { type: 'button', class: 'btn btn-small', text: '‹ Earlier', 'aria-label': 'Earlier week' });
    back.disabled = offset === 0;
    back.addEventListener('click', () => go(offset - 1), { signal });
    const fwd = el('button', { type: 'button', class: 'btn btn-small', text: 'Later ›', 'aria-label': 'Later week' });
    fwd.disabled = offset >= MAX_WEEKS;
    fwd.addEventListener('click', () => go(offset + 1), { signal });
    nav.append(back, head, fwd);
    return nav;
  }

  /** Your time each day: one select per weekday. */
  function timePanel() {
    const fold = el('details', { class: 'upkeep-wait-fold upkeep-time' });
    fold.open = timeOpen;
    fold.addEventListener('toggle', () => { timeOpen = fold.open; }, { signal });
    const summary = times
      ? `Your time each day · ${DAY_NAMES.map((n, k) => `${n.slice(0, 3)} ${times[k] == null ? '–' : times[k]}`).join(', ')}`
      : 'Your time each day · not set';
    fold.appendChild(el('summary', { text: summary }));
    fold.appendChild(el('p', { class: 'field-hint', text: isHearth()
      ? 'Give each day the minutes you have. Busy days get less; the rest go to days with room, like the weekend.'
      : 'Part of Hearth: give each day the minutes you have, and the week fits around them.' }));
    const grid = el('div', { class: 'upkeep-time-grid' });
    DAY_NAMES.forEach((name, k) => {
      const id = `upkeep-time-${k}`;
      const s = el('select', { id });
      s.appendChild(el('option', { value: '', text: 'No limit' }));
      for (const m of TIME_CHOICES) s.appendChild(el('option', { value: String(m), text: m >= 60 ? `${m / 60 === Math.floor(m / 60) ? m / 60 : (m / 60).toFixed(1)} hour${m === 60 ? '' : 's'}` : `${m} min` }));
      s.value = times && times[k] != null ? String(times[k]) : '';
      s.addEventListener('change', () => {
        if (!isHearth()) {
          s.value = times && times[k] != null ? String(times[k]) : '';
          showHearthCard('upkeepWeek');
          return;
        }
        const next = times ? times.slice() : Array(7).fill(null);
        next[k] = s.value === '' ? null : Number(s.value);
        times = next.every((x) => x == null) ? null : next;
        writeWeekTime(times);
        paint();
        const again = document.getElementById(id);
        if (again) again.focus();
        say(`${name}: ${s.value === '' ? 'no limit' : `${s.value} minutes`}.`);
      }, { signal });
      const row = el('div', { class: 'upkeep-time-row' });
      row.append(el('label', { for: id, text: name }), s);
      grid.appendChild(row);
    });
    fold.appendChild(grid);
    return fold;
  }

  /** One-offs and seasonal jobs ahead, with Do it this week. */
  function comingPanel() {
    const sec = el('section', { class: 'card', 'aria-labelledby': 'upkeep-coming-h' });
    sec.appendChild(el('h2', { id: 'upkeep-coming-h', text: 'Coming up' }));
    const lastDay = addDaysIso(monday, 6);
    const list = comingUp(jobs, done, lastDay);
    if (!list.length) sec.appendChild(el('p', { class: 'field-hint', text: 'Nothing planned in the next eight weeks.' }));
    else {
      const ul = el('ul', { class: 'upkeep-list' });
      for (const j of list) {
        const li = el('li', { class: 'upkeep-list-row' });
        const words = el('span', { class: 'upkeep-list-words' });
        words.append(el('span', { class: 'upkeep-list-title', text: j.title }), el('span', { class: 'field-hint', text: `${shortDate(j.due_on)} · ${j.minutes} min` }));
        const b = el('button', { type: 'button', class: 'btn btn-small', text: 'Move to this week', 'aria-label': `Move to the week of ${shortDate(monday)}: ${j.title}` });
        b.addEventListener('click', async () => {
          // Onto the day this week with the most room.
          const week = shapeWeek(isHearth() ? fitToTime(applyStandards(jobs), readDailyMinutes()) : applyStandards(jobs), done, { weekStartIso: monday, even: true, capacity: isHearth() ? (times || Array(7).fill(readDailyMinutes())) : null, todayIso: today });
          const roomy = week.days.reduce((a, d) => ((d.cap ?? 600) - d.minutes > (a.cap ?? 600) - a.minutes ? d : a), week.days[0]);
          const out = await moveOneOff(j.id, roomy.iso);
          if (destroyed || !out.ok) return;
          const setDue = (iso) => { jobs = jobs.map((x) => (x.id === j.id ? { ...x, due_on: iso } : x)); };
          setDue(roomy.iso);
          paint();
          showToast(`${j.title}: ${shortDate(roomy.iso)}.`, { undo: async () => {
            const back = await moveOneOff(j.id, out.data.previous);
            if (destroyed || !back.ok) return;
            setDue(out.data.previous);
            paint();
          } });
        }, { signal });
        li.append(words, b);
        ul.appendChild(li);
      }
      sec.appendChild(ul);
    }
    const ways = el('div', { class: 'upkeep-coming-ways' });
    ways.append(el('a', { class: 'btn btn-block', href: `${ROUTES.job}?once=1`, text: 'Add a one-off job' }),
      el('a', { class: 'btn btn-block', href: '#/upkeep-occasion', text: 'Plan for Christmas, Easter or guests' }));
    sec.appendChild(ways);
    return sec;
  }

  Promise.all([loadUpkeep(), syncMoves(today).catch(() => moves)]).then(([res, m]) => {
    if (destroyed) return;
    jobs = res.data.jobs; done = res.data.done;
    moves = m || moves;
    paint();
  });

  return () => { destroyed = true; controller.abort(); };
}
