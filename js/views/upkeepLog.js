// js/views/upkeepLog.js — 14 Dec 2026 v2
// v2: "‹ Upkeep", not "‹ Today" (the app's Today is a different place; friction trace N5).
// Phase 46. Upkeep › Did something else? (#/upkeep-log)
//
// Every job, by room, one tap to count it done today, with Undo. This is
// what keeps the bars honest when life doesn't follow the plan (zero drift,
// UPKEEP_EXCELLENCE_REVIEW.md fix 3).

import { el } from '../lib/dom.js';
import { showToast } from '../components/toast.js';
import { createActionBar } from '../components/actionBar.js';
import { loadUpkeep, markDone, undoDone } from '../data/upkeep.js';
import { myRooms, roomName } from '../data/homeRooms.js';
import { ROUTES, isoToday } from '../components/upkeepParts.js';

export function render(mountEl) {
  const controller = new AbortController();
  const { signal } = controller;
  let destroyed = false;
  const today = isoToday();
  let jobs = []; let done = [];

  mountEl.appendChild(el('a', { class: 'back-link', href: ROUTES.today, text: 'Upkeep' }));
  mountEl.appendChild(el('h1', { text: 'What did you do?' }));
  mountEl.appendChild(el('p', { class: 'field-hint', text: 'Tap a job to count it as done today. Undo is on the message that follows.' }));
  const body = el('div', { class: 'upkeep' });
  mountEl.appendChild(body);
  mountEl.appendChild(createActionBar({ label: 'Back to today', href: ROUTES.today, signal }).element);

  function paint() {
    body.replaceChildren();
    const doneToday = new Set(done.filter((d) => d.on === today && (d.kind === 'full' || d.kind === 'part')).map((d) => d.job_id));
    const live = jobs.filter((j) => !j.archived);
    if (!live.length) {
      body.appendChild(el('p', { class: 'card', text: 'No jobs yet. Set up your home from Today, or add a job.' }));
      return;
    }
    for (const room of myRooms().map((r) => r.key)) {
      const inRoom = live.filter((j) => j.room === room).sort((a, b) => a.title.localeCompare(b.title));
      if (!inRoom.length) continue;
      body.appendChild(el('h2', { text: roomName(room) }));
      const list = el('ul', { class: 'upkeep-list' });
      for (const job of inRoom) {
        const li = el('li', { class: 'upkeep-list-row' });
        const words = el('span', { class: 'upkeep-list-words' });
        words.appendChild(el('span', { class: 'upkeep-list-title', text: job.title }));
        if (doneToday.has(job.id)) words.appendChild(el('span', { class: 'field-hint', text: 'Done today' }));
        li.appendChild(words);
        if (!doneToday.has(job.id)) {
          const b = el('button', { type: 'button', class: 'btn btn-small', text: 'Done', 'aria-label': `Count as done: ${job.title}` });
          b.addEventListener('click', async () => {
            const res = await markDone(job.id, 'full', today);
            if (destroyed || !res.ok) return;
            done = res.data.done; paint();
            showToast(`Done: ${job.title}.`, { undo: async () => {
              const back = await undoDone(job.id, today, res.data.previous);
              if (destroyed || !back.ok) return;
              done = back.data.done; paint();
            } });
          }, { signal });
          li.appendChild(b);
        }
        list.appendChild(li);
      }
      body.appendChild(list);
    }
  }

  loadUpkeep().then((res) => {
    if (destroyed) return;
    jobs = res.data.jobs; done = res.data.done;
    paint();
  });

  return () => { destroyed = true; controller.abort(); };
}
