// js/views/upkeepWeek.js — 28 Nov 2026 v1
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
import { loadUpkeep } from '../data/upkeep.js';
import { shapeWeek, addDaysIso, weekdayOf } from '../lib/choreCoach.js';
import { ROUTES, upkeepTabs, isoToday } from '../components/upkeepParts.js';

const LIGHT_KEY = 'home-os-upkeep-light-days';

function readLight() {
  try { const v = JSON.parse(globalThis.localStorage.getItem(LIGHT_KEY) || '[]'); return Array.isArray(v) ? v.filter(Number.isInteger) : []; } catch { return []; }
}
function writeLight(days) { try { globalThis.localStorage.setItem(LIGHT_KEY, JSON.stringify(days)); } catch { /* fine */ } }

export function render(mountEl) {
  const controller = new AbortController();
  const { signal } = controller;
  let destroyed = false;
  const today = isoToday();
  const monday = addDaysIso(today, 7 - weekdayOf(today));
  let jobs = []; let done = [];
  let even = true;
  let light = readLight();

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
    if (!jobs.length) {
      body.appendChild(el('p', { class: 'card', text: 'No jobs yet. Set up your home from Today and the week fills itself.' }));
      return;
    }
    const asFalls = shapeWeek(jobs, done, { weekStartIso: monday, even: false });
    const shaped = even ? shapeWeek(jobs, done, { weekStartIso: monday, even: true, lightDays: light }) : asFalls;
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
    body.appendChild(card);

    const max = Math.max(1, ...asFalls.days.map((d) => d.minutes));
    for (const d of shaped.days) {
      const day = el('article', { class: 'card upkeep-day', 'aria-labelledby': `day-${d.index}` });
      const head = el('div', { class: 'upkeep-plan-head' });
      const h = el('h3', { id: `day-${d.index}`, text: d.name });
      if (d.light) h.appendChild(el('span', { class: 'field-hint', text: ' · light day' }));
      head.append(h, el('span', { class: 'upkeep-day-mins', text: `${d.minutes} min` }));
      const bar = el('div', { class: 'upkeep-daybar', 'aria-hidden': 'true' });
      const fill = el('span');
      fill.style.width = `${Math.round((d.minutes / max) * 100)}%`;
      bar.appendChild(fill);
      day.append(head, bar, el('p', { class: 'field-hint', text: d.jobs.length ? d.jobs.map((j) => j.title).join(' · ') : 'Nothing due' }));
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
  }

  loadUpkeep().then((res) => {
    if (destroyed) return;
    jobs = res.data.jobs; done = res.data.done;
    paint();
  });

  return () => { destroyed = true; controller.abort(); };
}
