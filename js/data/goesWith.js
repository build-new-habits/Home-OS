// js/data/goesWith.js — 12 Dec 2026 v2
// v2: soups and bowls get bread or salad; one-pot dishes a salad (quick-use trace).
// v1: sides that go with a main, offered on the plate (persona trace J2.sides).
//
// Graeme, 11 Dec 2026: "the issue of not having side options for a main
// meal". A main on its own (Baked salmon fillets) left the plate asking
// nothing, and you had to think of the sides and type them.
//
// Rules, not AI (overview: planning is heuristics). Read off what the main
// already is: its cuisine, its name and its ingredients. A main that brings
// its own carb (pasta, rice, potatoes, noodles, bread, pastry) gets
// vegetables and salad only. Every suggestion is a real library recipe
// (mostly the basics: Boiled new potatoes, Steamed broccoli), so it plans,
// shops and cooks like anything else.
//
// Pure. No network, no DOM.

const ASIAN = /\b(chinese|thai|japanese|korean|vietnamese|malaysian|indonesian|filipino|asian)\b/i;
const INDIAN = /\b(indian|anglo-indian|sri lankan|bangladeshi|pakistani|nepali)\b/i;
const MEXICAN = /\b(mexican|tex-mex|latin|caribbean)\b/i;

const HAS_CARB = /\b(pasta|spaghetti|penne|linguine|tagliatelle|lasagne|macaroni|gnocchi|orzo|rice|risotto|paella|biryani|pilaf|pilau|noodles?|ramen|udon|potato(es)?|chips|mash|hash|couscous|bulgur|quinoa|bread|toast|wraps?|tortillas?|burritos?|tacos?|quesadillas?|pittas?|naan|flatbread|pizza|pie|pastry|pasties?|sandwich|burger buns?|baps?|dumplings?|polenta|barley)\b/i;
const ROAST = /\b(roast|roasted (chicken|beef|lamb|pork|turkey)|sunday)\b/i;
const CURRY = /\b(curry|dal|dhal|masala|korma|tikka|jalfrezi|bhuna|madras|vindaloo|saag|balti|rogan)\b/i;
const STIR_FRY = /\b(stir[- ]fry|stir[- ]fried|teriyaki|katsu|sweet and sour|black bean|kung pao|satay)\b/i;
const STEW = /\b(stew|casserole|bourguignon|hotpot|goulash|sausages?|bangers|meatballs|faggots|liver)\b/i;
const GRILL = /\b(steak|burgers?|chops?|kebabs?|bbq|barbecue|grilled|ribs|wings)\b/i;
const FISH = /\b(salmon|cod|haddock|hake|trout|bass|mackerel|plaice|sole|bream|halibut|monkfish|pollock|fish|prawns?|scallops?|tuna)\b/i;
const CHICKEN = /\b(chicken|turkey|duck)\b/i;
const BOWL = /\b(soup|laksa|ramen|pho|chowder|broth|bisque|gazpacho)\b/i;
const ONE_POT = /\b(risotto|paella|biryani|kedgeree|jambalaya|pilaf|pilau|fried rice|pad thai|lasagne|moussaka|cottage pie|shepherd'?s pie|fish pie)\b/i;

/** The sides, by role. Each list is in order of how likely it is wanted. */
const SIDES = {
  roast: ['basic-roast-potatoes', 'basic-roast-carrots', 'basic-steamed-spring-greens', 'basic-gravy-granules', 'basic-frozen-yorkshire-puddings', 'basic-roast-parsnips'],
  curry: ['basic-boiled-basmati-rice', 'basic-pan-spinach', 'basic-roast-cauliflower'],
  asian: ['basic-jasmine-rice', 'basic-egg-noodles', 'basic-pan-pak-choi', 'basic-pan-mangetout'],
  mexican: ['basic-boiled-basmati-rice', 'bday-rainbow-slaw', 'basic-boiled-corn-on-the-cob', 'bday-green-salad'],
  stew: ['basic-mashed-potatoes', 'basic-steamed-peas', 'basic-steamed-green-beans', 'basic-steamed-cabbage'],
  grill: ['basic-oven-chips-homemade', 'bday-green-salad', 'basic-pan-mushrooms', 'basic-roast-corn-on-the-cob'],
  fish: ['basic-boiled-new-potatoes', 'basic-steamed-green-beans', 'basic-steamed-broccoli', 'bday-green-salad', 'basic-crushed-new-potatoes'],
  chicken: ['basic-boiled-new-potatoes', 'basic-steamed-broccoli', 'basic-boiled-basmati-rice', 'basic-roast-carrots', 'bday-green-salad'],
  everyday: ['basic-boiled-new-potatoes', 'basic-steamed-broccoli', 'bday-green-salad', 'basic-boiled-basmati-rice', 'basic-steamed-carrots']
};

/** Every side this file offers, so a plate knows it is a side, not a main. */
export const SIDE_SLUGS = new Set([...Object.values(SIDES).flat(), 'basic-frozen-garlic-bread', 'bday-green-salad', 'bday-rainbow-slaw']);

/** Carbs, so a main that brings its own can drop them. */
const CARB_SLUGS = new Set([
  'basic-roast-potatoes', 'basic-boiled-basmati-rice', 'basic-jasmine-rice', 'basic-egg-noodles', 'basic-mashed-potatoes',
  'basic-oven-chips-homemade', 'basic-boiled-new-potatoes', 'basic-crushed-new-potatoes', 'basic-frozen-yorkshire-puddings'
]);
/** Vegetables and salads that suit almost anything, to fill a carb-heavy main's list. */
const GREENS = ['bday-green-salad', 'basic-steamed-broccoli', 'basic-steamed-green-beans', 'basic-pan-spinach', 'basic-steamed-peas'];

function textOf(main) {
  const ings = (main && main.ingredients) || [];
  return ings.map((i) => `${i.ref || ''} ${i.name || ''}`).join(' ').replace(/[-_]/g, ' ');
}

/** What kind of main this is: one of the keys of SIDES. Pure. */
export function mainKind(main) {
  if (!main) return 'everyday';
  const name = String(main.name || '');
  const cuisine = String(main.cuisine || '');
  const ings = textOf(main);
  if (ROAST.test(name)) return 'roast';
  if (INDIAN.test(cuisine) || CURRY.test(name)) return 'curry';
  if (ASIAN.test(cuisine) || STIR_FRY.test(name)) return 'asian';
  if (MEXICAN.test(cuisine) || /\b(fajitas?|chilli|chili|enchiladas?)\b/i.test(name)) return 'mexican';
  if (STEW.test(name)) return 'stew';
  if (GRILL.test(name)) return 'grill';
  if (FISH.test(name) || (FISH.test(ings) && !CHICKEN.test(name))) return 'fish';
  if (CHICKEN.test(name) || CHICKEN.test(ings)) return 'chicken';
  return 'everyday';
}

/** True when the main already brings a carb: rice, pasta, potatoes, bread. Pure. */
export function bringsCarb(main) {
  if (!main) return false;
  const name = String(main.name || '');
  if (HAS_CARB.test(name)) return true;
  // Ingredients, but only the substantial ones: breadcrumbs, flour, rice
  // vinegar and potato starch are not a carb on the plate.
  const ings = textOf(main).replace(/\b(rice (vinegar|wine|paper|flour)|potato (starch|flour)|bread ?crumbs?|panko)\b/gi, ' ');
  return CARB_INGREDIENT.test(ings);
}
const CARB_INGREDIENT = /\b(pasta|spaghetti|penne|linguine|tagliatelle|fettuccine|lasagne|macaroni|rigatoni|orzo|gnocchi|rice|noodles?|potato(es)?|couscous|tortillas?|wraps?)\b/i;

/**
 * Sides for a main, as library recipes, best first.
 * @param {object} main        a library recipe (name, cuisine, ingredients) or { name }
 * @param {Map<string, object>} bySlug  the library by slug
 * @param {{ already?: string[], max?: number }} [o]  names already on the plate are left out
 * @returns {object[]} library recipes
 */
export function sidesFor(main, bySlug, { already = [], max = 4 } = {}) {
  if (!main || !bySlug) return [];
  const kind = mainKind(main);
  const carb = kind !== 'roast' && bringsCarb(main);
  let slugs = SIDES[kind] || SIDES.everyday;
  if (carb) slugs = [...slugs.filter((s) => !CARB_SLUGS.has(s)), ...GREENS];
  // v2 (quick-use trace): a bowl is a meal. A laksa or a soup gets bread or
  // a salad at most, a risotto or a kedgeree a salad, not green beans.
  const name = String(main.name || '');
  if (/\b(laksa|ramen|pho)\b/i.test(name)) return []; // complete as it is
  if (BOWL.test(name)) slugs = ['basic-frozen-garlic-bread', 'bday-green-salad'];
  else if (ONE_POT.test(name)) slugs = ['bday-green-salad', 'basic-steamed-green-beans'];
  const have = new Set(already.map((n) => String(n || '').trim().toLowerCase()).filter(Boolean));
  const out = [];
  const seen = new Set();
  for (const slug of slugs) {
    if (seen.has(slug)) continue;
    seen.add(slug);
    const r = bySlug.get(slug);
    if (!r || r.slug === main.slug) continue;
    if (have.has(String(r.name).toLowerCase())) continue;
    // "New potatoes" typed already covers "Boiled new potatoes".
    if ([...have].some((h) => h.length > 3 && String(r.name).toLowerCase().includes(h))) continue;
    // Broccoli is not a side to Beef and broccoli stir-fry.
    const key = String(r.name).toLowerCase().split(/\s+/).pop().replace(/e?s$/, '');
    if (key.length > 3 && String(main.name || '').toLowerCase().includes(key)) continue;
    out.push(r);
    if (out.length >= max) break;
  }
  return out;
}
