// js/views/planHome.js — 3 Dec 2026 v3
// v3 (Graeme, 3 Dec 2026: "It won't move to weeks ahead" and "I can't add side
// dishes, something simple like chips"): Earlier and Later move the seven
// days a week at a time (Hearth beyond this week); any planned meal takes
// sides from a tap or a word, shown under it as "with".
// v2 (quality review, wave 3): Fill the open dinners opens here as a sheet
// (components/fillSheet.js), and on Hearth the chosen day shows its
// nutrition as one quiet strip, so nothing sends you off to the grid.
// The Plan tab. One day at a time.
//
// Graeme, 30 Nov 2026, of the Plan page before this: "look how long that
// is. Not an apple design ... A neurodivergent user will not use it, not
// even once." And: "The design also needs to look different for free and
// paid tiers." Built from the approved canvas, "Home: a calmer Plan, Free
// and Hearth".
//
// ---- What is on the page ----
//   • Plan, and a ••• button for the rest (shopping list, the whole week,
//     the grid, weeks ahead, Fill the week).
//   • Seven days across, from today. Tap one; the page shows that day only.
//     A dot under a day means something is planned on it (and the button's
//     name says so, so the dot is never the only sign).
//   • That day's meals as rows. Tap a meal: one sheet with Open the recipe,
//     portions, Move, Swap, Some left over, Take off.
//   • Lists, as one row.
//   • One primary action, in thumb reach.
//
// ---- Free and Hearth ----
// Free plans dinners for this week: one row a day, one quiet line saying
// what Hearth adds. Hearth looks warmer (its own band and badge) and does
// things: breakfasts and lunches, a suggestion for an empty meal from the
// fridge or freezer, the day's jobs before its meals, and Fill the open
// dinners. A meal already planned in another slot always shows, on either.
//
// The full seven days with the pool (views/planDays.js) and the grid
// (views/kitchenPlan.js) stay, from the ••• menu.

import { el, field } from '../lib/dom.js';
import { announce } from '../lib/a11y.js';
import { showToast } from '../components/toast.js';
import { createActionBar } from '../components/actionBar.js';
import { openDetailSheet } from '../components/detailSheet.js';
import { openDaySheet } from '../components/daySheet.js';
import { openLeftoverSheet } from '../components/leftoverSheet.js';
import { portionsControl } from '../components/portionsControl.js';
import { prepList } from '../components/prepList.js';
import { showHearthCard } from '../components/hearthCard.js';
import { loadHearth, isHearth, FREE_LIMITS } from '../data/hearth.js';
import { listPlan, addPlanEntry, removePlanEntry, isLeftover, leftoversReady } from '../data/mealPlan.js';
import { getHousehold } from '../data/household.js';
import {
  loadLists, readListsNow, poolOf, placeItems, moveEntries, backToPool, longDay, shortDay,
  SLOTS, isCooked, cookedNote, countedLists, addDays
} from '../data/planLists.js';
import { loadPrepJobs } from '../data/prepJobs.js';
import { buildWeekIntoList } from '../data/planShopping.js';
import { requestListSync } from '../data/listSync.js';
import { isGoingOut } from '../data/goingOut.js';
import { isIdea, sideIdea } from '../data/mealIdeas.js';
import { readDraft, writeDraft, clearDraft } from '../lib/planDraft.js';
import { navigate } from '../router.js';
import { daysFrom, entriesOn, entryWords, swapMoves } from './planDays.js';
import { openFillSheet } from '../components/fillSheet.js';
import { ingredientsForEntries } from '../data/plannedIngredients.js';
import { groupByMeal, computeMacros } from '../data/meals.js';
import { dayNutrition, nutritionRows } from '../data/nutrition.js';
import { listDrinks, drinkNutritionItems } from '../data/drinks.js';

const SLOT_WORDS = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack' };
const HEARTH_SLOTS = ['breakfast', 'lunch', 'dinner'];
const FREE_SLOTS = ['dinner'];
const MAX_WEEKS_AHEAD = 52;
const WEEK_KEY = 'home-os-plan-home-week';
// Quick sides: tap one or write your own. Each is a plain idea, no recipe.
export const QUICK_SIDES = ['Chips', 'New potatoes', 'Mash', 'Rice', 'Peas', 'Green veg', 'Salad', 'Bread', 'Garlic bread', 'Coleslaw'];

/**
 * A slot's planned things, split into what leads and what goes with it.
 * The first real recipe leads; ideas (no recipe) beside it are sides.
 * When everything is an idea, the first one leads. Pure.
 */
export function mainsAndSides(here = []) {
  if (!here.length) return { mains: [], sides: [] };
  const real = here.filter((e) => !isIdea(e.meals) && !isGoingOut(e.meals));
  if (!real.length) return { mains: [here[0]], sides: here.slice(1) };
  return { mains: real, sides: here.filter((e) => !real.includes(e)) };
}

/** "Chips, peas" → ['Chips', 'Peas'], no repeats, at most 8. Pure. */
export function sideNames(text = '', picked = []) {
  const typed = String(text || '').split(/[,\n]+/).map((t) => t.trim()).filter(Boolean)
    .map((t) => t.charAt(0).toUpperCase() + t.slice(1));
  const out = [];
  for (const n of [...picked, ...typed]) {
    const name = n.slice(0, 60);
    if (!out.some((o) => o.toLowerCase() === name.toLowerCase())) out.push(name);
  }
  return out.slice(0, 8);
}

function todayIso(now = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

/** "Today", "Tomorrow", or "Wednesday 2 December". Pure. */
export function dayTitle(iso, today) {
  if (iso === today) return 'Today';
  if (iso === daysFrom(today)[1].iso) return 'Tomorrow';
  return longDay(iso);
}

/** The rows a day shows: the tier's meals, plus any other meal already planned. Pure. */
export function slotsFor(on = [], hearth = false) {
  const base = hearth ? HEARTH_SLOTS : FREE_SLOTS;
  const extra = ['breakfast', 'lunch', 'dinner', 'snack'].filter((s) => !base.includes(s) && on.some((e) => e.slot === s));
  return ['breakfast', 'lunch', 'dinner', 'snack'].filter((s) => base.includes(s) || extra.includes(s));
}

/** The address of a planned meal's recipe, or null. Pure. */
export function recipeHrefFor(entry) {
  const meal = entry && entry.meals;
  if (!meal || isGoingOut(meal) || isIdea(meal)) return null;
  return meal.library_ref
    ? `#/recipe?r=${encodeURIComponent(meal.library_ref)}&e=${encodeURIComponent(entry.id)}`
    : `#/recipe?m=${encodeURIComponent(meal.id)}&e=${encodeURIComponent(entry.id)}`;
}

/** Days in the seven with no dinner yet. Pure. */
export function openDinners(days = [], entries = []) {
  return days.filter((d) => !entriesOn(entries, d).some((e) => e.slot === 'dinner'));
}

/** How many weeks on from this one a day is (0 for the next seven days). Pure. */
export function weekOffsetFor(iso, today) {
  const a = Date.parse(`${today}T12:00:00Z`);
  const b = Date.parse(`${iso}T12:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return 0;
  return Math.min(MAX_WEEKS_AHEAD, Math.floor(Math.round((b - a) / 86400000) / 7));
}

/** "3 to 9 December", "29 December to 4 January". Pure. */
export function rangeWords(days = []) {
  if (!days.length) return '';
  const f = (iso, month) => new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', month ? { day: 'numeric', month: 'long' } : { day: 'numeric' });
  const a = days[0].iso;
  const b = days[days.length - 1].iso;
  return `${f(a, a.slice(5, 7) !== b.slice(5, 7))} to ${f(b, true)}`;
}

function readWeek() {
  try { return Math.max(0, Math.min(MAX_WEEKS_AHEAD, Number(globalThis.sessionStorage.getItem(WEEK_KEY)) || 0)); } catch { return 0; }
}
function writeWeek(n) {
  try { globalThis.sessionStorage.setItem(WEEK_KEY, String(n)); } catch { /* fine */ }
}

export function render(mountEl) {
  let destroyed = false;
  const today = todayIso();
  // v3: the seven days can move on a week at a time (Hearth beyond the first).
  let weekOffset = readWeek();
  let days = daysFrom(addDays(today, weekOffset * 7));
  let selIso = days[0].iso;
  let entries = [];
  let members = [];
  let lists = readListsNow();
  let jobs = [];
  let byMeal = new Map();
  let openBefore = null; // open dinners at the last load, for the one small celebration
  const hearth = () => isHearth();

  // ---- Shell ----------------------------------------------------------------
  const page = el('div', { class: 'plan-home' });
  mountEl.appendChild(page);

  const head = el('header', { class: 'plan-home-head' });
  const h1 = el('h1', { class: 'plan-home-title', tabindex: '-1', text: 'Plan' });
  const sub = el('p', { class: 'plan-home-sub' });
  const more = el('button', { type: 'button', class: 'plan-home-more', 'aria-haspopup': 'dialog', 'aria-label': 'More: shopping list, the whole week, the grid' }, [
    el('span', { class: 'plan-home-dots', 'aria-hidden': 'true', text: '•••' })
  ]);
  head.append(el('div', {}, [h1, sub]), more);

  const strip = el('nav', { class: 'plan-home-strip', 'aria-label': 'Days' });
  const stripGrid = el('div', { class: 'plan-home-days' });
  const weekBar = el('div', { class: 'plan-home-weekbar' });
  const earlier = el('button', { type: 'button', class: 'btn btn-small plan-home-weekbtn', text: '‹ Earlier' });
  const weekLabel = el('p', { class: 'plan-home-weeklabel', 'aria-live': 'polite' });
  const later = el('button', { type: 'button', class: 'btn btn-small plan-home-weekbtn', text: 'Later ›' });
  weekBar.append(earlier, weekLabel, later);
  strip.append(weekBar, stripGrid);
  const top = el('div', { class: 'plan-home-top' }, [head, strip]);

  const daySection = el('section', { class: 'plan-home-day', 'aria-labelledby': 'plan-home-day-h' });
  const prepWrap = el('section', { class: 'plan-home-prep', 'aria-labelledby': 'plan-home-prep-h' });
  const listsWrap = el('section', { class: 'plan-home-lists', 'aria-label': 'Lists' });
  const status = el('p', { class: 'field-hint plan-home-status', role: 'status' });
  const nutriWrap = el('section', { class: 'plan-home-nutri', 'aria-label': 'Nutrition for the day' });
  page.append(top, status, daySection, nutriWrap, prepWrap, listsWrap);

  const bar = createActionBar({ label: 'Add a meal', onClick: () => primaryAction && primaryAction() });
  mountEl.appendChild(bar.element);
  let primaryAction = null;

  // ---- Painting -------------------------------------------------------------
  function paintHead() {
    page.classList.toggle('is-hearth', hearth());
    sub.replaceChildren();
    if (hearth()) {
      const badge = el('span', { class: 'plan-home-badge' });
      badge.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 3c3 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-5 3-7 1 2 2 3 3 3 0-3-1-5 0-7z"/></svg>Hearth';
      sub.append(badge, document.createTextNode(weekOffset === 0 ? ' The next seven days' : ` ${weekWords()}`));
    } else {
      sub.textContent = 'This week, from today';
    }
    weekLabel.textContent = weekOffset === 0 ? `This week, ${rangeWords(days)}` : rangeWords(days);
    earlier.hidden = weekOffset === 0;
    later.hidden = weekOffset >= MAX_WEEKS_AHEAD;
    earlier.setAttribute('aria-label', 'Earlier: the seven days before these');
    later.setAttribute('aria-label', `Later: the seven days after these${hearth() ? '' : ' (Hearth)'}`);
  }

  function weekWords() {
    return weekOffset === 1 ? 'The week after' : `In ${weekOffset} weeks`;
  }

  function goWeek(n, focusEl) {
    const next = Math.max(0, Math.min(MAX_WEEKS_AHEAD, n));
    if (next > 0 && !hearth()) { showHearthCard('planAhead'); return; }
    weekOffset = next;
    writeWeek(next);
    days = daysFrom(addDays(today, weekOffset * 7));
    selIso = days[0].iso;
    entries = [];
    paintAll();
    announce(`${weekOffset === 0 ? 'This week' : weekWords()}: ${rangeWords(days)}.`);
    if (focusEl && !focusEl.hidden) focusEl.focus(); else later.focus();
    load();
  }
  earlier.addEventListener('click', () => goWeek(weekOffset - 1, earlier));
  later.addEventListener('click', () => goWeek(weekOffset + 1, later));

  let refocusIso = null;
  function paintStrip() {
    const focusedIso = refocusIso || (document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.iso : null);
    refocusIso = null;
    stripGrid.replaceChildren();
    for (const day of days) {
      const n = entriesOn(entries, day).length;
      const date = new Date(`${day.iso}T12:00:00`);
      const wd = date.toLocaleDateString('en-GB', { weekday: 'short' });
      const on = day.iso === selIso;
      const b = el('button', {
        type: 'button', class: 'plan-home-daybtn', 'data-iso': day.iso, 'aria-pressed': String(on),
        'aria-label': `${dayTitle(day.iso, today) === 'Today' ? 'Today, ' : ''}${longDay(day.iso)}${n ? `, ${n} planned` : ', nothing planned'}`
      }, [
        el('span', { class: 'plan-home-wd', text: wd }),
        el('span', { class: 'plan-home-dn', text: String(date.getDate()) }),
        el('span', { class: `plan-home-dot${n ? ' has' : ''}`, 'aria-hidden': 'true' })
      ]);
      if (day.iso === today) b.setAttribute('aria-current', 'date');
      b.addEventListener('click', () => { selIso = day.iso; refocusIso = day.iso; paintAll(); announce(`${dayTitle(day.iso, today)}.`); });
      stripGrid.appendChild(b);
    }
    if (focusedIso) {
      const again = stripGrid.querySelector(`[data-iso="${focusedIso}"]`);
      if (again) again.focus();
    }
  }

  function selDay() { return days.find((d) => d.iso === selIso) || days[0]; }

  function suggestionFor(slot) {
    if (!hearth() || slot === 'breakfast') return null;
    const cooked = poolOf(lists.lists, lists.items, today).flatMap((g) => g.items).filter(isCooked);
    return cooked[0] || null;
  }

  function paintDay() {
    const day = selDay();
    const on = entriesOn(entries, day);
    daySection.replaceChildren(el('h2', { id: 'plan-home-day-h', text: dayTitle(day.iso, today) }));
    const ul = el('ul', { class: 'plan-home-meals' });
    let offered = false;
    for (const slot of slotsFor(on, hearth())) {
      const here = on.filter((e) => e.slot === slot);
      const { mains, sides } = mainsAndSides(here);
      for (const entry of mains) {
        const { name, note } = entryWords(entry);
        const btn = el('button', { type: 'button', class: 'plan-home-row', 'aria-haspopup': 'dialog' }, [
          el('span', { class: 'plan-home-slot', text: SLOT_WORDS[slot] }),
          el('span', { class: 'plan-home-name' }, [
            el('span', { class: 'plan-home-meal', text: name }),
            ...(isLeftover(entry) ? [el('span', { class: 'plan-home-note', text: 'Leftovers' })] : [])
          ]),
          el('span', { class: 'plan-home-chev', 'aria-hidden': 'true', text: '›' })
        ]);
        btn.setAttribute('aria-label', `${SLOT_WORDS[slot]}: ${name}${note && /leftover/i.test(note) ? ', leftovers' : ''}. Open`);
        btn.addEventListener('click', () => openMeal(entry, btn));
        ul.appendChild(el('li', {}, [btn]));
      }
      // v3: sides sit under what they go with, and can always be added.
      for (const side of sides) {
        const name = (side.meals && side.meals.name) || 'A side';
        const sb = el('button', { type: 'button', class: 'plan-home-row plan-home-side', 'aria-haspopup': 'dialog' }, [
          el('span', { class: 'plan-home-slot', text: 'with' }),
          el('span', { class: 'plan-home-name' }, [el('span', { class: 'plan-home-meal', text: name })]),
          el('span', { class: 'plan-home-chev', 'aria-hidden': 'true', text: '›' })
        ]);
        sb.setAttribute('aria-label', `${SLOT_WORDS[slot]}, with ${name}. Open`);
        sb.addEventListener('click', () => openSide(side, sb));
        ul.appendChild(el('li', {}, [sb]));
      }
      if (here.length) {
        const addSide = el('button', { type: 'button', class: 'plan-home-row plan-home-addside' }, [
          el('span', { class: 'plan-home-slot', 'aria-hidden': 'true' }),
          el('span', { class: 'plan-home-name' }, [el('span', { class: 'plan-home-meal', text: '+ Add a side' })])
        ]);
        addSide.setAttribute('aria-label', `Add a side to ${SLOT_WORDS[slot].toLowerCase()}`);
        addSide.addEventListener('click', () => openSides(here[0], addSide));
        ul.appendChild(el('li', {}, [addSide]));
        continue;
      }
      const idea = !offered ? suggestionFor(slot) : null;
      if (idea && slot !== 'breakfast') {
        offered = true;
        const add = el('button', { type: 'button', class: 'plan-home-suggest-add', text: 'Add', 'aria-label': `Add ${idea.name} to ${SLOT_WORDS[slot].toLowerCase()}` });
        add.addEventListener('click', () => placeIdea(idea, slot, add));
        ul.appendChild(el('li', { class: 'plan-home-suggest' }, [
          el('span', { class: 'plan-home-slot', text: SLOT_WORDS[slot] }),
          el('span', { class: 'plan-home-name' }, [
            el('span', { class: 'plan-home-meal', text: `${idea.name}?` }),
            el('span', { class: 'plan-home-note', text: cookedNote(idea, today) })
          ]),
          add
        ]));
        continue;
      }
      const addBtn = el('button', { type: 'button', class: 'plan-home-row plan-home-add' }, [
        el('span', { class: 'plan-home-slot', text: SLOT_WORDS[slot] }),
        el('span', { class: 'plan-home-name' }, [el('span', { class: 'plan-home-meal', text: `+ Add ${SLOT_WORDS[slot].toLowerCase()}` })])
      ]);
      addBtn.addEventListener('click', () => choose(slot));
      ul.appendChild(el('li', {}, [addBtn]));
    }
    daySection.appendChild(ul);
    if (!hearth()) {
      const why = el('button', { type: 'button', class: 'plan-home-why', text: 'Hearth' });
      why.addEventListener('click', () => showHearthCard('planSlots'));
      const p = el('p', { class: 'plan-home-free' });
      p.append('Free plans dinners for this week. ', why, ' adds breakfasts, lunches and weeks ahead.');
      daySection.appendChild(p);
    }
  }

  function paintPrep() {
    prepWrap.replaceChildren();
    const mine = hearth() ? jobs.filter((j) => j.iso === selIso) : [];
    prepWrap.hidden = !mine.length;
    if (!mine.length) return;
    const word = selIso === today ? 'today' : `on ${longDay(selIso).split(' ')[0]}`;
    prepWrap.append(
      el('h2', { id: 'plan-home-prep-h', text: `To do ${word}` }),
      prepList(mine, { todayIso: today, idPrefix: 'plan-home-prep', headingLevel: 3 })
    );
    const dayHead = prepWrap.querySelector('.prep-day');
    if (dayHead) dayHead.remove();
  }

  function paintLists() {
    const ideas = poolOf(lists.lists, lists.items, today).flatMap((g) => g.items).length;
    const n = countedLists(lists.lists);
    const count = hearth() ? `${n} list${n === 1 ? '' : 's'}` : `${n} of ${FREE_LIMITS.lists} lists`;
    const words = n ? [count, ideas ? `${ideas} not on a day yet` : ''].filter(Boolean).join(' · ') : '';
    listsWrap.replaceChildren(el('a', { class: 'plan-home-card', href: '#/plan-lists' }, [
      el('span', { class: 'plan-home-icon', 'aria-hidden': 'true' }),
      el('span', { class: 'plan-home-name' }, [
        el('span', { class: 'plan-home-meal', text: 'Lists' }),
        el('span', { class: 'plan-home-note', text: words || 'Write down what you fancy' })
      ]),
      el('span', { class: 'plan-home-chev', 'aria-hidden': 'true', text: '›' })
    ]));
    listsWrap.querySelector('.plan-home-icon').innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/></svg>';
  }

  function paintPrimary() {
    const day = selDay();
    const on = entriesOn(entries, day);
    const dinner = mainsAndSides(on.filter((e) => e.slot === 'dinner')).mains[0];
    const dayWord = day.iso === today ? 'tonight’s' : `${longDay(day.iso).split(' ')[0]}’s`;
    if (weekOffset > 0 && !dinner) {
      bar.setLabel(`Add ${dayWord} dinner`);
      primaryAction = () => choose('dinner');
      bar.setDisabled(false);
      return;
    }
    const open = openDinners(days, entries);
    if (hearth() && open.length >= 2) {
      bar.setLabel(`Fill ${open.length} open dinners`);
      primaryAction = () => fill(bar.element.querySelector('button'));
    } else if (!dinner) {
      bar.setLabel(`Add ${dayWord} dinner`);
      primaryAction = () => choose('dinner');
    } else if (recipeHrefFor(dinner)) {
      bar.setLabel(`Open ${dayWord} recipe`);
      primaryAction = () => { window.location.hash = recipeHrefFor(dinner); };
    } else {
      bar.setLabel('See the whole week');
      primaryAction = () => navigate('plan-days');
    }
    bar.setDisabled(false);
  }

  // v2: the chosen day's figures, Hearth only. One portion of each, as the grid counts.
  function paintNutri() {
    nutriWrap.replaceChildren();
    nutriWrap.hidden = !hearth();
    if (!hearth()) return;
    const day = selDay();
    const on = entriesOn(entries, day).filter((e) => !isGoingOut(e.meals) && !isIdea(e.meals));
    const items = on.map((e) => {
      const rows = byMeal.get(e.meal_id) || [];
      if (!rows.length) return null;
      const m = computeMacros(rows, { serves: (e.meals && e.meals.default_serves) || 1 });
      return { perServing: m.perServing, complete: m.complete };
    }).filter(Boolean).concat(drinkNutritionItems(listDrinks(day.week_start, day.day_of_week)));
    if (!items.length) { nutriWrap.hidden = true; return; }
    const totals = dayNutrition(items);
    const dl = el('dl', { class: 'plan-nutri-strip' });
    for (const row of nutritionRows(totals.totals, totals.complete)) {
      const value = row.amount === null ? '–' : (row.unit === 'kcal' ? row.amount.toLocaleString('en-GB') : `${row.percent}%`);
      dl.appendChild(el('div', {}, [el('dt', { text: row.unit === 'kcal' ? 'kcal' : row.label }), el('dd', { text: value })]));
    }
    nutriWrap.append(dl, el('p', { class: 'field-hint', text: 'One portion of each, against UK reference intakes.' }));
  }

  function paintAll() {
    paintHead();
    paintStrip();
    paintDay();
    paintNutri();
    paintPrep();
    paintLists();
    paintPrimary();
  }

  // ---- Doing --------------------------------------------------------------------
  function choose(slot) {
    if (slot !== 'dinner' && !hearth()) { showHearthCard('planSlots'); return; }
    const day = selDay();
    writeDraft({ origin: 'home', day: day.day_of_week, slot, week_start: day.week_start, iso: day.iso,
      mealId: null, mealName: null, search: null, replaceEntryId: null });
    navigate('plan-choose');
  }

  function fill(opener) {
    if (!hearth()) { showHearthCard('fillWeek'); return; }
    openFillSheet({ days, entries, members, hearth: true, returnFocusTo: opener,
      onAdded: (n) => { if (!destroyed && n) load(); } });
  }

  async function placeIdea(item, slot, button) {
    button.disabled = true;
    const res = await placeItems([item.id], { iso: selIso, slot });
    if (destroyed) return;
    button.disabled = false;
    if (!res.ok) { showToast(res.error.message); return; }
    lists = readListsNow();
    await load();
    const msg = `${item.name} on ${dayTitle(selIso, today).toLowerCase() === 'today' ? 'today' : longDay(selIso)}.`;
    showToast(msg); announce(msg);
  }

  function openMeal(entry, opener) {
    const day = selDay();
    const { name } = entryWords(entry);
    const href = recipeHrefFor(entry);
    openDetailSheet({
      title: name,
      subtitle: `${SLOT_WORDS[entry.slot] || ''}, ${longDay(day.iso)}`,
      returnFocusTo: opener,
      build(body, api) {
        if (!isLeftover(entry) && !isGoingOut(entry.meals)) {
          body.appendChild(el('div', { class: 'plan-home-portions' }, [
            portionsControl(entry, { members, onChange: () => requestListSync() })
          ]));
        }
        if (href) body.appendChild(el('a', { class: 'btn btn-primary btn-block', href, text: 'Open the recipe' }));
        const ul = el('ul', { class: 'plan-home-actions' });
        const action = (text, fn) => {
          const b = el('button', { type: 'button', class: 'plan-home-action', text });
          b.addEventListener('click', () => { api.close(); fn(); });
          ul.appendChild(el('li', {}, [b]));
        };
        action('Add a side', () => openSides(entry, opener));
        action('Move to another day', () => openMove(entry, opener));
        action('Swap with another day', () => openSwap(day, opener));
        if (leftoversReady() && !isLeftover(entry) && !isGoingOut(entry.meals)) {
          action('Some left over', () => openLeftoverSheet({
            entry, entries, weekStart: entry.week_start, returnFocusTo: opener,
            onAdded: () => { if (!destroyed) load(); }
          }));
        }
        action('Take off the plan', () => takeOffPlan(entry));
        body.appendChild(ul);
        body.appendChild(el('p', { class: 'field-hint', text: 'Taking it off puts it back on your lists, so nothing is lost.' }));
      }
    });
  }

  /** v3: chips, peas, a salad: no recipe, no list, a tap or a word. */
  function openSides(entry, opener) {
    const slotWord = (SLOT_WORDS[entry.slot] || 'meal').toLowerCase();
    const main = mainsAndSides(entries.filter((e) => e.week_start === entry.week_start && e.day_of_week === entry.day_of_week && e.slot === entry.slot)).mains[0] || entry;
    openDetailSheet({
      title: 'Add a side',
      subtitle: `With ${entryWords(main).name}, ${longDay(selIso)}`,
      returnFocusTo: opener,
      build(body, api) {
        const picked = new Set();
        const set = el('fieldset', { class: 'plan-sides' }, [el('legend', { text: 'Tap any' })]);
        const wrap = el('div', { class: 'plan-sides-chips' });
        QUICK_SIDES.forEach((name, i) => {
          const id = `side-${i}`;
          const box = el('input', { type: 'checkbox', id, value: name });
          box.addEventListener('change', () => { if (box.checked) picked.add(name); else picked.delete(name); label(); });
          wrap.appendChild(el('label', { for: id, class: 'plan-sides-chip' }, [box, el('span', { text: name })]));
        });
        set.appendChild(wrap);
        body.appendChild(set);
        const input = el('input', { type: 'text', id: 'side-own', maxlength: '200', autocomplete: 'off', 'aria-describedby': 'side-own-hint' });
        const hint = el('p', { class: 'field-hint', id: 'side-own-hint', text: 'Anything else, with commas between: corn on the cob, gravy.' });
        body.appendChild(field('Or write your own', input, hint));
        const err = el('p', { class: 'field-error', role: 'alert' });
        const go = el('button', { type: 'button', class: 'btn btn-primary btn-block' });
        body.append(err, go);
        function label() {
          const n = sideNames(input.value, [...picked]).length;
          go.textContent = n > 1 ? `Add ${n} sides` : 'Add to ' + slotWord;
        }
        input.addEventListener('input', label);
        input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); go.click(); } });
        label();
        go.addEventListener('click', async () => {
          err.textContent = '';
          const names = sideNames(input.value, [...picked]);
          if (!names.length) { err.textContent = 'Tap a side or write one.'; input.focus(); return; }
          go.disabled = true;
          go.textContent = 'Adding…';
          let added = 0;
          for (const name of names) {
            const made = await sideIdea(name);
            if (destroyed) return;
            if (!made.ok) continue;
            const res = await addPlanEntry({ meal_id: made.data.id, day_of_week: entry.day_of_week, slot: entry.slot,
              week_start: entry.week_start, member_ids: entry.member_ids || [], serves_override: entry.serves_override ?? null });
            if (res.ok) added += 1;
          }
          if (destroyed) return;
          go.disabled = false;
          label();
          if (!added) { err.textContent = 'That did not save. Check your signal and try again.'; return; }
          api.close();
          requestListSync();
          await load();
          const msg = `${names.slice(0, added).join(', ')} added to ${slotWord}.`;
          showToast(msg); announce(msg);
        });
      }
    });
  }

  function openSide(entry, opener) {
    const name = (entry.meals && entry.meals.name) || 'A side';
    openDetailSheet({
      title: name,
      subtitle: `A side, ${(SLOT_WORDS[entry.slot] || '').toLowerCase()}, ${longDay(selIso)}`,
      returnFocusTo: opener,
      build(body, api) {
        const ul = el('ul', { class: 'plan-home-actions' });
        const b = el('button', { type: 'button', class: 'plan-home-action', text: 'Take it off' });
        b.addEventListener('click', async () => {
          b.disabled = true;
          const res = await removePlanEntry(entry.id);
          if (destroyed) return;
          if (!res.ok) { b.disabled = false; showToast('That did not save. Try again.'); return; }
          api.close();
          requestListSync();
          await load();
          const msg = `${name} taken off.`;
          showToast(msg); announce(msg);
          h1.focus();
        });
        ul.appendChild(el('li', {}, [b]));
        body.appendChild(ul);
      }
    });
  }

  function openMove(entry, opener) {
    openDaySheet({
      opener, title: 'Move', subtitle: entryWords(entry).name, todayIso: today,
      iso: selIso, slot: entry.slot,
      async onChoose({ iso, slot }) {
        const res = await moveEntries([{ entry_id: entry.id, iso, slot }]);
        if (destroyed) return false;
        if (!res.ok) { showToast(res.error.message); return false; }
        selIso = days.some((d) => d.iso === iso) ? iso : selIso;
        lists = readListsNow();
        await load();
        const msg = `Moved to ${longDay(iso)}, ${(SLOTS.find((s) => s.value === slot) || { label: slot }).label.toLowerCase()}.`;
        showToast(msg); announce(msg);
        return true;
      }
    });
  }

  function openSwap(day, opener) {
    openDetailSheet({
      title: `Swap ${dayTitle(day.iso, today).toLowerCase() === 'today' ? 'today' : longDay(day.iso)}`,
      subtitle: 'Everything on it trades places with the other day.',
      returnFocusTo: opener,
      build(body, api) {
        const ul = el('ul', { class: 'plan-home-actions' });
        for (const other of days.filter((d) => d.iso !== day.iso)) {
          const n = entriesOn(entries, other).length;
          const b = el('button', { type: 'button', class: 'plan-home-action' }, [
            el('span', { text: dayTitle(other.iso, today) === longDay(other.iso) ? longDay(other.iso) : `${dayTitle(other.iso, today)}, ${shortDay(other.iso)}` }),
            el('span', { class: 'plan-home-note', text: n ? `${n} planned` : 'nothing planned' })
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
            lists = readListsNow();
            await load();
            const msg = `${shortDay(day.iso)} and ${shortDay(other.iso)} swapped.`;
            showToast(msg, { undo: async () => { await moveEntries(swapMoves(entries, day, other)); lists = readListsNow(); await load(); announce('Swapped back.'); } });
            announce(msg);
          });
          ul.appendChild(el('li', {}, [b]));
        }
        body.appendChild(ul);
      }
    });
  }

  async function takeOffPlan(entry) {
    const res = await backToPool([entry]);
    if (destroyed) return;
    if (!res.ok) { showToast(res.error.message); return; }
    lists = readListsNow();
    await load();
    const msg = `${entryWords(entry).name} is back on your lists.`;
    showToast(msg); announce(msg);
    h1.focus();
  }

  more.addEventListener('click', () => {
    openDetailSheet({
      title: 'Plan',
      returnFocusTo: more,
      build(body, api) {
        const ul = el('ul', { class: 'plan-home-actions' });
        const add = (text, fn, note = '') => {
          const b = el('button', { type: 'button', class: 'plan-home-action' }, [el('span', { text })]);
          if (note) b.appendChild(el('span', { class: 'plan-home-note', text: note }));
          b.addEventListener('click', () => fn(b, api));
          ul.appendChild(el('li', {}, [b]));
        };
        add('Update the shopping list', async (b) => {
          b.disabled = true;
          const result = await buildWeekIntoList('this');
          if (destroyed) return;
          b.disabled = false;
          if (!result.ok) { showToast('The list could not be updated. Nothing was changed.'); return; }
          const n = result.data.items.length;
          const msg = n === 0 ? 'Nothing to buy for the plan.' : `Shopping list updated: ${n} thing${n === 1 ? '' : 's'}.`;
          api.close(); showToast(msg); announce(msg);
        });
        add('Fill the open dinners', () => { api.close(); fill(more); }, hearth() ? '' : 'Hearth');
        add('The whole week, with what is not on a day', () => { api.close(); navigate('plan-days'); });
        add('See as a grid, with nutrition', () => { api.close(); (window.location.hash = '#/plan-this-week?week=this'); });
        add('Weeks ahead', () => { api.close(); if (hearth()) navigate('plan-next-week'); else showHearthCard('planAhead'); }, hearth() ? '' : 'Hearth');
        add('Future plans: Christmas, ideas with no date', () => { api.close(); navigate('plan-future'); });
        body.appendChild(ul);
      }
    });
  });

  // ---- Loading ---------------------------------------------------------------------
  async function load() {
    const mondays = [...new Set(days.map((d) => d.week_start))];
    const results = await Promise.all(mondays.map((m) => listPlan(m)));
    if (destroyed) return;
    if (results.some((r) => !r.ok)) {
      status.textContent = 'The plan could not be read just now. Check your signal and try again.';
      entries = [];
    } else {
      status.textContent = '';
      entries = results.flatMap((r) => r.data || []);
    }
    // v2: one small, quiet celebration. Never a streak, never a score: said
    // once, at the moment the last open dinner is filled.
    const openNow = openDinners(days, entries).length;
    if (openBefore !== null && openBefore > 0 && openNow === 0) {
      const msg = 'Every dinner for the next seven days is planned.';
      showToast(msg); announce(msg);
    }
    openBefore = openNow;
    if (hearth()) {
      const ing = await ingredientsForEntries(entries).catch(() => null);
      if (destroyed) return;
      byMeal = ing && ing.ok ? groupByMeal(ing.data) : new Map();
    }
    if (hearth()) {
      const res = await loadPrepJobs(today, entries).catch(() => null);
      if (destroyed) return;
      jobs = res && res.ok ? res.data : [];
    } else {
      jobs = [];
    }
    paintAll();
  }

  // Back from the chooser with a meal for a day on this page.
  async function deliverChoice() {
    const draft = readDraft();
    if (!(draft && draft.origin === 'home' && draft.mealId && draft.day && draft.slot && draft.week_start)) return;
    clearDraft();
    if (draft.iso && !days.some((d) => d.iso === draft.iso)) {
      const w = weekOffsetFor(draft.iso, today);
      if (w > 0 && hearth()) { weekOffset = w; writeWeek(w); days = daysFrom(addDays(today, w * 7)); }
    }
    if (draft.iso && days.some((d) => d.iso === draft.iso)) selIso = draft.iso;
    const res = await addPlanEntry({ meal_id: draft.mealId, day_of_week: draft.day, slot: draft.slot, week_start: draft.week_start });
    if (destroyed) return;
    if (!res.ok) { showToast(res.error && res.error.message ? res.error.message : 'That did not save. Try again.'); return; }
    requestListSync();
    const msg = `${draft.mealName || 'The meal'} added.`;
    showToast(msg); announce(msg);
  }

  paintAll();
  Promise.all([loadHearth().catch(() => null), loadLists().catch(() => null), getHousehold().catch(() => null)]).then(async ([, res, household]) => {
    if (destroyed) return;
    members = household && household.ok ? ((household.data && household.data.members) || []) : [];
    if (res && res.data) lists = { lists: res.data.lists, items: res.data.items };
    await deliverChoice();
    if (destroyed) return;
    await load();
  });

  return () => { destroyed = true; };
}
