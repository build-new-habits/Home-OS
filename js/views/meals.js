// js/views/meals.js — 29 Nov 2026 v36
// v36: Add a ready meal at the top, with Import and Write your own.
// v35: Import a recipe, Write your own, What could I make? and the Community
// library at the top, above the list (Graeme, 29 Nov 2026). The list says
// when imported recipes were tidied (data/recipeRepair.js).
// v34: headed "My meals", with a way back to the Meals tab (Phase 34).
// v33: the action bar opens the full recipe editor; the quick form stays at #/meals-add.
// v32: #/meals?edit=<id> opens that meal's sheet (from the recipe page).
// P5: three screens — meals, meals-match, meals-add.
// v12: adding an ingredient now shows up IMMEDIATELY. The panel keeps its
// own DOM, so re-rendering the rows behind it changed nothing visible —
// indistinguishable from a button that does not work. See refreshOpenSheet.
// v11: an ingredient can be created FROM the recipe. Writing a recipe is
// not the moment to go and maintain a food library — a name and a category
// is enough, macros are nullable, and the totals already say what is not
// counted yet.
// v10: a recipe says whether you have the ingredients. That was the whole
// point of keeping a pantry, and until now nothing asked it.
// v9: RECIPES, and only recipes.
//
//   * The weekly-plan code is deleted. It lives in views/mealPlan.js.
//   * Recipes are one compact row each, opened in the slide-out panel with
//     their ingredients inside. A wall of full cards, each with a macro
//     table and an ingredient list, was unreadable past about six recipes.
//   * Favourites, so the ten things you actually cook are reachable.
//   * breakfast / lunch / dinner / snack / drink, filtered from the panel.
//   * Macros scale to a chosen number of servings, not just the recipe's
//     own default.
//
// The foods library is still in this file and comes out next; it is a
// separate concern with its own scanner and offline queue.
//
// ---- The weekly plan moved out (26 Aug 2026) ----
// It lives in views/mealPlan.js and its own route. This file no longer
// mounts or loads it. The plan-building functions below are DEAD CODE for
// exactly one commit — they come out with the recipe-card rework, which
// restructures this file anyway. Deleting 250 interleaved lines by hand in
// the same change that adds new behaviour is how a file gets corrupted;
// separating the two keeps each step verifiable.
// v8: the scanner dialog moved to components/scannerDialog.js so the pantry
// can scan a shelf too. Behaviour here is unchanged; only the dialog's
// construction left this file.
// v7: TWO fixes from real-device testing.
//
// 1. The scan's "confirm the category" block was a mutable flag cleared by
//    any `change` event. Android's native select fires `change` on dismissal
//    even when the same option is re-selected, so merely OPENING the
//    dropdown to look at it defeated the guard. Replaced with a sentinel:
//    after a scan a blank "Choose one" option is inserted and selected, so
//    the select genuinely HAS NO VALUE. `required` then does the work, and
//    no stray event can satisfy it. State you can see beats a flag you
//    cannot.
//
// 2. Category option labels carried their hint text inline ("Fresh food —
//    fruit, veg, meat, fish, dairy, bakery"). On a narrow Android picker
//    those wrap and cram together. Labels are now just the category name;
//    the hints live in the field hint below, where they have room.
// v6: after a SCAN the category is deliberately left UNCHOSEN.
//
// Open Food Facts gives macros but not a Home-OS category, and defaulting
// silently to 'food_ambient' would put scanned shampoo in the ingredient
// picker — the exact failure that column exists to prevent, discovered only
// mid-recipe. A wrong default is worse than no default, because nobody
// checks a field that already looks filled in. So a scan pre-selects OFF's
// suggestion where there is one, marks it as a guess, and refuses to save
// until the user has confirmed. One tap, on a form they are already reading.
//
// Also: picking millilitres or items for an ingredient whose food has no
// conversion factor now offers to fill it in there and then, rather than
// only reporting the gap after the totals come out wrong.
// v5: foods carry a CATEGORY, set here for the first time (revision 3 added
// the column; nothing wrote it, so every food was 'food_ambient' and the
// value was dead weight).
//
// Two consequences, both about scale. A real kitchen has hundreds of
// ingredients and a flat <select> of hundreds is unusable one-handed:
//   * The ingredient picker FILTERS to edible categories, so shower gel is
//     never offered mid-recipe. That is what the column is for.
//   * It has a type-ahead box and <optgroup> headings, because at that size
//     you know the name and want to type three letters, not navigate.
// v4: ingredient quantity inputs used min="0.1" with step="1". HTML
// validity requires (value - min) % step === 0, so that permitted ONLY
// 0.1, 1.1, 2.1 ... and the browser rejected 100 with "the two nearest
// valid values are 99.1 and 100.1". Every round number was unenterable.
// step is now "any". Found on a real device; see Tests/a11y.mjs, which now
// checks this because jsdom does not run constraint validation and the
// interaction trace bypasses it by setting values directly.
// v3 (schema revision 4): ingredients carry a unit (g/ml/item), and foods
// carry optional ml->g and item->g conversion factors. An ingredient whose
// unit cannot be converted is reported with WHY, not just as a gap.
// v2, pre-smoke-test: (a) a typed barcode that cannot be normalised is now
// reported instead of being silently dropped to null on save; (b) focus is
// restored after an inline quantity or servings edit, which previously
// re-rendered the list and dropped focus to <body>.
// Replaces the Phase 2 stub, whole. Three sections on one screen: the
// weekly plan, meals and their ingredients, and foods.
//
// ---- Accessibility decisions worth stating ----
// The weekly plan is a GRID OF RELATIONSHIPS — "porridge" means nothing
// without "Monday" and "breakfast" — so it is a real <table> with
// <th scope="col"> for slots and <th scope="row"> for days, not divs. Days
// are rows and slots are columns because five columns fit a phone and
// eight do not. The table sits in a labelled, focusable scroll region so it
// stays reachable by keyboard when it does overflow.
//
// The scanner is a camera viewfinder and therefore conveys nothing without
// sight. The <video> is aria-hidden and a role="status" line carries the
// whole state — scanning, found, not found, camera refused. Manual entry is
// reachable without touching the scanner at all.
//
// Macro figures always carry their unit in text. Nothing is colour-coded.
//
// ---- No-shame framing (principle 1) ----
// A meal with missing nutrition data is reported as a fact — "2 of 5
// ingredients have no nutrition data" — not as an error, and never in a
// warning colour. An empty plan cell reads "nothing planned", not as a gap
// someone has failed to fill.

import {
  // The library, its scanner and its offline queue live in views/foods.js.
  // Recipes need only the list, plus updateFood for the inline conversion
  // factor prompt — filling that in at the moment it is needed beats
  // sending the user to another page and back.
  listFoods, updateFood, createFood, isEdible, groupByCategory, FOOD_CATEGORIES
} from '../data/foods.js';
import {
  listMeals, listIngredients, groupByMeal, createMeal, updateMeal,
  countPlanEntries, countIngredients, deleteMeal,
  addIngredient, updateIngredient, removeIngredient,
  computeMacros, MACROS, INGREDIENT_UNITS, formatIngredientQuantity,
  groupIngredientOptions, optionLabel, selectOption, addAlternative,
  MEAL_TYPES, mealTypeLabel, setFavourite
} from '../data/meals.js';
import { isOffline } from '../lib/net.js';
import { createCard } from '../components/card.js';
import { confirmDialog } from '../components/confirmDialog.js';
import { showToast } from '../components/toast.js';
import { listStock } from '../data/pantry.js';
import { createLibraryPanel } from './meals/library.js';
import { stockForMeal, describeStockForMeal } from '../lib/shortfall.js';
import { openDetailSheet } from '../components/detailSheet.js';
import { ENTRY_UNITS, toStorage } from '../lib/units.js';
import { lookup, referencePatch } from '../data/foodReference.js';
import { getState } from '../lib/store.js';
import { listStepsForMeals, slugifyFoodName } from '../data/mealSteps.js';
import { createMethodSection } from './meals/method.js';
import { createIngredientBuilders } from './meals/ingredients.js';
import { emptyState } from '../components/emptyState.js';
import { createCookNowPanel } from './meals/cookNow.js';
import { tidyImported } from '../data/recipeRepair.js';
import { addItem } from '../data/shopping.js';
import { announce } from '../lib/a11y.js';

import { el } from '../lib/dom.js';
import { pageHeading } from '../lib/icons.js';
// Local element helper. Deliberately defined here rather than copied in from
// another view — the 18 Aug ReferenceError came from moving a helper between
// files without checking the destination defined it.
function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function field(labelText, inputEl, hintEl) {
  const wrap = el('div', { class: 'field' });
  const label = el('label', { for: inputEl.id, text: labelText });
  wrap.append(label, inputEl);
  if (hintEl) wrap.appendChild(hintEl);
  return wrap;
}

function numberInput(id, { min = '0', step = 'any' } = {}) {
  return el('input', { id, type: 'number', min, step, inputmode: 'decimal' });
}

/**
 * A food picker that stays usable at hundreds of ingredients.
 *
 * A type-ahead box narrows the list, and options are grouped by category
 * with <optgroup> so the native picker shows headings. `onlyEdible` keeps
 * non-food out of recipes.
 *
 * Returns { wrapper, select, refresh } — refresh() rebuilds from a new food
 * list without losing the current selection or the typed filter.
 */
function selectFrom(id, options, { includeBlank = null } = {}) {
  const select = el('select', { id });
  if (includeBlank !== null) {
    select.appendChild(el('option', { value: '', text: includeBlank }));
  }
  for (const option of options) {
    select.appendChild(el('option', { value: option.value, text: option.label }));
  }
  return select;
}

/**
 * Puts focus back on a control after a re-render has replaced it.
 * Ids are stable across renders, so the replacement is findable; the caret
 * is sent to the end so the user can keep typing.
 */
/** "12.5 g" / "340 kcal" / "not known" — the unit is always in the text. */
function formatMacro(value, unit, known) {
  if (!known) return 'not known';
  return `${Math.round(Number(value) * 10) / 10} ${unit}`;
}

// ---- P5: six jobs, three screens ---------------------------------------
// This page carried a filter, an ingredient search with three collapsible
// result groups, the recipe list, a pointer to the library, a full
// add-a-meal form and a link to Things you buy. Six jobs, one scroll — the
// last screen in the app still built that way.
//
//   meals        your recipes, and doors to the other two
//   meals-match  "What could I make?" — the pantry-matching screen
//   meals-add    the add form
//
// `section` selects which. One copy of the behaviour, three routes, exactly
// as the pantry and the shopping list are built.
export function render(mountEl, { section = 'list' } = {}) {
  const controller = new AbortController();
  const { signal } = controller;
  let destroyed = false;

  // ---- Worklist G1: ingredient builders live in their own module ----
  // See js/views/meals/ingredients.js. It does not fetch and does not
  // cache: macros, method.js and cookNow.js all read these rows, so they
  // keep ONE owner here and everything else is handed them.
  //
  // Rebuilt on every food load rather than held, because `foods` changes
  // and a builder closed over a stale list would offer foods that are gone.
  let ingredients = null;
  function rebuildIngredientBuilders() {
    ingredients = createIngredientBuilders({
      foods,
      signal,
      isDestroyed: () => destroyed,
      onChanged: () => loadMeals()
    });
  }

  // The scan currently running, so cleanup can release the camera.
  let scanController = null;
  let cameraRefused = false;

  let foods = [];
  let pantry = [];
  let pendingFoods = [];
  let meals = [];
  let ingredientsByMeal = new Map();
  // Phase 15: one read for every meal's steps, never one per meal.
  let stepsByMeal = new Map();
  // null until the first read, so the panel can say "reading" rather than
  // claiming an empty cupboard.
  let pantryStock = null;

  // Phase 34: "My meals", beside the Community library under the Meals tab.
  mountEl.appendChild(el('a', { class: 'back-link', href: '#/meals-home', text: 'Meals' }));
  mountEl.appendChild(pageHeading('My meals', 'meal'));

  const offlineNote = el('p', { class: 'field-hint' });
  offlineNote.hidden = true;
  mountEl.appendChild(offlineNote);

  function paintOfflineNote() {
    const off = isOffline();
    offlineNote.hidden = !off;
    if (off) {
      offlineNote.textContent =
        'You are offline. Foods you add will be saved on this device and uploaded later. '
        + 'Meals and the weekly plan need a connection, so those are paused for now.';
    }
  }

  // ================= Section: meals =================

  const mealsSection = el('section');
  // The <h1> two lines up already says "Meals". Saying it again was a
  // heading with nothing under it but itself.

  // ---- Filter ----
  // In the panel, not on the screen. The COUNT on the button is what keeps
  // hidden state from being silent — a filtered list that looks unfiltered
  // is how you conclude a recipe has vanished.
  const mealFilterRow = el('div', { class: 'filter-row' });
  const mealFilterBtn = el('button', { type: 'button', class: 'btn' });
  const mealFilterSummary = el('p', { class: 'field-hint', role: 'status' });
  mealFilterSummary.setAttribute('aria-live', 'polite');
  mealFilterRow.append(mealFilterBtn, mealFilterSummary);
  mealsSection.appendChild(mealFilterRow);
  mealFilterBtn.addEventListener('click', () => openMealFilterSheet(mealFilterBtn), { signal });

  // ---- Worklist G1: cook-from-pantry lives in its own module ----
  // See js/views/meals/cookNow.js. It is TOLD the data on update() rather
  // than reaching for it: three other features read the same meals and
  // ingredients, so one owner beats two copies that can disagree.
  const cookNowPanel = createCookNowPanel({ signal, isDestroyed: () => destroyed });
  // Mounted only on the matching page — see the section switch below.

  // 29 Nov 2026: says so when saved recipes were tidied (data/recipeRepair.js).
  const repairNote = el('p', { class: 'field-hint', role: 'status' });
  repairNote.hidden = true;

  const mealsList = el('ul', { class: 'recipe-rows' });
  mealsSection.appendChild(mealsList);

  // ---- Worklist G1: the library lives in its own module ----
  // See js/views/meals/library.js. It owns its DOM and its state; this view
  // gives it the three things it cannot know and gets a section back.
  const libraryPanel = createLibraryPanel({
    signal,
    isDestroyed: () => destroyed,
    onAdded: () => loadMeals()
  });
  const librarySection = libraryPanel.section;

  const addMealForm = el('form');
  addMealForm.setAttribute('aria-label', 'Add a meal');
  const mealNameInput = el('input', { id: 'new-meal-name', type: 'text' });
  mealNameInput.required = true;
  const mealServesInput = numberInput('new-meal-serves', { min: '1', step: '1' });
  mealServesInput.value = '4';
  mealServesInput.required = true;
  const mealFormError = el('p', { class: 'field-error', id: 'new-meal-error', role: 'alert' });
  mealFormError.hidden = true;
  const mealSubmit = el('button', { type: 'submit', class: 'btn btn-primary btn-block', text: 'Add meal' });

  // A <select>, never free text: meal_type carries a CHECK constraint, and
  // a rejected value comes back as an opaque database error.
  const mealTypeSelect = selectFrom('new-meal-type',
    MEAL_TYPES.map((t) => ({ value: t.value, label: t.label })),
    { includeBlank: 'Not said yet' });
  const mealTypeHint = el('p', {
    class: 'field-hint', id: 'new-meal-type-hint',
    text: 'What the recipe IS, not when you happen to eat it. Leave blank if unsure — '
      + 'half-filled labels filter worse than none.'
  });
  mealTypeSelect.setAttribute('aria-describedby', mealTypeHint.id);

  addMealForm.append(
    el('h3', { text: 'Add a meal' }),
    field('Meal name', mealNameInput),
    field('Usually serves', mealServesInput),
    field('Kind of meal', mealTypeSelect, mealTypeHint),
    mealFormError,
    mealSubmit
  );
  // librarySection and addMealForm are mounted by the section switch.

  addMealForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    mealFormError.hidden = true;
    if (!mealNameInput.value.trim()) {
      mealFormError.textContent = 'Give the meal a name.';
      mealFormError.hidden = false;
      mealNameInput.focus();
      return;
    }
    mealSubmit.disabled = true;
    const result = await createMeal({
      name: mealNameInput.value,
      default_serves: mealServesInput.value,
      meal_type: mealTypeSelect.value || null
    });
    mealSubmit.disabled = false;
    if (destroyed) return;
    if (!result.ok) {
      console.error('Failed to create a meal:', result.error);
      mealFormError.textContent = isOffline()
        ? 'Meals need a connection to save. This will work once you are back online.'
        : (result.error && result.error.message) || "Couldn't save that meal — try again.";
      mealFormError.hidden = false;
      return;
    }
    addMealForm.reset();
    mealServesInput.value = '4';
    mealTypeSelect.value = '';
    announce(`${result.data.name} added.`);
    await loadMeals();
  }, { signal });

  /** Stock lines to repaint when the servings change. */
  let stockRepaints = [];

  // ---- The open panel has to be rebuilt too -----------------------------
  // THE BUG THIS FIXES: adding an ingredient called loadMeals(), which
  // re-renders the ROWS BEHIND the panel. The panel holds its own DOM, so
  // nothing visibly changed until it was closed and reopened — which reads
  // exactly like a button that did not work.
  //
  // Third time this pattern has bitten (holidays twice, here once).
  // Anything that changes a meal must end with refreshOpenSheet().
  let openSheetMealId = null;
  let openSheetBody = null;

  function refreshOpenSheet() {
    // isConnected, not a flag: the panel can be dismissed by Escape or by
    // the backdrop, neither of which runs code in this view.
    if (!openSheetBody || !openSheetBody.isConnected) {
      openSheetMealId = null;
      openSheetBody = null;
      return;
    }
    const meal = meals.find((m) => m.id === openSheetMealId);
    if (!meal) return;

    // Where the user was, so a rebuild does not throw them to the top of
    // the panel mid-task (3.2.2).
    const active = document.activeElement;
    const activeId = active && active.id ? active.id : null;

    stockRepaints = [];
    openSheetBody.replaceChildren(buildMealCard(meal));

    if (activeId) {
      const again = document.getElementById(activeId);
      if (again && again.focus) {
        again.focus();
        return;
      }
    }
    // The field that had focus is gone — the add form clears after a save.
    // Land on the search box, where the next ingredient starts.
    const search = openSheetBody.querySelector('[id^="add-ingredient-"][id$="-filter"]');
    if (search && search.focus) search.focus();
  }

  function buildMealCard(meal) {
    const { article, body, actions } = createCard({
      title: meal.name, headingLevel: 3, className: 'meal-card'
    });
    article.dataset.mealId = meal.id;

    const rows = ingredientsByMeal.get(meal.id) || [];
    // How many you are cooking THIS time. Starts at the recipe's own
    // default and never writes back to it — that is a different fact.
    let serves = servesChoice.get(meal.id) || meal.default_serves;
    let macros = computeMacros(rows, { serves });

    body.appendChild(el('p', {
      class: 'chip',
      text: `Usually serves ${meal.default_serves} · ${rows.length} ingredient${rows.length === 1 ? '' : 's'}`
    }));

    // ---- How many are you cooking for? ----
    // The recipe's own default_serves is what it MAKES. This is how many you
    // want this time, and it only rescales the figures below — it never
    // writes back, because that would re-serve the recipe everywhere it is
    // planned.
    const scaler = el('div', { class: 'serves-scaler' });
    const scalerInput = numberInput(`serves-scale-${meal.id}`, { min: '1', step: '1' });
    scalerInput.value = String(serves);
    const scalerLabel = el('label', { for: scalerInput.id, text: 'Show figures for' });
    const scalerUnit = el('span', { class: 'field-hint', text: 'servings' });
    const scalerReset = el('button', {
      type: 'button', class: 'btn btn-small',
      text: `Back to ${meal.default_serves}`
    });
    scalerReset.setAttribute('aria-label', `Show figures for the usual ${meal.default_serves} servings`);
    scaler.append(scalerLabel, scalerInput, scalerUnit, scalerReset);
    body.appendChild(scaler);

    // ---- Macros, as a real table with units in the text ----
    const macroTable = el('table', { class: 'data-table' });
    macroTable.appendChild(el('caption', {
      text: `Nutrition for ${meal.name}, whole meal and per serving`
    }));
    const macroHead = el('thead');
    const macroHeadRow = el('tr');
    const perServingHead = el('th', { scope: 'col', text: `Per serving (of ${macros.serves})` });
    macroHeadRow.append(
      el('th', { scope: 'col', text: 'Nutrient' }),
      el('th', { scope: 'col', text: 'Whole meal' }),
      perServingHead
    );
    macroHead.appendChild(macroHeadRow);
    macroTable.appendChild(macroHead);

    const macroBody = el('tbody');
    const macroCells = new Map();
    for (const macro of MACROS) {
      const tr = el('tr');
      const total = el('td', {
        text: formatMacro(macros.totals[macro.key], macro.unit, macros.complete[macro.key])
      });
      const each = el('td', {
        text: formatMacro(macros.perServing[macro.key], macro.unit, macros.complete[macro.key])
      });
      tr.append(el('th', { scope: 'row', text: macro.label }), total, each);
      macroCells.set(macro.key, { total, each });
      macroBody.appendChild(tr);
    }
    macroTable.appendChild(macroBody);
    body.appendChild(macroTable);

    if (rows.length > 0) {
      // Named, not counted. "Short of milk" saves a trip to the cupboard;
      // "2 missing" does not.
      const stockLine = el('p', { class: 'field-hint' });
      const paintStock = () => {
        stockLine.textContent = describeStockForMeal(stockForMeal({
          ingredients: rows, pantry, foods,
          serves, defaultServes: meal.default_serves, todayISO: todayIso()
        }));
      };
      paintStock();
      body.appendChild(stockLine);
      stockRepaints.push(paintStock);
    }

    function repaintMacros() {
      macros = computeMacros(rows, { serves });
      perServingHead.textContent = `Per serving (of ${macros.serves})`;
      for (const macro of MACROS) {
        const cells = macroCells.get(macro.key);
        if (!cells) continue;
        cells.total.textContent =
          formatMacro(macros.totals[macro.key], macro.unit, macros.complete[macro.key]);
        cells.each.textContent =
          formatMacro(macros.perServing[macro.key], macro.unit, macros.complete[macro.key]);
      }
    }

    function setServes(next) {
      const value = Number(next);
      if (!Number.isInteger(value) || value < 1) {
        // Refuse rather than silently substitute: dividing by a bad number
        // would produce confident, wrong figures.
        scalerInput.value = String(serves);
        showToast('Servings must be a whole number, 1 or more.');
        return;
      }
      serves = value;
      servesChoice.set(meal.id, value);
      scalerInput.value = String(value);
      repaintMacros();
      // Cooking for more people changes what you are short of, so the stock
      // line has to move with it.
      for (const repaint of stockRepaints) repaint();
      announce(`Showing figures for ${value} serving${value === 1 ? '' : 's'}.`);
    }

    scalerInput.addEventListener('change', () => setServes(scalerInput.value), { signal });
    scalerReset.addEventListener('click', () => setServes(meal.default_serves), { signal });

    // Incomplete is stated plainly. A missing macro is never rounded to zero.
    if (rows.length === 0) {
      body.appendChild(el('p', {
        class: 'field-hint',
        text: 'No ingredients yet, so there is nothing to add up.'
      }));
    } else if (macros.incompleteCount > 0) {
      // Phase 11: the line is a BUTTON. Naming a gap and offering no way to
      // close it is how an honest sentence turns into wallpaper you stop
      // reading. Fix it where you noticed it.
      const gapBtn = el('button', {
        type: 'button',
        class: 'macro-gap-link',
        text: `${macros.incompleteCount} of ${macros.ingredientCount} ingredient`
          + `${macros.ingredientCount === 1 ? '' : 's'} `
          + `${macros.incompleteCount === 1 ? 'is' : 'are'} not counted here `
          + `(${macros.incompleteNames.join(', ')}), so these figures are incomplete `
          + 'rather than final. Tap to fill them in.'
      });
      gapBtn.addEventListener('click', () => openMacroGapSheet(macros, gapBtn), { signal });
      body.appendChild(gapBtn);
      // Say WHAT to fill in, not just that something is missing.
      for (const gap of macros.unconvertible) {
        body.appendChild(el('p', {
          class: 'field-hint',
          text: `${gap.name} is measured in ${gap.unit === 'item' ? 'items' : gap.unit}, but `
            + `${gap.reason}. Add it on that food to include it in these totals.`
        }));
      }
    }

    // Phase 13: averages are stated as fact, in the same quiet style as
    // everything else. No warning colour: an estimate is not a mistake.
    if (macros.estimatedCount > 0) {
      body.appendChild(el('p', {
        class: 'field-hint',
        text: `${macros.estimatedCount} of ${macros.ingredientCount} ingredient`
          + `${macros.ingredientCount === 1 ? '' : 's'} use typical values `
          + `(${macros.estimatedNames.join(', ')}). Scanning the packet replaces them with the real figures.`
      }));
    }

    if (rows.length > 0) {
      const list = el('ul', { class: 'ingredient-list' });
      // Phase 19: a group is ONE row naming the selected option, with a
      // control to change it. Five radio buttons per slot would turn a
      // six-ingredient lunch into a wall of thirty and bury the
      // ingredients that are not choices.
      for (const entry of groupIngredientOptions(rows)) {
        list.appendChild(entry.kind === 'group'
          ? ingredients.buildOptionGroupRow(meal, entry)
          : ingredients.buildIngredientRow(meal, entry.row));
      }
      body.appendChild(list);
    }

    body.appendChild(ingredients.buildAddIngredientForm(meal));
    // ---- Worklist G1: the method lives in its own module ----
    // See js/views/meals/method.js. It is given the ingredient rows rather
    // than fetching them: a step's {{ing:}} token resolves against them,
    // and they have one owner, which is not that module.
    body.appendChild(createMethodSection({
      meal,
      steps: stepsByMeal.get(meal.id) || [],
      ingredientRows: rows,
      pantryStock,
      signal,
      isDestroyed: () => destroyed,
      onChanged: () => loadMeals()
    }));

    const editWrap = el('div');
    body.appendChild(editWrap);

    const editBtn = el('button', { type: 'button', class: 'btn', 'aria-expanded': 'false' });
    editBtn.textContent = `Edit ${meal.name}`;
    editBtn.addEventListener('click', () => {
      const open = editBtn.getAttribute('aria-expanded') === 'true';
      if (open) {
        editWrap.replaceChildren();
        editBtn.setAttribute('aria-expanded', 'false');
        editBtn.textContent = `Edit ${meal.name}`;
        return;
      }
      editWrap.replaceChildren(buildMealEditForm(meal, () => {
        editWrap.replaceChildren();
        editBtn.setAttribute('aria-expanded', 'false');
        editBtn.textContent = `Edit ${meal.name}`;
      }));
      editBtn.setAttribute('aria-expanded', 'true');
      editBtn.textContent = `Close the edit form for ${meal.name}`;
    }, { signal });
    actions.appendChild(editBtn);

    const deleteBtn = el('button', { type: 'button', class: 'btn btn-danger' });
    deleteBtn.textContent = `Delete ${meal.name}`;
    deleteBtn.addEventListener('click', () => onDeleteMeal(meal), { signal });
    actions.appendChild(deleteBtn);

    return article;
  }

  /**
   * Offers the missing conversion factor inline, at the moment it is needed.
   *
   * Reporting "no weight per millilitre is recorded" after the totals come
   * out wrong is honest but useless — the user is looking at a recipe, not a
   * food record, and would have to navigate away and come back. This puts
   * the one number they need in front of them where they are.
   */
  /**
   * Phase 11. Lists exactly the ingredients whose food has no nutrition
   * data, each with a way to fix it.
   *
   * Two routes out, because there are two reasons a food is empty: nobody
   * has typed the figures (Edit), or nobody has scanned the packet (Scan,
   * which is faster and more accurate when the thing has a barcode).
   */
  function openMacroGapSheet(macros, returnFocusTo) {
    openDetailSheet({
      title: 'Missing nutrition data',
      subtitle: `${macros.incompleteCount} of ${macros.ingredientCount} ingredients`,
      returnFocusTo,
      build(sheetBody) {
        sheetBody.appendChild(el('p', {
          class: 'field-hint',
          text: 'These are left out of the totals rather than counted as zero. '
            + 'Filling any of them in updates every meal that uses it.'
        }));

        const list = el('ul', { class: 'plain-list' });
        for (const gap of macros.incompleteFoods) {
          const item = el('li', { class: 'macro-gap-row' });
          item.appendChild(el('span', { class: 'macro-gap-name', text: gap.name }));

          const actions = el('div', { class: 'macro-gap-actions' });
          const edit = el('button', {
            type: 'button', class: 'btn btn-small',
            text: 'Edit'
          });
          edit.setAttribute('aria-label', `Edit ${gap.name}`);
          edit.addEventListener('click', () => {
            // The Foods screen owns the food form. Sending you there beats
            // a second, subtly different editor living in here.
            window.location.hash = gap.id ? `#/foods?food=${gap.id}` : '#/foods';
          }, { signal });
          actions.appendChild(edit);
          item.appendChild(actions);
          list.appendChild(item);
        }
        sheetBody.appendChild(list);

        sheetBody.appendChild(el('p', {
          class: 'field-hint',
          text: 'On the Foods screen you can scan the packet instead of typing, '
            + 'which fills the figures in for you.'
        }));
      }
    });
  }


  /**
   * Phase 15. The method: a cook button, the step list, and an editor.
   *
   * Collapsed behind a <details> because most visits to a meal card are to
   * check an ingredient or plan a week, not to read eleven steps.
   */

  /**
   * One collapsed row for a slot with alternatives.
   *
   * The picker shows each option's calorie figure alongside, so the choice
   * is informed rather than a name-only guess. Selecting recomputes
   * immediately with no save step — watching protein move when you pick
   * tuna over hummus is the feature.
   */

  /**
   * Phase 14. Three bands, ranked by how little you would have to buy.
   *
   * Scoring happens in memory over data already fetched. A query per meal
   * would not survive the 300-recipe library, and the Phase 9 dashboard
   * already carries a flagged concern about volume.
   */

  /**
   * Phase 16. Loads the library the first time it is opened, never before.
   *
   * Fetching several cuisine files on page load would cost bandwidth for a
   * panel most visits never open.
   */
  /**
   * Asks once whether to take the ingredients out of the cupboard.
   *
   * Declining is fine and is never mentioned again. Nothing here nags.
   */
  /**
   * Editing a step in place.
   *
   * Same fields and the same live style checker as adding one — a step
   * edited by hand must not be able to break rules a step added by hand
   * cannot.
   */
  function buildMealEditForm(meal, onDone) {
    const form = el('form');
    form.setAttribute('aria-label', `Edit ${meal.name}`);
    const nameInput = el('input', { id: `edit-meal-name-${meal.id}`, type: 'text' });
    nameInput.value = meal.name;
    const servesInput = numberInput(`edit-meal-serves-${meal.id}`, { min: '1', step: '1' });
    servesInput.value = String(meal.default_serves);
    const error = el('p', { class: 'field-error', role: 'alert' });
    error.hidden = true;

    const save = el('button', { type: 'submit', class: 'btn btn-primary', text: 'Save changes' });
    const cancel = el('button', { type: 'button', class: 'btn', text: 'Cancel' });
    cancel.addEventListener('click', () => onDone(), { signal });

    const typeSelect = selectFrom(`edit-meal-type-${meal.id}`,
      MEAL_TYPES.map((t) => ({ value: t.value, label: t.label })),
      { includeBlank: 'Not said yet' });
    typeSelect.value = meal.meal_type || '';

    form.append(
      field('Meal name', nameInput),
      field('Usually serves', servesInput),
      field('Kind of meal', typeSelect),
      error,
      el('div', { class: 'card-actions' }, [save, cancel])
    );

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      error.hidden = true;
      save.disabled = true;
      const result = await updateMeal(meal.id, {
        name: nameInput.value,
        default_serves: servesInput.value,
        meal_type: typeSelect.value || null
      });
      save.disabled = false;
      if (destroyed) return;
      if (!result.ok) {
        console.error('Failed to update a meal:', result.error);
        error.textContent = (result.error && result.error.message) || "Couldn't save those changes — try again.";
        error.hidden = false;
        return;
      }
      announce(`${result.data.name} updated.`);
      onDone();
      await loadMeals();
    }, { signal });

    return form;
  }

  async function onDeleteMeal(meal) {
    const [planCount, ingredientCount] = await Promise.all([
      countPlanEntries(meal.id),
      countIngredients(meal.id)
    ]);
    if (destroyed) return;
    if (!planCount.ok || !ingredientCount.ok) {
      console.error('Failed to count what depends on a meal:', planCount.error || ingredientCount.error);
      showToast("Couldn't check what this meal is used in — try again.");
      return;
    }

    // weekly_meal_plan.meal_id is ON DELETE RESTRICT, so the database will
    // refuse. The count is reported BEFORE the attempt rather than as a raw
    // foreign-key error afterwards (schema.md §2).
    if (planCount.data > 0) {
      await confirmDialog({
        title: `${meal.name} is in the weekly plan`,
        message: `It is planned ${planCount.data} time${planCount.data === 1 ? '' : 's'} this week. `
          + 'Take it off the plan first, then it can be deleted.',
        confirmLabel: 'OK',
        cancelLabel: 'Close'
      });
      return;
    }

    // meal_ingredients CASCADE with the meal, so the confirm names what else goes.
    const cascadeNote = ingredientCount.data > 0
      ? ` This also removes its ${ingredientCount.data} ingredient`
        + `${ingredientCount.data === 1 ? '' : 's'} (the foods themselves are kept).`
      : '';
    const confirmed = await confirmDialog({
      title: `Delete ${meal.name}?`,
      message: `This can't be undone.${cascadeNote}`,
      confirmLabel: 'Delete',
      cancelLabel: 'Cancel'
    });
    if (!confirmed || destroyed) return;

    const result = await deleteMeal(meal.id);
    if (destroyed) return;
    if (!result.ok) {
      console.error('Failed to delete a meal:', result.error);
      showToast("Couldn't delete that meal — check your connection and try again.");
      return;
    }
    announce(`${meal.name} deleted.`);
    await loadMeals();
    if (!destroyed) await loadPlan();
  }

  // ================= Recipes: rows, filters, favourites =================

  /** Servings chosen for a recipe in this session, keyed by meal id. */
  const servesChoice = new Map();

  const mealFilters = { types: new Set(), favouritesOnly: false, term: '' };

  function activeMealFilterCount() {
    return mealFilters.types.size
      + (mealFilters.favouritesOnly ? 1 : 0)
      + (mealFilters.term ? 1 : 0);
  }

  function paintMealFilterButton() {
    const count = activeMealFilterCount();
    mealFilterBtn.textContent = count === 0 ? 'Filter' : `Filter (${count})`;
    mealFilterBtn.setAttribute('aria-label', count === 0
      ? 'Filter recipes'
      : `Filter recipes, ${count} filter${count === 1 ? '' : 's'} on`);
  }

  function openMealFilterSheet(returnFocusTo) {
    openDetailSheet({
      title: 'Filter recipes',
      subtitle: 'Nothing is deleted — this only changes what is shown.',
      returnFocusTo,
      build: (body, { close }) => {
        const search = el('input', { id: 'meal-filter-search', type: 'search', autocomplete: 'off' });
        search.value = mealFilters.term;
        search.placeholder = 'Type part of a name';
        search.addEventListener('input', () => {
          mealFilters.term = search.value.trim();
          paintMealFilterButton();
          renderMeals();
        }, { signal });
        body.appendChild(field('Search by name', search));

        const favRow = el('div', { class: 'field field-checkbox' });
        const favCb = el('input', { id: 'meal-filter-fav', type: 'checkbox' });
        favCb.checked = mealFilters.favouritesOnly;
        const favLabel = el('label', { for: favCb.id, text: 'Favourites only' });
        favCb.addEventListener('change', () => {
          mealFilters.favouritesOnly = favCb.checked;
          paintMealFilterButton();
          renderMeals();
        }, { signal });
        favRow.append(favCb, favLabel);
        body.appendChild(favRow);

        const typeSet = el('fieldset');
        typeSet.appendChild(el('legend', { text: 'Kind of meal' }));
        // "Unclassified" is offered as a filter of its own: it is a real
        // state, and being able to find what still needs labelling is how a
        // half-filled classification gets finished.
        const options = [...MEAL_TYPES, { value: '', label: 'Unclassified' }];
        for (const option of options) {
          const row = el('div', { class: 'field field-checkbox' });
          const cb = el('input', { id: `meal-filter-type-${option.value || 'none'}`, type: 'checkbox' });
          cb.checked = mealFilters.types.has(option.value);
          const label = el('label', { for: cb.id, text: option.label });
          cb.addEventListener('change', () => {
            if (cb.checked) mealFilters.types.add(option.value);
            else mealFilters.types.delete(option.value);
            paintMealFilterButton();
            renderMeals();
          }, { signal });
          row.append(cb, label);
          typeSet.appendChild(row);
        }
        body.appendChild(typeSet);

        const clear = el('button', { type: 'button', class: 'btn', text: 'Clear all filters' });
        clear.addEventListener('click', () => {
          mealFilters.types.clear();
          mealFilters.favouritesOnly = false;
          mealFilters.term = '';
          paintMealFilterButton();
          renderMeals();
          announce('Filters cleared.');
          close();
        }, { signal });
        body.appendChild(clear);
      }
    });
  }

  function mealPasses(meal) {
    if (mealFilters.favouritesOnly && !meal.is_favourite) return false;
    if (mealFilters.types.size > 0 && !mealFilters.types.has(meal.meal_type || '')) return false;
    if (mealFilters.term && !(meal.name || '').toLowerCase().includes(mealFilters.term.toLowerCase())) {
      return false;
    }
    return true;
  }

  function renderMeals() {
    mealsList.replaceChildren();
    paintMealFilterButton();

    if (meals.length === 0) {
      // Phase 28. Two ways in, and the cheaper one first: browsing the
      // library is one tap, writing a recipe is a job.
      const emptyItem = el('li', { class: 'recipe-row' });
      emptyItem.appendChild(emptyState({
        body: 'Your recipes live here. Each one knows its ingredients, '
          + 'so the shopping list can work itself out.',
        actionLabel: 'Browse the recipe library',
        onAction: () => {
          libraryPanel.open();
        },
        why: 'Or write your own below — there is no wrong way round.'
      }));
      mealsList.appendChild(emptyItem);
      mealFilterSummary.textContent = '';
      return;
    }

    // Favourites first, then alphabetical. Being quick to reach is the whole
    // point of marking one.
    const visible = meals.filter(mealPasses).sort((a, b) => {
      if (!!b.is_favourite !== !!a.is_favourite) return b.is_favourite ? 1 : -1;
      return (a.name || '').localeCompare(b.name || '');
    });

    if (visible.length === 0) {
      mealsList.appendChild(el('li', {
        class: 'recipe-row',
        text: 'Nothing matches the current filters.'
      }));
    }

    for (const meal of visible) mealsList.appendChild(buildRecipeRow(meal));

    mealFilterSummary.textContent = activeMealFilterCount() > 0
      ? `${visible.length} of ${meals.length} recipe${meals.length === 1 ? '' : 's'} shown.`
      : `${meals.length} recipe${meals.length === 1 ? '' : 's'}.`;
  }

  /** One line per recipe: name, kind, ingredient count, and a star. */
  function buildRecipeRow(meal) {
    const rows = ingredientsByMeal.get(meal.id) || [];
    const item = el('li', { class: 'recipe-row' });

    const open = el('button', { type: 'button', class: 'recipe-row-open' });
    const text = el('span', { class: 'recipe-row-text' });
    text.appendChild(el('span', { class: 'recipe-row-name', text: meal.name }));
    const bits = [mealTypeLabel(meal.meal_type), `serves ${meal.default_serves}`];
    if (rows.length === 0) {
      bits.push('no ingredients yet');
    } else {
      const stock = stockForMeal({
        ingredients: rows, pantry, foods,
        serves: meal.default_serves, defaultServes: meal.default_serves,
        todayISO: todayIso()
      });
      // The one fact worth knowing before you commit to cooking it.
      bits.push(`${stock.inStock} of ${stock.total} in the pantry`);
    }
    text.appendChild(el('span', { class: 'recipe-row-meta', text: bits.join(' · ') }));
    open.append(text, el('span', { class: 'stock-row-chevron', 'aria-hidden': 'true', text: '›' }));
    open.setAttribute('aria-label', `${meal.name}, ${bits.join(', ')}. Open recipe.`);
    open.addEventListener('click', () => openMealSheet(meal, open), { signal });

    // The star is a toggle with a spoken state, never a colour on its own.
    const star = el('button', { type: 'button', class: 'btn favourite-toggle' });
    paintStar(star, meal);
    star.addEventListener('click', () => toggleFavourite(meal, star), { signal });

    item.append(open, star);
    return item;
  }

  function paintStar(btn, meal) {
    const on = !!meal.is_favourite;
    btn.textContent = on ? '★' : '☆';
    btn.setAttribute('aria-pressed', String(on));
    btn.setAttribute('aria-label', on
      ? `${meal.name} is a favourite. Remove it from favourites.`
      : `Make ${meal.name} a favourite.`);
  }

  async function toggleFavourite(meal, btn) {
    const next = !meal.is_favourite;
    // Optimistic: a star tap is trivial and should feel instant. Rolled back
    // only if the write outright fails.
    meal.is_favourite = next;
    paintStar(btn, meal);

    const result = await setFavourite(meal.id, next);
    if (destroyed) return;
    if (!result.ok) {
      meal.is_favourite = !next;
      paintStar(btn, meal);
      console.error('Failed to change a favourite:', result.error);
      showToast("Couldn't save that — try again.");
      return;
    }
    announce(next ? `${meal.name} added to favourites.` : `${meal.name} removed from favourites.`);
    renderMeals();
  }

  /** The whole recipe — macros, ingredients, edit, delete — in the panel. */
  function openMealSheet(meal, returnFocusTo) {
    openDetailSheet({
      title: meal.name,
      subtitle: `${mealTypeLabel(meal.meal_type)} · serves ${meal.default_serves}`,
      returnFocusTo,
      build: (body) => {
        // Tracked so refreshOpenSheet() can rebuild THIS panel when the
        // meal changes. Without it, a saved change is invisible until the
        // panel is closed and reopened.
        openSheetMealId = meal.id;
        openSheetBody = body;
        stockRepaints = [];
        body.appendChild(buildMealCard(meal));
      }
    });
  }

  /**
   * Foods, for the ingredient picker only.
   *
   * The library and its scanner live in views/foods.js now. This view still
   * needs the LIST, because an ingredient has to point at a real food.
   * Queued (offline) foods are deliberately excluded: they have no id yet,
   * so an ingredient could not reference one.
   */
  async function loadFoods() {
    // The pantry is fetched alongside, so a recipe can answer "do I have
    // this?" without a request per recipe.
    const [result, stock] = await Promise.all([listFoods(), listStock()]);
    if (destroyed) return;
    pantry = stock.ok ? stock.data : [];
    if (!stock.ok) console.error('Failed to load the pantry for stock checks:', stock.error);
    if (!result.ok) {
      console.error('Failed to load foods:', result.error);
      foods = [];
      renderMeals();
      return;
    }
    foods = result.data;
    // The builders close over `foods`, so they are rebuilt whenever it
    // changes. A builder holding a stale list would offer foods that have
    // since been deleted.
    rebuildIngredientBuilders();
    renderMeals();
    // A food created from inside the panel must appear in the panel's own
    // picker, not only in the list behind it.
    refreshOpenSheet();
  }

  async function loadMeals() {
    const [mealResult, ingredientResult] = await Promise.all([listMeals(), listIngredients()]);
    if (destroyed) return;
    if (!mealResult.ok) {
      console.error('Failed to load meals:', mealResult.error);
      mealsList.replaceChildren(el('p', {
        class: 'view-status',
        text: "Couldn't load your meals. Check your connection, then reload this page."
      }));
      return;
    }
    meals = mealResult.data;

    // Steps come after the meals, because the query needs their ids. One
    // read for all of them — a query per meal would not survive a library
    // of 300 recipes.
    const stepResult = await listStepsForMeals(meals.map((m) => m.id));
    if (destroyed) return;
    if (stepResult.ok) {
      stepsByMeal = stepResult.data;
    } else {
      console.error('Failed to load method steps:', stepResult.error);
      stepsByMeal = new Map();
    }

    const stockResult = await listStock();
    if (destroyed) return;
    pantryStock = stockResult.ok ? stockResult.data : [];

    if (ingredientResult.ok) {
      ingredientsByMeal = groupByMeal(ingredientResult.data);
    } else {
      console.error('Failed to load ingredients:', ingredientResult.error);
      ingredientsByMeal = new Map();
    }
    renderMeals();
    cookNowPanel.update({
      meals, ingredientsByMeal, pantryStock,
      rotationMode: Boolean((getState().settings || {}).rotation_mode)
    });
    // The panel holds its own DOM. Without this, a change made inside it is
    // invisible until it is closed and reopened.
    refreshOpenSheet();
  }

  /** A door, matching every other hub in the app. */
  function hubTile(path, title, blurb) {
    const item = el('li', { class: 'hub-item' });
    const link = el('a', { class: 'hub-link', href: `#/${path}` });
    const text = el('span', { class: 'hub-text' });
    text.appendChild(el('span', { class: 'hub-title', text: title }));
    text.appendChild(el('span', { class: 'hub-blurb', text: blurb }));
    link.append(text, el('span', { class: 'hub-chevron', 'aria-hidden': 'true', text: '›' }));
    item.appendChild(link);
    return item;
  }

  // ---- Which of the three screens this mount is -----------------------
  if (section === 'match') {
    mountEl.replaceChildren();
    mountEl.appendChild(pageHeading('What could I make?', 'meal'));
    mountEl.appendChild(el('p', {
      class: 'field-hint',
      text: 'Built from what is in your cupboards right now.'
    }));
    mountEl.appendChild(cookNowPanel.section);
    mountEl.appendChild(el('a', {
      class: 'btn btn-quiet', href: '#/meals', text: 'Back to your meals'
    }));
  } else if (section === 'add') {
    mountEl.replaceChildren();
    mountEl.appendChild(pageHeading('Add a meal', 'meal'));
    mountEl.appendChild(addMealForm);
    mountEl.appendChild(librarySection);
    mountEl.appendChild(el('a', {
      class: 'btn btn-quiet', href: '#/meals', text: 'Back to your meals'
    }));
  } else {
    // 29 Nov 2026: the ways in come first, then the list.
    const top = el('div', { class: 'meals-top' });
    top.append(
      el('a', { class: 'btn btn-primary btn-block meals-top-action', href: '#/recipe-import', text: 'Import a recipe' }),
      el('a', { class: 'btn btn-block meals-top-action', href: '#/recipe-edit', text: 'Write your own recipe' }),
      el('a', { class: 'btn btn-block meals-top-action', href: '#/ready-meal', text: 'Add a ready meal' }),
      el('ul', { class: 'hub-list' }, [
        hubTile('meals-match', 'What could I make?',
          'Recipes you could cook from the cupboards right now.'),
        hubTile('library', 'Community library',
          'Recipes to add from, ready to cook.')
      ])
    );
    mealsSection.insertBefore(top, mealsSection.firstChild);
    mealsSection.insertBefore(repairNote, top.nextSibling);
    mountEl.append(mealsSection);
    tidyImported().then((result) => {
      if (destroyed || !result || !result.fixed) return;
      repairNote.hidden = false;
      repairNote.textContent = `Tidied ${result.fixed} ingredient${result.fixed === 1 ? '' : 's'} in ${result.meals} of your recipe${result.meals === 1 ? '' : 's'}, so their amounts and nutrition count.`;
      loadMeals();
    }).catch(() => {});
  }

  paintOfflineNote();

  function onConnectionChange() {
    if (!destroyed) paintOfflineNote();
  }
  window.addEventListener('online', onConnectionChange);
  window.addEventListener('offline', onConnectionChange);

  // Reconnection: data/foods.js flushes its queue on the same event, so give
  // it a moment to settle before re-reading, otherwise a food that has just
  // synced is still missing from the ingredient picker.
  let reconcileTimer = null;
  function onOnline() {
    clearTimeout(reconcileTimer);
    reconcileTimer = setTimeout(() => {
      if (!destroyed) loadFoods();
    }, 1200);
  }
  window.addEventListener('online', onOnline);

  (async () => {
    await loadFoods();
    if (destroyed) return;
    await loadMeals();
    if (destroyed) return;
    // #/meals?edit=<id> — "Change this meal" on the recipe page lands here
    // with that meal already open, not at the top of a long list.
    const editMatch = String(window.location.hash || '').match(/[?&]edit=([0-9a-z-]+)/i);
    const toEdit = editMatch ? meals.find((m) => String(m.id) === editMatch[1]) : null;
    if (toEdit) openMealSheet(toEdit, null);
  })();

  return () => {
    destroyed = true;
    clearTimeout(reconcileTimer);
    // Release the camera even if the user navigates away mid-scan.
    if (scanController) scanController.abort();
    window.removeEventListener('online', onConnectionChange);
    window.removeEventListener('offline', onConnectionChange);
    window.removeEventListener('online', onOnline);
    controller.abort();
  };
}
