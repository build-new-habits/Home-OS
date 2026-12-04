// js/data/buyHistory.js — 4 Dec 2026 v1
// v1: what you buy and how often, so Hearth can say what is probably due
// (Graeme, 4 Dec 2026: "Predict household shop based on frequencies, e.g.
// toilet roll, cleaner").
//
// Each time something is ticked into the basket, the day is noted (one per
// day per thing, the last 8 kept). Once a thing has been bought three
// times, the usual gap between buys is known, and when that gap has nearly
// passed it is offered on Shop with one tap to add. Nothing is added by
// itself. Kept on this phone for now.

const KEY = 'home-os-bought-log';
const KEEP = 8;

function read() {
  try {
    const v = JSON.parse(globalThis.localStorage.getItem(KEY) || '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch { return {}; }
}

function write(log) {
  try { globalThis.localStorage.setItem(KEY, JSON.stringify(log)); } catch { /* fine */ }
}

/** Notes a buy. */
export function recordBuy(foodId, name, iso) {
  if (!foodId || !/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ''))) return;
  const log = read();
  const row = log[foodId] || { name: '', days: [] };
  row.name = String(name || row.name || '').slice(0, 80);
  if (!row.days.includes(iso)) row.days = [...row.days, iso].sort().slice(-KEEP);
  log[foodId] = row;
  write(log);
}

export function readBuys() { return read(); }

function gap(a, b) {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);
}

/**
 * Things probably due: bought at least three times, at a steady-ish gap of
 * 3 days or more, and that gap nearly up. Not those already on the list.
 * Soonest-due first. Pure.
 * @returns {{ food_id: string, name: string, every: number, last: string, overdue: number }[]}
 */
export function dueSoon(log = {}, todayIso, onList = new Set(), { ahead = 2 } = {}) {
  const out = [];
  for (const [foodId, row] of Object.entries(log)) {
    if (onList.has(foodId)) continue;
    const days = [...new Set(row.days || [])].sort();
    if (days.length < 3) continue;
    const gaps = days.slice(1).map((d, i) => gap(days[i], d)).sort((x, y) => x - y);
    const every = gaps[Math.floor(gaps.length / 2)];
    if (every < 3) continue;
    const last = days[days.length - 1];
    const since = gap(last, todayIso);
    if (since + ahead < every) continue;
    out.push({ food_id: foodId, name: row.name || 'Something', every, last, overdue: since - every });
  }
  return out.sort((a, b) => b.overdue - a.overdue);
}

/** "every 2 weeks", "every 5 days". Pure. */
export function everyWords(days) {
  if (days % 7 === 0) return days === 7 ? 'every week' : `every ${days / 7} weeks`;
  return `every ${days} days`;
}

export function resetBuysForTests() { write({}); }
