// js/lib/useBy.js — 4 Dec 2026 v1
// v1: how long a bought thing keeps, by what it is (Hearth). Graeme, 4 Dec
// 2026: "Auto add estimate use by. Can be manually adjusted. Fruit: apples
// 10 days, banana 2–5 days, salad etc. We can figure this out and create
// rules." Rules, not AI: a food's name decides, then its kind of food.
//
// Days are from the day you buy it, kept the usual way (fridge for fresh
// meat, fish, dairy and most veg; a bowl for bananas; a cupboard for
// onions and potatoes). A pack's own date always wins: you can change it.
// Words that mean a longer-keeping form (frozen, tinned, dried…) skip the
// fresh rules and fall back to the kind of food.

const LONGER_FORM = /\b(frozen|tinned|canned|dried|dry|powder|ground|jar|jarred|uht|long[- ]life|smoked salmon|paste|concentrate)\b/i;

// [pattern, lowest days, highest days]. First match wins, so the narrow ones go first.
export const KEEPS = Object.freeze([
  [/\b(raspberr|strawberr|blackberr|blueberr)/i, 2, 4],
  [/\bbananas?\b/i, 2, 5],
  [/\bavocados?\b/i, 2, 4],
  [/\b(coriander|basil|parsley|mint|dill|chives|tarragon|fresh herbs?)\b/i, 3, 5],
  [/\b(rocket|watercress|lettuce|salad leaves|mixed leaves|baby spinach|spinach|beansprouts?)\b/i, 3, 5],
  [/\b(salmon|cod|haddock|sea bass|bream|mackerel|prawns?|mussels|scallops|squid|trout|hake|plaice|sole|fish)\b/i, 1, 2],
  [/\b(mince|sausages?|chicken|turkey|liver)\b/i, 2, 3],
  [/\b(beef|steak|lamb|pork|gammon|duck)\b/i, 3, 4],
  [/\b(ham|cooked meat|salami|chorizo)\b/i, 3, 5],
  [/\bbacon\b/i, 5, 7],
  [/\bmushrooms?\b/i, 4, 6],
  [/\b(cream|creme fraiche|crème fraîche|soured cream)\b/i, 4, 7],
  [/\b(milk)\b/i, 5, 7],
  [/\b(yoghurt|yogurt)\b/i, 5, 10],
  [/\b(mozzarella|ricotta|cottage cheese|cream cheese|burrata|feta)\b/i, 4, 7],
  [/\b(cheddar|parmesan|gruyere|gruyère|hard cheese|halloumi|cheese)\b/i, 14, 28],
  [/\beggs?\b/i, 14, 21],
  [/\b(bread|rolls?|baguette|bagels?|pitta|naan|wraps?|tortillas?|crumpets?)\b/i, 3, 5],
  [/\b(broccoli|tenderstem|green beans|asparagus|mangetout|sugar snap|pak choi|sweetcorn|corn on the cob|courgettes?|cucumbers?|peppers?|tomatoes?)\b/i, 4, 7],
  [/\b(cauliflower|sprouts|leeks?|kale|spring greens|cavolo nero|celery|fennel)\b/i, 5, 7],
  [/\b(grapes|pears?|plums?|peaches|nectarines|kiwis?|mangoes?|melon|pineapple)\b/i, 3, 6],
  [/\bapples?\b/i, 10, 14],
  [/\b(oranges?|satsumas?|clementines?|lemons?|limes?|grapefruit)\b/i, 10, 14],
  [/\b(carrots?|parsnips?|beetroot|swede|celeriac|cabbage|red cabbage|turnips?)\b/i, 10, 21],
  [/\b(potatoes?|sweet potatoes?)\b/i, 14, 21],
  [/\b(onions?|shallots?|garlic|squash|pumpkin)\b/i, 21, 30],
  [/\bbutter\b/i, 21, 30]
]);

// The kind of food, when the name says nothing (data/pantry.js categories).
const BY_KIND = Object.freeze({ food_fresh: [5, 5], food_frozen: [90, 90], food_ambient: [365, 365], drink: [180, 180] });

/**
 * How long it keeps: { low, high, from: 'food'|'kind' } or null when nothing
 * is known. Pure.
 */
export function keepsDays(name = '', category = null) {
  const text = String(name || '');
  // Frozen and cupboard things keep by their kind, whatever they are called.
  const freshKind = !category || category === 'food_fresh';
  if (text && freshKind && !LONGER_FORM.test(text)) {
    const hit = KEEPS.find(([re]) => re.test(text));
    if (hit) return { low: hit[1], high: hit[2], from: 'food' };
  }
  const kind = BY_KIND[category];
  return kind ? { low: kind[0], high: kind[1], from: 'kind' } : null;
}

function iso(date) {
  const p = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

/** The use-by to suggest, the low end, from a bought day. Pure. */
export function useByFor(name, category, boughtIso) {
  const k = keepsDays(name, category);
  if (!k) return null;
  const [y, m, d] = String(boughtIso || '').split('-').map(Number);
  const from = y ? new Date(y, m - 1, d, 12) : new Date();
  from.setDate(from.getDate() + k.low);
  return { iso: iso(from), ...k };
}

/** "keeps about 10–14 days" / "keeps about 2 days". Pure. */
export function keepsWords(k) {
  if (!k) return '';
  if (k.low >= 60) return 'keeps for months';
  return k.low === k.high ? `keeps about ${k.low} ${k.low === 1 ? 'day' : 'days'}` : `keeps about ${k.low}–${k.high} days`;
}
