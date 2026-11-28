// js/views/upkeepSetup.js — 28 Nov 2026 v1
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
import { loadContent } from '../data/upkeep.js';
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

  const rooms = el('section', { class: 'card', 'aria-label': 'Rooms' });
  const toggles = el('section', { class: 'card', 'aria-label': 'Who and what' });
  const bins = el('section', { class: 'card', 'aria-labelledby': 'upkeep-bin-label' });
  const total = el('p', { class: 'card upkeep-total', role: 'status', 'aria-live': 'polite' });
  mountEl.append(rooms, toggles, bins, total);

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
    total.textContent = `That’s ${jobs.length} jobs, about ${hoursWords(mins)} a week, spread over seven days. Most days are 15 to 45 minutes.`;
  }

  rooms.append(stepper('bedrooms', 'Bedrooms', 0, 6), stepper('bathrooms', 'Bathrooms and toilets', 1, 4));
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
    sum();
  });

  return () => controller.abort();
}
