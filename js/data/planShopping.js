// js/data/planShopping.js — 4 Dec 2026 v7
// v7: meals on a list with shopping days are left to those days.
// v6: a vague word's chosen kinds (Shop's smart choice) are applied.
// v5: what you said about each planned meal (data/plannedHave.js) is applied.
// v4: 'this' and 'next' mean your food week.
// v3: ingredients for the planned meals only, repairing empty library meals first.
// v2: this week and next use the list's window (data/listWindow.js).
//
// Turning a week's plan into a shopping list.
//
// ---- Why this is its own module ----
// This was written inline in shopping.js, where the "Build from the plan"
// button lives. Next week now needs the same thing from a different screen,
// and the one thing that must not happen is two copies of it: the shortfall
// maths is the app's central automation — plan, minus pantry, equals list —
// and two versions that drift would produce two different answers to the
// same question depending on which button you pressed.
//
// ---- What it does NOT do ----
// It does not decide anything. Counting what will be destroyed, asking, and
// telling the person what happened all stay in the view, because those are
// conversations and this is arithmetic.

import { listPlan } from './mealPlan.js';
import { planForList } from './listWindow.js';
import { thisWeekStart, nextWeekStart } from '../lib/weeks.js';
import { ingredientsForEntries } from './plannedIngredients.js';
import { listStock } from './pantry.js';
import { listFoods } from './foods.js';
import { getHousehold } from './household.js';
import { replaceGeneratedItems } from './shopping.js';
import { computeShortfall } from '../lib/shortfall.js';
import { readOverrides } from './plannedHave.js';
import { todayIso } from '../lib/dates.js';
import { applyChoices, readChoices } from '../lib/smartChoice.js';
import { eventEntryIdsNow } from './eventShopping.js';

/**
 * Reads everything a build needs for one week.
 *
 * @param {string} weekStart Monday, ISO. Required — a default here would be
 *   the quiet kind of bug this whole change exists to prevent: next week's
 *   button silently building this week's list.
 */
export async function gatherForWeek(weekStart) {
  // 4 Oct 2026: this week or next means the list's window (data/listWindow.js):
  // meals still to come, with next week included when it is the one asked for.
  // v3: 'this' and 'next' mean your food week (lib/foodWeek.js), from the
  // board; a calendar Monday still works for the full app's plan.
  const next = weekStart === 'next' || weekStart === nextWeekStart();
  const windowed = next || weekStart === 'this' || weekStart === thisWeekStart();
  const [plan, pantry, foodList] = await Promise.all([
    windowed ? planForList({ includeNext: next }) : listPlan(weekStart),
    listStock(), listFoods()
  ]);
  // v7: meals on a list with shopping days are bought on those days
  // (data/eventShopping.js), so the everyday list leaves them out.
  if (plan.ok) {
    const events = eventEntryIdsNow();
    if (events.size) plan.data = (plan.data || []).filter((e) => !events.has(e.id));
  }
  const ingredients = plan.ok ? await ingredientsForEntries(plan.data || [], { awaitRepair: true }) : { ok: false };

  // A failed household read is not fatal. An empty member list falls back to
  // each meal's own default_serves, which is the behaviour from before
  // portions existed — a smaller list, never a wrong one.
  const household = await getHousehold();

  if (!plan.ok || !ingredients.ok || !pantry.ok || !foodList.ok) {
    return {
      ok: false,
      error: plan.error || ingredients.error || pantry.error || foodList.error
    };
  }

  const { items, skipped } = computeShortfall({
    plan: plan.data,
    ingredients: ingredients.data,
    pantry: pantry.data,
    foods: foodList.data,
    todayISO: todayIso(),
    householdMembers: household.ok ? household.data.members : [],
    overrides: readOverrides()
  });

  // v6: kinds you chose on Shop for a vague word (lib/smartChoice.js).
  const chosen = applyChoices(items, readChoices(), foodList.data || []);
  return { ok: true, data: { items: chosen, skipped, planned: plan.data.length } };
}

/**
 * Builds one week's plan into the shopping list, replacing whatever the
 * last build produced. Staples, holiday items and anything you added by
 * hand are untouched — that is `replaceGeneratedItems`' contract, not
 * something this function decides.
 *
 * Returns `{ ok, data: { items, skipped } }` so the caller can say what
 * happened. On a partial failure it reports which stage, because "the old
 * list was cleared but the new one failed" needs different words from
 * "nothing was changed".
 */
export async function buildWeekIntoList(weekStart) {
  const gathered = await gatherForWeek(weekStart);
  if (!gathered.ok) return gathered;

  const { items, skipped } = gathered.data;
  const written = await replaceGeneratedItems(items);
  if (!written.ok) return { ok: false, error: written.error, stage: written.stage };

  return { ok: true, data: { items, skipped } };
}
