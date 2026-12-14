// js/views/upkeepSeasons.js — 14 Dec 2026 v3
// v3: headed "Seasons", with "‹ Upkeep" in place of the tab strip (friction trace).
// v2: "6 jobs chosen", not "ticked" (it read as done).
// Phase 46. Upkeep › Seasons (#/upkeep-seasons). The bigger jobs.
//
// The packs open now (a month either side of their season): tick the jobs
// you want, see them spread over Saturdays (lighter first, up to 45 minutes
// each; full-energy and outdoor jobs last, "if it's dry"), then Add to my
// calendar. Coming up shows the packs that open later. Packs are Hearth.

import { el } from '../lib/dom.js';
import { announce } from '../lib/a11y.js';
import { showToast } from '../components/toast.js';
import { showHearthCard } from '../components/hearthCard.js';
import { loadHearth, isHearth } from '../data/hearth.js';
import { loadContent, loadUpkeep, addPackJobs, removePackJobs } from '../data/upkeep.js';
import { packOpen, packInSeason, nextSaturdays, spreadPack, monthOf } from '../lib/choreCoach.js';
import { ROUTES, isoToday } from '../components/upkeepParts.js';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function dateWords(iso) {
  const [, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1].slice(0, 3)}`;
}
function hoursWords(mins) {
  const h = Math.floor(mins / 60); const m = mins % 60;
  return `${h ? `${h} ${h === 1 ? 'hour' : 'hours'}` : ''}${h && m ? ' ' : ''}${m ? `${m} minutes` : ''}` || 'nothing yet';
}

export function render(mountEl) {
  const controller = new AbortController();
  const { signal } = controller;
  let destroyed = false;
  const today = isoToday();
  const month = monthOf(today);
  let packs = []; let jobs = [];
  const ticked = new Map(); // pack id → Set of item ids

  mountEl.appendChild(el('a', { class: 'back-link', href: ROUTES.today, text: 'Upkeep' }));
  mountEl.appendChild(el('h1', { text: 'Seasons' }));
  const status = el('p', { class: 'visually-hidden', role: 'status', 'aria-live': 'polite' });
  const body = el('div', { class: 'upkeep' });
  body.appendChild(el('p', { class: 'field-hint', text: 'Looking at the season…' }));
  mountEl.append(status, body);
  loadHearth();

  function added(pack) {
    return jobs.filter((j) => !j.archived && String(j.template_id || '').startsWith(`${pack.id}/`) && j.due_on && j.due_on >= today);
  }

  function packCard(pack) {
    const sel = ticked.get(pack.id);
    const items = pack.items.map((i) => ({ ...i, on: sel.has(i.id) }));
    const chosen = items.filter((i) => i.on);
    const mins = chosen.reduce((s, i) => s + i.minutes, 0);
    const card = el('section', { class: 'card upkeep-pack', 'aria-labelledby': `pack-${pack.id}` });
    const head = el('div', { class: 'upkeep-pack-head' });
    head.append(el('span', { class: 'upkeep-pack-when', text: packInSeason(pack, month) ? 'In season now' : 'Coming into season' }),
      el('h2', { id: `pack-${pack.id}`, text: pack.title }),
      el('p', { text: pack.blurb }),
      el('p', { class: 'upkeep-pack-sum', text: `${chosen.length} of ${items.length} jobs chosen · about ${hoursWords(mins)} in all` }));
    card.appendChild(head);
    const already = added(pack);
    const fs = el('fieldset', { class: 'upkeep-pack-jobs' });
    fs.appendChild(el('legend', { class: 'visually-hidden', text: `Jobs in ${pack.title}` }));
    for (const item of items) {
      const id = `pick-${pack.id}-${item.id}`;
      const row = el('div', { class: 'upkeep-tick' });
      const input = el('input', { type: 'checkbox', id });
      input.checked = item.on;
      input.addEventListener('change', () => {
        if (input.checked) sel.add(item.id); else sel.delete(item.id);
        paint();
        const again = document.getElementById(id); if (again) again.focus();
      }, { signal });
      const label = el('label', { for: id, class: 'upkeep-tick-label' });
      const words = el('span', { class: 'upkeep-list-words' });
      words.append(el('span', { class: 'upkeep-list-title', text: item.title }),
        el('span', { class: 'field-hint', text: `${item.note}${item.help_ok ? ' · or get someone in' : ''}` }));
      label.append(words, el('span', { class: 'field-hint upkeep-tick-mins', text: `${item.minutes} min · ${item.energy} energy${item.job_kind === 'book' ? ' · ring to book' : ''}` }));
      row.append(input, label);
      fs.appendChild(row);
    }
    card.appendChild(fs);
    const plan = spreadPack(items, nextSaturdays(today, 4));
    const spread = el('div', { class: 'upkeep-spread' });
    spread.appendChild(el('h3', { text: 'Spread over Saturdays' }));
    if (!plan.length) spread.appendChild(el('p', { class: 'field-hint', text: 'Tick a job to see when it would go.' }));
    const dl = el('dl', { class: 'upkeep-spread-list' });
    for (const day of plan) dl.append(el('dt', { text: dateWords(day.iso) }), el('dd', { text: day.label }));
    spread.appendChild(dl);
    card.appendChild(spread);
    const add = el('button', { type: 'button', class: 'btn btn-primary btn-block',
      text: already.length ? `On your calendar: ${already.length} ${already.length === 1 ? 'job' : 'jobs'}` : `Add ${chosen.length} ${chosen.length === 1 ? 'job' : 'jobs'} to my calendar` });
    add.disabled = !chosen.length || already.length > 0;
    add.addEventListener('click', async () => {
      if (!isHearth()) { await showHearthCard('upkeepSeasons'); return; }
      const res = await addPackJobs(pack, plan);
      if (destroyed || !res.ok) return;
      jobs = jobs.concat(res.data.jobs);
      paint();
      showToast(`${pack.title} is on your calendar. Each job shows on Today on its Saturday.`, { undo: async () => {
        await removePackJobs(res.data.jobs.map((j) => j.id));
        const again = await loadUpkeep();
        if (destroyed) return;
        jobs = again.data.jobs; paint();
        announce('Taken off your calendar.');
      } });
    }, { signal });
    card.appendChild(add);
    return card;
  }

  function paint() {
    body.replaceChildren();
    const open = packs.filter((p) => packOpen(p, month));
    if (!open.length) body.appendChild(el('p', { class: 'card', text: 'No seasonal jobs right now. The next pack shows below.' }));
    for (const p of open) body.appendChild(packCard(p));
    const later = packs.filter((p) => !packOpen(p, month))
      .sort((a, b) => ((a.opens_month - month + 12) % 12) - ((b.opens_month - month + 12) % 12));
    if (later.length) {
      body.appendChild(el('h2', { text: 'Coming up' }));
      const list = el('ul', { class: 'upkeep-list' });
      for (const p of later) {
        const opens = ((p.opens_month - 2 + 12) % 12);
        const li = el('li', { class: 'upkeep-list-row' });
        const words = el('span', { class: 'upkeep-list-words' });
        words.append(el('span', { class: 'upkeep-list-title', text: p.title }),
          el('span', { class: 'field-hint', text: `Opens in ${MONTHS[opens]} · ${p.blurb}` }));
        li.appendChild(words);
        list.appendChild(li);
      }
      body.appendChild(list);
    }
  }

  Promise.all([loadContent(), loadUpkeep()]).then(([c, u]) => {
    if (destroyed) return;
    if (!c.ok) { body.replaceChildren(el('p', { class: 'card', text: 'The seasonal jobs could not load. Check the connection, then come back.' })); return; }
    packs = c.data.packs; jobs = u.data.jobs;
    for (const p of packs) ticked.set(p.id, new Set(p.items.map((i) => i.id)));
    paint();
  });

  return () => { destroyed = true; controller.abort(); };
}
