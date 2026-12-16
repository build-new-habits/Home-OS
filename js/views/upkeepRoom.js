// js/views/upkeepRoom.js — 16 Dec 2026 v4
// v4: back to Rooms after the sheet has closed (detailSheet v5), so the late back step can't undo it.
// v3 (Graeme, 30 Nov 2026: "I can't decide what is fine for each room or
// how often I would like to do it"). From the canvas, "A room: how clean
// is fine":
//   • How clean is fine in here? Lived-in, Just right or Spotless, one tap
//     (data/upkeepRooms.js). It spaces the room's jobs out or brings them
//     closer; cleaning that keeps you healthy never gets less often;
//   • every job as one row: how often it comes round and how long it takes.
//     Tap it for How often, Move to another day, Mark done, Do it with me,
//     and Change everything (components/upkeepJobSheet.js);
//   • + Add a job to this room.
// v2 (46b): says who is on a job, when someone is.
// Phase 46. One room's jobs (#/upkeep-room?room=kitchen).

import { el } from '../lib/dom.js';
import { announce } from '../lib/a11y.js';
import { loadUpkeep } from '../data/upkeep.js';
import { isRoom, roomName, renameRoom, removeRoom, restoreRoom } from '../data/homeRooms.js';
import { openDetailSheet, afterSheetsClose } from '../components/detailSheet.js';
import { showToast } from '../components/toast.js';
import { freshness, fineUntil } from '../lib/choreCoach.js';
import { ROUTES, isoToday, loadPeople, personName } from '../components/upkeepParts.js';
import { readStandards, writeStandard, STANDARDS, applyStandards, everyWords } from '../data/upkeepRooms.js';
import { openJobSheet } from '../components/upkeepJobSheet.js';

function roomParam() {
  const v = new URLSearchParams(window.location.hash.split('?')[1] || '').get('room');
  return isRoom(v) ? v : 'kitchen';
}

const STANDARD_WORDS = {
  lived: 'Lived-in: jobs here come round less often. Cleaning that keeps you healthy stays as it is.',
  usual: 'Just right: jobs here come round as each one is set.',
  spotless: 'Spotless: jobs here come round sooner.'
};

/** Minutes a week the room's jobs take, at its standard. Pure. */
export function minutesAWeek(jobs = []) {
  return Math.round(jobs.reduce((s, j) => s + (Number(j.minutes) || 0) * (7 / Math.max(1, Number(j.interval_days) || 7)), 0));
}

export function render(mountEl) {
  let destroyed = false;
  const today = isoToday();
  const room = roomParam();
  let jobs = []; let done = []; let members = [];
  let standards = readStandards();

  mountEl.appendChild(el('a', { class: 'back-link', href: ROUTES.rooms, text: 'Rooms' }));
  const head = el('header', { class: 'page-head upkeep-room-page-head' });
  const h1 = el('h1', { class: 'page-head-title', tabindex: '-1', text: roomName(room) });
  const sub = el('p', { class: 'page-head-sub' });
  // 1 Dec 2026: Edit, beside the name — rename the room, or remove it.
  const editBtn = el('button', { type: 'button', class: 'btn btn-small upkeep-room-edit', 'aria-haspopup': 'dialog', text: 'Edit', 'aria-label': `Edit ${roomName(room)}` });
  editBtn.addEventListener('click', () => openEdit());
  head.append(el('div', { class: 'page-head-row' }, [el('div', {}, [h1, sub]), editBtn]));

  const fine = el('fieldset', { class: 'upkeep-standard' }, [el('legend', { text: 'How tidy do you like it in here?' })]);
  const seg = el('div', { class: 'upkeep-standard-seg', role: 'group', 'aria-label': 'How tidy' });
  const segWords = el('p', { class: 'field-hint upkeep-standard-words', role: 'status' });
  fine.append(seg, segWords);
  head.appendChild(fine);
  mountEl.appendChild(head);

  const list = el('section', { class: 'row-group' }, [el('h2', { class: 'row-group-h', text: 'Jobs in here' })]);
  const ul = el('ul', { class: 'row-group-list' });
  list.appendChild(ul);
  mountEl.appendChild(list);
  const addLink = el('a', { class: 'shop-add-row', href: `${ROUTES.job}?room=${room}`, text: `+ Add a job to ${roomName(room).toLowerCase()}` });
  mountEl.appendChild(addLink);

  function openEdit() {
    openDetailSheet({ title: `Edit ${roomName(room)}`, returnFocusTo: editBtn, build(sheet, api) {
      const form = el('form', { class: 'upkeep-room-form', novalidate: '' });
      const input = el('input', { id: 'room-name', type: 'text', value: roomName(room), maxlength: '40', autocomplete: 'off' });
      const err = el('p', { id: 'room-name-err', class: 'field-error', role: 'alert' });
      form.append(el('div', { class: 'field' }, [el('label', { for: 'room-name', text: 'Name' }), input, err]),
        el('button', { type: 'submit', class: 'btn btn-primary btn-block', text: 'Save the name' }));
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const res = await renameRoom(room, input.value);
        if (!res.ok) { err.textContent = res.error.message; input.setAttribute('aria-invalid', 'true'); input.setAttribute('aria-describedby', 'room-name-err'); input.focus(); return; }
        api.close();
        h1.textContent = roomName(room);
        editBtn.setAttribute('aria-label', `Edit ${roomName(room)}`);
        addLink.textContent = `+ Add a job to ${roomName(room).toLowerCase()}`;
        announce(`Renamed to ${roomName(room)}.`);
      });
      const remove = el('button', { type: 'button', class: 'btn btn-quiet btn-block upkeep-room-remove', text: 'Remove this room' });
      remove.addEventListener('click', async () => {
        const name = roomName(room);
        const res = await removeRoom(room);
        api.close();
        afterSheetsClose(() => { window.location.hash = ROUTES.rooms; });
        const n = res.data.jobIds.length;
        showToast(`${name} removed${n ? `, and its ${n} ${n === 1 ? 'job' : 'jobs'}` : ''}.`, { undo: async () => { await restoreRoom(room, res.data.jobIds); announce(`${name} is back.`); window.location.hash = `${ROUTES.room}?room=${room}`; } });
      });
      sheet.append(form, el('p', { class: 'field-hint', text: 'Removing a room stops its jobs coming round. You can undo straight after.' }), remove);
    } });
  }

  function paintStandard() {
    const current = standards[room] || 'usual';
    seg.replaceChildren();
    for (const s of STANDARDS) {
      const b = el('button', { type: 'button', class: 'upkeep-standard-opt', 'aria-pressed': String(s.value === current), text: s.label });
      b.addEventListener('click', () => {
        standards = writeStandard(room, s.value);
        paint();
        const again = seg.querySelector(`[aria-pressed="true"]`);
        if (again) again.focus();
        announce(STANDARD_WORDS[s.value]);
      });
      seg.appendChild(b);
    }
    segWords.textContent = STANDARD_WORDS[current];
  }

  function paint() {
    paintStandard();
    const raw = jobs.filter((j) => j.room === room && !j.archived && !j.due_on);
    const scaled = applyStandards(raw, standards);
    sub.textContent = raw.length ? `${raw.length} job${raw.length === 1 ? '' : 's'} · about ${minutesAWeek(scaled)} min a week` : 'No jobs here yet';
    ul.replaceChildren();
    const doneToday = new Set(done.filter((d) => d.on === today && (d.kind === 'full' || d.kind === 'part')).map((d) => d.job_id));
    const rows = scaled.map((job) => ({ job, f: freshness(job, done, today) }))
      .sort((a, b) => (b.f.value ?? -1) - (a.f.value ?? -1) || a.job.title.localeCompare(b.job.title));
    for (const { job, f } of rows) {
      const original = raw.find((j) => j.id === job.id) || job;
      const who = personName(members, job.assignee_member_id);
      const when = doneToday.has(job.id) ? 'Done today' : (f.value != null && f.value < 0.8 ? fineUntil(job, f.value, today) : 'Ready when you are');
      const btn = el('button', { type: 'button', class: 'row-link upkeep-room-job', 'aria-haspopup': 'dialog' }, [
        el('span', { class: 'row-text' }, [
          el('span', { class: 'row-title', text: job.title }),
          el('span', { class: 'row-sub', text: [`${job.minutes} min`, who ? `${who} is on it` : '', when].filter(Boolean).join(' · ') })
        ]),
        // 1 Dec 2026: the pace is on show, so it is plain you can change it.
        el('span', { class: 'row-pace', 'aria-hidden': 'true', text: everyWords(original) }),
        el('span', { class: 'row-chev', 'aria-hidden': 'true', text: '›' })
      ]);
      btn.setAttribute('aria-label', `${job.title}. Pace: ${everyWords(original)}. ${job.minutes} minutes. ${when}. Change pace or job`);
      btn.addEventListener('click', () => openJobSheet({ job: original, todayIso: today, done: doneToday.has(job.id), returnFocusTo: btn, onChanged: reload }));
      ul.appendChild(el('li', { class: 'upkeep-job' }, [btn]));
    }
    if (!rows.length) ul.appendChild(el('li', {}, [el('p', { class: 'upkeep-none', text: 'No jobs in this room yet.' })]));
  }

  async function reload() {
    const res = await loadUpkeep();
    if (destroyed) return;
    jobs = res.data.jobs; done = res.data.done;
    paint();
  }

  Promise.all([loadUpkeep(), loadPeople()]).then(([res, people]) => {
    if (destroyed) return;
    jobs = res.data.jobs; done = res.data.done; members = people.members;
    paint();
  });

  return () => { destroyed = true; };
}
