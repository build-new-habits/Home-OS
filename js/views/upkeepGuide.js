// js/views/upkeepGuide.js — 28 Nov 2026 v1
// Phase 46. Do it with me (#/upkeep-guide?job=<id>&v=full|quick).
//
// Cook mode for cleaning: one step at a time in large type, what "done"
// looks like, a quiet timer, Back a step, Stop here, Next or Finish.
// Stopping partway still counts (a part done, the bar back to halfway).
// Stopping on step 1 records nothing. The end shows the stamp, then
// Running low (Hearth): supplies go on the household part of the list.
//
// It is a page, not the recipe cook-mode overlay (components/cookMode.js):
// that one is built around a meal's ingredients and timers. This reuses its
// look (cook-instruction, cook-progress) and keeps cleaning's own words.

import { el } from '../lib/dom.js';
import { announce } from '../lib/a11y.js';
import { showToast } from '../components/toast.js';
import { showCompletionStamp } from '../components/completionStamp.js';
import { showHearthCard } from '../components/hearthCard.js';
import { loadHearth, isHearth } from '../data/hearth.js';
import { loadUpkeep, markDone, undoDone, addSupplies } from '../data/upkeep.js';
import { ROUTES, isoToday } from '../components/upkeepParts.js';

function params() {
  const q = (window.location.hash.split('?')[1] || '');
  const sp = new URLSearchParams(q);
  return { id: sp.get('job'), version: sp.get('v') === 'quick' ? 'quick' : 'full' };
}

export function render(mountEl) {
  const controller = new AbortController();
  const { signal } = controller;
  let destroyed = false;
  let ticker = null;
  const today = isoToday();
  const { id, version } = params();
  const startedAt = Date.now();
  let index = 0;

  mountEl.appendChild(el('a', { class: 'back-link', href: ROUTES.today, text: 'Close' }));
  const body = el('div', { class: 'upkeep-guide' });
  body.appendChild(el('p', { class: 'field-hint', text: 'Getting the steps…' }));
  mountEl.appendChild(body);
  loadHearth();

  function elapsed() {
    const s = Math.floor((Date.now() - startedAt) / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  function steps(job) {
    return (version === 'quick' && job.quick && job.quick.steps && job.quick.steps.length ? job.quick.steps : job.steps) || [];
  }
  function titleOf(job) { return version === 'quick' && job.quick ? job.quick.title : job.title; }

  function paintStep(job, focus) {
    const list = steps(job);
    const st = list[index];
    body.replaceChildren();
    const h1 = el('h1', { text: titleOf(job), tabindex: '-1' });
    const head = el('div', { class: 'upkeep-guide-head' });
    const time = el('span', { class: 'field-hint upkeep-guide-time' });
    time.append(el('span', { class: 'visually-hidden', text: 'Time so far: ' }), el('span', { class: 'upkeep-guide-clock', text: elapsed() }));
    head.append(el('p', { class: 'upkeep-guide-count', text: `Step ${index + 1} of ${list.length}` }), time);
    const progress = el('div', { class: 'cook-progress', 'aria-hidden': 'true' });
    const fill = el('span', { class: 'cook-progress-fill' });
    fill.style.width = `${Math.round(((index + 1) / list.length) * 100)}%`;
    progress.appendChild(fill);
    const card = el('div', { class: 'card upkeep-guide-step', role: 'status', 'aria-live': 'polite' });
    const instruction = el('p', { class: 'cook-instruction', text: st.text });
    const signalLine = el('p', { class: 'upkeep-guide-signal' });
    signalLine.append(el('strong', { text: 'Done when ' }), document.createTextNode(`${st.done_when}.`));
    card.append(instruction, signalLine);

    const two = el('div', { class: 'upkeep-job-buttons' });
    const back = el('button', { type: 'button', class: 'btn', text: 'Back a step' });
    back.disabled = index === 0;
    back.addEventListener('click', () => { if (index > 0) { index -= 1; paintStep(job, true); } }, { signal });
    const stop = el('button', { type: 'button', class: 'btn', text: 'Stop here' });
    stop.addEventListener('click', () => stopHere(job), { signal });
    two.append(back, stop);
    const note = el('p', { class: 'field-hint', text: 'Stopping partway still counts. The bar fills back halfway.' });
    const next = el('button', { type: 'button', class: 'btn btn-primary btn-block btn-large', text: index === list.length - 1 ? 'Finish' : 'Next step' });
    next.addEventListener('click', () => {
      if (index < list.length - 1) { index += 1; paintStep(job, true); } else finish(job, 'full');
    }, { signal });
    body.append(h1, head, progress, card, two, note, next);
    if (focus) next.focus();
  }

  async function stopHere(job) {
    if (index === 0) {
      clearInterval(ticker);
      window.location.hash = ROUTES.today;
      showToast('Stopped before starting. Nothing recorded, and it’s still on today.');
      return;
    }
    finish(job, 'part');
  }

  async function finish(job, kind) {
    clearInterval(ticker);
    const res = await markDone(job.id, kind, today);
    if (destroyed) return;
    const list = steps(job);
    const mins = Math.max(1, Math.round((Date.now() - startedAt) / 60000));
    body.replaceChildren();
    const card = el('section', { class: 'card upkeep-guide-end', 'aria-labelledby': 'upkeep-end-h' });
    card.append(el('h1', { id: 'upkeep-end-h', tabindex: '-1', text: titleOf(job) }),
      el('p', { text: kind === 'part'
        ? `Part done, and that still counts: ${index} of ${list.length} steps. The bar is back to halfway.`
        : `All ${list.length} steps, about ${mins} min. The bar is back to Fresh.` }));
    showCompletionStamp(card, { label: kind === 'part' ? 'Part done' : 'Complete' });
    body.appendChild(card);
    const undo = el('button', { type: 'button', class: 'btn btn-quiet', text: 'That wasn’t right: undo' });
    undo.addEventListener('click', async () => {
      if (!res.ok) return;
      await undoDone(job.id, today, res.data.previous);
      if (destroyed) return;
      window.location.hash = ROUTES.today;
      showToast(`${titleOf(job)} is back on today.`);
    }, { signal });
    body.appendChild(undo);

    const supplies = (job.supplies || []).slice(0, 6);
    if (supplies.length) {
      const low = el('section', { class: 'card', 'aria-labelledby': 'upkeep-low-h' });
      const picked = new Set();
      const chips = el('div', { class: 'toggle-group', role: 'group', 'aria-labelledby': 'upkeep-low-h' });
      for (const s of supplies) {
        const b = el('button', { type: 'button', class: 'toggle-option', 'aria-pressed': 'false', text: s });
        b.addEventListener('click', () => {
          if (picked.has(s)) picked.delete(s); else picked.add(s);
          b.setAttribute('aria-pressed', String(picked.has(s)));
        }, { signal });
        chips.appendChild(b);
      }
      const add = el('button', { type: 'button', class: 'btn', text: 'Add to Shop' });
      add.addEventListener('click', async () => {
        if (!isHearth()) { await showHearthCard('upkeepSupplies'); return; }
        if (!picked.size) { showToast('Nothing picked yet. Tap any that are nearly out.'); return; }
        add.disabled = true;
        const out = await addSupplies([...picked]);
        if (destroyed) return;
        add.disabled = false;
        const words = out.data.added.length ? `Added to Shop: ${out.data.added.join(', ')}.` : '';
        const missing = out.data.notAdded.length ? ` Not added yet: ${out.data.notAdded.join(', ')}. Add them in Shop when there’s a signal.` : '';
        showToast((words + missing).trim());
      }, { signal });
      low.append(el('h2', { id: 'upkeep-low-h', text: 'Running low on anything?' }),
        el('p', { class: 'field-hint', text: 'Tap any that are nearly out. They go on the household part of the shopping list.' }), chips, add);
      body.appendChild(low);
    }
    body.appendChild(el('a', { class: 'btn btn-primary btn-block', href: ROUTES.today, text: 'Back to today' }));
    card.querySelector('h1').focus();
    announce(kind === 'part' ? 'Saved as part done. That still counts.' : `${titleOf(job)}: complete.`);
  }

  loadUpkeep().then((res) => {
    if (destroyed) return;
    const job = (res.data.jobs || []).find((j) => j.id === id);
    if (!job || !steps(job).length) {
      body.replaceChildren(el('h1', { text: 'Do it with me' }),
        el('p', { text: 'This job has no steps yet. Mark it done from Today when it’s done.' }),
        el('a', { class: 'btn btn-primary btn-block', href: ROUTES.today, text: 'Back to today' }));
      return;
    }
    paintStep(job, false);
    body.querySelector('h1').focus();
    ticker = setInterval(() => {
      const clock = body.querySelector('.upkeep-guide-clock');
      if (clock) clock.textContent = elapsed();
    }, 1000);
  });

  return () => { destroyed = true; clearInterval(ticker); controller.abort(); };
}
