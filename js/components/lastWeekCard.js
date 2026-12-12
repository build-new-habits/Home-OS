// js/components/lastWeekCard.js — 12 Dec 2026 v1
// v1: "Anything from last week's plan you didn't make?" (Graeme, 12 Dec 2026).
// Shown on the Plan and the Shop, once, after past meals have been assumed
// made (data/settleUp.js). One tap per meal that did not happen puts its
// food back in the pantry; "That's right" puts the card away.

import { el } from '../lib/dom.js';
import { announce } from '../lib/a11y.js';
import { showToast } from './toast.js';
import { settlePast, assumedToShow, setNotMade, markSeen } from '../data/settleUp.js';
import { shortDay } from '../data/planLists.js';

const SLOT_WORDS = { breakfast: 'breakfast', lunch: 'lunch', dinner: 'dinner', snack: 'snack', drink: 'drink' };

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
    const list = el('ul', { class: 'last-week-list' });
    for (const item of items) {
      const state = el('span', { class: 'last-week-state', text: item.skipped ? 'Didn’t make it' : 'Made' });
      const b = el('button', {
        type: 'button', class: 'last-week-meal', 'aria-pressed': item.skipped ? 'true' : 'false'
      }, [
        el('span', { class: 'last-week-name', text: item.name }),
        el('span', { class: 'last-week-when', text: `${shortDay(item.iso)}, ${SLOT_WORDS[item.slot] || 'meal'}` }),
        state
      ]);
      b.addEventListener('click', async () => {
        const notMade = b.getAttribute('aria-pressed') !== 'true';
        b.disabled = true;
        const res = await setNotMade(item.id, notMade);
        b.disabled = false;
        if (!res.ok) { showToast(res.error.message); return; }
        b.setAttribute('aria-pressed', notMade ? 'true' : 'false');
        state.textContent = notMade ? 'Didn’t make it' : 'Made';
        announce(notMade ? `${item.name}: not made. Its food is back in the pantry.` : `${item.name}: made.`);
      });
      list.appendChild(el('li', {}, [b]));
    }
    const done = el('button', { type: 'button', class: 'btn btn-primary', text: 'That’s right' });
    done.addEventListener('click', () => {
      markSeen();
      section.hidden = true;
      section.replaceChildren();
      announce('Pantry up to date.');
    });
    section.replaceChildren(
      el('h2', { id: 'last-week-h', class: 'last-week-h', text: items.length === 1 ? 'Did you make this?' : 'Did you make these?' }),
      el('p', { class: 'field-hint', text: items.length === 1
        ? 'We’ve taken its food out of the pantry, for everyone it was planned for. If you didn’t make it, tap it and the food goes back.'
        : 'We’ve taken their food out of the pantry, for everyone they were planned for. Tap any you didn’t make and its food goes back.' }),
      list,
      done
    );
  }

  return section;
}
