// js/views/upkeepYear.js — 1 Dec 2026 v1
// Times of year (#/upkeep-year). Graeme: "I have a garden to maintain and
// house maintenance — like power washing the patio and adding grass seeds
// in the spring. These are tasks I know will come up."
//   • Your jobs that come round once or twice a year, by season, each with
//     its months and where. Tap one to change it.
//   • + Add a job for a time of year: a name, its months, how long, where.
//   • Hearth: suggestions for the garden and house, added with one tap.
// They show on Today in their months, and sit quietly the rest of the year.

import { el } from '../lib/dom.js';
import { announce } from '../lib/a11y.js';
import { showToast } from '../components/toast.js';
import { loadUpkeep, loadContent, saveJob, archiveJob } from '../data/upkeep.js';
import { loadHearth, isHearth } from '../data/hearth.js';
import { myRooms, roomName, syncRooms } from '../data/homeRooms.js';
import { ROUTES, isoToday } from '../components/upkeepParts.js';
import { pageHead } from '../components/pageHead.js';
import { openDetailSheet } from '../components/detailSheet.js';
import { openJobSheet } from '../components/upkeepJobSheet.js';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const SEASONS = [
  { key: 'spring', label: 'Spring', months: [3, 4, 5] },
  { key: 'summer', label: 'Summer', months: [6, 7, 8] },
  { key: 'autumn', label: 'Autumn', months: [9, 10, 11] },
  { key: 'winter', label: 'Winter', months: [12, 1, 2] }
];

/** [3,4] → "March to April"; [4,9] → "April and September". Pure. */
export function monthWords(months = []) {
  const m = [...new Set(months)].map(Number).filter((x) => x >= 1 && x <= 12).sort((a, b) => a - b);
  if (!m.length) return 'Any time';
  if (m.length === 1) return MONTHS[m[0] - 1];
  const runs = m.every((x, k) => k === 0 || x === m[k - 1] + 1);
  if (runs) return `${MONTHS[m[0] - 1]} to ${MONTHS[m[m.length - 1] - 1]}`;
  return `${m.slice(0, -1).map((x) => MONTHS[x - 1]).join(', ')} and ${MONTHS[m[m.length - 1] - 1]}`;
}

export const isYearly = (j) => !j.archived && !j.due_on && Array.isArray(j.months) && j.months.length > 0 && Number(j.interval_days) >= 150;
const seasonOf = (months) => SEASONS.find((s) => s.months.includes(Math.min(...months))) || SEASONS[0];

export function render(mountEl) {
  const controller = new AbortController();
  const { signal } = controller;
  let destroyed = false;
  const today = isoToday();
  let jobs = []; let yearly = [];

  mountEl.appendChild(el('a', { class: 'back-link', href: ROUTES.rooms, text: 'Your rooms' }));
  const head = pageHead({ title: 'Times of year', sub: 'Jobs that come round once or twice a year. They show up in their months.' });
  mountEl.appendChild(head.element);
  const body = el('div', { class: 'upkeep' });
  mountEl.appendChild(body);

  function row(j) {
    const btn = el('button', { type: 'button', class: 'row-link upkeep-room-job', 'aria-haspopup': 'dialog' }, [
      el('span', { class: 'row-text' }, [el('span', { class: 'row-title', text: j.title }),
        el('span', { class: 'row-sub', text: `${monthWords(j.months)} · ${roomName(j.room)} · ${j.minutes} min` })]),
      el('span', { class: 'row-pace', 'aria-hidden': 'true', text: MONTHS[Math.min(...j.months) - 1].slice(0, 3) }),
      el('span', { class: 'row-chev', 'aria-hidden': 'true', text: '›' })
    ]);
    btn.addEventListener('click', () => openJobSheet({ job: j, todayIso: today, done: false, returnFocusTo: btn, onChanged: reload }), { signal });
    return el('li', { class: 'upkeep-job' }, [btn]);
  }

  function paint() {
    body.replaceChildren();
    const mine = jobs.filter(isYearly);
    if (!mine.length) body.appendChild(el('p', { class: 'upkeep-none', text: 'Nothing for the year yet. Add the jobs you know will come round.' }));
    for (const s of SEASONS) {
      const inSeason = mine.filter((j) => seasonOf(j.months).key === s.key).sort((a, b) => Math.min(...a.months) - Math.min(...b.months));
      if (!inSeason.length) continue;
      body.appendChild(el('section', { class: 'row-group', 'aria-labelledby': `yr-${s.key}-h` }, [
        el('h2', { id: `yr-${s.key}-h`, class: 'row-group-h', text: s.label }),
        el('ul', { class: 'row-group-list' }, inSeason.map(row))]));
    }
    const add = el('button', { type: 'button', class: 'shop-add-row', 'aria-haspopup': 'dialog', text: '+ Add a job for a time of year' });
    add.addEventListener('click', () => openAdd(add), { signal });
    body.appendChild(add);

    // Suggestions: Hearth. Free sees one line saying so.
    const have = new Set(jobs.filter((j) => !j.archived).map((j) => j.template_id));
    const ideas = yearly.filter((t) => !have.has(t.id));
    if (isHearth() && ideas.length) {
      const sec = el('details', { class: 'row-group upkeep-wait-all' });
      sec.appendChild(el('summary', { class: 'upkeep-wait-summary' }, [el('span', { class: 'row-text' }, [
        el('span', { class: 'row-title', text: 'Ideas for your garden and house' }),
        el('span', { class: 'row-sub', text: `${ideas.length} jobs people often forget` })])]));
      const ul = el('ul', { class: 'upkeep-list' });
      for (const t of ideas) {
        const b = el('button', { type: 'button', class: 'btn btn-small', text: 'Add', 'aria-label': `Add: ${t.title}` });
        b.addEventListener('click', async () => {
          const res = await saveJob({ ...t, template_id: t.id, id: undefined, schedule_mode: 'rolling', job_kind: 'do', supplies: [] });
          await reload();
          announce(`${t.title} added, for ${monthWords(t.months)}.`);
          if (res.ok) showToast(`Added: ${t.title}.`, { undo: async () => { await archiveJob(res.data.job.id, true); await reload(); } });
        }, { signal });
        ul.appendChild(el('li', { class: 'upkeep-list-row' }, [el('span', { class: 'upkeep-list-words' }, [
          el('span', { class: 'upkeep-list-title', text: t.title }), el('span', { class: 'field-hint', text: `${monthWords(t.months)} · ${t.minutes} min` })]), b]));
      }
      sec.appendChild(ul);
      body.appendChild(sec);
    } else if (!isHearth()) {
      body.appendChild(el('p', { class: 'field-hint', text: 'With Hearth, Upkeep suggests garden and house jobs for each time of year.' }));
    }
  }

  function openAdd(opener) {
    openDetailSheet({ title: 'A job for a time of year', returnFocusTo: opener, build(sheet, api) {
      const picked = new Set();
      const form = el('form', { class: 'upkeep-room-form', novalidate: '' });
      const name = el('input', { id: 'yr-name', type: 'text', maxlength: '120', autocomplete: 'off', placeholder: 'Power-wash the patio' });
      const err = el('p', { id: 'yr-err', class: 'field-error', role: 'alert' });
      const months = el('fieldset', { class: 'upkeep-year-months' }, [el('legend', { text: 'Which months?' })]);
      const grid = el('div', { class: 'upkeep-chips' });
      MONTHS.forEach((m, k) => {
        const b = el('button', { type: 'button', class: 'upkeep-chip', 'aria-pressed': 'false', 'aria-label': m, text: m.slice(0, 3) });
        b.addEventListener('click', () => { if (picked.has(k + 1)) picked.delete(k + 1); else picked.add(k + 1); b.setAttribute('aria-pressed', String(picked.has(k + 1))); });
        grid.appendChild(b);
      });
      months.appendChild(grid);
      const mins = el('select', { id: 'yr-mins' }, [10, 20, 30, 45, 60, 90, 120].map((m) => el('option', { value: String(m), text: `${m} minutes` })));
      mins.value = '30';
      const where = el('select', { id: 'yr-where' }, myRooms().map((r) => el('option', { value: r.key, text: r.name })));
      where.value = myRooms().some((r) => r.key === 'outside') ? 'outside' : 'whole_house';
      const often = el('select', { id: 'yr-often' }, [el('option', { value: '365', text: 'Once a year' }), el('option', { value: '180', text: 'Twice a year' })]);
      form.append(
        el('div', { class: 'field' }, [el('label', { for: 'yr-name', text: 'The job' }), name, err]),
        months,
        el('div', { class: 'field' }, [el('label', { for: 'yr-often', text: 'How often' }), often]),
        el('div', { class: 'field' }, [el('label', { for: 'yr-mins', text: 'How long' }), mins]),
        el('div', { class: 'field' }, [el('label', { for: 'yr-where', text: 'Where' }), where]),
        el('button', { type: 'submit', class: 'btn btn-primary btn-block', text: 'Add the job' }));
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const problem = !name.value.trim() ? 'Give the job a name.' : !picked.size ? 'Choose at least one month.' : '';
        if (problem) { err.textContent = problem; if (!name.value.trim()) { name.setAttribute('aria-invalid', 'true'); name.setAttribute('aria-describedby', 'yr-err'); name.focus(); } else grid.querySelector('button').focus(); return; }
        const res = await saveJob({ title: name.value.trim(), room: where.value, months: [...picked].sort((a, b) => a - b), minutes: Number(mins.value),
          interval_days: Number(often.value), slack_days: 14, schedule_mode: 'rolling', tier: 'comfort', energy: 'steady', body_demand: 'gentle', job_kind: 'do', steps: [] });
        if (!res.ok) { err.textContent = res.error.message; return; }
        api.close();
        await reload();
        announce(`${res.data.job.title} added, for ${monthWords(res.data.job.months)}.`);
      });
      sheet.appendChild(form);
      setTimeout(() => name.focus(), 0);
    } });
  }

  async function reload() {
    const res = await loadUpkeep();
    if (destroyed) return;
    jobs = res.data.jobs;
    paint();
  }

  Promise.all([loadUpkeep(), loadContent(), loadHearth().catch(() => null), syncRooms()]).then(([res, c]) => {
    if (destroyed) return;
    head.setHearth(isHearth());
    jobs = res.data.jobs;
    yearly = c.ok ? c.data.yearly : [];
    paint();
  });

  return () => { destroyed = true; controller.abort(); };
}
