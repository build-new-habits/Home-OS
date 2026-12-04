// js/views/planCook.js — 4 Dec 2026 v1
// v1: one recipe for the meal (Graeme's sketch, 4 Dec 2026). Every part of
// the plate, its steps in time order, each part started so that all of it
// is ready at once. A part with no steps yet says so and goes back to the
// plate to add some or find a recipe.

import { el } from '../lib/dom.js';
import { listPlan, isLeftover, servesFor } from '../data/mealPlan.js';
import { planKeys, longDay } from '../data/planLists.js';
import { isGoingOut } from '../data/goingOut.js';
import { listStepsForMeals, resolveTokens } from '../data/mealSteps.js';
import { loadAllRecipes } from '../data/recipeLibrary.js';
import { readPlace, plateHref, PLATE_WORDS, timeline, clockWords, atWords } from '../lib/plate.js';
import { mainsAndSides } from './planHome.js';

export function render(mountEl) {
  let destroyed = false;
  const page = el('div', { class: 'plan-home plate' });
  mountEl.appendChild(page);

  const place = readPlace(window.location.hash);
  const keys = place && planKeys(place.iso);
  if (!place || !keys) {
    page.append(el('a', { class: 'back-link', href: '#/plan-this-week', text: 'Plan' }),
      el('h1', { tabindex: '-1', text: 'That meal could not be found' }));
    return () => { destroyed = true; };
  }
  const { iso, slot } = place;
  const slotWord = PLATE_WORDS[slot];
  const back = el('a', { class: 'back-link', href: plateHref(iso, slot), text: 'The plate' });
  const h1 = el('h1', { class: 'plan-home-title', tabindex: '-1', text: `${slotWord}` });
  const sub = el('p', { class: 'plan-home-sub', text: longDay(iso) });
  const top = el('div', { class: 'plan-home-top plate-top' }, [back, h1, sub]);
  const status = el('p', { class: 'field-hint', role: 'status', text: 'Loading…' });
  const listH = el('h2', { class: 'plate-h', id: 'cook-h', text: 'In order, so it is all ready at once' });
  const ol = el('ol', { class: 'plan-home-meals cook-steps', 'aria-labelledby': 'cook-h' });
  const notes = el('ul', { class: 'cook-notes' });
  page.append(top, status, listH, ol, notes);
  listH.hidden = true;

  async function load() {
    const res = await listPlan(keys.week_start);
    if (destroyed) return;
    if (!res.ok) { status.textContent = 'This meal could not load. Check your signal.'; return; }
    const here = (res.data || []).filter((e) => e.day_of_week === keys.day_of_week && e.slot === slot);
    const { mains, sides } = mainsAndSides(here);
    const ordered = [...mains, ...sides];
    if (!ordered.length) {
      status.replaceChildren(document.createTextNode('Nothing is on this plate yet. '), el('a', { href: plateHref(iso, slot), text: 'Add to the plate' }));
      return;
    }
    if (mains[0] && mains[0].meals) h1.textContent = mains[0].meals.name;

    const cookable = ordered.filter((e) => !isGoingOut(e.meals) && !isLeftover(e));
    const ids = [...new Set(cookable.map((e) => e.meals && e.meals.id).filter(Boolean))];
    const own = await listStepsForMeals(ids).catch(() => null);
    if (destroyed) return;
    const byMeal = own && own.ok ? own.data : new Map();
    let library = null;
    if (cookable.some((e) => !(byMeal.get(e.meals.id) || []).length && e.meals.library_ref)) {
      const lib = await loadAllRecipes().catch(() => null);
      if (destroyed) return;
      library = lib && lib.ok ? lib.data : null;
    }
    const parts = cookable.map((e) => {
      let steps = byMeal.get(e.meals.id) || [];
      if (!steps.length && library && e.meals.library_ref) {
        const r = library.find((x) => x.slug === e.meals.library_ref);
        steps = (r && r.steps) || [];
      }
      steps = steps.map((s) => ({ ...s, instruction: resolveTokens(s.instruction, [], 1) }));
      return { id: e.id, name: e.meals.name, steps };
    });
    const plan = timeline(parts);
    const serves = Math.max(...cookable.map((e) => servesFor(e)), 1);
    sub.textContent = `${longDay(iso)} · for ${serves}${plan.total ? ` · about ${clockWords(plan.total)}` : ''}`;
    status.textContent = '';
    listH.hidden = !plan.rows.length;

    ol.replaceChildren();
    for (const row of plan.rows) {
      ol.appendChild(el('li', { class: 'cook-step' }, [
        el('span', { class: 'cook-at', text: atWords(row.at) }),
        el('span', { class: 'plan-home-name' }, [
          el('span', { class: 'plan-home-note', text: row.part }),
          el('span', { class: 'cook-text', text: row.instruction })
        ]),
        row.minutes ? el('span', { class: 'plan-home-note cook-mins', text: `${row.minutes} min` }) : null
      ].filter(Boolean)));
    }
    notes.replaceChildren();
    for (const part of plan.missing) {
      notes.appendChild(el('li', { class: 'cook-missing' }, [
        el('p', { class: 'cook-missing-name', text: part.name }),
        el('p', { class: 'plan-home-note', text: 'No steps yet.' }),
        el('a', { class: 'btn btn-small', href: plateHref(iso, slot), text: 'Add steps or find a recipe' })
      ]));
    }
    for (const e of ordered.filter((x) => isLeftover(x))) {
      notes.appendChild(el('li', { class: 'cook-missing' }, [el('p', { text: `${e.meals.name}: cooked already, warm it through.` })]));
    }
  }

  load();
  h1.focus();
  return () => { destroyed = true; };
}
