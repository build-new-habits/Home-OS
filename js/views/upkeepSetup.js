// js/views/upkeepSetup.js — 13 Dec 2026 v4
// v4: housemates' names for the rota.
// v3:
// v3: a shared house asks how many share, and starts at 15 minutes a day.
// v2 (13 Dec trace): where you live (a house, a flat, a shared house: your
// room); about how long a day; and an honest line that matches the week
// (it said "most days 15 to 45 minutes" and the week then showed 60–77).
// Phase 46. Upkeep › Set up your home, step 1 of 2 (#/upkeep-setup).
//
// Bedrooms and bathrooms, a garden, pets, children, and bin day. Nothing to
// type. A live line says how many jobs that makes and roughly how long a
// week, honestly counted. Skip is always there.
//
// The answers are a draft in memory (components/upkeepParts.js) until step 2
// saves them.

import { el } from '../lib/dom.js';
import { announce } from '../lib/a11y.js';
import { createActionBar } from '../components/actionBar.js';
import { loadContent, DAILY_CHOICES } from '../data/upkeep.js';
import { jobsForHome, weeklyMinutes, DAY_NAMES } from '../lib/choreCoach.js';
import { ROUTES, setupDraft, switchRow } from '../components/upkeepParts.js';

function hoursWords(mins) {
  const h = Math.floor(mins / 60); const m = Math.round((mins % 60) / 5) * 5;
  if (!h) return `${m} minutes`;
  return `${h} ${h === 1 ? 'hour' : 'hours'}${m ? ` ${m} minutes` : ''}`;
}

export function render(mountEl) {
  const controller = new AbortController();
  const { signal } = controller;
  const draft = setupDraft();
  let templates = [];

  mountEl.appendChild(el('a', { class: 'back-link', href: ROUTES.today, text: 'Upkeep' }));
  mountEl.appendChild(el('h1', { text: 'Set up your home' }));
  mountEl.appendChild(el('p', { class: 'field-hint', text: 'Step 1 of 2 · about a minute' }));
  mountEl.appendChild(el('p', { text: 'Tell us about your home and Upkeep sets up the jobs, how long they take and how often they come round. You can change any of it later.' }));

  const where = el('section', { class: 'card', 'aria-labelledby': 'upkeep-where-h' });
  const rooms = el('section', { class: 'card', 'aria-label': 'Rooms' });
  const time = el('section', { class: 'card', 'aria-labelledby': 'upkeep-time-h' });
  const toggles = el('section', { class: 'card', 'aria-label': 'Who and what' });
  const bins = el('section', { class: 'card', 'aria-labelledby': 'upkeep-bin-label' });
  const total = el('p', { class: 'card upkeep-total', role: 'status', 'aria-live': 'polite' });
  mountEl.append(where, rooms, toggles, bins, time, total);

  const action = createActionBar({ label: 'Next: when did you last…?', href: ROUTES.last, signal });
  mountEl.appendChild(action.element);
  mountEl.appendChild(el('a', { class: 'card-link', href: ROUTES.job, text: 'Skip, and add jobs myself' }));

  function stepper(key, label, min, max) {
    const id = `upkeep-${key}`;
    const row = el('div', { class: 'upkeep-stepper' });
    const name = el('span', { id: `${id}-label`, class: 'upkeep-stepper-name', text: label });
    const ctl = el('div', { class: 'upkeep-stepper-ctl', role: 'group', 'aria-labelledby': `${id}-label` });
    const less = el('button', { type: 'button', class: 'btn', 'aria-label': `One fewer: ${label.toLowerCase()}`, text: '−' });
    const value = el('output', { id, 'aria-live': 'polite', text: String(draft[key]) });
    const more = el('button', { type: 'button', class: 'btn', 'aria-label': `One more: ${label.toLowerCase()}`, text: '+' });
    const sync = () => { value.textContent = String(draft[key]); less.disabled = draft[key] <= min; more.disabled = draft[key] >= max; sum(); };
    less.addEventListener('click', () => { draft[key] = Math.max(min, draft[key] - 1); sync(); }, { signal });
    more.addEventListener('click', () => { draft[key] = Math.min(max, draft[key] + 1); sync(); }, { signal });
    ctl.append(less, value, more);
    row.append(name, ctl);
    sync();
    return row;
  }

  function sum() {
    if (!templates.length) { total.textContent = ''; return; }
    const jobs = jobsForHome(templates, draft);
    const mins = weeklyMinutes(jobs);
    const perDay = Math.round(mins / 7);
    const daily = draft.daily || 30;
    total.textContent = perDay <= daily
      ? `That’s ${jobs.length} jobs, about ${hoursWords(mins)} a week. Spread out, that’s about ${perDay} minutes a day, inside your ${daily}.`
      : `That’s ${jobs.length} jobs, about ${perDay} minutes a day. With ${daily} minutes a day, the cleaning jobs that keep the house healthy come first and the rest come round a little less often.`;
  }

  // Where you live (v2): three choices, one tap.
  const TYPES = [
    { value: 'house', label: 'A house' },
    { value: 'flat', label: 'A flat' },
    { value: 'shared', label: 'A shared house', hint: 'Your room, and your share of the kitchen and bathroom.' }
  ];
  const typeRow = el('div', { class: 'upkeep-chips', role: 'group', 'aria-labelledby': 'upkeep-where-h' });
  const typeHint = el('p', { class: 'field-hint', id: 'upkeep-where-hint' });
  const paintTypes = () => {
    for (const b of typeRow.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.value === draft.homeType));
    const t = TYPES.find((x) => x.value === draft.homeType);
    typeHint.textContent = (t && t.hint) || '';
    rooms.hidden = draft.homeType === 'shared';
    sharers.hidden = draft.homeType !== 'shared';
    sum();
  };
  for (const t of TYPES) {
    const b = el('button', { type: 'button', class: 'upkeep-chip', 'data-value': t.value, text: t.label });
    b.addEventListener('click', () => {
      draft.homeType = t.value;
      if (t.value === 'shared') {
        Object.assign(draft, { bedrooms: 1, garden: false, kids: false, sharers: draft.sharers || 3 });
        // A student's day is shorter: 15 minutes unless they choose more.
        if (!draft.dailyChosen) {
          draft.daily = 15;
          for (const x of timeRow.querySelectorAll('button')) x.setAttribute('aria-pressed', String(x.textContent === '15'));
        }
      }
      if (t.value === 'flat') draft.garden = false;
      for (const k of ['garden', 'kids']) {
        const sw = toggles.querySelector(`#upkeep-flag-${k}`);
        if (sw) sw.setAttribute('aria-checked', String(Boolean(draft[k])));
      }
      paintTypes();
      announce(`${t.label}.`);
    }, { signal });
    typeRow.appendChild(b);
  }
  where.append(el('h2', { id: 'upkeep-where-h', class: 'upkeep-setup-h', text: 'Where do you live?' }), typeRow, typeHint);

  // About how long a day (v2).
  const timeRow = el('div', { class: 'upkeep-chips', role: 'group', 'aria-labelledby': 'upkeep-time-h' });
  for (const m of DAILY_CHOICES) {
    const b = el('button', { type: 'button', class: 'upkeep-chip', 'aria-pressed': String((draft.daily || 30) === m), 'aria-label': `${m} minutes a day`, text: String(m) });
    b.addEventListener('click', () => {
      draft.daily = m;
      draft.dailyChosen = true;
      for (const x of timeRow.querySelectorAll('button')) x.setAttribute('aria-pressed', String(x === b));
      sum();
      announce(`${m} minutes a day.`);
    }, { signal });
    timeRow.appendChild(b);
  }
  time.append(el('h2', { id: 'upkeep-time-h', class: 'upkeep-setup-h', text: 'About how long a day?' }), timeRow,
    el('p', { class: 'field-hint', text: 'Minutes on a normal day. On a hard day you can tell Upkeep, and it does less.' }));

  rooms.append(stepper('bedrooms', 'Bedrooms', 0, 6), stepper('bathrooms', 'Bathrooms and toilets', 1, 4));
  // v3: how many share the kitchen and bathroom (a shared house).
  if (!draft.sharers) draft.sharers = 3;
  const sharers = el('section', { class: 'card', 'aria-label': 'Who you share with' });
  sharers.appendChild(stepper('sharers', 'People sharing the kitchen and bathroom, you included', 2, 8));
  sharers.appendChild(el('p', { class: 'field-hint', text: 'Shared rooms go on a rota: each week everyone has their rooms, and they move round on Mondays. Your room is always yours.' }));
  const namesIn = el('input', { id: 'upkeep-names', type: 'text', autocomplete: 'off', 'aria-describedby': 'upkeep-names-hint', value: (draft.names || []).join(', ') });
  namesIn.addEventListener('input', () => { draft.names = namesIn.value.split(',').map((x) => x.trim()).filter(Boolean).slice(0, 7); }, { signal });
  sharers.appendChild(el('div', { class: 'field' }, [
    el('label', { for: 'upkeep-names', text: 'Housemates’ first names (optional)' }),
    el('p', { class: 'field-hint', id: 'upkeep-names-hint', text: 'Separate them with commas. They stay on this phone.' }),
    namesIn]));
  where.after(sharers);
  const flag = (key, label, hint) => switchRow(label, hint, draft[key], (on) => {
    draft[key] = on;
    toggles.querySelector(`#upkeep-flag-${key}`).setAttribute('aria-checked', String(on));
    sum();
    announce(`${label}: ${on ? 'yes' : 'no'}.`);
  }, { signal, id: `upkeep-flag-${key}` });
  toggles.append(
    flag('garden', 'A garden or yard', 'Adds outdoor and seasonal jobs.'),
    flag('pets', 'Pets', 'Adds bowls, beds, and hoovering more often.'),
    flag('kids', 'Children at home', 'Adds a few more washes and wipe-downs.')
  );

  const select = el('select', { id: 'upkeep-bin-day', 'aria-describedby': 'upkeep-bin-hint' });
  select.appendChild(el('option', { value: '', text: 'Not sure yet' }));
  DAY_NAMES.forEach((d, k) => select.appendChild(el('option', { value: String(k), text: `${d} morning` })));
  select.value = Number.isInteger(draft.binDay) ? String((draft.binDay + 1) % 7) : '';
  // Bins go out the evening before collection, so the job is the day before.
  select.addEventListener('change', () => {
    draft.binDay = select.value === '' ? null : (Number(select.value) + 6) % 7;
  }, { signal });
  bins.append(el('label', { id: 'upkeep-bin-label', for: 'upkeep-bin-day', text: 'When are the bins collected?' }), select,
    el('p', { id: 'upkeep-bin-hint', class: 'field-hint', text: 'Upkeep puts “Bins out” on the evening before.' }));

  loadContent().then((res) => {
    if (!res.ok) { total.textContent = 'The starter jobs could not load. Check the connection, then come back.'; return; }
    templates = res.data.templates;
    paintTypes();
  });

  return () => controller.abort();
}
