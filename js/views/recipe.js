// js/views/recipe.js — 14 Dec 2026 v34
// v34 (friction trace N7): step words from lib/stepWords.js, shared with the
//     timeline. Opened from a plan, the page says how many it's for (N3):
//     "For 4 people" by the ingredients, and the Serves chip is the recipe's own.
// v33 (friction trace N4): back goes where you came from (lib/cameFrom.js):
//     "‹ Sunday dinner" back to the plate, "‹ Today", "‹ Kitchen". The old
//     answers stay for anywhere else (the library keeps your search).
// v32: Make it a meal — sides that go with a main (a carb and a vegetable ticked)
//     and a drink to match; Add to plan puts the main and its ticked sides on
//     the day together, and What you have counts the whole meal.
// v31: Free chooses its ten: "Show the method" (n left), planning claims one.
// v30: Make it — cook one day, eat the same day, later, or not as a meal (To make).
// v29: back to your library search, branch and place, not the beginning.
// v28 (persona trace, 12 Dec 2026): Add to plan uses the shared day sheet, with
// "Not on a day yet" first;
// so the days offered are the Plan's own: today onwards, by name and date.
// "This week, Wednesday" had meant a calendar week from Monday, so on a
// Friday it saved to a Wednesday already past and the meal vanished. Free
// plans a library recipe from here as it already could from the Plan (only
// the method is Hearth's). A part of a dish leads with "Plan the whole meal".
// v27 (Graeme, 10 Dec 2026): cost reads £ / ££ / £££ with its words, and a
// library recipe says how hard it is (Kids can help, Steady, Tricky). On
// Free, a library recipe outside this month's ten shows its ingredients but
// not its method: "Upgrade to Hearth for method (opens website)".
// v26: Add to a list moved to components/addToListSheet.js, which opens with
// "Ideas for" Breakfast, Lunch, Dinner, Snacks.
// v25: + My menu on a library starter, main or pudding: the course goes into a
// menu of yours with its drinks (components/addToMenuSheet.js); from a ready-made
// menu (?menu=occasion:slug) it brings that menu's drinks.
// v24: a part of a dish (parts.json) links to its dish under the title.
// v23: the full-detail standard (RECIPE_STEP_STYLE.md v2) — prep, cook and
// total at the top, What you need, how each ingredient is cut, the method in
// its stages with Simple / Full, and How to … for a technique.
// v22: Add to a list offers meal lists only, not things lists.
// v21: Add to a list, beside Add to plan (Lists, revision 35): a recipe goes
// into a list now and onto a day later.
// v20: an ingredient the recipe gave no amount for ("raita, to serve",
// "small bunch coriander") is stored as 1 item; it now reads "As needed"
// instead of scaling to a bare "¼". Graeme, 29 Nov 2026: "1/4 of what?"
// v19: Free plans this month's ten library recipes; others show the Hearth card (Phase 36a).
// v18: an imported recipe credits where it came from, linking to the original
// (meals.source and source_url, Phase 33).
// v17: opened from the plan (&e=<plan entry id>), each ingredient says
// whether it is on the shopping list, with "Got it" and "Have some" right
// there (data/plannedHave.js). Graeme, 15 Oct 2026: "I don't want to have
// to remember one or two of them, go to the shopping list, add or remove
// them, then come back."
// v16: Make these count — find nutrition for any ingredient that could not be counted.
// v15: oven temperatures read with fan and gas (lib/oven.js).
// v14: counted ingredients name themselves ("2 | Anchovy fillets").
// v13: servings start at your household's size.
// v12: Make it vegetarian / vegan (data/dietSwitch.js), as radio buttons.
// v11: a photo at the top when the recipe has one.
// v10: recipes kept on this phone (#/recipe?l=<id>): cook, change, delete, and
// Add to plan puts them in your meals first. Library recipes offer Make your own version.
// v9: a meal added from the library keeps the library's swaps and course.
// v8: starters and puddings say so.
// v7: spoon-sized amounts of liquid read as tsp/tbsp.
// v6: Change this recipe opens the recipe editor (#/recipe-edit?m=<id>);
// your own recipe's swaps are listed under its ingredients.
// v5: your own meals get this page too (#/recipe?m=<meal id>): the same
// what-you-have, nutrition, scaling, cook mode and Add to plan. Until now a
// meal you wrote yourself opened the old Meals screen — the last dead end.
// v4: Start cooking — the existing cook mode (one step at a time, screen kept
// awake, timers, progress kept) for library recipes, at the servings chosen.
// v3: Add to plan (day and meal, straight from here), what you have of it,
// and the missing ingredients onto the list in one tap. The two dead ends
// were: add to meals, then go to the plan; see what is missing, then go to Shop.
// v2: nutrition bars moved to components/nutritionBars.js (shared with Today).
// Kitchen rebuild, K5. One recipe on its own page.
//
// ---- Why a page and not the sheet ----
// The library already had a detail sheet (views/meals/libraryDetail.js) and
// it stays for the Meals page. But a recipe is something you cook FROM, with
// the phone propped against the kettle: it needs room for the method, a
// servings control that rescales the ingredients, a back button that works,
// and a URL you can return to mid-cook. A sheet gives none of those.
//
// ---- Which recipe ----
// #/recipe?r=<library slug>. The router matches the path before the "?",
// so no router change was needed, and the slug in the URL means the system
// back button, a refresh and a bookmark all land on the same recipe.
//
// ---- Nutrition ----
// From data/nutrition.js, which feeds computeMacros. Per serving does NOT
// change with the servings stepper: cooking for six makes six portions of
// the same size. Only the ingredient amounts scale.

import { cameFrom } from '../lib/cameFrom.js';
import { el } from '../lib/dom.js';
import { toSpoons } from '../lib/units.js';
import { courseOf, courseLabel } from '../data/courses.js';
import { everydayName, countedName } from '../lib/foodNames.js';
import { loadAllRecipes, existingLibraryRefs, addLibraryRecipe, addMissingToList, useRewrittenMethod } from '../data/recipeLibrary.js';
import { loadHearth, libraryOpen, libraryLeft, claimLibrary, isHearth, FREE_LIMITS } from '../data/hearth.js';
import { loadTags, KNIFE_WORDS } from '../data/recipeTags.js';
import { methodUpgradeButton } from '../data/upgradeLink.js';
import { showHearthCard } from '../components/hearthCard.js';
import { listStock } from '../data/pantry.js';
import { haveNames, coverage } from '../data/recipeCoverage.js';
import { addPlanEntry, DAYS, SLOTS, servingsForEntry } from '../data/mealPlan.js';
import { openDaySheet } from '../components/daySheet.js';
import { planKeys, longDay, addToPool, dayChoices } from '../data/planLists.js';
import { addToMake } from '../data/toMake.js';
import { getHousehold } from '../data/household.js';
import { thisWeekStart, nextWeekStart } from '../lib/weeks.js';
import { requestListSync } from '../data/listSync.js';
import { openDetailSheet } from '../components/detailSheet.js';
import { announce } from '../lib/a11y.js';
import { openCookMode } from '../components/cookMode.js';
import { referenceBySlug } from '../data/foodReference.js';
import { recipeNutrition } from '../data/nutrition.js';
import { nutritionBars } from '../components/nutritionBars.js';
import { describeRecipeTime } from '../lib/recipeTime.js';
import { describeEquipment } from '../lib/recipeEquipment.js';
import { timeFacts, isFullDetail, authoredEquipment, prepWords, stepParts, groupSteps, readDetailLevel, writeDetailLevel, loadTechniques } from '../lib/recipeDetail.js';
import { getRecipeNote, setFavourite } from '../data/recipeNotes.js';
import { listMeals, listIngredients, updateIngredient, setFavourite as setMealFavourite } from '../data/meals.js';
import { lookup as lookupReference } from '../data/foodReference.js';
import { cleanFoodName } from '../data/nutritionRepair.js';
import { listSteps, slugifyFoodName, resolveTokens } from '../data/mealSteps.js';
import { showToast } from '../components/toast.js';
import { localIdFromHash, getLocal, linkLocal, deleteLocal } from '../data/localRecipes.js';
import { buildNameIndex, draftToRecipe, saveDraft, measuredOnly } from '../data/ownRecipe.js';
import { listFoods } from '../data/foods.js';
import { openAddToMenu, loadCourseForRecipe } from '../components/addToMenuSheet.js';
import { confirmDialog } from '../components/confirmDialog.js';
import { loadImages } from '../data/recipeImages.js';
import { DIETS, dietsFor, switchRecipe, dietFromHash } from '../data/dietSwitch.js';
import { recipePhoto } from '../components/recipePhoto.js';
import { cookingName, stepWords } from '../lib/stepWords.js';
import { openNutritionFinder } from '../components/nutritionFinder.js';
import { getPlanEntry, isLeftover } from '../data/mealPlan.js';
import { ingredientsForEntries } from '../data/plannedIngredients.js';
import { overridesFor, setOverride } from '../data/plannedHave.js';
import { computeShortfall } from '../lib/shortfall.js';
import { todayIso } from '../lib/dates.js';
import { onListSync, describeListSync } from '../data/listSync.js';
import { openAddToList } from '../components/addToListSheet.js';
import { recipeMeal, sideWords } from '../components/recipeMeal.js';
import { loadAllMenuDocs } from '../data/myMenus.js';

const SLOT_WORDS = {
  breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack', drink: 'Drink'
};
const COST_WORDS = { budget: '£ Budget', everyday: '££ Moderate cost', special: '£££ More expensive' };
const FRACTIONS = { 0.25: '¼', 0.5: '½', 0.75: '¾' };
const MAX_SERVES = 12;

/** The planned meal's id from #/recipe?…&e=..., or ''. */
export function entryIdFromHash(hash) {
  const match = String(hash || '').match(/[?&]e=([0-9a-z-]+)/i);
  return match ? match[1] : '';
}

/**
 * One planned meal's ingredients against the pantry and what you said,
 * as { [foodId]: list items } — the same arithmetic the shopping list
 * runs (lib/shortfall.js), for this meal alone. Pure.
 */
export function plannedStatus({ entry, rows = [], pantry = [], foods = [], members = [], overrides = {}, todayISO }) {
  const { items } = computeShortfall({
    plan: [entry], ingredients: rows, pantry, foods, todayISO,
    householdMembers: members, overrides: { [entry.id]: overrides }
  });
  const byFood = new Map();
  for (const item of items) {
    if (!byFood.has(item.food.id)) byFood.set(item.food.id, []);
    byFood.get(item.food.id).push(item);
  }
  return byFood;
}

/** What one ingredient's line says about the shopping list. Pure. */
export function plannedWords(items = [], override = null, amountWords = (n, u) => `${n} ${u}`) {
  const qty = items.map((i) => amountWords(i.shortfall, i.unit)).join(' and ');
  if (items.length) {
    if (override && override.mode === 'buy') return `On the list: ${qty}. You asked for it.`;
    if (override && override.mode === 'have') return `On the list: ${qty}. You have ${amountWords(override.amount, override.unit)}.`;
    const first = items[0];
    if (!first.comparable) return `On the list: ${qty}. The pantry amount was never recorded.`;
    if (first.have > 0) return `On the list: ${qty}. ${amountWords(first.have, first.unit)} in the pantry.`;
    return `On the list: ${qty}.`;
  }
  if (override && override.mode === 'have') {
    return override.amount == null ? 'You have it. Not on the list.' : 'You have enough. Not on the list.';
  }
  return 'In the pantry. Not on the list.';
}

/** The slug from #/recipe?r=..., or ''. */
/** Your own meal's id from #/recipe?m=..., or ''. */
export function mealIdFromHash(hash) {
  const match = String(hash || '').match(/[?&]m=([0-9a-z-]+)/i);
  return match ? match[1] : '';
}

/**
 * One of your own meals in the library recipe's shape, so every part of
 * this page works on it unchanged. Its foods stand in for the reference
 * file: each ingredient's `ref` is its food's slug, mapped to the food.
 */
export function ownMealAsRecipe(meal, ingredientRows = [], stepRows = []) {
  const refMap = new Map();
  const ingredients = [];
  const swaps = [];
  const chosenIn = new Map();
  for (const row of ingredientRows) {
    if (row.option_group != null && row.is_selected !== false) chosenIn.set(row.option_group, (row.foods || {}).name);
  }
  for (const row of ingredientRows) {
    if (row.option_group != null && row.is_selected === false) {
      // A swap: shown under the ingredients, not counted or shopped for.
      swaps.push({ instead: chosenIn.get(row.option_group) || row.option_group, text: row.option_label || (row.foods || {}).name || '' });
      continue;
    }
    const food = row.foods || {};
    const ref = slugifyFoodName(food.name) || `food-${row.food_id}`;
    refMap.set(ref, food);
    ingredients.push({ ref, name: food.name, quantity: row.quantity_g, unit: row.unit || 'g', rowId: row.id, unmeasured: isUnmeasured(row), prep: row.prep || null });
  }
  const recipe = {
    slug: null,
    name: meal.name,
    default_serves: meal.default_serves || 1,
    default_slot: meal.default_slot || meal.meal_type || null,
    course: meal.course || null,
    cuisine: meal.cuisine || null,
    budget_tier: meal.budget_tier || null,
    dietary_tags: meal.dietary_tags || [],
    method_note: meal.method_note || null,
    prep_minutes: meal.prep_minutes || null,
    cook_minutes: meal.cook_minutes || null,
    ingredients,
    swaps,
    steps: stepRows.map((st) => ({
      instruction: st.instruction, note: st.note, duration_min: st.duration_min,
      step_group: st.step_group, while_waiting: st.while_waiting,
      about_min: st.about_min, how: st.how, look_for: st.look_for, technique: st.technique
    }))
  };
  return { recipe, refMap };
}

/**
 * Ingredients the nutrition could not count, one per food (4 Oct 2026):
 * no figures at all, or counted in items or millilitres with no weight.
 */
export function uncountedFoods(recipe, refMap) {
  const out = [];
  const seen = new Set();
  for (const ing of (recipe && recipe.ingredients) || []) {
    if (!(Number(ing.quantity) > 0)) continue;
    const food = refMap.get(ing.ref) || { name: ing.name || ing.ref };
    const noFigures = food.calories_per_100g === null || food.calories_per_100g === undefined;
    const noWeight = (ing.unit === 'item' && !(Number(food.grams_per_item) > 0))
      || (ing.unit === 'ml' && !(Number(food.grams_per_ml) > 0));
    if (!noFigures && !noWeight) continue;
    const key = food.id || food.name;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ food, unit: ing.unit });
  }
  return out;
}

/**
 * Own-recipe amounts well under a typical portion for the people it serves
 * (4 Oct 2026: "Fish and chips" had 200 g of fish for four). Only foods the
 * reference knows a usual portion for are checked; nothing is changed here.
 */
export async function checkAmounts(recipe, refMap) {
  const serves = Number(recipe && recipe.default_serves) || 1;
  const out = [];
  for (const ing of (recipe && recipe.ingredients) || []) {
    if (!ing.rowId || !(Number(ing.quantity) > 0)) continue;
    const food = refMap.get(ing.ref) || {};
    const entry = (await lookupReference(food.name || ing.name)) || (await lookupReference(cleanFoodName(food.name || ing.name)));
    const portion = entry && Number(entry.portion_g);
    // Sauces and spreads are a spoonful either way; only the main parts are checked.
    if (!(portion >= 50)) continue;
    const perItem = Number(food.grams_per_item) || Number(entry.grams_per_item) || 0;
    const perMl = Number(food.grams_per_ml) || Number(entry.grams_per_ml) || 1;
    const grams = ing.unit === 'item' ? (perItem ? ing.quantity * perItem : null)
      : ing.unit === 'ml' ? ing.quantity * perMl : Number(ing.quantity);
    if (grams === null) continue;
    const perServing = grams / serves;
    if (perServing >= portion * 0.5) continue;
    const newQuantity = ing.unit === 'item'
      ? Math.max(1, Math.ceil((portion * serves) / perItem))
      : ing.unit === 'ml' ? Math.round((portion * serves) / perMl) : portion * serves;
    out.push({ rowId: ing.rowId, name: food.name || ing.name, perServing, portion, newQuantity });
  }
  return out;
}

export function slugFromHash(hash) {
  const match = String(hash || '').match(/[?&]r=([a-z0-9-]+)/i);
  return match ? match[1].toLowerCase() : '';
}

/** What an ingredient with no amount reads as, in place of a number. */
export const NO_AMOUNT = 'As needed';

/**
 * True when the recipe gave no amount. Saving stores those as 1 item
 * (quantity_g is not nullable) with display_text set to the bare name, so
 * a 1-item row whose line starts with no number was never measured.
 */
export function isUnmeasured(row) {
  if (!row || (row.unit || 'g') !== 'item' || Number(row.quantity_g) !== 1) return false;
  const line = String(row.display_text || '').trim();
  return Boolean(line) && !/^[\d½¼¾⅓⅔⅛]/.test(line);
}

/**
 * An ingredient amount at a given scale, in words a cook reads.
 * Grams and millilitres round to sensible steps; countable things go to
 * the nearest quarter and show as fractions, so "0.666 onion" never appears.
 */
export function scaledAmount(quantity, unit, scale) {
  const q = Number(quantity) * scale;
  if (!Number.isFinite(q) || q <= 0) return '';
  // Small amounts of liquid read as spoons when they are exact ones:
  // 30 ml of oil is "2 tbsp". 45 ml scaled by ⅔ is 30 ml, so still spoons;
  // 200 ml of milk stays 200 ml (lib/units.js toSpoons).
  if (unit === 'ml') {
    const spoons = toSpoons(Math.round(q * 100) / 100);
    if (spoons) return spoons.text;
  }
  if (unit === 'g' || unit === 'ml') {
    let value = q;
    let u = unit;
    if (value >= 1000) { value /= 1000; u = unit === 'g' ? 'kg' : 'litres'; value = Math.round(value * 10) / 10; }
    else if (value >= 100) value = Math.round(value / 10) * 10;
    else if (value >= 10) value = Math.round(value);
    else value = Math.round(value * 2) / 2;
    return `${value.toLocaleString('en-GB')} ${u}`;
  }
  // Items: nearest quarter, never below a quarter.
  const quarters = Math.max(0.25, Math.round(q * 4) / 4);
  const whole = Math.floor(quarters);
  const frac = quarters - whole;
  return `${whole || ''}${FRACTIONS[frac] || ''}` || '¼';
}

// v34: cookingName and step words live in lib/stepWords.js, shared with the timeline.
export { cookingName };

function ingredientName(ing, entry, amountIsOne) {
  const base = entry ? cookingName(entry.name) : String(ing.ref || '').replace(/-/g, ' ');
  // "Egg, medium" reads as a shopping-list entry. On a recipe it is
  // "medium egg"; the label the reference gives one item is better still.
  if (entry && ing.unit === 'item' && entry.item_label) {
    // "½ | tin of chopped tomatoes", "2 | anchovy fillets" (3 Oct 2026).
    const rest = countedName(amountIsOne ? 1 : 2, entry).rest;
    return rest.charAt(0).toUpperCase() + rest.slice(1);
  }
  return base;
}

function pluralWord(label) {
  const word = String(label || '').trim().toLowerCase();
  if (!word) return 'items';
  if (/(s|sh|ch|x)$/.test(word)) return `${word}es`;
  return `${word}s`;
}

function stepText(step, refMap) {
  return tokenText(step.instruction, refMap);
}

function tokenText(text, refMap) {
  return stepWords(text, refMap);
}

export function render(mountEl) {
  const controller = new AbortController();
  const { signal } = controller;
  let destroyed = false;

  const slug = slugFromHash(window.location.hash);
  const mealId = mealIdFromHash(window.location.hash);
  // 3 Oct 2026: a recipe kept on this phone (#/recipe?l=<id>).
  const localId = mealId ? '' : localIdFromHash(window.location.hash);

  const entryId = localId ? '' : entryIdFromHash(window.location.hash);
  // v29 (Graeme, 12 Dec 2026): from the library, back goes to where you
  // were (your search, branch and place in the list), not the beginning.
  let libraryReturn = '';
  try {
    const saved = JSON.parse(sessionStorage.getItem('home-os-library-return') || 'null');
    if (saved && /^#\/library/.test(saved.hash || '')) libraryReturn = saved.hash;
  } catch { /* fine */ }
  const fromSearch = /[?&](q|b)=/.test(libraryReturn);
  const came = cameFrom();
  const back = el('a', {
    class: 'back-link',
    href: came ? came.href : entryId ? '#/plan-this-week' : mealId ? '#/meals' : (libraryReturn || '#/library'),
    text: came ? came.text : entryId ? 'Plan' : mealId ? 'Your meals' : localId ? 'Recipes' : fromSearch ? 'Back to your search' : 'All recipes'
  });
  mountEl.appendChild(back);
  const heading = el('h1', { class: 'recipe-page-title', text: 'Recipe' });
  mountEl.appendChild(heading);
  const body = el('div', { class: 'recipe-page' });
  body.appendChild(el('p', { class: 'field-hint', text: 'Loading the recipe…' }));
  mountEl.appendChild(body);

  (async () => {
    let recipe = null;
    let refMap = new Map();
    let ownMeal = null;
    let kept = null;     // a recipe kept on this phone
    let original = null; // a library recipe before any diet switch
    let rewrittenSource = null; // 1 Dec 2026: a saved copy whose library recipe has been rewritten
    let libraryLocked = false; // Phase 36a: a library recipe outside Free's ten this month
    let libraryTag = null;     // 10 Dec 2026: cost, knives, kcal (data/recipe_tags.json)
    let nameIndex = null;
    let libraryAll = null;     // v32: every library recipe, for Make it a meal
    if (localId) {
      kept = getLocal(localId);
      const [refs, foods] = await Promise.all([
        referenceBySlug().catch(() => new Map()),
        listFoods().catch(() => ({ ok: false }))
      ]);
      if (destroyed) return;
      body.replaceChildren();
      if (kept) {
        nameIndex = buildNameIndex([...refs.values()], foods && foods.ok ? foods.data || [] : []);
        ({ recipe, refMap } = draftToRecipe(kept.draft, nameIndex));
      }
    } else if (mealId) {
      const [mealsResult, ingResult, stepResult] = await Promise.all([
        listMeals(), listIngredients(mealId), listSteps(mealId)
      ]);
      if (destroyed) return;
      body.replaceChildren();
      ownMeal = mealsResult.ok ? (mealsResult.data || []).find((m) => m.id === mealId) || null : null;
      if (!mealsResult.ok || !ingResult.ok) {
        heading.textContent = 'Recipe unavailable';
        body.appendChild(el('p', { text: 'This meal could not be loaded. Check your connection and try again.' }));
        return;
      }
      if (ownMeal) {
        ({ recipe, refMap } = ownMealAsRecipe(ownMeal, ingResult.data || [], stepResult.ok ? (stepResult.data || []) : []));
        // Added from the library: its suggested swaps and course still apply.
        if (ownMeal.library_ref) {
          const library = await loadAllRecipes().catch(() => null);
          if (destroyed) return;
          if (library && library.ok) libraryAll = library.data || [];
          const source = library && library.ok ? (library.data || []).find((r) => r.slug === ownMeal.library_ref) : null;
          if (source) {
            if (!recipe.swaps.length && Array.isArray(source.swaps)) recipe.swaps = source.swaps;
            if (!recipe.course && source.course) recipe.course = source.course;
            // 1 Dec 2026: the full-detail standard. Kit comes from the
            // library; a copy saved with detail reads in full.
            if (isFullDetail(source)) {
              if (!recipe.equipment && Array.isArray(source.equipment)) recipe.equipment = source.equipment;
              if ((recipe.steps || []).some((st) => st.how || st.look_for)) recipe.detail = 2;
              else rewrittenSource = source;
            }
          }
        }
      }
    } else {
      const [library, refs, tags] = await Promise.all([
        loadAllRecipes(),
        referenceBySlug().catch(() => new Map()),
        loadTags()
      ]);
      libraryTag = tags.get(slug) || null;
      if (destroyed) return;
      body.replaceChildren();
      if (!library.ok) {
        heading.textContent = 'Recipe unavailable';
        body.appendChild(el('p', { text: 'The recipe library could not be loaded. Check your connection and try again.' }));
        return;
      }
      refMap = refs;
      libraryAll = library.data || [];
      await loadHearth();
      if (destroyed) return;
      // Phase 36a: still readable, but only this month's ten can be planned on Free.
      libraryLocked = !libraryOpen(slug, library.data.map((r) => r.slug));
      recipe = library.data.find((r) => r.slug === slug) || null;
      // 3 Oct 2026: as written, or switched to vegetarian or vegan.
      if (recipe) {
        original = recipe;
        const diet = dietFromHash(window.location.hash);
        const switched = diet ? switchRecipe(recipe, diet, refMap) : null;
        if (switched) recipe = switched.recipe;
      }
    }
    if (!recipe && localId) {
      heading.textContent = 'Recipe not found';
      body.appendChild(el('p', { text: 'That recipe is not on this phone. It may have been deleted, or kept on another phone.' }));
      body.appendChild(el('a', { class: 'btn', href: '#/library', text: 'Browse all recipes' }));
      return;
    }
    if (!recipe) {
      heading.textContent = 'Recipe not found';
      body.appendChild(el('p', { text: 'That recipe is not in the library. It may have been renamed.' }));
      body.appendChild(el('a', { class: 'btn', href: '#/library', text: 'Browse all recipes' }));
      return;
    }

    heading.textContent = recipe.name;
    document.title = `${recipe.name} · Home-OS`;

    // 4 Dec 2026: a part of a dish (parts.json) says which dish, with a link.
    if (recipe.part_of && recipe.part_of.slug) {
      const from = el('p', { class: 'recipe-credit' });
      from.append('Part of ');
      from.appendChild(el('a', { href: `#/recipe?r=${encodeURIComponent(recipe.part_of.slug)}`, text: recipe.part_of.name || 'the whole dish' }));
      body.appendChild(from);
    }

    // ---- Where it came from (Phase 33) -------------------------------------
    // An imported recipe is someone's work; the credit sits under the title
    // and links back to it. A typed-in "book and page" shows as plain text.
    if (ownMeal && (ownMeal.source_url || ownMeal.source)) {
      const credit = el('p', { class: 'recipe-credit' });
      const name = String(ownMeal.source || '').trim();
      if (ownMeal.source_url && /^https?:\/\//i.test(ownMeal.source_url)) {
        credit.append('From ');
        credit.appendChild(el('a', {
          href: ownMeal.source_url, target: '_blank', rel: 'noopener noreferrer',
          text: name || new URL(ownMeal.source_url).hostname.replace(/^www\./, ''),
          'aria-label': `${name || 'the original page'}, opens the original recipe in a new tab`
        }));
      } else {
        credit.textContent = `From ${name}`;
      }
      body.appendChild(credit);
    }

    // ---- Photo (3 Oct 2026) ---------------------------------------------
    // Library recipes, and your own versions of them. Only when there is a
    // real photo: an empty coloured band on every page reads as unfinished.
    const photoSlug = recipe.source_slug || recipe.slug || (kept && kept.draft.fromSlug) || (ownMeal && ownMeal.library_ref) || null;
    if (photoSlug) {
      const slot = el('div', { class: 'recipe-photo-slot' });
      body.appendChild(slot);
      loadImages().then((images) => {
        if (destroyed) return;
        const image = images.get(photoSlug);
        if (image) slot.appendChild(recipePhoto(recipe, image, 'hero'));
        else slot.remove();
      }).catch(() => slot.remove());
    }

    // ---- Facts -----------------------------------------------------------
    const facts = el('ul', { class: 'recipe-facts' });
    // v34 (N3): opened from a plan, this chip says who it's for, as the plate does.
    let servesChip = null;
    // A recipe written to the full standard states its own times.
    const authoredTimes = isFullDetail(recipe) ? timeFacts(recipe) : [];
    const time = authoredTimes.length ? null : describeRecipeTime(recipe);
    const seen = new Set();
    for (const fact of [
      time,
      `Serves ${recipe.default_serves}`,
      // A starter or pudding says so first; "Dinner" alone would mislead.
      courseOf(recipe) !== 'main' ? courseLabel(courseOf(recipe)) : null,
      SLOT_WORDS[recipe.default_slot],
      recipe.cuisine,
      COST_WORDS[recipe.budget_tier],
      libraryTag ? KNIFE_WORDS[libraryTag.knives] : null,
      ...(recipe.dietary_tags || []).map((t) => t.replace(/_/g, ' '))
    ].filter(Boolean)) {
      // A breakfast recipe filed under the cuisine "Breakfast" would say so twice.
      const key = fact.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const chip = el('li', { class: 'chip', text: fact.replace(/\.$/, '') });
      if (fact === `Serves ${recipe.default_serves}`) servesChip = chip;
      facts.appendChild(chip);
    }
    body.appendChild(facts);
    if (authoredTimes.length) {
      const times = el('ul', { class: 'recipe-times', 'aria-label': 'How long it takes' });
      for (const t of authoredTimes) {
        const li = el('li', { class: 'recipe-time' });
        li.appendChild(el('span', { class: 'recipe-time-label', text: t.label }));
        li.appendChild(document.createTextNode(' '));
        li.appendChild(el('span', { class: 'recipe-time-value', text: t.value }));
        times.appendChild(li);
      }
      body.appendChild(times);
    }

    // ---- Make it vegetarian / vegan (3 Oct 2026) -------------------------
    // Radio buttons, not a menu: three short choices, all visible. Changing
    // one reloads the page for that version (#/recipe?r=…&diet=…), replacing
    // rather than adding history, so Back still leaves the recipe.
    if (original && dietsFor(original).length > 1) {
      const offered = dietsFor(original);
      const current = recipe.diet || '';
      const set = el('fieldset', { class: 'recipe-diet' });
      set.appendChild(el('legend', { text: 'Make it' }));
      for (const d of DIETS.filter((x) => offered.includes(x.value))) {
        const id = `recipe-diet-${d.value || 'written'}`;
        const input = el('input', { type: 'radio', name: 'recipe-diet', id, value: d.value });
        input.checked = d.value === current;
        input.addEventListener('change', () => {
          try { sessionStorage.setItem('home-os-diet-focus', id); } catch { /* fine */ }
          const base = `#/recipe?r=${encodeURIComponent(original.slug)}${entryId ? `&e=${encodeURIComponent(entryId)}` : ''}`;
          window.location.replace(d.value ? `${base}&diet=${d.value}` : base);
        }, { signal });
        const row = el('div', { class: 'recipe-diet-option' });
        row.append(input, el('label', { for: id, text: d.label }));
        set.appendChild(row);
      }
      if (current) {
        set.appendChild(el('p', { class: 'field-hint', role: 'status', text: `Showing the ${current} version: ingredients, amounts, method and shopping all follow.` }));
      }
      body.appendChild(set);
      let focusId = null;
      try { focusId = sessionStorage.getItem('home-os-diet-focus'); sessionStorage.removeItem('home-os-diet-focus'); } catch { /* fine */ }
      if (focusId) requestAnimationFrame(() => { const t = document.getElementById(focusId); if (t) t.focus(); });
    }

    // ---- Actions ---------------------------------------------------------
    const actions = el('div', { class: 'recipe-actions' });
    const add = el('button', { type: 'button', class: 'btn btn-primary', text: 'Add to plan', 'aria-haspopup': 'dialog' });
    const fav = el('button', { type: 'button', class: 'btn' });
    // A part of a dish (a sauce, a batter) is rarely the meal: the whole dish
    // leads, and planning the part alone is still there, quieter.
    const whole = recipe.part_of && recipe.part_of.slug ? recipe.part_of : null;
    if (whole) {
      actions.appendChild(el('a', { class: 'btn btn-primary', href: `#/recipe?r=${encodeURIComponent(whole.slug)}`, text: `Plan the whole meal: ${whole.name}` }));
      add.className = 'btn';
      add.textContent = `Add just the ${String(recipe.part || 'part').toLowerCase()}`;
    }
    // v30 (Graeme, 12 Dec 2026): cooking is not always eating. "Make it"
    // puts a bake, or a batch for later in the week, on To make for the day
    // you cook it, and (for a meal) the day you eat it gets it as cooked.
    const make = el('button', { type: 'button', class: 'btn', text: 'Make it', 'aria-haspopup': 'dialog' });
    actions.append(add, make, fav);
    // A recipe of yours, or one from the library; a phone-only draft has no
    // id the household can see yet, so it is linked once it has synced.
    const listMeal = ownMeal ? { id: ownMeal.id, name: recipe.name }
      : (kept ? (kept.draft && kept.draft.syncedMealId ? { id: kept.draft.syncedMealId, name: recipe.name } : null)
        : { slug: (original && original.slug) || recipe.source_slug || recipe.slug, name: recipe.name });
    if (listMeal) {
      const toList = el('button', { type: 'button', class: 'btn', text: 'Add to a list', 'aria-haspopup': 'dialog' });
      toList.addEventListener('click', () => openAddToList(toList, listMeal), { signal });
      actions.appendChild(toList);
    }
    if (ownMeal) {
      // Your own recipe is yours to change: ingredients, steps, swaps.
      actions.appendChild(el('a', { class: 'btn', href: `#/recipe-edit?m=${encodeURIComponent(ownMeal.id)}`, text: 'Change this recipe' }));
    } else if (kept) {
      fav.hidden = true;
      actions.appendChild(el('a', { class: 'btn', href: `#/recipe-edit?l=${encodeURIComponent(kept.id)}`, text: 'Change this recipe' }));
      const del = el('button', { type: 'button', class: 'btn btn-quiet', text: 'Delete from this phone' });
      del.addEventListener('click', async () => {
        const sure = await confirmDialog({
          title: `Delete ${recipe.name}?`,
          message: kept.draft.syncedMealId
            ? 'It goes from this phone. The copy in your meals stays.'
            : 'It goes from this phone. This cannot be undone unless you have a backup.',
          confirmLabel: 'Delete', cancelLabel: 'Keep it'
        });
        if (!sure || destroyed) return;
        deleteLocal(kept.id);
        showToast(`${recipe.name} deleted from this phone.`);
        window.location.hash = '#/library';
      }, { signal });
      actions.appendChild(del);
    } else {
      // A library recipe stays as it is; your version is kept on this phone.
      const fromHref = `#/recipe-edit?from=${encodeURIComponent(recipe.source_slug || recipe.slug)}${recipe.diet ? `&diet=${recipe.diet}` : ''}`;
      actions.appendChild(el('a', { class: 'btn', href: fromHref, text: 'Make your own version' }));
      // v25: a course, with its drinks, into a menu of yours.
      if (['starter', 'main', 'pudding'].includes(recipe.course)) {
        const toMenu = el('button', { type: 'button', class: 'btn', text: '+ My menu', 'aria-haspopup': 'dialog' });
        toMenu.setAttribute('aria-label', `+ My menu: add ${recipe.name} to a menu of yours, with its drinks`);
        toMenu.addEventListener('click', async () => {
          toMenu.disabled = true;
          const menuRef = new URLSearchParams(String(window.location.hash).split('?')[1] || '').get('menu') || '';
          const course = await loadCourseForRecipe(recipe, menuRef).catch(() => null);
          toMenu.disabled = false;
          if (destroyed) return;
          if (!course) { showToast('That could not be added just now. Try again.'); return; }
          openAddToMenu({ opener: toMenu, course });
        }, { signal });
        actions.appendChild(toMenu);
      }
    }
    body.appendChild(actions);
    const status = el('p', { class: 'field-hint', role: 'status' });
    body.appendChild(status);

    // ---- Make it a meal (v32) ---------------------------------------------
    // Sides that go with a main (a carb and a vegetable ticked to start) and
    // a drink to match. Add to plan takes the main and every ticked side to
    // the day together. Not for a part, a side, a pudding or a drink, and
    // not when opened from the plan, where the plate offers its own.
    const mealSlot = ['dinner', 'lunch'].includes(recipe.default_slot) ? recipe.default_slot : (recipe.default_slot ? '' : 'dinner');
    const offersMeal = !entryId && Boolean(mealSlot) && courseOf(recipe) === 'main' && !recipe.part_of && recipe.side !== true
      && !String(recipe.source_slug || recipe.slug || '').startsWith('basic-');
    let mealSides = [];
    let onSidesChange = () => {};
    const paintAddLabel = () => {
      if (whole) return;
      add.textContent = mealSides.length ? `Add to plan with ${mealSides.length === 1 ? '1 side' : `${mealSides.length} sides`}` : 'Add to plan';
    };
    if (offersMeal) {
      const mealSlotEl = el('div', { class: 'recipe-meal-wrap' });
      body.appendChild(mealSlotEl);
      (async () => {
        let lib = libraryAll;
        if (!lib) { const res = await loadAllRecipes().catch(() => null); lib = res && res.ok ? res.data : []; }
        const docs = await loadAllMenuDocs().catch(() => []);
        if (destroyed || !lib.length) return;
        const meal = recipeMeal({
          recipe, library: lib, menuDocs: docs, slot: mealSlot, signal,
          onChange: (chosen) => { mealSides = chosen; paintAddLabel(); onSidesChange(chosen); }
        });
        mealSides = meal.chosen();
        paintAddLabel();
        mealSlotEl.replaceWith(meal.section);
        onSidesChange(mealSides);
      })().catch(() => { mealSlotEl.remove(); });
    }

    /** Puts every ticked side on a day and meal, after the main. */
    async function addSidesTo(iso, slot) {
      const keys = planKeys(iso);
      const done = [];
      for (const side of mealSides) {
        const saved = await addLibraryRecipe(side);
        const meal = saved.ok ? saved.data : (saved.existing || null);
        if (!meal) continue;
        const res = await addPlanEntry({ meal_id: meal.id, day_of_week: keys.day_of_week, slot, week_start: keys.week_start });
        if (res.ok) done.push(side);
      }
      return done;
    }
    /** "Grilled sea bass, with jasmine rice and pak choi" for the status line. */
    const withWords = (sides) => (sides.length ? `, with ${sideWords(sides).charAt(0).toLowerCase()}${sideWords(sides).slice(1)}` : '');

    // Your copy of this recipe, if you have one: planning uses it rather
    // than adding the recipe a second time.
    let ownedMeal = ownMeal;
    if (!ownMeal && !kept) existingLibraryRefs().then((refs) => {
      if (destroyed || !refs || !refs.ok) return;
      ownedMeal = (refs.data instanceof Map && refs.data.get(recipe.slug)) || null;
    }).catch(() => {});

    add.addEventListener('click', () => openPlanSheet(), { signal });

    // The plan and To make need the recipe as one of your meals first.
    async function ensureMeal() {
      let meal = ownedMeal;
      if (!meal && kept) {
        let saved = await saveDraft({ ...kept.draft, mealId: kept.draft.syncedMealId || null }, nameIndex);
        if (!saved.ok && kept.draft.syncedMealId) saved = await saveDraft({ ...kept.draft, mealId: null }, nameIndex);
        if (saved.ok) { linkLocal(kept.id, saved.data.id); kept.draft.syncedMealId = saved.data.id; meal = saved.data; }
      } else if (!meal) {
        // v31: planning a library recipe on Free makes it one of the month's ten.
        if (!isHearth() && recipe && recipe.slug) claimLibrary(recipe.slug);
        const added = await addLibraryRecipe(recipe);
        meal = added.ok ? added.data : (added.existing || null);
      }
      if (meal) ownedMeal = meal;
      return meal;
    }

    // ---- Make it (v30) ----------------------------------------------------
    // A meal (a main for breakfast, lunch or dinner) asks when you will eat
    // it; a bake, pudding, snack or drink is just made.
    const isAMeal = ['breakfast', 'lunch', 'dinner'].includes(recipe.default_slot) && courseOf(recipe) === 'main'
      && !recipe.part_of && recipe.side !== true;
    function openMakeSheet() {
      const today = todayIso();
      const days = dayChoices(today, 7).map((d) => d.iso);
      openDetailSheet({
        title: `Make ${recipe.name}`,
        subtitle: isAMeal ? 'Cook it one day, eat it the same day or later.' : 'Its shopping goes on the list until it is made.',
        returnFocusTo: make,
        build(body, api) {
          const radios = (name, legend, options, checked) => {
            const fs = el('fieldset', { class: 'list-slots' }, [el('legend', { text: legend })]);
            for (const o of options) {
              const id = `${name}-${o.value || 'none'}`;
              const r = el('input', { type: 'radio', name, id, value: o.value });
              r.checked = o.value === checked;
              fs.appendChild(el('label', { for: id, class: 'list-day-option' }, [r, el('span', { text: o.label })]));
            }
            return fs;
          };
          const dayLabel = (iso) => (iso === today ? 'Today' : longDay(iso));
          const cookOpts = [{ value: '', label: 'This week, not sure which day' }, ...days.map((d) => ({ value: d, label: dayLabel(d) }))];
          body.appendChild(radios('make-when', 'When will you make it?', cookOpts, today));
          if (isAMeal) {
            const eatOpts = [{ value: 'same', label: 'The day I make it' }, { value: 'none', label: 'Making it, not eating it as a meal' },
              ...days.slice(1).map((d) => ({ value: d, label: dayLabel(d) }))];
            body.appendChild(radios('make-eat', 'When will you eat it?', eatOpts, 'same'));
          }
          const go = el('button', { type: 'button', class: 'btn btn-primary btn-block', text: 'Save' });
          body.appendChild(go);
          go.addEventListener('click', async () => {
            const cook = (body.querySelector('input[name="make-when"]:checked') || {}).value || '';
            let eat = isAMeal ? ((body.querySelector('input[name="make-eat"]:checked') || {}).value || 'same') : 'none';
            if (eat === cook && cook) eat = 'same';
            go.disabled = true;
            const meal = await ensureMeal();
            if (!meal) { go.disabled = false; showToast('That did not save. Check your connection and try again.'); return; }
            const slot = SLOTS.some((x) => x.value === recipe.default_slot) ? recipe.default_slot : 'dinner';
            const slotWord = String((SLOTS.find((x) => x.value === slot) || {}).label || slot).toLowerCase();
            const slug = recipe.source_slug || recipe.slug;
            let words = '';
            if (eat === 'same' && cook) {
              // Cooked and eaten the same day: that is a meal on the plan.
              const keys = planKeys(cook);
              const res = await addPlanEntry({ meal_id: meal.id, day_of_week: keys.day_of_week, slot, week_start: keys.week_start });
              if (!res.ok) { go.disabled = false; showToast('That did not save.'); return; }
              const sidesOn = await addSidesTo(cook, slot);
              words = `On ${dayLabel(cook).toLowerCase() === 'today' ? 'today' : longDay(cook)}, ${slotWord}${withWords(sidesOn)}.`;
            } else if (eat === 'same') {
              const res = await addToPool({ id: meal.id, name: meal.name, slug });
              if (!res.ok) { go.disabled = false; showToast('That did not save.'); return; }
              words = `${meal.name}: this week, no day yet. Put it on a day from the Plan.`;
            } else {
              const res = await addToMake({ id: meal.id, name: meal.name, slug }, cook);
              if (!res.ok) { go.disabled = false; showToast('That did not save.'); return; }
              words = `${meal.name} is on To make ${cook ? `for ${dayLabel(cook).toLowerCase() === 'today' ? 'today' : longDay(cook)}` : 'this week'}.`;
              if (eat !== 'none') {
                // Eaten on another day: it is cooked already by then, so it
                // is not bought or cooked twice.
                const keys = planKeys(eat);
                let res2 = await addPlanEntry({ meal_id: meal.id, day_of_week: keys.day_of_week, slot, week_start: keys.week_start, is_leftover: true });
                const onDay = res2.ok;
                if (!res2.ok) res2 = await addToPool({ id: meal.id, name: meal.name, slug });
                // The sides are cooked fresh on the day it is eaten.
                const sidesOn = onDay ? await addSidesTo(eat, slot) : [];
                words += res2.ok ? ` Eaten on ${longDay(eat)}, ${slotWord}${withWords(sidesOn)}.` : '';
              }
            }
            requestListSync();
            api.close();
            status.textContent = `${words} The shopping list will follow.`;
            announce(status.textContent);
          });
        }
      });
    }
    make.addEventListener('click', () => openMakeSheet(), { signal });

    function openPlanSheet() {
      openDaySheet({
        opener: add,
        title: `Add ${recipe.name} to the plan`,
        subtitle: mealSides.length ? `With ${sideWords(mealSides).charAt(0).toLowerCase()}${sideWords(mealSides).slice(1)}` : '',
        todayIso: todayIso(),
        slot: SLOTS.some((x) => x.value === recipe.default_slot) ? recipe.default_slot : 'dinner',
        allowPool: true,
        async onChoose({ iso, slot, pool }) {
          let meal = ownedMeal;
          if (!meal && kept) {
            // A phone recipe goes into your meals first (the plan needs a
            // meal), with its latest changes. Remembered, so planning it
            // again updates that meal rather than adding a second one.
            let saved = await saveDraft({ ...kept.draft, mealId: kept.draft.syncedMealId || null }, nameIndex);
            if (!saved.ok && kept.draft.syncedMealId) saved = await saveDraft({ ...kept.draft, mealId: null }, nameIndex);
            if (saved.ok) { linkLocal(kept.id, saved.data.id); kept.draft.syncedMealId = saved.data.id; meal = saved.data; }
          } else if (!meal) {
            const added = await addLibraryRecipe(recipe);
            meal = added.ok ? added.data : (added.existing || null);
          }
          if (!meal) {
            showToast('That did not save. Check your connection and try again.');
            return false;
          }
          ownedMeal = meal;
          if (pool) {
            const kept = await addToPool({ id: meal.id, name: meal.name, slug: recipe.source_slug || recipe.slug });
            if (!kept.ok) { showToast(kept.error && kept.error.message ? kept.error.message : 'That did not save.'); return false; }
            const words = mealSides.length
              ? `${meal.name} is in Not on a day yet. When you put it on a day, the plate offers its sides again.`
              : `${meal.name} is in Not on a day yet. Put it on a day from the Plan.`;
            status.textContent = words;
            announce(words);
            return true;
          }
          const keys = planKeys(iso);
          const result = await addPlanEntry({ meal_id: meal.id, day_of_week: keys.day_of_week, slot, week_start: keys.week_start });
          if (!result.ok) {
            showToast(result.error && result.error.message ? result.error.message : 'That did not save.');
            return false;
          }
          const sidesOn = await addSidesTo(iso, slot);
          requestListSync();
          const slotWord = (SLOTS.find((x) => x.value === slot) || {}).label || slot;
          const notAdded = mealSides.length - sidesOn.length;
          const words = `Added to ${longDay(iso)}, ${String(slotWord).toLowerCase()}${withWords(sidesOn)}. The shopping list will follow.`
            + (notAdded > 0 ? ` ${notAdded === 1 ? 'One side' : `${notAdded} sides`} could not be added. Add from the plate.` : '');
          status.textContent = words;
          announce(words);
          return true;
        }
      });
    }

    // ---- What you have ---------------------------------------------------
    const haveBox = el('section', { class: 'recipe-have', 'aria-labelledby': 'recipe-have-h' });
    haveBox.hidden = true;
    body.appendChild(haveBox);
    // Opened from the plan, each ingredient says it for itself (below), and
    // adding the missing by hand would put them on the list twice.
    // v32: with ticked sides, what you need is for the whole meal.
    let haveSet = null;
    const paintCoverage = () => {
      if (!haveSet || destroyed) return;
      const seen = new Set();
      const ingredients = [];
      for (const ing of [...(recipe.ingredients || []), ...mealSides.flatMap((s) => s.ingredients || [])]) {
        const key = ing.ref || ing.name;
        if (key && seen.has(key)) continue;
        if (key) seen.add(key);
        ingredients.push(ing);
      }
      paintHave(coverage({ ...recipe, ingredients }, haveSet, refMap), mealSides.length > 0);
    };
    onSidesChange = () => paintCoverage();
    if (!entryId) listStock().then((stockResult) => {
      if (destroyed || !stockResult.ok) return;
      haveSet = haveNames(stockResult.data || [], new Date().toISOString());
      paintCoverage();
    }).catch(() => {});

    function paintHave(result, withSides = false) {
      haveBox.replaceChildren();
      haveBox.hidden = false;
      const all = result.missing.length === 0;
      haveBox.appendChild(el('h2', {
        id: 'recipe-have-h', class: 'recipe-have-title',
        text: all ? 'You have everything' : `You have ${result.have.length} of ${result.total}`
      }));
      if (withSides) haveBox.appendChild(el('p', { class: 'field-hint', text: 'For the dish and its ticked sides.' }));
      if (all) return;
      haveBox.appendChild(el('p', {
        class: 'recipe-have-missing',
        text: `Missing: ${result.missing.map((i) => everydayName(i.name).toLowerCase()).join(', ')}.`
      }));
      const n = result.missing.length;
      const btn = el('button', { type: 'button', class: 'btn', text: `Add the ${n} missing to the list` });
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        btn.textContent = 'Adding…';
        const done = await addMissingToList(result.missing);
        if (destroyed) return;
        if (!done.ok) {
          btn.disabled = false;
          btn.textContent = `Add the ${n} missing to the list`;
          showToast('That did not save. Check your connection and try again.');
          return;
        }
        const words = done.skipped
          ? `${done.added} added to the shopping list; ${done.skipped} already on it.`
          : `${done.added} added to the shopping list.`;
        btn.textContent = 'On the list';
        status.textContent = words;
        announce(words);
      }, { signal });
      haveBox.appendChild(btn);
    }

    let favourite = false;
    const paintFav = () => {
      fav.textContent = favourite ? 'In your favourites' : 'Add to favourites';
      fav.setAttribute('aria-pressed', String(favourite));
    };
    paintFav();
    if (ownMeal) {
      favourite = Boolean(ownMeal.is_favourite);
      paintFav();
    } else if (kept) {
      // No favourites on phone recipes: being kept here is the point.
    } else {
      getRecipeNote(recipe.source_slug || recipe.slug).then((saved) => {
        if (destroyed || !saved || !saved.ok || !saved.data) return;
        favourite = Boolean(saved.data.is_favourite);
        paintFav();
      }).catch(() => {});
    }
    fav.addEventListener('click', async () => {
      favourite = !favourite;
      paintFav();
      const result = ownMeal
        ? await setMealFavourite(ownMeal.id, favourite)
        : await setFavourite(recipe.source_slug || recipe.slug, favourite);
      if (!result.ok) {
        favourite = !favourite;
        paintFav();
        showToast('That did not save. Try again.');
      }
    }, { signal });

    // ---- Nutrition -------------------------------------------------------
    // v (4 Oct 2026): anything that could not be counted gets a "Find
    // nutrition" button (components/nutritionFinder.js, the UK food tables),
    // and the figures repaint the moment one is found.
    const nutritionWrap = el('div', { class: 'recipe-nutrition-wrap' });
    body.appendChild(nutritionWrap);
    const paintNutrition = (focusAfter = null) => {
      nutritionWrap.replaceChildren();
      // Unmeasured things on a phone recipe ("salt") are listed, not counted.
      const result = recipeNutrition(kept ? measuredOnly(recipe) : recipe, refMap);
      let note = 'An estimate, from published averages for each ingredient. '
        + 'Percentages are of a day\u2019s UK adult reference intake.';
      if (result.incompleteCount > 0) {
        note += ` ${result.incompleteNames.join(', ')} could not be counted, so the real figures are higher.`;
      }
      nutritionWrap.appendChild(nutritionBars({
        id: 'recipe-nutrition-h', title: 'Nutrition per serving',
        totals: result.perServing, complete: result.complete, note
      }));
      const missing = uncountedFoods(kept ? measuredOnly(recipe) : recipe, refMap);
      if (missing.length && (ownMeal || kept)) {
        const fix = el('section', { class: 'recipe-fix-nutrition', 'aria-labelledby': 'recipe-fix-h' });
        fix.appendChild(el('h3', { id: 'recipe-fix-h', text: 'Make these count' }));
        fix.appendChild(el('p', { class: 'field-hint', text: 'Look each one up in the UK food tables and the figures above include it, here and everywhere it is used.' }));
        const ul = el('ul', { class: 'recipe-fix-list' });
        missing.forEach((m, i) => {
          const b = el('button', { type: 'button', class: 'btn btn-small recipe-fix-btn', text: `Find nutrition for ${m.food.name}`, 'aria-haspopup': 'dialog' });
          b.id = `recipe-fix-${i}`;
          b.addEventListener('click', () => openNutritionFinder({
            name: m.food.name, foodId: m.food.id || null, unit: m.unit,
            itemLabel: m.food.item_label || null, gramsPerItem: m.food.grams_per_item, gramsPerMl: m.food.grams_per_ml,
            returnFocusTo: b,
            onSaved: (food) => {
              for (const [key, f] of refMap) if (f === m.food || (f && food.id && f.id === food.id)) refMap.set(key, { ...f, ...food });
              paintNutrition('recipe-fix-0');
            }
          }), { signal });
          const li = el('li');
          li.appendChild(b);
          ul.appendChild(li);
        });
        fix.appendChild(ul);
        nutritionWrap.appendChild(fix);
      }
      // v (4 Oct 2026): amounts that look too small for the people it serves,
      // against a typical portion from the reference, with a one-tap fix.
      if (ownMeal && amountChecks.length) {
        const box = el('section', { class: 'recipe-fix-nutrition recipe-amount-check', 'aria-labelledby': 'recipe-amounts-h' });
        box.appendChild(el('h3', { id: 'recipe-amounts-h', text: 'Check the amounts' }));
        box.appendChild(el('p', { class: 'field-hint', text: `For ${recipe.default_serves} ${recipe.default_serves === 1 ? 'person' : 'people'}, these look small.` }));
        const ul = el('ul', { class: 'recipe-fix-list' });
        amountChecks.forEach((c, i) => {
          const li = el('li', { class: 'recipe-amount-row' });
          li.appendChild(el('p', { class: 'recipe-amount-text', text: `${c.name}: ${Math.round(c.perServing)} g a serving. A usual portion is about ${c.portion} g.` }));
          const b = el('button', { type: 'button', class: 'btn btn-small recipe-fix-btn', text: `Use about ${c.portion} g a serving` });
          b.id = `recipe-amount-${i}`;
          b.addEventListener('click', async () => {
            b.disabled = true;
            const result = await updateIngredient(c.rowId, { quantity_g: c.newQuantity });
            if (destroyed) return;
            if (!result.ok) { b.disabled = false; showToast('That did not save. Try again.'); return; }
            announce(`${c.name} is now about ${c.portion} g a serving.`);
            showToast(`${c.name} is now about ${c.portion} g a serving.`);
            // The whole page follows the new amount: redraw it.
            window.dispatchEvent(new HashChangeEvent('hashchange'));
          }, { signal });
          li.appendChild(b);
          ul.appendChild(li);
        });
        box.appendChild(ul);
        nutritionWrap.appendChild(box);
      }
      if (focusAfter) {
        const next = document.getElementById(focusAfter) || document.getElementById('recipe-nutrition-h');
        if (next) { if (!next.hasAttribute('tabindex') && next.tagName.startsWith('H')) next.setAttribute('tabindex', '-1'); next.focus(); }
      }
    };
    let amountChecks = [];
    paintNutrition();
    if (ownMeal) {
      checkAmounts(recipe, refMap).then((checks) => {
        if (destroyed || !checks.length) return;
        amountChecks = checks;
        paintNutrition();
      }).catch(() => {});
    }

    // ---- Ingredients, scaled --------------------------------------------
    const ingSection = el('section', { class: 'recipe-page-section', 'aria-labelledby': 'recipe-ing-h' });
    const ingHead = el('div', { class: 'recipe-section-head' });
    ingHead.appendChild(el('h2', { id: 'recipe-ing-h', text: 'Ingredients' }));
    const stepper = el('div', { class: 'serves-stepper', role: 'group', 'aria-label': 'Servings' });
    const minus = el('button', { type: 'button', class: 'btn btn-small', 'aria-label': 'Fewer servings', text: '−' });
    const count = el('output', { class: 'serves-count', 'aria-live': 'polite' });
    const plus = el('button', { type: 'button', class: 'btn btn-small', 'aria-label': 'More servings', text: '+' });
    stepper.append(minus, count, plus);
    ingHead.appendChild(stepper);
    ingSection.appendChild(ingHead);
    const list = el('ul', { class: 'recipe-ingredients' });
    ingSection.appendChild(list);
    // ---- What you need (1 Dec 2026) -----------------------------------
    // Authored kit goes at the top, before the ingredients: you get it out
    // first. A recipe not yet rewritten keeps the hint read from its method.
    const kitList = authoredEquipment(recipe);
    if (kitList) {
      const kitSection = el('section', { class: 'recipe-page-section recipe-kit', 'aria-labelledby': 'recipe-kit-h' });
      kitSection.appendChild(el('h2', { id: 'recipe-kit-h', text: 'What you need' }));
      const kitUl = el('ul', { class: 'recipe-kit-list' });
      for (const item of kitList) kitUl.appendChild(el('li', { text: item }));
      kitSection.appendChild(kitUl);
      body.appendChild(kitSection);
    }
    body.appendChild(ingSection);

    const baseServes = Number(recipe.default_serves) || 1;
    let serves = baseServes;
    // Opened from the plan, the planned meal's rows take over the list.
    let plannedActive = false;
    // 3 Oct 2026: start at your household's size, as the plan and the
    // shopping list already do (mealPlan.servingsForEntry). A recipe for
    // four opens as one for a household of one.
    const servesNote = el('p', { class: 'field-hint recipe-serves-note' });
    getHousehold().then((h) => {
      if (destroyed || plannedActive || !h || !h.ok) return;
      const members = (h.data && h.data.members) || [];
      if (members.length === 0) return;
      const size = servingsForEntry({ serves_override: null, member_ids: [] }, members);
      const whole = Math.max(1, Math.min(MAX_SERVES, Math.ceil(size)));
      if (whole === serves) return;
      serves = whole;
      servesNote.textContent = `Set for your household (${whole}). The recipe is written for ${baseServes}.`;
      paintIngredients();
    }).catch(() => {});
    let repaintMethod = null; // set once the method is drawn; amounts in its steps follow the servings
    const paintIngredients = () => {
      if (repaintMethod) repaintMethod();
      if (plannedActive) return;
      count.textContent = `${serves} ${serves === 1 ? 'serving' : 'servings'}`;
      minus.disabled = serves <= 1;
      plus.disabled = serves >= MAX_SERVES;
      list.replaceChildren();
      for (const ing of recipe.ingredients || []) {
        const entry = refMap.get(ing.ref);
        const amount = ing.unmeasured ? NO_AMOUNT : scaledAmount(ing.quantity, ing.unit, serves / baseServes);
        const one = ing.unit === 'item' && (ing.unmeasured || amount === '1' || /^[¼½¾]$/.test(amount));
        const li = el('li', { class: 'recipe-ingredient' });
        li.appendChild(el('span', { class: 'recipe-ingredient-amount', text: amount }));
        li.appendChild(el('span', { class: 'recipe-ingredient-name', text: `${ingredientName(ing, entry, one)}${prepWords(ing)}` }));
        list.appendChild(li);
      }
    };
    minus.addEventListener('click', () => { if (serves > 1) { serves -= 1; paintIngredients(); } }, { signal });
    plus.addEventListener('click', () => { if (serves < MAX_SERVES) { serves += 1; paintIngredients(); } }, { signal });
    paintIngredients();
    ingSection.appendChild(servesNote);

    // ---- Opened from the plan: what goes on the shopping list (17 Oct) ----
    // The ingredients become the planned meal's own rows — exactly what the
    // list is built from — at the servings it is planned for. Each says
    // whether it is on the list; "Got it" takes it off for this meal (or
    // puts it on, when the pantry thought you had it); "Have some" takes
    // off only what you have. The list follows by itself (data/listSync.js).
    if (entryId) {
      const plannedIntro = el('p', { class: 'recipe-planned-intro', id: 'recipe-planned-intro' });
      const syncLine = el('p', { class: 'field-hint recipe-planned-sync', role: 'status' });
      ingSection.insertBefore(plannedIntro, list);
      ingSection.insertBefore(syncLine, list);
      plannedIntro.hidden = true;
      const stopSync = onListSync((result) => { if (!destroyed) syncLine.textContent = describeListSync(result); });
      signal.addEventListener('abort', stopSync);
      loadPlanned().catch((error) => console.error('Planned ingredients failed:', error));

      async function loadPlanned() {
        const [entryRes, household, stock, foodList] = await Promise.all([
          getPlanEntry(entryId), getHousehold(), listStock(), listFoods()
        ]);
        if (destroyed) return;
        if (!entryRes.ok || !stock.ok || !foodList.ok) {
          plannedIntro.hidden = false;
          plannedIntro.textContent = 'The shopping list for this meal could not be checked just now. The recipe is below as written.';
          return;
        }
        const entry = entryRes.data;
        if (!entry || isLeftover(entry)) {
          if (!entry) {
            plannedIntro.hidden = false;
            plannedIntro.textContent = 'This meal is no longer in the plan.';
          }
          return;
        }
        const ingRes = await ingredientsForEntries([entry], { awaitRepair: true });
        if (destroyed) return;
        const rows = ingRes.ok ? (ingRes.data || []).filter((r) => r.meal_id === entry.meal_id
          && !(r.option_group != null && r.is_selected === false) && r.foods && r.foods.id) : [];
        if (!rows.length) {
          plannedIntro.hidden = false;
          plannedIntro.textContent = 'This meal has no ingredients to shop for yet.';
          return;
        }
        const members = household && household.ok ? ((household.data && household.data.members) || []) : [];
        paintPlanned({ entry, rows, pantry: stock.data || [], foods: foodList.data || [], members });
      }

      function paintPlanned(ctx, focusId = null) {
        const { entry, rows } = ctx;
        const meal = entry.meals || {};
        const mealServes = Number(meal.default_serves) || baseServes;
        const plannedServes = servingsForEntry(entry, ctx.members);
        const scale = plannedServes / mealServes;
        const said = overridesFor(entry.id);
        const status = plannedStatus({ ...ctx, overrides: said, todayISO: todayIso() });
        const dayLabel = (DAYS.find((d) => d.value === entry.day_of_week) || {}).label || '';
        const slotLabel = (SLOT_WORDS[entry.slot] || entry.slot || '').toLowerCase();
        const weekWords = entry.week_start === nextWeekStart() ? 'next ' : '';

        plannedActive = true;
        serves = plannedServes; // cook mode follows the plan too
        stepper.hidden = true;
        // v34 (N3): the number the plate says, said first, where the amounts are.
        const forWords = `${plannedServes} ${plannedServes === 1 ? 'person' : 'people'}`;
        if (servesChip) servesChip.textContent = `For ${forWords}`;
        servesNote.textContent = `For ${forWords}, ${weekWords}${dayLabel} ${slotLabel}.${plannedServes !== mealServes ? ` The recipe is written for ${mealServes}; these amounts are for ${plannedServes}.` : ''} Change it on the plate.`;
        if (servesNote.parentNode !== ingSection || servesNote.previousSibling !== ingHead) ingSection.insertBefore(servesNote, list);
        const foodIds = [...new Set(rows.map((r) => r.foods.id))];
        const onList = foodIds.filter((id) => status.has(id)).length;
        plannedIntro.hidden = false;
        plannedIntro.textContent = `${onList} of ${foodIds.length} on the shopping list. Tap Got it for anything you already have.`;

        // "4 fillets", "2 tbsp", "300 g": amounts as you would shop for them.
        const wordsFor = (food) => (n, unit) => {
          if (unit === 'item') {
            const count = scaledAmount(n, 'item', 1);
            const label = food && food.item_label;
            if (!label) return count;
            return `${count} ${Number(n) > 1 ? pluralWord(label) : String(label).toLowerCase()}`;
          }
          return scaledAmount(n, unit, 1) || `0 ${unit}`;
        };
        const words = wordsFor(null);
        list.replaceChildren();
        list.classList.add('recipe-ingredients--planned');
        rows.forEach((row, index) => {
          const food = row.foods;
          const unmeasured = isUnmeasured(row);
          const amount = unmeasured ? NO_AMOUNT : scaledAmount(row.quantity_g, row.unit || 'g', scale);
          const one = row.unit === 'item' && (unmeasured || amount === '1' || /^[¼½¾]$/.test(amount));
          const name = ingredientName({ unit: row.unit, ref: '' }, food, one);
          const over = said[food.id] || null;
          const items = status.get(food.id) || [];
          const li = el('li', { class: 'recipe-ingredient recipe-ingredient--planned' });
          li.appendChild(el('span', { class: 'recipe-ingredient-amount', text: amount }));
          const bodyEl = el('div', { class: 'recipe-ingredient-body' });
          bodyEl.appendChild(el('span', { class: 'recipe-ingredient-name', text: name }));
          const statusId = `planned-status-${index}`;
          bodyEl.appendChild(el('p', { class: 'recipe-ingredient-status', id: statusId, text: plannedWords(items, over, wordsFor(food)) }));
          const buttons = el('div', { class: 'recipe-ingredient-actions' });
          const got = el('button', {
            type: 'button', class: 'btn btn-small planned-got', id: `planned-got-${index}`,
            'aria-pressed': String(items.length === 0), 'aria-label': `Got it: ${name}`,
            'aria-describedby': statusId
          });
          got.append(el('span', { class: 'planned-got-mark', 'aria-hidden': 'true', text: '✓' }), document.createTextNode(' Got it'));
          got.addEventListener('click', () => {
            const wasOff = items.length === 0;
            setOverride(entry.id, food.id, null);
            const auto = plannedStatus({ ...ctx, overrides: overridesFor(entry.id), todayISO: todayIso() });
            const autoOff = !auto.has(food.id);
            // A tap always flips it: off the list when it was on, on when it was off.
            if (wasOff && autoOff) setOverride(entry.id, food.id, { mode: 'buy' });
            if (!wasOff && !autoOff) setOverride(entry.id, food.id, { mode: 'have', amount: null });
            changed(ctx, food.id, name, got.id);
          }, { signal });
          const some = el('button', {
            type: 'button', class: 'btn btn-small btn-quiet planned-some', id: `planned-some-${index}`,
            'aria-haspopup': 'dialog', 'aria-label': `Have some ${name.toLowerCase()}: say how much`, text: 'Have some'
          });
          some.addEventListener('click', () => openHaveSome(ctx, row, name, scale, some), { signal });
          buttons.append(got, some);
          bodyEl.appendChild(buttons);
          li.appendChild(bodyEl);
          list.appendChild(li);
        });
        if (focusId) {
          const target = document.getElementById(focusId);
          if (target) target.focus();
        }
        return { status, words, wordsFor };
      }

      function changed(ctx, foodId, name, focusId) {
        const result = paintPlanned(ctx, focusId);
        const food = (ctx.rows.find((r) => r.foods.id === foodId) || {}).foods;
        const line = plannedWords(result.status.get(foodId) || [], overridesFor(ctx.entry.id)[foodId] || null, result.wordsFor(food));
        announce(`${name}. ${line}`);
        requestListSync();
      }

      function openHaveSome(ctx, row, name, scale, opener) {
        const food = row.foods;
        const unit = row.unit || 'g';
        const unitWord = unit === 'item' ? (food.item_label ? pluralWord(food.item_label) : 'items') : unit;
        const need = Math.round(Number(row.quantity_g) * scale * 100) / 100;
        const current = overridesFor(ctx.entry.id)[food.id];
        openDetailSheet({
          title: `How much ${name.toLowerCase()} do you have?`,
          returnFocusTo: opener,
          build(sheetBody, api) {
            const form = el('form', { class: 'planned-some-form' });
            const input = el('input', {
              id: 'planned-some-amount', type: 'number', inputmode: 'decimal', min: '0', step: 'any',
              'aria-describedby': 'planned-some-hint'
            });
            if (current && current.mode === 'have' && current.amount != null) input.value = String(current.amount);
            const row1 = el('div', { class: 'planned-some-row' });
            row1.append(input, el('span', { class: 'planned-some-unit', text: unitWord }));
            const save = el('button', { type: 'submit', class: 'btn btn-primary btn-block', text: 'Save' });
            const reset = el('button', { type: 'button', class: 'btn btn-block', text: 'Use the pantry as usual' });
            form.append(
              el('label', { for: 'planned-some-amount', text: `You have (${unitWord})` }),
              row1,
              el('p', { class: 'field-hint', id: 'planned-some-hint', text: `This meal needs ${need} ${unitWord}. Only the rest goes on the list.` }),
              save, reset
            );
            form.addEventListener('submit', (event) => {
              event.preventDefault();
              const value = input.value.trim() === '' ? 0 : Number(input.value);
              if (!Number.isFinite(value) || value < 0) {
                input.setAttribute('aria-invalid', 'true');
                announce('Enter an amount of zero or more.');
                return;
              }
              const done = setOverride(ctx.entry.id, food.id, value > 0 ? { mode: 'have', amount: value, unit } : null);
              if (!done.ok) { showToast('This phone would not save that.'); return; }
              api.close();
              changed(ctx, food.id, name, opener.id);
            });
            reset.addEventListener('click', () => {
              setOverride(ctx.entry.id, food.id, null);
              api.close();
              changed(ctx, food.id, name, opener.id);
            });
            sheetBody.appendChild(form);
            requestAnimationFrame(() => input.focus());
          }
        });
      }
    }

    if (recipe.swaps && recipe.swaps.length) {
      const swapList = el('ul', { class: 'recipe-swaps' });
      for (const sw of recipe.swaps) {
        swapList.appendChild(el('li', { text: `Instead of ${cookingName(sw.instead || '')}: ${sw.text}` }));
      }
      ingSection.append(el('h3', { text: 'Swaps' }), swapList);
    }

    const kit = kitList ? '' : describeEquipment(recipe);
    if (kit) {
      ingSection.appendChild(el('p', { class: 'field-hint', text: `You will probably need: ${kit}` }));
    }

    // ---- Method ----------------------------------------------------------
    const method = el('section', { class: 'recipe-page-section', 'aria-labelledby': 'recipe-method-h' });
    const methodHead = el('div', { class: 'recipe-section-head' });
    methodHead.appendChild(el('h2', { id: 'recipe-method-h', text: 'Method' }));
    const cookBtn = el('button', { type: 'button', class: 'btn btn-primary', text: 'Start cooking' });
    cookBtn.addEventListener('click', () => {
      // Cook mode reads ingredient rows; a library recipe's are built from
      // the reference file so its {{ing:…}} tokens resolve to amounts.
      const rows = (recipe.ingredients || []).map((ing) => ({
        quantity_g: ing.quantity, unit: ing.unit, foods: refMap.get(ing.ref) || { name: ing.ref }
      }));
      openCookMode({
        meal: { id: ownMeal ? ownMeal.id : kept ? `local:${kept.id}` : `library:${recipe.slug}`, name: recipe.name },
        steps: recipe.steps || [],
        ingredients: rows,
        scale: serves / baseServes
      });
    }, { signal });
    methodHead.appendChild(cookBtn);
    method.appendChild(methodHead);
    // ---- Simple / Full (1 Dec 2026) ----------------------------------
    // Only for a recipe written to the full standard: on any other the two
    // would look the same, and a switch that does nothing is a broken one.
    const fullDetail = isFullDetail(recipe);
    let level = readDetailLevel();
    const stepsWrap = el('div', { class: 'recipe-method-wrap' });
    if (fullDetail) {
      const levelGroup = el('div', { class: 'toggle-group recipe-detail-toggle', role: 'group', 'aria-label': 'How much detail' });
      const levelButtons = [['simple', 'Simple'], ['full', 'Full detail']].map(([value, label]) => {
        const b = el('button', { type: 'button', class: 'toggle-option', text: label });
        b.setAttribute('aria-pressed', String(level === value));
        b.addEventListener('click', () => {
          level = value;
          writeDetailLevel(value);
          for (const [v, btn] of levelButtons) btn.setAttribute('aria-pressed', String(v === value));
          paintMethod();
    if (fullDetail) repaintMethod = paintMethod;
    if (rewrittenSource && ownMeal) {
      const offer = el('div', { class: 'recipe-rewritten' });
      offer.appendChild(el('p', { text: 'This recipe has been rewritten in full detail: how long each step takes, how to do it, and what to look for. Your ingredients stay as they are.' }));
      const use = el('button', { type: 'button', class: 'btn', text: 'Use the new method' });
      use.addEventListener('click', async () => {
        use.disabled = true;
        const result = await useRewrittenMethod(ownMeal.id, rewrittenSource);
        if (destroyed) return;
        if (!result.ok) { use.disabled = false; showToast('That did not save. Check your connection and try again.'); return; }
        showToast('The new method is in.');
        window.dispatchEvent(new HashChangeEvent('hashchange'));
      }, { signal });
      offer.appendChild(use);
      method.appendChild(offer);
    }
          announce(value === 'full' ? 'Showing full detail' : 'Showing simple steps');
        }, { signal });
        levelGroup.appendChild(b);
        return [value, b];
      });
      method.appendChild(levelGroup);
    }
    method.appendChild(stepsWrap);
    // Full-detail steps restate their amounts, scaled, as cook mode does
    // (rule 3). Other recipes keep the names only, as they always have.
    const amountRows = (recipe.ingredients || []).map((ing) => ({
      quantity_g: ing.quantity, unit: ing.unit, foods: refMap.get(ing.ref) || { name: ing.ref }
    }));
    const detailText = (text) => resolveTokens(text, amountRows, serves / baseServes);
    const paintMethod = () => {
      stepsWrap.replaceChildren();
      let n = 1;
      const groups = fullDetail ? groupSteps(recipe.steps || []) : [{ name: '', steps: recipe.steps || [] }];
      groups.forEach((group, gi) => {
        if (group.name && groups.length > 1) {
          stepsWrap.appendChild(el('h3', { class: 'recipe-step-group', id: `recipe-group-${gi}`, text: group.name }));
        }
        const ol = el('ol', { class: 'recipe-method' });
        if (n > 1) ol.setAttribute('start', String(n));
        for (const step of group.steps) {
          n += 1;
          if (!fullDetail) {
            ol.appendChild(el('li', { class: 'recipe-step', text: stepText(step, refMap) }));
            continue;
          }
          const parts = stepParts(step, level);
          const li = el('li', { class: 'recipe-step recipe-step-full' });
          const line = el('p', { class: 'recipe-step-line' });
          line.appendChild(document.createTextNode(detailText(step.instruction)));
          if (parts.time) line.appendChild(el('span', { class: 'recipe-step-time', text: ` ${parts.time}` }));
          li.appendChild(line);
          if (parts.how) li.appendChild(el('p', { class: 'recipe-step-how', text: detailText(parts.how) }));
          if (parts.lookFor) {
            const look = el('p', { class: 'recipe-step-look' });
            look.appendChild(el('strong', { text: 'Look for: ' }));
            look.appendChild(document.createTextNode(detailText(parts.lookFor)));
            li.appendChild(look);
          }
          if (parts.note) li.appendChild(el('p', { class: 'recipe-step-note', text: detailText(parts.note) }));
          if (parts.technique) {
            const slot = el('p', { class: 'recipe-step-technique' });
            li.appendChild(slot);
            loadTechniques().then((map) => {
              const t = map.get(parts.technique);
              if (!t || destroyed) { slot.remove(); return; }
              const b = el('button', { type: 'button', class: 'btn btn-small', text: `How to: ${t.name.charAt(0).toLowerCase()}${t.name.slice(1)}`, 'aria-haspopup': 'dialog' });
              b.addEventListener('click', () => openTechnique(t, b), { signal });
              slot.appendChild(b);
            }).catch(() => slot.remove());
          }
          ol.appendChild(li);
        }
        stepsWrap.appendChild(ol);
      });
    };
    paintMethod();
    if (recipe.method_note) method.appendChild(el('p', { class: 'field-hint', text: recipe.method_note }));
    // 10 Dec 2026: on Free, a library recipe outside this month's ten keeps
    // its ingredients and loses its method, with one clear way to get it.
    // v31 (12 Dec 2026): Free chooses its own ten a month. With room left,
    // one tap opens the method and makes it one of the ten.
    if (libraryLocked) {
      const opened = Array.from(method.childNodes);
      const left = libraryLeft();
      if (left > 0) {
        const open = el('button', { type: 'button', class: 'btn btn-primary', text: 'Show the method' });
        open.addEventListener('click', () => {
          const res = claimLibrary(recipe.slug);
          if (!res.ok) { showHearthCard('library'); return; }
          libraryLocked = false;
          method.replaceChildren(...opened);
          announce(`Method open. ${res.left} of your ${FREE_LIMITS.libraryPerMonth} left this month.`);
          const h = method.querySelector('h2');
          if (h) { h.setAttribute('tabindex', '-1'); h.focus(); }
        });
        method.replaceChildren(
          el('h2', { id: 'recipe-method-h', text: 'Method' }),
          el('p', { text: `On Free you choose ${FREE_LIMITS.libraryPerMonth} library recipes a month to cook from. You have ${left} left this month; showing this method uses one.` }),
          open
        );
      } else {
        method.replaceChildren(
          el('h2', { id: 'recipe-method-h', text: 'Method' }),
          el('p', { text: `You’ve chosen your ${FREE_LIMITS.libraryPerMonth} library recipes for this month; ${FREE_LIMITS.libraryPerMonth} more on the 1st. Hearth opens every method.` }),
          methodUpgradeButton({ recipeName: recipe.name })
        );
      }
    }
    body.appendChild(method);
  })().catch((error) => {
    if (destroyed) return;
    console.error('Recipe page failed:', error);
    heading.textContent = 'Recipe unavailable';
    body.replaceChildren(el('p', { text: 'Something went wrong loading this recipe. Try again.' }));
  });

  return () => {
    destroyed = true;
    controller.abort();
  };
}

/** A technique's written how-to, in the slide-out sheet. */
export function openTechnique(t, returnFocusTo) {
  openDetailSheet({
    title: t.name,
    subtitle: t.what || '',
    returnFocusTo,
    build: (body) => {
      const ol = el('ol', { class: 'technique-steps' });
      for (const line of t.steps || []) ol.appendChild(el('li', { text: line }));
      body.appendChild(ol);
      if (t.look_for) {
        body.appendChild(el('h3', { text: 'What you are looking for' }));
        body.appendChild(el('p', { text: t.look_for }));
      }
      if (t.if_wrong) {
        body.appendChild(el('h3', { text: 'If it goes wrong' }));
        body.appendChild(el('p', { text: t.if_wrong }));
      }
    }
  });
}
