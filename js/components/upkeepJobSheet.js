// js/components/upkeepJobSheet.js — 1 Dec 2026 v2
// v2 (Graeme, 1 Dec 2026): How often is the pace control (components/
// upkeepPace.js): roughly every (ranges like 5–7 days) or set days each week.
// Set-day jobs can change too. Every change has Undo.
// Tap a job, anywhere in Upkeep: one sheet with everything you'd want to
// say about it (Graeme, 30 Nov 2026: "I can't decide ... how often I would
// like to do it. I can't swap days"). Built from the canvas, "Tap a job".
//   • Do it with me, when it has steps;
//   • How often, as chips: one tap changes it for good;
//   • Mark done · Move to another day · Not today · Change everything.
// Moves are the same moves as the week's (data/upkeepMoves.js), so Today,
// the week and a second phone all agree.

import { el } from '../lib/dom.js';
import { announce } from '../lib/a11y.js';
import { showToast } from './toast.js';
import { openDetailSheet } from './detailSheet.js';
import { saveJob, markDone, undoDone } from '../data/upkeep.js';
import { roomName } from '../data/homeRooms.js';
import { setMoves } from '../data/upkeepMoves.js';
import { addDaysIso } from '../lib/choreCoach.js';
import { everyWords } from '../data/upkeepRooms.js';
import { createPace, pacePatch } from './upkeepPace.js';
import { ROUTES } from './upkeepParts.js';
import { isHearth } from '../data/hearth.js';
import { whoseTurn } from '../data/upkeepShare.js';

function dayWords(iso, todayIso) {
  if (iso === addDaysIso(todayIso, 1)) return 'Tomorrow';
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
}

/**
 * @param {{ job: object, todayIso: string, done?: boolean, version?: string, minutes?: number, onChanged: Function, returnFocusTo: HTMLElement }} o
 */
export function openJobSheet({ job, todayIso, done = false, version = 'full', minutes = null, onChanged, returnFocusTo, people = null, by = null }) {
  const steps = (version === 'quick' && job.quick ? job.quick.steps : job.steps) || [];
  const mins = minutes || job.minutes;
  const changed = () => { if (typeof onChanged === 'function') onChanged(); };
  openDetailSheet({
    title: version === 'quick' && job.quick ? job.quick.title : job.title,
    subtitle: [roomName(job.room), `${mins} min`, steps.length ? `${steps.length} steps` : '', everyWords(job)].filter(Boolean).join(' · '),
    returnFocusTo,
    build(body, api) {
      if (steps.length && !done) {
        body.appendChild(el('a', { class: 'btn btn-primary btn-block', href: `${ROUTES.guide}?job=${encodeURIComponent(job.id)}&v=${version}`, text: 'Do it with me' }));
      }

      if (!job.due_on && !job.month_week) {
        const pace = createPace({ job, idPrefix: `pace-${job.id}`, onChange: async (p) => {
          const before = { ...job };
          const patch = pacePatch(job, p);
          const res = await saveJob({ ...job, ...patch });
          if (!res.ok) { showToast(res.error.message); return; }
          Object.assign(job, patch);
          const msg = `${job.title}: ${everyWords(job).toLowerCase()} from now on.`;
          showToast(msg, { undo: async () => {
            const back = await saveJob(before);
            if (back.ok) { Object.assign(job, before); changed(); announce(`${job.title}: back to ${everyWords(job).toLowerCase()}.`); }
          } });
          changed();
        } });
        body.appendChild(pace.element);
      }

      // 30 Nov 2026: Who does it, when the household has each of us on our
      // own jobs. On the shared board nobody is asked to choose.
      if (people && (people.style === 'own' || people.style === 'turns') && (people.members || []).length > 1) {
        const whoSet = el('fieldset', { class: 'upkeep-often' }, [el('legend', { text: 'Who does it' })]);
        const chips = el('div', { class: 'upkeep-often-chips' });
        for (const [id, label] of [[null, 'Anyone'], ...people.members.map((m) => [m.id, people.self && m.id === people.self.id ? 'Me' : m.display_name])]) {
          const b = el('button', { type: 'button', class: 'chip-toggle', 'aria-pressed': String((job.assignee_member_id || null) === id), text: label });
          b.addEventListener('click', async () => {
            const res = await saveJob({ ...job, assignee_member_id: id });
            if (!res.ok) { showToast(res.error.message); return; }
            job.assignee_member_id = id;
            for (const c of chips.children) c.setAttribute('aria-pressed', String(c === b));
            announce(id ? `${label === 'Me' ? 'Yours' : `${label}’s`} from now on.` : 'Anyone’s.');
            changed();
          });
          chips.appendChild(b);
        }
        whoSet.append(chips, el('p', { class: 'field-hint', text: 'Their Today shows it. Nobody keeps score.' }));
        body.appendChild(whoSet);
      }

      // 30 Nov 2026: Take turns (Hearth), a week each, when the household takes turns.
      if (people && people.style === 'turns' && isHearth() && (people.members || []).length > 1 && !job.due_on) {
        const turnSet = el('fieldset', { class: 'upkeep-often upkeep-turns' }, [el('legend', { text: 'Take turns between' })]);
        const chips = el('div', { class: 'upkeep-often-chips' });
        const words = el('p', { class: 'field-hint', role: 'status' });
        const nameOf = (id) => { const m = people.members.find((x) => x.id === id); return m ? (people.self && m.id === people.self.id ? 'you' : m.display_name) : ''; };
        const say = () => {
          const ids = job.turn_member_ids || [];
          words.textContent = ids.length > 1
            ? `This week ${nameOf(whoseTurn(job, todayIso))}, next week ${nameOf(whoseTurn(job, todayIso, 1))}.`
            : 'Choose two or more people.';
        };
        for (const m of people.members) {
          const b = el('button', { type: 'button', class: 'chip-toggle', 'aria-pressed': String((job.turn_member_ids || []).includes(m.id)),
            text: people.self && m.id === people.self.id ? 'Me' : m.display_name });
          b.addEventListener('click', async () => {
            const ids = new Set(job.turn_member_ids || []);
            if (ids.has(m.id)) ids.delete(m.id); else ids.add(m.id);
            const ordered = people.members.map((x) => x.id).filter((id) => ids.has(id));
            const res = await saveJob({ ...job, turn_member_ids: ordered });
            if (!res.ok) { showToast(res.error.message); return; }
            job.turn_member_ids = ordered;
            b.setAttribute('aria-pressed', String(ids.has(m.id)));
            say();
            announce(words.textContent);
            changed();
          });
          chips.appendChild(b);
        }
        say();
        turnSet.append(chips, words);
        body.appendChild(turnSet);
      }

      const ul = el('ul', { class: 'plan-home-actions' });
      const action = (text, fn) => {
        const b = el('button', { type: 'button', class: 'plan-home-action', text });
        b.addEventListener('click', fn);
        ul.appendChild(el('li', {}, [b]));
      };
      if (!done) {
        action('Mark done', async () => {
          const res = await markDone(job.id, 'full', todayIso, by);
          if (!res.ok) return;
          api.close();
          changed();
          showToast(`Done: ${job.title}.`, { undo: async () => { await undoDone(job.id, todayIso, res.data.previous); changed(); } });
        });
      }
      action('Move to another day', () => {
        // The same sheet, now asking which day: no second sheet on top.
        body.replaceChildren(el('p', { class: 'field-hint', text: 'Which day? It waits until then.' }));
        const days = el('ul', { class: 'plan-home-actions' });
        for (let k = 1; k <= 7; k += 1) {
          const iso = addDaysIso(todayIso, k);
          const b = el('button', { type: 'button', class: 'plan-home-action', text: dayWords(iso, todayIso) });
          b.addEventListener('click', async () => {
            await setMoves([{ jobId: job.id, from: todayIso, to: iso }]);
            api.close();
            changed();
            const msg = `${job.title} moved to ${dayWords(iso, todayIso).toLowerCase() === 'tomorrow' ? 'tomorrow' : dayWords(iso, todayIso)}.`;
            showToast(msg, { undo: async () => { await setMoves([{ jobId: job.id, from: todayIso, to: null }]); changed(); } });
            announce(msg);
          });
          days.appendChild(el('li', {}, [b]));
        }
        body.appendChild(days);
        const first = days.querySelector('button');
        if (first) first.focus();
      });
      if (!done) {
        action('Not today', async () => {
          const iso = addDaysIso(todayIso, 1);
          await setMoves([{ jobId: job.id, from: todayIso, to: iso }]);
          api.close();
          changed();
          showToast(`${job.title} moved to tomorrow.`, { undo: async () => { await setMoves([{ jobId: job.id, from: todayIso, to: null }]); changed(); } });
        });
      }
      ul.appendChild(el('li', {}, [el('a', { class: 'plan-home-action', href: `${ROUTES.job}?job=${encodeURIComponent(job.id)}`, text: 'Change everything about this job' })]));
      body.appendChild(ul);
    }
  });
}
