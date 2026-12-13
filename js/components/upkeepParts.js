// js/components/upkeepParts.js — 13 Dec 2026 v5
// v5: nothing chosen for today until you choose (energy and minutes start
// empty, not "Low"); setup's draft has a home type and a daily time.
// v4: ROUTES.stopped (Jobs you’ve stopped).
// v3: ROUTES.occasion.
// v2 (46b): cookingHours(), so Today can lead with food at tea time and
// with Upkeep the rest of the day.
// Phase 46 (Upkeep). Pieces every Upkeep page shares: the section tabs, the
// freshness bar, room icons, and today's session choices.
//
// ---- Today's choices live in memory only ----
// Energy, time, "Go gently on my body" and "Take today off" are held in
// this module while the app is open, so they survive going into Do it with
// me and back. They are never written to localStorage, the database or
// anywhere else (schema §0aa): they could become a log of bad days.

import { el } from '../lib/dom.js';
import { segments, stateLabel } from '../lib/choreCoach.js';
import { getHousehold, findSelf, shareStyleOf } from '../data/household.js';
import { getState } from '../lib/store.js';

/**
 * The household's people, for sharing jobs (Hearth). Never fails: with no
 * household (signed out, offline first time) it is just you.
 * @returns {Promise<{ members: object[], self: object|null }>}
 */
export async function loadPeople() {
  try {
    const res = await getHousehold();
    if (!res.ok) return { members: [], self: null, style: shareStyleOf(null) };
    const state = getState() || {};
    const userId = state.session && state.session.user && state.session.user.id;
    return { members: res.data.members || [], self: findSelf(res.data, userId), style: shareStyleOf(res.data) };
  } catch { return { members: [], self: null, style: shareStyleOf(null) }; }
}

/** "Sam" for a member id, or '' when nobody is on it. */
export function personName(members, id) {
  const m = (members || []).find((x) => x.id === id);
  return m ? m.display_name : '';
}

export const ROUTES = Object.freeze({
  today: '#/upkeep',
  week: '#/upkeep-week',
  rooms: '#/upkeep-rooms',
  seasons: '#/upkeep-seasons',
  setup: '#/upkeep-setup',
  last: '#/upkeep-last',
  guide: '#/upkeep-guide',
  log: '#/upkeep-log',
  room: '#/upkeep-room',
  job: '#/upkeep-job',
  steps: '#/upkeep-steps',
  occasion: '#/upkeep-occasion',
  pets: '#/upkeep-pets',
  year: '#/upkeep-year',
  stopped: '#/upkeep-stopped'
});

/** In memory only. Resets with the day, or when the app is closed. */
const session = { day: null, energy: 'low', minutes: 20, gentle: false, off: false, who: 'mine', draft: null };

export function todaysChoices(todayIso) {
  if (session.day !== todayIso) Object.assign(session, { day: todayIso, energy: null, minutes: null, gentle: false, off: false, who: 'mine' });
  return session;
}

/** Setup's draft, carried from step 1 to step 2 (memory only). */
export function setupDraft() {
  if (!session.draft) session.draft = { homeType: 'house', bedrooms: 3, bathrooms: 1, garden: true, pets: false, kids: false, binDay: null, daily: 30, answers: {} };
  return session.draft;
}
export function clearSetupDraft() { session.draft = null; }

/** 4pm to 8pm: when the next meal matters more than the next job. */
export function cookingHours(now = new Date()) {
  const h = now.getHours();
  return h >= 16 && h < 20;
}

export function isoToday(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/** Today · Week · Rooms · Seasons, as links (a link can be long-pressed and goes in history). */
export function upkeepTabs(current) {
  const nav = el('nav', { class: 'upkeep-tabs', 'aria-label': 'Upkeep sections' });
  const items = [['today', 'Today'], ['week', 'Week'], ['rooms', 'Rooms'], ['seasons', 'Seasons']];
  for (const [key, label] of items) {
    const a = el('a', { class: 'upkeep-tab', href: ROUTES[key], text: label });
    if (key === current) a.setAttribute('aria-current', 'page');
    nav.appendChild(a);
  }
  return nav;
}

/**
 * The bar: five segments, the same colour throughout, always with words.
 * A guess is drawn dashed and says so. Never red (principle 1).
 */
export function freshnessBar(value, { guess = false, name = '', compact = false } = {}) {
  const n = segments(value);
  const words = stateLabel(value) + (guess ? ', a guess' : '');
  const wrap = el('div', { class: `upkeep-bar-row${compact ? ' is-compact' : ''}` });
  const bar = el('div', { class: `upkeep-bar${guess ? ' is-guess' : ''}`, role: 'img',
    'aria-label': `${name ? `${name}: ` : ''}${words}, ${n} of 5` });
  for (let i = 0; i < 5; i += 1) bar.appendChild(el('span', { class: i < n ? 'is-on' : '' }));
  wrap.append(bar, el('span', { class: 'upkeep-bar-words', 'aria-hidden': 'true', text: words }));
  return wrap;
}

const TIER_WORDS = { hygiene: 'Hygiene', comfort: 'Comfort', tidy: 'Tidy' };
export function tierChip(tier) {
  return el('span', { class: `chip upkeep-tier is-${tier}`, text: TIER_WORDS[tier] || 'Job' });
}

// Stroke icons, decorative: the room's name is always beside them.
const ROOM_PATHS = {
  bathroom: '<path d="M4 12h16v3a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z"/><path d="M6 12V6a2 2 0 0 1 4 0"/><path d="M7 19l-1 2M17 19l1 2"/>',
  kitchen: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M5 10h14M9 6.5h2M9 14v3"/>',
  bedrooms: '<path d="M3 18v-6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6"/><path d="M3 15h18M3 18v2M21 18v2"/><rect x="6" y="7" width="5" height="3" rx="1"/>',
  living: '<path d="M5 11V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3"/><path d="M3 13a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v5H3z"/><path d="M5 18v2M19 18v2"/>',
  utility: '<rect x="4" y="3" width="16" height="18" rx="2"/><circle cx="12" cy="13" r="4.5"/><path d="M8 6.5h2"/>',
  hall: '<path d="M4 21V9h4V5h4v4h4v4h4v8"/><path d="M4 21h16"/>',
  outside: '<path d="M12 21v-7"/><path d="M12 14c-4 0-6-3-6-6a6 6 0 0 1 12 0c0 3-2 6-6 6z"/><path d="M4 21h16"/>',
  whole_house: '<path d="M4 11l8-7 8 7v9H4z"/><path d="M10 20v-5h4v5"/>',
  pets: '<circle cx="7" cy="9" r="1.8"/><circle cx="12" cy="6.5" r="1.8"/><circle cx="17" cy="9" r="1.8"/><path d="M8 17c0-3 2-5 4-5s4 2 4 5c0 2-2 3-4 3s-4-1-4-3z"/>',
  custom: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M9 20v-6h6v6"/>'
};
export function roomIcon(room) {
  const span = el('span', { class: 'upkeep-room-icon', 'aria-hidden': 'true' });
  span.innerHTML = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ROOM_PATHS[room] || (String(room).startsWith('r-') ? ROOM_PATHS.custom : ROOM_PATHS.whole_house)}</svg>`;
  return span;
}

/** A row of pressed/unpressed buttons for a constrained choice. */
export function choiceRow(labelText, options, current, onPick, { signal } = {}) {
  const id = `upkeep-${labelText.toLowerCase().replace(/[^a-z]+/g, '-')}`;
  const wrap = el('div', { class: 'upkeep-choice' });
  wrap.appendChild(el('span', { id, class: 'upkeep-choice-label', text: labelText }));
  const row = el('div', { class: 'toggle-group upkeep-choice-row', role: 'group', 'aria-labelledby': id });
  for (const o of options) {
    const b = el('button', { type: 'button', class: 'toggle-option', 'aria-pressed': String(o.value === current), text: o.label });
    b.addEventListener('click', () => onPick(o.value), signal ? { signal } : undefined);
    row.appendChild(b);
  }
  wrap.appendChild(row);
  return wrap;
}

/** An on/off switch with a name and a line saying what it does. */
export function switchRow(labelText, hint, checked, onToggle, { signal, id } = {}) {
  const sid = id || `upkeep-switch-${labelText.toLowerCase().replace(/[^a-z]+/g, '-')}`;
  const row = el('div', { class: 'switch upkeep-switch' });
  const text = el('span', { class: 'upkeep-switch-text' });
  text.append(el('span', { id: `${sid}-label`, class: 'upkeep-switch-name', text: labelText }),
    el('span', { id: `${sid}-hint`, class: 'field-hint', text: hint }));
  const control = el('button', { type: 'button', class: 'switch-control', role: 'switch', id: sid,
    'aria-checked': String(Boolean(checked)), 'aria-labelledby': `${sid}-label`, 'aria-describedby': `${sid}-hint` });
  control.addEventListener('click', () => onToggle(control.getAttribute('aria-checked') !== 'true'), signal ? { signal } : undefined);
  row.append(text, control);
  return row;
}
