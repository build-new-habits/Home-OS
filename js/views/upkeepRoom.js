// js/views/upkeepRoom.js — 28 Nov 2026 v2
// v2 (46b): says who is on a job, when someone is.
// Phase 46. One room's jobs (#/upkeep-room?room=kitchen).
//
// Every job in the room with its bar and when it comes round. Each opens
// the job to change it. Mark done is here too, with Undo.

import { el } from '../lib/dom.js';
import { showToast } from '../components/toast.js';
import { createActionBar } from '../components/actionBar.js';
import { loadUpkeep, markDone, undoDone, ROOM_LABELS } from '../data/upkeep.js';
import { freshness, fineUntil } from '../lib/choreCoach.js';
import { ROUTES, freshnessBar, tierChip, roomIcon, isoToday, loadPeople, personName } from '../components/upkeepParts.js';

function roomParam() {
  const v = new URLSearchParams(window.location.hash.split('?')[1] || '').get('room');
  return ROOM_LABELS[v] ? v : 'kitchen';
}

function everyWords(job) {
  if (job.schedule_mode === 'fixed') return job.weekdays && job.weekdays.length ? 'On a set day each week' : 'Set day not chosen yet';
  const d = job.interval_days;
  if (d === 1) return 'Every day';
  if (d === 7) return 'Every week';
  if (d === 14) return 'Every fortnight';
  if (d % 30 === 0) return d === 30 ? 'Every month' : `Every ${d / 30} months`;
  return `Every ${d} days`;
}

export function render(mountEl) {
  const controller = new AbortController();
  const { signal } = controller;
  let destroyed = false;
  const today = isoToday();
  const room = roomParam();
  let jobs = []; let done = []; let members = [];

  mountEl.appendChild(el('a', { class: 'back-link', href: ROUTES.rooms, text: 'Rooms' }));
  const h1 = el('h1', { class: 'upkeep-room-head' });
  h1.append(roomIcon(room), document.createTextNode(ROOM_LABELS[room]));
  mountEl.appendChild(h1);
  const body = el('div', { class: 'upkeep' });
  mountEl.appendChild(body);
  mountEl.appendChild(createActionBar({ label: `Add a job to ${ROOM_LABELS[room].toLowerCase()}`, href: `${ROUTES.job}?room=${room}`, signal }).element);

  function paint() {
    body.replaceChildren();
    const inRoom = jobs.filter((j) => j.room === room && !j.archived && !j.due_on)
      .map((j) => ({ job: j, f: freshness(j, done, today) }))
      .sort((a, b) => (b.f.value ?? -1) - (a.f.value ?? -1) || a.job.title.localeCompare(b.job.title));
    if (!inRoom.length) { body.appendChild(el('p', { class: 'card', text: 'No jobs in this room yet.' })); return; }
    const doneToday = new Set(done.filter((d) => d.on === today && (d.kind === 'full' || d.kind === 'part')).map((d) => d.job_id));
    for (const { job, f } of inRoom) {
      const card = el('article', { class: 'card upkeep-job', 'aria-labelledby': `job-${job.id}` });
      const top = el('div', { class: 'upkeep-job-top' });
      const names = el('div', { class: 'upkeep-job-names' });
      names.append(el('h2', { id: `job-${job.id}`, class: 'upkeep-job-title', text: job.title }),
        el('span', { class: 'field-hint', text: `${job.minutes} min · ${everyWords(job)}${personName(members, job.assignee_member_id) ? ` · ${personName(members, job.assignee_member_id)} is on it` : ''}` }));
      top.append(names, tierChip(job.tier));
      card.append(top, freshnessBar(f.value, { guess: f.guess, name: job.title }));
      if (f.value != null && f.value < 0.8) card.appendChild(el('p', { class: 'field-hint', text: fineUntil(job, f.value, today) }));
      const buttons = el('div', { class: 'upkeep-job-buttons' });
      buttons.appendChild(el('a', { class: 'btn', href: `${ROUTES.job}?job=${encodeURIComponent(job.id)}`, text: 'Change', 'aria-label': `Change: ${job.title}` }));
      const b = el('button', { type: 'button', class: 'btn btn-done', 'aria-pressed': String(doneToday.has(job.id)),
        text: doneToday.has(job.id) ? 'Done today' : 'Mark done', 'aria-label': `${doneToday.has(job.id) ? 'Done today' : 'Mark done'}: ${job.title}` });
      if (doneToday.has(job.id)) b.disabled = true;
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
      buttons.appendChild(b);
      card.appendChild(buttons);
      body.appendChild(card);
    }
  }

  Promise.all([loadUpkeep(), loadPeople()]).then(([res, people]) => {
    if (destroyed) return;
    jobs = res.data.jobs; done = res.data.done; members = people.members;
    paint();
  });

  return () => { destroyed = true; controller.abort(); };
}
