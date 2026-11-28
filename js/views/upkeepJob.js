// js/views/upkeepJob.js — 28 Nov 2026 v3
// v3 (46b): "Who's on it" (Hearth), when the household has more than one person.
// v2 (46b): a job being changed links to its steps (#/upkeep-steps).
// Phase 46. Add or change a job (#/upkeep-job, ?job=<id> to change one,
// ?room=<room> to start in a room).
//
// Name, room, how often, how long, energy, body, and how much it matters.
// Every constrained field is a constrained control (never free text). Steps
// are optional and live on their own page in a later phase; a job with no
// steps is still a job. Stop doing this job archives it: history is kept.

import { el, field } from '../lib/dom.js';
import { showToast } from '../components/toast.js';
import { createActionBar } from '../components/actionBar.js';
import { loadUpkeep, saveJob, archiveJob, ROOM_LABELS, ROOM_ORDER } from '../data/upkeep.js';
import { ROUTES, loadPeople } from '../components/upkeepParts.js';
import { loadHearth, isHearth } from '../data/hearth.js';

const STEPS_ROUTE = '#/upkeep-steps';

const EVERY = [[1, 'Every day'], [2, 'Every 2 days'], [3, 'Every 3 days'], [7, 'Every week'], [14, 'Every fortnight'],
  [30, 'Every month'], [60, 'Every 2 months'], [90, 'Every 3 months'], [182, 'Every 6 months'], [365, 'Once a year']];
const MINUTES = [5, 10, 15, 20, 30, 45, 60, 90, 120];
const TIERS = [['hygiene', 'Hygiene: keeps the house healthy'], ['comfort', 'Comfort: makes home nicer to be in'], ['tidy', 'Tidy: can wait a few days']];
const ENERGY = [['low', 'Low'], ['steady', 'Steady'], ['full', 'Full']];
const BODY = [['gentle', 'Gentle'], ['demanding', 'Kneeling, stretching, lifting or ladders']];

function select(id, options, value) {
  const s = el('select', { id });
  for (const [v, label] of options) s.appendChild(el('option', { value: String(v), text: label }));
  s.value = String(value);
  if (s.value !== String(value) && options.length) {
    // A value not in the list (a template's 6 days): keep it, labelled honestly.
    s.appendChild(el('option', { value: String(value), text: `Every ${value} days` }));
    s.value = String(value);
  }
  return s;
}

export function render(mountEl) {
  const controller = new AbortController();
  const { signal } = controller;
  let destroyed = false;
  const sp = new URLSearchParams(window.location.hash.split('?')[1] || '');
  const editId = sp.get('job');
  const startRoom = ROOM_LABELS[sp.get('room')] ? sp.get('room') : 'kitchen';

  mountEl.appendChild(el('a', { class: 'back-link', href: ROUTES.rooms, text: 'Rooms' }));
  const h1 = el('h1', { text: editId ? 'Change a job' : 'Add a job' });
  mountEl.appendChild(h1);
  const form = el('form', { class: 'card upkeep-form', novalidate: '' });
  mountEl.appendChild(form);
  const errors = el('p', { class: 'field-error', role: 'alert' });

  Promise.all([loadUpkeep(), loadPeople(), loadHearth()]).then(([res, people]) => {
    if (destroyed) return;
    const job = editId ? res.data.jobs.find((j) => j.id === editId) : null;
    if (editId && !job) { form.replaceChildren(el('p', { text: 'That job is not here any more.' })); return; }
    const base = job || { title: '', room: startRoom, tier: 'comfort', minutes: 10, energy: 'low', body_demand: 'gentle',
      interval_days: 7, slack_days: 2, schedule_mode: 'rolling', steps: [] };

    const name = el('input', { id: 'job-name', type: 'text', maxlength: '120', autocomplete: 'off', value: base.title });
    const room = select('job-room', ROOM_ORDER.map((r) => [r, ROOM_LABELS[r]]), base.room);
    const every = select('job-every', EVERY, base.interval_days);
    const mins = select('job-minutes', MINUTES.map((m) => [m, `${m} minutes`]), base.minutes);
    const tier = select('job-tier', TIERS, base.tier);
    const energy = select('job-energy', ENERGY, base.energy);
    const body = select('job-body', BODY, base.body_demand);
    form.append(field('What is the job?', name), field('Room', room), field('How often', every), field('How long it takes', mins),
      field('How much it matters', tier), field('Energy it asks', energy), field('What it asks of your body', body));
    let who = null;
    if (isHearth() && people.members.length > 1) {
      who = select('job-who', [['', 'Anyone'], ...people.members.map((m) => [m.id, m.display_name])], base.assignee_member_id || '');
      form.appendChild(field('Who’s on it', who, el('p', { class: 'field-hint', text: 'Their day shows it; nobody keeps score.' })));
    }
    form.appendChild(errors);
    if (job && job.schedule_mode === 'fixed') every.disabled = true;
    form.addEventListener('submit', (e) => e.preventDefault(), { signal });

    const action = createActionBar({ label: job ? 'Save changes' : 'Add this job', signal, onClick: async () => {
      const input = { ...base, title: name.value.trim(), room: room.value, interval_days: Number(every.value),
        minutes: Number(mins.value), tier: tier.value, energy: energy.value, body_demand: body.value,
        assignee_member_id: who ? (who.value || null) : (base.assignee_member_id || null) };
      const out = await saveJob(input);
      if (destroyed) return;
      if (!out.ok) { errors.textContent = out.error.message; name.focus(); return; }
      window.location.hash = `${ROUTES.room}?room=${input.room}`;
      showToast(job ? `Saved: ${input.title}.` : `Added: ${input.title}.`);
    } });
    mountEl.appendChild(action.element);

    if (job) {
      const n = (job.steps || []).length;
      const stepsLink = el('a', { class: 'hub-link upkeep-steps-link', href: `${STEPS_ROUTE}?job=${encodeURIComponent(job.id)}` });
      const stepsText = el('span', { class: 'hub-text' });
      stepsText.append(el('span', { class: 'hub-title', text: n ? `Steps (${n})` : 'Add steps' }),
        el('span', { class: 'hub-blurb', text: n ? 'What Do it with me shows, one at a time.' : 'So Do it with me can take you through it.' }));
      stepsLink.append(stepsText, el('span', { class: 'hub-chevron', 'aria-hidden': 'true', text: '›' }));
      mountEl.appendChild(stepsLink);
      const stop = el('button', { type: 'button', class: 'btn btn-quiet', text: 'Stop doing this job' });
      stop.addEventListener('click', async () => {
        const out = await archiveJob(job.id, true);
        if (destroyed || !out.ok) return;
        window.location.hash = `${ROUTES.room}?room=${job.room}`;
        showToast(`Stopped: ${job.title}. Its history is kept.`, { undo: () => archiveJob(job.id, false) });
      }, { signal });
      mountEl.appendChild(stop);
    }
  });

  return () => { destroyed = true; controller.abort(); };
}
