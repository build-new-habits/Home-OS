// js/views/planLists.js — 30 Nov 2026 v2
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
  loadLists, readListsNow, createList, listOrder, itemsOf, summaryOf, shortDay, longDay, STARTERS
} from '../data/planLists.js';
import { nextDate, OCCASIONS } from '../lib/occasions.js';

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

export function render(mountEl) {
  let destroyed = false;
  const today = todayIso();

  mountEl.appendChild(el('a', { class: 'back-link', href: '#/kitchen', text: 'Kitchen' }));
  const h1 = el('h1', { text: 'Lists', tabindex: '-1' });
  mountEl.appendChild(h1);
  mountEl.appendChild(el('p', { class: 'field-hint', text: 'Write down what you fancy. Put things on days when you are ready, one at a time or a group at once.' }));
  mountEl.appendChild(el('a', { class: 'card-link', href: '#/plan-days', text: 'See the next seven days' }));

  // ---- Start a list: one field, one button ------------------------------
  const form = el('form', { class: 'lists-new', novalidate: '' });
  const nameInput = el('input', { id: 'list-new-name', type: 'text', maxlength: '80', autocomplete: 'off', enterkeyhint: 'done' });
  const dateInput = el('input', { id: 'list-new-date', type: 'date' });
  const dateHint = el('p', { class: 'field-hint', id: 'list-new-date-hint', text: 'Only if it is for a day, like Christmas or a birthday.' });
  dateInput.setAttribute('aria-describedby', dateHint.id);
  form.append(
    field('New list', nameInput),
    field('Date (optional)', dateInput, dateHint),
    el('button', { type: 'submit', class: 'btn btn-primary', text: 'Start the list' })
  );
  mountEl.appendChild(form);

  const listsWrap = el('section', { class: 'lists-index', 'aria-labelledby': 'lists-yours' });
  mountEl.appendChild(listsWrap);
  const where = el('p', { class: 'field-hint lists-where', role: 'status' });
  mountEl.appendChild(where);

  async function start(title, occasion_date) {
    const res = await createList({ title, occasion_date });
    if (destroyed) return;
    if (!res.ok) { showToast(res.error.message); announce(res.error.message); nameInput.focus(); return; }
    window.location.hash = `${LIST_HREF}${encodeURIComponent(res.data.id)}`;
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const title = nameInput.value.trim();
    if (!title) { announce('Give the list a name first.'); nameInput.focus(); return; }
    start(title, dateInput.value || null);
  });

  function paint({ lists, items }, from) {
    listsWrap.replaceChildren();
    const ordered = listOrder(lists, today);
    if (!ordered.length) {
      listsWrap.appendChild(el('h2', { id: 'lists-yours', text: 'Start with one of these' }));
      const ul = el('ul', { class: 'lists-starters' });
      for (const starter of STARTERS) {
        const date = starterDate(starter, today);
        const btn = el('button', { type: 'button', class: 'btn lists-starter' }, [
          el('span', { class: 'lists-starter-title', text: starter.title }),
          el('span', { class: 'lists-starter-blurb', text: date ? `${starter.blurb} ${longDay(date)}.` : starter.blurb })
        ]);
        btn.addEventListener('click', () => start(starter.title, date));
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
        text.appendChild(el('span', { class: 'hub-blurb', text: [list.occasion_date ? shortDay(list.occasion_date) : '', summaryOf(mine)].filter(Boolean).join('. ') }));
        link.append(text, el('span', { class: 'hub-chevron', 'aria-hidden': 'true', text: '›' }));
        ul.appendChild(el('li', { class: 'hub-item' }, [link]));
      }
      listsWrap.appendChild(ul);
    }
    where.textContent = from === 'phone' ? 'Kept on this phone for now. It joins your household when it can.' : '';
  }

  paint(readListsNow(), 'household');
  loadLists().then((res) => {
    if (destroyed) return;
    paint(res.data, res.data.from);
  });

  return () => { destroyed = true; };
}
