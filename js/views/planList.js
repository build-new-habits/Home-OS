// js/views/planList.js — 19 Dec 2026 v16
// v16 (Graeme, 19 Dec 2026: "share my Christmas food list with my wife …
//     download it as text … the meals and the days we've assigned them to").
//     Send opens one sheet: the list as text, day by day with the meal
//     (lunch, dinner…), then what is not on a day yet. Send it from your
//     phone, or Download as text (a .txt file). It says who in the house
//     can already see it in the app.
// v15 (Graeme, 16 Dec 2026): choose a thing and Find a recipe. Recipes like
//     its name show at once; tap one to link it, and if it is on a day the
//     plan gets the recipe too. None? Write it as a recipe, and it comes
//     back linked. Every link here now updates the plan (data linkRecipe).
//     An idea on a day is not a recipe, so it gets Find a recipe too.
// v14 (Graeme, 15 Dec 2026): put something on a day and the list sorts itself
//     by date: each day is a heading, soonest first; groups sit at their
//     first day; what is not on a day yet comes last.
// v13: one big button: "Add" beside the typing box is an ordinary button (friction trace N9).
// v12: Send this list (share sheet or copy), for family outside the home.
// v11: typing finds the recipe; words that match none offer to become one.
// v10: To make groups read as days.
// v9: an ideas list ("Lunch ideas") says what it is: it shows on every lunch plate,
// and picking from it there never uses it up. No shopping days for it.
// v8 (Graeme, 4 Dec 2026): shopping days for an event list. Each thing the
// list's meals need goes on one; move any; put a day's things on the list.
// v7 (quality review, wave 1): the list's things come first and the Add box
// sits under them, as in a notes app; Use this list again moves into Edit.
// v6 (Graeme, 30 Nov 2026: "I made a mistake in naming a list and I can't
// undo that"): Edit sits beside the name, where a phone puts it, and the
// sheet opens on the name. Delete list says what it does.
// v5: a thing on a things list can go on a day as an Upkeep job ("Clean
// the oven" on Saturday), where Today and the week pick it up.
// v4 (revision 37): things lists — presents, packing, school — ticked off
// with real checkboxes, each with its own Edit; who can see a list, set by
// whoever made it (everyone, only me, or everyone except some), enforced by
// the database.
// v3: Use this list again — a copy for next time; on Hearth, its things go
// on the same days, moved to the new date.
// v2: the day chooser is components/daySheet.js, shared with Days.
// v1: one list (revision 35).
//
// Graeme, 30 Nov 2026: "What if my list had lots of meals and elements,
// like a Christmas plan might have? Do I want to put everything in on one
// day, or some grouped elements in on one day and others in a different
// day? ... select the pills I want, then add those." And: "I need to be
// able to edit the days too. Swap things around."
//
// ---- How it works ----
// Write: one line, Add (or paste several lines). Choose: tap the things,
// or a whole group, or everything. Then one action, Put on a day, which
// asks the day, the meal, and (for several) together or one a day. A thing
// already on a day is MOVED by doing the same again; Take off days takes it
// off and leaves it on the list.
//
// ---- Accessibility ----
// Choosing is tapping, never dragging (WCAG 2.5.7). Each thing is a toggle
// button with aria-pressed, a tick and bold text, so being chosen is never
// colour alone (1.4.1). The count of chosen things is announced. Focus
// stays on the thing tapped when the list is redrawn, and returns to the
// control that opened a sheet when it closes.

import { el, field } from '../lib/dom.js';
import { announce } from '../lib/a11y.js';
import { showToast } from '../components/toast.js';
import { createActionBar } from '../components/actionBar.js';
import { openDetailSheet, afterSheetsClose } from '../components/detailSheet.js';
import { confirmDialog } from '../components/confirmDialog.js';
import { openDaySheet } from '../components/daySheet.js';
import { loadHearth, isHearth } from '../data/hearth.js';
import { showHearthCard } from '../components/hearthCard.js';
import { listMeals } from '../data/meals.js';
import { getHousehold } from '../data/household.js';
import { addOneOff } from '../data/upkeep.js';
import { loadAllRecipes } from '../data/recipeLibrary.js';
import { matchRecipes } from '../lib/recipeMatch.js';
import {
  loadLists, readListsNow, itemsOf, groupsOf, summaryOf, isPlaced, shortDay, longDay,
  addItems, updateItem, updateList, setGroup, removeItems, restoreItems, placeItems, takeOff, SLOTS, MAX_GROUP,
  copyList, sameDayNextYear, copiedDays, setItemsDone, canManage, myUserId, visibilityWords, VISIBILITY, mayStartList,
  ideasSlotOf, linkRecipe } from '../data/planLists.js';

// 12 Dec 2026: on To make, a group is the day it is made ("2026-12-13") or
// "this-week"; those read as days, not codes.
function groupWords(name) {
  if (!name) return 'Not in a group';
  if (name === 'this-week') return 'This week, no day yet';
  if (/^\d{4}-\d{2}-\d{2}$/.test(name)) return longDay(name);
  return name;
}
import { shopDays, addShopDay as addHouseDay } from '../data/shopTrips.js';
import { openShopDays, daysWords } from '../components/shopDays.js';
import { requestListSync } from '../data/listSync.js';

function todayIso(now = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

const slotWord = (value) => (SLOTS.find((s) => s.value === value) || { label: '' }).label.toLowerCase();

/** "Thu 3 Dec, dinner" for a placed item, else ''. Pure. */
export function placedWords(item) {
  return isPlaced(item) ? `${shortDay(item.placed_on)}, ${slotWord(item.placed_slot)}` : '';
}

/** The meal to suggest in "Put on a day". Pure. */
export function suggestSlot(items = [], listTitle = '') {
  const placed = items.find((i) => i.placed_slot);
  if (placed) return placed.placed_slot;
  return /lunch/i.test(listTitle) ? 'lunch' : 'dinner';
}

const SLOT_ORDER = { breakfast: 0, lunch: 1, dinner: 2, snack: 3, drink: 4 };
const byTime = (a, b) => String(a.placed_on || '').localeCompare(String(b.placed_on || ''))
  || (SLOT_ORDER[a.placed_slot] ?? 9) - (SLOT_ORDER[b.placed_slot] ?? 9);

/**
 * v14: a food list in date order. Things on a day are grouped under that
 * day, soonest first; a named group sits at its first day, its things in
 * date order; things on no day come last. Pure.
 * @returns {{ kind: 'day'|'group'|'loose', name: string|null, on: string|null, items: object[] }[]}
 */
export function sectionsByDate(items = []) {
  const named = new Map();
  const days = new Map();
  const loose = [];
  for (const item of items) {
    if (item.group_name) {
      if (!named.has(item.group_name)) named.set(item.group_name, []);
      named.get(item.group_name).push(item);
    } else if (isPlaced(item)) {
      if (!days.has(item.placed_on)) days.set(item.placed_on, []);
      days.get(item.placed_on).push(item);
    } else loose.push(item);
  }
  const out = [];
  for (const [on, list] of days) out.push({ kind: 'day', name: on, on, items: list.slice().sort(byTime) });
  for (const [name, list] of named) {
    const placed = list.filter(isPlaced).sort(byTime);
    const on = placed.length ? placed[0].placed_on : (/^\d{4}-\d{2}-\d{2}$/.test(name) ? name : null);
    out.push({ kind: 'group', name, on, items: [...placed, ...list.filter((i) => !isPlaced(i))] });
  }
  const dated = out.filter((s) => s.on).sort((a, b) => a.on.localeCompare(b.on) || (a.kind === 'day' ? -1 : 1));
  const undated = out.filter((s) => !s.on);
  if (loose.length) undated.push({ kind: 'loose', name: null, on: null, items: loose });
  return [...dated, ...undated];
}

const SLOT_LABEL = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack', drink: 'Drink' };

/**
 * v16: a list as plain text, to send or download. Each day is a heading
 * ("Friday 25 December"), soonest first, its meals in time order with the
 * meal they are for; what is not on a day yet comes last. Group names are
 * kept in brackets. Done or removed things are left out. Pure.
 */
export function listText(theList = {}, items = []) {
  const title = (theList.title || 'List').trim();
  const live = items.filter((i) => i && !i.done && !i.removed);
  const lines = [title];
  if (theList.occasion_date) lines.push(`For ${longDay(theList.occasion_date)}`);
  const days = new Map();
  const waiting = [];
  for (const item of live) {
    if (isPlaced(item)) {
      if (!days.has(item.placed_on)) days.set(item.placed_on, []);
      days.get(item.placed_on).push(item);
    } else waiting.push(item);
  }
  const extra = (i) => (i.group_name ? ` (${groupWords(i.group_name)})` : '');
  for (const on of [...days.keys()].sort()) {
    lines.push('', longDay(on) || on);
    for (const i of days.get(on).sort(byTime)) {
      const slot = SLOT_LABEL[i.placed_slot];
      lines.push(`• ${slot ? `${slot}: ` : ''}${i.name}${extra(i)}`);
    }
  }
  if (waiting.length) {
    lines.push('', days.size ? 'Not on a day yet' : 'On the list');
    for (const i of waiting) lines.push(`• ${i.name}${extra(i)}`);
  }
  if (!live.length) lines.push('', 'Nothing on this list yet.');
  return lines.join('\n');
}

/** A file name for the list's text: "Christmas food.txt". Pure. */
export function listFileName(title = '') {
  const safe = String(title).replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  return `${safe || 'List'}.txt`;
}

/** "Turkey, roast potatoes and 3 more". Pure. */
export function namesWords(items = []) {
  const names = items.map((i) => i.name);
  if (names.length <= 2) return names.join(' and ');
  if (names.length === 3) return `${names[0]}, ${names[1]} and ${names[2]}`;
  return `${names[0]}, ${names[1]} and ${names.length - 2} more`;
}

export function render(mountEl) {
  let destroyed = false;
  const today = todayIso();
  const listId = new URLSearchParams(window.location.hash.split('?')[1] || '').get('id') || '';
  const chosen = new Set();
  let data = readListsNow();
  let members = [];
  let me = null;

  const back = el('a', { class: 'back-link', href: '#/plan-lists', text: 'Lists' });
  const h1 = el('h1', { tabindex: '-1' });
  const meta = el('p', { class: 'field-hint list-meta' });
  const editList = el('button', { type: 'button', class: 'btn btn-small list-edit', text: 'Edit', 'aria-haspopup': 'dialog', 'aria-label': 'Edit the list: name, date, who sees it' });
  const reuse = el('button', { type: 'button', class: 'btn list-edit', text: 'Use this list again', 'aria-haspopup': 'dialog' });
  // v12 (13 Dec 2026): send the list to family, as text. You send it from
  // your own phone; nothing is sent for you.
  // v16: one sheet: the text day by day, Send it, or Download as text.
  const sendList = el('button', { type: 'button', class: 'btn btn-small list-edit', text: 'Send', 'aria-haspopup': 'dialog', 'aria-label': 'Send or download this list' });
  sendList.addEventListener('click', () => {
    const t = list() || {};
    const text = listText(t, mine());
    openDetailSheet({
      title: 'Send this list',
      subtitle: 'The meals and the days they are on.',
      returnFocusTo: sendList,
      build(body, api) {
        const who = visibilityWords(t, members);
        body.appendChild(el('p', { class: 'field-hint', text: who
          ? `In the app: ${who.charAt(0).toLowerCase()}${who.slice(1)}. Change it in Edit.`
          : 'Everyone in your household already sees this list in the app.' }));
        const preview = el('pre', { class: 'list-send-text', tabindex: '0', 'aria-label': 'The list as text', text });
        body.appendChild(preview);
        const send = el('button', { type: 'button', class: 'btn btn-primary', text: 'Send' });
        send.addEventListener('click', async () => {
          try {
            if ('share' in navigator) { await navigator.share({ title: t.title || 'List', text }); api.close(); return; }
            await navigator.clipboard.writeText(text);
            showToast('Copied. Paste it into a message.');
            api.close();
          } catch (err) {
            if (err && err.name === 'AbortError') return;
            showToast('That didn’t send. Try Download as text.');
          }
        });
        const download = el('button', { type: 'button', class: 'btn', text: 'Download as text' });
        download.addEventListener('click', () => {
          try {
            const blob = new Blob([text + '\n'], { type: 'text/plain;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = el('a', { href: url, download: listFileName(t.title) });
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            announce(`Downloaded ${listFileName(t.title)}.`);
            showToast('Saved to your downloads.');
          } catch {
            showToast('That didn’t download. Try again.');
          }
        });
        body.appendChild(el('div', { class: 'list-send-actions' }, [send, download]));
      }
    });
  });
  mountEl.append(back, el('div', { class: 'list-title-row' }, [h1, el('div', { class: 'list-title-actions' }, [sendList, editList])]), meta);

  // ---- Write ----------------------------------------------------------
  const addForm = el('form', { class: 'list-add', novalidate: '' });
  const addInput = el('textarea', { id: 'list-add-text', rows: '2', maxlength: '2000', autocomplete: 'off', enterkeyhint: 'enter' });
  const addHint = el('p', { class: 'field-hint', id: 'list-add-hint', text: 'One thing at a time, or paste several lines.' });
  addInput.setAttribute('aria-describedby', addHint.id);
  const addBtn = el('button', { type: 'submit', class: 'btn', text: 'Add' });
  const addRecipe = el('button', { type: 'button', class: 'btn', text: 'Add a recipe' });
  // v11 (12 Dec 2026): typing finds the recipe. Matches show as you type;
  // words that match nothing offer to become a recipe.
  const suggest = el('div', { class: 'list-suggest', id: 'list-add-suggest', 'aria-live': 'polite' });
  addForm.append(field('Add to the list', addInput, addHint), suggest, el('div', { class: 'list-add-buttons' }, [addBtn, addRecipe]));

  // ---- Choose ---------------------------------------------------------
  const chooseRow = el('div', { class: 'list-choose-row' });
  const chooseAll = el('input', { type: 'checkbox', id: 'list-choose-all' });
  const chooseAllLabel = el('label', { for: 'list-choose-all', class: 'list-choose-all', text: 'Choose everything' });
  chooseAllLabel.prepend(chooseAll);
  const chosenStatus = el('p', { class: 'list-chosen', role: 'status' });
  chooseRow.append(chooseAllLabel, chosenStatus);
  const groupsWrap = el('div', { class: 'list-groups' });
  const empty = el('p', { class: 'field-hint list-empty' });
  mountEl.append(chooseRow, groupsWrap, empty, addForm);

  // ---- Act on the chosen ------------------------------------------------
  const actions = el('div', { class: 'list-actions', role: 'group', 'aria-label': 'With the chosen things' });
  const groupBtn = el('button', { type: 'button', class: 'btn', text: 'Group' });
  const offBtn = el('button', { type: 'button', class: 'btn', text: 'Take off days' });
  const editBtn = el('button', { type: 'button', class: 'btn', text: 'Edit' });
  const findBtn = el('button', { type: 'button', class: 'btn', text: 'Find a recipe', 'aria-haspopup': 'dialog' });
  const removeBtn = el('button', { type: 'button', class: 'btn', text: 'Remove' });
  actions.append(findBtn, groupBtn, offBtn, editBtn, removeBtn);
  const where = el('p', { class: 'field-hint lists-where', role: 'status' });
  // v8: shopping days for an event (Graeme, 4 Dec 2026).
  const shopWrap = el('section', { class: 'list-shop', 'aria-labelledby': 'list-shop-h' });
  mountEl.append(shopWrap, actions, where);
  const bar = createActionBar({ label: 'Put on a day', onClick: () => openPlace(bar.element.querySelector('button')) });
  mountEl.appendChild(bar.element);

  const list = () => data.lists.find((l) => l.id === listId);
  const mine = () => itemsOf(data.items, listId);
  const chosenItems = () => mine().filter((i) => chosen.has(i.id));

  function refresh() { data = readListsNow(); paint(); }

  function paint() {
    const theList = list();
    if (!theList || theList.archived) {
      h1.textContent = 'This list has gone';
      meta.textContent = 'It may have been archived on another phone.';
      for (const node of [editList, reuse, addForm, chooseRow, groupsWrap, actions, bar.element]) node.hidden = true;
      return;
    }
    const items = mine();
    for (const id of [...chosen]) if (!items.some((i) => i.id === id)) chosen.delete(id);
    h1.textContent = theList.title;
    const things = theList.kind === 'things';
    const doneCount = items.filter((i) => i.done).length;
    meta.textContent = [theList.occasion_date ? longDay(theList.occasion_date) : '',
      things ? (items.length ? `${doneCount} of ${items.length} done` : 'Nothing written yet') : summaryOf(items),
      visibilityWords(theList, members)].filter(Boolean).join('. ');
    const ideasFor = ideasSlotOf(theList);
    if (ideasFor) meta.textContent = `Shows on every ${ideasFor} plate, ready to pick. Picking one keeps it here. ${summaryOf(items)}`;
    if (things) { shopWrap.hidden = true; paintThings(items); return; }
    for (const node of [chooseRow, actions, bar.element]) node.hidden = false;
    paintShop(theList);
    if (ideasFor) shopWrap.hidden = true;

    const focusedId = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.item : null;
    groupsWrap.replaceChildren();
    // v14: in date order, a heading per day.
    const groups = sectionsByDate(items);
    const heads = groups.length > 1 || groups.some((g) => g.kind !== 'loose');
    const headWords = (g) => {
      if (g.kind === 'day') return longDay(g.on);
      if (g.kind === 'loose') return 'Not on a day yet';
      return g.on && !/^\d{4}-\d{2}-\d{2}$/.test(g.name) ? `${g.name} · ${shortDay(g.on)}` : groupWords(g.name);
    };
    groups.forEach((group, gi) => {
      const section = el('section', { class: 'list-group' });
      if (heads) {
        const headId = `list-group-${gi}`;
        section.setAttribute('aria-labelledby', headId);
        const all = group.items.every((i) => chosen.has(i.id));
        const pick = el('button', { type: 'button', class: 'btn list-group-pick',
          text: all ? 'Unchoose these' : 'Choose these' });
        pick.addEventListener('click', () => {
          for (const i of group.items) { if (all) chosen.delete(i.id); else chosen.add(i.id); }
          paint();
          pick.focus();
          announceCount();
        });
        section.appendChild(el('div', { class: 'list-group-head' }, [
          el('h2', { id: headId, text: headWords(group) }), pick
        ]));
      }
      const pills = el('ul', { class: 'list-pills' });
      for (const item of group.items) {
        const on = chosen.has(item.id);
        const note = group.kind === 'day' ? slotWord(item.placed_slot).replace(/^./, (c) => c.toUpperCase())
          : (placedWords(item) || (item.meal_id || item.library_slug ? 'Recipe' : ''));
        const pill = el('button', { type: 'button', class: 'chip-toggle list-pill', 'aria-pressed': String(on), 'data-item': item.id }, [
          el('span', { class: 'list-pill-tick', 'aria-hidden': 'true', text: on ? '✓' : '' }),
          el('span', { class: 'list-pill-name', text: item.name })
        ]);
        if (note) pill.appendChild(el('span', { class: 'list-pill-note', text: note }));
        pill.addEventListener('click', () => {
          if (chosen.has(item.id)) chosen.delete(item.id); else chosen.add(item.id);
          paint();
          announceCount();
        });
        pills.appendChild(el('li', {}, [pill]));
      }
      section.appendChild(pills);
      groupsWrap.appendChild(section);
    });
    if (focusedId) {
      const again = [...groupsWrap.querySelectorAll('[data-item]')].find((n) => n.dataset.item === focusedId);
      if (again) again.focus();
    }

    empty.textContent = items.length ? '' : 'Nothing here yet. Write what you fancy below; it does not need a day.';
    chooseRow.hidden = !items.length;
    chooseAll.checked = items.length > 0 && chosen.size === items.length;
    chooseAll.indeterminate = chosen.size > 0 && chosen.size < items.length;
    const picked = chosenItems();
    chosenStatus.textContent = picked.length ? `${picked.length} chosen` : 'Tap things to choose them.';
    actions.hidden = !picked.length;
    offBtn.hidden = !picked.some(isPlaced);
    editBtn.hidden = picked.length !== 1;
    findBtn.hidden = !(forFood() && picked.length === 1 && !hasRecipe(picked[0]));
    bar.setDisabled(!picked.length);
    bar.setLabel(picked.length && picked.every(isPlaced) ? 'Move to another day' : 'Put on a day');
  }

  // ---- v14: shopping days, the household's -------------------------------------
  // Graeme, 15 Dec 2026: "simply a day for shopping. Eg, Saturday 19th,
  // Tuesday 22nd December. Then shopping can work from the plan to fill the
  // list." The same days as Shop; what this list's meals need goes on the
  // shopping list by itself, on the shop before each meal.
  let folded = false;
  function paintShop(theList) {
    shopWrap.hidden = false;
    // Days set on this list before v14 join the household's, once, and the
    // list's meals then flow to the shopping list like any others.
    const old = (theList.shopping && theList.shopping.days) || [];
    if (old.length && !folded) {
      folded = true;
      for (const d of old) if (d.on >= today) addHouseDay(d.on, today);
      updateList(theList.id, { shopping: null }).then(() => { requestListSync(); if (!destroyed) refresh(); });
    }
    const days = shopDays(today);
    const change = el('button', { type: 'button', class: 'btn btn-small', 'aria-haspopup': 'dialog', text: days.length ? 'Change' : 'Add days' });
    change.addEventListener('click', () => openShopDays({ opener: change, todayIso: today, onChange: () => { if (!destroyed) paint(); } }));
    const words = days.length
      ? el('p', { class: 'list-shop-days', text: daysWords(days) })
      : el('p', { class: 'field-hint', text: 'Add the days you shop. The food goes on the list.' });
    const parts = [el('div', { class: 'list-group-head' }, [el('h2', { id: 'list-shop-h', text: 'Shopping days' }), change]), words];
    if (days.length && mine().some(isPlaced)) parts.push(el('a', { class: 'card-link', href: '#/shopping', text: 'See the shopping list' }));
    shopWrap.replaceChildren(...parts);
  }

  // ---- Things lists: tick off ---------------------------------------------
  function paintThings(items) {
    const focusedId = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.item : null;
    chooseRow.hidden = true;
    actions.hidden = true;
    bar.element.hidden = true;
    groupsWrap.replaceChildren();
    const groups = groupsOf(items);
    const anyNamed = groups.some((g) => g.name);
    groups.forEach((group, gi) => {
      const section = el('section', { class: 'list-group' });
      if (group.name || anyNamed) {
        const headId = `list-group-${gi}`;
        section.setAttribute('aria-labelledby', headId);
        section.appendChild(el('h2', { id: headId, class: 'list-things-h', text: group.name || 'Not in a group' }));
      }
      const ul = el('ul', { class: 'list-things' });
      for (const item of group.items) {
        const id = `list-thing-${item.id}`;
        const box = el('input', { type: 'checkbox', id, class: 'prep-box', 'data-item': item.id });
        box.checked = item.done;
        box.addEventListener('change', async () => {
          await setItemsDone([item.id], box.checked);
          refresh();
          announce(box.checked ? `${item.name} done.` : `${item.name} not done.`);
        });
        const label = el('label', { for: id, class: 'prep-job' }, [box, el('span', { class: 'prep-words' }, [el('span', { class: 'prep-text', text: item.name })])]);
        label.classList.toggle('is-done', item.done);
        const edit = el('button', { type: 'button', class: 'btn btn-small list-thing-edit', text: 'Edit', 'aria-label': `Edit ${item.name}`, 'data-item': `edit-${item.id}` });
        edit.addEventListener('click', () => openEdit(item, edit));
        ul.appendChild(el('li', { class: 'list-thing' }, [label, edit]));
      }
      section.appendChild(ul);
      groupsWrap.appendChild(section);
    });
    if (focusedId) {
      const again = [...groupsWrap.querySelectorAll('[data-item]')].find((n) => n.dataset.item === focusedId);
      if (again) again.focus();
    }
    empty.textContent = items.length ? '' : 'Nothing here yet. Write the first thing below.';
  }

  function announceCount() {
    const n = chosen.size;
    announce(n ? `${n} chosen.` : 'Nothing chosen.');
  }

  function showWhere(res) {
    where.textContent = res && res.where === 'phone' ? 'Kept on this phone for now. It joins your household when it can.' : '';
  }

  // ---- Writing --------------------------------------------------------
  let recipes = null; let recipesLoading = null;
  let recipeIds = null;
  // A recipe, not an idea: from the library, or one of your recipes. Until
  // your recipes have loaded, a meal_id counts as one.
  const hasRecipe = (i) => Boolean(i.library_slug) || (Boolean(i.meal_id) && (!recipeIds || recipeIds.has(i.meal_id)));
  function loadRecipes() {
    if (recipes || recipesLoading) return recipesLoading;
    recipesLoading = Promise.all([listMeals().catch(() => null), loadAllRecipes().catch(() => null)]).then(([m, l]) => {
      // listMeals leaves ideas out, so these are real recipes only.
      const yours = m && m.ok ? (m.data || []).filter((x) => x && x.name).map((x) => ({ id: x.id, name: x.name, from: 'Yours' })) : [];
      recipeIds = new Set(yours.map((x) => x.id));
      const lib = l && l.ok ? (l.data || []).filter((x) => x && x.name && !String(x.slug || '').startsWith('part-')).map((x) => ({ slug: x.slug, name: x.name, from: 'Library' })) : [];
      recipes = [...yours, ...lib];
      if (!destroyed) paintSuggest();
    });
    return recipesLoading;
  }
  const forFood = () => (list() || {}).kind !== 'things';
  const oneLine = (t) => t.trim() && !/\n/.test(t.trim());

  function hitButton(hit, onPick, words) {
    const b = el('button', { type: 'button', class: 'btn list-find-hit' }, [
      el('span', { text: words || hit.name }), el('span', { class: 'list-find-from', text: hit.from })
    ]);
    b.addEventListener('click', () => onPick(hit));
    return el('li', {}, [b]);
  }

  // While typing: recipes that match, one tap to add the recipe itself.
  function paintSuggest() {
    const text = addInput.value;
    if (!forFood() || !oneLine(text) || text.trim().length < 3) { suggest.replaceChildren(); return; }
    if (!recipes) { loadRecipes(); suggest.replaceChildren(el('p', { class: 'field-hint', text: 'Looking for recipes…' })); return; }
    const found = matchRecipes(text, recipes, 5);
    if (!found.length) { suggest.replaceChildren(el('p', { class: 'field-hint', text: 'No recipe by that name yet. Add it, and you can make it one.' })); return; }
    const ul = el('ul', { class: 'list-find-results', 'aria-label': 'Matching recipes' });
    for (const { hit } of found) ul.appendChild(hitButton(hit, addHit));
    const close = !found[0].full;
    suggest.replaceChildren(el('p', { class: 'list-suggest-h', text: close ? 'Close recipes' : (found.length === 1 ? 'A recipe that matches' : 'Recipes that match') }), ul);
  }
  async function addHit(hit) {
    const res = await addItems(listId, '', { meal: hit });
    if (destroyed) return;
    if (!res.ok) { showToast(res.error.message); return; }
    addInput.value = '';
    suggest.replaceChildren();
    refresh();
    showWhere(res);
    announce(`Added ${hit.name}, with its recipe.`);
    addInput.focus();
  }
  addInput.addEventListener('input', paintSuggest);
  addInput.addEventListener('focus', () => { if (forFood()) loadRecipes(); }, { once: true });

  // After adding words that are not a recipe: link one, or write it as one.
  function offerAfter(item) {
    const found = recipes ? matchRecipes(item.name, recipes, 3) : [];
    const write = el('a', { class: 'btn', href: writeHref(item), text: 'Write it as a recipe' });
    const keep = el('button', { type: 'button', class: 'btn btn-quiet', text: 'Keep as words' });
    keep.addEventListener('click', () => { suggest.replaceChildren(); addInput.focus(); });
    const parts = [el('p', { class: 'list-suggest-h', text: found.length ? `Is “${item.name}” one of these?` : `“${item.name}” isn’t a recipe yet.` })];
    if (found.length) {
      const ul = el('ul', { class: 'list-find-results', 'aria-label': `Recipes for ${item.name}` });
      for (const { hit } of found) {
        ul.appendChild(hitButton(hit, async (h) => {
          const res = await linkRecipe(item.id, h, await libraryMap(h));
          if (!res.ok) { showToast(res.error.message); return; }
          suggest.replaceChildren();
          refresh();
          announce(`${h.name}: recipe linked.`);
          addInput.focus();
        }));
      }
      parts.push(ul);
    }
    parts.push(el('div', { class: 'list-add-buttons' }, [write, keep]));
    suggest.replaceChildren(...parts);
  }

  async function addTyped() {
    const text = addInput.value;
    if (!text.trim()) { announce('Write something to add first.'); addInput.focus(); return; }
    // One line that is exactly a recipe's name: add the recipe, not the words.
    if (forFood() && oneLine(text)) {
      await loadRecipes();
      const exact = matchRecipes(text, recipes || [], 1).find((m) => m.exact);
      if (exact) { await addHit(exact.hit); return; }
    }
    const res = await addItems(listId, text);
    if (destroyed) return;
    if (!res.ok) { showToast(res.error.message); return; }
    addInput.value = '';
    suggest.replaceChildren();
    refresh();
    showWhere(res);
    announce(res.data.length === 1 ? `Added ${res.data[0].name}.` : `Added ${res.data.length} things.`);
    if (forFood() && res.data.length === 1) offerAfter(res.data[0]);
    addInput.focus();
  }
  addForm.addEventListener('submit', (event) => { event.preventDefault(); addTyped(); });
  // Enter adds; Shift and Enter starts a new line, for writing several.
  addInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); addTyped(); }
  });

  chooseAll.addEventListener('change', () => {
    if (chooseAll.checked) for (const i of mine()) chosen.add(i.id); else chosen.clear();
    paint();
    announceCount();
  });

  // ---- A recipe finder, used to add one and to link one -------------------
  function recipeFinder(body, { onPick, label = 'Find a recipe' }) {
    const id = `list-find-${Math.random().toString(36).slice(2, 7)}`;
    const input = el('input', { id, type: 'search', autocomplete: 'off', enterkeyhint: 'search' });
    const results = el('ul', { class: 'list-find-results', 'aria-live': 'polite' });
    const hint = el('p', { class: 'field-hint', text: 'Your recipes first, then the Community library.' });
    body.append(field(label, input, hint), results);
    let yours = null; let library = null;
    Promise.all([listMeals().catch(() => null), loadAllRecipes().catch(() => null)]).then(([m, l]) => {
      yours = m && m.ok ? m.data : [];
      library = l && l.ok ? l.data : [];
      show();
    });
    function show() {
      results.replaceChildren();
      const term = input.value.trim().toLowerCase();
      if (!term) return;
      if (!yours) { results.appendChild(el('li', { class: 'field-hint', text: 'Loading recipes…' })); return; }
      const hits = matchRecipes(term, [
        ...yours.filter((m) => m && m.name).map((m) => ({ id: m.id, name: m.name, from: 'Yours' })),
        ...library.filter((r) => r && r.name && !String(r.slug || '').startsWith('part-')).map((r) => ({ slug: r.slug, name: r.name, from: 'Library' }))
      ], 10).map((m) => m.hit);
      if (!hits.length) { results.appendChild(el('li', { class: 'field-hint', text: 'No recipe by that name. You can add it as words; it goes on the plan as an idea.' })); return; }
      for (const hit of hits) {
        const b = el('button', { type: 'button', class: 'btn list-find-hit' }, [
          el('span', { text: hit.name }), el('span', { class: 'list-find-from', text: hit.from })
        ]);
        b.addEventListener('click', () => onPick(hit));
        results.appendChild(el('li', {}, [b]));
      }
    }
    input.addEventListener('input', show);
    return input;
  }

  addRecipe.addEventListener('click', () => {
    openDetailSheet({
      title: 'Add a recipe',
      returnFocusTo: addRecipe,
      onClose: refresh,
      build(body, api) {
        const input = recipeFinder(body, {
          async onPick(hit) {
            const res = await addItems(listId, '', { meal: hit });
            if (!res.ok) { showToast(res.error.message); return; }
            announce(`Added ${hit.name}.`);
            showWhere(res);
            api.close();
          }
        });
        input.focus();
      }
    });
  });

  // ---- Put on a day -----------------------------------------------------
  async function openPlace(opener) {
    const picked = chosenItems();
    if (!picked.length) { announce('Choose something first.'); return; }
    const sameGroup = picked.length > 1 && picked.every((i) => i.group_name && i.group_name === picked[0].group_name);
    openDaySheet({
      opener,
      title: 'Put on a day',
      subtitle: namesWords(picked),
      todayIso: today,
      iso: isPlaced(picked[0]) ? picked[0].placed_on : today,
      slot: suggestSlot(picked, list().title),
      count: picked.length,
      // A group goes on together; a handful of loose dinners usually spread.
      spread: picked.length > 1 && !sameGroup && picked.every((i) => !i.group_name) && /dinner/i.test(list().title),
      onClose: refresh,
      async onChoose({ iso, slot, spread }) {
        const needLibrary = picked.some((i) => i.library_slug && !i.meal_id);
        let bySlug = null;
        if (needLibrary) {
          const lib = await loadAllRecipes().catch(() => null);
          bySlug = new Map(((lib && lib.ok && lib.data) || []).map((r) => [r.slug, r]));
        }
        const res = await placeItems(picked.map((i) => i.id), { iso, slot, spread }, bySlug);
        if (destroyed) return false;
        if (!res.ok) { showToast(res.error.message); announce(res.error.message); return false; }
        const { placed, failed } = res.data;
        const when = spread ? `from ${longDay(iso)}` : `on ${longDay(iso)}`;
        const msg = failed.length
          ? `${placed} put ${when}. ${namesWords(failed.map((name) => ({ name })))} could not be added; try again.`
          : `${placed === 1 ? namesWords(picked) : `${placed} things`} ${placed === 1 ? 'is' : 'are'} ${when}, ${slotWord(slot)}.`;
        chosen.clear();
        showToast(msg, failed.length ? {} : {
          undo: async () => { await takeOff(picked.map((i) => i.id)); refresh(); announce('Taken off again.'); }
        });
        announce(msg);
        return true;
      }
    });
  }

  // ---- Take off, group, edit, remove ------------------------------------
  offBtn.addEventListener('click', async () => {
    const picked = chosenItems().filter(isPlaced);
    const res = await takeOff(picked.map((i) => i.id));
    if (destroyed) return;
    if (!res.ok) { showToast(res.error.message); return; }
    chosen.clear();
    refresh();
    const msg = `${namesWords(picked)} taken off ${picked.length === 1 ? 'its day' : 'their days'}. Still on the list.`;
    showToast(msg);
    announce(msg);
    addInput.focus();
  });

  groupBtn.addEventListener('click', () => {
    const picked = chosenItems();
    const existing = [...new Set(mine().map((i) => i.group_name).filter(Boolean))];
    openDetailSheet({
      title: 'Group',
      subtitle: namesWords(picked),
      returnFocusTo: groupBtn,
      onClose: refresh,
      build(body, api) {
        const input = el('input', { id: 'list-group-name', type: 'text', maxlength: String(MAX_GROUP), autocomplete: 'off',
          placeholder: /christmas/i.test(list().title) ? 'Christmas dinner' : 'Sunday roast' });
        const hint = el('p', { class: 'field-hint', id: 'list-group-hint', text: 'Things in a group can go on a day together.' });
        input.setAttribute('aria-describedby', hint.id);
        body.appendChild(field('Group name', input, hint));
        if (existing.length) {
          const row = el('div', { class: 'list-group-existing', role: 'group', 'aria-label': 'Groups already on this list' });
          for (const name of existing) {
            const b = el('button', { type: 'button', class: 'chip-toggle', 'aria-pressed': 'false', text: name });
            b.addEventListener('click', () => { input.value = name; input.focus(); });
            row.appendChild(b);
          }
          body.appendChild(row);
        }
        const save = el('button', { type: 'button', class: 'btn btn-primary', text: 'Put in this group' });
        save.addEventListener('click', async () => {
          const name = input.value.trim();
          if (!name) { announce('Give the group a name first.'); input.focus(); return; }
          const res = await setGroup(picked.map((i) => i.id), name);
          showWhere(res);
          chosen.clear();
          api.close();
          announce(`In ${name}.`);
        });
        body.appendChild(save);
        if (picked.some((i) => i.group_name)) {
          const out = el('button', { type: 'button', class: 'btn', text: 'Take out of the group' });
          out.addEventListener('click', async () => {
            const res = await setGroup(picked.map((i) => i.id), '');
            showWhere(res);
            api.close();
            announce('Taken out of the group.');
          });
          body.appendChild(out);
        }
        input.focus();
      }
    });
  });

  // ---- v15: Find a recipe for a thing on the list --------------------------
  const writeHref = (item) => `#/recipe-edit?name=${encodeURIComponent(item.name)}&list=${encodeURIComponent(listId)}&item=${encodeURIComponent(item.id)}`;
  async function libraryMap(hit) {
    if (!hit || !hit.slug) return null;
    const lib = await loadAllRecipes().catch(() => null);
    return new Map(((lib && lib.ok && lib.data) || []).map((r) => [r.slug, r]));
  }

  findBtn.addEventListener('click', () => {
    const [item] = chosenItems();
    if (item) openFind(item, findBtn);
  });

  function openFind(item, opener) {
    openDetailSheet({
      title: 'Find a recipe',
      subtitle: isPlaced(item) ? `${item.name} · ${shortDay(item.placed_on)}` : item.name,
      returnFocusTo: opener,
      onClose: refresh,
      build(body, api) {
        const head = el('h3', { class: 'list-suggest-h', text: 'Looking…' });
        const ul = el('ul', { class: 'list-find-results', 'aria-label': `Recipes for ${item.name}` });
        const search = el('input', { id: 'list-find-other', type: 'search', autocomplete: 'off', enterkeyhint: 'search' });
        const write = el('a', { class: 'btn', href: writeHref(item), text: 'Write it as a recipe' });
        body.append(head, ul, field('Or search', search), el('div', { class: 'list-add-buttons' }, [write]));
        async function pick(hit, b) {
          b.disabled = true;
          const res = await linkRecipe(item.id, hit, await libraryMap(hit));
          if (destroyed) return;
          if (!res.ok) { b.disabled = false; showToast(res.error.message); announce(res.error.message); return; }
          chosen.clear();
          api.close();
          const words = isPlaced(item) ? `${hit.name}: on ${shortDay(item.placed_on)} with its recipe.` : `${hit.name}: recipe linked.`;
          showToast(words); announce(words);
        }
        function show() {
          const term = search.value.trim() || item.name;
          const found = matchRecipes(term, recipes || [], 6);
          ul.replaceChildren();
          for (const { hit } of found) {
            const b = el('button', { type: 'button', class: 'btn list-find-hit' }, [
              el('span', { text: hit.name }), el('span', { class: 'list-find-from', text: hit.from })
            ]);
            b.addEventListener('click', () => pick(hit, b));
            ul.appendChild(el('li', {}, [b]));
          }
          const own = !search.value.trim();
          head.textContent = found.length
            ? (own ? `Recipes like “${item.name}”` : 'Recipes that match')
            : (own ? `No recipe called “${item.name}” yet.` : 'Nothing matches that.');
          write.textContent = found.length ? 'None of these? Write it' : 'Write it as a recipe';
        }
        search.addEventListener('input', show);
        Promise.resolve(loadRecipes()).then(() => { if (!destroyed) show(); });
        if (recipes) show();
        (ul.querySelector('button') || search).focus();
      }
    });
  }

  editBtn.addEventListener('click', () => {
    const [item] = chosenItems();
    if (item) openEdit(item, editBtn);
  });

  function openEdit(item, opener) {
    const things = (list() || {}).kind === 'things';
    openDetailSheet({
      title: 'Edit',
      subtitle: item.name,
      returnFocusTo: opener,
      onClose: refresh,
      build(body, api) {
        const name = el('input', { id: 'list-item-name', type: 'text', maxlength: '120', value: item.name, autocomplete: 'off' });
        body.appendChild(field('Name', name));
        const save = el('button', { type: 'button', class: 'btn btn-primary', text: 'Save' });
        save.addEventListener('click', async () => {
          const res = await updateItem(item.id, { name: name.value });
          if (!res.ok) { showToast(res.error.message); name.focus(); return; }
          showWhere(res);
          api.close();
          announce('Saved.');
        });
        body.appendChild(save);

        if (things) {
          const group = el('input', { id: 'list-thing-group', type: 'text', maxlength: String(MAX_GROUP), value: item.group_name || '', autocomplete: 'off' });
          const groupSave = el('button', { type: 'button', class: 'btn', text: 'Put in this group' });
          groupSave.addEventListener('click', async () => { await setGroup([item.id], group.value); api.close(); announce(group.value.trim() ? `In ${group.value.trim()}.` : 'Out of the group.'); });
          body.append(field('Group (optional)', group, el('p', { class: 'field-hint', text: 'Like a person’s name on a presents list.' })), groupSave);
          const asJob = el('button', { type: 'button', class: 'btn', text: 'Put on a day as a job', 'aria-haspopup': 'dialog' });
          asJob.addEventListener('click', () => {
            api.close();
            openDaySheet({
              opener,
              title: 'Put on a day as a job',
              subtitle: `${item.name}. It shows in Upkeep and on Today that day.`,
              todayIso: today,
              askSlot: false,
              async onChoose({ iso }) {
                const res = await addOneOff({ title: item.name, due_on: iso, minutes: 20 });
                if (destroyed) return false;
                if (!res.ok) { showToast(res.error.message); return false; }
                refresh();
                const msg = `${item.name} is a job on ${longDay(iso)}. Tick it here when it’s done, or in Upkeep.`;
                showToast(msg); announce(msg);
                return true;
              }
            });
          });
          body.appendChild(asJob);
          const remove = el('button', { type: 'button', class: 'btn', text: 'Remove' });
          remove.addEventListener('click', async () => {
            await removeItems([item.id]);
            api.close();
            showToast(`Removed ${item.name}.`, { undo: async () => { await restoreItems([item.id]); refresh(); announce('Back on the list.'); } });
            announce(`Removed ${item.name}.`);
          });
          body.appendChild(remove);
          name.focus();
          return;
        }
        const recipe = el('section', { class: 'list-item-recipe', 'aria-labelledby': 'list-item-recipe-h' });
        recipe.appendChild(el('h3', { id: 'list-item-recipe-h', text: 'Recipe' }));
        if (hasRecipe(item)) {
          const href = item.meal_id ? `#/recipe?m=${encodeURIComponent(item.meal_id)}` : `#/recipe?r=${encodeURIComponent(item.library_slug)}`;
          recipe.appendChild(el('a', { class: 'card-link', href, text: 'Open the recipe' }));
          const unlink = el('button', { type: 'button', class: 'btn', text: 'Use a different recipe' });
          unlink.addEventListener('click', async () => {
            await updateItem(item.id, { meal_id: null, library_slug: null });
            api.close();
            announce('Recipe unlinked. Choose Edit to link another.');
          });
          recipe.appendChild(unlink);
        } else {
          recipe.appendChild(el('p', { class: 'field-hint', text: 'No recipe yet. On a day it shows as an idea, and you can find a recipe later.' }));
          recipeFinder(recipe, {
            label: 'Link a recipe',
            async onPick(hit) {
              const res = await linkRecipe(item.id, hit, await libraryMap(hit));
              if (!res.ok) { showToast(res.error.message); return; }
              api.close();
              announce(`Linked to ${hit.name}.`);
            }
          });
        }
        body.appendChild(recipe);

        if (isPlaced(item)) {
          const off = el('button', { type: 'button', class: 'btn', text: `Take off ${shortDay(item.placed_on)}` });
          off.addEventListener('click', async () => {
            const res = await takeOff([item.id]);
            if (!res.ok) { showToast(res.error.message); return; }
            api.close();
            announce('Taken off. Still on the list.');
          });
          body.appendChild(off);
        }
        name.focus();
      }
    });
  }

  removeBtn.addEventListener('click', async () => {
    const picked = chosenItems();
    const onDays = picked.filter(isPlaced).length;
    if (onDays) {
      const ok = await confirmDialog({
        title: `Remove ${picked.length === 1 ? 'this' : `these ${picked.length}`}?`,
        message: `${onDays === 1 ? 'One is' : `${onDays} are`} on a day. Removing takes ${onDays === 1 ? 'it' : 'them'} off the plan too.`,
        confirmLabel: 'Remove',
        cancelLabel: 'Keep'
      });
      if (!ok) { removeBtn.focus(); return; }
    }
    const res = await removeItems(picked.map((i) => i.id));
    if (destroyed) return;
    if (!res.ok) { showToast(res.error.message); return; }
    chosen.clear();
    refresh();
    showWhere(res);
    const ids = picked.map((i) => i.id);
    const msg = `Removed ${namesWords(picked)}.`;
    showToast(msg, { undo: async () => { await restoreItems(ids); refresh(); announce('Back on the list.'); } });
    announce(msg);
    addInput.focus();
  });

  editList.addEventListener('click', () => {
    const theList = list();
    if (!theList) return;
    openDetailSheet({
      title: 'Edit list',
      returnFocusTo: editList,
      onClose: refresh,
      build(body, api) {
        const title = el('input', { id: 'list-edit-title', type: 'text', maxlength: '80', value: theList.title, autocomplete: 'off' });
        const date = el('input', { id: 'list-edit-date', type: 'date', value: theList.occasion_date || '' });
        body.append(field('Name', title), field('Date (optional)', date));
        // Who can see it: decided by whoever made the list.
        let vis = theList.visibility;
        const hidden = new Set(theList.hidden_from);
        const others = members.filter((m) => m.user_id && m.user_id !== me);
        if (canManage(theList, me)) {
          const set = el('fieldset', { class: 'list-slots list-visibility' }, [el('legend', { text: 'Who can see it' })]);
          const pick = el('div', { class: 'days-fill-set list-hidden-from' });
          for (const v of VISIBILITY) {
            if (v.value === 'hidden' && !others.length) continue;
            const rid = `list-vis-${v.value}`;
            const radio = el('input', { type: 'radio', name: 'list-vis', id: rid, value: v.value });
            radio.checked = v.value === vis;
            radio.addEventListener('change', () => { vis = v.value; pick.hidden = vis !== 'hidden'; });
            set.appendChild(el('label', { for: rid, class: 'list-day-option' }, [radio, el('span', { text: v.value === 'hidden' && !isHearth() ? `${v.label} (Hearth)` : v.label })]));
          }
          for (const m of others) {
            const id = `list-hide-${m.id}`;
            const box = el('input', { type: 'checkbox', id });
            box.checked = hidden.has(m.id);
            box.addEventListener('change', () => { if (box.checked) hidden.add(m.id); else hidden.delete(m.id); });
            pick.appendChild(el('label', { for: id, class: 'list-day-option days-fill-option' }, [box, el('span', { text: `Hide from ${m.display_name}` })]));
          }
          pick.hidden = vis !== 'hidden';
          set.appendChild(pick);
          set.appendChild(el('p', { class: 'field-hint', text: 'Hidden means hidden: their phone is never sent it. Anyone without a login never sees the app.' }));
          body.appendChild(set);
        } else {
          const maker = members.find((m) => m.user_id === theList.user_id);
          body.appendChild(el('p', { class: 'field-hint', text: `${maker ? maker.display_name : 'Someone else'} made this list. Only they can change who sees it.` }));
        }
        const save = el('button', { type: 'button', class: 'btn btn-primary', text: 'Save' });
        save.addEventListener('click', async () => {
          if (vis === 'hidden' && !hidden.size) { announce('Tick who to hide it from, or choose Everyone.'); return; }
          // 30 Nov 2026: hiding a list from someone is Hearth's. A list hidden before stays hidden.
          if (vis === 'hidden' && theList.visibility !== 'hidden' && !isHearth()) { await showHearthCard('hiddenLists'); return; }
          const patch = { title: title.value, occasion_date: date.value || null };
          if (canManage(theList, me) && (vis !== theList.visibility || [...hidden].sort().join() !== [...theList.hidden_from].sort().join())) {
            patch.visibility = vis;
            patch.hidden_from = vis === 'hidden' ? [...hidden] : [];
          }
          const res = await updateList(listId, patch);
          if (!res.ok) { showToast(res.error.message); title.focus(); return; }
          showWhere(res);
          api.close();
          announce('Saved.');
        });
        const archive = el('button', { type: 'button', class: 'btn list-delete', text: 'Delete list' });
        archive.addEventListener('click', async () => {
          const ok = await confirmDialog({
            title: `Delete ${theList.title}?`,
            message: 'It leaves your lists. Anything already on a day stays on the plan.',
            confirmLabel: 'Delete',
            cancelLabel: 'Keep it'
          });
          if (!ok) return;
          await updateList(listId, { archived: true });
          api.close();
          afterSheetsClose(() => { window.location.hash = '#/plan-lists'; });
          showToast(`${theList.title} deleted.`);
        });
        // v7: Use this list again lives here, with the list's other settings.
        const again = el('button', { type: 'button', class: 'btn', text: 'Use this list again' });
        again.addEventListener('click', () => { api.close(); reuse.click(); });
        body.append(save, again, archive);
        title.focus();
      }
    });
  });

  // ---- Use this list again ------------------------------------------------
  reuse.addEventListener('click', () => {
    const theList = list();
    if (!theList) return;
    const items = mine();
    const placedCount = items.filter(isPlaced).length;
    openDetailSheet({
      title: 'Use this list again',
      subtitle: 'A copy with the same things, groups and recipes.',
      returnFocusTo: editList,
      build(body, api) {
        const title = el('input', { id: 'list-copy-title', type: 'text', maxlength: '80', value: theList.title, autocomplete: 'off' });
        const date = el('input', { id: 'list-copy-date', type: 'date', min: today, value: theList.occasion_date ? sameDayNextYear(theList.occasion_date) : '' });
        body.append(field('Name', title), field('Date (optional)', date));
        let keep = null;
        const preview = el('p', { class: 'field-hint', id: 'list-copy-days', 'aria-live': 'polite' });
        if (placedCount && theList.occasion_date) {
          keep = el('input', { type: 'checkbox', id: 'list-copy-keep' });
          keep.checked = isHearth();
          keep.setAttribute('aria-describedby', preview.id);
          body.appendChild(el('label', { for: 'list-copy-keep', class: 'list-choose-all' }, [keep,
            document.createTextNode(`Put the ${placedCount} things on the same days${isHearth() ? '' : ' (Hearth)'}`)]));
          const say = () => {
            if (!date.value) { preview.textContent = 'Give the copy a date to move the days to it.'; return; }
            const first = copiedDays(items, theList.occasion_date, date.value).sort((a, b) => a.iso.localeCompare(b.iso))[0];
            preview.textContent = first ? `For example, ${first.name} on ${longDay(first.iso)}.` : '';
          };
          date.addEventListener('change', say);
          say();
          body.appendChild(preview);
        }
        const go = el('button', { type: 'button', class: 'btn btn-primary', text: 'Make the copy' });
        go.addEventListener('click', async () => {
          const keepDays = Boolean(keep && keep.checked);
          if (keepDays && !isHearth()) { await showHearthCard('reuseDays'); return; }
          if (keepDays && !date.value) { announce('Give the copy a date first.'); date.focus(); return; }
          go.disabled = true;
          go.textContent = keepDays ? 'Copying and putting on days…' : 'Copying…';
          let bySlug = null;
          if (keepDays && items.some((i) => i.library_slug && !i.meal_id)) {
            const lib = await loadAllRecipes().catch(() => null);
            bySlug = new Map(((lib && lib.ok && lib.data) || []).map((r) => [r.slug, r]));
          }
          const room = await mayStartList();
          if (!room.ok) { await showHearthCard('lists', { fact: `Free keeps ${room.limit} lists at a time; deleting one makes room.` }); return; }
          const res = await copyList(listId, { title: title.value, occasion_date: date.value || null, keepDays }, bySlug, today);
          if (destroyed) return;
          go.disabled = false;
          go.textContent = 'Make the copy';
          if (!res.ok) { showToast(res.error.message); return; }
          api.close();
          const { list: made, placed, failed } = res.data;
          const notOn = failed.filter(Boolean).length;
          const msg = keepDays
            ? `${made.title} copied, ${placed} on their days.${notOn ? ` ${notOn} could not go on: their day has passed or the signal dropped.` : ''}`
            : `${made.title} copied. Nothing is on a day yet.`;
          window.location.hash = `#/plan-list?id=${encodeURIComponent(made.id)}`;
          showToast(msg);
          announce(msg);
        });
        body.appendChild(go);
        title.focus();
      }
    });
  });

  paint();
  Promise.all([loadHearth().catch(() => null), loadLists(), getHousehold().catch(() => null), myUserId()]).then(([, res, household, id]) => {
    if (destroyed) return;
    members = household && household.ok ? ((household.data && household.data.members) || []) : [];
    me = id;
    data = { lists: res.data.lists, items: res.data.items };
    paint();
    if (res.data.from === 'phone') where.textContent = 'Kept on this phone for now. It joins your household when it can.';
  });
  // v15: knowing which meals are only ideas decides who gets Find a recipe.
  if (forFood()) Promise.resolve(loadRecipes()).then(() => { if (!destroyed) paint(); });

  return () => { destroyed = true; };
}
