// js/views/help.js — 13 Dec 2026 v2
// v2: each guide links to its video and print sheet on the website.
// "How do I…?" (Move's how-to spec v3, §2.2). One screen, not a pop-out:
//   1. On this screen: the guides for where you came from (left out if none).
//   2. Search titles and the words people use. Rules only, nothing sent.
//   3. Categories. Hearth guides say so once, plainly; no upselling.
//   4. Still stuck? The email, with Copy. The app sends nothing.
// A guide opens on an overview, then Guide me through it (components/
// guideMe.js), the steps written out, and, at the end, "Did that work?".

import { el } from '../lib/dom.js';
import { announce } from '../lib/a11y.js';
import { showToast } from '../components/toast.js';
import { CATEGORIES, GUIDES, guidesFor, searchGuides, guideById } from '../data/guides.js';
import { startGuide, sayNodes } from '../components/guideMe.js';
import { loadHearth, isHearth } from '../data/hearth.js';

const EMAIL = 'hello@buildnewhabits.co.uk';

function params() {
  return new URLSearchParams(String(window.location.hash).split('?')[1] || '');
}

function guideLink(g, from) {
  const a = el('a', { class: 'help-guide-link', href: `#/help?g=${encodeURIComponent(g.id)}&from=${encodeURIComponent(from)}` }, [
    el('span', { class: 'help-guide-title', text: g.title })
  ]);
  if (g.hearth) a.appendChild(el('span', { class: 'help-guide-tier', text: 'Part of Hearth' }));
  return el('li', {}, [a]);
}

function list(guides, from, label) {
  const ul = el('ul', { class: 'help-guides', 'aria-label': label });
  for (const g of guides) ul.appendChild(guideLink(g, from));
  return ul;
}

export function render(mountEl) {
  const p = params();
  const from = p.get('from') || '#/dashboard';
  const fromPath = from.replace(/^#\/?/, '').split('?')[0];
  const id = p.get('g');
  const g = id ? guideById(id) : null;
  if (g) return renderGuide(mountEl, g, from, p.get('notquite') === '1');

  const back = el('a', { class: 'back-link', href: from, text: 'Back' });
  const h1 = el('h1', { tabindex: '-1', text: 'How do I…?' });
  const here = el('section', { class: 'help-here', 'aria-labelledby': 'help-here-h' });
  const searchBox = el('input', { id: 'help-search', type: 'search', autocomplete: 'off', 'aria-describedby': 'help-search-hint' });
  const found = el('div', { class: 'help-found', 'aria-live': 'polite' });
  const cats = el('div', { class: 'help-cats' });

  function paint() {
    const hearth = isHearth();
    const mine = guidesFor(fromPath, { hearth });
    here.replaceChildren();
    here.hidden = !mine.length;
    if (mine.length) here.append(el('h2', { id: 'help-here-h', text: 'On this screen' }), list(mine, from, 'Guides for this screen'));
    const term = searchBox.value.trim();
    const hits = term ? searchGuides(term, { hearth: true }) : [];
    found.replaceChildren();
    if (term) {
      found.appendChild(hits.length
        ? list(hits, from, 'Guides that match')
        : el('p', { class: 'field-hint', text: 'No guide by those words. The topics below cover everything.' }));
    }
    cats.replaceChildren();
    for (const c of CATEGORIES) {
      const gs = GUIDES.filter((x) => x.category === c.key);
      if (!gs.length) continue;
      cats.append(el('h2', { text: c.label }), list(gs, from, c.label));
    }
  }

  searchBox.addEventListener('input', paint);
  const copy = el('button', { type: 'button', class: 'btn btn-small', text: 'Copy', 'aria-label': `Copy ${EMAIL}` });
  copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(EMAIL); showToast('Copied.'); } catch { showToast(`The address is ${EMAIL}`); }
  });

  mountEl.append(
    back, h1,
    el('div', { class: 'field help-search' }, [
      el('label', { for: 'help-search', text: 'Search the guides' }),
      el('p', { class: 'field-hint', id: 'help-search-hint', text: 'For example: shopping, bigger text, tired.' }),
      searchBox
    ]),
    found, here, cats,
    el('section', { class: 'help-stuck', 'aria-labelledby': 'help-stuck-h' }, [
      el('h2', { id: 'help-stuck-h', text: 'Still stuck?' }),
      el('p', { text: 'Email us and say what you were trying to do. A real person reads it.' }),
      el('p', { class: 'help-email' }, [el('span', { text: EMAIL }), copy])
    ]));
  paint();
  loadHearth().then(paint).catch(() => {});
  return () => {};
}

function renderGuide(mountEl, g, from, notQuite) {
  const back = el('a', { class: 'back-link', href: `#/help?from=${encodeURIComponent(from)}`, text: 'How do I…?' });
  const h1 = el('h1', { tabindex: '-1', text: g.title });
  const parts = [back, h1];

  if (notQuite) {
    const others = (g.notQuite || []).map(guideById).filter(Boolean);
    parts.push(el('section', { class: 'card help-notquite', 'aria-labelledby': 'help-nq-h' }, [
      el('h2', { id: 'help-nq-h', text: 'Was it one of these?' }),
      list(others, from, 'Other guides')
    ]));
  }

  if (g.hearth) parts.push(el('p', { class: 'field-hint', text: 'Part of Hearth.' }));
  parts.push(el('p', { class: 'help-end' }, [el('strong', { text: 'You’ll end up with: ' }), document.createTextNode(g.end || '')]));

  const steps = g.steps || [];
  if (steps.length) {
    const go = el('button', { type: 'button', class: 'btn btn-primary btn-block', text: 'Guide me through it' });
    go.addEventListener('click', () => {
      // The help screen closes; the app is underneath, live.
      const start = steps[0] && steps[0].route && !['recipe', 'plan-list', 'plan-plate', 'plan-choose', 'upkeep-room'].includes(steps[0].route)
        ? `#/${steps[0].route}` : from;
      window.location.hash = start;
      setTimeout(() => startGuide(g, { from }), 50);
    });
    parts.push(el('p', { class: 'field-hint', text: 'A box shows each step over the app. You tap the real buttons, so next time you won’t need it.' }), go);
    const ol = el('ol', { class: 'help-steps', 'aria-label': `${steps.length} steps` });
    for (const s of steps) ol.appendChild(el('li', {}, sayNodes(s.say)));
    parts.push(el('h2', { text: `The ${steps.length} ${steps.length === 1 ? 'step' : 'steps'}` }), ol);
  }

  // Move's spec §2.4: the video and the printable sheet live on the website;
  // the link says it opens the browser.
  if (steps.length) {
    parts.push(el('p', {}, [el('a', { href: `https://buildnewhabits.co.uk/home/help/${encodeURIComponent(g.id)}/`, target: '_blank', rel: 'noopener', text: 'Watch it, or print it, on our website (opens your browser)' })]));
  }

  if (!notQuite && (g.notQuite || []).length) {
    const others = g.notQuite.map(guideById).filter(Boolean);
    parts.push(el('h2', { text: 'Not quite what you need?' }), list(others, from, 'Other guides'));
  }
  mountEl.append(...parts);
  announce(g.title);
  return () => {};
}
