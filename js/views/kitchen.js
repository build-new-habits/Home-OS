// js/views/kitchen.js — 15 Dec 2026 v10
// v10 (Graeme, 15 Dec 2026: "find them in Kitchen where all other meals are"):
//     Your lists sits under Your meals, naming the lists; it opens the same
//     Lists as Plan (lib/cameFrom.js brings Back here).
// v9 (friction trace N2): Tonight opens what the plate's big button opens
//     (data/mealDoor.js): the recipe, or with sides "Cook it all, in order".
//     It names the main, not whichever part was added first.
// v8: the Menus row opens Seasons and occasions.
// v7: Sent from home, under Tonight: meals sent from a linked home (046).
// v6 (quality review, wave 2): rebuilt from the approved canvas, "Home: a
// calmer design, Free and Hearth". Kitchen is recipes and what's in:
//   • the shared head (components/pageHead.js), warm on Hearth;
//   • Tonight: tonight's dinner as one card, with its photo when it has one;
//   • one group of rows: Your meals, Community library, What can I make?,
//     Pantry, each carrying the fact that is usually the reason to open it;
//   • on Hearth, a second small group: Menus.
// The shopping list is its own tab; lists, the week and future plans are on
// Plan. Nothing here is a form or a wall of buttons.
// v5: the Meals card opens the Meals hub (meals-home); Kitchen is in the bar.
//
// ---- Counts must never be guessed ----
// A number here that turns out to be wrong is worse than no number: it gets
// trusted at exactly the moment it matters. A row that cannot say anything
// useful says what it is for, and offers no count.

import { KITCHEN_PAGES, KITCHEN_HEARTH_PAGES } from '../navConfig.js';
import { listPlan, DAYS } from '../data/mealPlan.js';
import { mealDoor } from '../data/mealDoor.js';
import { todayIso } from '../lib/dates.js';
import { listMeals } from '../data/meals.js';
import { listStock, useSoonFresh, needsAmount } from '../data/pantry.js';
import { loadHearth, isHearth } from '../data/hearth.js';
import { loadImages } from '../data/recipeImages.js';
import { recipePhoto } from '../components/recipePhoto.js';
import { pageHead, rowGroup, linkRow } from '../components/pageHead.js';
import { icon } from '../lib/icons.js';
import { el } from '../lib/dom.js';
import { sentMealsCard } from '../components/sentMealsCard.js';
import { isLocalMode } from '../lib/localClient.js';
import { loadLists, listOrder } from '../data/planLists.js';

/** Monday-first index of today, matching mealPlan.DAYS. */
function todayDayIndex() {
  const day = new Date().getDay(); // 0 = Sunday
  return day === 0 ? 6 : day - 1;
}

const ICON_FOR = { 'meals-home': 'meal', library: 'search', tonight: 'timer', pantry: 'pantry', menus: 'meal', occasions: 'meal' };

/** The recipe address for a planned entry's meal, or null. Pure. */
export function tonightHref(entry, meal) {
  if (!entry || !meal) return null;
  return meal.library_ref
    ? `#/recipe?r=${encodeURIComponent(meal.library_ref)}&e=${encodeURIComponent(entry.id)}`
    : `#/recipe?m=${encodeURIComponent(meal.id)}&e=${encodeURIComponent(entry.id)}`;
}

export function render(mountEl) {
  let destroyed = false;

  const head = pageHead({ title: 'Kitchen', sub: 'Recipes and what’s in' });
  mountEl.appendChild(head.element);

  const tonightWrap = el('div');
  mountEl.appendChild(tonightWrap);
  if (!isLocalMode()) mountEl.appendChild(sentMealsCard({ isDestroyed: () => destroyed }));

  const main = rowGroup();
  const rows = new Map();
  for (const page of KITCHEN_PAGES) {
    const r = linkRow({ href: `#/${page.path}`, title: page.title, sub: page.blurb, iconEl: icon(ICON_FOR[page.path] || 'meal', { size: 22 }) });
    rows.set(page.path, r);
    main.list.appendChild(r.element);
    if (page.path === 'meals-home') {
      const lists = linkRow({ href: '#/plan-lists', title: 'Your lists', sub: 'Christmas, ideas, anything you’re planning.', iconEl: icon('chores', { size: 22 }) });
      rows.set('plan-lists', lists);
      main.list.appendChild(lists.element);
    }
  }
  mountEl.appendChild(main.element);

  const hearthGroup = rowGroup({ heading: 'From Hearth', hearth: true });
  for (const page of KITCHEN_HEARTH_PAGES) {
    hearthGroup.list.appendChild(linkRow({ href: `#/${page.path}`, title: page.title, sub: page.blurb, iconEl: icon(ICON_FOR[page.path] || 'meal', { size: 22 }) }).element);
  }
  hearthGroup.element.hidden = true;
  mountEl.appendChild(hearthGroup.element);

  const setSub = (path, text) => { const r = rows.get(path); if (r && text) r.setSub(text); };

  async function loadTonight() {
    const [planResult, mealResult] = await Promise.all([listPlan(), listMeals()]);
    if (destroyed || !mealResult.ok) return;
    const meals = new Map((mealResult.data || []).map((m) => [m.id, m]));
    const own = (mealResult.data || []).filter((m) => !m.library_ref).length;
    setSub('meals-home', own ? `${own} recipe${own === 1 ? '' : 's'} of your own` : 'Add your own, or choose from the library');
    const today = DAYS[todayDayIndex()];
    const here = planResult.ok ? (planResult.data || []).filter((e) => e.day_of_week === today.value && e.slot === 'dinner')
      .map((e) => (e.meals ? e : { ...e, meals: meals.get(e.meal_id) })) : [];
    const door = mealDoor(here, todayIso(), 'dinner');
    const entry = door.main;
    const meal = entry ? (entry.meals || meals.get(entry.meal_id)) : null;
    tonightWrap.replaceChildren();
    if (!entry || !meal) return;
    const href = door.href || tonightHref(entry, meal);
    const card = el(href ? 'a' : 'div', { class: 'kitchen-tonight', ...(href ? { href } : {}) });
    const words = el('span', { class: 'kitchen-tonight-words' }, [
      el('span', { class: 'kitchen-tonight-label', text: 'Tonight' }),
      el('span', { class: 'kitchen-tonight-name', text: meal.name || 'Dinner' })
    ]);
    if (meal.prep_minutes || meal.cook_minutes) {
      const mins = (Number(meal.prep_minutes) || 0) + (Number(meal.cook_minutes) || 0);
      if (mins) words.appendChild(el('span', { class: 'kitchen-tonight-sub', text: `${mins} min` }));
    }
    const withs = here.filter((e) => e !== entry && e.meals && e.meals.name).map((e) => e.meals.name.toLowerCase());
    if (withs.length) words.appendChild(el('span', { class: 'kitchen-tonight-sub', text: `with ${withs.join(', ')}` }));
    card.appendChild(el('span', { class: 'kitchen-tonight-text' }, [words, ...(href ? [el('span', { class: 'row-chev', 'aria-hidden': 'true', text: '›' })] : [])]));
    tonightWrap.appendChild(card);
    if (meal.library_ref) {
      loadImages().then((images) => {
        const image = images.get(meal.library_ref);
        if (!image || destroyed) return;
        card.prepend(recipePhoto({ default_slot: 'dinner' }, image, 'hero'));
      }).catch(() => {});
    }
  }

  async function loadPantry() {
    const result = await listStock();
    if (destroyed || !result.ok) return;
    const stock = result.data || [];
    if (!stock.length) { setSub('pantry', 'Nothing in it yet'); return; }
    const bits = [`${stock.length} thing${stock.length === 1 ? '' : 's'}`];
    const soon = useSoonFresh(stock).length;
    if (soon) bits.push(`${soon} to use soon`);
    const missing = needsAmount(stock).length;
    // Stated because it silently breaks the shortfall: no amount reads as
    // "you have none", and the shopping list would rebuy the lot.
    if (missing) bits.push(`${missing} need${missing === 1 ? 's' : ''} an amount`);
    setSub('pantry', bits.join(' · '));
  }

  // Your lists names them, soonest first: "Christmas, Lunch ideas and 1 more".
  async function loadListNames() {
    const res = await loadLists();
    if (destroyed || !res || !res.data) return;
    const names = listOrder(res.data.lists || [], todayIso()).map((l) => l.title).filter(Boolean);
    if (!names.length) return;
    setSub('plan-lists', names.length <= 2 ? names.join(' and ') : `${names[0]}, ${names[1]} and ${names.length - 2} more`);
  }

  loadHearth().catch(() => null).then(() => {
    if (destroyed) return;
    head.setHearth(isHearth());
    hearthGroup.element.hidden = !isHearth();
  });

  Promise.allSettled([loadTonight(), loadPantry(), loadListNames()]).then((results) => {
    for (const r of results) if (r.status === 'rejected') console.error('Kitchen summary failed:', r.reason);
  });

  return () => { destroyed = true; };
}
