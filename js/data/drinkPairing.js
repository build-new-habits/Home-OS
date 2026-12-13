// js/data/drinkPairing.js — 13 Dec 2026 v1
// v1: a soft drink and a drink with alcohol for any main, by rules.
//
// Graeme, 13 Dec 2026, on Grilled sea bass with chilli and lime: "Where's my
// recommended sides to go with this? Or drinks pairing? It's just the main."
// Pairings were only on the ready-made menus (280 hand-written). Writing
// one for each of about 1,000 mains by hand is slow, so: rules, tested
// across the whole library (Tests/goesWithDrinks.mjs).
//
// ---- How a drink is chosen ----
// 1. A dish served in a ready-made menu keeps the pairing written for it.
// 2. Otherwise read the dish: its cuisine (or what its name and ingredients
//    say it is), its main protein, chilli heat, cream or cheese, tomato,
//    and how it is cooked. The first rule that fits gives the drink.
// Wines are named by style or region, never a brand (as the menus are).
// A soft drink is a library recipe where there is a good one, so it opens
// and shops like anything else; otherwise words ("Sparkling apple juice").
// A vegan dish's soft drink is vegan, and its wine says to check the label.
//
// Pure. No network, no DOM.

// ---- Reading the dish -------------------------------------------------------

const C = {
  indian: /\b(indian|anglo-indian|sri lankan|bangladeshi|pakistani|nepali)\b/i,
  sea: /\b(thai|vietnamese|malaysian|indonesian|filipino|singapore|burmese)\b/i,
  chinese: /\b(chinese|cantonese|sichuan|szechuan)\b/i,
  japanese: /\bjapanese\b/i,
  korean: /\bkorean\b/i,
  mexican: /\b(mexican|tex-mex|latin|brazilian|peruvian)\b/i,
  argentinian: /\bargentin/i,
  caribbean: /\b(caribbean|jamaican|west african|african|nigerian|ghanaian|ethiopian)\b/i,
  middle: /\b(middle eastern|lebanese|turkish|persian|moroccan|north african|israeli|syrian)\b/i,
  greek: /\b(greek|cypriot)\b/i,
  italian: /\bitalian\b/i,
  spanish: /\b(spanish|portuguese)\b/i,
  french: /\bfrench\b/i,
  american: /\b(american|southern|cajun|creole)\b/i
};

// When the cuisine is a season or an occasion ("Winter", "BBQ"), the dish
// itself says where it comes from.
// Order matters: a Thai green curry or a katsu curry is not Indian.
const NAME_CUISINE = [
  ['sea', /\b(thai|laksa|pad thai|satay|rendang|pho|banh mi|nasi|massaman|panang|tom yum|green curry|red curry|lemongrass)\b/i],
  ['korean', /\b(korean|bibimbap|bulgogi|kimchi|gochujang)\b/i],
  ['japanese', /\b(japanese|teriyaki|katsu|miso|ramen|udon|sushi|yakitori|tonkatsu|donburi|tempura)\b/i],
  ['indian', /\b(curry|curried|dal|dhal|masala|korma|tikka|jalfrezi|bhuna|madras|vindaloo|saag|balti|rogan|biryani|tandoori|pakora|bhaji|paneer|keema|dopiaza|pasanda|dhansak)\b/i],
  ['chinese', /\b(chinese|sichuan|szechuan|kung pao|sweet and sour|char siu|hoisin|chow mein|black bean sauce|egg fried rice|dim sum|five[- ]spice|crispy chilli beef|lo mein|wonton)\b/i],
  ['mexican', /\b(mexican|fajitas?|burritos?|tacos?|enchiladas?|quesadillas?|nachos|chipotle|chilli con carne|chili con carne|chilli (non|sin) carne|carnitas|mole|tostadas?)\b|(^|\b(bean|veggie|vegetable|beef|turkey|pumpkin|squash|lentil|black bean|sweet potato|smoky|five[- ]bean|three[- ]bean|chicken|pork|quorn|mixed bean)\s)chill?i$/i],
  ['caribbean', /\b(jerk|caribbean|jollof|plantain|rice and peas|curry goat|suya|peri[- ]?peri|piri[- ]?piri)\b/i],
  ['middle', /\b(tagine|shawarma|harissa|za'?atar|sumac|falafel|kofta|shakshuka|tahini|moroccan|lebanese|turkish|persian|baharat|ras el hanout|mezze|hummus)\b/i],
  ['greek', /\b(greek|moussaka|souvlaki|gyros?|spanakopita|stifado|kleftiko|feta)\b/i],
  ['spanish', /\b(spanish|paella|chorizo|patatas bravas|tapas|romesco|gazpacho|pisto|piri)\b/i],
  ['italian', /\b(italian|pasta|spaghetti|penne|linguine|tagliatelle|fettuccine|pappardelle|rigatoni|fusilli|farfalle|conchiglie|ravioli|tortellini|cacio e pepe|lasagne|risotto|ragu|ragù|bolognese|carbonara|arrabbiata|puttanesca|gnocchi|pizza|parmigiana|osso buco|saltimbocca|cacciatore|orzo|pesto|focaccia|calzone|frittata|polenta)\b/i],
  ['french', /\b(french|bourguignon|coq au vin|cassoulet|confit|provençal|provencal|dauphinoise|ratatouille|niçoise|nicoise|gratin|tartiflette|daube|bouillabaisse|moules)\b/i]
];

const P = {
  shellfish: /\b(prawns?|shrimps?|scallops?|mussels?|clams?|crab|lobster|squid|calamari|langoustines?|oysters?|seafood|cockles)\b/i,
  oily: /\b(salmon|mackerel|trout|sardines?|tuna|herring|kippers?|anchov(y|ies) fillets? on|swordfish)\b/i,
  white: /\b(cod|haddock|hake|bass|bream|plaice|sole|pollock|monkfish|halibut|basa|tilapia|whiting|coley|fish|snapper|turbot|gurnard|skate)\b/i,
  game: /\b(duck|goose|venison|pheasant|partridge|pigeon|rabbit|game|grouse|quail|guinea fowl)\b/i,
  lamb: /\b(lamb|mutton|goat)\b/i,
  beef: /\b(beef|steak|brisket|oxtail|ox cheek|short ribs?|veal|bresaola|cheeseburgers?|burgers?|meatballs|mince|cottage pie|bolognese|ragu|ragù|chilli con carne|chili con carne|bourguignon|beef stroganoff)\b/i,
  pork: /\b(pork|sausages?|bangers|bacon|ham|gammon|chorizo|pancetta|prosciutto|nduja|'nduja|black pudding|salami|pulled pork|ribs|toad in the hole|carnitas|char siu|porchetta|lardons|frankfurters?|hot dogs?|blt|full english|all-day breakfast)\b/i,
  chicken: /\b(chicken|turkey|poussin|coronation chicken)\b/i
};
// Seasoning, not the protein: fish sauce in a Thai salad, stock in a risotto.
const NOT_PROTEIN = /\b(fish sauce|oyster sauce|anchov(y|ies)|worcestershire|shrimp paste|dried shrimp|bonito|dashi|stock|bouillon|gravy|lard|suet|gelatine|bacon fat|chicken fat|beef dripping|dripping|xo sauce)\b/gi;

const SPICY = /\b(chilli|chillies|chili|chiles?|jalape(n|ñ)os?|scotch bonnet|habanero|gochujang|harissa|sriracha|cayenne|chipotle|curry paste|nduja|'nduja|peri[- ]?peri|piri[- ]?piri|jerk|sichuan|szechuan|kung pao|vindaloo|madras|jalfrezi|arrabbiata|diavola|hot sauce|sambal|chilli flakes|chili flakes|crushed chillies)\b/i;
const CREAMY = /\b(creamy|cream|carbonara|alfredo|gratin|dauphinoise|mac(aroni)? (and|&) cheese|cauliflower cheese|stroganoff|korma|pasanda|tartiflette|fondue|fish pie|chowder|béchamel|bechamel|cheese sauce|four cheese|quattro formaggi|tikka masala|butter chicken)\b/i;
const CREAM_INGREDIENT = /\b(double cream|single cream|whipping cream|crème fraîche|creme fraiche|mascarpone|cream cheese)\b/i;
const CHEESY = /\b(cheese|cheesy|halloumi|paneer|feta|goats'? cheese|ricotta|mozzarella|parmesan|parmigiano|gruy(e|è)re|cheddar|stilton|camembert|brie|taleggio|gorgonzola|burrata|comt(e|é)|raclette)\b/i;
const TOMATO = /\b(tomato|tomatoes|ragu|ragù|bolognese|arrabbiata|marinara|puttanesca|napoletana|pomodoro|chilli con carne|chili con carne|shakshuka|parmigiana|pizza|cacciatore|amatriciana|ratatouille|caponata|lasagne)\b/i;
const MUSHROOM = /\b(mushrooms?|porcini|chestnut mushrooms|wild mushroom|truffle)\b/i;
const GRILL = /\b(grilled|griddled|barbecue|barbecued|bbq|chargrilled|char-grilled|kebabs?|skewers?|steak|burgers?|ribs|souvlaki|yakitori|cheeseburgers?|smash)\b/i;
const ROAST = /\b(roast|roasted|sunday|porchetta|crown)\b/i;
const SLOW = /\b(stew|casserole|braise|braised|hotpot|bourguignon|daube|stifado|slow[- ]cooked|slow[- ]roast|cassoulet|tagine|goulash|pot roast|ragu|ragù|osso buco|confit|shin|cheek|oxtail|short rib)\b/i;
const PUB = /\b(pies?|pasty|pasties|sausage and mash|bangers|toad in the hole|fish and chips|scampi|ploughman|scotch eggs?|hotpot|cottage pie|shepherd'?s pie|steak and ale|steak and kidney|faggots|pork pie|sausage roll|bubble and squeak|corned beef hash)\b/i;
const FRIED = /\b(battered|fried|fritters?|katsu|schnitzel|tempura|goujons|scampi|fish and chips|fish fingers|popcorn|nuggets|southern fried|crispy)\b/i;
const SMOKED = /\b(smoked|hot-smoked|kipper)\b/i;
const LIGHT = /\b(salad|poke|ceviche|carpaccio|tartare|crudo|summer|spring|niçoise|nicoise|panzanella|tabbouleh|slaw)\b/i;
const PIZZA = /\b(pizza|calzone|flatbread)\b/i;
const EGG = /\b(frittata|omelette|omelet|tortilla española|quiche|eggs? benedict|shakshuka|egg curry|huevos)\b/i;
const PULSE = /\b(chickpeas?|lentils?|beans?|dal|dhal|falafel|hummus)\b/i;
const IN_RED_WINE = /\b(red wine|bourguignon|coq au vin|daube|stifado)\b/i;

function ingredientText(r) {
  return ((r && r.ingredients) || []).map((i) => `${i.name || ''} ${String(i.ref || '').replace(/[-_]/g, ' ')}`).join(' ; ');
}

function cuisineOf(r) {
  const cuisine = String((r && r.cuisine) || '');
  for (const [k, re] of Object.entries(C)) if (re.test(cuisine)) return k;
  const name = String((r && r.name) || '');
  for (const [k, re] of NAME_CUISINE) if (re.test(name)) return k;
  // Ingredients last, and only the telling ones.
  const ings = ingredientText(r);
  if (/\b(garam masala|curry leaves|fenugreek|asafoetida|ghee)\b/i.test(ings)) return 'indian';
  if (/\b(lemongrass|galangal|kaffir|lime leaves?|fish sauce|thai)\b/i.test(ings)) return 'sea';
  if (/\b(gochujang|kimchi|gochugaru)\b/i.test(ings)) return 'korean';
  if (/\b(miso|mirin|sake|dashi|nori|wasabi)\b/i.test(ings)) return 'japanese';
  if (/\b(shaoxing|hoisin|oyster sauce|five spice|five-spice|sichuan)\b/i.test(ings)) return 'chinese';
  if (/\b(tortillas?|chipotle|jalape(n|ñ)os?|tomatillo)\b/i.test(ings)) return 'mexican';
  if (/\b(harissa|za'?atar|sumac|ras el hanout|tahini|baharat|preserved lemon)\b/i.test(ings)) return 'middle';
  return '';
}

function proteinOf(r) {
  const name = String((r && r.name) || '');
  // A dish tagged vegetarian is vegetarian, whatever its name says
  // ("Mushroom stroganoff", "Vegan fish and chips").
  const tags0 = (r && r.dietary_tags) || [];
  if (tags0.includes('vegetarian') || tags0.includes('vegan') || (r && (r.diet === 'vegan' || r.diet === 'vegetarian'))) return 'veg';
  // The name says what the dish is about; check it in an order where the
  // more particular wins ("Chicken and chorizo" is chicken; "Fish pie" is fish).
  const order = ['shellfish', 'oily', 'white', 'game', 'lamb', 'chicken', 'beef', 'pork'];
  const inName = order.filter((k) => P[k].test(name));
  if (inName.length) {
    // "Chicken and chorizo", "Sausage and bean": the first named leads.
    let best = inName[0]; let at = Infinity;
    for (const k of inName) { const m = name.match(P[k]); if (m && m.index < at) { at = m.index; best = k; } }
    return best;
  }
  if (/\b(vegan|vegetarian|veggie|plant[- ]based|meat-free|meatless)\b/i.test(name)) return 'veg';
  const tags = (r && r.dietary_tags) || [];
  if (tags.includes('vegetarian') || tags.includes('vegan')) return 'veg';
  const ings = ingredientText(r).replace(NOT_PROTEIN, ' ');
  for (const k of order) if (P[k].test(ings)) return k;
  return 'veg';
}

/** What a pairing needs to know about a dish. Pure. */
export function readDish(r) {
  const name = String((r && r.name) || '');
  const ings = ingredientText(r);
  const tags = (r && r.dietary_tags) || [];
  const all = `${name} ; ${ings}`;
  return {
    cuisine: cuisineOf(r),
    protein: proteinOf(r),
    spicy: SPICY.test(name) || (SPICY.test(ings) && !/\bmild\b/i.test(name)),
    creamy: CREAMY.test(name) || CREAM_INGREDIENT.test(ings),
    cheesy: CHEESY.test(name),
    tomato: TOMATO.test(name),
    mushroom: MUSHROOM.test(name),
    grill: GRILL.test(name),
    roast: ROAST.test(name),
    slow: SLOW.test(name),
    pub: PUB.test(name),
    fried: FRIED.test(name),
    smoked: SMOKED.test(name),
    light: LIGHT.test(name),
    pizza: PIZZA.test(name),
    egg: EGG.test(name),
    pulse: PULSE.test(name),
    redWine: IN_RED_WINE.test(all),
    vegan: tags.includes('vegan') || (r && r.diet) === 'vegan',
    dairyFree: tags.includes('dairy_free') || tags.includes('vegan') || (r && r.diet) === 'vegan'
  };
}

// ---- The drinks ---------------------------------------------------------------

// Soft drinks with a library recipe. Each is checked by the gate: it is
// there, it is a drink, and nothing in it is alcohol.
export const SOFT = Object.freeze({
  lassi: { recipe: 'mango-lassi', text: 'Mango lassi', dairy: true },
  cucumberMint: { recipe: 'nc-drink-cucumber-mint-water', text: 'Cucumber, lime and mint water' },
  gingerLime: { recipe: 'xmas-ginger-lime-cooler', text: 'Ginger, lime and lemongrass cooler' },
  lycheeTea: { recipe: 'chef-lychee-lime-iced-tea', text: 'Lychee and lime iced tea' },
  limeMint: { recipe: 'nc-drink-virgin-mojito-nc', text: 'Lime and mint crush' },
  watermelon: { recipe: 'sum-watermelon-cooler', text: 'Watermelon and mint cooler' },
  pineappleGinger: { recipe: 'nc-drink-pineapple-ginger', text: 'Pineapple and ginger cooler' },
  pomegranateMint: { recipe: 'chef-pomegranate-mint-cooler', text: 'Pomegranate and mint cooler' },
  grapefruitSoda: { recipe: 'nc-drink-pink-grapefruit-soda', text: 'Pink grapefruit soda' },
  pomegranateLime: { recipe: 'nc-drink-pomegranate-spritz-soft', text: 'Pomegranate and lime spritz' },
  elderflower: { recipe: 'nc-drink-elderflower-cucumber', text: 'Elderflower and cucumber cooler' },
  lemonade: { recipe: 'cloudy-lemonade', text: 'Fresh cloudy lemonade' },
  appleJuice: { text: 'Sparkling apple juice, well chilled' },
  redGrape: { text: 'Sparkling red grape juice' },
  greenTea: { text: 'Jasmine or green tea' }
});

const SUMMER = new Set([5, 6, 7, 8]); // June to September (months 0–11)

function softFor(d, month) {
  const pick = (key) => SOFT[key];
  switch (d.cuisine) {
    case 'indian': return d.dairyFree ? pick('cucumberMint') : pick('lassi');
    case 'sea': return pick('gingerLime');
    case 'chinese': case 'korean': return pick('lycheeTea');
    case 'japanese': return pick('greenTea');
    case 'mexican': case 'argentinian': return SUMMER.has(month) ? pick('watermelon') : pick('limeMint');
    case 'caribbean': return pick('pineappleGinger');
    case 'middle': case 'greek': return pick('pomegranateMint');
    case 'spanish': return pick('pomegranateLime');
    case 'italian':
      if (['white', 'oily', 'shellfish'].includes(d.protein)) return pick('elderflower');
      if (d.creamy) return pick('lemonade');
      return pick('grapefruitSoda');
    default: break;
  }
  if (d.protein === 'shellfish' || d.protein === 'white' || d.protein === 'oily') return pick('elderflower');
  if (d.grill) return pick('lemonade');
  if (d.protein === 'beef' || d.protein === 'lamb' || d.protein === 'game') return pick('redGrape');
  if (d.protein === 'pork' || d.pub || d.roast) return pick('appleJuice');
  if (d.light) return pick('elderflower');
  return pick('lemonade');
}

/** The rule list for a drink with alcohol: the first that fits. */
const RULES = [
  // Cuisines first: heat and spice decide more than the protein does.
  { when: (d) => d.cuisine === 'indian' && d.creamy && !d.spicy, text: 'An off-dry Riesling, or a cold lager' },
  { when: (d) => d.cuisine === 'indian', text: 'A cold lager, or an off-dry Riesling' },
  { when: (d) => d.cuisine === 'sea' && d.spicy, text: 'An off-dry Riesling or a Gewürztraminer' },
  { when: (d) => d.cuisine === 'sea', text: 'A crisp Sauvignon Blanc' },
  { when: (d) => d.cuisine === 'korean', text: 'A cold lager' },
  { when: (d) => d.cuisine === 'japanese' && ['shellfish', 'white', 'oily', 'veg'].includes(d.protein) && !d.fried, text: 'Chilled sake, or a dry Riesling' },
  { when: (d) => d.cuisine === 'japanese', text: 'A crisp lager, or chilled sake' },
  { when: (d) => d.cuisine === 'chinese' && d.spicy, text: 'An off-dry Riesling, or a cold lager' },
  { when: (d) => d.cuisine === 'chinese' && (d.protein === 'game' || d.protein === 'pork' || d.protein === 'beef'), text: 'A light Pinot Noir, or an off-dry Riesling' },
  { when: (d) => d.cuisine === 'chinese', text: 'An off-dry Riesling' },
  { when: (d) => d.cuisine === 'argentinian' || (d.cuisine === 'mexican' && d.protein === 'beef' && (d.grill || d.slow)), text: 'A ripe Malbec, or a cold lager' },
  { when: (d) => d.cuisine === 'mexican', text: 'A cold lager with a wedge of lime' },
  { when: (d) => d.cuisine === 'caribbean' && d.protein === 'veg', text: 'A cold lager' },
  { when: (d) => d.cuisine === 'caribbean', text: 'A cold lager, or a chilled dry rosé' },

  // Fish and shellfish.
  { when: (d) => d.protein === 'shellfish' && d.creamy, text: 'An unoaked Chardonnay such as Chablis' },
  { when: (d) => d.protein === 'shellfish' && (d.spicy || d.cuisine === 'spanish'), text: 'A chilled Albariño' },
  { when: (d) => d.protein === 'shellfish' && d.cuisine === 'italian', text: 'A crisp Pinot Grigio or Vermentino' },
  { when: (d) => d.protein === 'shellfish' && d.tomato, text: 'A chilled dry rosé' },
  { when: (d) => d.protein === 'shellfish', text: 'A crisp Muscadet or Picpoul de Pinet' },
  { when: (d) => (d.protein === 'white' || d.protein === 'oily') && d.fried, text: 'A crisp Sauvignon Blanc, or a cold pale ale' },
  { when: (d) => (d.protein === 'white' || d.protein === 'oily') && d.creamy, text: 'An unoaked Chardonnay such as Chablis' },
  { when: (d) => (d.protein === 'white' || d.protein === 'oily') && d.smoked, text: 'A dry Riesling, or a glass of fizz' },
  { when: (d) => (d.protein === 'white' || d.protein === 'oily') && d.tomato, text: 'A chilled dry rosé' },
  { when: (d) => d.protein === 'white' && d.cuisine === 'spanish', text: 'A chilled Albariño' },
  { when: (d) => d.protein === 'white' && d.cuisine === 'italian', text: 'A crisp Pinot Grigio or Vermentino' },
  { when: (d) => d.protein === 'white' && (d.cuisine === 'greek' || d.cuisine === 'middle'), text: 'A crisp Greek Assyrtiko or a dry rosé' },
  { when: (d) => d.protein === 'white', text: 'A crisp Sauvignon Blanc or Picpoul de Pinet' },
  { when: (d) => d.protein === 'oily' && /\b(mackerel|sardines?|herring)\b/i.test(d.name || ''), text: 'A sharp, crisp white such as Muscadet' },
  { when: (d) => d.protein === 'oily', text: 'A light Pinot Noir, or a dry rosé' },

  // Poultry.
  { when: (d) => d.protein === 'chicken' && d.redWine, text: 'A red Burgundy (Pinot Noir)' },
  { when: (d) => d.protein === 'chicken' && d.creamy, text: 'A rounded Chardonnay' },
  { when: (d) => d.protein === 'chicken' && d.fried, text: 'A cold lager, or a glass of fizz' },
  { when: (d) => d.protein === 'chicken' && (d.grill || d.spicy), text: 'A chilled dry rosé' },
  { when: (d) => d.protein === 'chicken' && d.cuisine === 'spanish', text: 'A young Rioja' },
  { when: (d) => d.protein === 'chicken' && (d.tomato || d.cuisine === 'italian'), text: 'A light Italian red such as Valpolicella' },
  { when: (d) => d.protein === 'chicken' && (d.cuisine === 'middle' || d.cuisine === 'greek'), text: 'A chilled dry rosé' },
  { when: (d) => d.protein === 'chicken' && d.pub, text: 'A pint of best bitter, or a Chardonnay' },
  { when: (d) => d.protein === 'chicken' && d.mushroom, text: 'A light Pinot Noir' },
  { when: (d) => d.protein === 'chicken', text: 'A Chardonnay, or a light Pinot Noir' },

  // Pork.
  { when: (d) => d.protein === 'pork' && d.cuisine === 'spanish', text: 'A young Rioja or Tempranillo' },
  { when: (d) => d.protein === 'pork' && d.cuisine === 'italian', text: 'A Chianti' },
  { when: (d) => d.protein === 'pork' && d.pub, text: 'A pint of best bitter, or a dry cider' },
  { when: (d) => d.protein === 'pork' && (d.grill || d.spicy), text: 'A fruity Zinfandel, or a cold lager' },
  { when: (d) => d.protein === 'pork' && d.cuisine === 'french', text: 'A fruity Beaujolais' },
  { when: (d) => d.protein === 'pork' && d.creamy, text: 'A rounded Chardonnay, or a dry cider' },
  { when: (d) => d.protein === 'pork', text: 'A dry cider, or a fruity Beaujolais' },

  // Beef, lamb and game.
  { when: (d) => d.protein === 'beef' && /\bburgers?\b/i.test(d.name || ''), text: 'A cold lager, or a juicy Malbec' },
  { when: (d) => d.protein === 'beef' && d.pub, text: 'A pint of best bitter, or a Côtes du Rhône' },
  { when: (d) => d.protein === 'beef' && d.grill, text: 'A Malbec or a Cabernet Sauvignon' },
  { when: (d) => d.protein === 'beef' && (d.cuisine === 'italian' || d.tomato), text: 'A Chianti or a Montepulciano' },
  { when: (d) => d.protein === 'beef' && d.cuisine === 'spanish', text: 'A Rioja' },
  { when: (d) => d.protein === 'beef' && (d.cuisine === 'french' || d.redWine), text: 'A red Burgundy (Pinot Noir)' },
  { when: (d) => d.protein === 'beef' && d.roast, text: 'A Bordeaux-style red' },
  { when: (d) => d.protein === 'beef' && d.creamy, text: 'A Côtes du Rhône' },
  { when: (d) => d.protein === 'beef', text: 'A Côtes du Rhône, or a Malbec' },
  { when: (d) => d.protein === 'lamb' && (d.cuisine === 'middle' || d.cuisine === 'greek'), text: 'A spicy Côtes du Rhône, or a Greek red' },
  { when: (d) => d.protein === 'lamb' && d.pub, text: 'A Côtes du Rhône, or a pint of best bitter' },
  { when: (d) => d.protein === 'lamb', text: 'A Rioja, or a red Bordeaux' },
  { when: (d) => d.protein === 'game', text: 'A Pinot Noir' },

  // Vegetables, cheese, eggs and pulses.
  { when: (d) => d.pizza, text: 'A Chianti, or a cold lager' },
  { when: (d) => d.grill || (d.spicy && !d.creamy), text: 'A chilled dry rosé' },
  { when: (d) => d.cuisine === 'middle' || d.cuisine === 'greek' || d.cuisine === 'spanish', text: 'A chilled dry rosé' },
  { when: (d) => d.creamy || (d.cheesy && !d.light && !d.tomato), text: 'A rounded Chardonnay' },
  { when: (d) => d.mushroom, text: 'A light Pinot Noir' },
  { when: (d) => d.tomato, text: 'A juicy Italian red such as Montepulciano' },
  { when: (d) => d.light, text: 'A crisp Sauvignon Blanc' },
  { when: (d) => d.egg, text: 'A chilled dry rosé, or a crisp white' },
  { when: (d) => d.pub || d.pulse, text: 'A pint of pale ale, or a Côtes du Rhône' },
  { when: () => true, text: 'A chilled dry rosé, or a crisp Pinot Grigio' }
];

function alcoholFor(d) {
  const rule = RULES.find((r) => r.when(d));
  let text = rule.text;
  // Every suggestion here is wine, beer, cider or sake: for a vegan dish,
  // the label decides (fining agents).
  if (d.vegan) text += '. Check the label: not all wine and beer is vegan';

  return { text };
}

/** "Thai", "fish" and so on, in words a cook would say: why the drink fits. Pure. */
function whyWords(d) {
  const bits = [];
  if (d.spicy) bits.push('chilli heat');
  if (d.creamy) bits.push('a creamy sauce');
  else if (d.tomato) bits.push('tomato');
  if (d.grill) bits.push('the grill');
  return bits.slice(0, 2);
}

/**
 * A soft drink and a drink with alcohol for a main.
 * @param {object} recipe  a library recipe (name, cuisine, ingredients, dietary_tags)
 * @param {{ menuPairing?: { soft, alcoholic }|null, month?: number }} [o]
 *   menuPairing: the pairing written for this dish in a ready-made menu, if any
 * @returns {{ soft: { text, recipe? }, alcoholic: { text }, from: 'menu'|'rules', why: string[] }}
 */
export function pairDrinks(recipe, { menuPairing = null, month = new Date().getMonth() } = {}) {
  const d = { ...readDish(recipe), name: String((recipe && recipe.name) || '') };
  if (menuPairing && menuPairing.soft && menuPairing.soft.text && menuPairing.alcoholic && menuPairing.alcoholic.text) {
    // A vegan dish keeps the label reminder, as the vegan menus do.
    const alc = { ...menuPairing.alcoholic };
    if (d.vegan && !/label/i.test(alc.text)) alc.text = `${alc.text}. Check the label: not all wine and beer is vegan`;
    return { soft: { ...menuPairing.soft }, alcoholic: alc, from: 'menu', why: [] };
  }
  const soft = softFor(d, month);
  return {
    soft: soft.recipe ? { text: soft.text, recipe: soft.recipe } : { text: soft.text },
    alcoholic: alcoholFor(d),
    from: 'rules',
    why: whyWords(d)
  };
}

/** The pairing written for a dish in the ready-made menus, or null. Pure. */
export function menuPairingFor(slug, docs = []) {
  if (!slug) return null;
  for (const doc of docs) {
    for (const menu of (doc && doc.menus) || []) {
      for (const c of menu.courses || []) {
        if (c.recipe === slug && c.pairing && c.pairing.soft && c.pairing.alcoholic) return c.pairing;
      }
    }
  }
  return null;
}

// ---- No alcohol, by choice ------------------------------------------------------
// Some households don't drink. One tap hides every alcoholic suggestion, on
// this phone, until it is shown again.
const NO_ALCOHOL_KEY = 'home-os-pairing-no-alcohol';
export function readNoAlcohol() {
  try { return globalThis.localStorage.getItem(NO_ALCOHOL_KEY) === '1'; } catch { return false; }
}
export function writeNoAlcohol(on) {
  try { if (on) globalThis.localStorage.setItem(NO_ALCOHOL_KEY, '1'); else globalThis.localStorage.removeItem(NO_ALCOHOL_KEY); } catch { /* fine */ }
}
