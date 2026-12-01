// js/views/upkeepJob.js — 1 Dec 2026 v5
// v5 (Graeme, 1 Dec 2026: "I want to change the frequency ... 5-7 days or
// every 3-5 days or every week (then choose which day)"): How often is the
// pace control (components/upkeepPace.js), for set-day jobs too, which
// could not be changed before. A new job can be "Just once, on a date"; a
// one-off stays a one-off and a repeating job stays repeating. Stop doing
// this job says where to bring it back from.
// v4 (Graeme, 29 Nov 2026): How often can be "Once, on a date" (a one-off
// like putting up the Christmas tree, with ideas that fill in the steps);
// a monthly job can say which week of the month and which day; a new job
// takes its steps as you add it, one per line.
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
import { announce } from '../lib/a11y.js';
import { showToast } from '../components/toast.js';
import { createActionBar } from '../components/actionBar.js';
import { loadUpkeep, saveJob, archiveJob, addOneOff } from '../data/upkeep.js';
import { myRooms, isRoom } from '../data/homeRooms.js';
import { DAY_NAMES } from '../lib/choreCoach.js';
import { createPace, pacePatch } from '../components/upkeepPace.js';
import { ONE_OFF_IDEAS } from '../lib/occasions.js';
import { ROUTES, loadPeople } from '../components/upkeepParts.js';
import { loadHearth, isHearth } from '../data/hearth.js';

const STEPS_ROUTE = '#/upkeep-steps';

const MINUTES = [5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240];
const MONTH_WEEKS = [['', 'Whenever it comes round'], [1, 'First week'], [2, 'Second week'], [3, 'Third week'], [4, 'Fourth week'], [5, 'Last week']];
const MAX_STEPS = 8;

/** One-off ideas now live with the occasions (lib/occasions.js). */
export { ONE_OFF_IDEAS };

/** "Clear the hall\nHoover it" → steps. At most 8, blank lines dropped. Pure. */
export function stepsFromText(text) {
  return String(text || '').split(/\n+/).map((t) => t.trim()).filter(Boolean).slice(0, MAX_STEPS).map((t) => ({ text: t.slice(0, 160) }));
}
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
  const startOnce = sp.get('once') === '1';
  const startRoom = isRoom(sp.get('room')) ? sp.get('room') : 'kitchen';

  mountEl.appendChild(startOnce
    ? el('a', { class: 'back-link', href: ROUTES.week, text: 'Week' })
    : el('a', { class: 'back-link', href: ROUTES.rooms, text: 'Rooms' }));
  const h1 = el('h1', { text: editId ? 'Change a job' : (startOnce ? 'Add a one-off job' : 'Add a job') });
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
    const room = select('job-room', myRooms().concat(myRooms().some((r) => r.key === base.room) ? [] : [{ key: base.room, name: 'Removed room' }]).map((r) => [r.key, r.name]), base.room);
    const isOnce = Boolean(base.due_on) || (!job && startOnce);
    // A new job may be a one-off; a job being changed keeps its kind.
    const onceBox = el('input', { type: 'checkbox', id: 'job-once', class: 'prep-box' });
    onceBox.checked = isOnce;
    const onceField = el('div', { class: 'field upkeep-once' }, [el('label', { for: 'job-once', class: 'prep-job' }, [onceBox,
      el('span', { class: 'prep-words' }, [el('span', { class: 'prep-text', text: 'Just once, on a date' })])])]);
    onceField.hidden = Boolean(job);
    const pace = createPace({ job: base, idPrefix: 'job-pace', onChange: () => showParts() });
    const when = el('input', { id: 'job-when', type: 'date', min: new Date().toISOString().slice(0, 10), value: base.due_on || '' });
    const whenField = field('Which day', when);
    const monthWeek = select('job-month-week', MONTH_WEEKS, base.month_week || '');
    const monthDay = select('job-month-day', [['', 'Any day that week'], ...DAY_NAMES.map((n, k) => [k, n])],
      base.month_week && (base.weekdays || []).length ? base.weekdays[0] : '');
    const monthWeekField = field('Which week of the month', monthWeek);
    const monthDayField = field('Which day that week', monthDay);
    const mins = select('job-minutes', MINUTES.map((m) => [m, m >= 60 ? `${m / 60} hour${m === 60 ? '' : 's'}`.replace('1.5 hours', '1½ hours') : `${m} minutes`]), base.minutes);
    const tier = select('job-tier', TIERS, base.tier);
    const energy = select('job-energy', ENERGY, base.energy);
    const body = select('job-body', BODY, base.body_demand);
    let stepsBox = null;
    let ideaSteps = null;
    if (!job) {
      stepsBox = el('textarea', { id: 'job-steps', rows: '5', 'aria-describedby': 'job-steps-hint' });
      if (isOnce) {
        const ideas = el('div', { class: 'upkeep-ideas', role: 'group', 'aria-label': 'Ideas' });
        for (const idea of ONE_OFF_IDEAS) {
          const b = el('button', { type: 'button', class: 'btn btn-small', text: idea.title });
          b.addEventListener('click', () => {
            name.value = idea.title; mins.value = String(idea.minutes); room.value = idea.room;
            energy.value = idea.energy; body.value = idea.body_demand;
            stepsBox.value = idea.steps.map((st) => st.text).join('\n');
            ideaSteps = idea.steps;
            when.focus();
            announce(`${idea.title} filled in, with ${idea.steps.length} steps. Choose the day.`);
          }, { signal });
          ideas.appendChild(b);
        }
        form.append(el('p', { class: 'field-hint', text: 'Ideas, to fill it in for you:' }), ideas);
      }
    }
    form.append(field('What is the job?', name), field('Room', room), onceField, pace.element, whenField,
      monthWeekField, monthDayField, field('How long it takes', mins),
      field('How much it matters', tier), field('Energy it asks', energy), field('What it asks of your body', body));
    if (stepsBox) {
      form.appendChild(field('What it involves (optional)', stepsBox,
        el('p', { class: 'field-hint', id: 'job-steps-hint', text: 'One step per line, up to 8. Do it with me shows them one at a time.' })));
    }
    function showParts() {
      const once = onceBox.checked;
      whenField.hidden = !once;
      pace.element.hidden = once;
      const p = pace.pace();
      const monthly = !once && p.mode === 'rolling' && p.low === p.high && [30, 60, 90].includes(p.low);
      monthWeekField.hidden = !monthly;
      monthDayField.hidden = !monthly || !monthWeek.value;
    }
    onceBox.addEventListener('change', showParts, { signal });
    monthWeek.addEventListener('change', showParts, { signal });
    showParts();
    let who = null;
    if (isHearth() && people.members.length > 1) {
      who = select('job-who', [['', 'Anyone'], ...people.members.map((m) => [m.id, m.display_name])], base.assignee_member_id || '');
      form.appendChild(field('Who’s on it', who, el('p', { class: 'field-hint', text: 'Their day shows it; nobody keeps score.' })));
    }
    form.appendChild(errors);
    form.addEventListener('submit', (e) => e.preventDefault(), { signal });

    const action = createActionBar({ label: job ? 'Save changes' : 'Add this job', signal, onClick: async () => {
      const once = onceBox.checked;
      const typed = stepsBox ? stepsFromText(stepsBox.value) : null;
      // An idea's steps keep their finish signals while their words are unchanged.
      const steps = typed && ideaSteps && typed.map((t) => t.text).join('\n') === ideaSteps.map((t) => t.text).join('\n') ? ideaSteps : typed;
      const common = { ...base, title: name.value.trim(), room: room.value,
        minutes: Number(mins.value), tier: tier.value, energy: energy.value, body_demand: body.value,
        assignee_member_id: who ? (who.value || null) : (base.assignee_member_id || null) };
      if (steps) common.steps = steps;
      let out;
      if (once) {
        if (!when.value) { errors.textContent = 'Choose the day it’s for.'; when.focus(); return; }
        out = job ? await saveJob({ ...common, due_on: when.value, interval_days: 365, max_days: null, month_week: null })
          : await addOneOff({ ...common, due_on: when.value });
      } else {
        const p = pace.pace();
        if (p.mode === 'fixed' && !p.weekdays.length) { errors.textContent = 'Pick at least one day it comes round.'; pace.focus(); return; }
        const input = { ...common, ...pacePatch(base, p), due_on: null };
        if (p.mode === 'rolling') {
          const mw = monthWeek.value && !monthWeekField.hidden ? Number(monthWeek.value) : null;
          input.month_week = mw;
          input.weekdays = mw && monthDay.value !== '' ? [Number(monthDay.value)] : [];
        }
        out = await saveJob(input);
      }
      if (destroyed) return;
      if (!out.ok) { errors.textContent = out.error.message; name.focus(); return; }
      window.location.hash = once ? ROUTES.week : `${ROUTES.room}?room=${common.room}`;
      showToast(job ? `Saved: ${common.title}.` : `Added: ${common.title}${once ? ` for ${when.value.split('-').reverse().slice(0, 2).join('/')}` : ''}.`);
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
        showToast(`Stopped: ${job.title}. Bring it back any time from Your rooms › Jobs you’ve stopped.`, { duration: 8000, undo: () => archiveJob(job.id, false) });
      }, { signal });
      mountEl.appendChild(stop);
    }
  });

  return () => { destroyed = true; controller.abort(); };
}
