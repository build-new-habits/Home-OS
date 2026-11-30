// js/views/planDays.js — 30 Nov 2026 v7
// v7 (Graeme, 30 Nov 2026, of the Plan tab: "this hasn't changed at all"):
// this page IS Plan now. The Plan tab opens here: your lists at the top,
// then the next seven days, then what is not on a day yet, then the week's
// shopping list and Fill the week for me. The grid is one link away.
// v6: who's cooking, per day (households of more than one): "I'll cook" in
// one tap, or Change; for every meal that day that needs cooking.
// v5: Who's in, per day (households of more than one): who is eating at
// home and any guests, for every meal that day, so portions and the
// shopping list follow. Meals put on a day take that day's who's in.
// v4: Before your meals is Hearth's. Free sees one quiet line when there is
// something to do ahead, and what Hearth adds.
// v3: Before your meals — soak, defrost, marinate, buy fresh — by day, above
// the days (lib/prepAhead.js). Quiet when there is nothing to do ahead.
// v2: cooked, not eaten yet. What is in the fridge or freezer leads the
// pool, soonest to eat first, in words ("Fridge, 2 portions, eat by
// tomorrow"); Add what's cooked; Some left over on a meal that was made.
// v1: This week, day by day (step 2 of the new planning).
//
// Graeme, 30 Nov 2026: "I need to be able to edit the days too. Swap things
// around." And: "It's more 7 meals, 7 lunch options, not necessarily a day."
//
// ---- What this page is ----
// The coming seven days, from today, each with its date and what is on it,
// read straight down like a page of a diary — no grid to pan around on a
// phone. Below them, the pool: everything on your lists that is not on a
// day yet. Two moves cover nearly every change of plan:
//   • choose meals → Move (another day or meal) or Back to the pool;
//   • Swap on a day → swap everything on it with another day.
// Choosing from the pool → Put on a day. An empty day offers the pool.
//
// The grid (views/kitchenPlan.js) stays, one link away, for anyone who
// prefers it; everything here writes the same plan entries.

import { el, field } from '../lib/dom.js';
import { announce } from '../lib/a11y.js';
import { showToast } from '../components/toast.js';
import { createActionBar } from '../components/actionBar.js';
import { openDetailSheet } from '../components/detailSheet.js';
import { openDaySheet } from '../components/daySheet.js';
import { loadHearth, isHearth } from '../data/hearth.js';
import { showHearthCard } from '../components/hearthCard.js';
import { listPlan, removePlanEntry, isLeftover, updatePlanEntry, membersFor, describeDiners } from '../data/mealPlan.js';
import { getHousehold, servingsFor, findSelf } from '../data/household.js';
import { cooksFor, setCook, cookWords } from '../data/claims.js';
import { myUserId } from '../data/planLists.js';
import { requestListSync } from '../data/listSync.js';
import { isGoingOut } from '../data/goingOut.js';
import { isIdea } from '../data/mealIdeas.js';
import { loadAllRecipes } from '../data/recipeLibrary.js';
import { buildWeekIntoList } from '../data/planShopping.js';
import { looksAhead } from '../lib/foodWeek.js';
import { listOrder, itemsOf, summaryOf } from '../data/planLists.js';
import { loadPrepJobs } from '../data/prepJobs.js';
import { prepList } from '../components/prepList.js';
import {
  loadLists, readListsNow, poolOf, placeItems, moveEntries, backToPool, planKeys, addDays, longDay, shortDay,
  SLOTS, POOL_DAYS, KEPT, addCooked, cookedNote, isCooked, useByDefault
} from '../data/planLists.js';

const SLOT_ORDER = ['breakfast', 'lunch', 'dinner', 'snack'];
const SLOT_WORDS = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack' };
const MAX_AHEAD = 52;
const DAYS_ROUTE = '#/plan-days';
// v7: the Plan tab's own address. Week 0 lives here; later weeks at ?w=.
const PLAN_ROUTE = '#/plan-this-week';
const LISTS_SHOWN = 3;

/** Where a week of days lives. Pure. */
export function daysHref(offset) {
  return offset <= 0 ? PLAN_ROUTE : `${DAYS_ROUTE}?w=${offset}`;
}

/** The lists shown on Plan: the next few, soonest first. Pure apart from today. */
export function listsForPlan(lists = [], today) {
  return listOrder(lists, today).slice(0, LISTS_SHOWN);
}

function todayIso(now = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

/** The seven days shown, from a start date. Pure. */
export function daysFrom(startIso) {
  return Array.from({ length: 7 }, (_, i) => {
    const iso = addDays(startIso, i);
    return { iso, ...planKeys(iso) };
  });
}

/** A day's entries, breakfast to snack, in the order they were planned. Pure. */
export function entriesOn(entries = [], day) {
  return entries.filter((e) => e.week_start === day.week_start && e.day_of_week === day.day_of_week)
    .sort((a, b) => SLOT_ORDER.indexOf(a.slot) - SLOT_ORDER.indexOf(b.slot));
}

/** Swapping two days: every entry on each goes to the other, same meal. Pure. */
export function swapMoves(entries = [], a, b) {
  return [
    ...entriesOn(entries, a).map((e) => ({ entry_id: e.id, iso: b.iso })),
    ...entriesOn(entries, b).map((e) => ({ entry_id: e.id, iso: a.iso }))
  ];
}

/**
 * A day's who's in, if every meal on it agrees: { member_ids, serves_override }.
 * null when the day is empty or its meals differ. Pure.
 */
export function dayDiners(on = []) {
  if (!on.length) return null;
  const key = (e) => `${[...(e.member_ids || [])].sort().join(',')}|${e.serves_override ?? ''}`;
  const first = key(on[0]);
  if (!on.every((e) => key(e) === first)) return null;
  return { member_ids: on[0].member_ids || [], serves_override: on[0].serves_override ?? null };
}

/** "Everyone", "Sam and Ellie, 6 portions", "Varies by meal". Pure. */
export function dinersWords(on = [], members = []) {
  const d = dayDiners(on);
  if (!d) return 'Varies by meal';
  const who = describeDiners({ member_ids: d.member_ids }, members);
  return d.serves_override ? `${who}, ${d.serves_override} portions` : who;
}

/** What to write for who's in: everyone is []; guests add portions. Pure. */
export function dinersPatch(chosen = [], members = [], guests = 0) {
  const all = chosen.length === members.length;
  const ids = all ? [] : chosen.map((m) => m.id);
  const g = Math.max(0, Math.min(20, Number(guests) || 0));
  return { member_ids: ids, serves_override: g ? Math.ceil(servingsFor(chosen) + g) : null };
}

/** What a planned meal is called, and the words beside it. Pure. */
export function entryWords(entry) {
  const meal = entry.meals || {};
  const notes = [SLOT_WORDS[entry.slot] || ''];
  if (isLeftover(entry)) notes.push('leftovers');
  if (isIdea(meal)) notes.push('idea, no recipe yet');
  if (entry.eaten_at) notes.push('eaten');
  return { name: meal.name || 'A meal', note: notes.filter(Boolean).join(', ') };
}

export function render(mountEl) {
  let destroyed = false;
  const today = todayIso();
  const params = new URLSearchParams(window.location.hash.split('?')[1] || '');
  const offset = Math.max(0, Math.min(MAX_AHEAD, Number(params.get('w')) || 0));
  const start = addDays(today, offset * 7);
  const days = daysFrom(start);
  const chosenEntries = new Set();
  const chosenPool = new Set();
  let entries = [];
  let members = [];
  let self = null;
  let cooks = new Map();
  let lists = readListsNow();

  if (offset > 0) mountEl.appendChild(el('a', { class: 'back-link', href: PLAN_ROUTE, text: 'Plan' }));
  const h1 = el('h1', { tabindex: '-1', text: offset === 0 ? 'Plan' : `${shortDay(days[0].iso)} to ${shortDay(days[6].iso)}` });
  mountEl.appendChild(h1);
  const nav = el('p', { class: 'plan-week-switch' });
  if (offset > 0) nav.appendChild(el('a', { class: 'btn btn-small', href: daysHref(offset - 1), text: '‹ Earlier' }));
  if (offset < MAX_AHEAD) {
    const later = el('a', { class: 'btn btn-small', href: `${DAYS_ROUTE}?w=${offset + 1}`, text: 'Later ›' });
    later.addEventListener('click', (event) => {
      if (!isHearth()) { event.preventDefault(); showHearthCard('planAhead'); }
    });
    nav.appendChild(later);
  }
  nav.appendChild(el('a', { class: 'btn btn-small', href: '#/plan-this-week?week=this', text: 'See as a grid' }));
  mountEl.appendChild(nav);
  const status = el('p', { class: 'field-hint days-status', role: 'status' });
  mountEl.appendChild(status);

  // ---- v7: your lists, first. Where planning starts. ----
  const listsWrap = el('section', { class: 'days-lists', 'aria-labelledby': 'days-lists-h' });
  if (offset === 0) mountEl.appendChild(listsWrap);

  const prepWrap = el('section', { class: 'days-prep', 'aria-labelledby': 'days-prep-h' });
  prepWrap.hidden = true;
  mountEl.appendChild(prepWrap);
  const daysSection = el('section', { class: 'days-week', 'aria-labelledby': 'days-week-h' }, [
    el('h2', { id: 'days-week-h', text: offset === 0 ? 'The next seven days' : 'These seven days' })
  ]);
  const daysWrap = el('div', { class: 'days-list' });
  daysSection.appendChild(daysWrap);
  const poolWrap = el('section', { class: 'days-pool', 'aria-labelledby': 'days-pool-h' });
  mountEl.append(daysSection, poolWrap);

  // ---- v7: the week's other jobs, once the days are as you want them ----
  const weekJobs = el('section', { class: 'days-jobs', 'aria-labelledby': 'days-jobs-h' });
  if (offset === 0) {
    const shopWeek = looksAhead() ? 'next' : 'this';
    const shopBtn = el('button', { type: 'button', class: 'btn btn-block', text: 'Update shopping list' });
    shopBtn.addEventListener('click', async () => {
      shopBtn.disabled = true;
      shopBtn.textContent = 'Updating…';
      const result = await buildWeekIntoList(shopWeek);
      if (destroyed) return;
      shopBtn.disabled = false;
      shopBtn.textContent = 'Update shopping list';
      if (!result.ok) {
        showToast(result.stage === 'insert'
          ? 'The old list was cleared but the new one failed to save. Try again.'
          : 'The list could not be updated. Nothing was changed.');
        return;
      }
      const n = result.data.items.length;
      const msg = n === 0 ? 'Nothing to buy for the plan.' : `Shopping list updated: ${n} thing${n === 1 ? '' : 's'} from the plan.`;
      status.textContent = msg;
      showToast(msg);
    });
    weekJobs.append(
      el('h2', { id: 'days-jobs-h', text: 'For the week' }),
      shopBtn,
      el('a', { class: 'btn btn-block', href: `${PLAN_ROUTE}?week=${shopWeek}&fill=1`, text: 'Fill the week for me' }),
      el('a', { class: 'btn btn-block', href: `${PLAN_ROUTE}?week=this`, text: 'Nutrition, and the week as a grid' })
    );
    mountEl.appendChild(weekJobs);
  }

  const actions = el('div', { class: 'list-actions', role: 'group', 'aria-label': 'With the chosen meals' });
  const poolBtn = el('button', { type: 'button', class: 'btn', text: 'Back to the pool' });
  const leftBtn = el('button', { type: 'button', class: 'btn', text: 'Some left over' });
  const recipeLink = el('a', { class: 'btn', text: 'Open the recipe' });
  actions.append(poolBtn, leftBtn, recipeLink);
  mountEl.appendChild(actions);
  const bar = createActionBar({ label: 'Move', onClick: () => primary(bar.element.querySelector('button')) });
  mountEl.appendChild(bar.element);

  const pool = () => poolOf(lists.lists, lists.items, start);
  const poolItems = () => pool().flatMap((g) => g.items);
  const pickedEntries = () => entries.filter((e) => chosenEntries.has(e.id));
  const pickedPool = () => poolItems().filter((i) => chosenPool.has(i.id));

  async function load() {
    const mondays = [...new Set(days.map((d) => d.week_start))];
    const results = await Promise.all(mondays.map((m) => listPlan(m)));
    if (destroyed) return;
    if (results.some((r) => !r.ok)) {
      status.textContent = 'The plan could not be read just now. Check your signal and try again.';
      entries = [];
    } else {
      entries = results.flatMap((r) => r.data || []);
      status.textContent = '';
      cooks = members.length > 1 ? await cooksFor(entries.map((e) => e.id)).catch(() => new Map()) : new Map();
      if (destroyed) return;
    }
    paint();
    paintPrep();
  }

  async function paintPrep() {
    if (offset !== 0) { prepWrap.hidden = true; return; }
    const res = await loadPrepJobs(today, entries);
    if (destroyed) return;
    const jobs = res.ok ? res.data : [];
    prepWrap.hidden = !jobs.length;
    if (!jobs.length) { prepWrap.replaceChildren(); return; }
    if (!isHearth()) {
      const more = el('button', { type: 'button', class: 'btn btn-small', text: 'What Hearth adds' });
      more.addEventListener('click', () => showHearthCard('prepAhead', { fact: `There ${jobs.length === 1 ? 'is 1 thing' : `are ${jobs.length} things`} to do before your meals this week.` }));
      prepWrap.replaceChildren(
        el('h2', { id: 'days-prep-h', text: 'Before your meals' }),
        el('p', { class: 'field-hint', text: `Hearth spotted ${jobs.length} ${jobs.length === 1 ? 'thing' : 'things'} to do ahead, like soaking, defrosting or buying something fresh nearer the day. Your recipes say when.` }),
        more
      );
      return;
    }
    prepWrap.replaceChildren(
      el('h2', { id: 'days-prep-h', text: 'Before your meals' }),
      el('p', { class: 'field-hint', text: 'Worked out from your recipes: soaking, defrosting, marinating, and fresh things bought close to the day.' }),
      prepList(jobs, { todayIso: today, idPrefix: 'days-prep', headingLevel: 3 })
    );
  }

  function pill({ id, name, note, on, kind }) {
    const b = el('button', { type: 'button', class: 'chip-toggle list-pill', 'aria-pressed': String(on), 'data-pick': `${kind}:${id}` }, [
      el('span', { class: 'list-pill-tick', 'aria-hidden': 'true', text: on ? '✓' : '' }),
      el('span', { class: 'list-pill-name', text: name })
    ]);
    if (note) b.appendChild(el('span', { class: 'list-pill-note', text: note }));
    b.addEventListener('click', () => {
      // One kind at a time: meals on days, or things in the pool.
      const mine = kind === 'e' ? chosenEntries : chosenPool;
      const other = kind === 'e' ? chosenPool : chosenEntries;
      if (other.size) other.clear();
      if (mine.has(id)) mine.delete(id); else mine.add(id);
      paint();
      const n = mine.size;
      announce(n ? `${n} chosen.` : 'Nothing chosen.');
    });
    return el('li', {}, [b]);
  }

  function paint() {
    const focused = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.pick : null;
    for (const id of [...chosenEntries]) if (!entries.some((e) => e.id === id)) chosenEntries.delete(id);
    for (const id of [...chosenPool]) if (!poolItems().some((i) => i.id === id)) chosenPool.delete(id);

    daysWrap.replaceChildren();
    days.forEach((day) => {
      const headId = `days-${day.iso}`;
      const section = el('section', { class: 'days-day', 'aria-labelledby': headId });
      const isToday = day.iso === today;
      const title = isToday ? `Today, ${longDay(day.iso)}` : longDay(day.iso);
      const swap = el('button', { type: 'button', class: 'btn btn-small days-swap', text: 'Swap',
        'aria-label': `Swap ${longDay(day.iso)} with another day` });
      swap.addEventListener('click', () => openSwap(day, swap));
      const on = entriesOn(entries, day);
      const head = [el('h3', { id: headId, text: title }), swap];
      if (members.length > 1 && on.length) {
        const words = dinersWords(on, members);
        const who = el('button', { type: 'button', class: 'btn btn-small days-who', 'aria-haspopup': 'dialog',
          'aria-label': `Who's eating, ${longDay(day.iso)}: ${words}. Change`, 'data-pick': `who:${day.iso}` }, [
          el('span', { class: 'days-who-label', text: 'Who’s in: ' }), document.createTextNode(words)
        ]);
        who.addEventListener('click', () => openWho(day, who));
        head.splice(1, 0, who);
      }
      section.appendChild(el('div', { class: 'list-group-head' }, head));
      // Leftovers and going out need no cook; an idea still does.
      const toCook = on.filter((e) => !isLeftover(e) && !isGoingOut(e.meals));
      if (members.length > 1 && toCook.length) section.appendChild(cookRow(day, toCook));
      if (on.length) {
        const ul = el('ul', { class: 'list-pills' });
        for (const entry of on) {
          const { name, note } = entryWords(entry);
          ul.appendChild(pill({ id: entry.id, name, note, on: chosenEntries.has(entry.id), kind: 'e' }));
        }
        section.appendChild(ul);
      } else {
        section.appendChild(el('p', { class: 'field-hint days-empty', text: 'Nothing planned.' }));
        swap.hidden = !days.some((d) => entriesOn(entries, d).length);
      }
      if (poolItems().length) {
        const fill = el('button', { type: 'button', class: 'btn btn-small days-fill', text: on.length ? 'Add from the pool' : 'Fill from the pool',
          'aria-label': `Add to ${longDay(day.iso)} from the pool` });
        fill.addEventListener('click', () => openFill(day, fill));
        section.appendChild(fill);
      }
      daysWrap.appendChild(section);
    });

    poolWrap.replaceChildren();
    poolWrap.appendChild(el('h2', { id: 'days-pool-h', text: 'Not on a day yet' }));
    const addCookedBtn = el('button', { type: 'button', class: 'btn btn-small days-add-cooked', text: 'Add what’s cooked',
      'aria-haspopup': 'dialog' });
    addCookedBtn.addEventListener('click', () => openCooked(addCookedBtn, null));
    poolWrap.appendChild(addCookedBtn);
    const groups = pool();
    if (!groups.length) {
      const p = el('p', { class: 'field-hint' });
      p.append('Nothing waiting. ', el('a', { href: '#/plan-lists', text: 'Write a list' }),
        ` of what you fancy and it shows here: anything with no date, or a date in the next ${POOL_DAYS} days.`);
      poolWrap.appendChild(p);
    }
    for (const g of groups) {
      poolWrap.appendChild(el('h3', { class: 'days-pool-list', text: g.list.title }));
      const ul = el('ul', { class: 'list-pills' });
      for (const item of g.items) {
        const note = isCooked(item) ? cookedNote(item, today) : (item.meal_id || item.library_slug ? 'Recipe' : '');
        ul.appendChild(pill({ id: item.id, name: item.name, note, on: chosenPool.has(item.id), kind: 'p' }));
      }
      poolWrap.appendChild(ul);
    }

    if (focused) {
      const again = [...mountEl.querySelectorAll('[data-pick]')].find((n) => n.dataset.pick === focused);
      if (again) again.focus();
    }

    const pe = pickedEntries();
    const pp = pickedPool();
    actions.hidden = !pe.length;
    const one = pe.length === 1 ? pe[0] : null;
    const meal = one && one.meals;
    const recipeHref = meal && !isGoingOut(meal) && !isIdea(meal)
      ? (meal.library_ref ? `#/recipe?r=${encodeURIComponent(meal.library_ref)}&e=${encodeURIComponent(one.id)}` : `#/recipe?m=${encodeURIComponent(meal.id)}&e=${encodeURIComponent(one.id)}`)
      : null;
    recipeLink.hidden = !recipeHref;
    if (recipeHref) recipeLink.setAttribute('href', recipeHref);
    leftBtn.hidden = !(one && meal && !isGoingOut(meal));
    poolBtn.textContent = pe.length && pe.every((e) => isGoingOut(e.meals)) ? 'Take off' : 'Back to the pool';
    bar.setLabel(pp.length ? `Put on a day (${pp.length})` : pe.length ? `Move (${pe.length})` : 'Choose meals to move them');
    bar.setDisabled(!pp.length && !pe.length);
  }

  function reloadLists() { lists = readListsNow(); paintLists(); }

  // v7: the next few lists, each a card to open, and a way to start one.
  function paintLists() {
    if (offset !== 0) return;
    const shown = listsForPlan(lists.lists || [], today);
    const head = el('div', { class: 'list-group-head' }, [
      el('h2', { id: 'days-lists-h', text: 'Your lists' }),
      el('a', { class: 'btn btn-small', href: '#/plan-lists', text: shown.length ? 'All lists' : 'Start a list' })
    ]);
    listsWrap.replaceChildren(head);
    if (!shown.length) {
      listsWrap.appendChild(el('p', { class: 'field-hint', text: 'Write down what you fancy, like dinners for soon or Christmas, then put them on days below.' }));
      return;
    }
    const ul = el('ul', { class: 'hub-list' });
    for (const list of shown) {
      const mine = itemsOf(lists.items || [], list.id);
      const count = list.kind === 'things'
        ? (mine.length ? `${mine.filter((i) => i.done).length} of ${mine.length} done` : 'Nothing written yet')
        : summaryOf(mine);
      const link = el('a', { class: 'hub-link', href: `#/plan-list?id=${encodeURIComponent(list.id)}` }, [
        el('span', { class: 'hub-text' }, [
          el('span', { class: 'hub-title', text: list.title }),
          el('span', { class: 'hub-blurb', text: [list.occasion_date ? shortDay(list.occasion_date) : '', count].filter(Boolean).join('. ') })
        ]),
        el('span', { class: 'hub-chevron', 'aria-hidden': 'true', text: '›' })
      ]);
      ul.appendChild(el('li', { class: 'hub-item' }, [link]));
    }
    listsWrap.appendChild(ul);
  }

  async function primary(opener) {
    const pe = pickedEntries();
    const pp = pickedPool();
    if (pp.length) return openPutOn(pp, opener, null);
    if (!pe.length) return;
    const first = pe[0];
    const firstDay = days.find((d) => d.week_start === first.week_start && d.day_of_week === first.day_of_week);
    openDaySheet({
      opener,
      title: 'Move',
      subtitle: pe.map((e) => entryWords(e).name).join(', '),
      todayIso: today,
      iso: firstDay ? firstDay.iso : today,
      slot: first.slot,
      async onChoose({ iso, slot }) {
        const res = await moveEntries(pe.map((e) => ({ entry_id: e.id, iso, slot })));
        if (destroyed) return false;
        if (!res.ok) { showToast(res.error.message); return false; }
        chosenEntries.clear();
        reloadLists();
        await load();
        const msg = `Moved to ${longDay(iso)}, ${(SLOTS.find((s) => s.value === slot) || {}).label.toLowerCase()}.`;
        showToast(msg); announce(msg);
        return true;
      }
    });
  }

  function openPutOn(items, opener, day) {
    openDaySheet({
      opener,
      title: 'Put on a day',
      subtitle: items.map((i) => i.name).join(', '),
      todayIso: today,
      iso: day ? day.iso : (start > today ? start : today),
      slot: /lunch/i.test((lists.lists.find((l) => l.id === items[0].list_id) || {}).title || '') ? 'lunch' : 'dinner',
      count: items.length,
      async onChoose({ iso, slot, spread }) {
        let bySlug = null;
        if (items.some((i) => i.library_slug && !i.meal_id)) {
          const lib = await loadAllRecipes().catch(() => null);
          bySlug = new Map(((lib && lib.ok && lib.data) || []).map((r) => [r.slug, r]));
        }
        const res = await placeItems(items.map((i) => i.id), { iso, slot, spread }, bySlug);
        if (destroyed) return false;
        if (!res.ok) { showToast(res.error.message); return false; }
        // A meal put on a day takes that day's who's in.
        for (const made of res.data.entries || []) {
          const day = daysFrom(made.iso)[0];
          const d = dayDiners(entriesOn(entries, day));
          if (d && (d.member_ids.length || d.serves_override)) await updatePlanEntry(made.id, d);
        }
        chosenPool.clear();
        reloadLists();
        await load();
        const msg = res.data.failed.length
          ? `${res.data.placed} put on. ${res.data.failed.join(', ')} could not be added; try again.`
          : `${res.data.placed === 1 ? items[0].name : `${res.data.placed} things`} ${spread ? 'from' : 'on'} ${longDay(iso)}.`;
        const thaw = items.some((i) => i.kept === 'freezer') ? ' Take it out of the freezer the night before.' : '';
        showToast(msg + thaw); announce(msg + thaw);
        return true;
      }
    });
  }

  function openFill(day, opener) {
    const items = poolItems();
    const picked = new Set();
    openDetailSheet({
      title: `Add to ${longDay(day.iso)}`,
      subtitle: 'Choose from what is not on a day yet.',
      returnFocusTo: opener,
      build(body, api) {
        const set = el('fieldset', { class: 'days-fill-set' }, [el('legend', { text: 'From the pool' })]);
        for (const item of items) {
          const id = `days-fill-${item.id}`;
          const box = el('input', { type: 'checkbox', id });
          box.addEventListener('change', () => { if (box.checked) picked.add(item.id); else picked.delete(item.id); });
          set.appendChild(el('label', { for: id, class: 'list-day-option days-fill-option' }, [box, el('span', { text: item.name })]));
        }
        body.appendChild(set);
        const next = el('button', { type: 'button', class: 'btn btn-primary', text: 'Next: which meal' });
        next.addEventListener('click', () => {
          const chosen = items.filter((i) => picked.has(i.id));
          if (!chosen.length) { announce('Tick something first.'); return; }
          api.close();
          openPutOn(chosen, opener, day);
        });
        body.appendChild(next);
      }
    });
  }

  function openSwap(day, opener) {
    const others = days.filter((d) => d.iso !== day.iso);
    openDetailSheet({
      title: `Swap ${longDay(day.iso)}`,
      subtitle: 'Everything on it trades places with everything on the other day.',
      returnFocusTo: opener,
      build(body, api) {
        const ul = el('ul', { class: 'days-swap-list' });
        for (const other of others) {
          const n = entriesOn(entries, other).length;
          const b = el('button', { type: 'button', class: 'btn days-swap-to' }, [
            el('span', { text: longDay(other.iso) }),
            el('span', { class: 'list-find-from', text: n ? `${n} planned` : 'nothing planned' })
          ]);
          b.addEventListener('click', async () => {
            const moves = swapMoves(entries, day, other);
            if (!moves.length) { announce('Both days are empty.'); return; }
            b.disabled = true;
            const res = await moveEntries(moves);
            if (destroyed) return;
            b.disabled = false;
            if (!res.ok) { showToast(res.error.message); return; }
            api.close();
            chosenEntries.clear();
            reloadLists();
            await load();
            const msg = `${shortDay(day.iso)} and ${shortDay(other.iso)} swapped.`;
            showToast(msg, { undo: async () => { await moveEntries(swapMoves(entries, day, other)); reloadLists(); await load(); announce('Swapped back.'); } });
            announce(msg);
          });
          ul.appendChild(el('li', {}, [b]));
        }
        body.appendChild(ul);
      }
    });
  }

  // ---- Cooked, not eaten yet -------------------------------------------
  // From a meal that was made ("Some left over") or typed ("Add what's
  // cooked": a lasagne in the freezer, a ready meal in the fridge).
  function openCooked(opener, entry) {
    const meal = entry ? entry.meals || {} : null;
    openDetailSheet({
      title: entry ? 'Some left over' : 'Add what’s cooked',
      subtitle: entry ? (meal.name || '') : 'Leftovers, a batch in the freezer, a ready meal in the fridge.',
      returnFocusTo: opener,
      build(body, api) {
        let name = null;
        if (!entry) {
          name = el('input', { id: 'cooked-name', type: 'text', maxlength: '120', autocomplete: 'off' });
          body.appendChild(field('What is it?', name));
        }
        let kept = 'fridge';
        const useBy = el('input', { id: 'cooked-use-by', type: 'date', min: today, value: useByDefault(kept, today) });
        const where = el('fieldset', { class: 'list-slots' }, [el('legend', { text: 'Where is it?' })]);
        for (const k of KEPT) {
          const rid = `cooked-kept-${k.value}`;
          const radio = el('input', { type: 'radio', name: 'cooked-kept', id: rid, value: k.value });
          radio.checked = k.value === kept;
          radio.addEventListener('change', () => { kept = k.value; useBy.value = useByDefault(kept, today); });
          where.appendChild(el('label', { for: rid, class: 'list-day-option' }, [radio, el('span', { text: k.label })]));
        }
        body.appendChild(where);
        const portions = el('select', { id: 'cooked-portions' });
        portions.appendChild(el('option', { value: '', text: 'Not sure' }));
        for (let i = 1; i <= 8; i += 1) portions.appendChild(el('option', { value: String(i), text: String(i) }));
        body.appendChild(field('How many portions?', portions));
        const hint = el('p', { class: 'field-hint', id: 'cooked-use-by-hint',
          text: 'Filled in for you: two days in the fridge, three months in the freezer. Change it to the date on a pack.' });
        useBy.setAttribute('aria-describedby', hint.id);
        body.appendChild(field('Eat by', useBy, hint));
        const save = el('button', { type: 'button', class: 'btn btn-primary', text: 'Put it in the pool' });
        save.addEventListener('click', async () => {
          const res = await addCooked({
            name: entry ? meal.name : name.value,
            meal_id: entry ? meal.id : null,
            kept, portions: portions.value || null, use_by: useBy.value || null
          }, today);
          if (!res.ok) { showToast(res.error.message); if (name) name.focus(); return; }
          api.close();
          chosenEntries.clear();
          reloadLists();
          paint();
          const msg = `${res.data[0].name} is in the pool, ${cookedNote(res.data[0], today)}.`;
          showToast(msg); announce(msg);
        });
        body.appendChild(save);
        if (name) name.focus();
      }
    });
  }
  leftBtn.addEventListener('click', () => {
    const [entry] = pickedEntries();
    if (entry) openCooked(leftBtn, entry);
  });

  // ---- Who's cooking ----------------------------------------------------------
  function cookRow(day, toCook) {
    const ids = [...new Set(toCook.map((e) => cooks.get(e.id) || null))];
    const who = ids.length === 1 ? ids[0] : null;
    const words = ids.length > 1 ? 'More than one cook' : cookWords(who, members, self && self.id);
    const row = el('div', { class: 'days-cook' }, [el('p', { class: 'days-cook-words', text: words })]);
    const buttons = [];
    if (self && who !== self.id) {
      const mine = el('button', { type: 'button', class: 'btn btn-small', text: 'I’ll cook', 'aria-label': `I’ll cook on ${longDay(day.iso)}`, 'data-pick': `cook:${day.iso}` });
      mine.addEventListener('click', () => claimCook(day, toCook, self, mine));
      buttons.push(mine);
    }
    const change = el('button', { type: 'button', class: 'btn btn-small', text: who ? 'Change' : 'Someone else', 'aria-haspopup': 'dialog',
      'aria-label': `Who’s cooking on ${longDay(day.iso)}: change`, 'data-pick': `cookch:${day.iso}` });
    change.addEventListener('click', () => {
      openDetailSheet({
        title: `Who’s cooking, ${longDay(day.iso)}?`,
        returnFocusTo: change,
        build(body, api) {
          const set = el('fieldset', { class: 'list-slots' }, [el('legend', { text: 'Cooking' })]);
          let pick = members.find((m) => m.id === who) || null;
          for (const m of [...members, null]) {
            const rid = `days-cook-${m ? m.id : 'none'}`;
            const radio = el('input', { type: 'radio', name: 'days-cook', id: rid });
            radio.checked = (m ? m.id : null) === who;
            radio.addEventListener('change', () => { pick = m; });
            set.appendChild(el('label', { for: rid, class: 'list-day-option' }, [radio, el('span', { text: m ? m.display_name : 'Nobody yet' })]));
          }
          body.appendChild(set);
          const save = el('button', { type: 'button', class: 'btn btn-primary', text: 'Save' });
          save.addEventListener('click', async () => { api.close(); await claimCook(day, toCook, pick, change); });
          body.appendChild(save);
        }
      });
    });
    buttons.push(change);
    row.appendChild(el('div', { class: 'list-add-buttons' }, buttons));
    return row;
  }

  async function claimCook(day, toCook, member, opener) {
    const res = await setCook(toCook.map((e) => e.id), member ? member.id : null);
    if (destroyed) return;
    if (!res.ok) { showToast(res.error.message); return; }
    for (const e of toCook) { if (member) cooks.set(e.id, member.id); else cooks.delete(e.id); }
    paint();
    const msg = `${longDay(day.iso)}: ${cookWords(member ? member.id : null, members, self && self.id)}.${res.where === 'phone' ? ' Kept on this phone until the database update (038) is in.' : ''}`;
    showToast(msg); announce(msg);
    if (opener && opener.isConnected) opener.focus();
  }

  // ---- Who's in ----------------------------------------------------------------
  function openWho(day, opener) {
    const on = entriesOn(entries, day);
    const d = dayDiners(on) || { member_ids: [], serves_override: null };
    const current = membersFor({ member_ids: d.member_ids }, members);
    const guessGuests = d.serves_override ? Math.max(0, Math.round(d.serves_override - servingsFor(current))) : 0;
    openDetailSheet({
      title: `Who’s eating, ${longDay(day.iso)}`,
      subtitle: on.length === 1 ? entryWords(on[0]).name : `All ${on.length} meals that day.`,
      returnFocusTo: opener,
      build(body, api) {
        const set = el('fieldset', { class: 'days-fill-set' }, [el('legend', { text: 'At home' })]);
        const boxes = members.map((m) => {
          const id = `days-who-${m.id}`;
          const box = el('input', { type: 'checkbox', id });
          box.checked = current.some((c) => c.id === m.id);
          set.appendChild(el('label', { for: id, class: 'list-day-option days-fill-option' }, [box, el('span', { text: m.display_name })]));
          return [box, m];
        });
        body.appendChild(set);
        const guests = el('select', { id: 'days-who-guests' });
        for (let i = 0; i <= 10; i += 1) guests.appendChild(el('option', { value: String(i), text: i === 0 ? 'None' : String(i) }));
        guests.value = String(Math.min(10, guessGuests));
        body.appendChild(field('Guests too', guests));
        const save = el('button', { type: 'button', class: 'btn btn-primary', text: 'Save' });
        save.addEventListener('click', async () => {
          const chosen = boxes.filter(([b]) => b.checked).map(([, m]) => m);
          if (!chosen.length && guests.value === '0') { announce('Tick who is eating, or take the meals off the day.'); return; }
          const patch = dinersPatch(chosen, members, guests.value);
          save.disabled = true;
          for (const e of on) {
            const res = await updatePlanEntry(e.id, patch);
            if (!res.ok) { save.disabled = false; showToast(res.error.message); return; }
          }
          if (destroyed) return;
          requestListSync();
          api.close();
          await load();
          const words = dinersWords(entriesOn(entries, day), members);
          const msg = `${longDay(day.iso)}: ${words}. Portions and the shopping list follow.`;
          showToast(msg); announce(msg);
        });
        body.appendChild(save);
      }
    });
  }

  poolBtn.addEventListener('click', async () => {
    const pe = pickedEntries();
    if (!pe.length) return;
    const out = pe.filter((e) => isGoingOut(e.meals));
    const back = pe.filter((e) => !isGoingOut(e.meals));
    for (const e of out) {
      const res = await removePlanEntry(e.id);
      if (!res.ok) { showToast(res.error.message); return; }
    }
    if (back.length) {
      const res = await backToPool(back);
      if (!res.ok) { showToast(res.error.message); return; }
    }
    if (destroyed) return;
    chosenEntries.clear();
    reloadLists();
    await load();
    const msg = back.length ? `${back.map((e) => entryWords(e).name).join(', ')} back in the pool.` : 'Taken off.';
    showToast(msg); announce(msg);
    bar.element.querySelector('button').focus();
  });

  paint();
  paintLists();
  Promise.all([loadHearth().catch(() => null), loadLists(), getHousehold().catch(() => null), myUserId()]).then(([, res, household, me]) => {
    if (destroyed) return;
    members = household && household.ok ? ((household.data && household.data.members) || []) : [];
    self = household && household.ok ? findSelf(household.data, me) : null;
    lists = { lists: res.data.lists, items: res.data.items };
    paintLists();
    return load();
  });

  return () => { destroyed = true; };
}
