// js/lib/occasions.js — 29 Nov 2026 v1
// v1: planning further ahead for an occasion (Hearth). Graeme, 29 Nov 2026:
// "Start planning things for Christmas, or Easter etc."
//
// An occasion is a date and a list of jobs counted back from it ("Put up
// the tree: 20 days before"). occasionPlan turns that into dated one-off
// jobs; the view adds them with addOneOff, and they show in the Week, in
// Coming up and on Today on their day. Pure: no DOM, no storage.
//
// Steps follow the upkeep step style: one action, 20 words or fewer, and a
// finish signal (done_when).

import { addDaysIso, daysBetween } from './choreCoach.js';

const TREE_UP = [
  { text: 'Move the furniture away from where the tree goes.', done_when: 'the corner is clear' },
  { text: 'Hoover behind and under the furniture you moved.', done_when: 'no dust is left on the floor' },
  { text: 'Wipe the skirting board and the wall behind it.', done_when: 'the cloth comes away clean' },
  { text: 'Put the furniture back where it will stay.', done_when: 'there is room for the tree' },
  { text: 'Stand the tree up and check it is straight.', done_when: 'it does not lean' },
  { text: 'Put the lights on, then the decorations.', done_when: 'the lights are on' }
];
const TREE_DOWN = [
  { text: 'Take the decorations off into their boxes.', done_when: 'the tree is bare' },
  { text: 'Take the lights off and wind them round card.', done_when: 'the lights are boxed' },
  { text: 'Take the tree down and out.', done_when: 'the corner is empty' },
  { text: 'Hoover where the tree stood.', done_when: 'no needles are left' }
];
const SPARE_ROOM = [
  { text: 'Clear the bed and surfaces.', done_when: 'every surface is empty' },
  { text: 'Make the bed with clean bedding.', done_when: 'the bed is made' },
  { text: 'Hoover the floor.', done_when: 'the floor is clear' },
  { text: 'Put out clean towels.', done_when: 'the towels are on the bed' }
];
const GUEST_BATHROOM = [
  { text: 'Clean the toilet, inside and out.', done_when: 'it is clean to the touch' },
  { text: 'Clean the basin and taps.', done_when: 'the taps shine' },
  { text: 'Put out a clean hand towel and spare toilet roll.', done_when: 'both are where a guest will see them' }
];
const FRIDGE_ROOM = [
  { text: 'Take out anything past its date.', done_when: 'only good food is left' },
  { text: 'Wipe the shelves you have cleared.', done_when: 'the shelves are dry' },
  { text: 'Group what is left on one shelf.', done_when: 'a whole shelf is free' }
];

/** One-off ideas for Add a one-off job. */
export const ONE_OFF_IDEAS = [
  { title: 'Put up the Christmas tree', minutes: 90, room: 'living', energy: 'full', body_demand: 'demanding', steps: TREE_UP },
  { title: 'Take down the Christmas tree', minutes: 60, room: 'living', energy: 'steady', body_demand: 'demanding', steps: TREE_DOWN },
  { title: 'Get the spare room ready for guests', minutes: 45, room: 'bedrooms', energy: 'steady', body_demand: 'gentle', steps: SPARE_ROOM }
];

const job = (slug, title, offset, minutes, room, extra = {}) => ({ slug, title, offset, minutes, room,
  tier: 'comfort', energy: 'steady', body_demand: 'gentle', ...extra });

/**
 * Occasions. `date(year)` gives the day itself; `offset` is days from it
 * (negative = before). Jobs within a day or two of the occasion are the
 * ones a guest would notice.
 */
export const OCCASIONS = [
  { id: 'christmas', title: 'Christmas', date: (y) => `${y}-12-25`, jobs: [
    job('decorations-down', 'Get the decorations down', -22, 30, 'whole_house', { body_demand: 'demanding' }),
    job('tree-up', 'Put up the Christmas tree', -20, 90, 'living', { energy: 'full', body_demand: 'demanding', steps: TREE_UP }),
    job('living-deep', 'Clean the living room properly', -9, 60, 'living', { energy: 'full' }),
    job('oven', 'Clean the oven', -6, 45, 'kitchen', { energy: 'full', body_demand: 'demanding' }),
    job('spare-room', 'Get the spare room ready for guests', -4, 45, 'bedrooms', { steps: SPARE_ROOM }),
    job('bathroom', 'Clean the bathroom for guests', -2, 30, 'bathroom', { tier: 'hygiene', steps: GUEST_BATHROOM }),
    job('fridge', 'Make room in the fridge for the Christmas food', -2, 20, 'kitchen', { steps: FRIDGE_ROOM }),
    job('tree-down', 'Take down the Christmas tree', 12, 60, 'living', { body_demand: 'demanding', steps: TREE_DOWN })
  ] },
  { id: 'easter', title: 'Easter', date: (y) => easterSunday(y), jobs: [
    job('garden', 'Tidy the garden and sweep the patio', -13, 60, 'outside', { energy: 'full', body_demand: 'demanding' }),
    job('windows', 'Wash the windows inside', -8, 45, 'whole_house', { body_demand: 'demanding' }),
    job('spare-room', 'Get the spare room ready for guests', -3, 45, 'bedrooms', { steps: SPARE_ROOM }),
    job('bathroom', 'Clean the bathroom for guests', -2, 30, 'bathroom', { tier: 'hygiene', steps: GUEST_BATHROOM }),
    job('fridge', 'Make room in the fridge for the Easter food', -1, 20, 'kitchen', { steps: FRIDGE_ROOM })
  ] },
  { id: 'guests', title: 'Guests staying', date: null, jobs: [
    job('spare-room', 'Get the spare room ready for guests', -2, 45, 'bedrooms', { steps: SPARE_ROOM }),
    job('bathroom', 'Clean the bathroom for guests', -1, 30, 'bathroom', { tier: 'hygiene', steps: GUEST_BATHROOM }),
    job('hoover', 'Hoover downstairs', -1, 20, 'whole_house', { body_demand: 'demanding' }),
    job('fridge', 'Make room in the fridge', -1, 20, 'kitchen', { steps: FRIDGE_ROOM })
  ] },
  { id: 'party', title: 'A party at home', date: null, jobs: [
    job('living', 'Clear and clean the living room', -2, 45, 'living', { energy: 'full' }),
    job('bathroom', 'Clean the bathroom for guests', -1, 30, 'bathroom', { tier: 'hygiene', steps: GUEST_BATHROOM }),
    job('fridge', 'Make room in the fridge', -1, 20, 'kitchen', { steps: FRIDGE_ROOM }),
    job('after', 'Clear up after the party', 1, 60, 'whole_house', { energy: 'full' })
  ] }
];

/** Easter Sunday (Gregorian, anonymous algorithm). Pure. */
export function easterSunday(year) {
  const a = year % 19; const b = Math.floor(year / 100); const c = year % 100;
  const d = Math.floor(b / 4); const e = b % 4; const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3); const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4); const k = c % 4; const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31); const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** The next date of a fixed occasion on or after today. Pure. */
export function nextDate(occasion, todayIso) {
  if (!occasion.date) return null;
  const y = Number(todayIso.slice(0, 4));
  const thisYear = occasion.date(y);
  return thisYear >= todayIso ? thisYear : occasion.date(y + 1);
}

/** template_id for an occasion's job, so the same plan is not added twice. */
export function occasionTemplateId(occasion, dateIso, slug) {
  return `occasion/${occasion.id}-${dateIso}/${slug}`;
}

/**
 * The occasion's jobs, dated. Jobs whose day has passed come back with
 * `past: true` (shown, not ticked); jobs already planned come back with
 * `planned: true`. Pure.
 */
export function occasionPlan(occasion, dateIso, todayIso, existingJobs = []) {
  const have = new Set((existingJobs || []).filter((j) => !j.archived).map((j) => j.template_id));
  return occasion.jobs.map((j) => {
    const on = addDaysIso(dateIso, j.offset);
    const template_id = occasionTemplateId(occasion, dateIso, j.slug);
    return { ...j, on, template_id, past: on < todayIso, planned: have.has(template_id),
      daysBefore: -j.offset, inDays: daysBetween(todayIso, on) };
  }).sort((a, b) => (a.on < b.on ? -1 : a.on > b.on ? 1 : 0));
}

/** The input addOneOff takes for one planned item. Pure. */
export function toOneOff(item) {
  return { title: item.title, due_on: item.on, minutes: item.minutes, room: item.room, tier: item.tier,
    energy: item.energy, body_demand: item.body_demand, steps: item.steps || [], template_id: item.template_id };
}
