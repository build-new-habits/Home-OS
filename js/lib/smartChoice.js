// js/lib/smartChoice.js — 4 Dec 2026 v1
// v1: smart choice on Shop (Hearth). Graeme's sketch, 4 Dec 2026: "Greens"
// produces options in Shop; "Potato → which type?". And: "it asks you to
// confirm. It's smart adding, but always the option to change or add more."
//
// A vague thing on the list (greens, potatoes, rice) is asked about once:
// your usual first (from what you have bought), then the common kinds, and
// anything you type. What you pick is remembered for that word, so the next
// list built from the plan already says Maris Piper; you can change it or
// be asked again from Shop's ••• menu. Rules, not AI. Pure except storage.

const KEY = 'home-os-smart-choices';

// Word on the list → the kinds people mean. Plain, generic, no brands.
export const VAGUE = Object.freeze({
  potatoes: ['Maris Piper potatoes', 'King Edward potatoes', 'Baby new potatoes', 'Charlotte potatoes', 'Sweet potatoes'],
  greens: ['Broccoli', 'Tenderstem broccoli', 'Green beans', 'Kale', 'Savoy cabbage', 'Spinach', 'Peas'],
  veg: ['Carrots', 'Broccoli', 'Peas', 'Green beans', 'Sweetcorn', 'Cauliflower'],
  salad: ['Lettuce', 'Mixed salad leaves', 'Cucumber', 'Tomatoes', 'Spring onions'],
  rice: ['Basmati rice', 'Long grain rice', 'Brown rice', 'Microwave rice'],
  pasta: ['Spaghetti', 'Penne', 'Fusilli', 'Tagliatelle'],
  bread: ['Sliced white bread', 'Wholemeal bread', 'Sourdough', 'Bread rolls', 'Wraps'],
  chips: ['Oven chips', 'Frozen chunky chips', 'Maris Piper potatoes'],
  cheese: ['Cheddar', 'Mozzarella', 'Parmesan', 'Feta'],
  fish: ['Cod fillets', 'Salmon fillets', 'Haddock fillets', 'Sea bass fillets'],
  milk: ['Semi-skimmed milk', 'Whole milk', 'Skimmed milk', 'Oat milk'],
  onions: ['Brown onions', 'Red onions', 'Spring onions', 'Shallots'],
  apples: ['Gala apples', 'Braeburn apples', 'Pink Lady apples', 'Bramley apples'],
  fruit: ['Bananas', 'Apples', 'Grapes', 'Satsumas', 'Strawberries']
});

// Other ways people write the same word.
const SAME = Object.freeze({
  potato: 'potatoes', spuds: 'potatoes', 'roast potatoes': 'potatoes', 'mashed potatoes': 'potatoes', mash: 'potatoes',
  green: 'greens', 'green veg': 'greens', 'greens veg': 'greens',
  vegetables: 'veg', vegetable: 'veg', vegs: 'veg', 'mixed veg': 'veg',
  'side salad': 'salad', 'green salad': 'salad',
  chip: 'chips',
  onion: 'onions', apple: 'apples', 'white fish': 'fish', 'fresh fruit': 'fruit'
});

function norm(name = '') {
  return String(name || '').toLowerCase().replace(/[^a-z\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

/** The vague word a food's name is, or '' when it is already specific. Pure. */
export function vagueKey(name = '') {
  const n = norm(name);
  if (!n) return '';
  if (VAGUE[n]) return n;
  return SAME[n] || '';
}

/**
 * The kinds to offer: your usual first (any kind you have bought before),
 * then the common ones, no repeats. Pure.
 * @returns {{ name: string, usual: boolean }[]}
 */
export function optionsFor(key, knownNames = []) {
  const kinds = VAGUE[key] || [];
  const known = new Set(knownNames.map(norm));
  const usual = kinds.filter((k) => known.has(norm(k)));
  const rest = kinds.filter((k) => !usual.includes(k));
  return [...usual.map((name) => ({ name, usual: true })), ...rest.map((name) => ({ name, usual: false }))];
}

/** Names picked and typed, tidied, at most 4. Pure. */
export function pickedNames(picked = [], typed = '') {
  const out = [];
  const add = (raw) => {
    const name = String(raw || '').replace(/\s+/g, ' ').trim().slice(0, 60);
    if (!name) return;
    const pretty = name.charAt(0).toUpperCase() + name.slice(1);
    if (!out.some((o) => norm(o) === norm(pretty))) out.push(pretty);
  };
  picked.forEach(add);
  String(typed || '').split(',').forEach(add);
  return out.slice(0, 4);
}

/** A quantity shared between kinds: 1.5 kg of potatoes as two kinds is 750 g each. Pure. */
export function shareOf(qty, n) {
  const q = Number(qty);
  if (!Number.isFinite(q) || q <= 0 || n < 1) return null;
  const each = q / n;
  return each >= 10 ? Math.round(each) : Math.round(each * 100) / 100;
}

// ---- Remembered choices (this phone) -------------------------------------
export function readChoices() {
  try {
    const v = JSON.parse(globalThis.localStorage.getItem(KEY) || '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch { return {}; }
}

export function writeChoice(key, names = []) {
  const all = readChoices();
  if (!VAGUE[key]) return all;
  if (names.length) all[key] = names.slice(0, 4);
  else delete all[key];
  try { globalThis.localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* private mode */ }
  return all;
}

/**
 * The list built from the plan, with each remembered choice applied: a
 * "Potatoes" line becomes the kinds you chose, the amount shared between
 * them. A kind with no food yet stays as the vague line. Pure.
 * @param {object[]} items  shortfall items ({ food, unit, needed, shortfall })
 * @param {object} choices  readChoices()
 * @param {object[]} foods  every food ({ id, name })
 */
export function applyChoices(items = [], choices = {}, foods = []) {
  const byName = new Map(foods.map((f) => [norm(f.name), f]));
  const out = [];
  for (const item of items) {
    const key = vagueKey(item.food && item.food.name);
    const names = key ? choices[key] || [] : [];
    const chosen = names.map((n) => byName.get(norm(n))).filter(Boolean);
    if (!chosen.length) { out.push(item); continue; }
    for (const food of chosen) {
      out.push({ ...item, food, chosenFor: key,
        needed: shareOf(item.needed, chosen.length) ?? item.needed,
        shortfall: shareOf(item.shortfall, chosen.length) ?? item.shortfall });
    }
  }
  return out;
}
