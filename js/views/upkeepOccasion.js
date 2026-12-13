// js/views/upkeepOccasion.js — 13 Dec 2026 v2
// v2: a job whose day has passed says so plainly; you choose to do it today.
// v1: Plan for an occasion (Hearth). Graeme, 29 Nov 2026: "I'd like to plan
// ahead further than next week. Start planning things for Christmas, or
// Easter."
//
// Choose the occasion, check the date (Christmas and Easter fill in their
// own), and the jobs leading up to it are listed with their dates, ticked.
// One primary action adds the ticked ones as one-off jobs; they then show
// in the week they fall in, in Coming up, and on Today on the day.
// A job already planned for the same occasion and date is not added twice.

import { el, field } from '../lib/dom.js';
import { announce } from '../lib/a11y.js';
import { showToast } from '../components/toast.js';
import { createActionBar } from '../components/actionBar.js';
import { showHearthCard } from '../components/hearthCard.js';
import { loadHearth, isHearth } from '../data/hearth.js';
import { loadUpkeep, addOneOff } from '../data/upkeep.js';
import { addDaysIso, weekdayOf, daysBetween } from '../lib/choreCoach.js';
import { OCCASIONS, nextDate, occasionPlan, toOneOff } from '../lib/occasions.js';
import { ROUTES, isoToday } from '../components/upkeepParts.js';
import { shortDate } from './upkeepWeek.js';

/** Which week of the Week page a date falls in (1 = next week). Pure. */
export function weekOffsetFor(dateIso, todayIso) {
  const thisMonday = addDaysIso(todayIso, -weekdayOf(todayIso));
  return Math.floor(daysBetween(thisMonday, dateIso) / 7);
}

export function render(mountEl) {
  const controller = new AbortController();
  const { signal } = controller;
  let destroyed = false;
  const today = isoToday();
  let jobs = [];
  let occasion = OCCASIONS[0];
  let dateIso = nextDate(occasion, today);
  let ticked = new Set();

  mountEl.appendChild(el('a', { class: 'back-link', href: ROUTES.week, text: 'Week' }));
  const h1 = el('h1', { text: 'Plan for an occasion', tabindex: '-1' });
  mountEl.appendChild(h1);
  mountEl.appendChild(el('p', { class: 'field-hint', text: 'The jobs leading up to it, each on its own day, so the week before is not a rush.' }));
  const form = el('div', { class: 'upkeep-occasion' });
  const list = el('div');
  mountEl.append(form, list);

  const action = createActionBar({ label: 'Add these jobs', signal, onClick: add });
  mountEl.appendChild(action.element);

  // Occasion choice: one radio group.
  const group = el('fieldset', { class: 'upkeep-occasion-pick' });
  group.appendChild(el('legend', { text: 'What are you planning for?' }));
  OCCASIONS.forEach((o, k) => {
    const id = `occasion-${o.id}`;
    const r = el('input', { type: 'radio', name: 'occasion', id, value: o.id });
    r.checked = k === 0;
    r.addEventListener('change', () => {
      occasion = o;
      const next = nextDate(o, today);
      if (next) dateIso = next;
      date.value = dateIso || '';
      reset();
      paint();
      announce(`${o.title}. ${dateIso ? shortDate(dateIso) : 'Choose the date.'}`);
    }, { signal });
    const row = el('div', { class: 'upkeep-occasion-option' });
    row.append(r, el('label', { for: id, text: o.title }));
    group.appendChild(row);
  });
  const date = el('input', { id: 'occasion-date', type: 'date', min: today, value: dateIso || '' });
  date.addEventListener('change', () => { dateIso = date.value || null; reset(); paint(); }, { signal });
  form.append(group, field('The day itself', date));

  function plan() {
    return dateIso ? occasionPlan(occasion, dateIso, today, jobs) : [];
  }
  function reset() {
    ticked = new Set(plan().filter((p) => !p.past && !p.planned).map((p) => p.slug));
  }

  function paint() {
    list.replaceChildren();
    if (!isHearth()) {
      const card = el('section', { class: 'card' });
      card.append(el('h2', { text: 'Planning ahead is part of Hearth' }),
        el('p', { text: 'Hearth lays out the jobs before Christmas, Easter, guests or a party, each on its own day, weeks ahead.' }));
      const b = el('button', { type: 'button', class: 'btn btn-block', text: 'About Hearth' });
      b.addEventListener('click', () => showHearthCard('upkeepOccasion'), { signal });
      card.appendChild(b);
      list.appendChild(card);
      action.setLabel('Add these jobs');
      return;
    }
    if (!dateIso) {
      list.appendChild(el('p', { class: 'card', text: 'Choose the day, and the jobs before it appear here.' }));
      action.setLabel('Add these jobs');
      return;
    }
    const items = plan();
    const sec = el('section', { class: 'card', 'aria-labelledby': 'occasion-jobs-h' });
    const away = daysBetween(today, dateIso);
    sec.append(el('h2', { id: 'occasion-jobs-h', text: `${occasion.title}: ${shortDate(dateIso)}` }),
      el('p', { class: 'field-hint', text: away === 0 ? 'That’s today.' : `That’s in ${away} day${away === 1 ? '' : 's'}. Untick anything you don’t need.` }));
    const ul = el('ul', { class: 'upkeep-occasion-jobs' });
    for (const item of items) {
      const id = `occ-job-${item.slug}`;
      const box = el('input', { type: 'checkbox', id, 'aria-describedby': `${id}-when` });
      box.checked = ticked.has(item.slug);
      box.disabled = item.planned;
      box.addEventListener('change', () => {
        if (box.checked) ticked.add(item.slug); else ticked.delete(item.slug);
        setCount();
      }, { signal });
      const rel = item.offset < 0 ? `${-item.offset} day${item.offset === -1 ? '' : 's'} before` : item.offset > 0 ? `${item.offset} day${item.offset === 1 ? '' : 's'} after` : 'on the day';
      const when = item.planned ? `${shortDate(item.on)} · already planned`
        : item.past ? `Its day has passed (${shortDate(item.on)}). Tick it to do it today · ${item.minutes} min`
        : `${shortDate(item.on)} · ${rel} · ${item.minutes} min`;
      const li = el('li', { class: 'upkeep-occasion-job' });
      const words = el('span', { class: 'upkeep-list-words' });
      words.append(el('label', { for: id, class: 'upkeep-list-title', text: item.title }), el('span', { class: 'field-hint', id: `${id}-when`, text: when }));
      li.append(box, words);
      ul.appendChild(li);
    }
    sec.appendChild(ul);
    list.appendChild(sec);
    setCount();
  }

  function setCount() {
    const n = plan().filter((p) => ticked.has(p.slug) && !p.planned).length;
    action.setLabel(n ? `Add ${n} job${n === 1 ? '' : 's'}` : 'Add these jobs');
  }

  async function add() {
    if (!isHearth()) { showHearthCard('upkeepOccasion'); return; }
    if (!dateIso) { date.focus(); announce('Choose the day first.'); return; }
    const chosen = plan().filter((p) => ticked.has(p.slug) && !p.planned);
    if (!chosen.length) { announce('Nothing ticked to add.'); return; }
    let added = 0;
    for (const item of chosen) {
      const out = await addOneOff(toOneOff({ ...item, on: item.past ? today : item.on }));
      if (out.ok) added += 1;
      if (destroyed) return;
    }
    const first = chosen.reduce((a, p) => (p.on < a.on ? p : a), chosen[0]);
    window.location.hash = `${ROUTES.week}?w=${Math.max(0, weekOffsetFor(first.past ? today : first.on, today))}`;
    showToast(added === chosen.length
      ? `${occasion.title}: ${added} job${added === 1 ? '' : 's'} planned. This is the week of the first.`
      : `${occasion.title}: ${added} of ${chosen.length} planned. The rest couldn’t be saved; try again.`);
  }

  Promise.all([loadHearth(), loadUpkeep()]).then(([, res]) => {
    if (destroyed) return;
    jobs = res.data.jobs;
    reset();
    paint();
    h1.focus();
  });
  paint();

  return () => { destroyed = true; controller.abort(); };
}
