// js/lib/cookFor.js — 5 Dec 2026 v1
// "How many do you usually cook for?" — Free sets it by hand, once.
// Graeme, 5 Dec 2026: "I was about to buy a single portion of food — 1 egg
// for our lunch." Free plans one portion unless told otherwise (his rule, 4
// Dec); this is the "otherwise": one number, set by hand in Settings and
// changeable on any plate. Hearth works it out from the people living here
// and each person's portion instead.
// Kept on this phone for now (no migration needed); moving it to the
// household is on the build list.

const KEY = 'home-os-cook-for';
export const COOK_FOR_MAX = 12;

/** The number set by hand, or null when never set. */
export function readCookFor() {
  try {
    const n = Number(globalThis.localStorage.getItem(KEY));
    return Number.isInteger(n) && n >= 1 && n <= COOK_FOR_MAX ? n : null;
  } catch { return null; }
}

export function writeCookFor(n) {
  const v = Math.max(1, Math.min(COOK_FOR_MAX, Math.round(Number(n) || 1)));
  try { globalThis.localStorage.setItem(KEY, String(v)); } catch { /* fine */ }
  return v;
}

/** "1 person", "4 people". Pure. */
export function peopleWords(n) {
  return `${n} ${n === 1 ? 'person' : 'people'}`;
}
