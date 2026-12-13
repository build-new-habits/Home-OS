// js/views/upkeepLast.js — 13 Dec 2026 v2
// v2: keeps your daily time; plainer words; a short "set up" message.
// Phase 46. Upkeep › Set up your home, step 2 of 2 (#/upkeep-last):
// "When did you last…?" for the five jobs that matter most to start honest.
//
// This week / A while ago / Not sure, as real radio groups. "Not sure" is
// kept as a guess (a dashed bar, labelled) until the job is next done; every
// job not asked about starts as a guess too (honest data: unknown is never
// zero, and a guess is never shown as a fact).

import { el } from '../lib/dom.js';
import { showToast } from '../components/toast.js';
import { createActionBar } from '../components/actionBar.js';
import { loadContent, setUpHome, writeDailyMinutes, readWeekTime, writeWeekTime } from '../data/upkeep.js';
import { ROUTES, setupDraft, clearSetupDraft, isoToday } from '../components/upkeepParts.js';

const ANSWERS = [['week', 'This week'], ['while', 'A while ago'], ['unsure', 'Not sure']];

export function render(mountEl) {
  const controller = new AbortController();
  const { signal } = controller;
  let destroyed = false;
  const draft = setupDraft();

  mountEl.appendChild(el('a', { class: 'back-link', href: ROUTES.setup, text: 'Step 1' }));
  mountEl.appendChild(el('h1', { text: 'When did you last…?' }));
  mountEl.appendChild(el('p', { class: 'field-hint', text: 'Step 2 of 2' }));
  mountEl.appendChild(el('p', { text: 'A rough answer is fine. It helps Upkeep start in the right place. “Not sure” is fine too.' }));
  const form = el('form', { class: 'card upkeep-last', novalidate: '' });
  form.addEventListener('submit', (e) => e.preventDefault(), { signal });
  mountEl.appendChild(form);

  const action = createActionBar({ label: 'Set up my jobs', signal, onClick: async () => {
    action.setDisabled(true);
    action.setLabel('Setting up…');
    writeDailyMinutes(draft.daily || 30);
    if (!readWeekTime()) writeWeekTime(Array(7).fill(draft.daily || 30));
    const res = await setUpHome(draft, draft.answers, isoToday());
    if (destroyed) return;
    if (!res.ok) {
      action.setDisabled(false); action.setLabel('Set up my jobs');
      showToast('The starter jobs could not load. Check the connection and try again.');
      return;
    }
    const guesses = Object.values(draft.answers).filter((a) => a === 'unsure').length;
    clearSetupDraft();
    window.location.hash = ROUTES.today;
    void guesses;
    showToast(`Your ${res.data.jobs.length} jobs are set up.`);
  } });
  mountEl.appendChild(action.element);

  loadContent().then((res) => {
    if (destroyed) return;
    if (!res.ok) { form.appendChild(el('p', { text: 'The starter jobs could not load. Check the connection, then come back.' })); return; }
    const asked = res.data.templates.filter((t) => t.ask);
    for (const t of asked) {
      if (!draft.answers[t.id]) draft.answers[t.id] = 'unsure';
      const fs = el('fieldset', { class: 'upkeep-last-q' });
      fs.appendChild(el('legend', { text: t.title }));
      const row = el('div', { class: 'upkeep-radios' });
      for (const [value, label] of ANSWERS) {
        const id = `last-${t.id}-${value}`;
        const input = el('input', { type: 'radio', name: `last-${t.id}`, id, value });
        if (draft.answers[t.id] === value) input.checked = true;
        input.addEventListener('change', () => { draft.answers[t.id] = value; }, { signal });
        const lab = el('label', { for: id, class: 'upkeep-radio' });
        lab.append(input, el('span', { text: label }));
        row.appendChild(lab);
      }
      fs.appendChild(row);
      form.appendChild(fs);
    }
  });

  return () => { destroyed = true; controller.abort(); };
}
