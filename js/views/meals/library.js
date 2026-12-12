// js/views/meals/library.js — 12 Dec 2026 v16
// v16: Free chooses its own ten a month; nothing looks locked until they are chosen.
// v15: branches (Dinners, Lunches, Breakfasts, Starters, Puddings, Baking, Snacks,
//      Drinks, Sides, Seasons) and their types; where you are kept in the address
//      and put back on return; a search leads with recipes named for it.
// v14: four quick chips and Favourites on show; the rest under More filters.
// v13 (persona trace J6, 12 Dec 2026): ?collection= opens on a collection; 40 at a time with "Show 40 more"
// (every match at once made a page 537,030 px long), and with no search,
// photographed recipes come first: inspiration is pictures.
// v12 (Graeme, 10 Dec 2026): Healthy meals and Bake & make collections, a
// calories cap, High protein, High fibre and Kids can help; every row shows
// Library, £, knives, prep and cook and kcal (data/recipeTags.js). Free
// searches the whole library: this month's ten come with their method and
// can be saved (5 at most); the rest offer "Upgrade to Hearth for method".
// v11: Basics chip: every vegetable, potato, grain and simple main, in full.
// v10: Sauces, sides and parts: parts of dishes on their own (parts.json).
// v9: How it's cooked: roast, oven-baked, traybake, one pot, on the hob,
// pan-fried, stir-fry, grilled, slow-cooked, steamed, microwave, no cooking,
// each with its count (Phase 43).
// v8: Free sees this month's ten recipes, with what Hearth opens (Phase 36a).
// v7: quick filters (vegetarian, vegan, 30 minutes or less, puddings); the
// rest fold under More filters; rows show time instead of a step count.
// v6: a photo or meal-colour tile beside each recipe.
// v5: Course filter (starters, mains, puddings); drinks under Meal time.
// v4: the blurb no longer counts its recipes.
// v3: a recipe name links to its own page (#/recipe?r=slug).
// v2: favourites have somewhere to show up.
// Worklist G1, first extraction. The recipe library panel.
//
// ---- Why this one first ----
// meals.js is 2,421 lines holding seven features, and the note from Phase
// 29 stands: splitting it means threading a context object through
// everything, which is a large mechanical change with real regression risk.
//
// So it is done one feature at a time, smallest coupling first, with the
// gates run between each. The library was the obvious start: it touches
// four pieces of state that nothing else reads.
//
// ---- The interface ----
// This module owns its own DOM and its own state. The parent gives it three
// things it genuinely cannot know — whether the view has been torn down, an
// abort signal, and what to do after a recipe is added — and gets back a
// section to append. No shared mutable state crosses the boundary, which is
// the whole point: a context object full of `let` would have moved the
// tangle rather than removed it.

import { el } from '../../lib/dom.js';
import { COURSES } from '../../data/courses.js';
import { METHODS } from '../../data/cookingMethods.js';
import { estimateRecipeTime } from '../../lib/recipeTime.js';
import { loadImages } from '../../data/recipeImages.js';
import { recipePhoto } from '../../components/recipePhoto.js';
import { announce } from '../../lib/a11y.js';
import { showToast } from '../../components/toast.js';
// libraryDetail.js is no longer opened from this list (v3, 3 Oct 2026); the
// recipe has its own page. The sheet module is kept, not deleted.
// A literal, so the orphan gate can see the route is linked from here.
const RECIPE_ROUTE = '#/recipe';
import {
  loadAllRecipes, filterRecipes, existingLibraryRefs, addLibraryRecipe, describeAdd, methodsCached
} from '../../data/recipeLibrary.js';
import { listRecipeNotes } from '../../data/recipeNotes.js';
import { loadHearth, isHearth, libraryMine, libraryLeft, claimLibrary, FREE_LIMITS } from '../../data/hearth.js';
import { showHearthCard } from '../../components/hearthCard.js';
import { loadTags, COLLECTIONS, KCAL_CAPS, inCollection, hasFlag, collectionsForTerm, cardMarks } from '../../data/recipeTags.js';
import { methodUpgradeButton } from '../../data/upgradeLink.js';
import { BRANCHES, branchOf, describe as describeRecipe, inBranch, branchForCollection } from '../../data/libraryBranches.js';

/**
 * @param {{
 *   signal: AbortSignal,
 *   isDestroyed: () => boolean,
 *   onAdded: () => Promise<void>
 * }} options
 */
export function createLibraryPanel({ signal, isDestroyed, onAdded, ownPage = false, course = '' }) {
  let libraryRecipes = [];
  let libraryImages = new Map();
  let libraryOwned = new Map();
  // ---- Favourites, 10 Sep 2026 ----
  // Device test: "no way to find favourites". Revision 25 gave the library
  // a heart and a note box and then no way to use either — a favourite you
  // cannot filter by is a tap that goes nowhere, which is worse than no
  // heart at all.
  let libraryNotes = new Map();
  let libraryLoaded = false;
  let libraryTags = new Map();
  let libraryOpenSet = null; // Free: this month's ten, with their method
  const libraryFilters = {
    quick: false, parts: 'search', term: '', cuisine: '', budget_tier: '', default_slot: '', course: COURSES.some((c) => c.value === course) ? course : '', dietary: [], method: '',
    favouritesOnly: false,
    collection: '', kcalCap: '', highProtein: false, highFibre: false, kids: false,
    branch: '', type: ''
  };
  // v15 (Graeme, 12 Dec 2026): on its own page the library keeps where you
  // are (branch, type, search) in its address, so Back from a recipe brings
  // you back to it, not to the very beginning.
  if (ownPage) {
    try {
      const q = new URLSearchParams(String(window.location.hash || '').split('?')[1] || '');
      if (branchOf(q.get('b') || '')) libraryFilters.branch = q.get('b');
      if (libraryFilters.branch && q.get('t')) libraryFilters.type = q.get('t');
      if (q.get('q')) libraryFilters.term = q.get('q');
    } catch { /* fine */ }
  }
  // v13: #/library?collection=cakes opens on a collection (a day set to Bake).
  try {
    const wanted = new URLSearchParams(String(window.location.hash || '').split('?')[1] || '').get('collection');
    if (wanted && COLLECTIONS.some((c) => c.value === wanted)) {
      const bt = branchForCollection(wanted);
      if (bt) { libraryFilters.branch = bt[0]; libraryFilters.type = bt[1]; } else libraryFilters.collection = wanted;
    }
  } catch { /* fine */ }
  // What each recipe is (branch, type), read once.
  const described = new Map();
  function about(r) {
    if (!described.has(r.slug)) {
      const tag = libraryTags.get(r.slug);
      described.set(r.slug, describeRecipe(r, { tag, methods: methodsCached(r), collections: COLLECTIONS.filter((c) => inCollection(tag, c.value)).map((c) => c.value) }));
    }
    return described.get(r.slug);
  }
  function keepPlace() {
    if (!ownPage) return;
    const q = new URLSearchParams();
    if (libraryFilters.branch) q.set('b', libraryFilters.branch);
    if (libraryFilters.type) q.set('t', libraryFilters.type);
    if (String(libraryFilters.term || '').trim()) q.set('q', libraryFilters.term.trim());
    const hash = `#/library${q.toString() ? `?${q}` : ''}`;
    try { if (window.location.hash !== hash) window.history.replaceState(window.history.state, '', hash); } catch { /* fine */ }
  }
  // Where you were in the list when you opened a recipe: put back on return.
  const RETURN = 'home-os-library-return';
  function rememberSpot() {
    try { sessionStorage.setItem(RETURN, JSON.stringify({ hash: window.location.hash, y: window.scrollY, limit: libraryLimit })); } catch { /* fine */ }
  }
  let spot = null;
  try {
    const saved = JSON.parse(sessionStorage.getItem(RETURN) || 'null');
    if (ownPage && saved && saved.hash === window.location.hash) spot = saved;
  } catch { /* fine */ }
  const libraryList = el('ul', { class: 'library-list' });

  const destroyed = () => isDestroyed();
  let libraryFullCount = 0;

  // ---- Position, corrected in the A1 pass ----
  // This was built last on the page, after the add-meal form, behind a
  // collapsed <details>. A hundred recipes were in there and the person who
  // commissioned them could not find them.
  //
  // "A place you visit occasionally" was wrong in both directions: browsing
  // is far more common than writing a recipe from scratch, and
  // "occasionally" is a reason to LABEL something well, not to bury it.
  const section = el('section', { class: ownPage ? 'library-section library-own' : 'library-section' });
  // Suppressed when the panel IS the page. On its own route the view
  // already supplies an <h1> and the blurb, so this printed both a second
  // time — the same two paragraphs, one under the other, which reads as a
  // rendering fault rather than a design.
  if (!ownPage) section.appendChild(el('h3', { text: 'Recipe library' }));
  if (!ownPage) section.appendChild(el('p', {
    class: 'field-hint',
    text: 'Recipes that come with the app. Add any of them to your meals '
      + 'in one tap — the ingredients and steps come with it.'
  }));

  const libraryDetails = el('details');
  const librarySummary = el('summary', { text: 'Browse the recipe library' });
  libraryDetails.appendChild(librarySummary);
  const libraryBody = el('div', { class: 'library-body' });
  libraryDetails.appendChild(libraryBody);
  section.appendChild(libraryDetails);

  libraryDetails.addEventListener('toggle', () => {
    // Loaded on first open, never before: fetching several cuisine files on
    // page load would cost bandwidth for a panel most visits never open.
    if (libraryDetails.open && !libraryLoaded) {
      libraryLoaded = true;
      loadLibrary();
    }
  }, { signal });

async function loadLibrary() {
  libraryBody.replaceChildren(el('p', { class: 'field-hint', text: 'Loading recipes…' }));

  const [recipes, owned, notes, images, tags] = await Promise.all([
    loadAllRecipes(), existingLibraryRefs(), listRecipeNotes(), loadImages().catch(() => new Map()), loadTags()
  ]);
  if (destroyed()) return;
  libraryImages = images;
  libraryTags = tags;

  if (!recipes.ok) {
    libraryBody.replaceChildren(el('p', {
      class: 'field-hint',
      text: 'The recipe library could not be loaded. Check your connection and reopen this.'
    }));
    libraryLoaded = false;
    return;
  }

  libraryRecipes = recipes.data;
  // 10 Dec 2026: Free searches and reads every card. This month's ten come
  // with their method; the rest say so and offer Hearth. Recipes already
  // copied into your meals are yours and are not affected.
  await loadHearth();
  if (destroyed()) return;
  const fullCount = libraryRecipes.length;
  // v16 (12 Dec 2026): Free chooses its own ten; nothing looks locked until
  // the ten are chosen.
  libraryOpenSet = isHearth() || libraryLeft() > 0 ? null : new Set(libraryMine());
  libraryOwned = owned.ok ? owned.data : new Map();
  // A failed notes read narrows the panel rather than emptying it: no
  // hearts, no favourites chip, every recipe still browsable.
  libraryNotes = notes.ok ? notes.data : new Map();
  // Say when the count is short. A partial read used to look identical to a
  // complete one — same shape, fewer recipes, nothing said.
  librarySummary.textContent = `Browse the recipe library (${libraryRecipes.length})`
    + (recipes.missing ? ' — part of it did not load' : '');
  libraryFullCount = fullCount;
  renderLibrary();
}


function renderLibrary() {
  libraryBody.replaceChildren();
  if (!isHearth() && libraryFullCount) {
    const note = el('p', { class: 'field-hint library-hearth-note' });
    const left = libraryLeft();
    note.append(left > 0
      ? `Choose any ${FREE_LIMITS.libraryPerMonth} recipes a month to cook from. ${left} left this month. `
      : `You’ve chosen this month’s ${FREE_LIMITS.libraryPerMonth}; ${FREE_LIMITS.libraryPerMonth} more on the 1st. `);
    const more = el('button', { type: 'button', class: 'btn btn-small', text: 'What Hearth opens' });
    more.addEventListener('click', () => showHearthCard('library'), { signal });
    note.appendChild(more);
    libraryBody.appendChild(note);
  }

  const filterRow = el('div', { class: 'library-filters' });

  const search = el('input', { id: 'library-search', type: 'search', placeholder: 'name or ingredient' });
  search.value = libraryFilters.term;
  const searchWrap = el('div', { class: 'field' });
  searchWrap.append(el('label', { for: search.id, text: 'Search' }), search);
  search.addEventListener('input', () => {
    libraryFilters.term = search.value;
    keepPlace();
    renderLibraryList();
  }, { signal });
  filterRow.appendChild(searchWrap);
  // v15: Collections are types inside the branches now (Baking and treats →
  // Cakes, Truffles…; Dinners → Healthy), not a 16-line dropdown.

  // 3 Oct 2026: on a phone, five dropdowns pushed the first recipe below
  // the fold. Search stays out; the rest fold away under "More filters",
  // which says how many are on and opens itself when any are.
  const activeCount = ['cuisine', 'budget_tier', 'default_slot', 'course', 'method', 'kcalCap'].filter((k) => libraryFilters[k]).length
    + ((libraryFilters.dietary || []).length ? 1 : 0);
  const more = el('details', { class: 'library-more' });
  // 1 Dec 2026: folds start folded; the summary says how many filters are on.
  more.appendChild(el('summary', { text: activeCount ? `More filters (${activeCount} on)` : 'More filters' }));
  const moreRow = el('div', { class: 'library-filters' });
  more.appendChild(moreRow);
  const cuisines = [...new Set(libraryRecipes.map((r) => r.cuisine))].sort();
  moreRow.appendChild(buildLibrarySelect('Cuisine', 'cuisine',
    cuisines.map((c) => ({ value: c, label: c }))));
  moreRow.appendChild(buildLibrarySelect('Budget', 'budget_tier', [
    { value: 'budget', label: '£ Budget' },
    { value: 'everyday', label: '££ Moderate cost' },
    { value: 'special', label: '£££ More expensive' }
  ]));
  // 10 Dec 2026: a ceiling per serving, worked out from the ingredients.
  moreRow.appendChild(buildLibrarySelect('Calories a serving', 'kcalCap',
    KCAL_CAPS.map((n) => ({ value: String(n), label: `Under ${n} kcal` }))));
  moreRow.appendChild(buildLibrarySelect('Meal time', 'default_slot', [
    { value: 'breakfast', label: 'Breakfast' },
    { value: 'lunch', label: 'Lunch' },
    { value: 'dinner', label: 'Dinner' },
    { value: 'snack', label: 'Snack' },
    { value: 'drink', label: 'Drink' }
  ]));
  // 3 Oct 2026: starters and puddings. A course, not a meal time.
  moreRow.appendChild(buildLibrarySelect('Course', 'course', COURSES));
  // 27 Nov 2026: how it is cooked, read from the method. Each says how many
  // recipes it has, so an empty one is never a surprise.
  moreRow.appendChild(buildLibrarySelect('How it\'s cooked', 'method', METHODS.map((m) => {
    const n = libraryRecipes.filter((r) => methodsCached(r).includes(m.value)).length;
    return { value: m.value, label: `${m.label} (${n})` };
  })));

  // Worklist C1. Ren, two traces: "You've written the function and not
  // the dropdown. I can tell, and that's a strange thing to be able to
  // tell." filterRecipes has supported this since Phase 16 and 72 of the
  // 100 recipes are tagged vegetarian.
  //
  // A single select rather than checkboxes: asking for "vegan AND gluten
  // free" is a real need, but it is rarer than asking for one thing, and
  // four tick boxes in a filter row is a wall. The select covers the
  // common case; the combination is a wish.
  moreRow.appendChild(buildLibrarySelect('Suitable for', 'dietaryOne', [
    { value: 'vegetarian', label: 'Vegetarian' },
    { value: 'vegan', label: 'Vegan' },
    { value: 'gluten_free', label: 'Gluten free' },
    { value: 'dairy_free', label: 'Dairy free' },
    { value: 'nut_free', label: 'Nut free' }
  ]));

  // ---- Favourites -------------------------------------------------
  // A chip rather than a sixth select: it is a yes/no, and the count says
  // in advance whether pressing it is worth anything. Disabled at zero for
  // the same reason the meal picker greys an empty diet chip — "Favourites
  // (0)" tells you where you stand; a chip that silently empties the list
  // teaches you the filters are broken.
  const favCount = countFavourites();
  const favChip = el('button', {
    type: 'button', class: 'chip-toggle',
    text: favCount ? `Favourites (${favCount})` : 'Favourites (0)'
  });
  favChip.setAttribute('aria-pressed', String(libraryFilters.favouritesOnly));
  if (favCount === 0) {
    favChip.disabled = true;
    favChip.setAttribute('aria-label',
      'Favourites. Nothing is favourited yet — open a recipe to add one.');
  }
  favChip.addEventListener('click', () => {
    libraryFilters.favouritesOnly = !libraryFilters.favouritesOnly;
    favChip.setAttribute('aria-pressed', String(libraryFilters.favouritesOnly));
    renderLibraryList();
  }, { signal });
  const favRow = el('div', { class: 'library-chips', role: 'group' });
  favRow.setAttribute('aria-label', 'Quick filters');
  // 3 Oct 2026: the questions people actually start with, one tap each.
  // Each is the same filter as its dropdown, so the two never disagree.
  const quick = [
    ['Vegetarian', () => (libraryFilters.dietary || [])[0] === 'vegetarian', (on) => { libraryFilters.dietary = on ? [] : ['vegetarian']; }],
    ['Vegan', () => (libraryFilters.dietary || [])[0] === 'vegan', (on) => { libraryFilters.dietary = on ? [] : ['vegan']; }],
    ['30 minutes or less', () => libraryFilters.quick === true, (on) => { libraryFilters.quick = !on; }],
    ['Puddings', () => libraryFilters.course === 'pudding', (on) => { libraryFilters.course = on ? '' : 'pudding'; }],
    // 10 Dec 2026: the UK claim rules, read from the ingredients.
    ['High protein', () => libraryFilters.highProtein === true, (on) => { libraryFilters.highProtein = !on; }],
    ['High fibre', () => libraryFilters.highFibre === true, (on) => { libraryFilters.highFibre = !on; }],
    ['Kids can help', () => libraryFilters.kids === true, (on) => { libraryFilters.kids = !on; }],
    // v11 (Graeme, 4 Dec 2026): the Basics, step by step for a first-time cook.
    ['Basics: veg, rice, potatoes', () => libraryFilters.cuisine === 'Basics', (on) => { libraryFilters.cuisine = on ? '' : 'Basics'; }],
    // v10 (Graeme, 4 Dec 2026): a dish's salsa verde, mash or pastry on its own.
    ['Sauces, sides and parts', () => libraryFilters.parts === 'only', (on) => { libraryFilters.parts = on ? 'search' : 'only'; }]
  ];
  // v14 (quick-use fix plan): four quick chips and Favourites stay on show;
  // the rest join More filters, so the first screen is mostly food.
  const extraRow = el('div', { class: 'library-chips', role: 'group' });
  extraRow.setAttribute('aria-label', 'More quick filters');
  let extraOn = false;
  for (const [index, [label, isOn, toggle]] of quick.entries()) {
    const chip = el('button', { type: 'button', class: 'chip-toggle', text: label });
    if (index >= 4 && isOn()) extraOn = true;
    chip.setAttribute('aria-pressed', String(isOn()));
    chip.addEventListener('click', () => {
      toggle(isOn());
      renderLibrary();
      const again = [...libraryBody.querySelectorAll('.library-chips .chip-toggle')].find((c) => c.textContent === label);
      if (again) again.focus();
    }, { signal });
    (ownPage ? extraRow : (index < 4 ? favRow : extraRow)).appendChild(chip);
  }
  favRow.appendChild(favChip);
  more.appendChild(extraRow);
  // A chip pressed in here keeps the fold open, so focus stays on it.
  if (extraOn) more.open = true;

  libraryBody.appendChild(filterRow);
  if (ownPage) libraryBody.appendChild(branchNav());
  libraryBody.appendChild(favRow);
  libraryBody.appendChild(more);
  libraryBody.appendChild(libraryList);
  renderLibraryList();
  if (spot) {
    // Back from a recipe: the same place in the same list.
    const y = spot.y;
    spot = null;
    try { sessionStorage.removeItem(RETURN); } catch { /* fine */ }
    requestAnimationFrame(() => window.scrollTo(0, y));
  }
}

// ---- Branches (v15) ---------------------------------------------------------
// Ten plain branches, then a branch's types: one tap each, a count on each.
function branchNav() {
  const wrap = el('nav', { class: 'library-branches', 'aria-label': 'Browse the library' });
  const count = (fn) => libraryRecipes.reduce((n, r) => n + (fn(about(r)) ? 1 : 0), 0);
  const go = (branch, type = '') => {
    libraryFilters.branch = branch;
    libraryFilters.type = type;
    keepPlace();
    renderLibrary();
    const h = libraryBody.querySelector('#library-branch-h') || libraryBody.querySelector('#library-browse-h');
    if (h) h.focus();
  };
  const b = branchOf(libraryFilters.branch);
  if (!b) {
    wrap.appendChild(el('h2', { id: 'library-browse-h', tabindex: '-1', class: 'library-branch-h', text: 'Browse' }));
    const grid = el('ul', { class: 'library-branch-grid plain-list' });
    for (const br of BRANCHES) {
      const n = count((c) => br.match(c));
      if (!n) continue;
      const btn = el('button', { type: 'button', class: 'library-branch' }, [
        el('span', { class: 'library-branch-name', text: br.label }), document.createTextNode(' '),
        el('span', { class: 'library-branch-n', text: String(n) })
      ]);
      btn.addEventListener('click', () => go(br.key), { signal });
      grid.appendChild(el('li', {}, [btn]));
    }
    wrap.appendChild(grid);
    return wrap;
  }
  const back = el('button', { type: 'button', class: 'btn btn-quiet btn-small library-branch-back', text: '‹ All recipes' });
  back.addEventListener('click', () => go(''), { signal });
  wrap.append(back, el('h2', { id: 'library-branch-h', tabindex: '-1', class: 'library-branch-h', text: b.label }));
  const chips = el('div', { class: 'library-chips library-types', role: 'group', 'aria-label': `Kinds of ${b.label.toLowerCase()}` });
  const all = el('button', { type: 'button', class: 'chip-toggle', text: `All (${count((c) => b.match(c))})` });
  all.setAttribute('aria-pressed', String(!libraryFilters.type));
  all.addEventListener('click', () => go(b.key, ''), { signal });
  chips.appendChild(all);
  for (const t of b.types) {
    const n = count((c) => b.match(c) && t.match(c));
    if (n < 3) continue;
    const chip = el('button', { type: 'button', class: 'chip-toggle', text: `${t.label} (${n})` });
    chip.setAttribute('aria-pressed', String(libraryFilters.type === t.key));
    chip.addEventListener('click', () => go(b.key, libraryFilters.type === t.key ? '' : t.key), { signal });
    chips.appendChild(chip);
  }
  wrap.appendChild(chips);
  return wrap;
}


function countFavourites() {
  let n = 0;
  for (const row of libraryNotes.values()) if (row && row.is_favourite) n++;
  return n;
}

function isFavourite(slug) {
  const row = libraryNotes.get(slug);
  return !!(row && row.is_favourite);
}


function buildLibrarySelect(label, key, options) {
  const wrap = el('div', { class: 'field' });
  const select = el('select', { id: `library-${key}` });
  select.appendChild(el('option', { value: '', text: `Any ${label.toLowerCase()}` }));
  for (const option of options) {
    const opt = el('option', { value: option.value, text: option.label });
    const current = key === 'dietaryOne'
      ? (libraryFilters.dietary || [])[0]
      : libraryFilters[key];
    if (current === option.value) opt.selected = true;
    select.appendChild(opt);
  }
  select.addEventListener('change', () => {
    if (key === 'dietaryOne') {
      // filterRecipes takes an array and requires EVERY tag, so a single
      // choice becomes a one-element list rather than a special case.
      libraryFilters.dietary = select.value ? [select.value] : [];
    } else {
      libraryFilters[key] = select.value;
    }
    renderLibraryList();
  }, { signal });
  wrap.append(el('label', { for: select.id, text: label }), select);
  return wrap;
}


/** Diet tags as a cook would list them. Vegan implies the other two. Pure. */
function shortTags(tags = []) {
  const set = new Set(tags);
  const out = [];
  if (set.has('vegan')) out.push('vegan');
  else if (set.has('vegetarian')) out.push('vegetarian');
  if (set.has('gluten_free')) out.push('gluten free');
  if (set.has('dairy_free') && !set.has('vegan')) out.push('dairy free');
  if (set.has('nut_free')) out.push('nut free');
  return out;
}

const PAGE = 40;
let libraryLimit = PAGE;
let libraryShape = '';

function renderLibraryList() {
  // filterRecipes knows nothing about favourites — they live in a table, not
  // in the recipe files — so the flag is applied here rather than smuggled
  // into a function that filters static data.
  // A search finds names and ingredients (filterRecipes), and also whole
  // collections by name: "flapjack" or "healthy lunch" or "after sport".
  const termCollections = collectionsForTerm(libraryFilters.term);
  const byTerm = new Set(filterRecipes(libraryRecipes, libraryFilters).map((r) => r.slug));
  let matches = termCollections.length
    ? filterRecipes(libraryRecipes, { ...libraryFilters, term: '' }).filter((r) => byTerm.has(r.slug)
      || termCollections.some((c) => inCollection(libraryTags.get(r.slug), c)))
    : filterRecipes(libraryRecipes, libraryFilters);
  const tagOf = (r) => libraryTags.get(r.slug);
  if (libraryFilters.collection) matches = matches.filter((r) => inCollection(tagOf(r), libraryFilters.collection));
  if (libraryFilters.kcalCap) matches = matches.filter((r) => tagOf(r) && tagOf(r).kcal > 0 && tagOf(r).kcal < Number(libraryFilters.kcalCap));
  if (libraryFilters.highProtein) matches = matches.filter((r) => hasFlag(tagOf(r), 'high-protein'));
  if (libraryFilters.highFibre) matches = matches.filter((r) => hasFlag(tagOf(r), 'high-fibre'));
  if (libraryFilters.kids) matches = matches.filter((r) => tagOf(r) && tagOf(r).knives === 1);
  if (libraryFilters.favouritesOnly) matches = matches.filter((r) => isFavourite(r.slug));
  if (libraryFilters.branch) matches = matches.filter((r) => inBranch(about(r), libraryFilters.branch, libraryFilters.type));
  if (libraryFilters.quick) {
    matches = matches.filter((r) => {
      const t = estimateRecipeTime(r);
      return t.total > 0 && t.total <= 30 && !t.needsWaiting;
    });
  }

  // Favourites first, always. Marking one and then hunting for it in
  // alphabetical order is the same problem in a smaller room.
  const pictured = (r) => (libraryImages.has(r.slug) ? 1 : 0);
  const searching = String(libraryFilters.term || '').trim().length >= 2;
  // v15: a search puts recipes NAMED for it first ("truffles" led with
  // protein balls that merely contain chocolate), then pictures.
  const words = String(libraryFilters.term || '').toLowerCase().split(/\s+/).filter((w) => w.length >= 2).map((w) => w.replace(/(es|s)$/, ''));
  const nameScore = (r) => { const n = String(r.name || '').toLowerCase(); const hits = words.filter((w) => n.includes(w)).length; return hits === words.length ? 2 : hits ? 1 : 0; };
  matches = [...matches].sort((a, b) => {
    if (isFavourite(a.slug) !== isFavourite(b.slug)) return isFavourite(a.slug) ? -1 : 1;
    if (searching && nameScore(a) !== nameScore(b)) return nameScore(b) - nameScore(a);
    return pictured(b) - pictured(a);
  });

  // v13: a page at a time. A new set of filters starts from the top.
  const shapeNow = JSON.stringify(libraryFilters);
  if (shapeNow !== libraryShape) { libraryShape = shapeNow; libraryLimit = spot && spot.limit ? spot.limit : PAGE; }
  const total = matches.length;
  matches = matches.slice(0, libraryLimit);
  libraryList.dataset.total = String(total);

  libraryList.replaceChildren();

  if (matches.length === 0) {
    libraryList.appendChild(el('li', {
      class: 'field-hint',
      text: libraryFilters.favouritesOnly
        ? 'Nothing favourited matches those filters.'
        : 'Nothing matches those filters.'
    }));
    return;
  }

  for (const recipe of matches) {
    const item = el('li', { class: 'library-row has-thumb' });
    // 3 Oct 2026: a photo, or a tile in the meal's colour. Decorative: the
    // name beside it says what it is.
    item.appendChild(recipePhoto(recipe, libraryImages.get(recipe.slug) || null, 'thumb'));
    // The name opens the recipe. Until now the only thing you could do with
    // a library entry was add it to your meals — so reading one meant
    // adding it first, which is choosing a dinner by its title.
    // 3 Oct 2026 (K5): the name is a LINK to the recipe's own page. The
    // detail sheet (libraryDetail.js) is kept but no longer opened from here:
    // a recipe you cook from needs room, a back button and an address.
    const open = el('a', {
      class: 'library-row-open', 'data-slug': recipe.slug, text: recipe.name,
      href: `${RECIPE_ROUTE}?r=${encodeURIComponent(recipe.slug)}`
    });
    open.addEventListener('click', rememberSpot, { signal });
    item.appendChild(open);

    // Time rather than a step count: "35 min" answers "can I make this
    // tonight". Tags shortened: vegan already says vegetarian and dairy free.
    // 10 Dec 2026: where it came from first ("Library"), then the marks:
    // £, knives, prep and cook, kcal. Recipes without tags keep the old time.
    const tag = libraryTags.get(recipe.slug);
    const t = tag ? null : estimateRecipeTime(recipe);
    const meta = ['Library', recipe.cuisine, t && t.total ? `${t.total} min${t.needsWaiting ? ' + chilling' : ''}` : null];
    meta.push(...shortTags(recipe.dietary_tags || []));
    item.appendChild(el('span', { class: 'library-row-meta', text: meta.filter(Boolean).join(' · ') }));
    if (tag) item.appendChild(cardMarks(tag));

    // The heart, out here where the list is. The word goes with it: a glyph
    // alone is a state you have to infer, and the meta line is read aloud.
    if (isFavourite(recipe.slug)) {
      item.appendChild(el('span', { class: 'library-row-fav', text: '♥ Favourite' }));
    }

    // Your own note, shown rather than hidden one tap away. It is the only
    // thing on the row you wrote, and "topped with frozen fruit" is exactly
    // the kind of thing you need when scanning, not when already committed.
    const note = (libraryNotes.get(recipe.slug) || {}).note;
    if (note) item.appendChild(el('p', { class: 'library-row-note', text: note }));

    // Already-added recipes are MARKED, not hidden. Seeing that you own
    // it is information; making it vanish just looks like a bug.
    const locked = libraryOpenSet && !libraryOpenSet.has(recipe.slug) && !String(recipe.slug).startsWith('basic-');
    if (libraryOwned.has(recipe.slug)) {
      item.appendChild(el('span', { class: 'library-row-owned', text: 'Saved in your meals' }));
    } else if (locked) {
      // 10 Dec 2026: Free reads the card; the method is Hearth's.
      item.appendChild(methodUpgradeButton({ recipeName: recipe.name }));
    } else {
      const add = el('button', { type: 'button', class: 'btn btn-small', text: 'Add to my meals' });
      add.setAttribute('aria-label', `Add to my meals: ${recipe.name}`);
      add.addEventListener('click', async () => {
        // 10 Dec 2026: Free saves up to 5 library recipes.
        if (!isHearth() && libraryOwned.size >= FREE_LIMITS.librarySaves) {
          showHearthCard('librarySaves', { limit: FREE_LIMITS.librarySaves });
          return;
        }
        // v16: on Free, saving a library recipe makes it one of the month's ten.
        if (!isHearth() && !claimLibrary(recipe.slug).ok) { showHearthCard('library'); return; }
        add.disabled = true;
        add.textContent = 'Adding…';
        const result = await addLibraryRecipe(recipe);
        if (destroyed()) return;
        if (!result.ok) {
          add.disabled = false;
          add.textContent = 'Add to my meals';
          showToast(result.error.message);
          return;
        }
        // Say what actually happened. Nothing here is invisible.
        const message = describeAdd(result);
        showToast(message);
        announce(message);
        libraryOwned.set(recipe.slug, result.data);
        await onAdded();
        if (destroyed()) return;
        renderLibraryList();
      }, { signal });
      item.appendChild(add);
    }

    libraryList.appendChild(item);
  }
  if (total > matches.length) {
    const more = el('button', { type: 'button', class: 'btn btn-block', text: `Show ${Math.min(PAGE, total - matches.length)} more (${total - matches.length} to go)` });
    more.addEventListener('click', () => {
      const firstNew = matches.length;
      libraryLimit += PAGE;
      renderLibraryList();
      // Focus the first new recipe, so a keyboard or screen reader carries on reading.
      const links = libraryList.querySelectorAll('.library-row-open');
      if (links[firstNew]) links[firstNew].focus();
    });
    libraryList.appendChild(el('li', {}, [more]));
  }
}


  /**
   * Opens the panel and scrolls to it.
   *
   * Exposed because the Meals empty state offers "browse the library" as
   * its action, and reaching into another module's DOM to force a
   * <details> open is exactly the coupling this extraction removed.
   */
  function open() {
    libraryDetails.open = true;
    // Guarded: not every environment implements it (jsdom does not), and on
    // the library's own page there is nothing above it to scroll past.
    if (typeof libraryDetails.scrollIntoView === 'function') {
      libraryDetails.scrollIntoView({ block: 'center' });
    }
    if (!libraryLoaded) {
      libraryLoaded = true;
      loadLibrary();
    }
  }

  return { section, open };
}
