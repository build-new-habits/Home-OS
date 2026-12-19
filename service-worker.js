// service-worker.js — 19 Dec 2026 v242
// v242: cache v330, Send this list: the text day by day, Send or Download as text (planList v16); components.css v142.
// v241: cache v329, Find a recipe on a list (planList v15, planLists v9, recipeEditor v9); Find a recipe on the plate works (detailSheet v5, planPlate v15).
// v240: cache v328, shopping days are dates (components/shopDays.js, new; shopTrips v5, listWindow v4, kitchenShop v26); lists sort by date and sit in Kitchen too (planList v14, kitchen v10); Plan goes back four weeks (planHome v10); components.css v141.
// v239: cache v313, Seasons has a row on Upkeep.
// v238: cache v312, friction trace on Shop, Upkeep and Lists: every back link goes where you came from (cameFrom v2, app v13); pantry pages and Add to the list have a way back; The week and Seasons are pages, not tabs; one big button on Upkeep and a list.
// v237: cache v311, cooking names read well ("butter", not "block butter"; lib/stepWords v2).
// v236: cache v310, timeline step names match the recipe (lib/stepWords.js, new; planCook v4, recipe v34); the recipe says who it's for; the plate's number follows its sheet (planPlate v14).
// v235: cache v309, friction fixes: back goes where you came from (lib/cameFrom.js, new; recipe v33, app v12); one door per meal (data/mealDoor.js, new; planPlate v13, kitchen v9, kitchenToday v25).
// v234: cache v308, Make it a meal on a recipe — sides ticked, drinks to match (data/drinkPairing.js, components/recipeMeal.js, new; goesWith v3, recipe v32).
// v233: cache v307, one recipe on the plate opens that recipe (planPlate v12); the timeline says the plate's portions (planCook v3).
// v232: cache v306, diet tag fixes (vegetarian Worcestershire, rice noodles, soy sauce, maple syrup).
// v231: Healthy meals, Bake & make and the card marks (data/recipeTags.js, data/upgradeLink.js, new; library v12, recipe v27, hearth v9, views/hearth v4; components.css v138). Shell v279.
// v230: ideas lists (components/addToListSheet.js, new; planLists, planPlate v4, planList v9, recipe v26, menu v4). Shell v278.
// v229: + My menu and a smarter dish picker (lib/menuMatch.js, components/addToMenuSheet.js, new; myMenu v2, menu v3, recipe v25). Shell v277.
// v228: your own menus (data/myMenus.js, views/myMenu.js, new; occasions, menu v2, routes v25, hearth; migration 047). Shell v276.
// v227: how many a meal is for (lib/cookFor.js, components/cookForSection.js, new; planPlate v3, mealPlan v12, settings v27). Shell v275.
// v226: linked homes (data/linkedHomes.js, lib/linkRoutes.js, views/linkedHome.js, views/linkAccept.js, components/linkedHomesSection.js, components/sentMealsCard.js, new; settings v26, kitchen v7, hearth v8, routes v24; migration 046). Shell v274.
// v225: Hearth round: Free plans for one (mealPlan v11); use-by from what a food is (lib/useBy.js), probably due (data/buyHistory.js), send a meal (planCook v2); kitchenShop v20. Shell v273.
// v224: shopping days for an event list (data/eventShopping.js, new; planLists v6, planList v8, planShopping v7; migration 045). Shell v272.
// v223: the Basics (data/recipe_library/basics.json, 139) and 36 new how-tos (data/techniques.json); planPlate v2, plate v2, hearth v7, library v11. Shell v271.
// v222: parts of recipes (data/recipe_library/parts.json, scripts/build_parts.py); recipeLibrary v12, library v10, recipe v24. Shell v270.
// v221: plate items reach Shop (mealIdeas v4); smart choice on Shop (lib/smartChoice.js, data/smartChoice.js, new; kitchenShop v19; planShopping v6). Shell v269.
// v220: a meal is a plate (views/planPlate.js, views/planCook.js, lib/plate.js, new; planHome v4 with calendar and swipe; routes v23). Shell v268.
// v219: Plan moves a week at a time and takes sides (planHome.js v3, mealIdeas.js v2, components.css v127). Shell v267.
// v218: detailSheet.js v4 — one sheet can open another (Move to another day). Shell v266.
// v217: recipeDetail.js v2 — the time is never shown twice on a step. Shell v265.
// v216: recipe photos, set 14 — 39 everyday dishes (data/recipe_images.json). Shell v263.
// v215: recipe photos, set 13 — 40 everyday dishes (data/recipe_images.json). Shell v262.
// v214: recipe photos, set 12 — 40 drinks and everyday dishes (data/recipe_images.json). Shell v261.
// v213: recipe detail batch 2 (25 recipes); mealSteps.js v7 — "2 tbsp of the 60 ml olive oil". Shell v260.
// v212: recipe photos, set 10 — 40 sides and drinks (data/recipe_images.json). Shell v259.
// v211: full-detail recipes — lib/recipeDetail.js, data/techniques.json; recipe page, cook mode, settings, recipeLibrary. Shell v258.
// v210: recipe photos, set 09 — 40 Christmas sides (data/recipe_images.json). Shell v257.
// v209: recipe photos, set 08 — 40 puddings and sides (data/recipe_images.json). Shell v256.
// v208: recipe photos, set 07 — 40 Christmas puddings (data/recipe_images.json). Shell v255.
// v207: recipe photos, set 06 — 40 Christmas puddings (data/recipe_images.json). Shell v254.
// v206: recipe photos, set 05 — 40 starters and puddings (data/recipe_images.json). Shell v253.
// v205: recipe photos, set 04 09-10 (data/recipe_images.json). Shell v252.
// v204: recipe photos, set 04 01-08 (data/recipe_images.json). Shell v251.
// v203: recipe photos, set 03 — 40 Christmas starters (data/recipe_images.json). Shell v250.
// v202: recipe photos, set 02 — 40 Christmas mains and starters (data/recipe_images.json). Shell v249.
// v201: recipe photos, set 01 — 40 Christmas mains (data/recipe_images.json). Shell v248.
// v200: recipe photos, set 11 — 40 Christmas drinks (data/recipe_images.json). Shell v247.
// v199: recipe photos, batch 011 01-04, the first grid (data/recipe_images.json). Shell v246.
// v198: recipe photos, batch 010 (data/recipe_images.json). Shell v245.
// v197: recipe photos, batch 009 04 and 06 (data/recipe_images.json). Shell v244.
// v196: recipe photos, batch 009 (8 of 10) (data/recipe_images.json). Shell v243.
// v195: recipe photos, batch 008 01-03 (data/recipe_images.json). Shell v242.
// v194: recipe photos, batch 008 04-10 (data/recipe_images.json). Shell v241.
// v193: recipe photos, batch 007 — ten Christmas dishes (data/recipe_images.json). Shell v240.
// v192: recipe photos, batch 006 — ten Christmas dishes (data/recipe_images.json). Shell v239.
// v191: recipe photos, batch 005 — ten Christmas dishes (data/recipe_images.json). Shell v238.
// v190: Upkeep, your home your way — rooms you name, add and remove; your pets and their jobs; times-of-year jobs (data/upkeep/extras.json, migration 042). Shell v237.
// v189: Upkeep Today built to the canvas; every fold starts folded. Shell v236.
// v188: Upkeep — Start at the top; week days fold, today marked; "How tidy" named plainly; each job's pace shown in its room. Shell v235.
// v187: fix — the Seasons job list was squashed by a tick style meant for Today. Shell v234.
// v186: taking turns (Hearth); shopping together — split the list, who got it. Shell v233.
// v185: sharing — the board, done by whom, how we share jobs, Who does it. Shell v232.
// v184: Upkeep your say — how clean is fine per room, how often in one tap, move or not today, choose jobs and Upkeep fills the rest. Shell v231.
// v183: wave 3 — Fill and day nutrition inside Plan, gentle motion, a quiet celebration. Shell v230.
// v182: wave 2 part 2 — Shop to buy switch, + Add, round ticks, extras under •••; Upkeep jobs as tick rows. Shell v229.
// v181: wave 2 — brand type (Newsreader, Inter, Easier-to-read letters), shared head and rows, Kitchen rebuilt, Shop and Upkeep heads. Shell v228.
// v180: quality wave 1 — calm Today, lists first, fresh-only Use soon, title focus ring for keyboards only, updated notice. Shell v227.
// v179: Plan one day at a time (views/planHome.js); Fill the week, day nutrition, hidden and 4th+ lists are Hearth. Shell v226.
// v178: Edit beside a list name; dated starters near their date; no Eaten ticks. Shell v225.
// v177: Plan opens on lists and the next seven days (planDays v7, planThisWeek v5). Shell v224.
// v176: recipe photos, batch 004 — ten Christmas dishes (data/recipe_images.json). Shell v223.
// v175: recipe photos, batch 003 — ten Christmas dishes (data/recipe_images.json). Shell v222.
// v174: recipe photos, batch 002 — ten more Christmas dishes (data/recipe_images.json). Shell v221.
// v173: recipe photos, batch 001 — ten Christmas mains (data/recipe_images.json; assets/recipes/*.webp are not precached). Shell v220.
// v172: Upkeep, the planning way — choose chores on the week, move, next week, put back, swap; Today follows; a things-list item as a job (data/upkeepMoves.js v1, new; choreCoach v6; upkeepWeek; upkeep v6; kitchenToday v20; planList v5). Shell v219.
// v171: sharing the work — who's cooking, who's doing the shop (data/claims.js v1, new; shopTrips v4; planDays v6; kitchenShop v16). Shell v218.
// v170: the household layer — who can see a list, things lists, shared ticks and trips (planLists v5, planList v4, planLists view v3, prepJobs v2, shopTrips v3, kitchenShop v15, recipe v22). Shell v217.
// v169: Use this list again; who's in per day; the shopping list follows every plan change from Lists and Days (planLists v4, planList v3, planDays v5, hearth.js). Shell v216.
// v168: Free is a notebook, Hearth thinks ahead — Before your meals and the fresh question are Hearth's, with one quiet line on Free (hearth.js, shopTrips v2, kitchenShop v14, planDays v4, kitchenToday v19). Shell v215.
// v167: shopping trips and Send to someone (data/shopTrips.js v1, new; kitchenShop v13). Shell v214.
// v166: Before your meals — soak, defrost, marinate, buy fresh (lib/prepAhead.js v1, data/prepJobs.js v1, components/prepList.js v1, new; planDays v3; kitchenToday v18). Shell v213.
// v165: cooked, not eaten yet — the fridge and freezer in the pool (data/planLists.js v3, views/planDays.js v2). Shell v212.
// v164: The next seven days, day by day, with the pool (views/planDays.js v1 and components/daySheet.js v1, new; planLists v2; planList v2; planLists view v2; kitchenPlan; routes v21; navConfig v20). Shell v211.
// v163: Lists — the notebook the plan starts from (data/planLists.js v1, views/planLists.js v1 and views/planList.js v1, new; routes v20; navConfig v19; recipe v21). Shell v210.
// v162: the macro audit — raw chicken, meat on the bone, duck and goose, tins drained, tins read as tins (food_reference v7, ownRecipe v9, ingredientMatch v3, nutritionRepair v5, kitchenMeasures v2). Shell v209.
// v161: ideas on the plan without a recipe (data/mealIdeas.js v1, new; kitchenPlan v18; planChoose v5; mealPicker v7). Shell v208.
// v160: plan any week with dates, Going out (data/goingOut.js v1, new), Future plans weeks ahead, Favourites and usuals on Shop. Shell v207.
// v159: Add a ready meal (views/readyMeal.js v1, new; mealsHome v6; meals v36; routes v19). Shell v206.
// v158: whole fish, plum tomatoes, bracket weights (food_reference v6, ownRecipe v8, ingredientMatch v2, nutritionRepair v4). Shell v205.
// v157: plan weeks ahead and for occasions (views/upkeepOccasion.js v1 and lib/occasions.js v1, new; upkeepWeek v3; choreCoach v5; routes v18). Shell v204.
// v156: Upkeep planning — time each day, monthly week, one-offs, season a week ahead (choreCoach v4, data/upkeep v2, views upkeep v5, upkeepWeek v2, upkeepJob v4). Shell v203.
// v155: Upkeep "These can wait" in folded groups (views/upkeep.js v4, lib/choreCoach.js v3). Shell v202.
// v154: spoons in quarter teaspoons and half tablespoons (lib/units.js v9). Shell v201.
// v153: saved recipes tidied once (data/recipeRepair.js v1, new); Import a recipe at the top of Meals and My meals (views/mealsHome.js v5, views/meals.js v35). Shell v200.
// v152: every recipe amount says what it is of (views/recipe.js v20, data/ownRecipe.js v7, data/meals.js v12, data/plannedIngredients.js v2). Shell v199.
// v151: Hearth price £3.99 / £34.99 and an Upkeep row (views/hearth.js v2, data/hearth.js v4). Shell v198.
// v150: text size (data/settings.js v10, views/settings.js v24, app.js v8, tokens.css v4); Kitchen in the bar where Meals was (navConfig.js v17, views/kitchen.js v5). Shell v197.
// v149: Phase 46b — kitchen links and sharing (lib/choreCoach.js v2, views/upkeep.js v3, upkeepJob.js v3, upkeepRoom.js v2, components/upkeepParts.js v2), views/upkeepSteps.js, Today leads with Upkeep outside tea time (kitchenToday.js v16); components.css v109. Shell v196.
// v148: Phase 46 — Upkeep: lib/choreCoach.js, data/upkeep.js, components/upkeepParts.js, ten views, data/upkeep/templates.json and packs.json; Pantry card in Shop; components.css v108. Shell v195.
// v147: Phase 45 — AI recipe import (Hearth): data/aiImport.js. Phase 44 doubled the recipes (v193). Shell v194.
// v146: Phase 43 — how it's cooked: data/cookingMethods.js; Microwave recipes (14). Shell v192.
// v145: Phase 42 — a month either side of a season; Coming up next month. Shell v191.
// v144: Phase 41 — seasons in Shape my week and Fill the week: data/seasons.js. Shell v190.
// v143: Phase 40 — seasons and occasions: views/occasions.js; nine new recipe files and menus (fetched on demand); 21 season foods in food_reference.json. Shell v189.
// v142: Phase 39 — Help me choose: data/mealCoach.js, data/mealCoachLoad.js, views/mealCoach.js, views/mealCoachResults.js. Shell v188.
// v141: Phase 38d — the chefs' Christmas batch (558 recipes, 130 menus, 22 new foods); a new cache so phones fetch the new library on their next open. Shell v187.
// v140: Phase 38 — Christmas recipes and menus (data/menus.js, views/menus.js, views/menu.js); world pantry in food_reference.json v5; recipe_library/index.json (334 recipes). Shell v186.
// v139: Phase 37 — data/weekShaper.js, data/weekShape.js, views/weekShaper.js. Shell v185.
// v138: Phase 36b — data/favourites.js, views/shopFavourites.js. Shell v184.
// v137: Phase 36a, Hearth — data/hearth.js, components/hearthCard.js, views/hearth.js. Shell v183.
// v136: Phase 35, shopping list sections — lib/shopSections.js. Shell v182.
// v135: Phase 34, quick kitchen — views/recipeCheck.js, views/mealsHome.js, data/ingredientMatch.js, lib/kitchenMeasures.js. Shell v181.
// v134: Phase 33, share a recipe in — share.html, js/share.js, views/recipeImport.js, data/recipeImport.js; share.html served from cache whatever its query. Shell v180.
// v133: shopping from a planned meal's recipe — Got it / Have some (data/plannedHave.js). Shell v179.
// v132: Make a plate: tick crudités, dips and nibbles, see the nutrition add up, save it as a meal Shell v178.
// v131: Grab and go: 68 shop-bought sandwiches, wraps, bakes, salads and a mini deep-dish cheese pizza; vegan offered only when something changes Shell v177.
// v130: updates arrive on the next return to the app (lib/updates.js). Shell v176.
// v129: Clear the list, and Add everything from the plan. Shell v175.
// v128: search over 10,000 foods and shop products (data/foodSearch.js, data/usda.json); plant-based and protein foods. Shell v174.
// v127: your food week starts on the day you choose (lib/foodWeek.js). Shell v173.
// v126: everyday foods in the reference; nutrition filled in by itself (data/nutritionRepair.js, views/nutritionFixes.js); recipe amounts checked. Shell v172.
// v125: Find nutrition from the UK food tables (data/cofid.js, data/cofid.json, components/nutritionFinder.js). Shell v171.
// v124: every ingredient row sends display_text and sort_order (live columns from 13 Sep). Shell v170.
// v123: nutrition and the list read only the planned meals' ingredients and repair library meals left empty (data/plannedIngredients.js); readAll survives smaller caps; typed drinks counted. Shell v169.
// v122: Try it on this phone (lib/localClient.js). Shell v168.
// v121: fibre from the food reference; Grid and Day by day. Shell v167.
// v120: a calmer Today (portions in one line, the drinks you use); oven temperatures with fan and gas (lib/oven.js). Shell v166.
// v119: first run asks who you cook for; days from today in the right week. Shell v165.
// v118: Fill the week for me (data/weekIdeas.js); the list is for meals still to come (data/listWindow.js); Plan looks ahead at the weekend. Shell v164.
// v117: a shopping list in things you buy (lib/buyable.js). Shell v163.
// v116: portion chips for each head count. Shell v162.
// v115: portions and pantry once (data/portions.js, data/pantryTaken.js, data/homeMade.js,
// components/portionsControl.js, components/spareSheet.js). Shell v161.
// v114: drinks — beer, wine, spirit, cocktail. Shell v160.
// v113: lib/readAll.js — ingredients and foods past 1,000 rows. Shell v159.
// v112: drinks (data/drinks.js, components/drinksQuickAdd.js). Shell v158.
// v111: Eaten tick (data/eaten.js, components/eatenTick.js). Shell v157.
// v110: pantry by kind (data/shelves.js, data/foodShelves.js, components/shelfPicker.js). Shell v156.
// v109: Today tomorrow; recipes quick filters. Shell v155.
// v108: plan list view. Shell v154.
// v107: cook mode timers and ingredients; counted names. Shell v153.
// v106: lib/foodNames.js. Shell v152.
// v105: recipe servings follow the household; Bought everything. Shell v151.
// v104: views/pantry/start.js; list sharing; needsAmount. Shell v150.
// v103: data/dietSwitch.js. Shell v149.
// v102: recipe photos (data/recipeImages.js, components/recipePhoto.js, data/recipe_images.json). Shell v148.
// v101: data/localRecipes.js. Shell v147.
// v100: food_reference.json (+5 foods) and recipe_library/index.json (214 recipes). Shell v146.
// v99: recipe_library/index.json (193 recipes: starters and puddings). Shell v145.
// v98: data/courses.js. Shell v144.
// v97: food_reference.json (+2 foods, tea bags brewed) and recipe_library/index.json (175 recipes). Shell v143.
// v96: components/leftoverSheet.js. Shell v142.
// v95: food_reference.json (+8 foods) and recipe_library/index.json (146 recipes) changed. Shell v141.
// v94: views/recipeEditor.js, data/ownRecipe.js. Shell v140.
// v93: views/tonight.js. Shell v139.
// v92: data/recipeCoverage.js. Shell v138.
// v91: components/itemSheet.js, data/swaps.js. Shell v137.
// v90 (K8): views/kitchenShop.js. Shell v136.
// v89 (K6): views/kitchenPlan.js. Shell v135.
// v88 (K7): kitchenToday.js, components/mealGlyph.js, components/nutritionBars.js. Shell v134.
// v87 (K3): three self-hosted font files. Shell v133.
// v86 (kitchen rebuild K4/K5): TWO new paths, js/data/nutrition.js and
// js/views/recipe.js. food_reference.json v3 (fibre). Shell v132.
// v85 (worklist G1): ONE new path, js/views/meals/ingredients.js.
// meals.js 1,777 -> 1,164. Four of seven features extracted.
// v84 (worklist G1): ONE new path, js/views/meals/method.js.
// meals.js 2,123 -> 1,777.
// v83 (worklist G1): TWO new paths — js/views/meals/library.js and
// js/views/meals/cookNow.js. meals.js 2,421 -> 2,123.
// v82 (worklist F2/F3/F4): empty states, page icons across six screens,
// calendar event kinds by shape — lib/icons.js v4, views/calendar.js v3,
// shopping/meals/mealPlan/pantry/foods headings.
// v81 (worklist F1/F5/F6/F7/F8/F10): undo on step and member removal, the
// claim step in the Foods scan, the food link landing on the food, the cell
// split prompt, a resumable first run, and ticking off inside Plan The
// Week — views/foods.js v6, meals.js v26, mealPlan.js v5, settings.js v17,
// firstRun.js v3, planWeek.js v2.
// v80 (worklist E2/E8): 10 special-tier recipes (library 100 -> 110) and
// bulk shopping reminders — views/pantry.js v17.
// v79 (worklist E1/E3/E4/E5/E6): settings grouping, rotation mode, pantry
// search first, freshness per location, cooking lowers a level —
// views/settings.js v16, views/pantry.js v16, views/meals.js v25,
// data/restock.js v3, data/settings.js v9, components.css v51.
// v78 (worklist D1): ONE new path, js/data/cost.js. Prices —
// data/foods.js v5, data/shopping.js v3, views/foods.js v5,
// views/shopping.js v9, components.css v50.
// v77 (worklist C2/C3/C7/C9): alternatives, option names, reference foods
// in the picker, method notes — views/meals.js v24, data/meals.js v7,
// components.css v49.
// v76 (worklist C1/C4/C8/C10): dietary filter, dietary notes, in-place step
// editing, cook-for-a-number — views/meals.js v23, views/mealPlan.js v4,
// data/mealPlan.js v3, components.css v48.
// v75 (worklist B1/B2): tins not grams — lib/units.js v5,
// data/mealSteps.js v2, data/foodReference.js v2, views/foods.js v4,
// components.css v47.
// v74 (worklist A3): water and exercise reminders restored —
// lib/notify.js v3, views/dashboard.js v6, views/settings.js v14.
// v73 (worklist A2): the health screens — lib/icons.js v3, views/water.js
// v3, weight.js v5, exercises.js v5, health.js v4, components.css v46.
// v72: recipe library made findable (views/meals.js v22, navConfig v9) and
// worklist A1 — focus areas (bottomNav v3, firstRun v2, settings v13).
// v71: no code change — gate 9 added to the harness.
// v70 (Phase 32 part two): notificationclick handler, and delivery moved to
// registration.showNotification() — the v1 constructor does not work on
// Android at all, so Phase 32 shipped delivering nothing on a phone.
// v69 (Phase 31 part three): no path changes. Levels go stale —
// data/pantry.js v7, data/pantryMatch.js v3, lib/shortfall.js v5,
// views/pantry.js v15.
// v68 (Phase 30): no path changes. Household invites —
// data/household.js v2, views/settings.js v11, components.css v43.
// v67 (Phase 31 part two): no path changes. The stock sweep —
// views/pantry.js v14, components.css v42.
// v66 (Phase 31): no path changes. Bumped for rough pantry levels —
// data/pantry.js v6, data/pantryMatch.js v2, lib/shortfall.js v4,
// views/pantry.js v13, components.css v41.
// v65 (Phase 32): ONE new path, js/lib/notify.js. Bumped for
// views/settings.js v10, views/pantry.js v12, data/listSync.js v3.
// v64: recipe library 10 -> 100 across 14 cuisine files. Only index.json is
// precached; the cuisine files are still fetched on demand, which is why
// growing the library tenfold costs the precache nothing.
// v63 (Phase 25): ONE new path, js/data/staples.js. Also bumped for
// food_reference.json v2 (241 entries, +31 drinks and non-food),
// data/pantry.js v5, data/listSync.js v2, views/pantry.js v11,
// views/shopping.js v8.
// v62 (Phase 29): ONE new path, js/lib/dom.js. Twelve views changed to
// import from it rather than carrying their own copy.
// v61 (Phase 28, part two): no path changes. Bumped for the visual pass —
// lib/icons.js v2, views/health.js v3, kitchen.js v3, chores.js v5,
// pantry.js v10, components.css v40.
// v60 (Phase 28): ONE new path, js/components/emptyState.js. Also bumped
// for views/signin.js v2, health.js v2, calendar.js v2, exercises.js v4,
// weight.js v3, holidays.js v4, meals.js v21, shopping.js v7,
// components.css v39.
// v59 (Phase 27): ONE new path, js/views/firstRun.js. Also bumped for
// routes.js v4, navConfig.js v7, views/dashboard.js v5,
// views/settings.js v9, data/settings.js v7, components.css v38.
// v58 (Phase 23): no path changes. Bumped for the pantry restructure —
// views/pantry.js v9 and components.css v37.
// v57 (Phase 22): ONE new path, js/data/listSync.js. Also bumped for
// toast.js v2, restock.js v2, cookMode.js v2, views/mealPlan.js v3,
// views/shopping.js v6, views/meals.js v20, components.css v35.
// v56 (Phase 24): ONE new path, js/views/planWeek.js. Also bumped for
// routes.js v3, navConfig.js v6, views/dashboard.js v4, components.css v34.
// v55 (Phase 26): ONE new path, js/lib/icons.js. Bumped for tokens.css v2 —
// the first revision to that file since July — plus components.css v33,
// app.js v5, views/pantry.js v8 and views/settings.js v8.
// v54 (Phase 16): TWO new paths — js/data/recipeLibrary.js and
// data/recipe_library/index.json. The CUISINE FILES ARE NOT PRECACHED:
// the precache is all-or-nothing, and putting a growing library inside it
// would mean one bad path breaks the entire app. They are fetched on
// demand when the library panel is opened.
// v53 (Phase 14): ONE new path, js/data/pantryMatch.js. Also bumped for
// views/meals.js v18 and components.css v31.
// v52 (Phase 20): no path changes. Bumped for who-is-eating —
// data/mealPlan.js v2, views/mealPlan.js v2, lib/shortfall.js v3,
// views/shopping.js v5, components.css v30.
// v51 (Phase 19): no path changes. Bumped for ingredient options —
// data/meals.js v6, views/meals.js v17, lib/shortfall.js v2,
// components.css v29.
// v50 (Phase 15): TWO new paths — js/data/mealSteps.js and
// js/components/cookMode.js. Also bumped for views/meals.js v16,
// data/meals.js v5 and components.css v28.
// v49 (Phase 13): TWO new paths — js/data/foodReference.js and
// data/food_reference.json. The JSON is precached deliberately: it is the
// thing that makes the food form useful with no signal, and it is one file.
// v48: no path changes. Bumped for views/pantry.js v7 — the pantry FORM
// label now uses item_label, which v47 missed.
// v47 (Phase 12): no path changes. Bumped for pack labels — lib/units.js v4,
// data/foods.js v4, data/pantry.js v4, data/shopping.js v2, views/foods.js
// v2, views/pantry.js v6, views/shopping.js v4, views/meals.js v14.
// v46 (Phase 18): ONE new path, js/data/household.js. Also bumped for
// views/settings.js v7, data/settings.js v5 and components.css v26.
// v45: no path changes. Bumped for the conversion-factor prompt —
// views/meals.js v13, data/meals.js v4, components.css v25.
// v44 (Phase 11): THREE new paths — js/data/foodClaim.js, js/data/restock.js
// and js/components/claimDialog.js. The precache is all-or-nothing, so all
// three were verified to return 200 before this was bumped.
// v43: no path changes. Bumped for views/meals.js v12 — the open panel now
// rebuilds when the meal changes.
// v42: no path changes. Bumped for views/meals.js v11 — ingredients can be
// created from the recipe.
// v41: no path changes. Bumped for the Phase 9 dashboard — views/dashboard.js
// v3 and components.css v23.
// v40: no path changes. Bumped for the holiday bridge and the per-recipe
// stock check — views/holidays.js, views/meals.js v10, lib/shortfall.js.
// v39: TWO new paths — lib/shortfall.js and data/shopping.js. The shopping
// list stub is replaced by the real view (same path, new content).
// v38: no path changes. Bumped for use_by (revision 7) — data/pantry.js v3,
// views/pantry.js, lib/openFoodFacts.js pack-size parsing.
// v37: no path changes. Bumped for the holidays rework — views/holidays.js
// v3, data/holidays.js, components.css v21.
// v36: ONE new path, js/views/foods.js — the library is its own page.
// v35: no path changes. Bumped for the recipe rework — views/meals.js v9,
// data/meals.js v3, components.css v20.
// v34: ONE new path, js/views/mealPlan.js — the weekly plan is its own page.
// v33: no path changes. Bumped for the chores rework — views/chores.js v4,
// lib/rrule.js v2, components.css v19.
// v32: ONE new path, js/views/kitchen.js.
// v31: no path changes. Bumped for dashboard v2 (one-tap water, curated
// link list), navConfig v2 and components.css v18.
// v30: FOUR new paths — navConfig.js, data/completions.js,
// views/calendar.js, views/health.js. The calendar becomes its own page and
// Health absorbs exercises/weight/water in the bottom bar.
// v29: no path changes. Bumped for views/settings.js v6, which reports the
// installed build so an out-of-date device can be identified by looking.
// v28: ONE new path, js/components/detailSheet.js. Also fixes install() to
// fetch every precache entry with { cache: 'reload' } — see the comment on
// the install listener. A precache that trusts the HTTP cache can freeze a
// mix of old and new files, which is exactly what shipped in v27.
// v27: no path changes. Bumped for the pantry rework — views/pantry.js v3,
// data/pantry.js v2, components.css v15 all changed content.
// v26: no path changes. CACHE_NAME bumped because css/base.css content
// changed (the global [hidden] rule). Bumping on precached *content*
// changes, not just script changes, is the standing rule.
// v25: ONE new path, js/components/scannerDialog.js — the scanner dialog
// extracted from views/meals.js so the pantry can scan a shelf too.
// v24 (Phase 7, part one): ONE new path, js/data/pantry.js.
// js/views/pantry.js was already listed as a Phase 2 stub.
// v23: no path change — bumped for the category sentinel and select spacing.
// v22: no path change — bumped for the scan category confirmation and the
// inline conversion-factor prompt.
// v21: no path change — bumped for the food category controls and the
// searchable grouped picker (data/foods.js v3, views/meals.js v5,
// components.css v11).
// v20: no path change — bumped for views/meals.js v4 (the quantity input
// min/step fix; every round number was unenterable).
// v19: no path change — bumped for schema revision 4 (ingredient units and
// food conversion factors) touching data/meals.js, data/foods.js,
// views/meals.js and components.css.
// v18 (Phase 8): ONE new path, js/data/holidays.js. js/views/holidays.js
// was already listed as a Phase 2 stub, and work location lives inside
// data/calendar.js rather than a module of its own, so the count goes
// 49 -> 50 rather than the 51 the brief estimated.
// v17: no path change — bumped for data/calendar.js v2 and views/chores.js
// v3 (the calendar_events event_type filter).
// v16: no path change — bumped for views/meals.js v2 (barcode validation
// feedback and focus restoration). CACHE_NAME must be bumped on any
// precached CONTENT change, not only when this script changes, or the old
// meals.js is served from cache forever (standing rule 3).
// Precaches only real Home-OS shell files (behavioural principle 10:
// every daily-use screen must open offline). No path from any other
// project belongs in this list — ever.
//
// v7: adds the two new Phase 5 data modules (js/data/weight.js,
// js/data/water.js). js/views/weight.js and js/views/water.js were already
// listed as Phase 2 stubs, so only their content changed — no new entry
// needed for them. CACHE_NAME bumped per the standing rule: bump on any
// precached *content* change, even when this script's own logic is
// untouched, or install never re-runs and stale files keep being served
// (see PHASE3_HANDOFF.md bug #3).
//
// v15 (Phase 6): SIX new paths — js/lib/barcode.js, js/lib/openFoodFacts.js,
// js/vendor/zxing-upcean.js, js/data/foods.js, js/data/meals.js and
// js/data/mealPlan.js. js/views/meals.js was already listed as a Phase 2
// stub, so only its content changed. Every new path must return 200 or the
// whole precache install fails silently and the shell stays on v14.
//
// zxing-upcean.js is precached even though it is dynamically imported and
// most devices never load it: the fallback exists FOR the offline case, and
// an engine fetched on demand from a network that is not there is no
// fallback at all.
//
// v14: no path change — bumped for views/water.js v3 (optimistic logging).
//
// v13: no path change — bumped for the views/settings.js ReferenceError
// fix. The broken file is precached, so without a bump the settings screen
// would stay broken no matter what was deployed.
//
// v12: adds js/lib/net.js (offline + timeout guards). NEW path — must 200
// or the entire precache install fails.
//
// v11: no path change — bumped for the supabaseClient.js detectSessionInUrl
// fix. This one matters more than most: the old client is precached, so
// without a bump the browser would keep serving the broken auth config and
// the magic link would keep failing no matter what was deployed.
//
// v10: adds js/views/signin.js (sign-in UI extracted out of app.js so auth
// can change without editing a write-once gating file). New path, so this
// MUST be verified to 200 or the whole precache install fails.
//
// v9: no path list change — bumped for the css/components.css v6 control-
// border fix and the views/weight.js + views/water.js cleanup. Standing
// rule 3 again: content changed, so the cache generation changes.
//
// v8: no path list change — bumped because js/data/settings.js and
// js/views/settings.js changed content (change-password form). Standing
// rule 3: bump on any precached *content* change or install never re-runs
// and the old settings screen keeps being served from cache indefinitely.
//
// Precache is all-or-nothing: cache.addAll() rejects the whole install if
// any single path 404s, so every path below must be verified to return 200.
const CACHE_NAME = 'home-os-shell-v330';
const SCOPE = self.registration.scope; // e.g. https://<user>.github.io/Home-OS/
const SHELL_FILES = [
  './js/lib/choreCoach.js',
  './js/data/upkeep.js',
  './js/components/upkeepParts.js',
  './js/views/upkeep.js',
  './js/views/upkeepSetup.js',
  './js/views/upkeepLast.js',
  './js/views/upkeepGuide.js',
  './js/views/upkeepLog.js',
  './js/views/upkeepWeek.js',
  './js/views/upkeepOccasion.js',
  './js/lib/occasions.js',
  './js/views/upkeepRooms.js',
  './js/views/upkeepRoom.js',
  './js/views/upkeepSeasons.js',
  './js/views/upkeepJob.js',
  './js/views/upkeepSteps.js',
  './data/upkeep/templates.json',
  './data/upkeep/packs.json',
  './data/upkeep/extras.json',
  './js/data/cookingMethods.js',
  './js/lib/recipeDetail.js',
  './data/techniques.json',
  './js/data/seasons.js',
  './js/views/occasions.js',
  './js/data/mealCoach.js',
  './js/data/mealCoachLoad.js',
  './js/views/mealCoach.js',
  './js/views/mealCoachResults.js',
  './js/data/menus.js',
  './js/views/menus.js',
  './js/views/menu.js',
  './js/data/favourites.js',
  './js/views/shopFavourites.js',
  './js/data/weekShaper.js',
  './js/data/weekShape.js',
  './js/views/weekShaper.js',
  './js/data/hearth.js',
  './js/components/hearthCard.js',
  './js/views/hearth.js',
  './js/lib/shopSections.js',
  './js/views/recipeCheck.js',
  './js/views/mealsHome.js',
  './js/views/readyMeal.js',
  './js/data/planLists.js',
  './js/views/planLists.js',
  './js/views/planList.js',
  './js/views/planDays.js',
  './js/views/planHome.js',
  './js/views/planPlate.js',
  './js/views/planCook.js',
  './js/lib/plate.js',
  './js/lib/cameFrom.js',
  './js/lib/stepWords.js',
  './js/lib/smartChoice.js',
  './js/data/smartChoice.js',
  './js/data/eventShopping.js',
  './js/lib/useBy.js',
  './js/data/buyHistory.js',
  './js/data/linkedHomes.js',
  './js/lib/linkRoutes.js',
  './js/lib/cookFor.js',
  './js/data/myMenus.js',
  './js/views/myMenu.js',
  './js/lib/menuMatch.js',
  './js/components/addToMenuSheet.js',
  './js/components/addToListSheet.js',
  './js/components/cookForSection.js',
  './js/views/linkedHome.js',
  './js/views/linkAccept.js',
  './js/components/linkedHomesSection.js',
  './js/components/sentMealsCard.js',
  './js/components/shopDays.js',
  './js/components/pageHead.js',
  './js/components/fillSheet.js',
  './js/components/upkeepJobSheet.js',
  './js/data/upkeepRooms.js',
  './js/data/homeRooms.js',
  './js/views/upkeepPets.js',
  './js/views/upkeepStopped.js',
  './js/components/upkeepPace.js',
  './js/views/upkeepYear.js',
  './js/data/upkeepShare.js',
  './js/components/daySheet.js',
  './js/lib/prepAhead.js',
  './js/data/prepJobs.js',
  './js/components/prepList.js',
  './js/data/shopTrips.js',
  './js/data/claims.js',
  './js/data/upkeepMoves.js',
  './js/data/ingredientMatch.js',
  './js/lib/kitchenMeasures.js',
  './share.html',
  './js/share.js',
  './js/views/recipeImport.js',
  './js/data/recipeImport.js',
  './js/data/aiImport.js',
  './js/views/plate.js',
  './js/data/plate.js',
  './js/lib/updates.js',
  './data/usda.json',
  './js/data/foodSearch.js',
  './js/lib/foodWeek.js',
  './js/views/nutritionFixes.js',
  './js/data/nutritionRepair.js',
  './data/cofid.json',
  './js/components/nutritionFinder.js',
  './js/data/cofid.js',
  './js/data/plannedIngredients.js',
  './js/data/plannedHave.js',
  './js/lib/localClient.js',
  './js/lib/oven.js',
  './js/data/listWindow.js',
  './js/data/weekIdeas.js',
  './js/data/goesWith.js',
  './js/data/drinkPairing.js',
  './js/components/recipeMeal.js',
  './js/data/dayFeel.js',
  './js/data/toMake.js',
  './js/data/guides.js',
  './js/components/guideMe.js',
  './js/views/help.js',
  './js/data/settleUp.js',
  './js/components/lastWeekCard.js',
  './js/lib/recipeMatch.js',
  './js/data/libraryBranches.js',
  './js/lib/buyable.js',
  './',
  './index.html',
  './manifest.webmanifest',
  './404.html',
  './assets/icons/icon.svg',
  './css/tokens.css?v=330',
  './css/base.css?v=330',
  './css/components.css?v=330',
  './js/config.js',
  './js/supabaseClient.js',
  './js/vendor/supabase-js.js',
  './js/vendor/zxing-upcean.js',
  './js/app.js',
  './js/router.js',
  './js/routes.js',
  './js/navConfig.js',
  './js/lib/store.js',
  './js/lib/a11y.js',
  './js/lib/offlineQueue.js',
  './js/lib/net.js',
  './js/lib/dates.js',
  './js/lib/units.js',
  './js/lib/icons.js',
  './js/lib/dom.js',
  './js/lib/notify.js',
  './js/lib/shortfall.js',
  './js/lib/rrule.js',
  './js/lib/barcode.js',
  './js/lib/openFoodFacts.js',
  './js/data/settings.js',
  './js/data/exercises.js',
  './js/data/chores.js',
  './js/data/calendar.js',
  './js/data/completions.js',
  './js/data/shopping.js',
  './js/data/weight.js',
  './js/data/holidays.js',
  './js/data/pantry.js',
  './js/data/shelves.js',
  './js/data/foodShelves.js',
  './js/components/shelfPicker.js',
  './js/data/eaten.js',
  './js/components/eatenTick.js',
  './js/data/drinks.js',
  './js/lib/readAll.js',
  './js/data/portions.js',
  './js/data/pantryTaken.js',
  './js/data/homeMade.js',
  './js/components/portionsControl.js',
  './js/components/spareSheet.js',
  './js/components/drinksQuickAdd.js',
  './js/data/water.js',
  './js/data/foods.js',
  './js/data/meals.js',
  './js/data/goingOut.js',
  './js/data/mealDoor.js',
  './js/data/mealIdeas.js',
  './js/data/mealPlan.js',
  './js/data/household.js',
  './js/data/foodReference.js',
  './js/data/mealSteps.js',
  './js/data/pantryMatch.js',
  './js/data/recipeLibrary.js',
  './js/data/recipeTags.js',
  './js/data/upgradeLink.js',
  './data/food_reference.json',
  './data/recipe_library/index.json',
  './js/data/foodClaim.js',
  './js/data/restock.js',
  './js/data/listSync.js',
  './js/data/staples.js',
  './js/data/cost.js',
  './js/components/bottomNav.js',
  './js/components/toast.js',
  './js/components/confirmDialog.js',
  './js/components/liveRegion.js',
  './js/components/card.js',
  './js/components/disclosureRow.js',
  './js/components/actionBar.js',
  './js/components/mealPicker.js',
  './js/views/planChoose.js',
  './js/views/planWeek.js',
  './js/views/firstRun.js',
  './js/views/shoppingAdd.js',
  './js/views/mealsMatch.js',
  './js/views/mealsAdd.js',
  './js/views/planToday.js',
  './js/views/planThisWeek.js',
  './js/views/planNextWeek.js',
  './js/views/planFuture.js',
  './js/views/recipe.js',
  './js/views/kitchenToday.js',
  './js/views/kitchenPlan.js',
  './js/views/kitchenShop.js',
  './js/components/itemSheet.js',
  './js/data/swaps.js',
  './js/data/recipeCoverage.js',
  './js/views/tonight.js',
  './js/views/recipeEditor.js',
  './js/components/leftoverSheet.js',
  './js/data/ownRecipe.js',
  './js/data/recipeRepair.js',
  './js/data/courses.js',
  './js/data/localRecipes.js',
  './js/data/recipeImages.js',
  './js/data/dietSwitch.js',
  './js/views/pantry/start.js',
  './js/lib/foodNames.js',
  './js/components/recipePhoto.js',
  './data/recipe_images.json',
  './js/components/mealGlyph.js',
  './js/components/nutritionBars.js',
  './assets/fonts/atkinson-hyperlegible-latin-400-normal.woff2',
  './assets/fonts/atkinson-hyperlegible-latin-700-normal.woff2',
  './assets/fonts/newsreader-latin-500-normal.woff2',
  './assets/fonts/inter-latin-400-normal.woff2',
  './assets/fonts/inter-latin-500-normal.woff2',
  './assets/fonts/inter-latin-600-normal.woff2',
  './assets/fonts/inter-latin-700-normal.woff2',
  './js/data/nutrition.js',
  './js/views/pantry/place.js',
  './js/lib/weeks.js',
  './js/data/planShopping.js',
  './js/data/recipeNotes.js',
  './js/data/planningNotes.js',
  './js/lib/pantryPlace.js',
  './js/lib/planDraft.js',
  './js/lib/recipeTime.js',
  './js/lib/recipeEquipment.js',
  './js/components/scannerDialog.js',
  './js/components/claimDialog.js',
  './js/components/cookMode.js',
  './js/components/emptyState.js',
  './js/components/detailSheet.js',
  './js/components/completionStamp.js',
  './js/views/signin.js',
  './js/views/settings.js',
  './js/views/dashboard.js',
  './js/views/exercises.js',
  './js/views/chores.js',
  './js/views/weight.js',
  './js/views/water.js',
  './js/views/meals.js',
  './js/views/meals/cookNow.js',
  './js/views/meals/ingredients.js',
  './js/views/meals/library.js',
  './js/views/meals/libraryDetail.js',
  './js/views/meals/method.js',
  './js/views/library.js',
  './js/views/pantry.js',
  './js/views/pantry/find.js',
  './js/views/pantry/browse.js',
  './js/views/pantry/fix.js',
  './js/views/pantry/useSoon.js',
  './js/views/pantry/add.js',
  './js/views/shopping.js',
  './js/views/holidays.js',
  './js/views/calendar.js',
  './js/views/health.js',
  './js/views/kitchen.js',
  './js/views/mealPlan.js',
  './js/views/foods.js'
];
self.addEventListener('install', (event) => {
  event.waitUntil(
    // ---- Every precache fetch MUST bypass the HTTP cache ----
    // cache.addAll() goes through the browser's normal HTTP cache, and
    // GitHub Pages serves these files with a ten-minute max-age. Bump
    // CACHE_NAME and redeploy inside that window and the "new" cache is
    // filled with whatever the HTTP cache still holds — so the app can end
    // up running new JavaScript against an old stylesheet, frozen that way
    // until the next bump. That happened: the pantry shipped with v15 CSS
    // and rendered with v14, as unstyled boxes and default bullets.
    // { cache: 'reload' } makes each precache request go to the network.
    caches.open(CACHE_NAME).then((cache) =>
      cache.addAll(SHELL_FILES.map((url) => new Request(url, { cache: 'reload' })))
    )
  );
  self.skipWaiting();
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) =>
      Promise.all(
        names
          .filter((name) => name !== CACHE_NAME)
          .map((name) => caches.delete(name))
      )
    )
  );
  self.clients.claim();
});
function isShellRequest(url) {
  return url.origin === self.location.origin && url.pathname.startsWith(new URL(SCOPE).pathname);
}
// ---- Phase 32 part two: tapping a notification ----
// Without this, a tap on Android opens a NEW window on the start URL, so
// somebody who was mid-recipe loses their place. Focus an existing window
// where there is one.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of all) {
      if ('focus' in client) return client.focus();
    }
    if (self.clients.openWindow) return self.clients.openWindow('./');
    return undefined;
  })());
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET') {
    return;
  }
  // ---- A share (Phase 33) ----
  // share.html arrives with the shared text in its query, which never
  // matches the cached copy. Serve the cached page whatever the query, so a
  // share works offline, and never cache each share as a page of its own.
  if (isShellRequest(url) && url.pathname.endsWith('/share.html')) {
    event.respondWith(
      caches.match('./share.html', { ignoreSearch: true })
        .then((cached) => cached || fetch(event.request))
    );
    return;
  }
  if (isShellRequest(url)) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        const network = fetch(event.request)
          .then((response) => {
            if (response && response.ok) {
              const clone = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
            }
            return response;
          })
          .catch(() => cached);
        return cached || network;
      })
    );
    return;
  }
  event.respondWith(
    fetch(event.request).catch(async () => {
      const cached = await caches.match(event.request);
      if (cached) return cached;
      return new Response(
        JSON.stringify({ error: 'offline', message: 'No network connection and nothing cached for this request.' }),
        { status: 503, headers: { 'Content-Type': 'application/json' } }
      );
    })
  );
});
