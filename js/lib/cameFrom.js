// js/lib/cameFrom.js — 13 Dec 2026 v1
// v1 (friction trace N4): back goes where you came from. A recipe opened from
// Sunday's plate says "‹ Sunday dinner" and goes back to that plate; from
// Today it says "‹ Today". Before, every planned recipe said "‹ Plan" and
// went to the week, so a person lost their place.
//
// The shell calls watchCameFrom() once. On each move it remembers, for the
// new address, the screen it was reached from, but only when that screen is
// a place worth going back to (below). Moving on to a child of the page
// (Make your own version, then Cancel) keeps the first answer. Kept for the
// session only, and only the last few.

const KEY = 'home-os-came-from';
const KEEP = 30;
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const SLOT = { breakfast: 'breakfast', lunch: 'lunch', dinner: 'dinner', snack: 'snacks', drink: 'drinks' };

const pathOf = (hash) => String(hash || '').replace(/^#\/?/, '').split('?')[0];

/** "‹ Sunday dinner" for a plate, "‹ Today" for Today, or null for anywhere else. Pure. */
export function backLabel(hash = '') {
  const path = pathOf(hash);
  if (path === 'dashboard' || path === '') return 'Today';
  if (path === 'kitchen') return 'Kitchen';
  if (path === 'plan-this-week') return 'Plan';
  if (path === 'shopping') return 'Shop';
  if (path === 'plan-lists') return 'Lists';
  if (path === 'plan-list') return 'The list';
  if (path === 'plan-cook') return 'Cook it all';
  if (path === 'plan-plate') {
    const q = new URLSearchParams(String(hash).split('?')[1] || '');
    const d = q.get('d');
    const s = SLOT[q.get('s')] || 'meal';
    const t = d && Date.parse(`${d}T12:00:00Z`);
    return Number.isFinite(t) ? `${DAYS[new Date(t).getUTCDay()]} ${s}` : 'The plate';
  }
  return null;
}

/** Strip one-shot flags (pick=1, fill=1) so going back doesn't reopen a chooser. Pure. */
export function cleanBack(hash = '') {
  const [p, q = ''] = String(hash).split('?');
  const params = new URLSearchParams(q);
  params.delete('pick');
  params.delete('fill');
  const rest = params.toString();
  return rest ? `${p}?${rest}` : p;
}

function read() {
  try { return JSON.parse(sessionStorage.getItem(KEY) || '{}') || {}; } catch { return {}; }
}

/** Remember where `to` was reached from, if `from` is a place to go back to. */
export function noteMove(from, to) {
  if (!from || !to || pathOf(from) === pathOf(to) || !backLabel(from)) return;
  try {
    const map = read();
    delete map[to];
    map[to] = cleanBack(from);
    const keys = Object.keys(map);
    for (const k of keys.slice(0, Math.max(0, keys.length - KEEP))) delete map[k];
    sessionStorage.setItem(KEY, JSON.stringify(map));
  } catch { /* private mode: back falls back to the page's own default */ }
}

/** { href, text } for the screen this address was reached from, or null. */
export function cameFrom(hash = (typeof window !== 'undefined' ? window.location.hash : '')) {
  const from = read()[hash];
  const text = from && backLabel(from);
  return text ? { href: from.startsWith('#') ? from : `#${from}`, text } : null;
}

let watching = false;
/** Called once by the shell. */
export function watchCameFrom() {
  if (watching || typeof window === 'undefined') return;
  watching = true;
  window.addEventListener('hashchange', (e) => {
    const old = (String(e.oldURL || '').split('#')[1] || '');
    const now = (String(e.newURL || '').split('#')[1] || '');
    noteMove(old ? `#${old}` : '', now ? `#${now}` : '');
  });
}
