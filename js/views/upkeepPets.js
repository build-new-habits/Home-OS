// js/views/upkeepPets.js — 1 Dec 2026 v1
// Your pets (#/upkeep-pets). Graeme: "I have a pet but don't need to wash a
// pet food bowl. It's a guinea pig, not a cat or dog. I need to decide what
// to do to look after it."
//   • Who lives with you? Dog, Cat, Guinea pig, Rabbit, Fish, Something
//     else; as many as you have.
//   • For each, its jobs as ticks: ticked comes round, unticked doesn't.
//     Nothing is added until you tick it.
//   • Pet jobs you have that don't fit (the setup's bowls and tray, say)
//     are listed, so you can stop them.
//   • + Add your own pet job.

import { el } from '../lib/dom.js';
import { announce } from '../lib/a11y.js';
import { showToast } from '../components/toast.js';
import { loadUpkeep, loadContent, saveJob, archiveJob } from '../data/upkeep.js';
import { PET_TYPES, readPets, setPets, syncRooms } from '../data/homeRooms.js';
import { ROUTES } from '../components/upkeepParts.js';
import { pageHead } from '../components/pageHead.js';
import { everyWords } from '../data/upkeepRooms.js';

const LEGACY = ['p-bowls', 'p-tray', 'p-bed'];
const isPetJob = (j) => j.room === 'pets' || LEGACY.includes(j.template_id) || String(j.template_id || '').startsWith('pet-');

export function render(mountEl) {
  const controller = new AbortController();
  const { signal } = controller;
  let destroyed = false;
  let jobs = []; let library = {};
  let pets = readPets();

  mountEl.appendChild(el('a', { class: 'back-link', href: ROUTES.rooms, text: 'Your rooms' }));
  const head = pageHead({ title: 'Your pets', sub: 'Choose who you have, then the jobs you actually do.' });
  mountEl.appendChild(head.element);
  const status = el('p', { class: 'visually-hidden', role: 'status', 'aria-live': 'polite' });
  const body = el('div', { class: 'upkeep' });
  mountEl.append(status, body);
  const say = (w) => { status.textContent = w; announce(w); };

  const liveFor = (templateId) => jobs.find((j) => j.template_id === templateId && !j.archived);

  async function toggle(t, on) {
    const existing = jobs.find((j) => j.template_id === t.id);
    if (on) {
      if (existing) await archiveJob(existing.id, false);
      else await saveJob({ ...t, template_id: t.id, id: undefined, room: 'pets', schedule_mode: 'rolling', job_kind: 'do', supplies: [] });
    } else if (existing) await archiveJob(existing.id, true);
    await reload();
    say(on ? `${t.title}: it’ll come round ${everyWords(t).toLowerCase()}.` : `${t.title}: stopped.`);
  }

  function paint() {
    body.replaceChildren();
    const set = el('fieldset', { class: 'upkeep-pet-types' }, [el('legend', { text: 'Who lives with you?' })]);
    const chips = el('div', { class: 'upkeep-chips' });
    for (const p of PET_TYPES) {
      const b = el('button', { type: 'button', class: 'upkeep-chip', 'aria-pressed': String(pets.includes(p.value)), text: p.label });
      b.addEventListener('click', async () => {
        pets = pets.includes(p.value) ? pets.filter((x) => x !== p.value) : [...pets, p.value];
        await setPets(pets);
        paint();
        const again = [...body.querySelectorAll('.upkeep-pet-types .upkeep-chip')].find((x) => x.textContent === p.label);
        if (again) again.focus();
        say(pets.includes(p.value) ? `${p.label} added. Tick the jobs you do.` : `${p.label} taken off. Its jobs stay until you untick them.`);
      }, { signal });
      chips.appendChild(b);
    }
    set.appendChild(chips);
    body.appendChild(set);

    for (const type of pets) {
      const label = (PET_TYPES.find((t) => t.value === type) || {}).label || type;
      const tasks = library[type] || [];
      const sec = el('section', { class: 'row-group', 'aria-labelledby': `pet-${type}-h` }, [
        el('h2', { id: `pet-${type}-h`, class: 'row-group-h', text: `${label} jobs: tick the ones you do` })]);
      const ul = el('ul', { class: 'row-group-list' });
      for (const t of tasks) {
        const on = Boolean(liveFor(t.id));
        const id = `pet-job-${t.id}`;
        const box = el('input', { type: 'checkbox', id, class: 'prep-box' });
        box.checked = on;
        box.addEventListener('change', () => toggle(t, box.checked), { signal });
        ul.appendChild(el('li', { class: 'upkeep-pet-job' }, [el('label', { for: id, class: 'prep-job' }, [box,
          el('span', { class: 'prep-words' }, [el('span', { class: 'prep-text', text: t.title }), el('span', { class: 'row-sub', text: `${everyWords(t)} · ${t.minutes} min` })])])]));
      }
      sec.appendChild(ul);
      body.appendChild(sec);
    }

    // Pet jobs you have that aren't in the lists above (the setup's, or your own).
    const shown = new Set(pets.flatMap((p) => (library[p] || []).map((t) => t.id)));
    const others = jobs.filter((j) => !j.archived && isPetJob(j) && !shown.has(j.template_id));
    if (others.length) {
      const sec = el('section', { class: 'row-group', 'aria-labelledby': 'pet-other-h' }, [
        el('h2', { id: 'pet-other-h', class: 'row-group-h', text: 'Other pet jobs you have' })]);
      const ul = el('ul', { class: 'row-group-list' });
      for (const j of others) {
        const stop = el('button', { type: 'button', class: 'btn btn-small', text: 'Stop', 'aria-label': `Stop: ${j.title}` });
        stop.addEventListener('click', async () => {
          await archiveJob(j.id, true);
          await reload();
          showToast(`Stopped: ${j.title}.`, { undo: async () => { await archiveJob(j.id, false); await reload(); } });
        }, { signal });
        ul.appendChild(el('li', { class: 'upkeep-list-row' }, [el('span', { class: 'upkeep-list-words' }, [
          el('span', { class: 'upkeep-list-title', text: j.title }), el('span', { class: 'field-hint', text: `${everyWords(j)} · ${j.minutes} min` })]), stop]));
      }
      sec.appendChild(ul);
      body.appendChild(sec);
    }

    body.appendChild(el('a', { class: 'shop-add-row', href: `${ROUTES.job}?room=pets`, text: '+ Add your own pet job' }));
  }

  async function reload() {
    const res = await loadUpkeep();
    if (destroyed) return;
    jobs = res.data.jobs;
    paint();
  }

  Promise.all([loadUpkeep(), loadContent(), syncRooms()]).then(([res, c]) => {
    if (destroyed) return;
    jobs = res.data.jobs;
    library = c.ok ? c.data.pets : {};
    pets = readPets();
    paint();
  });

  return () => { destroyed = true; controller.abort(); };
}
