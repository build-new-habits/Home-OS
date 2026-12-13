// js/data/goesWith.js — 13 Dec 2026 v3
// v3 (recipe page, 13 Dec 2026): run across all 1,229 mains, the rules gave
//     roast potatoes and gravy to a roast beetroot salad, rice to a sandwich,
//     slaw and corn to a chilli prawn linguine, garlic bread to tom yum, and
//     read lamb, pork and duck as chicken (from chicken stock). Now:
//     - a meal that is complete as it is (a main salad, a sandwich or wrap,
//       a noodle soup, a bowl) gets nothing;
//     - "roast" means a roast joint or bird, not roast vegetables;
//     - new kinds: Italian (pasta, pizza, risotto), Middle Eastern and
//       Greek, shellfish (mussels get chips and bread), and meat (lamb, pork,
//       beef, game) apart from chicken; stock is never the protein;
//     - a side suits the dish's diet: a vegan dish gets vegan sides (Crushed
//       new potatoes, not Boiled with butter), gluten free and dairy free too;
//     - "chilli" is Mexican only as the dish (bean chilli), not as a flavour.
//     Each list leads with a carb, then vegetables, so the recipe page can
//     tick one of each (carbFirst, isCarbSide).
// v2: soups and bowls get bread or salad; one-pot dishes a salad (quick-use trace).
// v1: sides that go with a main, offered on the plate (persona trace J2.sides).
//
// Graeme, 11 Dec 2026: "the issue of not having side options for a main
// meal". Rules, not AI (overview: planning is heuristics). Read off what the
// main already is: its cuisine, its name and its ingredients. A main that
// brings its own carb (pasta, rice, potatoes, noodles, bread, pastry) gets
// vegetables and salad only. Every suggestion is a real library recipe
// (mostly the basics), so it plans, shops and cooks like anything else.
// Tested across the whole library by Tests/goesWithDrinks.mjs.
//
// Pure. No network, no DOM.

const ASIAN = /\b(chinese|thai|japanese|korean|vietnamese|malaysian|indonesian|filipino|asian|singapore)\b/i;
const INDIAN = /\b(indian|anglo-indian|sri lankan|bangladeshi|pakistani|nepali)\b/i;
const MEXICAN = /\b(mexican|tex-mex|latin|caribbean|brazilian|peruvian)\b/i;
const MIDDLE = /\b(middle eastern|lebanese|turkish|persian|moroccan|north african|greek|cypriot|israeli|syrian)\b/i;
const ITALIAN_CUISINE = /\bitalian\b/i;

const HAS_CARB = /\b(pasta|spaghetti|penne|linguine|tagliatelle|fettuccine|pappardelle|rigatoni|fusilli|farfalle|conchiglie|ravioli|tortellini|lasagne|macaroni|mac and cheese|gnocchi|orzo|cacio e pepe|rice|risotto|paella|biryani|pilaf|pilau|noodles?|ramen|udon|soba|potato(es)?|chips|mash|hash|rosti|r(ö|o)sti|dauphinoise|gratin|couscous|bulgur|freekeh|quinoa|bread|toast|wraps?|tortillas?|burritos?|tacos?|quesadillas?|pittas?|naan|flatbreads?|pizzas?|calzone|pies?|pastry|pasties|pasty|sandwich(es)?|burger buns?|baps?|buns|rolls?|dumplings?|polenta|barley|galettes?|tarts?|tatin|tartlets?|wellington|filo|quiche|strudel|crumble|cobbler|bake|baked potatoes?|jacket|frittata|tortilla|gyoza|bao|pancakes?|crêpes?|crepes?|yorkshire|toad in the hole|stuffed (peppers|marrow))\b/i;
const ROAST = /\b(roast|roasted|pot[- ]roast|slow[- ]roast) (chicken|beef|lamb|pork|turkey|duck|goose|gammon|ham|venison|pheasant|guinea fowl|poussin|leg|shoulder|loin|rib|topside|sirloin|belly|crown|joint|rack|saddle|silverside|brisket|rolled)\b|\b(sunday roast|roast dinner|nut roast|porchetta|turkey crown)\b|^roast (chicken|beef|lamb|pork|turkey|duck|gammon)/i;
const CURRY = /\b(curry|curried|dal|dhal|masala|korma|tikka|jalfrezi|bhuna|madras|vindaloo|saag|palak|balti|rogan|dopiaza|pasanda|dhansak|keema|makhani|butter chicken|tandoori)\b/i;
const STIR_FRY = /\b(stir[- ]fry|stir[- ]fried|teriyaki|katsu|sweet and sour|black bean sauce|kung pao|satay|five[- ]spice|char siu|hoisin|bulgogi|chow mein|egg fried rice|sticky (pork|chicken|beef|tofu))\b/i;
const STEW = /\b(stew|casserole|bourguignon|hotpot|goulash|sausages?|bangers|meatballs|faggots|liver|cassoulet|stifado|daube|braise|braised|ragout)\b/i;
const GRILL = /\b(steaks?|burgers?|kebabs?|skewers?|bbq|barbecue|barbecued|grilled|chargrilled|ribs|wings|souvlaki|yakitori|hot dogs?)\b/i;
const FISH = /\b(salmon|cod|haddock|hake|trout|bass|mackerel|plaice|sole|bream|halibut|monkfish|pollock|fish|tuna|sardines?|snapper|coley|basa|tilapia|whiting|turbot|skate|kipper)\b/i;
const SHELLFISH = /\b(mussels|clams|moules|cockles)\b/i;
const PRAWNS = /\b(prawns?|shrimps?|scallops?|crab|lobster|squid|calamari|langoustines?|seafood)\b/i;
const CHICKEN = /\b(chicken|turkey|poussin)\b/i;
const MEAT = /\b(lamb|mutton|goat|pork|beef|steak|duck|goose|venison|pheasant|partridge|rabbit|gammon|ham|veal|oxtail|brisket|chorizo|bacon|pancetta|mince|blt|sausages?)\b/i;
const MEXICAN_NAME = /\b(fajitas?|enchiladas?|chilli con carne|chili con carne|chilli non carne|chilli sin carne|nachos|tacos?|burritos?|quesadillas?|tostadas?|carnitas|jerk|jollof|rice and peas)\b|(^|\b(bean|veggie|vegetable|beef|turkey|pumpkin|squash|lentil|black bean|sweet potato|smoky|five[- ]bean|three[- ]bean|chicken|pork|quorn|mixed bean)\s)chill?i(\s(con|non|sin) carne)?$/i;
const MIDDLE_NAME = /\b(tagine|shawarma|harissa|za'?atar|sumac|falafel|kofta|koftas|kleftiko|moussaka|souvlaki|gyros?|stifado|baharat|ras el hanout|shakshuka|chermoula|mezze|dukkah|moroccan|lebanese|turkish|persian|greek)\b/i;
const ITALIAN_NAME = /\b(pasta|spaghetti|penne|linguine|tagliatelle|fettuccine|pappardelle|rigatoni|fusilli|farfalle|conchiglie|ravioli|tortellini|lasagne|gnocchi|orzo|risotto|cacio e pepe|carbonara|bolognese|ragu|ragù|arrabbiata|puttanesca|pizzas?|calzone|parmigiana|cacciatore|osso buco|saltimbocca|piccata|polenta)\b/i;
const PIZZA = /\b(pizzas?|calzone)\b/i;

// Complete as it is: nothing on the side.
const COMPLETE = /\b(laksa|ramen|pho|udon soup|noodle soup|tom yum|tom kha|miso soup|wonton soup|bibimbap|poke|buddha bowl|grain bowl|rice bowl|bento|sandwich(es)?|toastie|toasted sandwich|wraps?|burritos?|baguettes?|paninis?|bagels?|pittas? (pocket|filled|stuffed)|stuffed pittas?|sub|hoagie|sushi|onigiri|jars?|lunch ?box|ploughman'?s|club|blt|banh mi|quesadillas?|crumpets?|on toast|beans on toast|bowl)\b|\b(salad|salads|slaw|tabbouleh|fattoush|panzanella|niçoise|nicoise|caesar)\s*$|\bsalad (with|of|and|bowl|jar|cups?|wraps?)\b/i;
const HANDHELD = /\b(pasty|pasties|sausage rolls?|(steak|sausage|chicken|cheese and onion) bake|scotch eggs?|empanadas?|samosas?|bhajis?|pork pie|pie slice|quiche slice|frittata slice|frittata squares?|traybake slice|muffins?)\b/i;
const JACKET = /\b(jacket|baked) (potato|potatoes|sweet potato|sweet potatoes)\b/i;
const ASIAN_CURRY = /\b(thai|green curry|red curry|yellow curry|massaman|panang|penang|katsu|japanese curry|rendang|laksa)\b/i;
const CHIPPY = /\b(fish and chips|fish & chips|fish fingers|scampi|battered (cod|haddock|fish)|fish goujons|chippy)\b/i;
const BOWL = /\b(soup|chowder|broth|bisque|gazpacho|minestrone|ribollita|cullen skink)\b/i;
const ONE_POT = /\b(risotto|paella|biryani|kedgeree|jambalaya|pilaf|pilau|fried rice|pad thai|lasagne|moussaka|cottage pie|shepherd'?s pie|fish pie|nasi goreng|mee goreng|gumbo|congee|orzotto|pastitsio|cassoulet|hotpot)\b/i;

/** The sides, by role. Each list leads with its carb (if any), then the vegetables, in order of how likely it is wanted. */
const SIDES = {
  roast: ['basic-roast-potatoes', 'basic-roast-carrots', 'basic-steamed-spring-greens', 'basic-gravy-granules', 'basic-frozen-yorkshire-puddings', 'basic-roast-parsnips'],
  curry: ['basic-boiled-basmati-rice', 'basic-pan-spinach', 'basic-roast-cauliflower', 'basic-steamed-green-beans'],
  asian: ['basic-jasmine-rice', 'basic-pan-pak-choi', 'basic-pan-mangetout', 'basic-egg-noodles', 'basic-pan-broccoli'],
  mexican: ['basic-boiled-basmati-rice', 'bday-rainbow-slaw', 'basic-boiled-corn-on-the-cob', 'bday-green-salad'],
  middle: ['basic-couscous', 'bday-green-salad', 'basic-roast-peppers', 'basic-roast-aubergine', 'basic-bulgur-wheat'],
  italian: ['bday-green-salad', 'basic-frozen-garlic-bread', 'basic-steamed-green-beans', 'basic-pan-courgettes'],
  pizza: ['bday-green-salad', 'bday-rainbow-slaw', 'basic-potato-wedges'],
  stew: ['basic-mashed-potatoes', 'basic-steamed-peas', 'basic-steamed-green-beans', 'basic-steamed-cabbage', 'basic-roast-carrots'],
  grill: ['basic-oven-chips-homemade', 'bday-green-salad', 'basic-roast-corn-on-the-cob', 'basic-pan-mushrooms', 'bday-rainbow-slaw'],
  shellfish: ['basic-oven-chips-homemade', 'basic-frozen-garlic-bread', 'bday-green-salad'],
  fish: ['basic-boiled-new-potatoes', 'basic-steamed-green-beans', 'basic-steamed-broccoli', 'bday-green-salad', 'basic-steamed-asparagus'],
  chicken: ['basic-boiled-new-potatoes', 'basic-steamed-broccoli', 'basic-roast-carrots', 'bday-green-salad', 'basic-steamed-green-beans'],
  meat: ['basic-mashed-potatoes', 'basic-steamed-green-beans', 'basic-roast-carrots', 'basic-steamed-spring-greens', 'basic-boiled-new-potatoes'],
  soup: ['basic-frozen-garlic-bread', 'bday-green-salad'],
  onePot: ['bday-green-salad', 'basic-steamed-green-beans'],
  handheld: ['bday-green-salad', 'bday-rainbow-slaw', 'basic-baked-beans'],
  chippy: ['basic-steamed-peas', 'bday-rainbow-slaw', 'bday-green-salad', 'basic-oven-chips-homemade'],
  everyday: ['basic-boiled-new-potatoes', 'basic-steamed-broccoli', 'bday-green-salad', 'basic-steamed-carrots', 'basic-steamed-green-beans']
};

/** A side that can't be had on a diet, and the one that can. */
const SWAP = {
  'basic-boiled-new-potatoes': 'basic-crushed-new-potatoes',
  'basic-mashed-potatoes': 'basic-boiled-potatoes',
  'basic-pan-spinach': 'basic-microwave-spinach',
  'basic-pan-mushrooms': 'basic-roast-mushrooms',
  'basic-egg-noodles': 'basic-rice-noodles',
  'basic-couscous': 'basic-quinoa',
  'basic-bulgur-wheat': 'basic-quinoa',
  'basic-potato-wedges': 'basic-sweet-potato-wedges'
};

/** Every side this file offers, so a plate knows it is a side, not a main. */
export const SIDE_SLUGS = new Set([...Object.values(SIDES).flat(), ...Object.values(SWAP)]);

/** Carbs, so a main that brings its own can drop them. */
const CARB_SLUGS = new Set([
  'basic-roast-potatoes', 'basic-boiled-basmati-rice', 'basic-jasmine-rice', 'basic-egg-noodles', 'basic-rice-noodles', 'basic-mashed-potatoes',
  'basic-oven-chips-homemade', 'basic-boiled-new-potatoes', 'basic-crushed-new-potatoes', 'basic-boiled-potatoes', 'basic-frozen-yorkshire-puddings',
  'basic-couscous', 'basic-bulgur-wheat', 'basic-quinoa', 'basic-potato-wedges', 'basic-sweet-potato-wedges', 'basic-frozen-garlic-bread'
]);
/** True for a carb side: rice, potatoes, noodles, bread. Pure. */
export function isCarbSide(slug) { return CARB_SLUGS.has(slug); }

/** Vegetables and salads that suit almost anything, to fill a carb-heavy main's list. */
const GREENS = ['bday-green-salad', 'basic-steamed-broccoli', 'basic-steamed-green-beans', 'basic-steamed-peas', 'basic-pan-spinach'];

function textOf(main) {
  const ings = (main && main.ingredients) || [];
  return ings.map((i) => `${i.ref || ''} ${i.name || ''}`).join(' ').replace(/[-_]/g, ' ')
    // Seasoning, not what the dish is: chicken stock in a lamb shank, fish
    // sauce in a Thai salad.
    .replace(/\b(chicken|beef|fish|vegetable|lamb|pork|turkey|ham|duck) (stock|bouillon|gravy|fat|dripping|sauce|stock cubes?|stock pots?)\b|\b(fish sauce|oyster sauce|anchov(y|ies)|worcestershire|shrimp paste)\b/gi, ' ');
}

/** What kind of main this is: one of the keys of SIDES, or 'complete'. Pure. */
export function mainKind(main) {
  if (!main) return 'everyday';
  const name = String(main.name || '');
  const cuisine = String(main.cuisine || '');
  const ings = textOf(main);
  if (COMPLETE.test(name)) return 'complete';
  if (HANDHELD.test(name)) return 'handheld';
  if (JACKET.test(name)) return 'handheld';
  if (ROAST.test(name)) return 'roast';
  if (INDIAN.test(cuisine)) return 'curry';
  // A Thai green curry or a katsu curry wants jasmine rice and pak choi.
  if (ASIAN.test(cuisine) || STIR_FRY.test(name) || ASIAN_CURRY.test(name)) return BOWL.test(name) ? 'complete' : 'asian';
  if (CURRY.test(name)) return 'curry';
  if (BOWL.test(name)) return 'soup';
  if (CHIPPY.test(name)) return 'chippy';
  if (MEXICAN.test(cuisine) || MEXICAN_NAME.test(name)) return 'mexican';
  if (PIZZA.test(name)) return 'pizza';
  if (ONE_POT.test(name)) return 'onePot';
  if (ITALIAN_NAME.test(name)) return 'italian';
  if (MIDDLE.test(cuisine) || MIDDLE_NAME.test(name)) return 'middle';
  if (STEW.test(name)) return 'stew';
  if (GRILL.test(name)) return 'grill';
  if (SHELLFISH.test(name)) return 'shellfish';
  if (FISH.test(name) || PRAWNS.test(name)) return 'fish';
  if (CHICKEN.test(name)) return 'chicken';
  if (MEAT.test(name)) return 'meat';
  if (ITALIAN_CUISINE.test(cuisine)) return 'italian';
  // Nothing in the name: the ingredients, the vegetarian tags first.
  const tags = main.dietary_tags || [];
  if (tags.includes('vegetarian') || tags.includes('vegan')) return 'everyday';
  if (FISH.test(ings) || PRAWNS.test(ings)) return 'fish';
  if (CHICKEN.test(ings)) return 'chicken';
  if (MEAT.test(ings)) return 'meat';
  return 'everyday';
}

/** True when the main already brings a carb: rice, pasta, potatoes, bread. Pure. */
export function bringsCarb(main) {
  if (!main) return false;
  const name = String(main.name || '');
  if (HAS_CARB.test(name)) return true;
  // Ingredients, but only the substantial ones: breadcrumbs, flour, rice
  // vinegar and potato starch are not a carb on the plate.
  const ings = textOf(main).replace(/\b(rice (vinegar|wine|paper|flour)|potato (starch|flour)|bread ?crumbs?|panko|noodle stock)\b/gi, ' ');
  return CARB_INGREDIENT.test(ings);
}
const CARB_INGREDIENT = /\b(pasta|spaghetti|penne|linguine|tagliatelle|fettuccine|lasagne|macaroni|rigatoni|orzo|gnocchi|rice|noodles?|potato(es)?|couscous|tortillas?|wraps?|pittas?|naan|flatbreads?|bread|baguette|sourdough|ciabatta|puff pastry|shortcrust|filo)\b/i;

/** The diet tags a side must carry for this main. Pure. */
export function dietOf(main) {
  const tags = new Set((main && main.dietary_tags) || []);
  if (main && main.diet === 'vegan') { tags.add('vegan'); tags.add('vegetarian'); tags.add('dairy_free'); }
  if (main && main.diet === 'vegetarian') tags.add('vegetarian');
  return ['vegan', 'vegetarian', 'gluten_free', 'dairy_free'].filter((t) => tags.has(t));
}

function suits(side, needs) {
  const has = new Set(side.dietary_tags || []);
  return needs.every((t) => has.has(t));
}

/**
 * Sides for a main, as library recipes, carb first.
 * @param {object} main        a library recipe (name, cuisine, ingredients, dietary_tags, diet) or { name }
 * @param {Map<string, object>} bySlug  the library by slug
 * @param {{ already?: string[], max?: number }} [o]  names already on the plate are left out
 * @returns {object[]} library recipes
 */
export function sidesFor(main, bySlug, { already = [], max = 4 } = {}) {
  if (!main || !bySlug) return [];
  const kind = mainKind(main);
  if (kind === 'complete') return [];
  const carb = kind !== 'roast' && bringsCarb(main);
  let slugs = SIDES[kind] || SIDES.everyday;
  // Bread still goes with a soup or a pasta that has potato or pasta in it.
  const keepsBread = (s) => s === 'basic-frozen-garlic-bread' && (kind === 'italian' || kind === 'soup');
  if (carb) slugs = [...slugs.filter((s) => !CARB_SLUGS.has(s) || keepsBread(s)), ...(kind === 'soup' ? [] : GREENS)];
  const needs = dietOf(main);
  const name = String(main.name || '').toLowerCase();
  const have = new Set(already.map((n) => String(n || '').trim().toLowerCase()).filter(Boolean));
  const out = [];
  const seen = new Set();
  for (let slug of slugs) {
    let r = bySlug.get(slug);
    // A side the diet rules out: its swap, if that suits; otherwise skip.
    if (r && needs.length && !suits(r, needs)) {
      const alt = SWAP[slug] && bySlug.get(SWAP[slug]);
      if (alt && suits(alt, needs)) { slug = alt.slug; r = alt; } else continue;
    }
    if (!r || seen.has(slug) || r.slug === main.slug) continue;
    seen.add(slug);
    const sideName = String(r.name).toLowerCase();
    if (have.has(sideName)) continue;
    // "New potatoes" typed already covers "Boiled new potatoes".
    if ([...have].some((h) => h.length > 3 && sideName.includes(h))) continue;
    // Broccoli is not a side to Beef and broccoli stir-fry; nor spinach to saag.
    const key = sideName.split(/\s+/).pop().replace(/e?s$/, '');
    if (key.length > 3 && name.includes(key)) continue;
    if (key === 'spinach' && /\b(saag|palak|spanakopita|florentine)\b/.test(name)) continue;
    if (/rice$/.test(sideName) && /\brice\b/.test(name)) continue;
    if (/salad$/.test(sideName) && /\bsalad\b/.test(name)) continue;
    out.push(r);
    if (out.length >= max) break;
  }
  return out;
}

/**
 * Which sides to tick to start with: the first carb and the first other
 * side, so one tap plans a whole meal and the rest are a tap away. Pure.
 * @param {object[]} sides  from sidesFor
 * @param {object} [main]   the dish, so its own carb counts
 * @returns {Set<string>} slugs
 */
export function startingSides(sides = [], main = null) {
  const on = new Set();
  // A dish with its own potatoes, pasta or rice: offer the garlic bread or
  // the Yorkshires, but don't tick them.
  const carb = main && bringsCarb(main) ? null : sides.find((s) => isCarbSide(s.slug));
  const veg = sides.find((s) => !isCarbSide(s.slug));
  if (carb) on.add(carb.slug);
  if (veg) on.add(veg.slug);
  return on;
}
