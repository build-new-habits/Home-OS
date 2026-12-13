// js/views/planPlate.js — 13 Dec 2026 v12
// v12: one recipe on the plate, and the main button opens that recipe, the
//      same page as tapping it. Two or more parts: "Cook it all, in order",
//      the timeline (views/planCook.js). One thing, one screen.
// v11: Next goes straight to choosing when that dinner is empty.
// v10: a library recipe added on Free becomes one of the month's ten.
// v9: Plan link goes back to this day.
// v8: "For 1 person · cooking for more? Change" until someone is set up.
// v7: Next: <day> dinner on a plate with something on it (quick-use trace).
// v5 (persona trace J2): "Goes with" — once a main is on the plate, three or
//     four sides that suit it (data/goesWith.js), one tap each. An empty plate
//     offers "Ideas for Wednesday": five that fit the day (weekday dinners
//     45 minutes or less, the household's diets), pictures first.
// v6: the day's feel (data/dayFeel.js: quick or more time, familiar or new,
//     batch cook or bake) shapes those ideas, and is set here for every
//     Wednesday with Change. Kept with the household's Shape my week rules.
//     A batch-cook day offers "Make 4 extra for the freezer": the plate grows
//     (the list follows) and the extra goes on Cooked, ready to eat, so later
//     days offer it first ("From the freezer") and it is not bought again.
// v4: "Your lunch ideas" under the add buttons: the meal's ideas list (planLists
// ideasSlotOf), folded; tap one to put it on the plate. The list keeps it.
// v3: "For 4 people · Change" under On the plate: sizes every part of the meal at once; on Free it can become how many you usually cook for (lib/cookFor.js).
// v2: + Item offers ready-made Basics and parts from the library as you type.
// v1: a meal is a plate (Graeme's sketch and the agreed canvas, 4 Dec 2026).
// One screen per meal: type anything, + Meal (a recipe), + Item (broccoli,
// chips: just a name, your own quick steps, or a recipe), + Out. What is on
// the plate is listed with what each part is; together they open as one
// recipe for the meal (views/planCook.js). Everything here is done by hand,
// so it is the same on Free and Hearth; Free plans dinners, as before.

import { el, field } from '../lib/dom.js';
import { announce } from '../lib/a11y.js';
import { showToast } from '../components/toast.js';
import { openDetailSheet } from '../components/detailSheet.js';
import { openDaySheet } from '../components/daySheet.js';
import { openLeftoverSheet } from '../components/leftoverSheet.js';
import { portionsControl } from '../components/portionsControl.js';
import { entryPortions, peoplePortions, MAX_PORTIONS } from '../data/portions.js';
import { readCookFor, writeCookFor, peopleWords } from '../lib/cookFor.js';
import { showHearthCard } from '../components/hearthCard.js';
import { loadHearth, isHearth, claimLibrary } from '../data/hearth.js';
import { listPlan, addPlanEntry, removePlanEntry, updatePlanEntry, isLeftover, leftoversReady } from '../data/mealPlan.js';
import { getHousehold } from '../data/household.js';
import { addDays, needsHearth, planKeys, longDay, moveEntries, readListsNow, loadLists, itemsOf, ideasListFor, addCooked, placeItems, isPlaced, COOKED_TITLE } from '../data/planLists.js';
import { requestListSync } from '../data/listSync.js';
import { isGoingOut, goingOutMeal } from '../data/goingOut.js';
import { isIdea, sideIdea, saveIdeaSteps } from '../data/mealIdeas.js';
import { listStepsForMeals } from '../data/mealSteps.js';
import { readDraft, writeDraft, clearDraft } from '../lib/planDraft.js';
import { navigate } from '../router.js';
import { readPlace, plateHref, cookHref, plateOrigin, placeFromOrigin, PLATE_WORDS, clockWords, cleanSteps, stepMinutes, readyMatches } from '../lib/plate.js';
import { loadAllRecipes, addLibraryRecipe } from '../data/recipeLibrary.js';
import { sidesFor } from '../data/goesWith.js';
import { candidatesFrom, bestFor, householdDiet, describeIdea } from '../data/weekIdeas.js';
import { listMeals } from '../data/meals.js';
import { loadImages } from '../data/recipeImages.js';
import { recipePhoto } from '../components/recipePhoto.js';
import { loadShape, saveShape } from '../data/weekShape.js';
import { TIMES, MOODS, COSTS, JOBS, feelFor, feelWords } from '../data/dayFeel.js';
import { occasionOf } from '../data/seasons.js';
import { mainsAndSides, sideNames, recipeHrefFor } from './planHome.js';

/**
 * Where the plate's main button goes (v12). One part with a recipe opens that
 * recipe, the same page as tapping its row, so one dish never has two looks.
 * Two or more parts open the timeline, named for what it is. Pure.
 */
export function cookTarget(toCook = [], iso, slot, slotWord = 'Dinner') {
  if (toCook.length === 1) {
    const href = recipeHrefFor(toCook[0]);
    if (href) return { href, text: 'Open the recipe', kind: 'recipe' };
  }
  if (toCook.length > 1) return { href: cookHref(iso, slot), text: 'Cook it all, in order', kind: 'timeline' };
  return { href: cookHref(iso, slot), text: `Open the ${String(slotWord).toLowerCase()} recipe`, kind: 'timeline' };
}

/** What a part of the plate is, in a few words. Pure. */
export function partNote(entry, steps = []) {
  const meal = (entry && entry.meals) || {};
  if (isGoingOut(meal)) return 'Eating out';
  if (isLeftover(entry)) return 'Cooked already, warm it through';
  if (isIdea(meal)) {
    if (!steps.length) return 'Just the name · add steps or a recipe';
    const mins = steps.reduce((n, s) => n + stepMinutes(s), 0);
    return `Your ${steps.length === 1 ? 'step' : `${steps.length} steps`}${mins ? ` · ${clockWords(mins)}` : ''}`;
  }
  const mins = (Number(meal.prep_minutes) || 0) + (Number(meal.cook_minutes) || 0);
  return mins ? `Recipe · ${clockWords(mins)}` : 'Recipe';
}

export function render(mountEl) {
  let destroyed = false;
  const page = el('div', { class: 'plan-home plate' });
  mountEl.appendChild(page);
  // v9 (friction audit): back to the same day on the Plan, not to today.
  const back = el('a', { class: 'back-link', href: '#/plan-this-week', text: 'Plan' });

  const place = readPlace(window.location.hash);
  const keys = place && planKeys(place.iso);
  if (!place || !keys) {
    page.append(back, el('h1', { tabindex: '-1', text: 'That meal could not be found' }),
      el('p', { class: 'field-hint', text: 'Go back to Plan and tap the meal again.' }));
    return () => { destroyed = true; };
  }
  const { iso, slot } = place;
  back.href = `#/plan-this-week?d=${iso}`;
  const slotWord = PLATE_WORDS[slot];
  const dayName = longDay(iso).split(' ')[0];
  const today = new Date();
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  let entries = [];
  let stepsByMeal = new Map();
  let members = [];

  const h1 = el('h1', { class: 'plan-home-title', tabindex: '-1', text: `${dayName} ${slotWord.toLowerCase()}` });
  const sub = el('p', { class: 'plan-home-sub', text: longDay(iso) });
  const top = el('div', { class: 'plan-home-top plate-top' }, [back, h1, sub]);

  // ---- Type anything ----------------------------------------------------
  const typeIn = el('input', { type: 'text', id: 'plate-type', maxlength: '200', autocomplete: 'off', enterkeyhint: 'done', 'aria-describedby': 'plate-type-hint' });
  const typeHint = el('p', { class: 'field-hint', id: 'plate-type-hint', text: 'Sea bass, chips, peas: commas between.' });
  const typeGo = el('button', { type: 'button', class: 'btn plate-type-go', text: 'Add' });
  const typeWrap = el('div', { class: 'plate-type' }, [field('Type anything', typeIn), typeGo, typeHint]);

  // ---- + Meal, + Item, + Out ---------------------------------------------
  const addBtn = (main, small, cls) => el('button', { type: 'button', class: `plate-add ${cls}` }, [
    el('span', { class: 'plate-add-main', text: main }), document.createTextNode(' '), el('span', { class: 'plate-add-small', text: small })
  ]);
  const addMeal = addBtn('+ Meal', 'from recipes', 'is-primary');
  const addItem = addBtn('+ Item', 'broccoli, chips', '');
  const addOut = addBtn('+ Out', 'eating out', 'is-quiet');
  // Named by what they show ("+ Meal from recipes"), so voice control works.
  addItem.title = 'A name, quick steps or a recipe';
  const adds = el('div', { class: 'plate-adds' }, [addMeal, addItem, addOut]);
  // v4: the ideas list for this meal, folded.
  const ideasWrap = el('div', { class: 'plate-ideas-wrap' });

  const partsH = el('h2', { class: 'plate-h', id: 'plate-parts-h', tabindex: '-1', text: 'On the plate' });
  const partsUl = el('ul', { class: 'plan-home-meals', 'aria-labelledby': 'plate-parts-h' });
  // v3: how many this meal is for, in plain sight, so "1 egg" never surprises.
  const sizeBtn = el('button', { type: 'button', class: 'plate-size', 'aria-haspopup': 'dialog' });
  sizeBtn.hidden = true;
  const status = el('p', { class: 'field-hint', role: 'status' });
  const cook = el('a', { class: 'btn btn-primary btn-block', href: cookHref(iso, slot), text: `Open the ${slotWord.toLowerCase()} recipe` });
  const moveAll = el('button', { type: 'button', class: 'btn btn-block', text: 'Move to another day', 'aria-haspopup': 'dialog' });
  // v7 (quick-use trace): planning several days was five taps a day (back to
  // the Plan, the day, Add dinner). Next goes straight to tomorrow's plate.
  const nextIso = addDays(iso, 1);
  const nextDay = longDay(nextIso).split(' ')[0];
  const next = el('a', { class: 'btn btn-block', href: `${plateHref(nextIso, slot)}&pick=1`, text: `Next: ${nextDay} ${slotWord.toLowerCase()} ›` });
  next.hidden = true;
  const foot = el('div', { class: 'plate-foot' }, [cook, next, moveAll]);
  // v5: sides that go with the main, under what is on the plate.
  const goesWrap = el('section', { class: 'plate-goes', 'aria-labelledby': 'plate-goes-h' });
  goesWrap.hidden = true;
  const batchWrap = el('section', { class: 'plate-goes plate-batch', 'aria-labelledby': 'plate-batch-h' });
  batchWrap.hidden = true;
  const dayIdeas = el('section', { class: 'plate-goes plate-day-ideas', 'aria-labelledby': 'plate-dayideas-h' });
  dayIdeas.hidden = true;
  page.append(top, typeWrap, adds, dayIdeas, ideasWrap, partsH, sizeBtn, partsUl, goesWrap, batchWrap, status, foot);

  function hearth() { return isHearth(); }
  function locked() { return slot !== 'dinner' && !hearth() && !entries.length; }

  function paint() {
    partsUl.replaceChildren();
    const { mains, sides } = mainsAndSides(entries);
    const ordered = [...mains, ...sides];
    if (!ordered.length) {
      partsUl.appendChild(el('li', { class: 'plate-empty' }, [
        el('p', { text: 'Nothing yet. Type it, or tap + Meal or + Item.' })
      ]));
    }
    for (const entry of ordered) {
      const meal = entry.meals || {};
      const name = meal.name || 'A meal';
      const isMain = mains.includes(entry) && sides.length > 0;
      const btn = el('button', { type: 'button', class: 'plan-home-row plate-part', 'aria-haspopup': 'dialog' }, [
        el('span', { class: 'plan-home-name' }, [
          el('span', { class: 'plan-home-meal', text: name }),
          el('span', { class: 'plan-home-note', text: partNote(entry, stepsByMeal.get(meal.id) || []) })
        ]),
        isMain ? el('span', { class: 'plate-badge', text: 'Main' }) : null,
        el('span', { class: 'plan-home-chev', 'aria-hidden': 'true', text: '›' })
      ].filter(Boolean));
      btn.addEventListener('click', () => (isIdea(meal) ? openItem(entry, btn) : openPart(entry, btn)));
      partsUl.appendChild(el('li', {}, [btn]));
    }
    const toCook = ordered.filter((e) => !isGoingOut(e.meals));
    cook.hidden = !toCook.length;
    const plan = cookTarget(toCook, iso, slot, slotWord);
    cook.setAttribute('href', plan.href);
    cook.textContent = plan.text;
    paintSize();
    paintGoesWith(mains, ordered);
    paintBatch(mains);
    paintDayIdeas(ordered);
    moveAll.hidden = !ordered.length;
    next.hidden = !ordered.length || (!hearth() && needsHearth(nextIso, todayIso));
  }

  // ---- Goes with (v5) ---------------------------------------------------------
  // A main on its own leaves you to think of the sides. These are offered,
  // never added for you: one tap puts a side on the plate, and they go once
  // the plate has four things on it.
  let goesToken = 0;
  async function paintGoesWith(mains, ordered) {
    const token = ++goesToken;
    const main = mains.find((e) => !isGoingOut(e.meals) && !isLeftover(e));
    if (!main || ordered.length >= 4 || slot === 'breakfast' || slot === 'snack') { goesWrap.hidden = true; goesWrap.replaceChildren(); return; }
    const lib = await library();
    if (destroyed || token !== goesToken) return;
    const meal = main.meals || {};
    const bySlug = new Map(lib.map((r) => [r.slug, r]));
    const recipe = (meal.library_ref && bySlug.get(meal.library_ref)) || { name: meal.name || '', cuisine: meal.cuisine || '' };
    const sides = sidesFor(recipe, bySlug, { already: ordered.map((e) => (e.meals || {}).name), max: 4 });
    if (!sides.length) { goesWrap.hidden = true; goesWrap.replaceChildren(); return; }
    const ul = el('ul', { class: 'plain-list plate-ideas-list' });
    for (const side of sides) {
      const b = el('button', { type: 'button', class: 'plate-idea', text: `+ ${side.name}` });
      b.addEventListener('click', async () => {
        if (gate()) return;
        b.disabled = true;
        const ok = await addReady(side);
        if (destroyed) return;
        b.disabled = false;
        if (ok) { const h = document.getElementById('plate-goes-h'); if (h) h.focus(); }
      });
      ul.appendChild(el('li', {}, [b]));
    }
    goesWrap.replaceChildren(el('h2', { class: 'plate-h', id: 'plate-goes-h', tabindex: '-1', text: `Goes with ${meal.name || 'this'}` }), ul);
    goesWrap.hidden = false;
  }

  // ---- Ideas for the day (v5) -------------------------------------------------
  // "What could I do Wednesday?" Five ideas before any search, chosen the way
  // Fill the week chooses (weekday dinners 45 minutes or less, diets, not what
  // is already planned this week), photographed ones first.
  let ideaSeed = 1;
  let shape = null; // v6: the household's Shape my week rules, with each day's feel
  async function ensureShape() {
    if (!shape) shape = await loadShape().catch(() => ({ rules: { days: {} }, events: {} }));
    return shape;
  }
  /** What is cooked and waiting (Cooked, ready to eat), not yet on a day. */
  function cookedWaiting() {
    const st = readListsNow();
    const list = (st.lists || []).find((l) => !l.archived && l.title === COOKED_TITLE);
    return list ? itemsOf(st.items || [], list.id).filter((i) => !isPlaced(i) && !i.done) : [];
  }

  // ---- Batch cook (v6) ---------------------------------------------------------
  async function paintBatch(mains) {
    const main = mains.find((e) => !isGoingOut(e.meals) && !isLeftover(e));
    if (!main || slot === 'breakfast' || slot === 'snack') { batchWrap.hidden = true; return; }
    await ensureShape();
    if (destroyed) return;
    const feel = feelFor((shape.rules || {}).days, keys.day_of_week);
    if (feel.job !== 'batch') { batchWrap.hidden = true; return; }
    const meal = main.meals || {};
    const name = meal.name || 'this';
    const waiting = cookedWaiting().find((i) => i.meal_id && i.meal_id === meal.id);
    const h = el('h2', { class: 'plate-h', id: 'plate-batch-h', tabindex: '-1', text: 'Batch cook day' });
    if (waiting) {
      batchWrap.replaceChildren(h, el('p', { text: `${waiting.portions || 'Extra'} portions of ${name} are down for the freezer. Other days offer them first.` }));
      batchWrap.hidden = false;
      return;
    }
    const row = el('div', { class: 'plate-ideas-list' });
    for (const n of [2, 4, 6]) {
      const b = el('button', { type: 'button', class: 'plate-idea', text: `+ ${n} for the freezer` });
      b.addEventListener('click', async () => {
        b.disabled = true;
        const grown = await setSize(mealSize() + n);
        const kept = await addCooked({ name, meal_id: meal.id || null, kept: 'freezer', portions: n }, iso);
        if (destroyed) return;
        b.disabled = false;
        const msg = kept.ok
          ? `${name} is now for ${peopleWords(mealSize())}, with ${n} portions for the freezer. Other days will offer them, ready to heat.`
          : 'The extra portions could not be noted. Try again.';
        showToast(msg); announce(msg);
        if (!grown) showToast('Some of the plate did not resize. Check your signal.');
        paintBatch(mains).then(() => h.focus());
      });
      row.appendChild(b);
    }
    batchWrap.replaceChildren(h, el('p', { class: 'field-hint', text: `Cook extra ${name} today and it is offered on other days, ready to heat.` }), row);
    batchWrap.hidden = false;
  }
  let ideaPool = null;
  async function paintDayIdeas(ordered) {
    if (ordered.length || !(slot === 'dinner' || (slot === 'lunch' && hearth()))) { dayIdeas.hidden = true; dayIdeas.replaceChildren(); return; }
    if (!ideaPool) {
      const [lib, mine, images] = await Promise.all([library(), listMeals().catch(() => null), loadImages().catch(() => new Map())]);
      if (destroyed) return;
      ideaPool = { candidates: candidatesFrom({ meals: mine && mine.ok ? (mine.data || []) : [], recipes: lib }), images: images || new Map() };
    }
    if (entries.length) return;
    await ensureShape();
    if (destroyed) return;
    const feel = feelFor((shape.rules || {}).days, keys.day_of_week);
    const diet = householdDiet(members);
    const d = { value: keys.day_of_week, iso };
    const avoid = new Set();
    const picks = [];
    let n = 0;
    const rand = (() => { let x = ideaSeed * 9301 + 49297; return () => { x = (x * 9301 + 49297) % 233280; return x / 233280; }; })();
    while (picks.length < 30 && n < 60) {
      n += 1;
      const pick = bestFor({ d, slot, candidates: ideaPool.candidates, diet, avoid, rand, feel, occasions: picks.filter((p) => occasionOf(p.cuisine)).length });
      if (!pick) break;
      avoid.add(pick.key);
      picks.push(pick);
    }
    const has = (p) => Boolean(p.recipe && ideaPool.images.has(p.recipe.slug));
    // The day's feel first (time limit, familiar or new, batch cook), then
    // pictures, then a spread: one from each cuisine before any second.
    const felt = picks; // bestFor already follows the day's feel (weekIdeas v7)
    const rank = new Map(felt.map((p, i) => [p.key, i]));
    const sorted = [...felt].sort((a, b) => (Math.floor(rank.get(a.key) / 6) - Math.floor(rank.get(b.key) / 6)) || ((has(b) ? 1 : 0) - (has(a) ? 1 : 0)));
    const five = [];
    const cuisines = new Set();
    // A weekday is not a feast: one special-occasion dish at most, and no
    // cuisine (Christmas included) more than twice.
    const fits = (p, perCuisine) => (p.budget !== 'special' || !five.some((q) => q.budget === 'special'))
      && five.filter((q) => q.cuisine === p.cuisine).length < perCuisine;
    for (const p of sorted) { if (five.length < 5 && !cuisines.has(p.cuisine) && fits(p, 1)) { five.push(p); cuisines.add(p.cuisine); } }
    for (const p of sorted) { if (five.length < 5 && !five.includes(p) && fits(p, 2)) five.push(p); }
    for (const p of sorted) { if (five.length < 5 && !five.includes(p)) five.push(p); }
    if (!five.length) { dayIdeas.hidden = true; return; }
    const ul = el('ul', { class: 'plain-list plate-day-ideas-list' });
    // Cooked and waiting (a batch cook, leftovers in the fridge) comes first:
    // it is the quickest dinner there is, and it is not bought again.
    for (const item of cookedWaiting().slice(0, 2)) {
      const where = item.kept === 'freezer' ? 'From the freezer' : 'From the fridge';
      const b = el('button', { type: 'button', class: 'plate-day-idea' }, [
        el('span', { class: 'plate-day-idea-text' }, [
          el('span', { class: 'plan-home-meal', text: item.name }), document.createTextNode(' '),
          el('span', { class: 'plan-home-note', text: [where, item.portions ? `${item.portions} portions` : '', 'ready to heat'].filter(Boolean).join(' · ') })
        ])
      ]);
      b.addEventListener('click', async () => {
        if (gate()) return;
        b.disabled = true;
        const res = await placeItems([item.id], { iso, slot });
        if (destroyed) return;
        b.disabled = false;
        if (!res.ok || !res.data.placed) { showToast((res.error && res.error.message) || 'That did not save. Try again.'); return; }
        await load();
        const msg = `${item.name} on the plate, from the ${item.kept === 'freezer' ? 'freezer' : 'fridge'}.`;
        showToast(msg); announce(msg);
        partsH.focus();
      });
      ul.appendChild(el('li', {}, [b]));
    }
    for (const pick of five) {
      const b = el('button', { type: 'button', class: 'plate-day-idea' });
      if (pick.recipe) b.appendChild(recipePhoto(pick.recipe, ideaPool.images.get(pick.recipe.slug) || null, 'thumb'));
      b.appendChild(el('span', { class: 'plate-day-idea-text' }, [
        el('span', { class: 'plan-home-meal', text: pick.name }), document.createTextNode(' '),
        el('span', { class: 'plan-home-note', text: describeIdea(pick) })
      ]));
      b.addEventListener('click', async () => {
        if (gate()) return;
        b.disabled = true;
        let ok = false;
        if (pick.meal && pick.meal.id) {
          const res = await addPlanEntry({ meal_id: pick.meal.id, day_of_week: keys.day_of_week, slot, week_start: keys.week_start });
          ok = res.ok;
          if (ok) { requestListSync(); await load(); const msg = `${pick.name} on the plate.`; showToast(msg); announce(msg); }
          else showToast('That did not save. Try again.');
        } else if (pick.recipe) {
          ok = await addReady(pick.recipe);
        }
        if (destroyed) return;
        b.disabled = false;
        if (ok) partsH.focus();
      });
      ul.appendChild(el('li', {}, [b]));
    }
    const again = el('button', { type: 'button', class: 'btn btn-quiet btn-small', text: 'Different ideas' });
    again.addEventListener('click', () => { ideaSeed += 1; paintDayIdeas([]).then(() => { const h = document.getElementById('plate-dayideas-h'); if (h) h.focus(); }); });
    const dayName = longDay(iso).split(' ')[0];
    const words = feelWords(feel);
    const feelBtn = el('button', { type: 'button', class: 'plate-feel', 'aria-haspopup': 'dialog' }, [
      el('span', { class: 'plate-feel-words', text: words || `How do ${dayName}s usually go?` }), document.createTextNode(' '),
      el('span', { class: 'plate-feel-change', text: words ? 'Change' : 'Set it' })
    ]);
    feelBtn.addEventListener('click', () => openFeel(feelBtn, dayName));
    const extras = [];
    if (feel.job === 'bake') extras.push(el('a', { class: 'field-hint', href: '#/library?collection=cakes', text: `Baking on ${dayName}? Cakes, flapjacks and more` }));
    dayIdeas.replaceChildren(el('h2', { class: 'plate-h', id: 'plate-dayideas-h', tabindex: '-1', text: `Ideas for ${dayName}` }), feelBtn, ul, again, ...extras);
    dayIdeas.hidden = false;
  }

  // ---- The day's feel (v6) ------------------------------------------------------
  function openFeel(opener, dayName) {
    const days = { ...((shape && shape.rules && shape.rules.days) || {}) };
    let f = feelFor(days, keys.day_of_week);
    openDetailSheet({
      title: `Every ${dayName}`,
      subtitle: 'Ideas for this day follow it. Change it any time.',
      returnFocusTo: opener,
      build(body, api) {
        const group = (legend, list, key) => {
          const fs = el('fieldset', { class: 'list-slots' }, [el('legend', { text: legend })]);
          for (const o of list) {
            const rid = `feel-${key}-${o.value || 'none'}`;
            const r = el('input', { type: 'radio', name: `feel-${key}`, id: rid, value: o.value });
            r.checked = f[key] === o.value;
            r.addEventListener('change', () => { f = { ...f, [key]: o.value }; });
            fs.appendChild(el('label', { for: rid, class: 'list-day-option' }, [r, el('span', { text: o.label })]));
          }
          return fs;
        };
        body.append(group('Time to cook', TIMES, 'time'), group('Mood', MOODS, 'mood'), group('Cost', COSTS, 'cost'), group('Anything extra', JOBS, 'job'));
        // v8: one save for the whole week ("I'd set Keep it cheap on every day, one by one").
        const every = el('input', { type: 'checkbox', id: 'feel-every-day' });
        body.appendChild(el('div', { class: 'check-row' }, [every, el('label', { for: 'feel-every-day', text: 'Use this for every day of the week' })]));
        const save = el('button', { type: 'button', class: 'btn btn-primary btn-block', text: `Save for every ${dayName}` });
        every.addEventListener('change', () => { save.textContent = every.checked ? 'Save for every day' : `Save for every ${dayName}`; });
        body.appendChild(save);
        save.addEventListener('click', async () => {
          save.disabled = true;
          if (every.checked) for (const k of ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']) days[k] = f;
          else days[keys.day_of_week] = f;
          const rules = { ...((shape && shape.rules) || {}), days };
          const res = await saveShape({ rules, events: (shape && shape.events) || {} }, iso);
          if (destroyed) return;
          save.disabled = false;
          shape = { ...(shape || {}), rules };
          api.close();
          const msg = res.ok ? `Saved. ${every.checked ? 'Every day' : `${dayName}s`}: ${feelWords(f) || 'no limits'}.` : 'Saved on this phone. It will reach the household next time there is a signal.';
          showToast(msg); announce(msg);
          ideaSeed += 1;
          paintDayIdeas([]);
        });
      }
    });
  }

  // ---- How many it is for (v3) ---------------------------------------------
  function sizable() { return entries.filter((e) => !isLeftover(e) && !isGoingOut(e.meals)); }
  function mealSize() {
    const parts = sizable();
    return parts.length ? Math.max(...parts.map((e) => entryPortions(e, members))) : 0;
  }
  function paintSize() {
    const n = mealSize();
    sizeBtn.hidden = !n;
    if (!n) return;
    // v8 (quick-use fix plan): with nobody set up yet, say plainly that it
    // can be more ("It says For 1 person. I didn't know I could change that").
    const unset = n === 1 && members.length <= 1 && !readCookFor();
    sizeBtn.replaceChildren(
      el('span', { class: 'plate-size-n', text: unset ? 'For 1 person · cooking for more?' : `For ${peopleWords(n)}` }),
      document.createTextNode(' '),
      el('span', { class: 'plate-size-change', text: 'Change' })
    );
    sizeBtn.removeAttribute('aria-label');
  }
  async function setSize(n) {
    const next = Math.max(1, Math.min(MAX_PORTIONS, Math.round(n)));
    let failed = 0;
    for (const entry of sizable()) {
      if (entryPortions(entry, members) === next && entry.serves_override === next) continue;
      const before = entry.serves_override;
      entry.serves_override = next;
      const res = await updatePlanEntry(entry.id, { serves_override: next });
      if (!res.ok) { entry.serves_override = before; failed += 1; }
    }
    requestListSync();
    paint();
    return failed === 0;
  }
  sizeBtn.addEventListener('click', () => {
    let n = mealSize();
    openDetailSheet({
      title: 'How many is it for?',
      subtitle: `${slotWord}, ${longDay(iso)}`,
      returnFocusTo: sizeBtn,
      build(body, api) {
        const value = el('span', { class: 'portions-value', id: 'plate-size-value', 'aria-live': 'polite' });
        const minus = el('button', { type: 'button', class: 'btn btn-small portions-step', text: '−', 'aria-label': 'One fewer' });
        const plus = el('button', { type: 'button', class: 'btn btn-small portions-step', text: '+', 'aria-label': 'One more' });
        const chips = el('div', { class: 'portions-chips' });
        const paintSheet = () => {
          value.textContent = peopleWords(n);
          minus.disabled = n <= 1; plus.disabled = n >= MAX_PORTIONS;
          chips.replaceChildren(...sizeChoices(members)
            .map((c) => {
              const b = el('button', { type: 'button', class: 'chip-toggle portions-chip', text: c.label, 'aria-pressed': String(c.value === n) });
              b.addEventListener('click', () => { n = c.value; paintSheet(); });
              return b;
            }));
        };
        minus.addEventListener('click', () => { n = Math.max(1, n - 1); paintSheet(); });
        plus.addEventListener('click', () => { n = Math.min(MAX_PORTIONS, n + 1); paintSheet(); });
        body.append(el('div', { class: 'portions', role: 'group', 'aria-labelledby': 'plate-size-value' }, [
          el('div', { class: 'portions-row' }, [minus, value, plus]), chips
        ]));
        body.appendChild(el('p', { class: 'field-hint', text: 'Every part of this meal changes together, and the shopping list follows.' }));
        let usual = null;
        if (!hearth()) {
          usual = el('input', { type: 'checkbox', id: 'plate-size-usual' });
          usual.checked = !readCookFor();
          body.appendChild(el('div', { class: 'check-row' }, [usual, el('label', { for: 'plate-size-usual', text: 'Use this for new meals too' })]));
        } else if (members.length <= 1) {
          const hint = el('p', { class: 'field-hint' });
          hint.append('Meals start at the size of everyone living here. Add your family in ', el('a', { href: '#/settings', text: 'Settings' }), '.');
          body.appendChild(hint);
        }
        const save = el('button', { type: 'button', class: 'btn btn-primary btn-block', text: 'Save' });
        body.appendChild(save);
        paintSheet();
        save.addEventListener('click', async () => {
          save.disabled = true;
          const ok = await setSize(n);
          if (destroyed) return;
          save.disabled = false;
          if (usual && usual.checked) writeCookFor(n);
          if (!ok) { showToast('Some of that did not save. Try again.'); return; }
          api.close();
          const msg = `This ${slotWord.toLowerCase()} is for ${peopleWords(n)}. The shopping list will follow.`;
          showToast(msg); announce(msg);
        });
      }
    });
  });

  // ---- Ideas for this meal (v4) -------------------------------------------
  function paintIdeas({ lists = [], items = [] } = {}) {
    ideasWrap.replaceChildren();
    const list = ideasListFor(lists, slot === 'snack' ? 'snack' : slot);
    const ideas = list ? itemsOf(items, list.id) : [];
    if (!list || !ideas.length) return;
    const fold = el('details', { class: 'plate-ideas' });
    const few = ideas.slice(0, 2).map((i) => i.name).join(', ');
    fold.appendChild(el('summary', { text: `${list.title} (${ideas.length})${few ? `: ${few}${ideas.length > 2 ? '…' : ''}` : ''}` }));
    const ul = el('ul', { class: 'plain-list plate-ideas-list' });
    for (const item of ideas) {
      const b = el('button', { type: 'button', class: 'plate-idea', text: `+ ${item.name}` });
      b.setAttribute('aria-label', `Put ${item.name} on the plate`);
      b.addEventListener('click', async () => {
        if (gate()) return;
        b.disabled = true;
        const ok = await addIdea(item);
        if (destroyed) return;
        b.disabled = false;
        if (ok) b.focus();
      });
      ul.appendChild(el('li', {}, [b]));
    }
    fold.append(ul, el('a', { class: 'field-hint', href: `#/plan-list?id=${encodeURIComponent(list.id)}`, text: `Change ${list.title}` }));
    ideasWrap.appendChild(fold);
  }

  async function addIdea(item) {
    if (item.library_slug) {
      const recipe = (await library()).find((r) => r.slug === item.library_slug);
      if (recipe) return addReady(recipe);
    }
    let mealId = item.meal_id;
    if (!mealId) {
      const made = await sideIdea(item.name);
      if (!made.ok) { showToast('That could not be added. Check your signal.'); return false; }
      mealId = made.data.id;
    }
    const res = await addPlanEntry({ meal_id: mealId, day_of_week: keys.day_of_week, slot, week_start: keys.week_start });
    if (!res.ok) { showToast('That did not save. Try again.'); return false; }
    requestListSync();
    await load();
    const msg = `${item.name} on the plate.`;
    showToast(msg); announce(msg);
    return true;
  }
  paintIdeas(readListsNow());
  loadLists().then((res) => { if (!destroyed && res && res.data) paintIdeas(res.data); }, () => null);

  async function load() {
    const res = await listPlan(keys.week_start);
    if (destroyed) return;
    if (!res.ok) { status.textContent = 'This meal could not load. Check your signal.'; return; }
    entries = (res.data || []).filter((e) => e.day_of_week === keys.day_of_week && e.slot === slot);
    const ideaIds = entries.filter((e) => isIdea(e.meals)).map((e) => e.meals.id);
    const steps = await listStepsForMeals(ideaIds).catch(() => null);
    if (destroyed) return;
    stepsByMeal = steps && steps.ok ? steps.data : new Map();
    status.textContent = '';
    paint();
    // v11 (13 Dec trace: four dinners took the student 15 taps): Next lands
    // straight in the recipe chooser when that dinner is still empty. Back
    // from the chooser comes here, to the plate.
    if (!pickAsked && /[?&]pick=1\b/.test(String(window.location.hash))) {
      pickAsked = true;
      history.replaceState(null, '', String(window.location.hash).replace(/[?&]pick=1\b/, ''));
      if (!entries.length && !locked()) choose();
    }
  }
  let pickAsked = false;

  function gate() {
    if (!locked()) return false;
    showHearthCard('planSlots');
    return true;
  }

  // ---- Adding ----------------------------------------------------------
  async function addNames(names) {
    let added = 0;
    for (const name of names) {
      const made = await sideIdea(name);
      if (destroyed) return 0;
      if (!made.ok) continue;
      const res = await addPlanEntry({ meal_id: made.data.id, day_of_week: keys.day_of_week, slot, week_start: keys.week_start });
      if (res.ok) added += 1;
    }
    return added;
  }

  async function typeAdd() {
    if (gate()) return;
    const names = sideNames(typeIn.value);
    if (!names.length) { typeIn.focus(); announce('Type what is on the plate first.'); return; }
    typeGo.disabled = true;
    const added = await addNames(names);
    if (destroyed) return;
    typeGo.disabled = false;
    if (!added) { showToast('That did not save. Check your signal and try again.'); return; }
    typeIn.value = '';
    requestListSync();
    await load();
    const msg = `${names.slice(0, added).join(', ')} on the plate.`;
    showToast(msg); announce(msg);
    typeIn.focus();
  }
  typeGo.addEventListener('click', typeAdd);
  typeIn.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); typeAdd(); } });

  function choose(search = null, replaceEntryId = null) {
    if (gate()) return;
    writeDraft({ origin: plateOrigin(iso, slot), day: keys.day_of_week, slot, week_start: keys.week_start, iso,
      mealId: null, mealName: null, search, replaceEntryId });
    navigate('plan-choose');
  }
  addMeal.addEventListener('click', () => choose());
  addItem.addEventListener('click', () => { if (!gate()) openItem(null, addItem); });

  addOut.addEventListener('click', () => {
    if (gate()) return;
    openDetailSheet({
      title: 'Eating out',
      subtitle: `${slotWord}, ${longDay(iso)}`,
      returnFocusTo: addOut,
      build(body, api) {
        const where = el('input', { type: 'text', id: 'plate-out-where', maxlength: '80', autocomplete: 'off' });
        body.appendChild(field('Where? (you can leave this)', where));
        const go = el('button', { type: 'button', class: 'btn btn-primary btn-block', text: 'Mark as eating out' });
        body.appendChild(go);
        go.addEventListener('click', async () => {
          go.disabled = true;
          const made = await goingOutMeal(where.value);
          const res = made.ok ? await addPlanEntry({ meal_id: made.data.id, day_of_week: keys.day_of_week, slot, week_start: keys.week_start }) : made;
          if (destroyed) return;
          go.disabled = false;
          if (!res.ok) { showToast('That did not save. Try again.'); return; }
          api.close();
          requestListSync();
          await load();
          const msg = `${slotWord} is eating out.`;
          showToast(msg); announce(msg);
        });
      }
    });
  });

  // ---- An item: a name, quick steps, or a recipe -------------------------
  function openItem(entry, opener) {
    const meal = entry ? entry.meals || {} : null;
    const had = meal ? stepsByMeal.get(meal.id) || [] : [];
    openDetailSheet({
      title: meal ? meal.name : 'Add an item',
      subtitle: `${slotWord}, ${longDay(iso)}`,
      returnFocusTo: opener,
      build(body, api) {
        let nameIn = null;
        if (!meal) {
          nameIn = el('input', { type: 'text', id: 'plate-item-name', maxlength: '60', autocomplete: 'off', 'aria-describedby': 'plate-ready-h' });
          body.appendChild(field('What is it?', nameIn));
          // v2: ready-made from the library as you type: Steamed broccoli,
          // Boiled basmati rice, Salsa verde. One tap puts it on the plate.
          const readyWrap = el('section', { class: 'plate-ready', 'aria-labelledby': 'plate-ready-h' });
          const readyH = el('h3', { class: 'plate-ready-h', id: 'plate-ready-h', text: 'Ready to cook, from the library' });
          const readyUl = el('ul', { class: 'plan-home-actions plate-ready-list', 'aria-live': 'polite' });
          readyWrap.append(readyH, readyUl);
          readyWrap.hidden = true;
          body.appendChild(readyWrap);
          let timer = null;
          nameIn.addEventListener('input', () => {
            clearTimeout(timer);
            timer = setTimeout(async () => {
              const lib = await library();
              if (destroyed) return;
              const found = readyMatches(lib, nameIn.value, 6);
              readyUl.replaceChildren();
              readyWrap.hidden = !found.length;
              for (const recipe of found) {
                const mins = (Number(recipe.prep_minutes) || 0) + (Number(recipe.cook_minutes) || 0);
                const b = el('button', { type: 'button', class: 'plan-home-action plate-ready-item' }, [
                  el('span', { class: 'plan-home-name' }, [
                    el('span', { class: 'plan-home-meal', text: recipe.name }),
                    el('span', { class: 'plan-home-note', text: [mins ? clockWords(mins) : '', recipe.part_of ? 'part of a dish' : 'step by step, with how-tos'].filter(Boolean).join(' · ') })
                  ]),
                  el('span', { class: 'plan-home-note', 'aria-hidden': 'true', text: 'Add' })
                ]);
                b.setAttribute('aria-label', `Add ${recipe.name} to the plate`);
                b.addEventListener('click', async () => {
                  if (!claimLibrary(recipe.slug).ok) { api.close(); showHearthCard('library'); return; }
                  b.disabled = true;
                  const ok = await addReady(recipe);
                  if (destroyed) return;
                  b.disabled = false;
                  if (ok) api.close();
                });
                readyUl.appendChild(el('li', {}, [b]));
              }
            }, 200);
          });
        }
        const how = el('fieldset', { class: 'plate-how' }, [el('legend', { text: 'How do you want it?' })]);
        const howRow = el('div', { class: 'plate-how-row' });
        const choices = [['name', 'Just the name'], ['steps', 'Quick steps'], ['recipe', 'Find a recipe']];
        let mode = had.length ? 'steps' : 'name';
        const radios = choices.map(([value, label]) => {
          const id = `plate-how-${value}`;
          const r = el('input', { type: 'radio', name: 'plate-how', id, value });
          r.checked = value === mode;
          r.addEventListener('change', () => { mode = value; show(); });
          howRow.appendChild(el('label', { for: id, class: 'plate-how-choice' }, [r, el('span', { text: label })]));
          return r;
        });
        how.appendChild(howRow);
        body.appendChild(how);

        const stepsWrap = el('div', { class: 'plate-steps' });
        const stepsOl = el('ol', { class: 'plate-steps-list' });
        const addStep = el('button', { type: 'button', class: 'btn btn-small', text: '+ Add a step' });
        stepsWrap.append(stepsOl, addStep);
        body.appendChild(stepsWrap);
        let rowN = 0;
        function stepRow(instruction = '', minutes = '') {
          rowN += 1;
          const n = rowN;
          const text = el('input', { type: 'text', id: `plate-step-${n}`, maxlength: '300', autocomplete: 'off', value: instruction });
          const mins = el('input', { type: 'number', id: `plate-step-min-${n}`, min: '0', max: '1440', inputmode: 'numeric', class: 'plate-step-min', value: minutes ? String(minutes) : '' });
          const li = el('li', { class: 'plate-step' }, [
            el('div', { class: 'plate-step-text' }, [el('label', { for: text.id, text: `Step ${stepsOl.children.length + 1}` }), text]),
            el('div', { class: 'plate-step-mins' }, [el('label', { for: mins.id, text: 'Minutes' }), mins])
          ]);
          stepsOl.appendChild(li);
          return text;
        }
        if (had.length) had.forEach((s) => stepRow(s.instruction, s.duration_min || ''));
        else stepRow();
        addStep.addEventListener('click', () => stepRow().focus());

        const err = el('p', { class: 'field-error', role: 'alert' });
        const go = el('button', { type: 'button', class: 'btn btn-primary btn-block' });
        body.append(err, go);

        const extra = el('ul', { class: 'plan-home-actions' });
        if (entry) {
          const off = el('button', { type: 'button', class: 'plan-home-action', text: 'Take it off the plate' });
          off.addEventListener('click', async () => {
            off.disabled = true;
            const res = await removePlanEntry(entry.id);
            if (destroyed) return;
            if (!res.ok) { off.disabled = false; showToast('That did not save. Try again.'); return; }
            api.close();
            requestListSync();
            await load();
            const msg = `${meal.name} taken off.`;
            showToast(msg); announce(msg);
            h1.focus();
          });
          extra.appendChild(el('li', {}, [off]));
          body.appendChild(extra);
        }

        function show() {
          stepsWrap.hidden = mode !== 'steps';
          go.textContent = mode === 'recipe' ? 'Find a recipe' : entry ? 'Save' : 'Add to the plate';
        }
        show();

        go.addEventListener('click', async () => {
          err.textContent = '';
          const name = meal ? meal.name : String(nameIn.value || '').trim();
          if (!name) { err.textContent = 'Give it a name first.'; nameIn.focus(); return; }
          if (mode === 'recipe') { api.close(); choose(name, entry ? entry.id : null); return; }
          const steps = mode === 'steps' ? cleanSteps([...stepsOl.children].map((li) => {
            const inputs = li.querySelectorAll('input');
            return { instruction: inputs[0].value, minutes: inputs[1].value };
          })) : [];
          if (mode === 'steps' && !steps.length) { err.textContent = 'Write at least one step.'; stepsOl.querySelector('input').focus(); return; }
          go.disabled = true;
          go.textContent = 'Saving…';
          let mealId = meal ? meal.id : null;
          if (!mealId) {
            const made = await sideIdea(sideNames(name)[0] || name);
            if (destroyed) return;
            if (!made.ok) { go.disabled = false; show(); err.textContent = 'That did not save. Check your signal and try again.'; return; }
            mealId = made.data.id;
          }
          if (mode === 'steps' || had.length) {
            const saved = await saveIdeaSteps(mealId, steps);
            if (destroyed) return;
            if (!saved.ok) { go.disabled = false; show(); err.textContent = 'The steps did not save. Try again.'; return; }
          }
          if (!entry) {
            const res = await addPlanEntry({ meal_id: mealId, day_of_week: keys.day_of_week, slot, week_start: keys.week_start });
            if (destroyed) return;
            if (!res.ok) { go.disabled = false; show(); err.textContent = 'That did not save. Try again.'; return; }
            requestListSync();
          }
          api.close();
          await load();
          const msg = entry ? `${name} saved.` : `${name} on the plate.`;
          showToast(msg); announce(msg);
        });
        (nameIn || radios[0]).focus();
      }
    });
  }

  // ---- v2: the library, read once, for ready-made items ----------------------
  let libraryCache = null;
  async function library() {
    if (!libraryCache) {
      const res = await loadAllRecipes().catch(() => null);
      libraryCache = res && res.ok ? res.data : [];
    }
    return libraryCache;
  }

  async function addReady(recipe) {
    const saved = await addLibraryRecipe(recipe);
    const meal = saved.ok ? saved.data : saved.existing;
    if (!meal) { showToast('That could not be added. Check your signal.'); return false; }
    const res = await addPlanEntry({ meal_id: meal.id, day_of_week: keys.day_of_week, slot, week_start: keys.week_start });
    if (!res.ok) { showToast('That did not save. Try again.'); return false; }
    requestListSync();
    await load();
    const msg = `${recipe.name} on the plate.`;
    showToast(msg); announce(msg);
    return true;
  }

  // ---- A recipe (or eating out, or something cooked already) ---------------
  function openPart(entry, opener) {
    const meal = entry.meals || {};
    const href = recipeHrefFor(entry);
    openDetailSheet({
      title: meal.name || 'A meal',
      subtitle: `${slotWord}, ${longDay(iso)}`,
      returnFocusTo: opener,
      build(body, api) {
        if (!isLeftover(entry) && !isGoingOut(meal)) {
          body.appendChild(el('div', { class: 'plan-home-portions' }, [portionsControl(entry, { members, onChange: () => requestListSync() })]));
        }
        if (href) body.appendChild(el('a', { class: 'btn btn-primary btn-block', href, text: 'Open the recipe' }));
        const ul = el('ul', { class: 'plan-home-actions' });
        const action = (text, fn) => {
          const b = el('button', { type: 'button', class: 'plan-home-action', text });
          b.addEventListener('click', () => fn(b));
          ul.appendChild(el('li', {}, [b]));
        };
        if (leftoversReady() && !isLeftover(entry) && !isGoingOut(meal)) {
          action('Some left over', () => { api.close(); openLeftoverSheet({ entry, entries, weekStart: entry.week_start, returnFocusTo: opener, onAdded: () => { if (!destroyed) load(); } }); });
        }
        action('Take it off the plate', async (b) => {
          b.disabled = true;
          const res = await removePlanEntry(entry.id);
          if (destroyed) return;
          if (!res.ok) { b.disabled = false; showToast('That did not save. Try again.'); return; }
          api.close();
          requestListSync();
          await load();
          const msg = `${meal.name || 'It'} taken off.`;
          showToast(msg); announce(msg);
          h1.focus();
        });
        body.appendChild(ul);
      }
    });
  }

  moveAll.addEventListener('click', () => {
    openDaySheet({
      opener: moveAll, title: 'Move', subtitle: `${slotWord}, ${longDay(iso)}`, todayIso,
      iso, slot: ['breakfast', 'lunch', 'dinner'].includes(slot) ? slot : 'dinner',
      async onChoose({ iso: to, slot: toSlot }) {
        const res = await moveEntries(entries.map((e) => ({ entry_id: e.id, iso: to, slot: toSlot })));
        if (destroyed) return false;
        if (!res.ok) { showToast(res.error.message); return false; }
        const msg = `Moved to ${longDay(to)}.`;
        showToast(msg); announce(msg);
        window.location.hash = plateHref(to, toSlot);
        return true;
      }
    });
  });

  // ---- A recipe chosen for this plate comes back here ----------------------
  async function deliverChoice() {
    const draft = readDraft();
    const from = draft && placeFromOrigin(draft.origin);
    if (!(from && from.iso === iso && from.slot === slot && draft.mealId)) return;
    clearDraft();
    const res = await addPlanEntry({ meal_id: draft.mealId, day_of_week: keys.day_of_week, slot, week_start: keys.week_start });
    if (destroyed) return;
    if (!res.ok) { showToast('That did not save. Try again.'); return; }
    if (draft.replaceEntryId) await removePlanEntry(draft.replaceEntryId);
    requestListSync();
    const msg = `${draft.mealName || 'The recipe'} on the plate.`;
    showToast(msg); announce(msg);
  }

  paint();
  status.textContent = 'Loading…';
  Promise.all([loadHearth().catch(() => null), getHousehold().catch(() => null)]).then(async ([, household]) => {
    if (destroyed) return;
    members = household && household.ok ? ((household.data && household.data.members) || []) : [];
    await deliverChoice();
    if (destroyed) return;
    await load();
  });
  h1.focus();

  return () => { destroyed = true; };
}

/** Quick choices for how many a meal is for: 1 to 6, and everyone. Pure. */
export function sizeChoices(members = []) {
  const out = [1, 2, 3, 4, 5, 6].map((n) => ({ value: n, label: n === 1 ? 'Just me (1)' : String(n) }));
  const everyone = members.length > 1 ? Math.ceil(peoplePortions({ member_ids: [] }, members) || 0) : 0;
  if (everyone > 1) {
    const same = out.find((c) => c.value === everyone);
    if (same) same.label = `Everyone (${everyone})`;
    else out.push({ value: everyone, label: `Everyone (${everyone})` });
  }
  return out;
}
