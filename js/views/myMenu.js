// js/views/myMenu.js — 5 Dec 2026 v2
// v2 (Graeme: "it's just a long list"): choosing a course is smart. Goes well with
// what is on the menu first, with why; Narrow it down by type, light or rich,
// effort and budget; each dish says Light · Easy · 25 min · Fish (lib/menuMatch.js).
// Build your own menu (#/my-menu, #/my-menu?id=, #/my-menu?from=<occasion>:<slug>).
// Graeme, 5 Dec 2026: starters, mains and puddings, and keep the drink pairings.
//
// Laid out like a ready-made menu (views/menu.js): Starter, Main with its
// sides, Pudding, each with To drink: soft and with alcohol. Choose a dish
// from the library or your own recipes; the drinks fill in from the pairings
// chosen for that dish in the ready-made menus, then for dishes like it.
// Change either, or write your own. Saved as you go.
// Put this menu on a day: every dish on one plate, sized for the menu.

import { el, field } from '../lib/dom.js';
import { announce } from '../lib/a11y.js';
import { showToast } from '../components/toast.js';
import { openDetailSheet } from '../components/detailSheet.js';
import { openDaySheet } from '../components/daySheet.js';
import { confirmDialog } from '../components/confirmDialog.js';
import { showHearthCard } from '../components/hearthCard.js';
import { loadHearth, isHearth } from '../data/hearth.js';
import { loadAllRecipes, addLibraryRecipe } from '../data/recipeLibrary.js';
import { referenceBySlug } from '../data/foodReference.js';
import { recipeNutrition } from '../data/nutrition.js';
import { TYPES, FEELS, EFFORTS, BUDGETS, facts, factLine, menuLinks, rankDishes } from '../lib/menuMatch.js';
import { listMeals } from '../data/meals.js';
import { addPlanEntry } from '../data/mealPlan.js';
import { planKeys, longDay } from '../data/planLists.js';
import { requestListSync } from '../data/listSync.js';
import { OCCASIONS, COURSE_WORDS, loadMenus, recipeHref } from '../data/menus.js';
import {
  COURSES, FREE_MENUS, cleanMenu, fromReadyMade, getMyMenu, listMyMenus, saveMyMenu, deleteMyMenu,
  pairingPool, suggestDrinks, myMenuHref
} from '../data/myMenus.js';
import { navigate } from '../router.js';
import { todayIso } from '../lib/dates.js';
import { peopleWords } from '../lib/cookFor.js';

const OCCASIONS_PAGE = '#/occasions';
const PICK_WORDS = { starter: 'Choose a starter', main: 'Choose a main', pudding: 'Choose a pudding' };

function param(name) {
  return new URLSearchParams(String(window.location.hash).split('?')[1] || '').get(name) || '';
}

/** Dishes that fit a course, best match first. Pure. */
export function pickList(recipes = [], course = '', term = '', limit = 40) {
  const q = String(term || '').trim().toLowerCase();
  const fits = recipes.filter((r) => {
    if (!r || !r.name) return false;
    if (course === 'side') return !r.own && !r.course && r.default_slot === 'dinner';
    return r.course === course || r.own;
  });
  const hits = q ? fits.filter((r) => r.name.toLowerCase().includes(q)) : fits;
  const rank = (r) => (q && r.name.toLowerCase().startsWith(q) ? 0 : 1) + (r.own ? -0.5 : 0);
  return hits.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name)).slice(0, limit);
}

export function render(mountEl) {
  let destroyed = false;
  const page = el('div', { class: 'menu-page my-menu' });
  const back = el('a', { class: 'back-link', href: OCCASIONS_PAGE, text: 'Seasons and occasions' });
  const h1 = el('h1', { tabindex: '-1', text: 'Your menu' });
  const status = el('p', { class: 'field-hint', role: 'status', 'aria-live': 'polite', text: 'Getting the recipes…' });
  mountEl.append(back, h1, status, page);

  let menu = cleanMenu({ name: 'My menu', courses: [] });
  let bySlug = new Map();
  let ownById = new Map();
  let everything = [];
  let pool = [];
  let factsOf = new Map();
  let links = { together: new Map(), occasions: new Map() };
  let filters = { type: '', feel: '', effort: '', budget: '' };
  let onPhone = false;

  const name = el('input', { type: 'text', id: 'my-menu-name', maxlength: '80', autocomplete: 'off' });
  const serves = el('input', { type: 'number', id: 'my-menu-serves', min: '1', max: '24', inputmode: 'numeric' });
  const head = el('div', { class: 'my-menu-head' }, [field('Menu name', name), field('For how many people', serves)]);
  const courses = el('div', { class: 'my-menu-courses' });
  const putOn = el('button', { type: 'button', class: 'btn btn-primary btn-block', text: 'Put this menu on a day', 'aria-haspopup': 'dialog' });
  const remove = el('button', { type: 'button', class: 'btn btn-block btn-danger', text: 'Delete this menu' });
  const foot = el('div', { class: 'my-menu-foot' }, [putOn, remove]);

  function dishOf(c) {
    if (!c) return null;
    if (c.recipe) return bySlug.get(c.recipe) || null;
    return c.meal_id ? ownById.get(c.meal_id) || null : null;
  }
  function hrefOf(c) {
    if (c.recipe) return recipeHref(c.recipe);
    return c.meal_id ? `#/recipe?m=${encodeURIComponent(c.meal_id)}` : null;
  }

  let saving = Promise.resolve();
  function save(words) {
    saving = saving.then(async () => {
      if (!menu.courses.length) return;
      const res = await saveMyMenu(menu);
      if (destroyed) return;
      if (!res.ok) { status.textContent = res.error.message; return; }
      const firstSave = !menu.id;
      menu.id = res.data.id;
      onPhone = Boolean(res.onPhone);
      status.textContent = onPhone ? 'Saved on this phone. It moves to your household after the next database update.' : 'Saved.';
      if (words) announce(words);
      if (firstSave) history.replaceState(null, '', myMenuHref(menu.id));
    });
    return saving;
  }

  // ---- Drinks ------------------------------------------------------------------
  function drinkButton(c, side, label) {
    const d = (c.pairing && c.pairing[side]) || { text: '' };
    const b = el('button', { type: 'button', class: 'my-menu-drink', 'aria-haspopup': 'dialog' }, [
      el('span', { class: 'my-menu-drink-label', text: label }),
      el('span', { class: 'my-menu-drink-text', text: d.text || 'Choose a drink' }),
      el('span', { class: 'my-menu-drink-change', text: 'Change' })
    ]);
    b.setAttribute('aria-label', `${label} with the ${COURSE_WORDS[c.course].toLowerCase()}: ${d.text || 'none chosen'}. Change`);
    b.addEventListener('click', () => openDrinks(c, side, label, b));
    return b;
  }

  function openDrinks(c, side, label, opener) {
    const dish = dishOf(c);
    const ideas = suggestDrinks(c.course, c.recipe, dish, pool, 8)[side];
    const current = (c.pairing && c.pairing[side] && c.pairing[side].text) || '';
    openDetailSheet({
      title: side === 'soft' ? 'A soft drink' : 'A drink with alcohol',
      subtitle: `With ${c.name || COURSE_WORDS[c.course].toLowerCase()}`,
      returnFocusTo: opener,
      build(body, api) {
        const choose = (drink) => {
          c.pairing = { ...(c.pairing || {}), [side]: drink };
          api.close(); paint();
          save(`${label}: ${drink.text || 'none'}.`);
        };
        if (ideas.length) {
          body.appendChild(el('p', { class: 'field-hint', text: 'Chosen for this dish, or for dishes like it, in the ready-made menus.' }));
          const ul = el('ul', { class: 'plain-list my-menu-picks' });
          for (const d of ideas) {
            const b = el('button', { type: 'button', class: 'my-menu-pick', 'aria-pressed': String(d.text === current), text: d.text });
            b.addEventListener('click', () => choose(d));
            ul.appendChild(el('li', {}, [b]));
          }
          body.appendChild(ul);
        }
        const own = el('input', { type: 'text', id: 'my-drink-own', maxlength: '160', autocomplete: 'off' });
        own.value = ideas.some((d) => d.text === current) ? '' : current;
        const ok = el('button', { type: 'button', class: 'btn btn-block', text: 'Use this' });
        ok.addEventListener('click', () => {
          if (!own.value.trim()) { own.focus(); return; }
          choose({ text: own.value.trim() });
        });
        body.append(field('Or write your own', own), ok);
        if (current) {
          const none = el('button', { type: 'button', class: 'btn btn-block btn-quiet', text: 'No drink for this course' });
          none.addEventListener('click', () => choose({ text: '' }));
          body.appendChild(none);
        }
      }
    });
  }

  // ---- Choosing dishes ---------------------------------------------------------------
  function openPicker(courseKey, opener, onPick) {
    if (courseKey === 'side') return openSidePicker(opener, onPick);
    const chosen = menu.courses.filter((c) => c.course !== courseKey).map(dishOf).filter(Boolean);
    openDetailSheet({
      title: PICK_WORDS[courseKey],
      subtitle: chosen.length ? `Best with ${chosen.map((r) => r.name).join(' and ')} first` : 'From the library and your own recipes',
      returnFocusTo: opener,
      build(body, api) {
        const search = el('input', { type: 'search', id: 'my-menu-search', autocomplete: 'off', enterkeyhint: 'search' });
        const list = el('ul', { class: 'plain-list my-menu-picks', 'aria-label': 'Dishes' });
        const count = el('p', { class: 'field-hint', role: 'status', 'aria-live': 'polite' });
        // Narrow it down: folded away, and says what is on.
        const fold = el('details', { class: 'my-menu-filters' });
        const summary = el('summary', { text: 'Narrow it down' });
        fold.appendChild(summary);
        const groups = [['type', 'Type', TYPES], ['feel', 'Light or rich', FEELS], ['effort', 'Effort', EFFORTS], ['budget', 'Budget', BUDGETS]];
        const paintSummary = () => {
          const on = groups.filter(([k]) => filters[k]).map(([k, , opts]) => opts.find((o) => o.value === filters[k]).label);
          summary.textContent = on.length ? `Narrow it down: ${on.join(', ')}` : 'Narrow it down';
        };
        for (const [key, label, opts] of groups) {
          const gid = `my-filter-${key}`;
          const row = el('div', { class: 'my-menu-chips', role: 'group', 'aria-labelledby': gid });
          const paintRow = () => row.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === filters[key])));
          for (const o of opts) {
            const b = el('button', { type: 'button', class: 'chip-toggle', text: o.label });
            b.dataset.v = o.value;
            b.addEventListener('click', () => { filters[key] = o.value; paintRow(); paintSummary(); show(); });
            row.appendChild(b);
          }
          paintRow();
          fold.append(el('p', { class: 'my-menu-filter-h', id: gid, text: label }), row);
        }
        paintSummary();
        if (Object.values(filters).some(Boolean)) fold.open = true;
        function show() {
          const hits = rankDishes(everything, { course: courseKey, term: search.value, filters, chosen, factsOf, links });
          count.textContent = hits.length
            ? (chosen.length && !search.value ? 'Best matches first.' : '')
            : 'Nothing matches. Try another word, or fewer filters.';
          list.replaceChildren(...hits.map(({ recipe: r, facts: f, reasons }) => {
            const b = el('button', { type: 'button', class: 'my-menu-pick my-menu-pick-rich' }, [
              el('span', { class: 'my-menu-pick-name' }, [
                el('span', { text: r.name }),
                el('span', { class: 'my-menu-pick-facts', text: factLine(f) }),
                reasons.length ? el('span', { class: 'my-menu-pick-why', text: `Goes well: ${reasons.join('; ')}` }) : null
              ].filter(Boolean)),
              r.own ? el('span', { class: 'my-menu-own', text: 'Yours' }) : null
            ].filter(Boolean));
            b.addEventListener('click', () => { api.close(); onPick(r); });
            return el('li', {}, [b]);
          }));
        }
        search.addEventListener('input', show);
        body.append(field('Search', search), fold, count, list);
        show();
      }
    });
  }

  function openSidePicker(opener, onPick) {
    openDetailSheet({
      title: 'Add a side',
      subtitle: 'Basics and parts of recipes',
      returnFocusTo: opener,
      build(body, api) {
        const search = el('input', { type: 'search', id: 'my-menu-search', autocomplete: 'off', enterkeyhint: 'search' });
        const list = el('ul', { class: 'plain-list my-menu-picks', 'aria-label': 'Sides' });
        const count = el('p', { class: 'field-hint', role: 'status', 'aria-live': 'polite' });
        const show = () => {
          const hits = pickList(everything, 'side', search.value);
          count.textContent = hits.length ? '' : 'Nothing matches. Try another word.';
          list.replaceChildren(...hits.map((r) => {
            const b = el('button', { type: 'button', class: 'my-menu-pick', text: r.name });
            b.addEventListener('click', () => { api.close(); onPick(r); });
            return el('li', {}, [b]);
          }));
        };
        search.addEventListener('input', show);
        body.append(field('Search', search), count, list);
        show();
      }
    });
  }

  function setDish(courseKey, r) {
    const existing = menu.courses.find((c) => c.course === courseKey);
    const ideas = suggestDrinks(courseKey, r.own ? null : r.slug, r, pool, 1);
    const next = {
      course: courseKey,
      recipe: r.own ? null : r.slug,
      meal_id: r.own ? r.id : null,
      name: r.name,
      sides: existing ? existing.sides : [],
      pairing: { soft: ideas.soft[0] || { text: '' }, alcoholic: ideas.alcoholic[0] || { text: '' } }
    };
    menu.courses = COURSES.map((k) => (k === courseKey ? next : menu.courses.find((c) => c.course === k))).filter(Boolean);
    paint();
    save(`${COURSE_WORDS[courseKey]}: ${r.name}, with drinks to match.`);
  }

  function courseSection(courseKey) {
    const c = menu.courses.find((x) => x.course === courseKey);
    const id = `my-${courseKey}-h`;
    const section = el('section', { class: 'menu-course', 'aria-labelledby': id }, [el('h2', { id, text: COURSE_WORDS[courseKey] })]);
    if (!c) {
      const pick = el('button', { type: 'button', class: 'btn btn-block', text: PICK_WORDS[courseKey], 'aria-haspopup': 'dialog' });
      pick.addEventListener('click', () => openPicker(courseKey, pick, (r) => setDish(courseKey, r)));
      section.appendChild(pick);
      return section;
    }
    const href = hrefOf(c);
    const dishUl = el('ul', { class: 'hub-list' }, [el('li', { class: 'hub-item' }, [
      el('a', { class: 'hub-link', href: href || '#/occasions' }, [
        el('span', { class: 'hub-text' }, [el('span', { class: 'hub-title', text: c.name || 'A dish' })]),
        el('span', { class: 'hub-chevron', 'aria-hidden': 'true', text: '›' })
      ])
    ])]);
    const change = el('button', { type: 'button', class: 'btn btn-small', text: 'Change', 'aria-haspopup': 'dialog' });
    change.setAttribute('aria-label', `Change the ${COURSE_WORDS[courseKey].toLowerCase()}`);
    change.addEventListener('click', () => openPicker(courseKey, change, (r) => setDish(courseKey, r)));
    const drop = el('button', { type: 'button', class: 'btn btn-small btn-quiet', text: 'Remove' });
    drop.setAttribute('aria-label', `Remove the ${COURSE_WORDS[courseKey].toLowerCase()}`);
    drop.addEventListener('click', () => {
      if (menu.courses.length === 1) { showToast('A menu needs at least one course. Delete the menu instead.'); return; }
      menu.courses = menu.courses.filter((x) => x !== c);
      paint(); save(`${COURSE_WORDS[courseKey]} removed.`);
    });
    section.append(dishUl, el('div', { class: 'my-menu-row' }, [change, drop]));

    if (courseKey === 'main') {
      section.appendChild(el('h3', { text: 'On the side' }));
      const sides = el('ul', { class: 'plain-list my-menu-sides' });
      c.sides.forEach((s, i) => {
        const r = bySlug.get(s);
        const x = el('button', { type: 'button', class: 'btn btn-small btn-quiet', text: 'Remove' });
        x.setAttribute('aria-label', `Remove ${r ? r.name : 'this side'}`);
        x.addEventListener('click', () => { c.sides.splice(i, 1); paint(); save('Side removed.'); });
        sides.appendChild(el('li', { class: 'my-menu-side' }, [
          r ? el('a', { href: recipeHref(s), text: r.name }) : el('span', { text: s }), x
        ]));
      });
      const addSide = el('button', { type: 'button', class: 'btn btn-small', text: '+ A side', 'aria-haspopup': 'dialog' });
      addSide.addEventListener('click', () => openPicker('side', addSide, (r) => {
        if (r.own) { showToast('Sides come from the library for now: Basics and parts of recipes.'); return; }
        if (!c.sides.includes(r.slug)) c.sides.push(r.slug);
        paint(); save(`${r.name} on the side.`);
      }));
      section.append(sides, addSide);
    }

    section.appendChild(el('h3', { text: 'To drink' }));
    section.appendChild(el('div', { class: 'my-menu-drinks' }, [drinkButton(c, 'soft', 'Soft'), drinkButton(c, 'alcoholic', 'With alcohol')]));
    return section;
  }

  function paint() {
    h1.textContent = menu.name || 'Your menu';
    document.title = `${h1.textContent} · Home`;
    courses.replaceChildren(...COURSES.map(courseSection));
    foot.hidden = !menu.courses.length;
    remove.hidden = !menu.id;
  }

  name.addEventListener('change', () => { menu.name = name.value.trim() || 'My menu'; h1.textContent = menu.name; save('Name saved.'); });
  serves.addEventListener('change', () => {
    menu.serves = Math.max(1, Math.min(24, Math.round(Number(serves.value) || 4)));
    serves.value = String(menu.serves); save(`For ${peopleWords(menu.serves)}.`);
  });

  putOn.addEventListener('click', () => {
    openDaySheet({
      opener: putOn, title: 'Put on a day', subtitle: menu.name, todayIso: todayIso(), slot: 'dinner',
      async onChoose({ iso, slot }) {
        const keys = planKeys(iso);
        let placed = 0; let failed = 0;
        const parts = [];
        for (const c of menu.courses) {
          parts.push(c.recipe ? { slug: c.recipe } : { id: c.meal_id });
          for (const s of c.sides || []) parts.push({ slug: s });
        }
        for (const p of parts) {
          let mealId = p.id || null;
          if (p.slug) {
            const r = bySlug.get(p.slug);
            if (!r) { failed += 1; continue; }
            const made = await addLibraryRecipe(r).catch((error) => ({ ok: false, error }));
            mealId = made.ok ? made.data.id : (made.existing ? made.existing.id : null);
          }
          if (!mealId) { failed += 1; continue; }
          const added = await addPlanEntry({ meal_id: mealId, day_of_week: keys.day_of_week, slot, week_start: keys.week_start, serves_override: menu.serves });
          if (added.ok) placed += 1; else failed += 1;
          if (destroyed) return true;
        }
        requestListSync();
        const msg = failed
          ? `${placed} of ${parts.length} dishes are on ${longDay(iso)}. ${failed} could not be added; try again.`
          : `${menu.name} is on ${longDay(iso)}, for ${peopleWords(menu.serves)}. The shopping list will follow.`;
        showToast(msg); announce(msg);
        return placed > 0;
      }
    });
  });

  remove.addEventListener('click', async () => {
    if (!menu.id) return;
    const sure = await confirmDialog({ title: `Delete ${menu.name}?`, message: 'The menu goes. The recipes in it stay where they are.', confirmLabel: 'Delete', cancelLabel: 'Keep it' });
    if (!sure) return;
    const res = await deleteMyMenu(menu.id);
    if (!res.ok) { showToast('That could not be deleted just now.'); return; }
    showToast(`${menu.name} deleted.`);
    navigate('occasions');
  });

  (async () => {
    await loadHearth().catch(() => null);
    const [library, own, docsByKey] = await Promise.all([loadAllRecipes(), listMeals().catch(() => ({ ok: false })),
      Promise.all(Object.keys(OCCASIONS).map((k) => loadMenus(k).then((d) => (d.ok ? d.data : null), () => null)))]);
    const docs = docsByKey.filter(Boolean);
    if (destroyed) return;
    const recipes = (library.ok && library.data) || [];
    bySlug = new Map(recipes.map((r) => [r.slug, r]));
    const mine = own && own.ok ? (own.data || []).filter((m) => !m.library_ref && m.name) : [];
    ownById = new Map(mine.map((m) => [m.id, m]));
    everything = [...recipes, ...mine.map((m) => ({ ...m, own: true }))];
    pool = pairingPool(docs, bySlug);
    const refs = await referenceBySlug().catch(() => new Map());
    if (destroyed) return;
    const kcalOf = (r) => { try { const n = recipeNutrition(r, refs); return n && n.perServing ? n.perServing.calories : null; } catch { return null; } };
    factsOf = facts(everything.filter((r) => ['starter', 'main', 'pudding'].includes(r.course) || r.own), kcalOf);
    links = menuLinks(Object.fromEntries(Object.keys(OCCASIONS).map((k, i) => [k, docsByKey[i]])));

    const id = param('id');
    const from = param('from');
    if (id) {
      const got = await getMyMenu(id);
      if (destroyed) return;
      if (!got.ok) { h1.textContent = 'Menu not found'; status.textContent = 'This menu is not here any more. Go back to choose another.'; return; }
      menu = got.data; onPhone = Boolean(got.onPhone);
    } else {
      // A new menu: Free keeps one of its own.
      const all = await listMyMenus();
      if (destroyed) return;
      if (!isHearth() && all.ok && all.data.length >= FREE_MENUS) {
        h1.textContent = 'Your menu';
        status.textContent = '';
        page.appendChild(el('p', { text: 'Free keeps one menu of your own. Change that one, or have as many as you like with Hearth.' }));
        page.appendChild(el('a', { class: 'btn btn-block', href: myMenuHref(all.data[0].id), text: `Open ${all.data[0].name}` }));
        showHearthCard('myMenus');
        return;
      }
      if (from && from.includes(':')) {
        const [occ, slug] = from.split(':');
        const doc = OCCASIONS[occ] ? await loadMenus(occ) : { ok: false };
        const ready = doc.ok ? (doc.data.menus || []).find((m) => m.slug === slug) : null;
        if (ready) menu = fromReadyMade(ready, occ, bySlug);
      }
    }
    name.value = menu.name;
    serves.value = String(menu.serves);
    status.textContent = id ? (onPhone ? 'Kept on this phone until the next database update.' : '') : 'Choose a dish for any course. Drinks to match fill in by themselves; change them as you like.';
    page.append(head, courses, foot);
    paint();
    if (!id && menu.courses.length) save('Your copy is saved. Change anything.');
  })().catch((err) => { console.error('My menu:', err); status.textContent = 'The recipes could not load. Check your connection, then open this page again.'; });

  return () => { destroyed = true; };
}
