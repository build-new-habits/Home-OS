// js/lib/prepAhead.js — 30 Nov 2026 v1
// v1: what to do before a meal, worked out from the plan (step 4).
//
// Graeme, 30 Nov 2026: "cooking with fresh herbs later in the week, don't
// get them 5 days before needed ... 'try to make the salsa verde before
// Monday so the herbs are still fresh'". And from the research: the
// invisible part of feeding a household is anticipating — defrost the
// turkey, soak the beans, marinate in the morning. The app can carry that.
//
// Three kinds of job, all derived, none stored:
//   prep   a recipe step that needs time ahead (soak, marinate, overnight,
//          the day before, defrost, brine) → the day before, or earlier the
//          same day for a marinade;
//   thaw   something placed from the freezer → the day before;
//   fresh  an ingredient that keeps only a few days, for a meal further
//          off than that → "buy from <day>", the first day it would still
//          be at its best on the day.
// Only meals with something to say produce a job, so most days say nothing.
//
// Everything here is pure: the plan, steps, ingredients and list items are
// passed in.

const DAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

/**
 * Fresh things that keep a few days at their best (fridge, bought fresh).
 * Words that mean a longer-keeping form rule an ingredient out: ground
 * coriander, dried mint, coriander seeds, frozen prawns, smoked salmon.
 */
export const SHORT_KEEPERS = Object.freeze([
  { re: /\b(coriander|cilantro|basil|parsley|mint|dill|chives|tarragon|chervil|fresh herbs?)\b/i, days: 3 },
  { re: /\b(rocket|watercress|lettuce|salad leaves|baby spinach|lamb'?s lettuce|bean ?sprouts)\b/i, days: 3 },
  { re: /\b(raspberries|strawberries|blackberries|blueberries)\b/i, days: 3 },
  { re: /\b(salmon|cod|haddock|sea bass|bream|mackerel|prawns?|mussels|scallops|squid|trout|hake|plaice|sole|fish fillets?)\b/i, days: 2 },
  { re: /\bmince\b/i, days: 2 },
  { re: /\bavocados?\b/i, days: 3 },
  { re: /\bmushrooms?\b/i, days: 4 }
]);
const KEEPS_LONGER = /\b(ground|dried|seeds?|tinned|canned|frozen|smoked|paste|powder|jar|jarred|sauce|oil|dry)\b/i;

/** How many days a fresh ingredient keeps at its best, or null. Pure. */
export function keepsFor(name) {
  const text = String(name || '');
  if (!text || KEEPS_LONGER.test(text)) return null;
  const hit = SHORT_KEEPERS.find((k) => k.re.test(text));
  return hit ? hit.days : null;
}

/** Steps that need time ahead, and when. Pure data. */
export const PREP_RULES = Object.freeze([
  { re: /\b(defrost|thaw)/i, before: 1, label: 'Defrost' },
  { re: /\bsoak/i, before: 1, label: 'Soak', needs: /\b(overnight|night before|hours|day before)\b/i },
  { re: /\bbrine/i, before: 1, label: 'Brine' },
  { re: /\bmarinat/i, before: 0, overnight: 1, label: 'Marinate' },
  { re: /\b(overnight|the night before|the day before|24 hours|48 hours)\b/i, before: 1, label: 'Start ahead' }
]);

/** The rule a step needs, if any: { label, before }. Pure. */
export function ruleFor(instruction) {
  const text = String(instruction || '');
  for (const rule of PREP_RULES) {
    if (!rule.re.test(text)) continue;
    if (rule.needs && !rule.needs.test(text)) continue;
    const overnight = /\b(overnight|night before|day before|24 hours|48 hours)\b/i.test(text);
    return { label: rule.label, before: rule.overnight && overnight ? rule.overnight : rule.before };
  }
  return null;
}

/** A step, short and readable: library tokens as words, at most 16 words. Pure. */
export function stepWords(instruction) {
  const plain = String(instruction || '')
    .replace(/\{\{ing:([a-z0-9-]+)\}\}/gi, (_, slug) => slug.split('-').filter((w) => !['tinned', 'fresh', 'dried'].includes(w)).join(' '))
    .replace(/\s+/g, ' ').trim();
  const words = plain.split(' ');
  return words.length > 16 ? `${words.slice(0, 16).join(' ')}…` : plain;
}

/** A plan entry's own date, 'YYYY-MM-DD'. Pure. */
export function entryIso(entry) {
  const [y, m, d] = String(entry && entry.week_start || '').split('-').map(Number);
  const offset = DAY_KEYS.indexOf(entry && entry.day_of_week);
  if (!y || offset < 0) return null;
  const date = new Date(y, m - 1, d + offset, 12);
  const p = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

function addDays(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, m - 1, d + n, 12);
  const p = (x) => String(x).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}
function daysBetween(a, b) {
  const [ay, am, ad] = a.split('-').map(Number);
  const [by, bm, bd] = b.split('-').map(Number);
  return Math.round((new Date(by, bm - 1, bd, 12) - new Date(ay, am - 1, ad, 12)) / 86400000);
}
const SLOT_WORDS = { breakfast: 'breakfast', lunch: 'lunch', dinner: 'dinner', snack: 'snack' };

/**
 * Every job before the planned meals from today on, soonest first.
 * @param {object} o
 * @param {object[]} o.entries          plan entries with meals embedded
 * @param {Map<string, object[]>} o.stepsByMeal   meal id → steps ({ instruction })
 * @param {Map<string, string[]>} o.foodsByMeal   meal id → ingredient names
 * @param {object[]} o.listItems        list items (for what came from the freezer)
 * @param {string} o.todayIso
 * @param {(iso: string) => string} o.dayWord  "Thu 3 Dec"
 * @returns {{ key, iso, kind, text, forText, entryId, late }[]}
 */
export function prepJobs({ entries = [], stepsByMeal = new Map(), foodsByMeal = new Map(), listItems = [], todayIso, dayWord = (x) => x }) {
  const jobs = [];
  const seen = new Set();
  const push = (job) => {
    if (seen.has(job.key)) return;
    seen.add(job.key);
    const late = job.iso < todayIso;
    jobs.push({ ...job, iso: late ? todayIso : job.iso, late });
  };
  for (const entry of entries) {
    const iso = entryIso(entry);
    if (!iso || iso < todayIso || entry.eaten_at) continue;
    const meal = entry.meals || {};
    const name = meal.name || 'a meal';
    const forText = `for ${name}, ${dayWord(iso)} ${SLOT_WORDS[entry.slot] || ''}`.trim();

    // Thaw: placed from the freezer.
    const frozen = listItems.find((i) => i.placed_entry_id === entry.id && i.kept === 'freezer');
    if (frozen) {
      push({ key: `thaw:${entry.id}`, iso: addDays(iso, -1), kind: 'thaw', text: `Take ${frozen.name} out of the freezer and into the fridge`, forText, entryId: entry.id });
    }

    // Prep: steps that need time ahead. Leftovers are already cooked.
    if (!entry.is_leftover) {
      (stepsByMeal.get(entry.meal_id) || []).forEach((step, i) => {
        const rule = ruleFor(step.instruction);
        if (!rule) return;
        const when = addDays(iso, -rule.before);
        push({ key: `prep:${entry.id}:${i}`, iso: when, kind: 'prep',
          text: `${rule.label}: ${stepWords(step.instruction)}`, forText, entryId: entry.id,
          sameDay: rule.before === 0 });
      });
    }

    // Fresh: buy no earlier than it keeps.
    if (!entry.is_leftover) {
      for (const food of foodsByMeal.get(entry.meal_id) || []) {
        const keeps = keepsFor(food);
        if (!keeps) continue;
        const lead = daysBetween(todayIso, iso);
        if (lead <= keeps) continue;
        const from = addDays(iso, -keeps);
        push({ key: `fresh:${entry.id}:${food.toLowerCase()}`, iso: from, kind: 'fresh',
          text: `Buy ${food.toLowerCase()} now, not sooner: it keeps about ${keeps} days at its best`,
          forText, entryId: entry.id });
      }
    }
  }
  return jobs.sort((a, b) => a.iso.localeCompare(b.iso) || a.kind.localeCompare(b.kind));
}
