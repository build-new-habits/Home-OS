// js/views/upkeepRooms.js — 16 Dec 2026 v4
// v4: a new room opens after the sheet has closed (detailSheet v5), so the late back step can't undo it.
// v3: Jobs you’ve stopped, at the foot, when there are any.
// v2 (Graeme: "I need to be able to edit rooms ... I also have extra rooms
// ... and we call it different names"). From the canvas, "Your rooms":
//   • Your pets and Times of year, first;
//   • one row per room you have: its name (yours), how tidy, how many jobs.
//     Tap a room, then Edit, to rename or remove it;
//   • + Add a room, a name, and it's yours to fill.
// Phase 46. Upkeep › Rooms (#/upkeep-rooms).

import { readStandards, applyStandards, STANDARDS } from '../data/upkeepRooms.js';
import { el } from '../lib/dom.js';
import { announce } from '../lib/a11y.js';
import { stoppedJobs, loadUpkeep } from '../data/upkeep.js';
import { myRooms, addRoom, syncRooms, readPets, PET_TYPES } from '../data/homeRooms.js';
import { freshness } from '../lib/choreCoach.js';
import { ROUTES, roomIcon, isoToday } from '../components/upkeepParts.js';
import { pageHead, linkRow } from '../components/pageHead.js';
import { openDetailSheet, afterSheetsClose } from '../components/detailSheet.js';

export function render(mountEl) {
  const controller = new AbortController();
  const { signal } = controller;
  let destroyed = false;
  const today = isoToday();
  let jobs = []; let done = [];

  mountEl.appendChild(el('a', { class: 'back-link', href: ROUTES.today, text: 'Upkeep' }));
  const head = pageHead({ title: 'Your rooms', sub: 'Name them your way. Each room has its own jobs.' });
  mountEl.appendChild(head.element);
  const body = el('div', { class: 'upkeep' });
  mountEl.appendChild(body);

  function paint() {
    body.replaceChildren();
    const pets = readPets();
    const petWords = pets.length ? pets.map((p) => (PET_TYPES.find((t) => t.value === p) || {}).label).filter(Boolean).join(', ') : 'Who lives with you, and what they need';
    const yearCount = jobs.filter((j) => !j.archived && !j.due_on && Array.isArray(j.months) && j.months.length && j.interval_days >= 150).length;
    body.appendChild(el('section', { class: 'row-group' }, [el('ul', { class: 'row-group-list' }, [
      linkRow({ href: ROUTES.pets, title: 'Your pets', sub: petWords }).element,
      linkRow({ href: ROUTES.year, title: 'Times of year', sub: yearCount ? `${yearCount} garden and house ${yearCount === 1 ? 'job' : 'jobs'} through the year` : 'Garden and house jobs that come round once a year' }).element
    ])]));

    const standards = readStandards();
    const live = applyStandards(jobs.filter((j) => !j.archived && !j.due_on), standards);
    const section = el('section', { class: 'row-group', 'aria-labelledby': 'rooms-h' }, [el('h2', { id: 'rooms-h', class: 'row-group-h', text: 'Rooms' })]);
    const list = el('ul', { class: 'row-group-list' });
    for (const r of myRooms()) {
      const inRoom = live.filter((j) => j.room === r.key);
      // A built-in room you have no jobs in stays out of the way; yours always shows.
      if (!inRoom.length && !r.custom) continue;
      const guesses = inRoom.filter((j) => freshness(j, done, today).guess).length;
      const tidy = (STANDARDS.find((s) => s.value === (standards[r.key] || 'usual')) || {}).label;
      const sub = [`How tidy: ${tidy}`, `${inRoom.length} ${inRoom.length === 1 ? 'job' : 'jobs'}`,
        guesses ? `${guesses} ${guesses === 1 ? 'is a guess' : 'are guesses'}` : ''].filter(Boolean).join(' · ');
      const a = el('a', { class: 'row-link upkeep-room-link', href: `${ROUTES.room}?room=${encodeURIComponent(r.key)}` }, [
        roomIcon(r.key),
        el('span', { class: 'row-text' }, [el('span', { class: 'row-title', text: r.name }), el('span', { class: 'row-sub', text: sub })]),
        el('span', { class: 'row-chev', 'aria-hidden': 'true', text: '›' })
      ]);
      list.appendChild(el('li', {}, [a]));
    }
    section.appendChild(list);
    body.appendChild(section);

    const add = el('button', { type: 'button', class: 'shop-add-row upkeep-add-room', 'aria-haspopup': 'dialog', text: '+ Add a room' });
    add.addEventListener('click', () => openAdd(add), { signal });
    body.append(add, el('p', { class: 'field-hint', text: 'Tap a room, then Edit, to rename it or remove it. No utility room? Remove it, and its jobs go with it.' }));
    // 1 Dec 2026: anything stopped can come back, long after the Undo has gone.
    const gone = stoppedJobs(jobs, today);
    if (gone.length) {
      body.appendChild(el('section', { class: 'row-group' }, [el('ul', { class: 'row-group-list' }, [
        linkRow({ href: ROUTES.stopped, title: 'Jobs you’ve stopped', sub: `${gone.length} ${gone.length === 1 ? 'job' : 'jobs'}. Nothing is lost: bring any back.` }).element])]));
    }
  }

  function openAdd(opener) {
    openDetailSheet({ title: 'Add a room', returnFocusTo: opener, build(sheet, api) {
      const form = el('form', { class: 'upkeep-room-form', novalidate: '' });
      const input = el('input', { id: 'new-room-name', type: 'text', maxlength: '40', autocomplete: 'off', placeholder: 'Snug, Study, Garden room…' });
      const err = el('p', { id: 'new-room-err', class: 'field-error', role: 'alert' });
      form.append(el('div', { class: 'field' }, [el('label', { for: 'new-room-name', text: 'What do you call it?' }), input, err]),
        el('button', { type: 'submit', class: 'btn btn-primary btn-block', text: 'Add the room' }));
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const res = await addRoom(input.value);
        if (!res.ok) { err.textContent = res.error.message; input.setAttribute('aria-invalid', 'true'); input.setAttribute('aria-describedby', 'new-room-err'); input.focus(); return; }
        api.close();
        announce(`${res.data.name} added. Add its jobs next.`);
        afterSheetsClose(() => { window.location.hash = `${ROUTES.room}?room=${encodeURIComponent(res.data.key)}`; });
      });
      sheet.appendChild(form);
      setTimeout(() => input.focus(), 0);
    } });
  }

  Promise.all([loadUpkeep(), syncRooms()]).then(([res]) => {
    if (destroyed) return;
    jobs = res.data.jobs; done = res.data.done;
    if (!jobs.length) {
      body.appendChild(el('p', { class: 'card', text: 'No rooms yet. Set up your home from Today.' }));
      return;
    }
    paint();
  });

  return () => { destroyed = true; controller.abort(); };
}
