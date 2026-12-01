// js/components/upkeepPace.js — 1 Dec 2026 v1
// How often a job comes round (Graeme, 1 Dec 2026: "I want to change the
// frequency and have that control, maybe 5-7 days or every 3-5 days or
// every week (then choose which day)").
//
// One control, used by the job sheet, Change a job and Your pets:
//   • Roughly every…  chips, some of them ranges ("Every 5–7 days"), and
//     "Choose my own" (from … to … days);
//   • On set days     Mon to Sun, as many as you like ("Every Saturday").
//
// Stored as: a range is interval_days (soonest) and max_days (latest), with
// slack_days the gap so the coach lets it fall anywhere inside it. Set days
// are schedule_mode 'fixed' with weekdays (0 = Monday).

import { el } from '../lib/dom.js';
import { daysWords, setDaysWords } from '../data/upkeepRooms.js';

/** The chips: [soonest, latest]. */
export const PACES = Object.freeze([
  [1, 1], [2, 3], [3, 5], [5, 7], [7, 7], [7, 14], [14, 14], [30, 30], [90, 90]
]);
const DAY_CHIPS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAY_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const OWN_DAYS = [...Array.from({ length: 31 }, (_, k) => k + 1), 42, 45, 60, 90, 120, 180, 365];

/**
 * What to save for a pace. Pure.
 * @param job   the job as it is now (its slack is kept for an exact pace)
 * @param pace  { mode: 'rolling', low, high } or { mode: 'fixed', weekdays }
 */
export function pacePatch(job, pace) {
  if (pace.mode === 'fixed') {
    return { schedule_mode: 'fixed', weekdays: [...new Set(pace.weekdays)].sort(), interval_days: 7, max_days: null, slack_days: 0, month_week: null };
  }
  const low = Math.max(1, Number(pace.low) || 7);
  const high = Math.max(low, Number(pace.high) || low);
  const wasRange = Number(job.max_days) > Number(job.interval_days) || job.schedule_mode === 'fixed';
  const slack = high > low ? high - low : (wasRange ? Math.max(0, Math.round(low / 4)) : Math.max(0, Number(job.slack_days) || 0));
  const out = { schedule_mode: 'rolling', interval_days: low, max_days: high > low ? high : null, slack_days: slack };
  if (job.schedule_mode === 'fixed') out.weekdays = [];
  return out;
}

/** The pace a job has now. Pure. */
export function paceOf(job) {
  if (job.schedule_mode === 'fixed') return { mode: 'fixed', weekdays: (job.weekdays || []).map(Number) };
  const low = Math.max(1, Number(job.interval_days) || 7);
  return { mode: 'rolling', low, high: Number(job.max_days) > low ? Number(job.max_days) : low };
}

/** Words for a pace. Pure. */
export function paceWords(pace) {
  return pace.mode === 'fixed' ? setDaysWords(pace.weekdays) : daysWords(pace.low, pace.high);
}

/**
 * @param {{ job: object, idPrefix?: string, legend?: string, onChange?: (pace: object) => void }} o
 *   onChange runs on every real change. A set-days pace with no days is
 *   never passed on; the hint asks for a day instead.
 * @returns {{ element: HTMLElement, pace: () => object, focus: () => void }}
 */
export function createPace({ job, idPrefix = 'pace', legend = 'How often', onChange = null }) {
  let pace = paceOf(job);
  let lastRolling = pace.mode === 'rolling' ? { ...pace } : { mode: 'rolling', low: 7, high: 7 };
  let lastDays = pace.mode === 'fixed' ? pace.weekdays.slice() : [];
  let own = pace.mode === 'rolling' && !PACES.some(([a, b]) => a === pace.low && b === pace.high);

  const set = el('fieldset', { class: 'upkeep-often upkeep-pace' }, [el('legend', { text: legend })]);
  const seg = el('div', { class: 'upkeep-pace-seg', role: 'group', 'aria-label': 'Kind of pace' });
  const rollingPart = el('div', { class: 'upkeep-pace-part' });
  const fixedPart = el('div', { class: 'upkeep-pace-part' });
  const words = el('p', { class: 'field-hint upkeep-pace-words', role: 'status' });
  set.append(seg, rollingPart, fixedPart, words);

  const fire = () => {
    words.textContent = pace.mode === 'fixed' && !pace.weekdays.length
      ? 'Pick at least one day.'
      : (pace.mode === 'fixed' ? `${paceWords(pace)}, every week.`
        : (pace.high > pace.low ? `${paceWords(pace)}: ready after ${pace.low} days, fine until ${pace.high}.` : `${paceWords(pace)}.`));
    if (pace.mode === 'fixed' && !pace.weekdays.length) return;
    if (typeof onChange === 'function') onChange({ ...pace, weekdays: pace.weekdays ? pace.weekdays.slice() : undefined });
  };

  function paintSeg() {
    seg.replaceChildren();
    for (const [mode, label] of [['rolling', 'Roughly every'], ['fixed', 'On set days']]) {
      const b = el('button', { type: 'button', class: 'upkeep-standard-opt', 'aria-pressed': String(pace.mode === mode), text: label });
      b.addEventListener('click', () => {
        if (pace.mode === mode) return;
        pace = mode === 'fixed' ? { mode: 'fixed', weekdays: lastDays.slice() } : { ...lastRolling };
        paint();
        const again = seg.querySelector('[aria-pressed="true"]');
        if (again) again.focus();
        fire();
      });
      seg.appendChild(b);
    }
  }

  function paintRolling() {
    rollingPart.replaceChildren();
    rollingPart.hidden = pace.mode !== 'rolling';
    if (pace.mode !== 'rolling') return;
    const chips = el('div', { class: 'upkeep-often-chips', role: 'group', 'aria-label': 'Roughly every' });
    for (const [a, b] of PACES) {
      const btn = el('button', { type: 'button', class: 'chip-toggle', 'aria-pressed': String(!own && pace.low === a && pace.high === b), text: daysWords(a, b) });
      btn.addEventListener('click', () => {
        own = false;
        pace = { mode: 'rolling', low: a, high: b };
        lastRolling = { ...pace };
        paintRolling();
        const again = rollingPart.querySelector('.chip-toggle[aria-pressed="true"]');
        if (again) again.focus();
        fire();
      });
      chips.appendChild(btn);
    }
    const ownBtn = el('button', { type: 'button', class: 'chip-toggle', 'aria-pressed': String(own), 'aria-expanded': String(own), text: 'Choose my own' });
    ownBtn.addEventListener('click', () => {
      own = !own;
      paintRolling();
      const first = rollingPart.querySelector('select');
      if (first) first.focus(); else rollingPart.querySelector('.chip-toggle:last-child').focus();
    });
    chips.appendChild(ownBtn);
    rollingPart.appendChild(chips);
    if (!own) return;

    const mk = (id, value) => {
      const s = el('select', { id });
      for (const d of OWN_DAYS) s.appendChild(el('option', { value: String(d), text: String(d) }));
      if (!OWN_DAYS.includes(value)) s.appendChild(el('option', { value: String(value), text: String(value) }));
      s.value = String(value);
      return s;
    };
    const from = mk(`${idPrefix}-from`, pace.low);
    const to = mk(`${idPrefix}-to`, pace.high);
    const change = (which) => {
      let low = Number(from.value); let high = Number(to.value);
      if (high < low) { if (which === 'from') { high = low; to.value = String(high); } else { low = high; from.value = String(low); } }
      pace = { mode: 'rolling', low, high };
      lastRolling = { ...pace };
      fire();
    };
    from.addEventListener('change', () => change('from'));
    to.addEventListener('change', () => change('to'));
    rollingPart.appendChild(el('div', { class: 'upkeep-pace-own' }, [
      el('label', { for: from.id, text: 'Every' }), from,
      el('label', { for: to.id, text: 'to' }), to,
      el('span', { text: 'days' })
    ]));
  }

  function paintFixed() {
    fixedPart.replaceChildren();
    fixedPart.hidden = pace.mode !== 'fixed';
    if (pace.mode !== 'fixed') return;
    const chips = el('div', { class: 'upkeep-often-chips upkeep-pace-days', role: 'group', 'aria-label': 'Which days, every week' });
    DAY_CHIPS.forEach((label, k) => {
      const b = el('button', { type: 'button', class: 'chip-toggle', 'aria-pressed': String(pace.weekdays.includes(k)), 'aria-label': DAY_LONG[k], text: label });
      b.addEventListener('click', () => {
        const on = pace.weekdays.includes(k);
        pace = { mode: 'fixed', weekdays: on ? pace.weekdays.filter((x) => x !== k) : [...pace.weekdays, k].sort() };
        lastDays = pace.weekdays.slice();
        b.setAttribute('aria-pressed', String(!on));
        fire();
      });
      chips.appendChild(b);
    });
    fixedPart.appendChild(chips);
  }

  function paint() { paintSeg(); paintRolling(); paintFixed(); }
  paint();
  words.textContent = pace.mode === 'fixed' && !pace.weekdays.length ? 'Pick at least one day.' : `Now: ${paceWords(pace).toLowerCase()}.`;

  return {
    element: set,
    pace: () => ({ ...pace, weekdays: pace.weekdays ? pace.weekdays.slice() : undefined }),
    focus: () => { const b = seg.querySelector('[aria-pressed="true"]'); if (b) b.focus(); }
  };
}
