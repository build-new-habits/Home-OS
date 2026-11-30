// js/navConfig.js — 30 Nov 2026 v20
// v20: Kitchen hub: The next seven days, after Lists.
// v19: Kitchen hub: Lists, after the shopping list (revision 35).
// v18: Kitchen hub: Future plans in place of Things you buy (now on Shopping).
// v17: Kitchen in the bar, where Meals was. The Kitchen's Meals card now
// opens the Meals hub, so My meals, the library and Help me choose stay one
// tap from it. Graeme, 28 Nov 2026.
// v16: Upkeep in the bar, where Pantry was; Pantry is the first card in Shop
// and stays in the Kitchen pages (Phase 46).
// v15: the Recipes tab is Meals (#/meals-home): My meals and the Community library.
// v14: Import a recipe, among the Meals pages (Phase 33).
// v13: Pantry quick start, first in the pantry's pages.
// v12: library blurb no longer counts its recipes (146 and growing).
// v11: Pantry in the kitchen bar; drawn icons.
// v10 (kitchen rebuild K2): KITCHEN_ONLY. The bar is Today, Plan,
// Recipes, Shop. Health, chores, calendar and holidays are PARKED, not
// deleted: every route stays registered and reachable by address. Set the
// flag to false and the old bar, focus areas and dashboard come back as
// they were. See Docs/Current/PARKED_AREAS.md.
// v7: adds FIRST_RUN_ACTION.
// v6: adds PRIMARY_ACTION — the one task at the top of the dashboard.
// v5: the foods library is its own page under Kitchen.
// v4: the weekly plan is its own page under Kitchen.
// v3: adds Kitchen. Meals, pantry and shopping are not three peers — they
// are one pipeline (plan a week, diff it against the cupboards, buy the
// difference, stock the cupboards, cook), so they sit behind one entry.
// v2: adds DASHBOARD_LINKS.
// Which four things sit in the bottom bar.
//
// This used to be a `nav: true` flag inside routes.js, which meant changing
// the nav required editing route entries that were meant to be frozen. Nav
// membership is a product decision that will change repeatedly; a route's
// existence is not. Separating them lets routes.js stay append-only.
//
// ---- Why these four ----
// Behavioural principle 2 spends the friction budget on daily actions.
// Exercises, weight and water were three separate bottom-bar slots for
// things that are one subject, which crowded out the calendar. They now sit
// behind Health.
//
// THE COST IS PAID ELSEWHERE, DELIBERATELY: water logging is the single
// most frequent action in the app, and putting it behind a hub adds a tap
// to it. So the dashboard keeps the one-tap water control and today's
// exercises. Health is where you go to REVIEW; the dashboard is where you
// go to DO. If that stops being true, this decision is wrong and should be
// revisited rather than defended.

/**
 * Worklist A1. Which areas someone said they came for.
 *
 * Sarah met five domains before she had done anything and spent three
 * traces "getting used to ignoring most of it". This lets her ask for less.
 *
 * `always: true` means an item can never be hidden. You must always be able
 * to get home and into Settings — an app you can navigate yourself out of
 * is a bug, not a preference.
 */
export const FOCUS_AREAS = [
  { value: 'kitchen', label: 'Food and shopping',
    blurb: 'Meals, the weekly plan, your cupboard and the shopping list.' },
  { value: 'home', label: 'Home and chores',
    blurb: 'Chores that come back, the calendar and holidays.' },
  { value: 'health', label: 'Health',
    blurb: 'Water, weight and rehab exercises.' }
];

/**
 * Filters the nav to what somebody asked for.
 *
 * An empty list means EVERYTHING, and that is the default. This is a way of
 * asking for less, never something to configure before the app works.
 */
export function visibleNav(items, focusAreas = []) {
  if (!focusAreas || focusAreas.length === 0) return items;
  return items.filter((item) => item.always || focusAreas.includes(item.area));
}

export const NAV_ITEMS = [
  { path: 'dashboard', label: 'Dashboard', icon: '⌂', always: true },
  { path: 'health', label: 'Health', icon: '♡', area: 'health' },
  { path: 'kitchen', label: 'Kitchen', icon: '☰', area: 'kitchen' },
  { path: 'chores', label: 'Chores', icon: '✓', area: 'home' },
  { path: 'calendar', label: 'Calendar', icon: '▤', area: 'home' }
];

/**
 * The dashboard's link list.
 *
 * It used to be generated from every route, which meant the dashboard grew
 * a duplicate link every time anything was added — including the four
 * things already one tap away in the bottom bar, and the three now behind
 * Health. Listed explicitly instead: what belongs on the dashboard is a
 * judgement, not "everything that exists".
 */
/**
 * The one task offered at the top of the dashboard.
 *
 * Phase 24. Separate from DASHBOARD_LINKS because it is not a link in the
 * "everything else" grid — it is the single obvious thing to do, and Phase 9
 * flagged that the answer to tile clutter is a task rather than fewer tiles.
 *
 * Declared here rather than hardcoded in the view so navigation stays
 * declarative and the a11y gate's reachability check can see it. The gate
 * caught exactly that when this was a hardcoded link.
 */
export const PRIMARY_ACTION = {
  path: 'plan-week',
  label: 'Plan the week',
  resumeLabel: 'Carry on planning the week'
};

/**
 * Offered instead of PRIMARY_ACTION until an account has been through the
 * first run. Declared here rather than hardcoded in the view for the same
 * reason as PRIMARY_ACTION: navigation stays checkable, and the a11y gate
 * caught exactly this when a link was hardcoded in Phase 24.
 */
export const FIRST_RUN_ACTION = {
  path: 'first-run',
  label: 'Show me how this works'
};

export const DASHBOARD_LINKS = [
  { path: 'holidays', title: 'Holidays', blurb: 'Trips and their checklists.', area: 'home' },
  { path: 'settings', title: 'Settings', blurb: 'Themes, units and your account.', always: true }
];

/**
 * Pages behind the Kitchen hub.
 *
 * THE COST, STATED: the shopping list becomes two taps while you are
 * standing in a shop. Judged acceptable where water was not — water is
 * eight times a day, a shop is twice a week, and ticking items is fast once
 * you are there. If it grates in the aisle, promote Shopping back out
 * rather than defend the structure.
 */
// The plan's own pages. There is no "next week": weekly_meal_plan is keyed
// by weekday, so the schema holds exactly one week and does not know which.
// A tile for next week would show this week's meals under the wrong
// heading, which is worse than no tile.
export const PLAN_PAGES = [
  { path: 'plan-today', title: 'Today', blurb: 'What you are eating today.' },
  { path: 'plan-this-week', title: 'This week', blurb: 'All seven days.' },
  // Real since migration 024 (8 Sep 2026). Until then weekly_meal_plan was
  // keyed by weekday alone and held exactly one week, so this tile would
  // have shown this week's meals under next week's heading.
  { path: 'plan-next-week', title: 'Next week', blurb: 'Plan ahead, and send it to the shopping list.' },
  // 10 Sep 2026. NOT a third week: planning_notes is free-standing, so this
  // holds the plans that have no Monday attached — Christmas, when someone
  // visits, the thing you keep meaning to cook. The hub used to end with
  // "planning further ahead is not built yet" while the table sat unread.
  { path: 'plan-future', title: 'Future plans', blurb: 'Ideas with no week attached.' },
  // 27 Nov 2026 (Phase 37, Hearth): ideas for a meal from your rules and
  // the week's events. Also a button on the week itself.
  { path: 'week-shaper', title: 'Shape my week', blurb: 'Five ideas for a meal, from your rules and what is on that day.' }
];

// Meals' own pages (P5). Declared here for the same reason as the pantry's:
// the orphan gate builds its reachable set from this file, and an href
// assembled from a template literal is invisible to it — which is exactly
// how meals-match came up orphaned the moment it was added.
export const MEALS_PAGES = [
  { path: 'meals-match', title: 'What could I make?', blurb: 'Recipes you could cook from the cupboards right now.' },
  { path: 'meals-add', title: 'Add a meal', blurb: 'Your own recipe, by hand.' },
  { path: 'recipe-import', title: 'Import a recipe', blurb: 'From a web page, or a caption you paste.' }
];

// The pantry's own pages. Declared here rather than inside the view for the
// same reason every other hub is: the orphan gate builds its reachable set
// from this file, so a page listed anywhere else is a page that can quietly
// stop being reachable without anything noticing.
export const PANTRY_PAGES = [
  { path: 'pantry-start', title: 'Quick start', blurb: 'Tick the everyday things you already have.' },
  { path: 'pantry-find', title: 'Find something', blurb: 'Search by name, kind or place.' },
  { path: 'pantry-browse', title: "What's in", blurb: 'By kind: dairy, meat, tins, veg and the rest.' },
  { path: 'pantry-fix', title: 'Needs an amount', blurb: 'Things logged without a quantity.' },
  { path: 'pantry-use-soon', title: 'Worth using up', blurb: 'Near its date, or been in a while.' },
  { path: 'pantry-add', title: 'Add something', blurb: 'Scan a barcode or type it in.' }
];

export const KITCHEN_PAGES = [
  // 30 Nov 2026 (quality review): from Today, which now stays short.
  { path: 'shopping', title: 'Shopping list', blurb: 'What you still need to buy.' },
  { path: 'tonight', title: 'What can I make?', blurb: 'Meals from what is already in the house.' },
  // 30 Nov 2026 (Graeme): "What I do is write a list of meals I want to eat
  // ... Then I choose what days they go on." Lists come straight after the
  // shopping list (what you open in a shop) because planning starts there.
  { path: 'plan-lists', title: 'Lists', blurb: 'Write down what you fancy, then put it on days.' },
  // 30 Nov 2026: the next seven days and the weekly plan live on Plan now.
  // v8: the blurb said "Recipes and the weekly plan", which describes the
  // wrong screen and never mentioned the hundred recipes that ship with the
  // app. Somebody looking for the library had no reason to tap here.
  // v17: opens the Meals hub (My meals, the library, Help me choose), now
  // that Kitchen has Meals' place in the bar.
  { path: 'meals-home', title: 'Meals', blurb: 'Your recipes, and help choosing one.' },
  // Device test 5 Sep 2026: the library needed its own space rather than a
  // section of the Meals page. The Meals blurb loses its mention of it,
  // because two cards both claiming the library is behind them is worse
  // than the burial this replaces.
  { path: 'library', title: 'Community library', blurb: 'Recipes that come with the app, ready to cook.' },
  { path: 'pantry', title: 'Pantry', blurb: 'What is in your cupboards.' },
  // 29 Nov 2026 (Graeme): Future plans takes Things you buy's place here —
  // weeks ahead, Christmas, and ideas with no date. Things you buy moved to
  // the Shopping page, beside the list it feeds.
  { path: 'plan-future', title: 'Future plans', blurb: 'Weeks ahead, Christmas, and ideas with no date yet.' }
];

/**
 * Pages reachable from the Health hub. Kept here beside the nav so the two
 * cannot disagree about what "Health" contains.
 */
export const HEALTH_PAGES = [
  { path: 'exercises', title: 'Exercises', blurb: 'Your physio set and anything else you are working on.' },
  { path: 'weight', title: 'Weight', blurb: 'Weigh-ins, your target, and the trend.' },
  { path: 'water', title: 'Water', blurb: 'What you have drunk today, and the last week.' }
];


// ---- Kitchen rebuild (3 Oct 2026) ----------------------------------------
// One switch, so parking is a decision in one place rather than edits
// scattered across views. Everything that changes reads it from here.
// The gates can ask for the full app (globalThis.__HOME_OS_FULL_APP__) so
// the parked areas stay tested while they are parked, ready to come back.
export const KITCHEN_ONLY = !(typeof globalThis !== 'undefined' && globalThis.__HOME_OS_FULL_APP__);

// Pantry joined the bar on 3 Oct 2026: it sat behind three doors (Today,
// "Pantry and your meals", then Pantry), and the cupboard is half of what
// the shopping list is computed from. Five items still fit a phone at 44 px.
// `svg` is drawn by bottomNav.js; `icon` stays as the fallback glyph.
export const KITCHEN_NAV_ITEMS = [
  { path: 'dashboard', label: 'Today', icon: '⌂', always: true,
    svg: '<path d="M4 11l8-7 8 7v9H4z"/>' },
  { path: 'plan-this-week', label: 'Plan', icon: '▦', area: 'kitchen',
    svg: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>' },
  // v15 (Phase 34): "Recipes" became "Meals", opening on My meals and the
  // Community library. Graeme, 24 Nov 2026.
  // v17: Kitchen, the whole pipeline, takes Meals' place: Meals is a card
  // on it. Graeme, 28 Nov 2026. The icon is a pan with a lid.
  { path: 'kitchen', label: 'Kitchen', icon: '☰', area: 'kitchen',
    svg: '<path d="M4 11h16v5a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z"/><path d="M2 11h2M20 11h2"/><path d="M6 8h12"/><path d="M12 5v3"/>' },
  { path: 'shopping', label: 'Shop', icon: '✓', area: 'kitchen',
    svg: '<path d="M4 7h16l-1.5 11a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2z"/><path d="M9 7a3 3 0 0 1 6 0"/>' },
  // v16 (Phase 46): Upkeep, the rebuild of chores, takes Pantry's place.
  // Pantry is now the first card on the Shop page ("What we have"): stock
  // and shopping are one job. Graeme, 28 Nov 2026. The icon is a bucket, so
  // it can't be read as Today's house.
  { path: 'upkeep', label: 'Upkeep', icon: '◍', area: 'home',
    svg: '<path d="M15 3l-4.5 8"/><path d="M7 11h8l3 10H4z"/><path d="M9 15v3M13 15v3"/>' }
];

/**
 * Upkeep's pages (Phase 46). Declared here, like every hub's, so the
 * orphan gate can see them: the views build some of these hrefs with a
 * query string (?job=, ?room=), which a regex over the source can't.
 */
export const UPKEEP_PAGES = [
  { path: 'upkeep', title: 'Today', blurb: 'The jobs that fit your energy and time.' },
  { path: 'upkeep-week', title: 'Week', blurb: 'The week as it falls, or evened out.' },
  { path: 'upkeep-rooms', title: 'Rooms', blurb: 'How each room is doing.' },
  { path: 'upkeep-room', title: 'A room', blurb: 'One room’s jobs.' },
  { path: 'upkeep-seasons', title: 'Seasons', blurb: 'The bigger jobs, spread over Saturdays.' },
  { path: 'upkeep-setup', title: 'Set up your home', blurb: 'Rooms and who lives here, in a minute.' },
  { path: 'upkeep-last', title: 'When did you last…?', blurb: 'So the bars start honest.' },
  { path: 'upkeep-guide', title: 'Do it with me', blurb: 'One step at a time.' },
  { path: 'upkeep-log', title: 'Did something else?', blurb: 'Count any job as done today.' },
  { path: 'upkeep-job', title: 'Add a job', blurb: 'Name, room, how often, how long.' },
  { path: 'upkeep-steps', title: 'Steps', blurb: 'What Do it with me shows, one at a time.' }
];

/** What goes in the bottom bar for these settings. */
export function navItemsFor(settings = {}) {
  if (KITCHEN_ONLY) return KITCHEN_NAV_ITEMS;
  return visibleNav(NAV_ITEMS, settings.focus_areas || []);
}

/**
 * The dashboard's "everything else" list. In kitchen-only mode it leads to
 * the parts of the kitchen not in the bar (pantry, your own meals, things
 * you buy) and Settings, and not to holidays, which are parked.
 */
export const KITCHEN_DASHBOARD_LINKS = [
  { path: 'kitchen', title: 'Your meals and things you buy', blurb: 'Your own recipes, and everything that goes in the trolley.' },
  { path: 'settings', title: 'Settings', blurb: 'Themes, text size and your account.', always: true }
];

export function dashboardLinks() {
  return KITCHEN_ONLY ? KITCHEN_DASHBOARD_LINKS : DASHBOARD_LINKS;
}
