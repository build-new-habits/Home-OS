// js/views/upkeepSteps.js — 28 Nov 2026 v1
// Phase 46b. A job's steps (#/upkeep-steps?job=<id>), for Do it with me.
//
// Each step is two plain fields: what to do (20 words at most, counted as
// you type) and what done looks like. Move up, move down, take out, add
// one. At most 8. A job with no steps is still a job: Do it with me is
// only offered once it has some.

import { el, field } from '../lib/dom.js';
import { announce } from '../lib/a11y.js';
import { showToast } from '../components/toast.js';
import { createActionBar } from '../components/actionBar.js';
import { loadUpkeep, saveJob } from '../data/upkeep.js';
import { ROUTES } from '../components/upkeepParts.js';

const MAX_STEPS = 8;
const MAX_WORDS = 20;
const words = (t) => (String(t).trim() ? String(t).trim().split(/\s+/).length : 0);

export function render(mountEl) {
  const controller = new AbortController();
  const { signal } = controller;
  let destroyed = false;
  const id = new URLSearchParams(window.location.hash.split('?')[1] || '').get('job');
  let job = null;
  let steps = [];

  const back = el('a', { class: 'back-link', href: `${ROUTES.job}?job=${encodeURIComponent(id || '')}`, text: 'The job' });
  mountEl.appendChild(back);
  const h1 = el('h1', { text: 'Steps' });
  mountEl.appendChild(h1);
  mountEl.appendChild(el('p', { class: 'field-hint', text: 'One action per step, 20 words at most, and what done looks like. Do it with me shows them one at a time.' }));
  const list = el('ol', { class: 'upkeep-steps' });
  const errors = el('p', { class: 'field-error', role: 'alert' });
  const addBtn = el('button', { type: 'button', class: 'btn', text: 'Add a step' });
  mountEl.append(list, errors, addBtn);
  const action = createActionBar({ label: 'Save steps', signal, onClick: save });
  mountEl.appendChild(action.element);

  function paint(focusIndex = null, focusWhat = 'text') {
    list.replaceChildren();
    steps.forEach((st, k) => {
      const li = el('li', { class: 'card upkeep-step-edit' });
      li.appendChild(el('h2', { class: 'upkeep-step-n', text: `Step ${k + 1}` }));
      const text = el('textarea', { id: `step-${k}-text`, rows: '2', 'aria-describedby': `step-${k}-count` });
      text.value = st.text;
      const count = el('p', { id: `step-${k}-count`, class: 'field-hint', 'aria-live': 'polite' });
      const sync = () => {
        const n = words(text.value);
        count.textContent = n > MAX_WORDS ? `${n} words: ${n - MAX_WORDS} over the 20` : `${n} of 20 words`;
        count.classList.toggle('is-over', n > MAX_WORDS);
      };
      text.addEventListener('input', () => { st.text = text.value; sync(); }, { signal });
      sync();
      const doneWhen = el('input', { id: `step-${k}-done`, type: 'text', maxlength: '80', autocomplete: 'off', value: st.done_when });
      doneWhen.addEventListener('input', () => { st.done_when = doneWhen.value; }, { signal });
      li.append(field('What to do', text, count), field('Done when…', doneWhen));
      const row = el('div', { class: 'upkeep-job-buttons' });
      const up = el('button', { type: 'button', class: 'btn btn-small', text: 'Move up', 'aria-label': `Move step ${k + 1} up` });
      up.disabled = k === 0;
      up.addEventListener('click', () => { [steps[k - 1], steps[k]] = [steps[k], steps[k - 1]]; paint(k - 1, 'up'); announce(`Step ${k + 1} is now step ${k}.`); }, { signal });
      const down = el('button', { type: 'button', class: 'btn btn-small', text: 'Move down', 'aria-label': `Move step ${k + 1} down` });
      down.disabled = k === steps.length - 1;
      down.addEventListener('click', () => { [steps[k + 1], steps[k]] = [steps[k], steps[k + 1]]; paint(k + 1, 'down'); announce(`Step ${k + 1} is now step ${k + 2}.`); }, { signal });
      const out = el('button', { type: 'button', class: 'btn btn-small btn-quiet', text: 'Take out', 'aria-label': `Take out step ${k + 1}` });
      out.addEventListener('click', () => {
        const removed = steps.splice(k, 1)[0];
        paint(Math.max(0, k - 1));
        showToast(`Step ${k + 1} taken out.`, { undo: () => { steps.splice(k, 0, removed); paint(k); } });
      }, { signal });
      row.append(up, down, out);
      li.appendChild(row);
      list.appendChild(li);
    });
    addBtn.disabled = steps.length >= MAX_STEPS;
    addBtn.textContent = steps.length >= MAX_STEPS ? 'Eight steps is the most' : 'Add a step';
    if (focusIndex != null) {
      const target = focusWhat === 'text' ? document.getElementById(`step-${focusIndex}-text`)
        : list.children[focusIndex] && list.children[focusIndex].querySelector(focusWhat === 'up' ? 'button' : 'button:nth-child(2)');
      if (target && !target.disabled) target.focus();
      else { const t = document.getElementById(`step-${focusIndex}-text`); if (t) t.focus(); }
    }
  }

  addBtn.addEventListener('click', () => {
    if (steps.length >= MAX_STEPS) return;
    steps.push({ text: '', done_when: '' });
    paint(steps.length - 1);
  }, { signal });

  async function save() {
    const clean = steps.map((s) => ({ text: s.text.trim().replace(/\s+/g, ' '), done_when: s.done_when.trim().replace(/[.\s]+$/, '') }))
      .filter((s) => s.text);
    const over = clean.findIndex((s) => words(s.text) > MAX_WORDS);
    if (over >= 0) { errors.textContent = `Step ${over + 1} is over 20 words. Split it into two steps.`; document.getElementById(`step-${over}-text`)?.focus(); return; }
    const noSignal = clean.findIndex((s) => !s.done_when);
    if (noSignal >= 0) { errors.textContent = `Step ${noSignal + 1} needs “Done when…”, so you know when to move on.`; document.getElementById(`step-${noSignal}-done`)?.focus(); return; }
    errors.textContent = '';
    const res = await saveJob({ ...job, steps: clean });
    if (destroyed) return;
    if (!res.ok) { errors.textContent = res.error.message; return; }
    window.location.hash = `${ROUTES.room}?room=${job.room}`;
    showToast(clean.length ? `Saved ${clean.length} ${clean.length === 1 ? 'step' : 'steps'} for ${job.title}. Do it with me is ready.` : `${job.title} has no steps now.`);
  }

  loadUpkeep().then((res) => {
    if (destroyed) return;
    job = res.data.jobs.find((j) => j.id === id) || null;
    if (!job) {
      list.replaceWith(el('p', { class: 'card', text: 'That job is not here any more.' }));
      addBtn.hidden = true; action.element.hidden = true;
      return;
    }
    h1.textContent = `Steps: ${job.title}`;
    steps = (job.steps || []).map((s) => ({ text: s.text || '', done_when: s.done_when || '' }));
    if (!steps.length) steps.push({ text: '', done_when: '' });
    paint();
  });

  return () => { destroyed = true; controller.abort(); };
}
