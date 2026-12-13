// js/components/guideMe.js — 13 Dec 2026 v1
// "Guide me through it": a box that sits over the real app while you do the
// task (Move's how-to spec v3, §2.3, "like a genie floating over it").
//   - On the real button, a thick ring (never colour alone); the box says
//     the button's name. You tap the real button and the app does what it
//     always does; the box moves on.
//   - The box docks at the top or the bottom, whichever is further from the
//     button, and never covers it (WCAG 2.4.11). It never moves on by itself
//     or times out (2.2.1). Back a step and Stop the guide are always there,
//     at least 44 px (2.5.8). Each new step is said once in the live region
//     (4.1.3); focus stays in the app. The ring's pulse stops under reduced
//     motion (2.3.3).
//   - Off the route: "You've left the guide", with Carry on from here and
//     Stop the guide. Nothing is undone.
//   - Nothing about guide use is stored or sent.

import { el } from '../lib/dom.js';
import { announce } from '../lib/a11y.js';

let run = null; // { guide, i, from, box, observer, onHash, onClick, target, left, done }

const norm = (t) => String(t || '').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase();
const pathOf = (hash) => String(hash || '').replace(/^#\/?/, '').split('?')[0];

/** Text with **bold** labels, as nodes. */
export function sayNodes(text) {
  return String(text || '').split('**').map((part, i) => (i % 2 ? el('strong', { text: part }) : document.createTextNode(part)));
}

/** The control a step points at, by the start of its visible name. */
export function findTarget(step, root = document) {
  if (!step || !step.target) return null;
  const want = [norm(step.target), step.match ? norm(step.match) : null].filter(Boolean);
  const nameOf = (e) => norm(e.getAttribute('aria-label') || e.textContent);
  const visible = (e) => (typeof e.checkVisibility === 'function' ? e.checkVisibility() : (e.offsetParent !== null || e.getClientRects().length > 0));
  const pick = (scope) => {
    if (!scope) return null;
    const list = [...scope.querySelectorAll('button, a[href], summary, [role="button"], label')];
    return list.find((e) => visible(e) && !e.closest('.guide-box') && want.some((w) => nameOf(e).startsWith(w))) || null;
  };
  const dialog = [...root.querySelectorAll('dialog[open], [role="dialog"]')].find((d) => d.open || d.offsetParent);
  const nav = root.querySelector('.bottom-nav');
  const bar = root.querySelector('.help-bar');
  const main = root.querySelector('#app-main');
  const order = step.route === '' ? [nav, bar, dialog, main] : [dialog, main, nav, bar];
  for (const scope of order) { const hit = pick(scope); if (hit) return hit; }
  return null;
}

export function guideRunning() { return Boolean(run); }

export function startGuide(guide, { from = '#/dashboard' } = {}) {
  stopGuide(true);
  const box = el('div', { class: 'guide-box', role: 'region', 'aria-label': `Guide: ${guide.title}` });
  document.body.appendChild(box);
  document.body.classList.add('guide-on');
  run = { guide, i: 0, from, box, target: null, left: false, done: false };
  run.onHash = () => onRoute();
  run.onClick = (ev) => onTap(ev);
  window.addEventListener('hashchange', run.onHash);
  document.addEventListener('click', run.onClick, true);
  run.observer = new MutationObserver(() => { if (run && !run.pending) { run.pending = true; requestAnimationFrame(() => { if (run) { run.pending = false; ring(); } }); } });
  run.observer.observe(document.body, { childList: true, subtree: true });
  const first = guide.steps[0];
  if (first && first.route && pathOf(window.location.hash) !== first.route && pathOf(from) !== first.route) {
    // Start where the guide starts, if that screen needs no item of yours.
    if (!['recipe', 'plan-list', 'plan-plate', 'plan-choose', 'upkeep-room'].includes(first.route)) window.location.hash = `#/${first.route}`;
  }
  paint(true);
}

export function stopGuide(quiet = false) {
  if (!run) return;
  window.removeEventListener('hashchange', run.onHash);
  document.removeEventListener('click', run.onClick, true);
  if (run.observer) run.observer.disconnect();
  if (run.target) run.target.classList.remove('guide-ring');
  clearTimeout(run.missTimer);
  run.box.remove();
  document.body.classList.remove('guide-on', 'guide-box-top');
  run = null;
  if (!quiet) announce('Guide stopped.');
}

function step() { return run ? run.guide.steps[run.i] : null; }

function go(i) {
  if (!run) return;
  run.i = Math.max(0, i);
  run.left = false;
  if (run.i >= run.guide.steps.length) { run.done = true; paint(true); return; }
  paint(true);
}

function onTap(ev) {
  if (!run || run.done || run.left) return;
  if (ev.target.closest('.guide-box')) return;
  const t = run.target;
  if (t && (t === ev.target || t.contains(ev.target))) {
    const here = run.i;
    // Let the app act first, then move on (once).
    setTimeout(() => { if (run && run.i === here) go(here + 1); }, 60);
  }
}

function onRoute() {
  if (!run || run.done) return;
  const now = pathOf(window.location.hash);
  const s = step();
  const next = run.guide.steps[run.i + 1];
  if (!s || !s.route || s.route === now) { run.left = false; paint(false); return; }
  if (next && next.route === now) { go(run.i + 1); return; }
  // A later step on this screen (a step was done another way).
  const later = run.guide.steps.findIndex((x, k) => k > run.i && x.route === now);
  if (later > 0) { go(later); return; }
  run.left = true;
  paint(true);
}

function ring() {
  if (!run) return;
  const s = step();
  const t = run.done || run.left ? null : findTarget(s);
  // Not on screen after a moment: offer Next (once per step).
  if (!t && s && s.target && !run.done && !run.left && run.missing !== run.i) {
    clearTimeout(run.missTimer);
    const at = run.i;
    run.missTimer = setTimeout(() => { if (run && run.i === at && !findTarget(step())) { run.missing = at; paint(false); } }, 1500);
  }
  if (t !== run.target) {
    if (run.target) run.target.classList.remove('guide-ring');
    run.target = t;
    if (t) {
      t.classList.add('guide-ring');
      try { t.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); } catch { /* fine */ }
    }
  }
  // Dock away from the button.
  if (t) {
    const r = t.getBoundingClientRect();
    document.body.classList.toggle('guide-box-top', r.top > window.innerHeight / 2);
  }
}

function btn(text, onClick, cls = 'btn') {
  const b = el('button', { type: 'button', class: cls, text });
  b.addEventListener('click', onClick);
  return b;
}

function paint(sayIt) {
  if (!run) return;
  const { guide, box } = run;
  const total = guide.steps.length;
  const back = btn('Back a step', () => go(run.i - 1), 'btn btn-small');
  back.disabled = run.i === 0 && !run.done;
  const stop = btn('Stop the guide', () => stopGuide(), 'btn btn-small');
  let spoken = '';
  if (run.done) {
    const yes = btn('Yes, back to where I was', () => { const f = run.from; stopGuide(true); window.location.hash = f; announce('Guide finished.'); }, 'btn btn-primary btn-small');
    const no = btn('Not quite', () => { const id = guide.id; const f = run.from; stopGuide(true); window.location.hash = `#/help?g=${encodeURIComponent(id)}&notquite=1&from=${encodeURIComponent(f)}`; }, 'btn btn-small');
    box.replaceChildren(
      el('p', { class: 'guide-box-step', text: 'That’s it.' }),
      el('p', { class: 'guide-box-say', text: guide.end || '' }),
      el('p', { class: 'guide-box-q', text: 'Did that work?' }),
      el('div', { class: 'guide-box-actions' }, [yes, no, back]));
    spoken = `That’s it. ${guide.end || ''} Did that work?`;
  } else if (run.left) {
    const s = step();
    const carry = btn('Carry on from here', () => {
      run.left = false;
      if (s.route && pathOf(window.location.hash) !== s.route) window.location.hash = `#/${s.route}`;
      paint(true);
    }, 'btn btn-primary btn-small');
    box.replaceChildren(
      el('p', { class: 'guide-box-step', text: 'You’ve left the guide.' }),
      el('p', { class: 'guide-box-say', text: 'Nothing is undone. Carry on from where the guide was, or stop.' }),
      el('div', { class: 'guide-box-actions' }, [carry, stop]));
    spoken = 'You’ve left the guide.';
  } else {
    const s = step();
    const say = el('p', { class: 'guide-box-say' }, sayNodes(s.say));
    const actions = [back];
    // A label that only shows once there's something there: say so, and
    // let the person go on (Move's spec: "a step that depends on what is
    // already there says so").
    const missing = s.target && run.missing === run.i;
    if (missing) say.appendChild(el('span', { class: 'guide-box-missing', text: ` ${s.ifMissing || 'Can’t see it? It shows once there’s something here. Tap Next to read on.'}` }));
    if (!s.target || missing) actions.unshift(btn(run.i === total - 1 ? 'Done' : 'Next', () => go(run.i + 1), 'btn btn-primary btn-small'));
    actions.push(stop);
    box.replaceChildren(
      el('p', { class: 'guide-box-step', text: `Step ${run.i + 1} of ${total}` }),
      say,
      el('div', { class: 'guide-box-actions' }, actions));
    spoken = `Step ${run.i + 1} of ${total}. ${String(s.say).replace(/\*\*/g, '')}`;
  }
  if (sayIt) announce(spoken);
  ring();
}
