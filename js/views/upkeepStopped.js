// js/views/upkeepStopped.js — 1 Dec 2026 v1
// Jobs you've stopped (#/upkeep-stopped, ?room=<room> for one room).
// Graeme, 1 Dec 2026: "I also accidentally removed something I can't undo.
// This ain't so cool." Stopping a job never deleted it (its history is
// kept), but once the Undo toast had gone there was no way back. Now:
//   • every stopped job, by room, with how often it came round;
//   • Bring back, one tap, with Undo;
//   • a job whose room was removed comes back in Whole house, and says so.

import { el } from '../lib/dom.js';
import { announce } from '../lib/a11y.js';
import { showToast } from '../components/toast.js';
import { loadUpkeep, archiveJob, saveJob, stoppedJobs, isPetJob } from '../data/upkeep.js';
import { myRooms, roomName, syncRooms } from '../data/homeRooms.js';
import { ROUTES, isoToday } from '../components/upkeepParts.js';
import { pageHead } from '../components/pageHead.js';
import { everyWords } from '../data/upkeepRooms.js';

export function render(mountEl) {
  const controller = new AbortController();
  const { signal } = controller;
  let destroyed = false;
  let jobs = [];
  const only = new URLSearchParams(window.location.hash.split('?')[1] || '').get('room');

  mountEl.appendChild(only === 'pets'
    ? el('a', { class: 'back-link', href: ROUTES.pets, text: 'Your pets' })
    : el('a', { class: 'back-link', href: ROUTES.rooms, text: 'Your rooms' }));
  const head = pageHead({ title: only === 'pets' ? 'Pet jobs you’ve stopped' : 'Jobs you’ve stopped',
    sub: 'Nothing here is lost. Bring a job back and it comes round again.' });
  mountEl.appendChild(head.element);
  const body = el('div', { class: 'upkeep' });
  mountEl.appendChild(body);

  async function bringBack(job) {
    const roomGone = !myRooms().some((r) => r.key === job.room);
    const before = { ...job };
    const res = roomGone
      ? await saveJob({ ...job, archived: false, room: 'whole_house' })
      : await archiveJob(job.id, false);
    if (destroyed) return;
    if (!res.ok) { showToast(res.error.message); return; }
    const where = roomGone ? ` It’s in ${roomName('whole_house')} now.` : '';
    await reload();
    showToast(`${job.title} is back.${where}`, { duration: 8000, undo: async () => {
      await saveJob({ ...before, archived: true });
      await reload();
      announce(`${job.title} stopped again.`);
    } });
    const next = body.querySelector('.upkeep-bring-back');
    (next || head.element.querySelector('h1')).focus();
  }

  function paint() {
    body.replaceChildren();
    const gone = stoppedJobs(jobs, isoToday()).filter((j) => !only || (only === 'pets' ? isPetJob(j) : j.room === only));
    if (!gone.length) {
      body.appendChild(el('p', { class: 'card', text: 'Nothing stopped. Every job you have is coming round.' }));
      return;
    }
    const rooms = [...new Set(gone.map((j) => j.room))];
    for (const room of rooms) {
      const live = myRooms().some((r) => r.key === room);
      const h = `stopped-${room}`;
      const sec = el('section', { class: 'row-group', 'aria-labelledby': h }, [
        el('h2', { id: h, class: 'row-group-h', text: live ? roomName(room) : `${roomName(room) || 'A removed room'} (removed)` })]);
      const ul = el('ul', { class: 'row-group-list' });
      for (const j of gone.filter((x) => x.room === room)) {
        const b = el('button', { type: 'button', class: 'btn btn-small upkeep-bring-back', text: 'Bring back', 'aria-label': `Bring back: ${j.title}` });
        b.addEventListener('click', () => bringBack(j), { signal });
        ul.appendChild(el('li', { class: 'upkeep-list-row' }, [el('span', { class: 'upkeep-list-words' }, [
          el('span', { class: 'upkeep-list-title', text: j.title }),
          el('span', { class: 'field-hint', text: `${everyWords(j)} · ${j.minutes} min` })]), b]));
      }
      sec.appendChild(ul);
      body.appendChild(sec);
    }
  }

  async function reload() {
    const res = await loadUpkeep();
    if (destroyed) return;
    jobs = res.data.jobs;
    paint();
  }

  Promise.all([loadUpkeep(), syncRooms()]).then(([res]) => {
    if (destroyed) return;
    jobs = res.data.jobs;
    paint();
  });

  return () => { destroyed = true; controller.abort(); };
}
