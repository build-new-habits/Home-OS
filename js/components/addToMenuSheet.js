// js/components/addToMenuSheet.js — 5 Dec 2026 v1
// "+ My menu": one course, with its drinks, into a menu of your own.
//
// Graeme, 5 Dec 2026: "when I find a menu and I like an element of it, I want
// to add that, but also the drink pairing that comes with it."
//
// The drinks belong to a course in a menu, not to the recipe, so the course
// travels whole: the dish, its sides (for a main) and the soft drink and the
// drink with alcohol chosen for it. From a ready-made menu that is the
// menu's own course. From a recipe page it is the course from the menu you
// came from, or else the first ready-made menu that serves the dish, or else
// drinks chosen for dishes like it (data/myMenus.js suggestDrinks).
//
// The sheet shows the drinks before you choose, lists your menus saying
// what each would gain or replace ("replaces Prawn cocktail"), and offers a
// new menu. Free keeps one menu of its own.

import { el } from '../lib/dom.js';
import { announce } from '../lib/a11y.js';
import { showToast } from './toast.js';
import { openDetailSheet } from './detailSheet.js';
import { showHearthCard } from './hearthCard.js';
import { loadHearth, isHearth } from '../data/hearth.js';
import { COURSE_WORDS, OCCASIONS, loadMenus } from '../data/menus.js';
import { loadAllRecipes } from '../data/recipeLibrary.js';
import {
  COURSES, FREE_MENUS, cleanCourse, listMyMenus, saveMyMenu, pairingPool, suggestDrinks
} from '../data/myMenus.js';

/** What adding this course does to a menu, in words. Pure. */
export function addWords(menu, course) {
  const have = ((menu && menu.courses) || []).find((c) => c.course === course.course);
  if (!have) return `Adds a ${COURSE_WORDS[course.course].toLowerCase()}`;
  if ((have.recipe && have.recipe === course.recipe) || (have.meal_id && have.meal_id === course.meal_id)) return 'Already on it: updates its drinks';
  return `Replaces ${have.name || 'the ' + COURSE_WORDS[course.course].toLowerCase()}`;
}

/** The menu with this course in its place. Pure. */
export function withCourse(menu, course) {
  const rest = ((menu && menu.courses) || []).filter((c) => c.course !== course.course);
  return { ...menu, courses: COURSES.map((k) => (k === course.course ? course : rest.find((c) => c.course === k))).filter(Boolean) };
}

/**
 * A recipe's course with drinks, for the recipe page. Pure.
 * fromMenu: the ready-made menu the person came from, if any.
 */
export function courseForRecipe(recipe, { fromMenu = null, pool = [] } = {}) {
  if (!recipe || !COURSES.includes(recipe.course)) return null;
  const inMenu = fromMenu && (fromMenu.courses || []).find((c) => c.recipe === recipe.slug);
  if (inMenu) return cleanCourse({ ...inMenu, name: recipe.name });
  const ideas = suggestDrinks(recipe.course, recipe.slug, recipe, pool, 1);
  return cleanCourse({
    course: recipe.course, recipe: recipe.slug, name: recipe.name, sides: [],
    pairing: { soft: ideas.soft[0] || { text: '' }, alcoholic: ideas.alcoholic[0] || { text: '' } }
  });
}

/** Loads the menus and finds the course for a recipe page (with ?menu=occasion:slug). */
export async function loadCourseForRecipe(recipe, menuRef = '') {
  const keys = Object.keys(OCCASIONS);
  const docs = await Promise.all(keys.map((k) => loadMenus(k).then((d) => (d.ok ? d.data : null), () => null)));
  let fromMenu = null;
  if (menuRef && menuRef.includes(':')) {
    const [occ, slug] = menuRef.split(':');
    const doc = docs[keys.indexOf(occ)];
    fromMenu = doc ? (doc.menus || []).find((m) => m.slug === slug) || null : null;
  }
  const lib = await loadAllRecipes().catch(() => ({ ok: false }));
  const bySlug = new Map(((lib.ok && lib.data) || []).map((r) => [r.slug, r]));
  return courseForRecipe(recipe, { fromMenu, pool: pairingPool(docs.filter(Boolean), bySlug) });
}

function drinksLine(course) {
  const s = course.pairing.soft.text;
  const a = course.pairing.alcoholic.text;
  return [s ? `Soft: ${s}` : '', a ? `With alcohol: ${a}` : ''].filter(Boolean).join(' · ') || 'No drinks yet: choose them on your menu.';
}

/**
 * @param {{ opener: HTMLElement, course: object }} o  course in my_menus shape
 */
export async function openAddToMenu({ opener, course }) {
  const clean = cleanCourse(course);
  if (!clean) { showToast('Only a starter, main or pudding can go on a menu.'); return; }
  await loadHearth().catch(() => null);
  const res = await listMyMenus();
  if (!res.ok) { showToast('Your menus could not load. Check your signal.'); return; }
  const menus = res.data;
  const sides = clean.sides.length ? `, with ${clean.sides.length} side${clean.sides.length === 1 ? '' : 's'}` : '';
  openDetailSheet({
    title: 'Add to your menu',
    subtitle: `${clean.name}${sides}, and its drinks`,
    returnFocusTo: opener,
    build(body, api) {
      body.appendChild(el('p', { class: 'field-hint', text: drinksLine(clean) }));
      const put = async (menu, btn) => {
        btn.disabled = true;
        const saved = await saveMyMenu(withCourse(menu, clean));
        btn.disabled = false;
        if (!saved.ok) { showToast(saved.error.message); return; }
        api.close();
        const msg = `${clean.name} is the ${COURSE_WORDS[clean.course].toLowerCase()} in ${saved.data.name}, with its drinks.`;
        showToast(msg); announce(msg);
      };
      if (menus.length) {
        const ul = el('ul', { class: 'plain-list my-menu-picks', 'aria-label': 'Your menus' });
        for (const m of menus) {
          const b = el('button', { type: 'button', class: 'my-menu-pick my-menu-pick-rich' }, [
            el('span', { class: 'my-menu-pick-name' }, [el('span', { text: m.name }), el('span', { class: 'my-menu-pick-facts', text: addWords(m, clean) })])
          ]);
          b.addEventListener('click', () => put(m, b));
          ul.appendChild(el('li', {}, [b]));
        }
        body.appendChild(ul);
      }
      const fresh = el('button', { type: 'button', class: 'btn btn-block', text: '+ A new menu' });
      fresh.addEventListener('click', () => {
        if (!isHearth() && menus.length >= FREE_MENUS) { showHearthCard('myMenus'); return; }
        put({ name: `My ${COURSE_WORDS[clean.course].toLowerCase()} menu`, serves: 4, courses: [] }, fresh);
      });
      body.appendChild(fresh);
    }
  });
}
