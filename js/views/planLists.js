// js/views/planLists.js — 30 Nov 2026 v5
// v5: your lists first; New list is a button and a short sheet.
// v4: a starter for a date shows only in the eight weeks before it.
// v3: meals or things to tick off; a Presents starter; who can see each list.
// v2: a way to the next seven days.
// v1: Lists (revision 35). The notebook the plan starts from.
//
// Graeme, 30 Nov 2026: "The notes in a book should be quick and easy, not
// necessarily assigned — yet." So starting a list is one field and one
// button on this page, not a form behind a sheet, and the first visit
// offers three lists to start from rather than a blank page.

import { el, field } from '../lib/dom.js';
import { announce } from '../lib/a11y.js';
import { showToast } from '../components/toast.js';
import {
  loadLists, readListsNow, createList, listOrder, itemsOf, summaryOf, shortDay, longDay, STARTERS, STARTER_WEEKS, visibilityWords, daysFrom as daysBetween
} from '../data/planLists.js';
import { getHousehold } from '../data/household.js';
import { nextDate, OCCASIONS } from '../lib/occasions.js';
import { mayStartList } from '../data/planLists.js';
import { showHearthCard } from '../components/hearthCard.js';
import { openDetailSheet } from '../components/detailSheet.js';

const LIST_ROUTE = '#/plan-list';
export const LIST_HREF = `${LIST_ROUTE}?id=`;

function todayIso(now = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

/** The date a starter list is for, if it has one. Pure apart from today. */
export function starterDate(starter, today = todayIso()) {
  if (!starter.occasion) return null;
  const occasion = OCCASIONS.find((o) => o.id === starter.occasion);
  return occasion ? nextDate(occasion, today) : null;
}

/** The starters worth offering today: dated ones only when near. Pure apart from today. */
export function startersFor(today = todayIso()) {
  return STARTERS.filter((s) => {
    const date = starterDate(s, today);
    if (!s.occasion) return true;
    return !!date && daysBetween(today, date) <= STARTER_WEEKS * 7;
  });
}

export function render(mountEl) {
  let destroyed = false;
  const today = todayIso();

  mountEl.appendChild(el('a', { class: 'back-link', href: '#/plan-this-week', text: 'Plan' }));
  // v5 (quality review, wave 1): your lists first; starting one is a button
  // beside the title that opens a short sheet, not a form across the page.
  const h1 = el('h1', { text: 'Lists', tabindex: '-1' });
  const newBtn = el('button', { type: 'button', class: 'btn btn-small list-edit', text: 'New list', 'aria-haspopup': 'dialog' });
  mountEl.appendChild(el('div', { class: 'list-title-row' }, [h1, newBtn]));

  let kind = 'food';
  let nameInput = null;
  newBtn.addEventListener('click', () => {
    kind = 'food';
    openDetailSheet({
      title: 'New list',
      returnFocusTo: newBtn,
      build(body, api) {
        const form = el('form', { class: 'lists-new', novalidate: '' });
        nameInput = el('input', { id: 'list-new-name', type: 'text', maxlength: '80', autocomplete: 'off', enterkeyhint: 'done' });
        const dateInput = el('input', { id: 'list-new-date', type: 'date' });
        const dateHint = el('p', { class: 'field-hint', id: 'list-new-date-hint', text: 'Only if it is for a day, like a birthday.' });
        dateInput.setAttribute('aria-describedby', dateHint.id);
        const kindSet = el('fieldset', { class: 'list-slots' }, [el('legend', { text: 'What kind' })]);
        for (const [value, text] of [['food', 'Meals, to put on days'], ['things', 'Things to tick off']]) {
          const rid = `list-kind-${value}`;
          const radio = el('input', { type: 'radio', name: 'list-kind', id: rid, value });
          radio.checked = value === kind;
          radio.addEventListener('change', () => { kind = value; });
          kindSet.appendChild(el('label', { for: rid, class: 'list-day-option' }, [radio, el('span', { text })]));
        }
        form.append(
          field('Name', nameInput),
          kindSet,
          field('Date (optional)', dateInput, dateHint),
          el('button', { type: 'submit', class: 'btn btn-primary btn-block', text: 'Start the list' })
        );
        form.addEventListener('submit', (event) => {
          event.preventDefault();
          const title = nameInput.value.trim();
          if (!title) { announce('Give the list a name first.'); nameInput.focus(); return; }
          api.close();
          start(title, dateInput.value || null, kind);
        });
        body.appendChild(form);
        nameInput.focus();
      }
    });
  });

  const listsWrap = el('section', { class: 'lists-index', 'aria-labelledby': 'lists-yours' });
  mountEl.appendChild(listsWrap);
  const where = el('p', { class: 'field-hint lists-where', role: 'status' });
  mountEl.appendChild(where);

  let members = [];
  async function start(title, occasion_date, listKind = 'food') {
    const room = await mayStartList();
    if (destroyed) return;
    if (!room.ok) { await showHearthCard('lists', { limit: room.limit, fact: `Free keeps ${room.limit} lists at a time; deleting one makes room.` }); return; }
    const res = await createList({ title, occasion_date, kind: listKind });
    if (destroyed) return;
    if (!res.ok) { showToast(res.error.message); announce(res.error.message); newBtn.focus(); return; }
    window.location.hash = `${LIST_HREF}${encodeURIComponent(res.data.id)}`;
  }

  function paint({ lists, items }, from) {
    listsWrap.replaceChildren();
    const ordered = listOrder(lists, today);
    if (!ordered.length) {
      listsWrap.appendChild(el('h2', { id: 'lists-yours', text: 'Start with one of these' }));
      const ul = el('ul', { class: 'lists-starters' });
      for (const starter of startersFor(today)) {
        const date = starterDate(starter, today);
        const btn = el('button', { type: 'button', class: 'btn lists-starter' }, [
          el('span', { class: 'lists-starter-title', text: starter.title }),
          el('span', { class: 'lists-starter-blurb', text: date ? `${starter.blurb} ${longDay(date)}.` : starter.blurb })
        ]);
        btn.addEventListener('click', () => start(starter.title, date, starter.kind || 'food'));
        ul.appendChild(el('li', {}, [btn]));
      }
      listsWrap.appendChild(ul);
    } else {
      listsWrap.appendChild(el('h2', { id: 'lists-yours', text: 'Your lists' }));
      const ul = el('ul', { class: 'hub-list' });
      for (const list of ordered) {
        const mine = itemsOf(items, list.id);
        const link = el('a', { class: 'hub-link', href: `${LIST_HREF}${encodeURIComponent(list.id)}` });
        const text = el('span', { class: 'hub-text' });
        text.appendChild(el('span', { class: 'hub-title', text: list.title }));
        const count = list.kind === 'things'
          ? (mine.length ? `${mine.filter((i) => i.done).length} of ${mine.length} done` : 'Nothing written yet')
          : summaryOf(mine);
        text.appendChild(el('span', { class: 'hub-blurb', text: [list.occasion_date ? shortDay(list.occasion_date) : '', count, visibilityWords(list, members)].filter(Boolean).join('. ') }));
        link.append(text, el('span', { class: 'hub-chevron', 'aria-hidden': 'true', text: '›' }));
        ul.appendChild(el('li', { class: 'hub-item' }, [link]));
      }
      listsWrap.appendChild(ul);
    }
    where.textContent = from === 'phone' ? 'Kept on this phone for now. It joins your household when it can.' : '';
  }

  paint(readListsNow(), 'household');
  Promise.all([loadLists(), getHousehold().catch(() => null)]).then(([res, household]) => {
    if (destroyed) return;
    members = household && household.ok ? ((household.data && household.data.members) || []) : [];
    paint(res.data, res.data.from);
  });

  return () => { destroyed = true; };
}
