// js/views/kitchenToday.js — 13 Dec 2026 v25
// v25 (friction trace): the next meal opens what its plate opens
//     (data/mealDoor.js), "Open the recipe" or "Cook it all, in order",
//     and leads with the main, not a side. Plan tomorrow opens tomorrow's
//     dinner, ready to choose, not the whole week.
// v24: a one-tap start when nothing is planned (Fill this week / tonight's dinner).
// v23: the Upkeep card counts the same day as Upkeep (planToday).
// v22 (quality review, wave 1): Today fits in about two phone screens.
// Kept: the next meal, the day's jobs (Hearth), the rest of today, tomorrow,
// and three one-line rows (use soon, things to buy, Upkeep). Gone from here:
// What can I make (Kitchen has it), Drinks (on the grid), the nutrition
// bars (Hearth: one row to the day's figures on the grid), the "foods now
// have their nutrition" housekeeping note, and Everything else (Settings is
// the gear beside the date; Kitchen is in the bar).
// v21 (Graeme, 30 Nov 2026: "I don't need two macro counts ... We are not
// calorie counting for weight loss here"): no Eaten ticks and no "Eaten so
// far today". One nutrition panel, for the day as planned. We cooked it
// still takes things out of the pantry, and still marks the meal behind
// the scenes so the shopping list stops counting it.
// v20: the Upkeep count follows chores moved on the week.
// v19: Before your meals shows on Hearth only (Free sees a line on the next
// seven days instead, not here: Today stays calm).
// v18: Before your meals — today's jobs ahead of a meal (soak, defrost,
// marinate, buy fresh), from data/prepJobs.js. Says nothing when there are none.
// v17: a planned idea (data/mealIdeas.js) isn't counted in nutrition.
// v16 (46b): outside tea time (4pm–8pm), when there are jobs left, the
// Upkeep card leads the page, straight under the date. At tea time the
// next meal leads, as before.
// v15 (Phase 46): an Upkeep card under Things to buy: today's jobs and
// minutes on a gentle default (low energy, 20 minutes), one tap to Upkeep.
// v14: a planned meal opens its recipe with the plan entry (&e=), so you can
// say what you already have from the recipe itself.
// v13: Plan tomorrow follows your food week.
// v12: foods with no nutrition are filled in once a day, and Today says so.
// v11: nutrition reads only the planned meals' ingredients (data/plannedIngredients.js), and a library meal left with none is counted from its recipe and repaired.
// v10: calmer (persona re-trace 3). The next meal says how many portions in
// one line, with Change opening the portion choices in a sheet; drinks show
// the four you add most, the rest one tap away; "Nothing planned today"
// when nothing is.
// v9: today's links ask for this week by name, so the weekend look-ahead on Plan does not move them.
// v8: portions — the next meal says how many it makes, with − and + and
// "Double, freeze half"; Eaten and We cooked it take from the pantry once,
// between them (data/pantryTaken.js), and spare portions are offered to the freezer.
// v7: Drinks today — one tap per drink (data/drinks.js), counted in nutrition.
// v6: an Eaten tick on each of today's meals; nutrition eaten so far beside
// the day as planned; "Take them out" after cooking ticks the meal too.
// v5: Tomorrow — what is planned and what to take out of the freezer tonight;
// the next meal shows its photo when it has one.
// v4: leftovers — labelled, never taken from the pantry again, and the
// next meal offers "Plan leftovers" once the database can store them.
// v4: your own meals open the recipe page too (#/recipe?m=<id>).
// v3: "We cooked it" on the next meal takes what it used out of the pantry
// (Phase 22's depletion, which the new screens had not offered).
// v2: Use soon items open the item sheet (new one in, gone, details, ideas).
// Kitchen rebuild K7. Today, for the kitchen-only app.
//
// dashboard.js hands over to this when navConfig.KITCHEN_ONLY is on, and
// keeps its own full-app screen for when it is off. Two screens rather than
// one full of conditions: the parked dashboard stays exactly as tested.
//
// ---- What it answers, in order ----
// 1. What is next to eat?        The next planned meal by the clock.
// 2. What else is planned today? Every other meal, or "Nothing planned".
// 3. What does that add up to?   Nutrition for the day as planned.
// 4. What should I use up?       Up to three things near their date.
// 5. What do I need to buy?      One number and a way to the list.
//
// Nothing here is a verdict. An empty meal says "Nothing planned", never
// "missed"; a day over its reference intake shows the number, nothing more.

import { applyStandards } from '../data/upkeepRooms.js';
import { IDEA_NOTE } from '../data/mealIdeas.js';
import { el } from '../lib/dom.js';
import { todayIso } from '../lib/dates.js';
import { listPlan, servesFor, isLeftover, leftoversReady } from '../data/mealPlan.js';
import { mealDoor } from '../data/mealDoor.js';
import { getHousehold } from '../data/household.js';
import { portionsControl } from '../components/portionsControl.js';
import { wasTaken, planForEntry, takeForEntry, markTaken } from '../data/pantryTaken.js';
import { sparePortions, entryPortions, portionWords } from '../data/portions.js';
import { openSpareSheet } from '../components/spareSheet.js';
import { openLeftoverSheet } from '../components/leftoverSheet.js';
import { nextWeekStart, thisWeekStart } from '../lib/weeks.js';
import { listDrinks, drinkNutritionItems } from '../data/drinks.js';
import { everydayName } from '../lib/foodNames.js';
import { loadImages } from '../data/recipeImages.js';
import { recipePhoto } from '../components/recipePhoto.js';
import { groupByMeal, computeMacros } from '../data/meals.js';
import { ingredientsForEntries } from '../data/plannedIngredients.js';
import { dayNutrition } from '../data/nutrition.js';
import { listStock, useSoonFresh } from '../data/pantry.js';
import { describeDepletion } from '../data/restock.js';
import { openDetailSheet } from '../components/detailSheet.js';
import { showToast } from '../components/toast.js';
import { announce } from '../lib/a11y.js';
import { listItems as listShoppingItems } from '../data/shopping.js';
import { mealGlyph, mealIcon, MEAL_SLOTS } from '../components/mealGlyph.js';
import { FIRST_RUN_ACTION } from '../navConfig.js';
import { getState } from '../lib/store.js';
import { loadUpkeep, readDailyMinutes } from '../data/upkeep.js';
import { planToday } from '../lib/choreCoach.js';
import { todaysChoices, cookingHours } from '../components/upkeepParts.js';
import { setEaten } from '../data/eaten.js';
import { repairNutrition, unseenFixes } from '../data/nutritionRepair.js';
import { loadPrepJobs } from '../data/prepJobs.js';
import { loadHearth, isHearth } from '../data/hearth.js';
import { readMovesNow, movedForPlan } from '../data/upkeepMoves.js';
import { shortDay, addDays } from '../data/planLists.js';
import { prepList } from '../components/prepList.js';

const DAY_VALUES = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

/**
 * Which meal is "next" at this time of day. Fixed boundaries rather than a
 * setting: breakfast until half ten, lunch until half two, dinner after.
 * Snacks and drinks are never "next" — they are not what anyone means by
 * "what are we having?".
 */
export function nextSlotAt(date = new Date()) {
  const minutes = date.getHours() * 60 + date.getMinutes();
  if (minutes < 10 * 60 + 30) return 'breakfast';
  if (minutes < 14 * 60 + 30) return 'lunch';
  return 'dinner';
}

/**
 * The meal to feature: the slot for now if it has something planned, else
 * the next main meal later today that does. Null when nothing is left.
 */
export function pickNext(entries, now = new Date()) {
  const order = ['breakfast', 'lunch', 'dinner'];
  const from = order.indexOf(nextSlotAt(now));
  for (const slot of order.slice(from)) {
    const hit = entries.find((e) => e.slot === slot);
    if (hit) return hit;
  }
  return null;
}

function recipeHref(meal, entry = null) {
  // 17 Oct 2026: opened from the plan, the recipe knows which planned meal
  // it is (&e=) and offers "Got it" on each ingredient. Not for leftovers:
  // nothing is bought for those.
  const planned = entry && entry.id && !isLeftover(entry) ? `&e=${encodeURIComponent(entry.id)}` : '';
  if (meal && meal.library_ref) return `#/recipe?r=${encodeURIComponent(meal.library_ref)}${planned}`;
  if (meal && meal.id) return `#/recipe?m=${encodeURIComponent(meal.id)}${planned}`;
  return '#/meals';
}

export function render(mountEl) {
  const controller = new AbortController();
  let destroyed = false;

  const now = new Date();
  const today = todayIso();
  const dayValue = DAY_VALUES[now.getDay()];

  const header = el('header', { class: 'today-header' });
  header.appendChild(el('h1', {
    class: 'today-day',
    text: now.toLocaleDateString('en-GB', { weekday: 'long' })
  }));
  header.appendChild(el('p', {
    class: 'today-date',
    text: now.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })
  }));
  const gear = el('a', { class: 'today-settings', href: '#/settings', 'aria-label': 'Settings' });
  gear.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
  header.appendChild(gear);
  mountEl.appendChild(header);

  // First run, offered not forced (Phase 27).
  const settings = getState().settings || {};
  if (!settings.onboarded_at) {
    const offer = el('p', { class: 'today-offer' });
    offer.appendChild(el('a', { class: 'btn', href: `#/${FIRST_RUN_ACTION.path}`, text: FIRST_RUN_ACTION.label }));
    mountEl.appendChild(offer);
  }

  const nextWrap = el('div');
  mountEl.appendChild(nextWrap);

  // v18: what needs doing today for a meal still to come. Quiet when empty.
  const prepSection = el('section', { class: 'today-prep', 'aria-labelledby': 'today-prep-h' });
  prepSection.hidden = true;
  mountEl.appendChild(prepSection);
  Promise.all([loadHearth().catch(() => null), loadPrepJobs(today)]).then(([, res]) => {
    if (destroyed || !res.ok || !isHearth()) return;
    const now = res.data.filter((j) => j.iso === today);
    if (!now.length) return;
    prepSection.replaceChildren(
      el('h2', { id: 'today-prep-h', text: 'Before your meals' }),
      prepList(now, { todayIso: today, idPrefix: 'today-prep', headingLevel: 3 })
    );
    const dup = prepSection.querySelector('.prep-day');
    if (dup) dup.remove();
    prepSection.hidden = false;
  });

  // What could be cooked from what is here (3 Oct 2026).
  // Nutrition filled in by itself (4 Oct 2026, data/nutritionRepair.js):
  // said once, with a way to see and change what was done.
  const fixesNote = el('p', { class: 'today-fixes' });
  fixesNote.hidden = true; // v22: housekeeping is not Today's business; the note lives on Kitchen's nutrition fixes page.
  function paintFixesNote() {
    const n = unseenFixes();
    fixesNote.hidden = n === 0;
    if (!n) return;
    fixesNote.replaceChildren(el('a', { class: 'btn btn-block', href: '#/nutrition-fixes', text: `${n} food${n === 1 ? ' now has its' : 's now have their'} nutrition. See what was filled in` }));
  }
  paintFixesNote();


  const restSection = el('section', { class: 'today-section', 'aria-labelledby': 'today-rest-h' });
  const restHead = el('div', { class: 'today-section-head' });
  restHead.appendChild(el('h2', { id: 'today-rest-h', text: 'The rest of today' }));
  // Wave 2: Plan is the one planning screen; it opens on today.
  restHead.appendChild(el('a', { href: '#/plan-this-week', text: 'Change' }));
  restSection.appendChild(restHead);
  const restList = el('ul', { class: 'today-meals' });
  restSection.appendChild(restList);
  mountEl.appendChild(restSection);

  // Drinks today (4 Oct 2026): a tap per drink, nothing to plan.

  // Tomorrow (4 Oct 2026): what is planned, and anything to take out of
  // the freezer tonight. Seeing tomorrow's dinner the night before is when
  // there is still time to defrost it or buy the one missing thing.
  const tomorrowSection = el('section', { class: 'today-section', 'aria-labelledby': 'today-tomorrow-h' });
  tomorrowSection.hidden = true;
  tomorrowSection.appendChild(el('h2', { id: 'today-tomorrow-h', text: 'Tomorrow' }));
  const tomorrowBody = el('div', { class: 'today-tomorrow' });
  tomorrowSection.appendChild(tomorrowBody);
  mountEl.appendChild(tomorrowSection);

  const nutritionWrap = el('div');
  mountEl.appendChild(nutritionWrap);

  // v22: one row, only when fresh food is near its date (data/pantry.js useSoon).
  const soonSection = el('a', { class: 'today-shop today-soon-row', href: '#/pantry-use-soon' });
  soonSection.hidden = true;
  const soonCount = el('span', { class: 'today-shop-count' });
  const soonTitle = el('span', { class: 'today-shop-title', text: 'Use soon' });
  const soonHint = el('span', { class: 'today-shop-hint' });
  soonSection.append(soonCount, el('span', { class: 'today-shop-text' }, [soonTitle, soonHint]), el('span', { class: 'hub-chevron', 'aria-hidden': 'true', text: '›' }));
  mountEl.appendChild(soonSection);

  const shopLink = el('a', { class: 'today-shop', href: '#/shopping' });
  const shopCount = el('span', { class: 'today-shop-count', text: '…' });
  const shopText = el('span', { class: 'today-shop-text' });
  const shopTitle = el('span', { class: 'today-shop-title', text: 'Things to buy' });
  const shopHint = el('span', { class: 'today-shop-hint', text: 'Your shopping list' });
  shopText.append(shopTitle, shopHint);
  shopLink.append(shopCount, shopText, el('span', { class: 'hub-chevron', 'aria-hidden': 'true', text: '›' }));
  mountEl.appendChild(shopLink);

  // Upkeep (Phase 46): today's jobs, on whatever was chosen in Upkeep today
  // (low energy and 20 minutes until then). Held in memory, never stored.
  const upkeepLink = el('a', { class: 'today-shop today-upkeep', href: '#/upkeep' });
  const upkeepCount = el('span', { class: 'today-shop-count', text: '…' });
  const upkeepText = el('span', { class: 'today-shop-text' });
  const upkeepHint = el('span', { class: 'today-shop-hint', text: 'Jobs that fit today' });
  upkeepText.append(el('span', { class: 'today-shop-title', text: 'Upkeep' }), upkeepHint);
  upkeepLink.append(upkeepCount, upkeepText, el('span', { class: 'hub-chevron', 'aria-hidden': 'true', text: '›' }));
  mountEl.appendChild(upkeepLink);
  loadUpkeep().then((res) => {
    if (controller.signal.aborted) return;
    const jobs = res.data.jobs;
    if (!jobs.length) { upkeepCount.textContent = '+'; upkeepHint.textContent = 'Set up your home in a minute'; return; }
    const day = todayIso();
    const c = todaysChoices(day);
    if (c.off) { upkeepCount.textContent = '0'; upkeepHint.textContent = 'Today’s off. Nothing piles up'; return; }
    const plan = planToday(applyStandards(jobs), res.data.done, { todayIso: day, energy: c.energy || 'full', minutes: c.minutes ?? readDailyMinutes(), daily: readDailyMinutes(), gentle: c.gentle, moved: movedForPlan(readMovesNow(day), shortDay), coach: isHearth() });
    const left = plan.picked.filter((p) => !p.done);
    upkeepCount.textContent = String(left.length);
    if (left.length && !cookingHours(new Date())) {
      upkeepLink.classList.add('is-lead');
      nextWrap.before(upkeepLink);
    }
    upkeepHint.textContent = left.length
      ? `${left.length === 1 ? 'job' : 'jobs'} · ${left.reduce((s, p) => s + p.minutes, 0)} min`
      : (plan.picked.length ? 'That’s today done' : 'Nothing needs doing today');
  });


  // ---------------------------------------------------------------- data

  let weekEntries = [];
  let members = [];
  async function loadMeals() {
    const [plan, household] = await Promise.all([listPlan(), getHousehold().catch(() => null)]);
    if (destroyed) return;
    // Only the planned meals' ingredients, so no row limit can drop any;
    // tomorrow's (next week's Monday on a Sunday) come with them.
    const tomorrowPlan = now.getDay() === 0 ? await listPlan(nextWeekStart()) : { ok: true, data: [] };
    if (destroyed) return;
    const ingredients = await ingredientsForEntries([...(plan.ok ? plan.data || [] : []), ...(tomorrowPlan.ok ? tomorrowPlan.data || [] : [])]);
    if (destroyed) return;
    members = household && household.ok ? ((household.data && household.data.members) || []) : [];
    weekEntries = plan.ok ? (plan.data || []) : [];
    const entries = weekEntries.filter((e) => e.day_of_week === dayValue);
    const first = pickNext(entries, now);
    // The meal's main leads (a side added first is not "what's next").
    const door = first ? mealDoor(entries.filter((e) => e.slot === first.slot), todayIso(), first.slot) : null;
    const next = door && door.main ? door.main : first;
    paintNext(next, entries.length > 0, door);
    paintRest(entries, next);
    paintTomorrow(byMealFor(ingredients)).catch(() => {});

    todayEntries = entries;
    todayByMeal = byMealFor(ingredients);
    paintNutrition();
  }

  let todayEntries = [];
  let todayByMeal = new Map();

  // Nutrition: each planned meal's per-serving figures, one portion each.
  // Once anything is ticked as eaten, what has been eaten so far comes
  // first, then the day as planned.
  function paintNutrition() {
    // 30 Nov 2026: the day's totals are Hearth's. Free's Today stays calm:
    // no panel and no advert in its place. Each recipe still shows its own.
    if (!isHearth()) { nutritionWrap.replaceChildren(); return; }
    const entries = todayEntries;
    const itemFor = (entry) => {
      const meal = entry.meals || {};
      const rows = todayByMeal.get(entry.meal_id) || [];
      // An idea is a name and a few things to buy, not a portion: not counted.
      if (rows.length === 0 || meal.method_note === IDEA_NOTE) return null;
      const m = computeMacros(rows, { serves: meal.default_serves || 1 });
      return { perServing: m.perServing, complete: m.complete };
    };
    // Drinks are had, not planned, so they count in both.
    const drinks = listDrinks(thisWeekStart(), dayValue);
    const drinkItems = drinkNutritionItems(drinks);
    const drinkNote = drinks.length ? ` Includes ${drinks.length} drink${drinks.length === 1 ? '' : 's'}.` : '';
    const items = entries.map(itemFor).filter(Boolean).concat(drinkItems);
    nutritionWrap.replaceChildren();
    if (items.length > 0) {
      const day = dayNutrition(items);
      const skipped = entries.length - (items.length - drinkItems.length);
      let note = 'An estimate for what is planned, one portion of each, against UK adult reference intakes.';
      note += drinkNote;
      if (skipped > 0) note += ` ${skipped} planned meal${skipped === 1 ? ' has' : 's have'} no ingredients yet, so ${skipped === 1 ? 'it is' : 'they are'} not counted.`;
      // v22: one row, not five bars: the figures are a tap away on the grid.
      void note;
      const kcal = Math.round(day.totals.calories || 0);
      nutritionWrap.appendChild(el('a', { class: 'today-shop today-nutrition-row', href: '#/plan-this-week?week=this' }, [
        el('span', { class: 'today-shop-count', text: kcal ? kcal.toLocaleString('en-GB') : '–' }),
        el('span', { class: 'today-shop-text' }, [
          el('span', { class: 'today-shop-title', text: 'kcal planned today' }),
          el('span', { class: 'today-shop-hint', text: 'Carbs, fat, protein and fibre' })
        ]),
        el('span', { class: 'hub-chevron', 'aria-hidden': 'true', text: '›' })
      ]));
    }
  }

  loadHearth().then(() => { if (!destroyed) paintNutrition(); }).catch(() => {});

  function byMealFor(ingredients) {
    return ingredients && ingredients.ok ? groupByMeal(ingredients.data) : new Map();
  }

  async function paintTomorrow(byMeal) {
    const tomorrowIndex = (now.getDay() + 1) % 7;
    const tomorrowValue = DAY_VALUES[tomorrowIndex];
    // Sunday's tomorrow is next week's Monday.
    let entries = weekEntries;
    if (now.getDay() === 0) {
      const next = await listPlan(nextWeekStart());
      if (destroyed) return;
      entries = next.ok ? next.data || [] : [];
    }
    // Which Plan page tomorrow is on depends on YOUR food week (lib/foodWeek.js).
    // Wave 2: Plan shows the next seven days from today, so tomorrow is always on it.
    // v25 (friction trace N5): "Plan tomorrow" opens tomorrow's dinner, ready to choose.
    const planHref = `#/plan-plate?d=${addDays(todayIso(), 1)}&s=dinner&pick=1`;
    const planned = entries.filter((e) => e.day_of_week === tomorrowValue);
    tomorrowBody.replaceChildren();
    tomorrowSection.hidden = false;
    if (planned.length === 0) {
      const p = el('p', { class: 'field-hint' });
      p.appendChild(document.createTextNode('Nothing planned yet. '));
      p.appendChild(el('a', { href: planHref, text: 'Plan tomorrow’s dinner' }));
      tomorrowBody.appendChild(p);
      return;
    }
    const ul = el('ul', { class: 'today-tomorrow-list' });
    for (const slot of MEAL_SLOTS) {
      const here = planned.filter((e) => e.slot === slot.value);
      if (!here.length) continue;
      const li = el('li');
      li.appendChild(el('span', { class: 'today-meal-slot', text: `${slot.label}: ` }));
      here.forEach((entry, i) => {
        if (i) li.appendChild(document.createTextNode(', '));
        li.appendChild(el('a', { href: recipeHref(entry.meals, entry), text: `${(entry.meals && entry.meals.name) || 'Planned'}${isLeftover(entry) ? ' (leftovers)' : ''}` }));
      });
      ul.appendChild(li);
    }
    tomorrowBody.appendChild(ul);

    // Anything tomorrow's cooking needs that lives in the freezer.
    const stock = await listStock();
    if (destroyed || !stock.ok) return;
    const frozen = new Map();
    for (const row of stock.data || []) {
      if (/freez/i.test(String(row.default_location || ''))) frozen.set(row.food_id, row);
    }
    const toDefrost = new Set();
    for (const entry of planned) {
      if (isLeftover(entry)) continue;
      for (const ing of byMeal.get(entry.meal_id) || []) {
        if (frozen.has(ing.food_id)) toDefrost.add((ing.foods && ing.foods.name) || 'Something');
      }
    }
    if (toDefrost.size) {
      tomorrowBody.appendChild(el('p', { class: 'today-defrost', text: `Take out of the freezer tonight: ${[...toDefrost].map((n) => everydayName(n).toLowerCase()).join(', ')}.` }));
    }
  }

  /** "Making 4 portions" and a Change button that opens the choices. */
  function portionsLine(entry) {
    const row = el('div', { class: 'today-portions' });
    const words = el('span', { class: 'today-portions-words' });
    const paint = () => { words.textContent = `Making ${portionWords(entryPortions(entry, members))}`; };
    paint();
    const change = el('button', { type: 'button', class: 'btn btn-small today-portions-change', text: 'Change', 'aria-haspopup': 'dialog' });
    change.setAttribute('aria-label', `Change portions of ${(entry.meals && entry.meals.name) || 'this meal'}`);
    change.addEventListener('click', () => openDetailSheet({
      title: 'Portions',
      subtitle: (entry.meals && entry.meals.name) || '',
      returnFocusTo: change,
      build(body, api) {
        body.appendChild(portionsControl(entry, { members, signal: controller.signal, onChange: () => paint() }));
        const done = el('button', { type: 'button', class: 'btn btn-primary btn-block', text: 'Done' });
        done.addEventListener('click', () => api.close());
        body.appendChild(done);
      },
      onClose: () => { paint(); paintNutrition(); }
    }), { signal: controller.signal });
    row.append(words, change);
    return row;
  }

  function paintNext(entry, anyToday = true, door = null) {
    nextWrap.replaceChildren();
    if (!entry) {
      const empty = el('section', { class: 'today-next today-next-empty', 'aria-labelledby': 'today-next-h' });
      empty.appendChild(el('h2', { id: 'today-next-h', text: anyToday ? 'Nothing else planned today' : 'Nothing planned today' }));
      // v24 (13 Dec trace: a new user opened to "Nothing planned today"
      // and no way to start): one tap to a planned week on Hearth, or to
      // tonight's dinner on Free.
      if (!anyToday && isHearth()) {
        empty.appendChild(el('p', { class: 'field-hint', text: 'Ideas for every open dinner this week, from your meals and the library. You choose which to keep.' }));
        empty.appendChild(el('a', { class: 'btn btn-primary', href: '#/plan-this-week?fill=1', text: 'Fill this week’s dinners' }));
      } else if (!anyToday) {
        empty.appendChild(el('a', { class: 'btn btn-primary', href: `#/plan-plate?d=${todayIso()}&s=dinner&pick=1`, text: 'Choose tonight’s dinner' }));
      } else {
        empty.appendChild(el('a', { class: 'btn btn-primary', href: '#/plan-this-week', text: 'Plan a meal' }));
      }
      nextWrap.appendChild(empty);
      return;
    }
    const meal = entry.meals || {};
    const label = (MEAL_SLOTS.find((s) => s.value === entry.slot) || {}).label || 'Next';
    const card = el('section', { class: `today-next meal-${entry.slot}`, 'aria-labelledby': 'today-next-h' });
    const when = el('p', { class: 'today-next-when' });
    when.appendChild(mealIcon(entry.slot, 20));
    when.appendChild(document.createTextNode(` ${label} is next`));
    card.appendChild(when);
    card.appendChild(el('h2', { id: 'today-next-h', class: 'today-next-name', text: meal.name || 'Planned' }));
    const withs = weekEntries.filter((e) => e.day_of_week === entry.day_of_week && e.slot === entry.slot && e !== entry && e.meals && e.meals.name)
      .map((e) => e.meals.name.toLowerCase());
    if (withs.length) card.appendChild(el('p', { class: 'today-next-with', text: `With ${withs.join(', ')}` }));
    // The photo, once library recipes have one (4 Oct 2026).
    if (meal.library_ref) {
      loadImages().then((images) => {
        const image = images.get(meal.library_ref);
        if (!image || destroyed) return;
        const photo = recipePhoto({ default_slot: entry.slot }, image, 'hero');
        photo.classList.add('today-next-photo');
        card.insertBefore(photo, card.children[1]);
      }).catch(() => {});
    }
    const facts = el('ul', { class: 'today-next-facts' });
    if (isLeftover(entry)) facts.appendChild(el('li', { text: `Leftovers, ${servesFor(entry)}` }));
    for (const tag of meal.dietary_tags || []) facts.appendChild(el('li', { text: tag.replace(/_/g, ' ') }));
    card.appendChild(facts);
    // v10: one line and a Change button, not nine controls on the card.
    if (!isLeftover(entry)) card.appendChild(portionsLine(entry));
    const buttons = el('div', { class: 'today-next-buttons' });
    buttons.appendChild(el('a', { class: 'btn today-next-open', href: (door && door.href) || recipeHref(meal, entry), text: (door && door.text) || 'Open the recipe' }));
    const cooked = el('button', { type: 'button', class: 'btn today-next-cooked', text: 'We cooked it', 'aria-haspopup': 'dialog' });
    cooked.addEventListener('click', () => offerDepletion(entry, cooked), { signal: controller.signal });
    if (!isLeftover(entry)) buttons.appendChild(cooked);
    if (leftoversReady() && !isLeftover(entry)) {
      const lo = el('button', { type: 'button', class: 'btn today-next-leftovers', text: 'Plan leftovers', 'aria-haspopup': 'dialog' });
      lo.addEventListener('click', () => openLeftoverSheet({
        entry, entries: weekEntries, weekStart: entry.week_start, returnFocusTo: lo,
        onAdded: () => { if (!destroyed) loadMeals(); }
      }), { signal: controller.signal });
      buttons.appendChild(lo);
    }
    card.appendChild(buttons);
    nextWrap.appendChild(card);
  }

  /**
   * Cooking is the one moment the app knows what left the cupboard. Offer to
   * take it out, show exactly what will change, and never do it silently.
   */
  async function offerDepletion(entry, returnFocusTo) {
    const meal = entry.meals || {};
    if (wasTaken(entry.id)) {
      const words = `${meal.name || 'It'} has already come out of the pantry.`;
      showToast(words);
      announce(words);
      return;
    }
    const plan = await planForEntry(entry, members);
    if (destroyed) return;
    if (!plan.ok) { showToast('The pantry could not be read. Try again.'); return; }
    const changes = plan.data;
    const afterwards = async () => {
      await setEaten(entry, true);
      if (destroyed) return;
      const box = nextWrap.querySelector('.eaten-tick input');
      if (box) box.checked = true;
      paintNutrition();
      loadUseSoon();
      const spare = sparePortions(entry, members);
      if (spare > 0) openSpareSheet({ entry, spare, entries: weekEntries, returnFocusTo, onLeftovers: () => { if (!destroyed) loadMeals(); } });
    };
    if (changes.length === 0) {
      markTaken(entry);
      const words = `Enjoy ${meal.name || 'it'}. Nothing it uses is tracked in the pantry.`;
      showToast(words);
      announce(words);
      await afterwards();
      return;
    }
    openDetailSheet({
      title: 'We cooked it',
      subtitle: describeDepletion(changes),
      returnFocusTo,
      build(body, api) {
        const list = el('ul', { class: 'cooked-changes' });
        for (const c of changes) {
          const name = (c.food && c.food.name) || 'Something';
          const text = c.toLevel !== undefined
            ? `${name}: plenty to low`
            : `${name}: ${c.before} to ${c.after} ${c.unit}`;
          list.appendChild(el('li', { text }));
        }
        body.appendChild(list);
        const row = el('div', { class: 'item-sheet-buttons' });
        const yes = el('button', { type: 'button', class: 'btn btn-primary', text: 'Take them out' });
        const no = el('button', { type: 'button', class: 'btn', text: 'Not this time' });
        yes.addEventListener('click', async () => {
          yes.disabled = true;
          const done = await takeForEntry(entry, changes);
          if (!done.ok) { yes.disabled = false; showToast('That did not save. Try again.'); return; }
          api.close();
          const words = `Pantry updated: ${done.applied} thing${done.applied === 1 ? '' : 's'}.`;
          showToast(words);
          announce(words);
          await afterwards();
        });
        no.addEventListener('click', () => api.close());
        row.append(yes, no);
        body.appendChild(row);
      }
    });
  }

  function paintRest(entries, next) {
    restList.replaceChildren();
    for (const slot of MEAL_SLOTS) {
      // v25: the featured meal's sides are on its card, so its whole slot is covered.
      const here = entries.filter((e) => e.slot === slot.value && !(next && e.slot === next.slot));
      // The featured meal is already above; its slot is listed only if it
      // holds something else too.
      if (next && slot.value === next.slot && here.length === 0) continue;
      // Drinks have no slot in the database until migration 026. Not
      // shown until they can hold anything, rather than as a row that can
      // only ever say "nothing".
      if (slot.value === 'drink' && !entries.some((e) => e.slot === 'drink')) continue;
      const li = el('li', { class: 'today-meal' });
      li.appendChild(mealGlyph(slot.value, 20));
      const text = el('span', { class: 'today-meal-text' });
      text.appendChild(el('span', { class: 'today-meal-slot', text: slot.label }));
      if (here.length === 0) {
        text.appendChild(el('span', { class: 'today-meal-none', text: 'Nothing planned' }));
      } else {
        const names = el('span', { class: 'today-meal-names' });
        for (const entry of here) {
          const one = el('span', { class: 'today-meal-entry' });
          one.appendChild(el('a', { href: recipeHref(entry.meals, entry), text: `${(entry.meals && entry.meals.name) || 'Planned'}${isLeftover(entry) ? ' (leftovers)' : ''}` }));
          names.appendChild(one);
        }
        text.appendChild(names);
      }
      li.appendChild(text);
      restList.appendChild(li);
    }
  }

  async function loadUseSoon() {
    const result = await listStock();
    if (destroyed || !result.ok) return;
    const stock = result.data || [];
    const soon = useSoonFresh(stock, today);
    if (soon.length === 0) { soonSection.hidden = true; return; }
    const names = soon.slice(0, 3).map(({ row }) => everydayName((row.foods && row.foods.name) || 'something'));
    soonCount.textContent = String(soon.length);
    soonTitle.textContent = 'Use soon';
    soonHint.textContent = names.join(', ') + (soon.length > 3 ? ` and ${soon.length - 3} more` : '');
    soonSection.hidden = false;
  }

  async function loadShopping() {
    const result = await listShoppingItems();
    if (destroyed) return;
    if (!result.ok) { shopCount.textContent = '–'; shopHint.textContent = 'Could not load the list'; return; }
    const outstanding = (result.data || []).filter((item) => item.status === 'needed').length;
    shopCount.textContent = String(outstanding);
    shopTitle.textContent = outstanding === 1 ? 'Thing to buy' : 'Things to buy';
    shopHint.textContent = outstanding === 0 ? 'The list is clear' : 'Open the shopping list';
  }

  Promise.allSettled([loadMeals(), loadUseSoon(), loadShopping()]).then((results) => {
    for (const r of results) if (r.status === 'rejected') console.error('A Today section failed:', r.reason);
  });

  // Once a day, after Today has drawn: fill in foods with no nutrition, and
  // redraw the figures if anything changed.
  setTimeout(() => {
    if (destroyed) return;
    repairNutrition().then((result) => {
      if (destroyed || !result || !result.fixed || !result.fixed.length) return;
      paintFixesNote();
      loadMeals();
    }).catch((error) => console.error('Nutrition pass failed:', error));
  }, 2500);

  return () => {
    destroyed = true;
    controller.abort();
  };
}
