// js/components/pageHead.js — 12 Dec 2026 v2
// v2: a row's name is its title and line, as shown: the accessible name holds the visible words (WCAG 2.5.3 Label in Name, persona trace).
// The top of a main screen, the same on every tab (quality review, wave 2):
// a title in the display face, one line under it, an optional ••• button,
// and room for one control (a switch, today's energy). On Hearth the head
// sits on a warm band with the Hearth badge, so a household can see, on
// every screen it touches, where Hearth is working for them.
//
// Built from the approved canvas, "Home: a calmer design, Free and Hearth".

import { el } from '../lib/dom.js';

const FLAME = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 3c3 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-5 3-7 1 2 2 3 3 3 0-3-1-5 0-7z"/></svg>';

/**
 * @param {{ title: string, sub?: string, more?: { label: string, onClick: Function } | null, extra?: HTMLElement | null }} o
 * @returns {{ element: HTMLElement, h1: HTMLElement, setHearth: (on: boolean) => void, setSub: (t: string) => void, more: HTMLElement | null }}
 */
export function pageHead({ title, sub = '', more = null, extra = null }) {
  const head = el('header', { class: 'page-head' });
  const h1 = el('h1', { class: 'page-head-title', tabindex: '-1', text: title });
  const subEl = el('p', { class: 'page-head-sub' });
  const badge = el('span', { class: 'page-head-badge' });
  badge.innerHTML = `${FLAME}Hearth`;
  badge.hidden = true;
  const subText = el('span', { text: sub });
  subEl.append(badge, subText);
  const row = el('div', { class: 'page-head-row' }, [el('div', {}, [h1, subEl])]);
  let moreBtn = null;
  if (more) {
    moreBtn = el('button', { type: 'button', class: 'page-head-more', 'aria-haspopup': 'dialog', 'aria-label': more.label }, [
      el('span', { 'aria-hidden': 'true', text: '•••' })
    ]);
    moreBtn.addEventListener('click', () => more.onClick(moreBtn));
    row.appendChild(moreBtn);
  }
  head.appendChild(row);
  if (extra) head.appendChild(extra);
  return {
    element: head,
    h1,
    more: moreBtn,
    setHearth(on) { head.classList.toggle('is-hearth', Boolean(on)); badge.hidden = !on; },
    setSub(text) { subText.textContent = text; }
  };
}

/**
 * A group of rows on one white card, with an optional small heading.
 * @param {{ heading?: string, hearth?: boolean }} o
 * @returns {{ element: HTMLElement, list: HTMLElement }}
 */
export function rowGroup({ heading = '', hearth = false } = {}) {
  const section = el('section', { class: `row-group${hearth ? ' is-hearth' : ''}` });
  if (heading) section.appendChild(el('h2', { class: 'row-group-h', text: heading }));
  const list = el('ul', { class: 'row-group-list' });
  section.appendChild(list);
  return { element: section, list };
}

/**
 * One row that opens a page: an icon, a title, a line under it, a chevron.
 * @returns {{ element: HTMLElement, setSub: (t: string) => void }}
 */
export function linkRow({ href, title, sub = '', iconEl = null }) {
  const subEl = el('span', { class: 'row-sub', text: sub });
  const a = el('a', { class: 'row-link', href }, [
    ...(iconEl ? [el('span', { class: 'row-icon', 'aria-hidden': 'true' }, [iconEl])] : []),
    el('span', { class: 'row-text' }, [el('span', { class: 'row-title', text: title }), document.createTextNode(' '), subEl]),
    el('span', { class: 'row-chev', 'aria-hidden': 'true', text: '›' })
  ]);
  return {
    element: el('li', {}, [a]),
    link: a,
    setSub(text) { subEl.textContent = text; }
  };
}
