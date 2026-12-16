// js/views/planHome.js — 16 Dec 2026 v11
// v11: the ••• menu's pages open after the sheet has closed (detailSheet v5).
// v10 (Graeme, 15 Dec 2026: "scroll back a few days or to last week"): Earlier,
//     the swipe and the calendar go back up to four weeks, on Free too.
//     Yesterday is called Yesterday.
// v9: ?fill=1 opens Fill the week (Today's one-tap start).
// v8: "Did you make these?" card — past meals take their food by themselves.
// v7: To make on the day and this week with no day yet; ?d= opens on a day (friction audit).
// v6: dinner leads the day; other empty meals are small + buttons in one row (quick-use fix plan).
// v5: a day's name starts with what it shows ("Wed 16: Wednesday 16 December, 1 planned"): the accessible name holds the visible words (WCAG 2.5.3 Label in Name, persona trace).
// v4 (Graeme's sketch, 4 Dec 2026): a meal is a plate. Each slot opens its
// plate (views/planPlate.js); snacks and drinks join on Hearth. The range
// opens a calendar for any week ahead; swiping the days moves a week.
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

import { el } from '../lib/dom.js';
import { announce } from '../lib/a11y.js';
import { showToast } from '../components/toast.js';
import { createActionBar } from '../components/actionBar.js';
import { openDetailSheet, afterSheetsClose } from '../components/detailSheet.js';
import { openDaySheet } from '../components/daySheet.js';
import { prepList } from '../components/prepList.js';
import { showHearthCard } from '../components/hearthCard.js';
import { loadHearth, isHearth, FREE_LIMITS } from '../data/hearth.js';
import { listPlan, addPlanEntry, isLeftover } from '../data/mealPlan.js';
import { getHousehold } from '../data/household.js';
import {
  loadLists, readListsNow, poolOf, placeItems, moveEntries, longDay, shortDay,
  SLOTS, isCooked, cookedNote, countedLists, addDays
} from '../data/planLists.js';
import { loadPrepJobs } from '../data/prepJobs.js';
import { buildWeekIntoList } from '../data/planShopping.js';
import { requestListSync } from '../data/listSync.js';
import { isGoingOut } from '../data/goingOut.js';
import { isIdea } from '../data/mealIdeas.js';
import { readDraft, clearDraft } from '../lib/planDraft.js';
import { plateHref, isSideMeal } from '../lib/plate.js';
import { navigate } from '../router.js';
import { daysFrom, entriesOn, entryWords, swapMoves } from './planDays.js';
import { openFillSheet } from '../components/fillSheet.js';
import { lastWeekCard } from '../components/lastWeekCard.js';
import { toMakeItems, makeOn, makeSometime, markMade, setMakeDay, makeDayOf } from '../data/toMake.js';
import { ingredientsForEntries } from '../data/plannedIngredients.js';
import { groupByMeal, computeMacros } from '../data/meals.js';
import { dayNutrition, nutritionRows } from '../data/nutrition.js';
import { listDrinks, drinkNutritionItems } from '../data/drinks.js';

const SLOT_WORDS = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snacks', drink: 'Drinks' };
// v4: snacks and drinks get a plate too (Graeme's sketch, 4 Dec 2026).
const HEARTH_SLOTS = ['breakfast', 'lunch', 'dinner', 'snack', 'drink'];
const ALL_SLOTS = ['breakfast', 'lunch', 'dinner', 'snack', 'drink'];
const FREE_SLOTS = ['dinner'];
const MAX_WEEKS_AHEAD = 52;
export const MAX_WEEKS_BACK = 4;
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
  // 4 Dec 2026: basics (Steamed broccoli) and parts (Salsa verde) are sides too.
  const real = here.filter((e) => !isSideMeal(e.meals, isIdea) && !isGoingOut(e.meals));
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
  if (iso === addDays(today, -1)) return 'Yesterday';
  return longDay(iso);
}

/** The rows a day shows: the tier's meals, plus any other meal already planned. Pure. */
export function slotsFor(on = [], hearth = false) {
  const base = hearth ? HEARTH_SLOTS : FREE_SLOTS;
  const extra = ALL_SLOTS.filter((s) => !base.includes(s) && on.some((e) => e.slot === s));
  return ALL_SLOTS.filter((s) => base.includes(s) || extra.includes(s));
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

/** How many weeks on from this one a day is (0 for the next seven days, -1 the seven before). Pure. */
export function weekOffsetFor(iso, today) {
  const a = Date.parse(`${today}T12:00:00Z`);
  const b = Date.parse(`${iso}T12:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  const w = Math.floor(Math.round((b - a) / 86400000) / 7);
  return Math.max(-MAX_WEEKS_BACK, Math.min(MAX_WEEKS_AHEAD, w));
}

/** 'next' for a swipe right to left, 'back' for left to right, '' for anything else. Pure. */
export function swipeDirection(dx = 0, dy = 0) {
  if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return '';
  return dx < 0 ? 'next' : 'back';
}

/** '2026-12' and n → the month n on. Pure. */
export function shiftMonth(ym, n) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** A month as weeks Monday to Sunday, blanks outside it. Pure. */
export function monthGrid(ym) {
  const [y, m] = ym.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const length = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = (first.getUTCDay() + 6) % 7;
  const cells = Array(lead).fill(null);
  for (let d = 1; d <= length; d += 1) cells.push(`${ym}-${String(d).padStart(2, '0')}`);
  while (cells.length % 7) cells.push(null);
  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return { title: first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }), weeks };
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
  try { return Math.max(-MAX_WEEKS_BACK, Math.min(MAX_WEEKS_AHEAD, Number(globalThis.sessionStorage.getItem(WEEK_KEY)) || 0)); } catch { return 0; }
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
  // v7 (friction audit): #/plan-this-week?d=<date> opens on that day, so Back
  // from Wednesday's plate comes back to Wednesday, not to today.
  try {
    const want = new URLSearchParams(String(window.location.hash || '').split('?')[1] || '').get('d');
    if (want && days.some((d) => d.iso === want)) selIso = want;
  } catch { /* fine */ }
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
  // v4: the range opens a calendar, to go straight to any week ahead.
  const weekLabel = el('button', { type: 'button', class: 'plan-home-weeklabel', 'aria-haspopup': 'dialog' });
  const later = el('button', { type: 'button', class: 'btn btn-small plan-home-weekbtn', text: 'Later ›' });
  weekBar.append(earlier, weekLabel, later);
  strip.append(weekBar, stripGrid);
  const top = el('div', { class: 'plan-home-top' }, [head, strip]);

  const daySection = el('section', { class: 'plan-home-day', 'aria-labelledby': 'plan-home-day-h' });
  const prepWrap = el('section', { class: 'plan-home-prep', 'aria-labelledby': 'plan-home-prep-h' });
  const listsWrap = el('section', { class: 'plan-home-lists', 'aria-label': 'Lists' });
  // v7: To make (a bake, a batch for later), and this week with no day yet.
  const makeWrap = el('section', { class: 'plan-home-make', 'aria-labelledby': 'plan-home-make-h' });
  makeWrap.hidden = true;
  const weekWrap = el('section', { class: 'plan-home-make', 'aria-labelledby': 'plan-home-week-h' });
  weekWrap.hidden = true;
  const status = el('p', { class: 'field-hint plan-home-status', role: 'status' });
  const nutriWrap = el('section', { class: 'plan-home-nutri', 'aria-label': 'Nutrition for the day' });
  page.append(top, status, lastWeekCard(), daySection, makeWrap, nutriWrap, prepWrap, weekWrap, listsWrap);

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
      sub.textContent = weekOffset < 0 ? weekWords() : 'This week, from today';
    }
    weekLabel.replaceChildren(
      el('span', { text: weekOffset === 0 ? `This week, ${rangeWords(days)}` : rangeWords(days) }),
      el('span', { class: 'plan-home-weekcal', 'aria-hidden': 'true', text: ' ▾' }));
    weekLabel.setAttribute('aria-label', `${weekOffset === 0 ? 'This week' : weekWords()}, ${rangeWords(days)}. Open the calendar`);
    earlier.hidden = weekOffset <= -MAX_WEEKS_BACK;
    later.hidden = weekOffset >= MAX_WEEKS_AHEAD;
    earlier.setAttribute('aria-label', 'Earlier: the seven days before these');
    later.setAttribute('aria-label', `Later: the seven days after these${hearth() ? '' : ' (Hearth)'}`);
  }

  function weekWords() {
    if (weekOffset === -1) return 'The week before';
    if (weekOffset < 0) return `${-weekOffset} weeks ago`;
    return weekOffset === 1 ? 'The week after' : `In ${weekOffset} weeks`;
  }

  function goWeek(n, focusEl) {
    const next = Math.max(-MAX_WEEKS_BACK, Math.min(MAX_WEEKS_AHEAD, n));
    if (next > 0 && !hearth()) { showHearthCard('planAhead'); return; }
    const back = next < weekOffset;
    weekOffset = next;
    openBefore = null;
    writeWeek(next);
    days = daysFrom(addDays(today, weekOffset * 7));
    // Going back from this week lands on yesterday, the day you most likely want.
    selIso = back && next < 0 ? days[days.length - 1].iso : days[0].iso;
    entries = [];
    paintAll();
    announce(`${weekOffset === 0 ? 'This week' : weekWords()}: ${rangeWords(days)}.`);
    if (focusEl && !focusEl.hidden) focusEl.focus(); else later.focus();
    load();
  }
  earlier.addEventListener('click', () => goWeek(weekOffset - 1, earlier));
  weekLabel.addEventListener('click', () => openCalendar(weekLabel));

  // v4: swipe the days right to left for the week after, left to right for the one before.
  let touchX = null;
  let touchY = null;
  stripGrid.addEventListener('touchstart', (ev) => {
    const t = ev.changedTouches[0];
    touchX = t.clientX; touchY = t.clientY;
  }, { passive: true });
  stripGrid.addEventListener('touchend', (ev) => {
    if (touchX === null) return;
    const t = ev.changedTouches[0];
    const dir = swipeDirection(t.clientX - touchX, t.clientY - touchY);
    touchX = null;
    if (dir === 'next') goWeek(weekOffset + 1, later);
    else if (dir === 'back' && weekOffset > -MAX_WEEKS_BACK) goWeek(weekOffset - 1, earlier);
  }, { passive: true });

  function openCalendar(opener) {
    if (!hearth()) { showHearthCard('planAhead'); return; }
    let month = days[0].iso.slice(0, 7);
    const lastIso = addDays(today, MAX_WEEKS_AHEAD * 7 + 6);
    const firstIso = addDays(today, -MAX_WEEKS_BACK * 7);
    openDetailSheet({
      title: 'Go to a day',
      subtitle: 'Tap a day to plan it.',
      returnFocusTo: opener,
      build(body, api) {
        const prev = el('button', { type: 'button', class: 'btn btn-small plan-cal-nav', text: '‹', 'aria-label': 'The month before' });
        const label = el('h3', { class: 'plan-cal-month', 'aria-live': 'polite' });
        const next = el('button', { type: 'button', class: 'btn btn-small plan-cal-nav', text: '›', 'aria-label': 'The month after' });
        const grid = el('table', { class: 'plan-cal' });
        body.append(el('div', { class: 'plan-cal-head' }, [prev, label, next]), grid);
        function paintMonth() {
          const cal = monthGrid(month);
          label.textContent = cal.title;
          prev.disabled = month <= firstIso.slice(0, 7);
          next.disabled = month >= lastIso.slice(0, 7);
          const head = el('tr', {}, ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => el('th', { scope: 'col', abbr: d, text: d.slice(0, 1) })));
          const rows = cal.weeks.map((week) => el('tr', {}, week.map((iso) => {
            if (!iso) return el('td', {});
            const n = Number(iso.slice(8));
            const off = iso < firstIso || iso > lastIso;
            const b = el('button', { type: 'button', class: 'plan-cal-day', text: String(n), 'aria-label': longDay(iso) });
            if (iso === today) b.setAttribute('aria-current', 'date');
            if (days.some((d) => d.iso === iso)) b.classList.add('is-shown');
            if (iso === selIso) b.setAttribute('aria-pressed', 'true');
            b.disabled = off;
            b.addEventListener('click', () => {
              api.close();
              const w = weekOffsetFor(iso, today);
              weekOffset = w;
              openBefore = null;
              writeWeek(w);
              days = daysFrom(addDays(today, w * 7));
              selIso = iso;
              entries = [];
              paintAll();
              announce(`${longDay(iso)}.`);
              load();
            });
            return el('td', {}, [b]);
          })));
          grid.replaceChildren(el('thead', {}, [head]), el('tbody', {}, rows));
        }
        prev.addEventListener('click', () => { month = shiftMonth(month, -1); paintMonth(); });
        next.addEventListener('click', () => { month = shiftMonth(month, 1); paintMonth(); });
        paintMonth();
      }
    });
  }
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
        'aria-label': `${wd} ${date.getDate()}: ${dayTitle(day.iso, today) === 'Today' ? 'today, ' : ''}${longDay(day.iso)}${n ? `, ${n} planned` : ', nothing planned'}`
      }, [
        el('span', { class: 'plan-home-wd', text: wd }), document.createTextNode(' '),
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
    const quiet = []; // v6: empty meals other than dinner, as small buttons
    for (const slot of slotsFor(on, hearth())) {
      const here = on.filter((e) => e.slot === slot);
      const { mains, sides } = mainsAndSides(here);
      // v4: a meal is a plate. The row says what is on it and opens it.
      if (mains.length) {
        const names = mains.map((e) => entryWords(e).name).join(' and ');
        const withWords = sides.length ? `with ${sides.map((e) => (e.meals && e.meals.name) || 'a side').join(', ')}` : '';
        const leftover = mains.some((e) => isLeftover(e));
        const note = [leftover ? 'Leftovers' : '', withWords].filter(Boolean).join(' · ');
        const link = el('a', { class: 'plan-home-row', href: plateHref(selIso, slot) }, [
          el('span', { class: 'plan-home-slot', text: SLOT_WORDS[slot] }),
          el('span', { class: 'plan-home-name' }, [
            el('span', { class: 'plan-home-meal', text: names }),
            ...(note ? [el('span', { class: 'plan-home-note', text: note })] : [])
          ]),
          el('span', { class: 'plan-home-chev', 'aria-hidden': 'true', text: '›' })
        ]);
        link.setAttribute('aria-label', `${SLOT_WORDS[slot]}: ${names}${note ? `, ${note.toLowerCase()}` : ''}. Open the plate`);
        ul.appendChild(el('li', {}, [link]));
      }
      if (here.length) continue;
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
      // v6 (quick-use fix plan): dinner leads. An empty breakfast, lunch,
      // snack or drink is a small "+" in one quiet row, not a big row each.
      if (slot !== 'dinner') { quiet.push(slot); continue; }
      const addBtn = el('button', { type: 'button', class: 'plan-home-row plan-home-add' }, [
        el('span', { class: 'plan-home-slot', text: SLOT_WORDS[slot] }),
        el('span', { class: 'plan-home-name' }, [el('span', { class: 'plan-home-meal', text: `+ Add ${SLOT_WORDS[slot].toLowerCase()}` })])
      ]);
      addBtn.addEventListener('click', () => choose(slot));
      ul.appendChild(el('li', {}, [addBtn]));
    }
    if (quiet.length) {
      const row = el('div', { class: 'plan-home-quiet', role: 'group', 'aria-label': 'Add another meal' });
      for (const slot of quiet) {
        const b = el('button', { type: 'button', class: 'plan-home-quiet-add', text: `+ ${SLOT_WORDS[slot]}` });
        b.addEventListener('click', () => choose(slot));
        row.appendChild(b);
      }
      ul.appendChild(el('li', {}, [row]));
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
    const words = n ? [count, ideas ? `${ideas} to eat, not on a day yet` : ''].filter(Boolean).join(' · ') : (ideas ? `${ideas} to eat, not on a day yet` : '');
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
    if (weekOffset !== 0 && !dinner) {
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
    paintMake();
    paintLists();
    paintPrimary();
  }

  // ---- To make, and this week with no day yet (v7) -------------------------------
  // Graeme, 12 Dec 2026: cooking or baking that is not a meal on that day,
  // cooking ahead for later in the week, and "this week, no day yet".
  function makeRow(item, { chooseDay = false } = {}) {
    const id = `make-${item.id}`;
    const box = el('input', { type: 'checkbox', id });
    box.checked = Boolean(item.done);
    box.addEventListener('change', async () => {
      const res = await markMade(item.id, box.checked);
      if (destroyed) return;
      if (!res.ok) { box.checked = !box.checked; showToast('That did not save. Try again.'); return; }
      lists = readListsNow();
      requestListSync();
      announce(box.checked ? `${item.name}: made.` : `${item.name}: not made yet.`);
      paintMake();
      const again = document.getElementById(id); if (again) again.focus();
    });
    const label = el('label', { for: id, class: 'plan-make-name' }, [el('span', { text: item.name })]);
    const row = el('li', { class: `plan-make-row${item.done ? ' is-done' : ''}` }, [box, label]);
    if (item.library_slug || item.meal_id) {
      const href = item.library_slug ? `#/recipe?r=${encodeURIComponent(item.library_slug)}` : `#/recipe?m=${encodeURIComponent(item.meal_id)}`;
      row.appendChild(el('a', { class: 'plan-make-open', href, text: 'Recipe' }));
    }
    if (chooseDay) {
      const pick = el('button', { type: 'button', class: 'btn btn-small', text: 'Choose a day' });
      pick.addEventListener('click', () => openDaySheet({
        opener: pick, title: `When will you make ${item.name}?`, todayIso: today, askSlot: false,
        async onChoose({ iso }) {
          const res = await setMakeDay(item.id, iso);
          if (!res.ok) { showToast('That did not save. Try again.'); return false; }
          lists = readListsNow();
          const msg = `${item.name}: to make on ${longDay(iso)}.`;
          showToast(msg); announce(msg); paintMake();
          return true;
        }
      }));
      row.appendChild(pick);
    }
    return row;
  }
  function paintMake() {
    const items = toMakeItems(lists, today);
    const on = makeOn(items, selIso, today);
    const word = selIso === today ? 'today' : `on ${longDay(selIso).split(' ')[0]}`;
    makeWrap.replaceChildren();
    makeWrap.hidden = !on.length;
    if (on.length) {
      makeWrap.append(el('h2', { id: 'plan-home-make-h', text: `To make ${word}` }),
        el('ul', { class: 'plain-list plan-make-list' }, on.map((i) => makeRow(i))));
    }
    const sometime = makeSometime(items);
    weekWrap.replaceChildren();
    weekWrap.hidden = !sometime.length;
    if (sometime.length) {
      weekWrap.append(el('h2', { id: 'plan-home-week-h', text: 'To make this week, no day yet' }),
        el('ul', { class: 'plain-list plan-make-list' }, sometime.map((i) => makeRow(i, { chooseDay: true }))));
    }
  }

  // ---- Doing --------------------------------------------------------------------
  // v4: adding a meal opens its plate.
  function choose(slot) {
    if (slot !== 'dinner' && !hearth()) { showHearthCard('planSlots'); return; }
    window.location.hash = plateHref(selDay().iso, slot);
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
        add('Swap this day with another', () => { api.close(); openSwap(selDay(), more); });
        add('The whole week, with what is not on a day', () => { api.close(); afterSheetsClose(() => navigate('plan-days')); });
        add('See as a grid, with nutrition', () => { api.close(); afterSheetsClose(() => { window.location.hash = '#/plan-this-week?week=this'; }); });
        add('Weeks ahead', () => { api.close(); if (hearth()) afterSheetsClose(() => navigate('plan-next-week')); else showHearthCard('planAhead'); }, hearth() ? '' : 'Hearth');
        add('Future plans: Christmas, ideas with no date', () => { api.close(); afterSheetsClose(() => navigate('plan-future')); });
        body.appendChild(ul);
      }
    });
  });

  // ---- Loading ---------------------------------------------------------------------
  let fillAsked = false;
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
    // v9: #/plan-this-week?fill=1 (Today's one-tap start) opens Fill once.
    if (!fillAsked && /[?&]fill=1\b/.test(String(window.location.hash))) {
      fillAsked = true;
      history.replaceState(null, '', String(window.location.hash).replace(/[?&]fill=1\b/, ''));
      if (openNow) setTimeout(() => { if (!destroyed) fill(null); }, 0);
    }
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
      if (w < 0 || (w > 0 && hearth())) { weekOffset = w; writeWeek(w); days = daysFrom(addDays(today, w * 7)); }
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
