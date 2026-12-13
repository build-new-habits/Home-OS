// js/routes.js — 5 Dec 2026 v25
// v25: appends 'my-menu' (build your own menu; migration 047).
// v24: appends 'link' (accept a linked home) and 'linked-home' (migration 046).
// v23: appends 'plan-plate' and 'plan-cook' (a meal is a plate).
// v22: appends 'upkeep-stopped' (Jobs you’ve stopped: bring them back).
// v21: appends 'plan-days' (the next seven days, day by day).
// v20: appends 'plan-lists' and 'plan-list' (Lists, revision 35).
// v19: appends 'ready-meal' (a branded pack as a meal).
// v18: appends 'upkeep-occasion' (planning ahead for Christmas, Easter, guests).
// v17: appends 'upkeep-steps' (Phase 46b).
// v16: appends the Upkeep pages (Phase 46).
// v15: appends 'occasions'.
// v14: appends 'meal-coach' and 'meal-coach-results'.
// v13: appends 'menus' and 'menu'.
// v12: appends 'shop-favourites'.
// v11: appends 'hearth'.
// v10: appends 'recipe-check' and 'meals-home'.
// v9: appends 'recipe-import'.
// v8: appends 'plate'.
// v7: appends 'nutrition-fixes'.
// v6: appends 'tonight'.
// v5: appends 'recipe'.
// Declarative route registry.
//
// ---- The rule is now APPEND-ONLY, not write-once ----
// v1 said never edited again. That was aimed at stopping phases rewriting
// each other's route table, and it is still right about that — but it also
// froze the app at ten routes, which is not a property worth keeping. New
// routes may be APPENDED. Existing entries are never modified, reordered
// or removed, so no existing path can break.
//
// ---- `nav` no longer lives here ----
// v1 carried a `nav` flag per route, which meant changing which four
// things sit in the bottom bar required editing entries that were supposed
// to be frozen. Nav membership is a UI decision, not a routing fact, and
// it now lives in js/navConfig.js. The flags below are left exactly as
// they were rather than stripped — removing them would be a modification,
// and nothing reads them any more.

export const DEFAULT_ROUTE = 'dashboard';

export const routes = [
  {
    path: 'dashboard',
    title: 'Dashboard',
    nav: true,
    navOrder: 1,
    load: () => import('./views/dashboard.js')
  },
  {
    path: 'water',
    title: 'Water',
    nav: true,
    navOrder: 2,
    load: () => import('./views/water.js')
  },
  {
    path: 'exercises',
    title: 'Exercises',
    nav: true,
    navOrder: 3,
    load: () => import('./views/exercises.js')
  },
  {
    path: 'chores',
    title: 'Chores',
    nav: true,
    navOrder: 4,
    load: () => import('./views/chores.js')
  },
  {
    path: 'weight',
    title: 'Weight',
    nav: false,
    load: () => import('./views/weight.js')
  },
  {
    path: 'meals',
    title: 'Meals',
    nav: false,
    load: () => import('./views/meals.js')
  },
  {
    path: 'pantry',
    title: 'Pantry',
    nav: false,
    load: () => import('./views/pantry.js')
  },
  {
    path: 'shopping',
    title: 'Shopping List',
    nav: false,
    load: () => import('./views/shopping.js')
  },
  {
    path: 'holidays',
    title: 'Holidays',
    nav: false,
    load: () => import('./views/holidays.js')
  },
  {
    path: 'help',
    title: 'How do I…?',
    nav: false,
    load: () => import('./views/help.js')
  },
  {
    path: 'settings',
    title: 'Settings',
    nav: false,
    load: () => import('./views/settings.js')
  },
  // ---- Appended 26 Aug 2026 ----
  {
    path: 'calendar',
    title: 'Calendar',
    load: () => import('./views/calendar.js')
  },
  {
    path: 'health',
    title: 'Health',
    load: () => import('./views/health.js')
  },
  {
    path: 'kitchen',
    title: 'Kitchen',
    load: () => import('./views/kitchen.js')
  },
  {
    path: 'meal-plan',
    title: 'Weekly plan',
    load: () => import('./views/mealPlan.js')
  },
  {
    path: 'foods',
    title: 'Things you buy',
    load: () => import('./views/foods.js')
  },
  // Phase 24. Appended, per the append-only rule in the header: nothing
  // above is modified, so no existing path can break.
  {
    path: 'plan-week',
    title: 'Plan the week',
    load: () => import('./views/planWeek.js')
  },
  // Phase 27. Appended, per the append-only rule.
  {
    path: 'first-run',
    title: 'Getting started',
    load: () => import('./views/firstRun.js')
  },
  // Device test 5 Sep 2026. Appended, per the append-only rule. A hundred
  // recipes were a section of the Meals page; they are a place you go.
  {
    path: 'library',
    title: 'Recipe library',
    load: () => import('./views/library.js')
  },
  // Device test 6 Sep 2026. Appended, per the append-only rule. The pantry
  // becomes a hub of places rather than a page of folds: "I want tiles that
  // open new pages, not expandable."
  {
    path: 'pantry-find',
    title: 'Find something',
    load: () => import('./views/pantry/find.js')
  },
  {
    path: 'pantry-browse',
    title: "What's in",
    load: () => import('./views/pantry/browse.js')
  },
  {
    path: 'pantry-fix',
    title: 'Needs an amount',
    load: () => import('./views/pantry/fix.js')
  },
  {
    path: 'pantry-use-soon',
    title: 'Worth using up',
    load: () => import('./views/pantry/useSoon.js')
  },
  {
    path: 'pantry-add',
    title: 'Add to the pantry',
    load: () => import('./views/pantry/add.js')
  },
  // Device test 6 Sep 2026. Appended, per the append-only rule. Choosing a
  // meal was a screen inside a form; it is a screen now.
  {
    path: 'plan-choose',
    title: 'Choose a meal',
    load: () => import('./views/planChoose.js')
  },
  // Device test 7 Sep 2026. Appended, per the append-only rule. The add
  // form was at the foot of the list you use standing in a shop.
  {
    path: 'shopping-add',
    title: 'Add to the list',
    load: () => import('./views/shoppingAdd.js')
  },
  // P5, 7 Sep 2026. Appended, per the append-only rule. Meals was the last
  // screen carrying six jobs on one scroll.
  {
    path: 'meals-match',
    title: 'What could I make?',
    load: () => import('./views/mealsMatch.js')
  },
  {
    path: 'meals-add',
    title: 'Add a meal',
    load: () => import('./views/mealsAdd.js')
  },
  // 7 Sep 2026. Appended, per the append-only rule. The plan becomes a hub.
  {
    path: 'plan-today',
    title: 'Today',
    load: () => import('./views/planToday.js')
  },
  {
    path: 'plan-this-week',
    title: 'This week',
    load: () => import('./views/planThisWeek.js')
  },
  // Real since migration 024, 8 Sep 2026.
  {
    path: 'plan-next-week',
    title: 'Next week',
    load: () => import('./views/planNextWeek.js')
  },
  // 10 Sep 2026. Appended, per the append-only rule.
  {
    path: 'plan-future',
    title: 'Future plans',
    load: () => import('./views/planFuture.js')
  },
  // 10 Sep 2026. Appended, per the append-only rule. Which place it shows
  // comes from lib/pantryPlace.js, not from the path.
  {
    path: 'pantry-place',
    title: 'A place in your pantry',
    load: () => import('./views/pantry/place.js')
  },
  // 3 Oct 2026, kitchen rebuild K5. Appended. Which recipe comes from the
  // hash itself (#/recipe?r=<slug>), so back, refresh and bookmarks work.
  {
    path: 'recipe',
    title: 'Recipe',
    load: () => import('./views/recipe.js')
  },
  // 3 Oct 2026. Appended. Recipes ranked by what is in the cupboard.
  {
    path: 'tonight',
    title: 'What can I make?',
    load: () => import('./views/tonight.js')
  },
  // 3 Oct 2026. Appended. Write your own recipe, or change one
  // (#/recipe-edit?m=<meal id>).
  {
    path: 'recipe-edit',
    title: 'Your recipe',
    load: () => import('./views/recipeEditor.js')
  },
  // 3 Oct 2026. Appended. Tick the everyday things you already have.
  {
    path: 'pantry-start',
    title: 'Pantry quick start',
    load: () => import('./views/pantry/start.js')
  },
  // 4 Oct 2026. Appended. What the automatic pass filled in, and what is
  // still waiting for a match.
  {
    path: 'nutrition-fixes',
    title: 'Nutrition filled in',
    load: () => import('./views/nutritionFixes.js')
  },
  // 5 Oct 2026. Appended. Make a plate: tick crudités, dips and nibbles,
  // and save the plate as one of your meals.
  {
    path: 'plate',
    title: 'Make a plate',
    load: () => import('./views/plate.js')
  },
  // 24 Nov 2026. Appended. Import a recipe: shared from another app
  // (via share.html), a pasted link, or a pasted caption (Phase 33).
  {
    path: 'recipe-import',
    title: 'Import a recipe',
    load: () => import('./views/recipeImport.js')
  },
  // 24 Nov 2026. Appended. Check and save an imported recipe (Phase 34).
  {
    path: 'recipe-check',
    title: 'Check and save',
    load: () => import('./views/recipeCheck.js')
  },
  // 24 Nov 2026. Appended. The Meals tab: My meals and the Community
  // library, with what was added lately (Phase 34).
  {
    path: 'meals-home',
    title: 'Meals',
    load: () => import('./views/mealsHome.js')
  },
  // 26 Nov 2026. Appended. What Hearth adds, and which tier this
  // household is on (Phase 36a).
  {
    path: 'hearth',
    title: 'Hearth',
    load: () => import('./views/hearth.js')
  },
  // 27 Nov 2026. Appended. Favourites, regulars and the weekly list
  // (Phase 36b, Hearth).
  {
    path: 'shop-favourites',
    title: 'Favourites and regulars',
    load: () => import('./views/shopFavourites.js')
  },
  // 27 Nov 2026. Appended. Shape my week: ideas for a meal from your
  // rules and the week's events (Phase 37, Hearth).
  {
    path: 'week-shaper',
    title: 'Shape my week',
    load: () => import('./views/weekShaper.js')
  },
  // 27 Nov 2026. Appended. Complete menus with drinks to match, and one
  // menu on its own page (Phase 38).
  {
    path: 'menus',
    title: 'Menus',
    load: () => import('./views/menus.js')
  },
  {
    path: 'menu',
    title: 'Menu',
    load: () => import('./views/menu.js')
  },
  // 27 Nov 2026. Appended. Help me choose: a few taps narrow the library
  // and your meals to the best fits (Phase 39).
  {
    path: 'meal-coach',
    title: 'Help me choose',
    load: () => import('./views/mealCoach.js')
  },
  {
    path: 'meal-coach-results',
    title: 'Best fits',
    load: () => import('./views/mealCoachResults.js')
  },
  // 27 Nov 2026. Appended. Seasons and occasions: every season's and
  // occasion's menus, in season first (Phase 40).
  {
    path: 'occasions',
    title: 'Seasons and occasions',
    load: () => import('./views/occasions.js')
  },
  // 28 Nov 2026. Appended. Upkeep (Phase 46): the rebuild of chores. The
  // parked 'chores' route above is left as it was.
  { path: 'upkeep', title: 'Upkeep', load: () => import('./views/upkeep.js') },
  { path: 'upkeep-setup', title: 'Set up your home', load: () => import('./views/upkeepSetup.js') },
  { path: 'upkeep-last', title: 'When did you last…?', load: () => import('./views/upkeepLast.js') },
  { path: 'upkeep-guide', title: 'Do it with me', load: () => import('./views/upkeepGuide.js') },
  { path: 'upkeep-log', title: 'What did you do?', load: () => import('./views/upkeepLog.js') },
  { path: 'upkeep-week', title: 'Upkeep: week', load: () => import('./views/upkeepWeek.js') },
  { path: 'upkeep-rooms', title: 'Upkeep: rooms', load: () => import('./views/upkeepRooms.js') },
  { path: 'upkeep-room', title: 'A room', load: () => import('./views/upkeepRoom.js') },
  // 1 Dec 2026: your pets' jobs, and jobs for a time of year.
  { path: 'upkeep-pets', title: 'Your pets', load: () => import('./views/upkeepPets.js') },
  { path: 'upkeep-stopped', title: 'Jobs you’ve stopped', load: () => import('./views/upkeepStopped.js') },
  { path: 'upkeep-year', title: 'Times of year', load: () => import('./views/upkeepYear.js') },
  { path: 'upkeep-seasons', title: 'Upkeep: seasons', load: () => import('./views/upkeepSeasons.js') },
  { path: 'upkeep-job', title: 'A job', load: () => import('./views/upkeepJob.js') },
  // 28 Nov 2026. Appended (Phase 46b): a job's steps, for Do it with me.
  { path: 'upkeep-steps', title: 'Steps', load: () => import('./views/upkeepSteps.js') },
  // 29 Nov 2026. Appended: plan for an occasion (Hearth).
  { path: 'upkeep-occasion', title: 'Plan for an occasion', load: () => import('./views/upkeepOccasion.js') },
  // 29 Nov 2026. Appended: a ready meal (a branded pack) as one of your meals.
  { path: 'ready-meal', title: 'Add a ready meal', load: () => import('./views/readyMeal.js') },
  // 30 Nov 2026. Appended: Lists, the notebook the plan starts from.
  { path: 'plan-lists', title: 'Lists', load: () => import('./views/planLists.js') },
  { path: 'plan-list', title: 'A list', load: () => import('./views/planList.js') },
  // 30 Nov 2026. Appended: the next seven days, day by day.
  { path: 'plan-days', title: 'The next seven days', load: () => import('./views/planDays.js') },
  // 4 Dec 2026. Appended: a meal is a plate, and its one recipe.
  { path: 'plan-plate', title: 'A meal', load: () => import('./views/planPlate.js') },
  { path: 'plan-cook', title: 'The meal, in order', load: () => import('./views/planCook.js') },
  { path: 'link', title: 'Link your home', load: () => import('./views/linkAccept.js') },
  { path: 'linked-home', title: 'Linked home', load: () => import('./views/linkedHome.js') },
  { path: 'my-menu', title: 'Your menu', load: () => import('./views/myMenu.js') }
];

export function findRoute(path) {
  return routes.find(r => r.path === path);
}
