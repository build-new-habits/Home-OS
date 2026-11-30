// js/components/prepList.js — 30 Nov 2026 v1
// v1: the jobs before your meals, as a ticklist grouped by day.
//
// A real checkbox per job, labelled by the job itself, with what it is for
// underneath. Ticking keeps the job in place (struck through and said as
// done) so nothing jumps under a finger. No red, no "missed": a job whose
// day has gone shows on today with "If you still can".

import { el } from '../lib/dom.js';
import { announce } from '../lib/a11y.js';
import { setDone } from '../data/prepJobs.js';
import { shortDay, addDays } from '../data/planLists.js';

/** "Today", "Tomorrow", "Thu 3 Dec". Pure. */
export function dayHeading(iso, todayIso) {
  if (iso === todayIso) return 'Today';
  if (iso === addDays(todayIso, 1)) return 'Tomorrow';
  return shortDay(iso);
}

/**
 * @param {object[]} jobs   from loadPrepJobs
 * @param {object} o
 * @param {string} o.todayIso
 * @param {string} o.idPrefix  unique per page
 * @param {number} [o.headingLevel=3]
 * @returns {HTMLElement}
 */
export function prepList(jobs, { todayIso, idPrefix, headingLevel = 3 }) {
  const wrap = el('div', { class: 'prep-list' });
  const days = [...new Set(jobs.map((j) => j.iso))];
  for (const iso of days) {
    wrap.appendChild(el(`h${headingLevel}`, { class: 'prep-day', text: dayHeading(iso, todayIso) }));
    const ul = el('ul', { class: 'prep-jobs' });
    jobs.filter((j) => j.iso === iso).forEach((job, i) => {
      const id = `${idPrefix}-${iso}-${i}`;
      const box = el('input', { type: 'checkbox', id, class: 'prep-box' });
      box.checked = Boolean(job.done);
      const text = el('span', { class: 'prep-text', text: job.late ? `If you still can: ${job.text}` : job.text });
      const forText = el('span', { class: 'prep-for', text: job.forText });
      const label = el('label', { for: id, class: 'prep-job' }, [box, el('span', { class: 'prep-words' }, [text, forText])]);
      label.classList.toggle('is-done', box.checked);
      box.addEventListener('change', () => {
        setDone(job.key, box.checked, todayIso);
        job.done = box.checked;
        label.classList.toggle('is-done', box.checked);
        announce(box.checked ? 'Done.' : 'Not done.');
      });
      ul.appendChild(el('li', {}, [label]));
    });
    wrap.appendChild(ul);
  }
  return wrap;
}
