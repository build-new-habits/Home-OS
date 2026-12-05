// js/components/addToListSheet.js — 5 Dec 2026 v1
// Add to a list, from a recipe page or a menu course. Moved out of
// views/recipe.js (v25) so a menu's courses can use it too.
//
// 5 Dec 2026 (Graeme: "I've seen a soup I think would be good for lunch. I add
// it to my list and then I can select them into my meal plans."): the sheet
// opens with "Ideas for": Breakfast, Lunch, Dinner, Snacks. One tap puts the
// dish on that meal's ideas list, starting it if needed ("Lunch ideas").
// Every plate of that meal then offers it; picking it never uses it up.
// Ideas lists do not count towards Free's lists. Other food lists follow.

import { el } from '../lib/dom.js';
import { announce } from '../lib/a11y.js';
import { showToast } from './toast.js';
import { openDetailSheet } from './detailSheet.js';
import { showHearthCard } from './hearthCard.js';
import { todayIso } from '../lib/dates.js';
import {
  readListsNow, loadLists, listOrder, createList, addItems, mayStartList, itemsOf,
  IDEA_SLOTS, ideasSlotOf, ideasTitle, ideasListFor
} from '../data/planLists.js';

/** Is this dish on that list already? Pure. */
export function alreadyOn(items = [], listId, meal) {
  return itemsOf(items, listId).some((i) => (meal.slug && i.library_slug === meal.slug) || (meal.id && i.meal_id === meal.id));
}

/**
 * @param {HTMLElement} opener
 * @param {{ id?: string, slug?: string, name: string }} meal
 */
export function openAddToList(opener, meal) {
  const today = todayIso();
  openDetailSheet({
    title: 'Add to a list',
    subtitle: meal.name,
    returnFocusTo: opener,
    build(body, api) {
      const wrap = el('div', { class: 'recipe-to-list' });
      body.appendChild(wrap);
      async function put(listId, title) {
        const res = await addItems(listId, '', { meal });
        if (!res.ok) { showToast(res.error.message); return; }
        api.close();
        showToast(`${meal.name} is on ${title}.`);
        announce(`${meal.name} added to ${title}.`);
      }
      function paint({ lists, items = [] }) {
        wrap.replaceChildren();
        // Ideas for a meal: one tap, started if needed.
        const ideasH = el('h3', { class: 'list-ideas-h', id: 'list-ideas-h', text: 'Ideas for' });
        const ideas = el('div', { class: 'list-ideas', role: 'group', 'aria-labelledby': 'list-ideas-h' });
        for (const s of IDEA_SLOTS) {
          const list = ideasListFor(lists, s.value);
          const on = list && alreadyOn(items, list.id, meal);
          const b = el('button', { type: 'button', class: 'chip-toggle', text: s.label, 'aria-pressed': String(Boolean(on)) });
          b.setAttribute('aria-label', on ? `${meal.name} is on ${list.title} already` : `Add to ${list ? list.title : ideasTitle(s.value)}`);
          b.addEventListener('click', async () => {
            if (on) { showToast(`${meal.name} is on ${list.title} already.`); return; }
            if (list) { await put(list.id, list.title); return; }
            b.disabled = true;
            const made = await createList({ title: ideasTitle(s.value) });
            b.disabled = false;
            if (!made.ok) { showToast(made.error.message); return; }
            await put(made.data.id, made.data.title);
          });
          ideas.appendChild(b);
        }
        wrap.append(ideasH, ideas, el('p', { class: 'field-hint', text: 'Ideas show on every plate of that meal, ready to pick. Picking one never uses it up.' }));

        const ordered = listOrder(lists, today).filter((l) => l.kind !== 'things' && !ideasSlotOf(l));
        if (ordered.length) {
          wrap.appendChild(el('h3', { class: 'list-ideas-h', text: 'Or a list' }));
          const ul = el('ul', { class: 'recipe-to-list-lists' });
          for (const list of ordered) {
            const b = el('button', { type: 'button', class: 'btn', text: list.title });
            b.addEventListener('click', () => put(list.id, list.title));
            ul.appendChild(el('li', {}, [b]));
          }
          wrap.appendChild(ul);
        }
        const name = el('input', { id: 'recipe-new-list', type: 'text', maxlength: '80', autocomplete: 'off' });
        const start = el('button', { type: 'button', class: 'btn', text: 'Start a list with it' });
        start.addEventListener('click', async () => {
          const title = name.value.trim();
          if (!title) { announce('Give the list a name first.'); name.focus(); return; }
          if (!ideasSlotOf({ title })) {
            const room = await mayStartList();
            if (!room.ok) { await showHearthCard('lists', { fact: `Free keeps ${room.limit} lists at a time; deleting one makes room. Ideas lists for a meal do not count.` }); return; }
          }
          const made = await createList({ title });
          if (!made.ok) { showToast(made.error.message); return; }
          await put(made.data.id, made.data.title);
        });
        const label = el('label', { for: 'recipe-new-list', text: 'A new list, for an event or a week' });
        wrap.append(el('div', { class: 'field' }, [label, name]), start);
      }
      const first = readListsNow();
      paint(first);
      // Repainted only if the household's lists differ, so focus is not lost.
      const key = (lists) => lists.filter((l) => !l.archived).map((l) => `${l.id}:${l.title}`).sort().join('|');
      loadLists().then((res) => { if (wrap.isConnected && key(res.data.lists) !== key(first.lists)) paint(res.data); });
    }
  });
}
