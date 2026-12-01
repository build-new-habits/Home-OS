// js/views/upkeepRooms.js — 28 Nov 2026 v1
// Phase 46. Upkeep › Rooms (#/upkeep-rooms). How each room is doing.
//
// How the bars work, then one card per room: its icon, its name, the bar of
// its most-ready job, and what's next. Each card opens the room's jobs.

import { readStandards, applyStandards, STANDARDS } from '../data/upkeepRooms.js';
import { el } from '../lib/dom.js';
import { createActionBar } from '../components/actionBar.js';
import { loadUpkeep, ROOM_LABELS, ROOM_ORDER } from '../data/upkeep.js';
import { freshness, stateLabel } from '../lib/choreCoach.js';
import { ROUTES, upkeepTabs, freshnessBar, roomIcon, isoToday } from '../components/upkeepParts.js';

export function render(mountEl) {
  const controller = new AbortController();
  const { signal } = controller;
  let destroyed = false;
  const today = isoToday();

  mountEl.appendChild(el('h1', { text: 'Upkeep' }));
  mountEl.appendChild(upkeepTabs('rooms'));
  const key = el('section', { class: 'card', 'aria-labelledby': 'upkeep-key-h' });
  key.append(el('h2', { id: 'upkeep-key-h', text: 'How the bars work' }),
    el('p', { text: 'Tap a room to choose how tidy you like it, and the pace of each job in it. A bar fills as time passes since a job was done. Full means ready when you are. A dashed bar is a guess until you next do the job. Nothing turns red, and nothing counts against you.' }));
  const legend = el('div', { class: 'upkeep-legend', 'aria-hidden': 'true' });
  for (const v of [0.1, 0.6, 0.85, 1]) legend.appendChild(freshnessBar(v, { compact: true }));
  key.appendChild(legend);
  const body = el('div', { class: 'upkeep' });
  mountEl.append(key, body);
  mountEl.appendChild(createActionBar({ label: 'Add a job', href: ROUTES.job, signal }).element);

  loadUpkeep().then((res) => {
    if (destroyed) return;
    // 30 Nov 2026: bars follow each room's How clean is fine.
    const standards = readStandards();
    const jobs = applyStandards(res.data.jobs.filter((j) => !j.archived && !j.due_on), standards);
    const done = res.data.done;
    if (!jobs.length) {
      body.appendChild(el('p', { class: 'card', text: 'No rooms yet. Set up your home from Today.' }));
      return;
    }
    body.appendChild(el('h2', { text: 'Your rooms' }));
    const list = el('ul', { class: 'hub-list' });
    for (const room of ROOM_ORDER) {
      const inRoom = jobs.filter((j) => j.room === room);
      if (!inRoom.length) continue;
      const rows = inRoom.map((j) => ({ job: j, f: freshness(j, done, today) }))
        .sort((a, b) => (b.f.value ?? -1) - (a.f.value ?? -1));
      const top = rows[0];
      const guesses = rows.filter((r) => r.f.guess).length;
      const li = el('li', { class: 'hub-item' });
      const a = el('a', { class: 'hub-link upkeep-room-link', href: `${ROUTES.room}?room=${room}` });
      const text = el('span', { class: 'hub-text' });
      const head = el('span', { class: 'upkeep-room-head' });
      head.append(roomIcon(room), el('span', { class: 'hub-title', text: ROOM_LABELS[room] }));
      text.append(head, freshnessBar(top.f.value, { guess: top.f.guess, name: ROOM_LABELS[room] }),
        el('span', { class: 'hub-blurb', text: `How tidy: ${(STANDARDS.find((s) => s.value === (standards[room] || 'usual')) || {}).label} · ${inRoom.length} ${inRoom.length === 1 ? 'job' : 'jobs'} · next: ${top.job.title.toLowerCase()}, ${stateLabel(top.f.value).toLowerCase()}${guesses ? ` · ${guesses} ${guesses === 1 ? 'is a guess' : 'are guesses'}` : ''}` }));
      a.append(text, el('span', { class: 'hub-chevron', 'aria-hidden': 'true', text: '›' }));
      li.appendChild(a);
      list.appendChild(li);
    }
    body.appendChild(list);
  });

  return () => { destroyed = true; controller.abort(); };
}
