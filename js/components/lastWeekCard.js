// js/components/lastWeekCard.js — 13 Dec 2026 v2
// v2: grouped by day, ticked by default (Graeme, 13 Dec 2026: "Assume I've
//     made the meals and untick them if I haven't. Group by days. Otherwise
//     this is a long list and very admin heavy"). One small line per day,
//     each meal a ticked chip; untick one and its food goes back. Meals in a
//     day run breakfast → lunch → dinner → snack → drink, not A–Z.
// v1: "Anything from last week's plan you didn't make?" (Graeme, 12 Dec 2026).
// Shown on the Plan and the Shop, once, after past meals have been assumed
// made (data/settleUp.js). "That's right" puts the card away.

import { el } from '../lib/dom.js';
import { announce } from '../lib/a11y.js';
import { showToast } from './toast.js';
import { settlePast, assumedToShow, setNotMade, markSeen } from '../data/settleUp.js';
import { shortDay } from '../data/planLists.js';

const SLOT_ORDER = { breakfast: 0, lunch: 1, dinner: 2, snack: 3, drink: 4 };

/** Meals grouped by day, oldest day first, meals in eating order. Pure. */
export function groupByDay(items) {
  const days = new Map();
  for (const item of items) {
    if (!days.has(item.iso)) days.set(item.iso, []);
    days.get(item.iso).push(item);
  }
  return [...days.entries()]
    .sort(([a], [b]) => String(a).localeCompare(String(b)))
    .map(([iso, meals]) => ({
      iso,
      meals: meals.slice().sort((a, b) => (SLOT_ORDER[a.slot] ?? 9) - (SLOT_ORDER[b.slot] ?? 9))
    }));
}

/** Returns an empty section that fills itself, or stays hidden. */
export function lastWeekCard() {
  const section = el('section', { class: 'last-week card', 'aria-labelledby': 'last-week-h', hidden: '' });
  section.hidden = true;
  (async () => {
    try { await settlePast(); } catch { /* the card simply does not show */ }
    paint();
  })();

  function paint() {
    const items = assumedToShow();
    if (!items.length) { section.hidden = true; section.replaceChildren(); return; }
    section.hidden = false;

    const days = el('div', { class: 'last-week-days' });
    for (const day of groupByDay(items)) {
      const label = shortDay(day.iso);
      const chips = el('div', { class: 'last-week-chips' });
      for (const item of day.meals) {
        const box = el('input', { type: 'checkbox', class: 'last-week-box' });
        box.checked = !item.skipped;
        box.addEventListener('change', async () => {
          const notMade = !box.checked;
          box.disabled = true;
          const res = await setNotMade(item.id, notMade);
          box.disabled = false;
          if (!res.ok) { box.checked = notMade; showToast(res.error.message); return; }
          announce(notMade
            ? `${item.name} not made. Its food is back in the pantry.`
            : `${item.name} made. Its food is out of the pantry.`);
        });
        chips.appendChild(el('label', { class: 'last-week-chip' }, [
          box,
          el('span', { class: 'last-week-name', text: item.name })
        ]));
      }
      days.appendChild(el('fieldset', { class: 'last-week-day' }, [
        el('legend', { class: 'last-week-legend', text: label }),
        chips
      ]));
    }

    const done = el('button', { type: 'button', class: 'btn btn-primary', text: 'That’s right' });
    done.addEventListener('click', () => {
      markSeen();
      section.hidden = true;
      section.replaceChildren();
      announce('Pantry up to date.');
    });

    const one = items.length === 1;
    section.replaceChildren(
      el('h2', { id: 'last-week-h', class: 'last-week-h', text: one ? 'Did you make this?' : 'Did you make these?' }),
      el('p', { class: 'field-hint last-week-hint', text: one
        ? 'We’ve assumed so and taken its food from the pantry. Untick it if you didn’t.'
        : 'We’ve assumed so and taken their food from the pantry. Untick any you didn’t make.' }),
      days,
      done
    );
  }

  return section;
}
