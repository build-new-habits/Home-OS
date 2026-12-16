// js/components/shopDays.js — 15 Dec 2026 v1
// Graeme, 15 Dec 2026: "I want to be able to set simply a day for shopping.
// Eg, Saturday 19th, Tuesday 22nd December. Then shopping can work from the
// plan to fill the list. The language needs to be easy and clear."
//
// One sheet, used by Shop and by a food list: the days you shop, each with
// Remove, and one date box with Add. Nothing else to name or choose. The
// days belong to the household (data/shopTrips.js), so Shop and every list
// show the same ones.
//
// ---- Accessibility ----
// Each Remove names its day (WCAG 2.5.3: the visible word is in the name).
// The date box has a visible label. Changes are announced; focus returns to
// the date box after an add or a remove, and to the opener on close.

import { el, field } from '../lib/dom.js';
import { announce } from '../lib/a11y.js';
import { openDetailSheet } from './detailSheet.js';
import { shopDays, addShopDay, removeShopDay, MAX_TRIPS } from '../data/shopTrips.js';
import { shortDay, longDay, addDays } from '../data/planLists.js';
import { requestListSync } from '../data/listSync.js';

/** "Sat 19 Dec and Tue 22 Dec", or '' for none. Pure. */
export function daysWords(isos = []) {
  const d = isos.map(shortDay);
  if (d.length <= 2) return d.join(' and ');
  return `${d.slice(0, -1).join(', ')} and ${d[d.length - 1]}`;
}

/** The day to offer next: two days after the last one, or tomorrow. Pure. */
export function nextDay(isos = [], todayIso) {
  const last = isos.length ? isos[isos.length - 1] : null;
  return last ? addDays(last, 2) : addDays(todayIso, 1);
}

/**
 * @param {{ opener?: HTMLElement, todayIso: string, onChange?: () => void }} opts
 */
export function openShopDays({ opener = null, todayIso, onChange: told = () => {} } = {}) {
  // The list follows the days: a later day brings later meals onto it.
  const onChange = () => { requestListSync(); told(); };
  openDetailSheet({
    title: 'Shopping days',
    subtitle: 'Food goes on the shop before the meal.',
    returnFocusTo: opener,
    onClose: onChange,
    build(body) {
      const ul = el('ul', { class: 'shop-days-list' });
      const dateIn = el('input', { type: 'date', id: 'shop-day-new', min: todayIso });
      const add = el('button', { type: 'button', class: 'btn btn-primary', text: 'Add' });
      const full = el('p', { class: 'field-hint', text: `Up to ${MAX_TRIPS} days.` });
      const err = el('p', { class: 'field-error', role: 'alert' });
      const adder = el('div', { class: 'shop-days-add' }, [field('Add a day', dateIn), add]);
      body.append(ul, adder, full, err);

      function paint() {
        const days = shopDays(todayIso);
        ul.replaceChildren();
        if (!days.length) ul.appendChild(el('li', { class: 'field-hint', text: 'None yet.' }));
        for (const iso of days) {
          const remove = el('button', { type: 'button', class: 'btn btn-small', text: 'Remove', 'aria-label': `Remove ${longDay(iso)}` });
          remove.addEventListener('click', () => {
            removeShopDay(iso, todayIso);
            paint();
            announce(`${longDay(iso)} removed.`);
            onChange();
            dateIn.focus();
          });
          ul.appendChild(el('li', { class: 'shop-days-row' }, [el('span', { class: 'shop-days-name', text: longDay(iso) }), remove]));
        }
        const isFull = days.length >= MAX_TRIPS;
        adder.hidden = isFull;
        full.hidden = !isFull;
        if (!dateIn.value || days.includes(dateIn.value)) dateIn.value = nextDay(days, todayIso);
      }

      add.addEventListener('click', () => {
        err.textContent = '';
        const iso = dateIn.value;
        if (!iso) { err.textContent = 'Choose a day first.'; dateIn.focus(); return; }
        if (iso < todayIso) { err.textContent = 'Choose today or a day after.'; dateIn.focus(); return; }
        if (shopDays(todayIso).includes(iso)) { err.textContent = 'That day is already there.'; dateIn.focus(); return; }
        addShopDay(iso, todayIso);
        dateIn.value = '';
        paint();
        announce(`${longDay(iso)} added.`);
        onChange();
        if (!adder.hidden) dateIn.focus(); else ul.querySelector('button')?.focus();
      });
      paint();
      dateIn.focus();
    }
  });
}
