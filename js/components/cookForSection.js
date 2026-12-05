// js/components/cookForSection.js — 5 Dec 2026 v1
// Settings › Household: "We usually cook for". Graeme, 5 Dec 2026: "how do I
// tell the app how many people are in my family?"
// Free: one number, set by hand; new meals start at it (else 1).
// Hearth: meals start at everyone living here, by each person's portion, so
// this says so and points at the people above instead of asking.

import { el } from '../lib/dom.js';
import { announce } from '../lib/a11y.js';
import { readCookFor, writeCookFor, peopleWords, COOK_FOR_MAX } from '../lib/cookFor.js';
import { loadHearth, isHearth } from '../data/hearth.js';

export function buildCookForSection({ members = [] } = {}) {
  const fieldset = el('fieldset', { class: 'cook-for' }, [el('legend', { text: 'Meals are for' })]);
  const body = el('div', { class: 'cook-for-body' });
  fieldset.appendChild(body);

  function paint() {
    body.replaceChildren();
    if (isHearth()) {
      const n = members.length;
      body.appendChild(el('p', { class: 'field-hint', text: n > 1
        ? `New meals start at everyone living here (${peopleWords(n)}), with each person’s portion. Change any meal on its plate.`
        : 'New meals start at everyone living here. Only you are set up: add your family above, with their portions, and meals and shopping grow to match.' }));
      return;
    }
    let n = readCookFor() || 1;
    const value = el('span', { class: 'portions-value', id: 'cook-for-value', 'aria-live': 'polite' });
    const minus = el('button', { type: 'button', class: 'btn btn-small portions-step', text: '−', 'aria-label': 'One fewer person' });
    const plus = el('button', { type: 'button', class: 'btn btn-small portions-step', text: '+', 'aria-label': 'One more person' });
    const show = () => { value.textContent = peopleWords(n); minus.disabled = n <= 1; plus.disabled = n >= COOK_FOR_MAX; };
    const set = (v) => { n = writeCookFor(v); show(); announce(`New meals are for ${peopleWords(n)}.`); };
    minus.addEventListener('click', () => set(n - 1));
    plus.addEventListener('click', () => set(n + 1));
    body.append(
      el('p', { class: 'field-hint', text: 'How many you usually cook for. New meals start at this, and the shopping list follows. Change any meal on its plate.' }),
      el('div', { class: 'portions', role: 'group', 'aria-labelledby': 'cook-for-value' }, [el('div', { class: 'portions-row' }, [minus, value, plus])])
    );
    show();
  }
  paint();
  loadHearth().then(paint, () => null);
  return fieldset;
}
