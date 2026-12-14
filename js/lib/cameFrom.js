// js/lib/cameFrom.js — 14 Dec 2026 v2
// v2 (friction trace, Shop, Upkeep, Lists): every back link, not only the
//     recipe's. A room opened from Upkeep goes back to Upkeep, not to Rooms;
//     a job added from the Bathroom goes back to the Bathroom. The shell
//     watches the page and points each back link at the place you came
//     from, named as that place was headed ("‹ Bathroom"). Going back is
//     never itself remembered, so two pages can't send you round in a loop.
// v1 (friction trace N4): back goes where you came from. A recipe opened from
// Sunday's plate says "‹ Sunday dinner" and goes back to that plate; from
// Today it says "‹ Today". Before, every planned recipe said "‹ Plan" and
// went to the week, so a person lost their place.
//
// Only places count: screens you would want to return to (below). A form,
// a wizard step or the library (which keeps your search itself) is not one,
// so moving on from a recipe to "Make your own version" and back keeps the
// first answer. Kept for the session only, and only the last few.

const KEY = 'home-os-came-from';
const KEEP = 40;
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const SLOT = { breakfast: 'breakfast', lunch: 'lunch', dinner: 'dinner', snack: 'snacks', drink: 'drinks' };

/** Places with a fixed name. */
const NAMED = {
  dashboard: 'Today',
  kitchen: 'Kitchen',
  'plan-this-week': 'Plan',
  shopping: 'Shop',
  'plan-lists': 'Lists',
  'plan-cook': 'Cook it all',
  pantry: 'Pantry',
  'shop-favourites': 'Favourites',
  upkeep: 'Upkeep',
  'upkeep-week': 'The week',
  'upkeep-rooms': 'Your rooms',
  'upkeep-year': 'Times of year',
  'upkeep-seasons': 'Seasons',
  'upkeep-pets': 'Your pets',
  'meals-home': 'Your meals'
};
/** Places named by their own heading when you left them. */
const HEADED = new Set(['plan-list', 'upkeep-room', 'pantry-find', 'pantry-browse', 'pantry-use-soon']);

const pathOf = (hash) => String(hash || '').replace(/^#?\/?/, '').split('?')[0];

/** "‹ Sunday dinner" for a plate, "‹ Today" for Today, the heading for some, or null. Pure. */
export function backLabel(hash = '', heading = '') {
  const path = pathOf(hash);
  if (path === '') return 'Today';
  if (NAMED[path]) return NAMED[path];
  if (path === 'plan-plate') {
    const q = new URLSearchParams(String(hash).split('?')[1] || '');
    const d = q.get('d');
    const s = SLOT[q.get('s')] || 'meal';
    const t = d && Date.parse(`${d}T12:00:00Z`);
    return Number.isFinite(t) ? `${DAYS[new Date(t).getUTCDay()]} ${s}` : 'The plate';
  }
  if (HEADED.has(path)) {
    const h = String(heading || '').replace(/\s+/g, ' ').trim();
    if (!h) return path === 'plan-list' ? 'The list' : null;
    return h.length > 28 ? `${h.slice(0, 27).trim()}…` : h;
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

/** Remember where `to` was reached from, if `from` is a place and this is not a step back. */
export function noteMove(from, to, heading = '') {
  if (!from || !to || pathOf(from) === pathOf(to)) return;
  const label = backLabel(from, heading);
  if (!label) return;
  try {
    const map = read();
    // Going back to where you came from is not a new way in.
    const there = map[from];
    if (there && cleanBack(there.href || there) === cleanBack(to)) return;
    delete map[to];
    map[to] = { href: cleanBack(from), text: label };
    const keys = Object.keys(map);
    for (const k of keys.slice(0, Math.max(0, keys.length - KEEP))) delete map[k];
    sessionStorage.setItem(KEY, JSON.stringify(map));
  } catch { /* private mode: back falls back to the page's own default */ }
}

/** { href, text } for the screen this address was reached from, or null. */
export function cameFrom(hash = (typeof window !== 'undefined' ? window.location.hash : '')) {
  const got = read()[hash];
  if (!got) return null;
  const href = typeof got === 'string' ? got : got.href;
  const text = typeof got === 'string' ? backLabel(got) : got.text;
  return href && text ? { href: href.startsWith('#') ? href : `#${href}`, text } : null;
}

/** Point a page's back link at where you came from. Leaves it alone otherwise. */
export function fixBackLink(link, hash = window.location.hash) {
  if (!link || link.dataset.cameFrom === hash) return;
  link.dataset.cameFrom = hash;
  const came = cameFrom(hash);
  if (!came || came.href === link.getAttribute('href')) return;
  link.setAttribute('href', came.href);
  link.textContent = came.text;
}

let watching = false;
/** Called once by the shell, before the router, with the page's main element. */
export function watchCameFrom(main) {
  if (watching || typeof window === 'undefined') return;
  watching = true;
  window.addEventListener('hashchange', (e) => {
    const old = (String(e.oldURL || '').split('#')[1] || '');
    const now = (String(e.newURL || '').split('#')[1] || '');
    // Still the old page on screen: its heading names it.
    const h1 = main && main.querySelector('h1');
    noteMove(old ? `#${old}` : '', now ? `#${now}` : '', h1 ? h1.textContent : '');
  });
  if (!main || typeof MutationObserver === 'undefined') return;
  const sweep = () => { for (const a of main.querySelectorAll('a.back-link')) fixBackLink(a); };
  new MutationObserver(sweep).observe(main, { childList: true, subtree: true });
}
