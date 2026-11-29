// js/views/upkeepWeek.js — 29 Nov 2026 v3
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

import { el } from '../lib/dom.js';
import { announce } from '../lib/a11y.js';
import { showToast } from '../components/toast.js';
import { createActionBar } from '../components/actionBar.js';
import { showHearthCard } from '../components/hearthCard.js';
import { loadHearth, isHearth } from '../data/hearth.js';
import { loadUpkeep, readWeekTime, writeWeekTime, moveOneOff } from '../data/upkeep.js';
import { shapeWeek, addDaysIso, weekdayOf, DAY_NAMES } from '../lib/choreCoach.js';
import { ROUTES, upkeepTabs, isoToday } from '../components/upkeepParts.js';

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
  const thisMonday = addDaysIso(today, -weekdayOf(today));
  const wParam = new URLSearchParams((window.location.hash.split('?')[1]) || '').get('w');
  const asked = wParam === null || wParam === '' ? NaN : Number(wParam);
  // No ?w= means next week, as before.
  let offset = Number.isInteger(asked) && asked >= 0 && asked <= MAX_WEEKS ? asked : 1;
  let monday = addDaysIso(thisMonday, offset * 7);
  let jobs = []; let done = [];
  let even = true;
  let light = readLight();
  let times = readWeekTime();
  let timeOpen = false;

  mountEl.appendChild(el('h1', { text: 'Upkeep' }));
  mountEl.appendChild(upkeepTabs('week'));
  const status = el('p', { class: 'visually-hidden', role: 'status', 'aria-live': 'polite' });
  const body = el('div', { class: 'upkeep' });
  mountEl.append(status, body);
  const action = createActionBar({ label: 'Use this week', signal, onClick: () => {
    if (even && !isHearth()) { showHearthCard('upkeepWeek'); return; }
    showToast(even ? 'This week is set. Each day’s jobs show on Today.' : 'Each job shows on Today on the day it comes round.');
  } });
  mountEl.appendChild(action.element);
  loadHearth().then(() => { if (!destroyed) paint(); });

  const say = (w) => { status.textContent = w; announce(w); };

  function paint() {
    body.replaceChildren();
    body.appendChild(weekNav());
    if (!jobs.length) {
      body.appendChild(el('p', { class: 'card', text: 'No jobs yet. Set up your home from Today and the week fills itself.' }));
      return;
    }
    const asFalls = shapeWeek(jobs, done, { weekStartIso: monday, even: false, todayIso: today });
    // Your time each day is Hearth: without it the week is shaped as before.
    const capacity = isHearth() ? times : null;
    const shaped = shapeWeek(jobs, done, { weekStartIso: monday, even, lightDays: even ? light : [], capacity, todayIso: today });
    const card = el('section', { class: 'card', 'aria-labelledby': 'upkeep-week-h' });
    const heavy = asFalls.days.reduce((a, d) => (d.minutes > a.minutes ? d : a), asFalls.days[0]);
    card.append(
      el('h2', { id: 'upkeep-week-h', text: even ? `No day over ${shaped.busiest} minutes` : `${heavy.name} takes ${heavy.minutes} minutes` }),
      el('p', { text: even
        ? `The same ${shaped.total} minutes, spread so hygiene jobs come round more often and no day gets heavy.`
        : 'Each job on the day it comes round. Evening it out keeps on top of it in smaller pieces.' })
    );
    const seg = el('div', { class: 'segmented', role: 'group', 'aria-label': 'Show the week' });
    for (const [value, label] of [[false, 'As it falls'], [true, 'Evened out']]) {
      const b = el('button', { type: 'button', class: 'btn segmented-btn', 'aria-pressed': String(even === value), text: label });
      b.addEventListener('click', () => { even = value; paint(); say(label); }, { signal });
      seg.appendChild(b);
    }
    card.appendChild(seg);
    if (even && !isHearth()) card.appendChild(el('p', { class: 'field-hint', text: 'Evening out is part of Hearth. You can look; Use this week says more.' }));
    if (capacity) {
      card.appendChild(el('p', { class: 'upkeep-week-fit', text: shaped.later.length
        ? `${shaped.later.length} job${shaped.later.length === 1 ? '' : 's'} (${shaped.laterMinutes} min) don’t fit the time you gave. They move to the week after, listed below.`
        : 'Everything fits the time you gave.' }));
    }
    body.appendChild(card);
    body.appendChild(timePanel());

    const max = Math.max(1, ...asFalls.days.map((d) => d.minutes), ...shaped.days.map((d) => d.cap || 0));
    for (const d of shaped.days) {
      const day = el('article', { class: 'card upkeep-day', 'aria-labelledby': `day-${d.index}` });
      const head = el('div', { class: 'upkeep-plan-head' });
      const h = el('h3', { id: `day-${d.index}`, text: `${d.name} ${dayMonth(d.iso)}` });
      if (d.light) h.appendChild(el('span', { class: 'field-hint', text: ' · light day' }));
      head.append(h, el('span', { class: 'upkeep-day-mins', text: d.cap == null ? `${d.minutes} min` : `${d.minutes} of ${d.cap} min` }));
      const bar = el('div', { class: 'upkeep-daybar', 'aria-hidden': 'true' });
      const fill = el('span');
      fill.style.width = `${Math.round((d.minutes / max) * 100)}%`;
      bar.appendChild(fill);
      day.append(head, bar, el('p', { class: 'field-hint', text: d.jobs.length ? d.jobs.map((j) => j.title).join(' · ') : 'Nothing due' }));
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
        el('p', { class: 'field-hint', text: 'Didn’t fit this week. Nothing here is hygiene; each comes round again the week after.' }),
        el('p', { text: shaped.later.map((j) => j.title).join(' · ') }));
      body.appendChild(nx);
    }
    body.appendChild(comingPanel());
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
          const week = shapeWeek(jobs, done, { weekStartIso: monday, even: true, capacity: isHearth() ? times : null, todayIso: today });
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

  loadUpkeep().then((res) => {
    if (destroyed) return;
    jobs = res.data.jobs; done = res.data.done;
    paint();
  });

  return () => { destroyed = true; controller.abort(); };
}
