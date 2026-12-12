// js/data/libraryBranches.js — 12 Dec 2026 v1
// v1: the library branches (Graeme, 12 Dec 2026).
//
// "The categories are very confusing. It needs to branch: main course, or
// starter, or lunch, or breakfast, or baking, or snacks, or drinks, and from
// there it branches out to different types. At the moment it's very long,
// very confusing and there's a lot of text." The friction audit counted 1,238
// words and eight dropdowns, one of them 60 cuisines long.
//
// So the library starts with ten plain branches, each with a count. A branch
// opens to its types (Dinner: chicken, beef, fish, vegetarian, pasta,
// curries, one pot…), one tap each. Search still works everywhere.
//
// Everything here is read from what the recipes already carry (meal time,
// course, ingredients, how it is cooked, the tags file), so a new recipe
// joins its branch and types without anyone filing it. Pure.

import { courseOf } from './courses.js';
import { occasionOf } from './seasons.js';

const text = (r) => (r.ingredients || []).map((i) => `${i.ref || ''} ${i.name || ''}`).join(' ').replace(/[-_]/g, ' ').toLowerCase();
const name = (r) => String(r.name || '').toLowerCase();
const has = (re) => (c) => re.test(c.ings) || re.test(c.name);
const named = (re) => (c) => re.test(c.name);
const inColl = (...values) => (c) => values.some((v) => c.collections.has(v));
const quick = (max) => (c) => c.minutes > 0 && c.minutes <= max;

const CHICKEN = /\b(chicken|turkey|poussin|duck)\b/;
const BEEF = /\b(beef|steak|brisket|oxtail|mince(?! pie))\b/;
const PORK = /\b(pork|bacon|ham|sausages?|chorizo|pancetta|gammon|prosciutto|nduja|salami)\b/;
const LAMB = /\b(lamb|mutton|kofta)\b/;
const FISH = /\b(salmon|cod|haddock|hake|trout|bass|mackerel|plaice|sole|bream|halibut|monkfish|pollock|tuna|sardines?|anchov\w*|prawns?|shrimp|scallops?|mussels|clams|squid|crab|lobster|fish|kipper|kedgeree)\b/;
const MEATY = new RegExp(`${CHICKEN.source}|${BEEF.source}|${PORK.source}|${LAMB.source}|${FISH.source}|\\b(venison|rabbit|pheasant|goose|gelatine)\\b`);
const veggie = (c) => !MEATY.test(c.ings) && !MEATY.test(c.name);
const PASTA = /\b(pasta|spaghetti|penne|linguine|tagliatelle|fettuccine|lasagne|macaroni|rigatoni|orzo|gnocchi|noodles?|ramen|udon|pappardelle|ravioli|tortellini|fusilli|conchiglie)\b/;
const CURRY = /\b(curry|dal|dhal|masala|korma|tikka|jalfrezi|bhuna|madras|vindaloo|saag|balti|rogan|rendang|laksa|katsu)\b/;

/** Branches, in the order people look for food. */
export const BRANCHES = Object.freeze([
  { key: 'dinner', label: 'Dinners', blurb: 'Main courses',
    match: (c) => c.slot === 'dinner' && c.course === 'main' && !c.side && !c.part && c.cuisine !== 'Basics' && c.cuisine !== 'Drinks',
    types: [
      ['chicken', 'Chicken', has(CHICKEN)], ['beef', 'Beef', has(BEEF)], ['pork', 'Pork and sausages', has(PORK)],
      ['lamb', 'Lamb', has(LAMB)], ['fish', 'Fish and seafood', has(FISH)], ['veggie', 'Vegetarian', veggie],
      ['pasta', 'Pasta and noodles', named(PASTA)], ['curry', 'Curries', named(CURRY)],
      ['one-pot', 'One pot', (c) => c.methods.includes('one-pot')], ['traybake', 'Traybakes', (c) => c.methods.includes('traybake')],
      ['roast', 'Roasts', (c) => c.methods.includes('roast') && /\broast/.test(c.name)],
      ['quick', '30 minutes or less', quick(30)], ['budget', 'Cheap', (c) => c.budget === 'budget'],
      ['healthy', 'Healthy', inColl('healthy-main')]
    ] },
  { key: 'lunch', label: 'Lunches', blurb: 'Light meals and lunch boxes',
    match: (c) => c.slot === 'lunch' && !c.part,
    types: [
      ['quick', '20 minutes or less', quick(20)], ['soup', 'Soups', named(/\b(soup|broth|chowder)\b/)],
      ['salad', 'Salads', named(/\bsalad\b/)], ['sandwich', 'Sandwiches and wraps', named(/\b(sandwich|wrap|toastie|bagel|pitta|baguette|roll|quesadilla)s?\b/)],
      ['boxes', 'Lunch boxes', inColl('lunch-boxes', 'bag-proof')], ['healthy', 'Healthy', inColl('healthy-lunch')],
      ['veggie', 'Vegetarian', veggie]
    ] },
  { key: 'breakfast', label: 'Breakfasts', blurb: 'Quick, slow and weekend',
    match: (c) => c.slot === 'breakfast' && !c.part,
    types: [
      ['quick', '15 minutes or less', quick(15)], ['eggs', 'Eggs', has(/\beggs?\b/)], ['oats', 'Porridge and oats', has(/\b(oats?|porridge|granola|muesli)\b/)],
      ['pancakes', 'Pancakes and bakes', named(/\b(pancakes?|waffles?|muffins?|french toast|crumpets?|scones?|bake)\b/)],
      ['healthy', 'Healthy', inColl('healthy-breakfast')], ['veggie', 'Vegetarian', veggie]
    ] },
  { key: 'starter', label: 'Starters', blurb: 'To begin a meal',
    match: (c) => c.course === 'starter' && !c.part,
    types: [['veggie', 'Vegetarian', veggie], ['fish', 'Fish and seafood', has(FISH)], ['soup', 'Soups', named(/\bsoup\b/)], ['christmas', 'Christmas', (c) => c.cuisine === 'Christmas']] },
  { key: 'pudding', label: 'Puddings', blurb: 'Desserts and sweet things',
    match: (c) => c.course === 'pudding' && !c.part,
    types: [
      ['chocolate', 'Chocolate', has(/\bchocolate|cocoa\b/)], ['fruit', 'Fruit', has(/\b(apple|pear|berr\w*|lemon|orange|rhubarb|plum|cherr\w*|peach|mango|banana|raspberr\w*|strawberr\w*)\b/)],
      ['no-cook', 'No cooking', (c) => c.methods.includes('no-cook')], ['christmas', 'Christmas', (c) => c.cuisine === 'Christmas']
    ] },
  { key: 'baking', label: 'Baking and treats', blurb: 'Cakes, bakes, truffles and nibbles',
    match: (c) => inColl('cakes', 'flapjacks', 'festive-nibbles', 'truffles', 'protein-bars', 'savoury-nibbles', 'grazing-boards')(c) || c.cuisine === 'Bake & make',
    types: [
      ['cakes', 'Cakes', inColl('cakes')], ['truffles', 'Truffles and sweet treats', inColl('truffles')], ['flapjacks', 'Flapjacks', inColl('flapjacks')],
      ['festive', 'Festive nibbles', inColl('festive-nibbles')], ['protein-bars', 'Protein bars', inColl('protein-bars')],
      ['savoury', 'Savoury nibbles', inColl('savoury-nibbles')], ['boards', 'Grazing boards', inColl('grazing-boards')]
    ] },
  { key: 'snack', label: 'Snacks', blurb: 'Between meals and for sport',
    match: (c) => c.slot === 'snack' && !c.part,
    types: [['healthy', 'Healthy', inColl('healthy-snack')], ['before-sport', 'Before sport', inColl('before-sport')], ['after-sport', 'After sport', inColl('after-sport')], ['quick', '10 minutes or less', quick(10)]] },
  { key: 'drink', label: 'Drinks', blurb: 'Hot, cold, with or without alcohol',
    match: (c) => c.slot === 'drink' || c.cuisine === 'Drinks',
    types: [
      ['hot', 'Hot drinks', named(/\b(hot|mulled|cocoa|chocolate|latte|tea|coffee|toddy|cider)\b/)],
      ['alcohol', 'With alcohol', has(/\b(wine|gin|vodka|rum|whisky|whiskey|brandy|prosecco|champagne|liqueur|beer|cider|sherry|port|vermouth|tequila|cointreau|amaretto)\b/)],
      ['soft', 'No alcohol', (c) => !/\b(wine|gin|vodka|rum|whisky|whiskey|brandy|prosecco|champagne|liqueur|beer|cider|sherry|port|vermouth|tequila|cointreau|amaretto)\b/.test(c.ings)],
      ['smoothie', 'Smoothies and shakes', named(/\b(smoothie|shake|lassi)\b/)]
    ] },
  { key: 'sides', label: 'Sides, sauces and basics', blurb: 'Veg, potatoes, rice, sauces, step by step',
    match: (c) => c.side || c.part || c.cuisine === 'Basics',
    types: [
      ['veg', 'Vegetables', named(/\b(broccoli|carrots?|beans|peas|cabbage|greens|sprouts|spinach|cauliflower|parsnips?|kale|courgettes?|leeks?|asparagus|pak choi|mangetout|corn|veg\w*|squash|mushrooms?|beetroot|red cabbage)\b/)],
      ['potatoes', 'Potatoes', named(/\b(potato\w*|mash|chips|wedges|dauphinoise|hasselback|rosti|fondant)\b/)],
      ['grains', 'Rice and grains', named(/\b(rice|couscous|quinoa|bulgur|pilaf|pilau|noodles|polenta)\b/)],
      ['sauces', 'Sauces, gravy and dressings', (c) => /\b(sauce|gravy|dressing|salsa|pesto|mayo\w*|aioli|relish|chutney|custard|butter|glaze|jus|stuffing|crumble topping)\b/.test(c.name)],
      ['salads', 'Salads and slaws', named(/\b(salad|slaw)\b/)], ['bread', 'Bread and pastry', named(/\b(bread|pastry|yorkshire|dough|flatbreads?|naan|rolls?|focaccia)\b/)]
    ] },
  { key: 'seasons', label: 'Seasons and occasions', blurb: 'Christmas, Easter, BBQs, birthdays',
    match: (c) => Boolean(occasionOf(c.cuisine)),
    types: [
      ['christmas', 'Christmas', (c) => c.cuisine === 'Christmas'], ['winter', 'Winter', (c) => c.cuisine === 'Winter'], ['spring', 'Spring', (c) => c.cuisine === 'Spring'],
      ['easter', 'Easter', (c) => c.cuisine === 'Easter'], ['summer', 'Summer', (c) => c.cuisine === 'Summer'], ['bbq', 'BBQ', (c) => c.cuisine === 'BBQ'],
      ['outdoor', 'Outdoor cooking', (c) => c.cuisine === 'Outdoor cooking'], ['autumn', 'Autumn', (c) => c.cuisine === 'Autumn'],
      ['halloween', 'Halloween', (c) => c.cuisine === 'Halloween'], ['birthday', 'Birthdays', (c) => c.cuisine === 'Birthday']
    ] }
].map((b) => ({ ...b, types: b.types.map(([key, label, match]) => ({ key, label, match })) })));

const COLLECTION_TO = { cakes: ['baking', 'cakes'], truffles: ['baking', 'truffles'], flapjacks: ['baking', 'flapjacks'],
  'festive-nibbles': ['baking', 'festive'], 'protein-bars': ['baking', 'protein-bars'], 'savoury-nibbles': ['baking', 'savoury'],
  'grazing-boards': ['baking', 'boards'], 'healthy-main': ['dinner', 'healthy'], 'healthy-lunch': ['lunch', 'healthy'],
  'healthy-breakfast': ['breakfast', 'healthy'], 'healthy-snack': ['snack', 'healthy'], 'lunch-boxes': ['lunch', 'boxes'],
  'bag-proof': ['lunch', 'boxes'], 'before-sport': ['snack', 'before-sport'], 'after-sport': ['snack', 'after-sport'] };

/** An old #/library?collection= link, as a branch and type. */
export function branchForCollection(value) {
  return COLLECTION_TO[value] || null;
}

/**
 * What a recipe is, read once, for every branch and type.
 * @param {object} r library recipe
 * @param {{ tag?: object, methods?: string[], inCollection?: (tag, value) => boolean, collections?: string[] }} o
 */
export function describe(r, { tag = null, methods = [], collections = [] } = {}) {
  const t = tag || {};
  return {
    slot: r.default_slot || '', course: courseOf(r), side: r.side === true, part: Boolean(r.part_of),
    cuisine: String(r.cuisine || ''), budget: r.budget_tier || '', name: name(r), ings: text(r), methods,
    minutes: (Number(t.prep) || 0) + (Number(t.cook) || 0) || Number(r.prep_minutes || 0) + Number(r.cook_minutes || 0),
    collections: new Set(collections)
  };
}

export function branchOf(key) { return BRANCHES.find((b) => b.key === key) || null; }
export function typeOf(branch, key) { return (branch && branch.types.find((t) => t.key === key)) || null; }

/** True when the described recipe belongs to the branch (and the type, if given). */
export function inBranch(c, branchKey, typeKey = '') {
  const b = branchOf(branchKey);
  if (!b || !b.match(c)) return false;
  const t = typeOf(b, typeKey);
  return t ? Boolean(t.match(c)) : true;
}
