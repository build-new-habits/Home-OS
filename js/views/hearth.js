// js/views/hearth.js — 12 Dec 2026 v6
// v6: £3.99 a month or £29.99 a year, first month free (from HEARTH_PRICE).
// v5: Free chooses its ten library recipes a month.
// v4: Community library row: Free searches every recipe, gets the method for ten a month and saves 5.
// v3: Upkeep row: free adds your own jobs and one-offs; Hearth fits the week to your time.
// v2: the price decided on 27 Nov (£3.99 a month or £34.99 a year), and
// Upkeep's row in the table.
// Phase 36a. "Hearth" (#/hearth): what the paid tier adds, and which one
// this household is on.
//
// Hearth is named for Hestia's domain, the hearth: home, food, family.
// £3.99 a month or £29.99 a year for the whole household, first month free
// (COMPETITIVE_POSITION.md v6). Not on sale yet: until the app stores,
// Hearth is switched on by hand. The page says so plainly rather than
// showing a buy button that goes nowhere.
//
// The comparison is a real table (caption, column and row headers) so a
// screen reader reads "Pantry, Free: a simple list, up to 30 things".

import { el } from '../lib/dom.js';
import { createActionBar } from '../components/actionBar.js';
import { loadHearth, isHearth, FREE_LIMITS, HEARTH_PRICE } from '../data/hearth.js';

export const ROWS = [
  ['Plan', 'Dinners, this week', 'All meals, any week ahead, repeat a week'],
  ['Week Shaper', '—', 'Your rules and the week’s events: five ideas a day, or one picked from your pantry'],
  ['Shopping list', 'One list from the plan', 'Groceries, Household and Toiletries; favourites and usuals; built for you each week; shared live'],
  ['Pantry', `A simple list, up to ${FREE_LIMITS.pantryItems} things`, 'Everything, with use-by dates, filled from your shopping'],
  ['Your recipes', `Up to ${FREE_LIMITS.recipes}`, 'As many as you like'],
  ['Import', `${FREE_LIMITS.importsPerMonth} a month, from a link or a caption`, 'As many as you like, plus Instagram, TikTok and cookbook photos'],
  ['Community library', `Search every recipe; choose ${FREE_LIMITS.libraryPerMonth} a month to cook from; save ${FREE_LIMITS.librarySaves}`, 'Every method; save as many as you like'],
  ['Upkeep', 'Today’s jobs, fitted to your energy and time; Do it with me; add your own jobs and one-offs', 'Seasonal jobs spread over Saturdays, planning weeks ahead for Christmas, Easter or guests, a week fitted to your time each day, an even week with lighter days, jobs shared out, cleaning jobs that follow your cooking, supplies to the shopping list'],
  ['Nutrition', 'Calories', 'Full macros, daily amounts, per person'],
  ['Household', 'One phone', 'The whole family, on every phone'],
  ['Cook mode', 'Yes', 'Yes'],
  ['Text size, contrast and themes', 'Always', 'Always'],
  ['Export and backup', 'Always', 'Always']
];

export function render(mountEl) {
  const controller = new AbortController();
  const { signal } = controller;
  let gone = false;

  mountEl.appendChild(el('a', { class: 'back-link', href: '#/meals-home', text: 'Meals' }));
  mountEl.appendChild(el('h1', { text: 'Hearth' }));
  const status = el('p', { class: 'hearth-status', role: 'status', text: 'Checking your household…' });
  mountEl.append(
    el('p', { class: 'hearth-lead', text: `Everything in Home-OS, for the whole household. ${HEARTH_PRICE.month} a month or ${HEARTH_PRICE.year} a year, and the first month is free.` }),
    status
  );

  const table = el('table', { class: 'hearth-table' });
  table.appendChild(el('caption', { text: 'What Free and Hearth include' }));
  const head = el('tr');
  head.append(el('th', { scope: 'col', text: 'Part of the app' }), el('th', { scope: 'col', text: 'Free' }), el('th', { scope: 'col', text: 'Hearth' }));
  table.appendChild(el('thead', {}, [head]));
  const body = el('tbody');
  for (const [part, free, hearth] of ROWS) {
    const tr = el('tr');
    tr.append(el('th', { scope: 'row', text: part }), el('td', { text: free }), el('td', { text: hearth }));
    body.appendChild(tr);
  }
  table.appendChild(body);
  mountEl.appendChild(el('div', { class: 'hearth-table-wrap' }, [table]));

  mountEl.appendChild(el('p', {
    class: 'field-hint',
    text: 'Moving between Free and Hearth never deletes anything. Past a Free limit, everything you made is still there to open and cook.'
  }));

  mountEl.appendChild(createActionBar({ label: 'Back to Meals', href: '#/meals-home', signal }).element);

  loadHearth({ force: true }).then(() => {
    if (gone) return;
    status.textContent = isHearth()
      ? 'Your household has Hearth. Everything here is switched on.'
      : 'Your household is on Free. Hearth is not on sale yet; it will be when Home-OS is in the app stores.';
  });

  return () => { gone = true; controller.abort(); };
}
