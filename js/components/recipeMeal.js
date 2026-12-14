// js/components/recipeMeal.js — 13 Dec 2026 v1
// "Make it a meal" on a recipe page: the sides that go with a main, ticked
// to start with, and a soft drink and a drink with alcohol to go with it.
//
// Graeme, 13 Dec 2026, on Grilled sea bass with chilli and lime: "Where's my
// recommended sides to go with this? Or drinks pairing? It's just the main",
// and then: "the adding to the plan needs to be super easy, like a block add
// rather than one at a time".
//
// So one carb and one vegetable start ticked (goesWith.startingSides), and
// the page's own Add to plan puts the main and every ticked side on the day
// in one go. Unticking is one tap. Native checkboxes with visible labels; each
// side's recipe is a separate link, so the tick and the link never share a
// target. The drinks are suggestions: a library drink opens as a recipe.
//
// Lunch gets the soft drink only; a vegan dish's wine says to check the
// label; "Hide drinks with alcohol" is remembered on this phone.

import { el } from '../lib/dom.js';
import { announce } from '../lib/a11y.js';
import { sidesFor, startingSides } from '../data/goesWith.js';
import { pairDrinks, menuPairingFor, readNoAlcohol, writeNoAlcohol } from '../data/drinkPairing.js';

let uid = 0;

/** "about 20 min", or '' when the recipe gives no time. Pure. */
export function sideMinutes(r) {
  const m = (Number(r && r.prep_minutes) || 0) + (Number(r && r.cook_minutes) || 0);
  return m > 0 ? `${m} min` : '';
}

/** "Jasmine rice and Stir-fried pak choi" (lower case after the first). Pure. */
export function sideWords(sides = []) {
  const names = sides.map((s, i) => (i === 0 ? s.name : s.name.charAt(0).toLowerCase() + s.name.slice(1)));
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/**
 * @param {object} o
 * @param {object} o.recipe        the main as shown (after any diet switch)
 * @param {object[]} o.library     every library recipe
 * @param {object[]} [o.menuDocs]  the ready-made menus, for written pairings
 * @param {string} [o.slot]        'dinner' or 'lunch'
 * @param {(chosen: object[]) => void} [o.onChange]  ticked sides, whenever they change
 * @param {AbortSignal} [o.signal]
 * @returns {{ section: HTMLElement|null, chosen: () => object[] }}
 */
export function recipeMeal({ recipe, library = [], menuDocs = [], slot = 'dinner', onChange = () => {}, signal } = {}) {
  const id = `recipe-meal-${++uid}`;
  const bySlug = new Map(library.map((r) => [r.slug, r]));
  const sides = sidesFor(recipe, bySlug, { max: 4 });
  const ticked = startingSides(sides, recipe);
  const sourceSlug = recipe.source_slug || recipe.slug;
  const pairing = pairDrinks(recipe, { menuPairing: menuPairingFor(sourceSlug, menuDocs), month: new Date().getMonth() });
  const showAlcohol = slot === 'dinner';

  // A sandwich or a laksa is a meal already: then it is just the drink.
  const section = el('section', { class: 'recipe-meal', 'aria-labelledby': `${id}-h` });
  section.appendChild(el('h2', { class: 'recipe-meal-title', id: `${id}-h`, text: sides.length ? 'Make it a meal' : 'To drink with it' }));
  const chosen = () => sides.filter((s) => ticked.has(s.slug));

  if (sides.length) {
    const set = el('fieldset', { class: 'recipe-sides' });
    set.appendChild(el('legend', { class: 'recipe-meal-sub', text: 'Goes with' }));
    set.appendChild(el('p', { class: 'field-hint', id: `${id}-sides-hint`, text: 'Ticked sides go on the plan with it.' }));
    const ul = el('ul', { class: 'plain-list recipe-sides-list' });
    for (const side of sides) {
      const boxId = `${id}-${side.slug}`;
      const box = el('input', { type: 'checkbox', id: boxId, value: side.slug, 'aria-describedby': `${id}-sides-hint` });
      box.checked = ticked.has(side.slug);
      box.addEventListener('change', () => {
        if (box.checked) ticked.add(side.slug); else ticked.delete(side.slug);
        onChange(chosen());
      }, { signal });
      const mins = sideMinutes(side);
      const label = el('label', { for: boxId, class: 'recipe-side-label' }, [
        el('span', { class: 'recipe-side-name', text: side.name }),
        ...(mins ? [el('span', { class: 'recipe-side-time', text: mins })] : [])
      ]);
      const how = el('a', { class: 'recipe-side-how', href: `#/recipe?r=${encodeURIComponent(side.slug)}`, text: 'How to' });
      how.setAttribute('aria-label', `How to make ${side.name}`);
      ul.appendChild(el('li', { class: 'recipe-side' }, [box, label, how]));
    }
    set.appendChild(ul);
    section.appendChild(set);
  }

  // ---- To drink ----------------------------------------------------------------
  const drinks = el('div', { class: 'recipe-drinks' });
  if (sides.length) drinks.appendChild(el('h3', { class: 'recipe-meal-sub', text: 'To drink' }));
  const list = el('ul', { class: 'plain-list recipe-drinks-list' });
  const row = (kind, d) => {
    const li = el('li', { class: 'recipe-drink' }, [el('span', { class: 'recipe-drink-kind', text: kind })]);
    const words = String(d.text || '').replace(/\.$/, '');
    if (d.recipe && bySlug.has(d.recipe)) li.appendChild(el('a', { class: 'recipe-drink-text', href: `#/recipe?r=${encodeURIComponent(d.recipe)}`, text: words }));
    else li.appendChild(el('span', { class: 'recipe-drink-text', text: words }));
    return li;
  };
  list.appendChild(row('Soft', pairing.soft));
  const alcoholRow = row('With alcohol', pairing.alcoholic);
  if (showAlcohol) list.appendChild(alcoholRow);
  drinks.appendChild(list);
  if (showAlcohol) {
    const hide = el('button', { type: 'button', class: 'btn btn-quiet recipe-drinks-toggle' });
    const paint = () => {
      const off = readNoAlcohol();
      alcoholRow.hidden = off;
      hide.textContent = off ? 'Show drinks with alcohol' : 'Hide drinks with alcohol';
    };
    hide.addEventListener('click', () => {
      writeNoAlcohol(!readNoAlcohol());
      paint();
      announce(readNoAlcohol() ? 'Drinks with alcohol hidden on this phone.' : 'Drinks with alcohol shown.');
    }, { signal });
    paint();
    drinks.appendChild(hide);
  }
  section.appendChild(drinks);
  return { section, chosen, sides, pairing };
}
