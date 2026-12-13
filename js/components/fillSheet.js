// js/components/fillSheet.js — 13 Dec 2026 v4
// v4: tells Fill how many people, so "for two" recipes go to two.
// v3: each idea shows its photo; Another idea follows the day's feel too.
// v2: follows each day's feel (data/dayFeel.js), kept with Shape my week (quick-use trace).
// Fill the open dinners (Hearth), as a sheet on Plan (quality review, wave
// 3): ideas from your own meals and the library together, chosen by
// data/weekIdeas.js, for the open meals in the days given. Nothing is added
// until you say so; each idea can be unticked or swapped for another.
//
// The grid (views/kitchenPlan.js) keeps its own copy of this sheet for its
// food week; this one works on any run of days (Plan: seven from today).

import { loadShape } from '../data/weekShape.js';
import { feelFor } from '../data/dayFeel.js';
import { loadImages } from '../data/recipeImages.js';
import { recipePhoto } from './recipePhoto.js';
import { el } from '../lib/dom.js';
import { announce } from '../lib/a11y.js';
import { showToast } from './toast.js';
import { openDetailSheet } from './detailSheet.js';
import { loadAllRecipes, addLibraryRecipe } from '../data/recipeLibrary.js';
import { candidatesFrom, planWeek, bestFor, householdDiet, describeIdea, seeded } from '../data/weekIdeas.js';
import { listStock, useSoon } from '../data/pantry.js';
import { listMeals } from '../data/meals.js';
import { addPlanEntry } from '../data/mealPlan.js';
import { DIETARY_TAGS } from '../data/household.js';
import { requestListSync } from '../data/listSync.js';

const SLOT_WORDS = { breakfast: 'breakfast', lunch: 'lunch', dinner: 'dinner' };

/**
 * Plan's days ({ iso, day_of_week, week_start }) as the idea picker reads
 * them ({ value, label, iso, weekStart }). Pure.
 */
export function pickerDays(days = []) {
  return days.map((d) => ({
    value: d.day_of_week,
    iso: d.iso,
    weekStart: d.week_start,
    label: new Date(`${d.iso}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' })
  }));
}

/** Only the entries that sit on one of these days. Pure. */
export function entriesIn(days = [], entries = []) {
  return entries.filter((e) => days.some((d) => d.week_start === e.week_start && d.day_of_week === e.day_of_week));
}

/**
 * @param {{ days: object[], entries: object[], members: object[], hearth: boolean, returnFocusTo: HTMLElement, onAdded: (n: number) => void }} o
 */
export async function openFillSheet({ days, entries, members = [], hearth = true, returnFocusTo, onAdded }) {
  const pdays = pickerDays(days);
  const here = entriesIn(days, entries);
  const [libRes, mealRes, stockRes, shape] = await Promise.all([
    loadAllRecipes().catch(() => null), listMeals().catch(() => null), listStock().catch(() => null),
    loadShape().catch(() => null)
  ]);
  const images = await loadImages().catch(() => new Map());
  // v2: each day's feel (quick, cheap, batch cook…) set on the plate.
  const feels = (shape && shape.rules && shape.rules.days) || {};
  const lib = (libRes && libRes.ok && libRes.data) || [];
  let meals = (mealRes && mealRes.ok && mealRes.data) || [];
  const soonNames = stockRes && stockRes.ok ? useSoon(stockRes.data || []).map((x) => (x.row.foods && x.row.foods.name) || '') : [];
  const candidates = candidatesFrom({ meals, recipes: lib, useSoonNames: soonNames });
  const diet = householdDiet(members);
  let slots = ['dinner'];
  let round = 0;
  const avoid = new Set();
  let proposals = [];
  const seedBase = days[0] ? days[0].iso : 'plan';
  const recompute = () => {
    proposals = planWeek({ entries: here, candidates, diet, days: pdays, fromDayIndex: 0, slots, seed: `${seedBase}:${round}`, avoid, feels, people: members.length });
  };
  recompute();

  openDetailSheet({
    title: 'Fill the open dinners',
    subtitle: 'Ideas for the next seven days. Untick any you don’t want.',
    returnFocusTo,
    build(body, api) {
      const which = el('fieldset', { class: 'fill-which' }, [el('legend', { text: 'Which meals' })]);
      const chips = el('div', { class: 'fill-which-chips' });
      for (const [value, label] of [['breakfast', 'Breakfasts'], ['lunch', 'Lunches'], ['dinner', 'Dinners']]) {
        const id = `plan-fill-which-${value}`;
        const box = el('input', { type: 'checkbox', id, value });
        box.checked = slots.includes(value);
        box.addEventListener('change', () => {
          const order = ['breakfast', 'lunch', 'dinner'];
          const next = new Set(slots);
          if (box.checked) next.add(value); else next.delete(value);
          slots = order.filter((v) => next.has(v));
          recompute();
          paintIdeas();
          announce(proposals.length ? `${proposals.length} ideas.` : 'No open meals of that kind.');
        });
        chips.appendChild(el('div', { class: 'checkbox-row fill-which-row' }, [box, el('label', { for: id, text: label })]));
      }
      which.appendChild(chips);
      if (hearth) body.appendChild(which);

      if (diet.size) {
        const words = DIETARY_TAGS.filter((t) => diet.has(t.value)).map((t) => t.label.toLowerCase());
        body.appendChild(el('p', { class: 'field-hint fill-diet', text: `Every idea is ${words.join(' and ')}, to suit everyone at home.` }));
      }

      const list = el('ul', { class: 'fill-list' });
      const empty = el('p', { class: 'fill-empty' });
      body.append(list, empty);
      let boxes = [];
      const go = el('button', { type: 'button', class: 'btn btn-primary btn-block', text: 'Add these to the plan' });
      const again = el('button', { type: 'button', class: 'btn btn-block', text: 'Different ideas' });

      function paintIdeas() {
        list.replaceChildren();
        boxes = [];
        empty.textContent = proposals.length ? '' : (slots.length
          ? 'Every open meal of that kind already has something planned.'
          : 'Choose at least one kind of meal above.');
        empty.hidden = proposals.length > 0;
        go.hidden = proposals.length === 0;
        again.hidden = proposals.length === 0;
        proposals.forEach((p, i) => {
          const dayLabel = (pdays.find((d) => d.value === p.day) || {}).label || '';
          const box = el('input', { type: 'checkbox', id: `plan-fill-${i}` });
          box.checked = true;
          const label = el('label', { for: `plan-fill-${i}`, class: 'fill-label' }, [
            // v3: the week is chosen by eye, so each idea shows its photo.
            p.pick.recipe ? recipePhoto(p.pick.recipe, (images && images.get(p.pick.recipe.slug)) || null, 'thumb') : null,
            el('span', { class: 'fill-when', text: `${dayLabel} ${SLOT_WORDS[p.slot] || p.slot}` }),
            el('span', { class: 'fill-meal', text: p.pick.name })
          ].filter(Boolean));
          const about = describeIdea(p.pick);
          if (about) label.appendChild(el('span', { class: 'fill-about', text: about }));
          const swap = el('button', { type: 'button', class: 'btn btn-small fill-swap', id: `plan-fill-swap-${i}`, text: 'Another idea',
            'aria-label': `Another idea for ${dayLabel} ${SLOT_WORDS[p.slot] || p.slot}` });
          swap.addEventListener('click', () => {
            avoid.add(p.pick.key);
            const used = new Set(proposals.filter((x, j) => j !== i).map((x) => x.pick.key));
            for (const e of here) if (e.meal_id) used.add(`meal:${e.meal_id}`);
            const d = pdays.find((x) => x.value === p.day) || { value: p.day };
            const next = bestFor({ d, slot: p.slot, candidates, diet, used, avoid, rand: seeded(`${seedBase}:${p.day}:${avoid.size}`), feel: feelFor(feels, p.day) });
            if (!next) { showToast('No more ideas for that meal.'); return; }
            proposals[i] = { ...p, pick: next };
            paintIdeas();
            const back = document.getElementById(`plan-fill-swap-${i}`);
            if (back) back.focus();
            announce(`${dayLabel}: ${next.name}.`);
          });
          list.appendChild(el('li', { class: 'fill-row' }, [el('div', { class: 'checkbox-row' }, [box, label]), swap]));
          boxes.push(box);
        });
      }

      again.addEventListener('click', () => { round += 1; recompute(); paintIdeas(); announce(`${proposals.length} new ideas.`); });
      go.addEventListener('click', async () => {
        go.disabled = true;
        go.textContent = 'Adding…';
        let added = 0;
        let failed = 0;
        for (let i = 0; i < proposals.length; i += 1) {
          if (!boxes[i] || !boxes[i].checked) continue;
          const p = proposals[i];
          let meal = p.pick.meal;
          if (!meal && p.pick.recipe) {
            const made = await addLibraryRecipe(p.pick.recipe);
            if (made.ok) meal = made.data;
            else if (made.existing) meal = made.existing;
            if (meal && !meals.some((m) => m.id === meal.id)) meals = [...meals, meal];
          }
          if (!meal) { failed += 1; continue; }
          const d = pdays.find((x) => x.value === p.day);
          const result = await addPlanEntry({ meal_id: meal.id, day_of_week: p.day, slot: p.slot, week_start: d ? d.weekStart : undefined });
          if (!result.ok) { failed += 1; continue; }
          added += 1;
        }
        api.close();
        requestListSync();
        const msg = failed
          ? `${added} added. ${failed} could not be added; try those again.`
          : `${added} meal${added === 1 ? '' : 's'} added. The shopping list will follow.`;
        showToast(msg);
        announce(msg);
        if (typeof onAdded === 'function') onAdded(added);
      });
      body.append(go, again);
      paintIdeas();
    }
  });
}
