// js/lib/buyable.js — 12 Dec 2026 v4
// v4 (ratings trace): no amount a shop can't sell. Tins are tins ("Coconut
//     milk 75 ml" → 1 tin), dried food is a bag or a cupboard check ("Green
//     lentils 20 g" → check), frozen is a bag, and big veg sold whole is
//     counted ("Swede 50 g" → 1 swede).
// v3 (quick-use trace): amounts read as a person says them: "¼ egg yolk", not 0.2;
//     "122 g", not 121.7 g.
// v2: fresh herbs and ginger are bought as a pack or a piece, never a cupboard check.
// v1: what you actually pick up in a shop, from what the recipes need.
//
// Persona re-trace 3, the most-felt fault in the app: for one portion of a
// stew the list said "0.25 sweet potatos (50 g)", "0.75 cloves (3.8 g)",
// "0.6 ml" of chilli powder. Recipes are allowed fractions. A shop is not.
//
// Three kinds of line come out of this:
//
//   buy     whole things: "2 chicken thighs", "1 tin", "1 bulb". The
//           recipe amount is kept as a detail when it is not already whole,
//           so nothing is hidden: "Recipes use ¼".
//   weigh   loose food bought by weight or volume, rounded up to an amount
//           a person would ask for: "300 g", "500 ml".
//   check   spoonfuls and cupboard staples (spices, oils, stock, sauces):
//           nobody buys 0.6 ml of chilli powder. The question is whether
//           there is some in the cupboard, so the line says exactly that.
//
// `qty` and `unit` are what goes into the pantry when the line is bought:
// the whole thing you bought, not the fraction the recipe used. A check line
// has no amount (null), because a jar of cumin is not "0.6 ml".
//
// Pure: no imports from data/, so the gates can test it without a client.

import { formatQuantity, pluraliseLabel, toSpoons } from './units.js';

/** Shelves whose contents are bought once and kept: asked about, not counted. */
const STAPLE_SHELVES = new Set(['spices', 'sauces']);
/** Baking is a staple only in small amounts: 300 g of flour for a cake is real shopping. */
const SMALL_STAPLE_SHELVES = new Set(['baking']);
const SPOON_ML = 45;      // three tablespoons and under is a spoonful
const PINCH_G = 15;       // a few grams of anything loose is a pinch
const SMALL_STAPLE_G = 100;

/** Sold in bags or punnets, never loose by the gram. */
const BAGGED = [
  [/beansprout|bean sprout/i, 300],
  [/spinach/i, 200],
  [/rocket/i, 60],
  [/salad leaves|mixed leaves|watercress/i, 100],
  [/mushroom/i, 250],
  [/cherry tomato/i, 250],
  [/green beans|fine beans|mangetout|sugar ?snap/i, 200],
  [/berries|blueberr|raspberr|strawberr/i, 150]
];

/** Veg sold whole, with a typical weight: 50 g of swede is still one swede. */
const WHOLE_VEG = [
  [/\bswede\b/i, 800, 'swede', 'swedes'],
  [/butternut|\bsquash\b/i, 1000, 'squash', 'squashes'],
  [/celeriac/i, 700, 'celeriac', 'celeriacs'],
  [/\bcabbage\b/i, 900, 'cabbage', 'cabbages'],
  [/cauliflower/i, 700, 'cauliflower', 'cauliflowers'],
  [/\bbroccoli\b(?!.*tender)/i, 350, 'head of broccoli', 'heads of broccoli'],
  [/pumpkin/i, 2000, 'pumpkin', 'pumpkins'],
  [/aubergine/i, 300, 'aubergine', 'aubergines'],
  [/courgette/i, 250, 'courgette', 'courgettes'],
  [/cucumber/i, 350, 'cucumber', 'cucumbers'],
  [/\bleeks?\b/i, 250, 'leek', 'leeks'],
  [/fennel/i, 250, 'fennel bulb', 'fennel bulbs'],
  [/lettuce/i, 400, 'lettuce', 'lettuces'],
  [/pineapple/i, 900, 'pineapple', 'pineapples'],
  [/\bmelon\b/i, 1000, 'melon', 'melons']
];

const FRACTIONS = [[0.25, '¼'], [0.5, '½'], [0.75, '¾'], [1 / 3, '⅓'], [2 / 3, '⅔']];

/** "¼", "1½", "2.3": how much of a thing the recipes use, for the detail line. */
export function friendlyAmount(n) {
  const whole = Math.floor(n + 1e-9);
  const part = n - whole;
  if (part < 0.05) return String(whole);
  for (const [value, glyph] of FRACTIONS) {
    if (Math.abs(part - value) < 0.04) return whole ? `${whole}${glyph}` : glyph;
  }
  // v3: nobody measures 0.2 of an egg yolk or 1.1 onions. Snap to the
  // nearest everyday fraction: a little under a quarter reads as ¼, a
  // little over a whole reads as the whole.
  const near = [[0, ''], ...FRACTIONS, [1, '']].reduce((best, f) => (Math.abs(part - f[0]) < Math.abs(part - best[0]) ? f : best));
  if (near[0] === 1) return String(whole + 1);
  if (near[0] === 0) return whole ? String(whole) : '¼';
  return whole ? `${whole}${near[1]}` : near[1];
}

/** Round up to an amount a person would ask for at a counter. */
export function roundUpNice(n) {
  if (n <= 0) return 0;
  const step = n <= 50 ? 5 : n <= 250 ? 25 : n <= 1000 ? 50 : 100;
  return Math.ceil((n - 1e-9) / step) * step;
}

function isStockLike(name) {
  return /\bstock\b|\bbouillon\b|\bgravy\b/i.test(String(name || ''));
}

/**
 * @param {{qty_needed:number|null, unit:string, foods?:object}} line
 * @param {string} shelf  the shelf this food sits on (data/shelves.js values)
 * @returns {{kind:'buy'|'weigh'|'check'|'none', text:string, detail:string|null, qty:number|null, unit:string|null}}
 */
export function buyable(line, shelf = 'other') {
  const food = (line && line.foods) || {};
  const unit = line && line.unit;
  const raw = line && line.qty_needed;
  if (raw === null || raw === undefined || raw === '') {
    return { kind: 'none', text: '', detail: null, qty: null, unit: unit || null };
  }
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) {
    return { kind: 'none', text: '', detail: null, qty: null, unit: unit || null };
  }

  const recipeAmount = recipeWords(n, unit, food);
  const check = () => ({ kind: 'check', text: 'Check you have some', detail: `Recipes use ${recipeAmount}`, qty: null, unit: unit || null });

  // ---- Fresh herbs and ginger: small, but bought every time ----
  // A few grams of fresh basil is still a pack from the shop; it does not
  // keep in a cupboard, so it is never a "check you have some".
  if (unit === 'g' && /\bfresh\b/i.test(String(food.name || '')) && !food.item_label) {
    const piece = /ginger|galangal|turmeric/i.test(String(food.name));
    return { kind: 'buy', text: piece ? '1 piece' : '1 pack', detail: `Recipes use ${recipeAmount}`, qty: Math.max(n, piece ? 50 : 30), unit };
  }

  // ---- Cupboard staples and spoonfuls ----
  if (STAPLE_SHELVES.has(shelf) || isStockLike(food.name)) return check();
  if (SMALL_STAPLE_SHELVES.has(shelf) && unit !== 'item' && n <= SMALL_STAPLE_G) return check();
  if (unit === 'ml' && n <= SPOON_ML) return check();
  if (unit === 'g' && !food.item_label && n <= PINCH_G) return check();

  const per = Number(food.grams_per_item);
  const label = food.item_label;

  // ---- Counted things ----
  if (unit === 'item' || (unit === 'g' && label && per > 0)) {
    const count = unit === 'item' ? n : n / per;
    // Garlic is bought by the bulb, about ten cloves.
    if (/^clove$/i.test(String(label || '').trim())) {
      const bulbs = Math.max(1, Math.ceil(count / 10 - 1e-9));
      return {
        kind: 'buy',
        text: `${bulbs} ${bulbs === 1 ? 'bulb' : 'bulbs'}`,
        detail: `Recipes use ${friendlyAmount(count)} ${pluraliseLabel('clove', count <= 1 ? 1 : 2)}`,
        qty: unit === 'item' ? bulbs * 10 : bulbs * 10 * per,
        unit
      };
    }
    // Within 5% of a whole number counts as that number: 2.04 tins is 2.
    const whole = Math.max(1, Math.ceil(count - 0.05));
    const words = `${whole} ${pluraliseLabel(label, whole)}`;
    const exact = Math.abs(count - Math.round(count)) < 0.05;
    return {
      kind: 'buy',
      text: words,
      detail: exact ? null : `Recipes use ${unit === 'item' ? `${friendlyAmount(count)} ${pluraliseLabel(label, count > 1 ? 2 : 1)}` : `${n < 10 ? 'about ' : ''}${formatQuantity(Math.max(1, Math.round(n)), 'g')}`}`,
      qty: unit === 'item' ? whole : whole * per,
      unit
    };
  }

  // ---- Sold in a pack: tins, bags, whole veg (v4) ----
  if (unit === 'g' || unit === 'ml') {
    const name = String(food.name || '');
    const packOf = (size, one, many) => {
      const packs = Math.max(1, Math.ceil(n / size - 0.05));
      return {
        kind: 'buy',
        text: `${packs} ${packs === 1 ? one : many}`,
        detail: `Recipes use ${formatQuantity(Math.max(1, Math.round(n)), unit)}`,
        qty: Math.max(n, packs * size),
        unit
      };
    };
    if (/pur[ée]e|\bpaste\b/i.test(name) && n <= 150) return packOf(150, 'tube or jar', 'tubes or jars');
    if (shelf === 'tinned' || /\btinned\b|\bcanned\b|\btin\b/i.test(name)) return packOf(400, 'tin', 'tins');
    if (shelf === 'dried') {
      if (n <= SMALL_STAPLE_G) return check();
      if (/noodle/i.test(name)) return packOf(300, 'pack', 'packs');
      return packOf(/\brice\b/i.test(name) ? 1000 : 500, 'bag', 'bags');
    }
    if (/\bbutter\b/i.test(name) && !/nut butter|peanut|almond|buttermilk|butter ?beans?/i.test(name)) {
      return n <= 60 ? check() : packOf(250, 'block', 'blocks');
    }
    if (shelf === 'dairy' && /cheese|cheddar|parmesan|mozzarella|feta|halloumi|gruy|paneer/i.test(name) && unit === 'g') {
      return packOf(/parmesan|gruy/i.test(name) ? 150 : 200, 'pack', 'packs');
    }
    const bagged = BAGGED.find(([re]) => re.test(name));
    if (bagged && unit === 'g') return packOf(bagged[1], 'pack', 'packs');
    if (shelf === 'frozen') return packOf(/pea|sweetcorn|bean|veg|spinach|berr|fruit/i.test(name) ? 900 : 500, 'bag', 'bags');
    const whole = WHOLE_VEG.find(([re]) => re.test(name));
    if (whole && unit === 'g' && ['veg', 'fruit', 'other'].includes(shelf)) {
      const [, grams, one, many] = whole;
      return packOf(grams, one, many);
    }
  }

  // ---- Loose, by weight or volume ----
  if (unit === 'g' || unit === 'ml') {
    const nice = roundUpNice(n);
    return {
      kind: 'weigh',
      text: formatQuantity(nice, unit),
      detail: Math.abs(nice - n) >= 1 ? `Recipes use ${formatQuantity(Math.round(n), unit)}` : null,
      qty: nice,
      unit
    };
  }

  return { kind: 'buy', text: formatQuantity(n, unit), detail: null, qty: n, unit: unit || null };
}

/** How the recipes' own amount reads, for the detail of a check line. */
function recipeWords(n, unit, food) {
  if (unit === 'ml') {
    const exact = toSpoons(n);
    const spoons = exact ? exact.text : nearestSpoons(n);
    if (spoons) return spoons;
    return formatQuantity(Math.round(n), 'ml');
  }
  if (unit === 'item') return `${friendlyAmount(n)} ${pluraliseLabel(food.item_label, n > 1 ? 2 : 1)}`;
  const rounded = Math.max(1, Math.round(n));
  return `${n < 10 ? 'about ' : ''}${formatQuantity(rounded, unit || 'g')}`;
}

/** 0.6 ml reads as "a pinch"; 3.8 ml as "about 1 tsp". */
function nearestSpoons(ml) {
  if (ml < 1.25) return 'a pinch';
  if (ml < 15) {
    const tsp = Math.round((ml / 5) * 2) / 2;
    return `about ${friendlyAmount(Math.max(0.5, tsp))} tsp`;
  }
  if (ml <= 60) return `about ${friendlyAmount(Math.round((ml / 15) * 2) / 2)} tbsp`;
  return null;
}
