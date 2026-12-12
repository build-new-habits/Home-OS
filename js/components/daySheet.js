// js/components/daySheet.js — 12 Dec 2026 v3
// v3: seven days, then Another day (Hearth).
// v2: allowPool adds "Not on a day yet" first: for when you know you want
//     it but not when (persona trace J1.pool). onChoose gets { pool: true }.
// v1: the one way to choose a day and a meal, shared by Lists and Days.
//
// Native radios with visible labels (no custom widgets to get wrong), the
// coming days by name and date, "Another day" for anything further, the
// meal, and — for several things — together or one a day. Free's limits
// (the coming week, dinners) are checked here, with the Hearth card, so
// every caller gets them the same way.

import { el, field } from '../lib/dom.js';
import { announce } from '../lib/a11y.js';
import { openDetailSheet } from './detailSheet.js';
import { showHearthCard } from './hearthCard.js';
import { isHearth } from '../data/hearth.js';
import { dayChoices, longDay, needsHearth, SLOTS, FREE_DAYS_AHEAD } from '../data/planLists.js';

/**
 * @param {object} o
 * @param {HTMLElement} o.opener     focus returns here
 * @param {string} o.title           "Put on a day", "Move"
 * @param {string} [o.subtitle]      what is being placed
 * @param {string} o.todayIso
 * @param {string} [o.iso]           day to start on
 * @param {string} [o.slot]          meal to start on
 * @param {number} [o.count]         how many things (asks together or apart when > 1)
 * @param {boolean} [o.spread]       start on one a day
 * @param {boolean} [o.askSlot=true]
 * @param {boolean} [o.allowPool]   offer "Not on a day yet" (onChoose gets { pool: true })
 * @param {(choice: { iso, slot, spread }) => Promise<boolean>} o.onChoose  true closes the sheet
 * @param {() => void} [o.onClose]
 */
export function openDaySheet({ opener, title, subtitle = '', todayIso, iso, slot = 'dinner', count = 1, spread = false,
  askSlot = true, allowPool = false, onChoose, onClose }) {
  const hearth = isHearth();
  // v3 (friction audit): the Plan's seven days; any other day is the date
  // field below (Hearth). Fourteen radio buttons made a long sheet.
  const days = dayChoices(todayIso, 7);
  let day = iso && iso >= todayIso ? iso : days[0].iso;
  let meal = slot;
  let apart = count > 1 && spread;
  let pooled = false;
  const uid = Math.random().toString(36).slice(2, 7);

  openDetailSheet({
    title,
    subtitle,
    returnFocusTo: opener,
    onClose,
    build(body, api) {
      const dayField = el('fieldset', { class: 'list-days' }, [el('legend', { text: 'Which day' })]);
      const dayList = el('div', { class: 'list-day-options' });
      if (allowPool) {
        const rid = `day-${uid}-pool`;
        const radio = el('input', { type: 'radio', name: `day-${uid}`, id: rid, value: 'pool' });
        radio.addEventListener('change', () => { pooled = true; other.value = ''; label(); });
        dayList.appendChild(el('label', { for: rid, class: 'list-day-option' }, [radio, el('span', { text: 'Not on a day yet' })]));
      }
      for (const d of days) {
        const rid = `day-${uid}-${d.iso}`;
        const radio = el('input', { type: 'radio', name: `day-${uid}`, id: rid, value: d.iso });
        radio.checked = d.iso === day;
        radio.addEventListener('change', () => { pooled = false; day = d.iso; other.value = ''; label(); });
        dayList.appendChild(el('label', { for: rid, class: 'list-day-option' }, [radio, el('span', { text: d.short })]));
      }
      dayField.appendChild(dayList);
      const other = el('input', { type: 'date', id: `day-${uid}-other`, min: todayIso });
      if (!days.some((d) => d.iso === day)) other.value = day;
      const otherHint = el('p', { class: 'field-hint', id: `day-${uid}-other-hint`,
        text: hearth ? 'Any day ahead: Christmas, Easter, the summer.' : `Free plans the next ${FREE_DAYS_AHEAD + 1} days. Hearth plans any day ahead.` });
      other.setAttribute('aria-describedby', otherHint.id);
      other.addEventListener('change', () => {
        if (!other.value) return;
        pooled = false;
        day = other.value;
        for (const r of dayList.querySelectorAll('input')) r.checked = r.value === day;
        label();
      });
      dayField.appendChild(field('Another day', other, otherHint));
      body.appendChild(dayField);

      if (askSlot) {
        const slotField = el('fieldset', { class: 'list-slots' }, [el('legend', { text: 'Which meal' })]);
        for (const s of SLOTS) {
          const rid = `slot-${uid}-${s.value}`;
          const radio = el('input', { type: 'radio', name: `slot-${uid}`, id: rid, value: s.value });
          radio.checked = s.value === meal;
          radio.addEventListener('change', () => { meal = s.value; });
          slotField.appendChild(el('label', { for: rid, class: 'list-day-option' }, [radio, el('span', { text: s.label })]));
        }
        body.appendChild(slotField);
      }

      if (count > 1) {
        const howField = el('fieldset', { class: 'list-how' }, [el('legend', { text: `These ${count}` })]);
        for (const [value, text, key] of [[false, 'All on that day, as one meal', 'together'], [true, 'One a day, starting that day', 'spread']]) {
          const rid = `list-how-${key}`;
          const radio = el('input', { type: 'radio', name: `how-${uid}`, id: rid });
          radio.checked = apart === value;
          radio.addEventListener('change', () => { apart = value; label(); });
          howField.appendChild(el('label', { for: rid, class: 'list-day-option' }, [radio, el('span', { text })]));
        }
        body.appendChild(howField);
      }

      const go = el('button', { type: 'button', class: 'btn btn-primary list-place-go' });
      function label() { go.textContent = pooled ? 'Keep it, not on a day yet' : apart ? `Start on ${longDay(day)}` : `Put on ${longDay(day)}`; }
      label();
      body.appendChild(go);

      go.addEventListener('click', async () => {
        if (pooled) {
          go.disabled = true;
          go.textContent = 'Saving…';
          const kept = await onChoose({ pool: true, slot: meal });
          go.disabled = false;
          label();
          if (kept) api.close();
          return;
        }
        if (!hearth && needsHearth(day, todayIso)) { await showHearthCard('planAhead'); return; }
        if (!hearth && askSlot && meal !== 'dinner') { await showHearthCard('planSlots'); return; }
        if (day < todayIso) { announce('Choose today or a day ahead.'); return; }
        go.disabled = true;
        go.textContent = 'Saving…';
        const done = await onChoose({ iso: day, slot: meal, spread: apart });
        go.disabled = false;
        label();
        if (done) api.close();
      });
    }
  });
}
