# Persona trace: meal planning — 11 Dec 2026

The app was run as real people would use it, in a real browser on a phone-sized screen, using "Try it on this phone" mode so no live data was touched. Every journey ends in the same place: a finished plate on a day, with its shopping on the list.

Re-run any time (from the repo root):

```
python3 -m http.server 8765 &
node Tests/persona-trace/run.mjs
```

Each FAIL is a step a real person gets stuck on. When a fix lands, its check should turn to PASS.

---

## 1. The idea behind it

People think in **meals**. The library serves **recipes**, and some of those are only parts of a meal. Most of the errors came from jumping between these levels with no link back:

| Level | What it is | Example |
|---|---|---|
| Element | a sauce, side or basic | salsa verde, mash, broccoli |
| Dish | the main thing | salmon with salsa verde |
| Plate | the dish with its sides: what goes in the plan | salmon, new potatoes, greens |
| Day | breakfast to dinner, roughly balanced | |
| Menu | courses for an occasion, with drinks | Christmas |

There are two front doors, and both must end at the same plate:

- **Meals first (inspiration):** browse photo cards, open one, add it to a day, and sides are offered.
- **Plan first ("what could I do Wednesday?"):** tap the day, and the day already knows its feel, so a few fitting ideas appear before any search.

## 2. Personas and their weeks

The app should not know anyone's week. It gives each household a few **building blocks** for each day, set by hand on Free and learned from use on Hearth:

- **Time:** quick, normal or long
- **Mood:** familiar or explore
- **Who's eating:** everyone, some of us, or just me
- **Job:** batch cook, bake, freezer stock, packed lunches, use up leftovers
- **Occasion:** guests, a celebration, out

| Persona | Tier | Week shape | Main journey |
|---|---|---|---|
| **Graeme** — family, keen cooks | Hearth | Wed/Thu: quick + explore. Weekend: long + explore + family, plus a batch cook or bake for the freezer and lunches | Browse for inspiration and add to a day; or "what could I do Wednesday?" |
| **First-timer** — neurodivergent, low energy | Free | No pattern yet | Open the app cold and get dinner tonight |
| **Student** — cooking for one, tight budget | Free | Just me + cheap; batch cook on Sunday | Simple recipes and basics (rice, broccoli) |
| **Busy parent** | Hearth | Quick + familiar most nights; swaps days | Fill the week, move days, shop in store |
| **Sports family** | Hearth | Energy food before a match, protein after training | Shape the week around events |
| **Occasion planner** | Hearth | Christmas: courses with drink pairings | Build a menu course by course |
| **Access user** | Either | Any | 200% text, screen reader, voice control across all the above |

A batch-cook day should make portions that appear as ready options on later days, so Wednesday can offer Sunday's chilli from the freezer alongside new ideas.

## 3. Results

| Check | Persona | Result | What happened |
|---|---|---|---|
| J1.week | Graeme | **FAIL** | "This week, Wednesday" saved the meal to **Wed 9 Dec (already past)**. The Plan shows Fri 11 to Thu 17, so the meal vanished, yet the screen said "Added to Wednesday dinner". |
| J1.pool | Graeme | FAIL | Add to plan has no "not on a day yet": three dropdowns (week, day, meal) and you must decide now. |
| J2.suggest | Graeme | FAIL | An empty Wednesday plate offers no ideas; the day has no feel. |
| J2.timefilter | Graeme | FAIL | The plan's meal picker has no cooking-time filter. The library has "30 minutes or less"; the picker doesn't. |
| J2.cardtime | Graeme | FAIL | Picker cards show cuisine, meal and serves only: no time, cost, difficulty or photo. |
| J2.sides | Graeme | FAIL | A bare main (Baked salmon fillets) is never offered sides. You have to think of them and type them. |
| J3.shop | Graeme | **FAIL** | A plate on Wed 16, inside the Plan's seven days, does **not** reach Shop, even after "Update the shopping list". Shop says "the list is clear". The same plate on Saturday works. |
| J4.fill | Busy parent | **FAIL** | Fill the week suggested parts as dinners: 10 of 28 ideas, e.g. "Slaw (from …)", "Batter (from Sticky ginger parkin)" for Thursday. |
| J4.firstrun | First-timer | **FAIL** | The very first screen offers "Custard (from Proper vanilla custard)" and "Sauce (from Baked bean pasta)" as dinners. |
| J5.up | Graeme | PASS | A part does link to its whole meal ("Part of Bangers and mash"). |
| J5.primary | Graeme | FAIL | But the big green button on a part is "Add to plan", which plans the gravy alone as dinner. |
| J6.photos | Graeme | FAIL | 3 of the first 40 library cards have a photo. Only 268 of 995 real mains (27%) have one. |
| J6.length | Neurodivergent | FAIL | The library renders as one page 537,030 px long (about 640 phone screens). |
| J7.back | Free user | FAIL | Phone Back leaves the "part of Hearth" dialog open on top of the library, blocking every tap. |
| J7.tier | Free user | FAIL | One recipe, two answers: from its page, Add to plan asks for Hearth; from the Plan picker it plans fine. |

**1 pass, 14 fail.**

## 4. The root causes (fewer than the fails)

### A. Three different "weeks" (J1.week, J3.shop, Week shaper)
- **Plan** shows a rolling seven days from today (Fri 11 to Thu 17).
- **Add to plan** on a recipe, and the **Week shaper**, use calendar weeks Monday to Sunday. "This week, Wednesday" on a Friday means a Wednesday that has passed. The shaper's "this week" offers only Fri, Sat and Sun.
- **Shop** (`listWindow.js`) covers the food week, and only looks ahead on its last day. Wednesday's dinner, though visible in the Plan, stays off the list until Sunday, silently.

This is very likely the "lot of error" in real use: you plan it, it looks planned, and then it isn't where you expect.

**Fix:** one definition everywhere: the days the Plan shows. Add to plan should offer those actual dates ("Wed 16") plus "Not on a day yet". Shop should cover every planned day the Plan shows, or say plainly "Wednesday joins the list on Sunday".

### B. Parts counted as mains (J4.fill, J4.firstrun)
`courseOf()` in `data/courses.js` treats any recipe with no course as **main**, and `courseOrSide()` only checks `side === true`. All 481 parts have no course, so every idea engine built on it (first run, Fill the week, and anything using `candidatesFrom`) can offer a batter or a custard as dinner. The plan picker happens to filter parts out by another route, which is why it looked fine there.

**Fix:** one line: a recipe with `part_of` reads as a part, never a main. Add a gate assertion.

### C. No link from a main to its sides, or a part to its meal plan (J2.sides, J5.primary)
The library has 382 sides and 130 basics, but nothing says which go with which main. The plate can take typed sides, but never offers any. A part's page leads with "Add to plan" for the part alone.

**Fix:** a small "goes with" rule set (protein → carb + veg by cuisine and cooking method, e.g. salmon → new potatoes, greens, rice), surfaced as three to five tappable sides on the plate. On a part, the primary button becomes "Plan the whole meal", and the part becomes a secondary link.

### D. Too many doors to choosing a meal, each with different filters (J2.timefilter, J2.cardtime, J6, J7.tier)
Choosers found: Community library, Plan picker, Help me choose, What can I make?, Week shaper, Fill the week, First run, Seasons and occasions, plus a second screen also called "Make a plate" (the grazing builder). Each has its own filters and card details. The Week shaper, which already has day events (Busy evening, Match, Gym, Guests), is three taps deep: Plan → More → See as a grid → scroll.

**Fix:** one chooser, one card (photo, time, £, knives, kcal), used everywhere, opening pre-filtered by where you came from. The day's feel and the shaper's events are the same building blocks, so lift them onto the day itself.

### E. Library scale (J6)
Of the 2,076 "dinners" in the picker, only about 995 are real mains; the rest are sides, starters, puddings and basics. Only 360 real mains take 40 minutes or less, and 84 have no time at all. The library loads every card at once.

## 5. Other things found

- **Accessibility:** axe (WCAG 2.2 AA) flags *label in name* (2.5.3) on the Kitchen, library, recipe, Plan, plate and shaper screens. Visible text is not inside the accessible name, e.g. "+ Meal from recipes" is named "Add a meal from your recipes", so a voice-control user saying the visible words misses. There are 2,748 instances in the library ("Add to my meals" named "Add X to my meals"). No reflow problems at 200% text on the plate.
- **Week shaper "Busy evening"** on a Wednesday offered a Christmas shellfish platter, halibut with prawns and Basque hake with clams: quick enough, but all "special" cost. It needs cost and effort in the ranking, not just time.
- **Batch cooking:** a Sunday chilli for 1 on the plate offered no "make extra / freezer" option, and leftovers never appear as options on later days. This needs checking on a real account, since leftovers depend on a database check.
- **Offline:** with the service worker on, the plate and picker work offline. Fine.
- **Near-duplicate recipes:** for example, three herb-crusted cods with lentils and salsa verde.

## 6. Suggested fix order

1. **Root cause B** (parts as mains): one line plus a gate. Removes the most visible nonsense today.
2. **Root cause A** (one week everywhere): Add to plan offers real dates and "Not on a day yet"; Shop follows the Plan's days or says when.
3. **Back closes dialogs** (J7.back), and **one tier answer** from every door (J7.tier).
4. **Root cause C**: "goes with" sides on the plate; part pages lead to the whole meal.
5. **Root cause D**: one chooser and one card; the day's feel (building blocks) on the plate, with the shaper's events folded in.
6. **Library**: photographed mains first, render in pages, and the photo backlog for mains.

## 7. Not covered yet

Real Supabase sync and two-phone sharing (needs your phone), occasion menus end to end, the student Simple recipes path in depth, a screen reader by ear, and Help me choose / What can I make? checked for parts.

## 8. Fix log

**12 Dec 2026, batch 1: 8 pass, 7 fail (was 1 pass, 14 fail)**

- **Root cause B fixed:** `courseOrSide()` reads a part as `'part'`, never `'main'`, so Fill the week, Shape my week, first run and Help me choose no longer offer a batter or custard as dinner. A new library gate guards it. J4.fill and J4.firstrun now pass.
- **Root cause A fixed:** one definition of the week ahead (`planDays()` in `lib/foodWeek.js`).
  - Add to plan uses the shared day sheet (today onwards, by date).
  - The shopping list covers every day the Plan shows.
  - Shape my week's "this week" is the Plan's seven days.
  - J1.week and J3.shop now pass.
- **Parts:** a part's page leads with "Plan the whole meal: …", and "Add just the gravy" is still there, quieter. J5.primary now passes.
- **Back** closes a confirm dialog as a Cancel. J7.back now passes.
- **Free:** Add to plan on a library recipe works from its page, as it already did from the Plan; only the method stays Hearth's. J7.tier now passes.
- **Shape my week:** each idea's "Plan it" is a plain button (one primary action per screen).

**12 Dec 2026, batch 2: 14 pass, 1 fail**

- **Goes with** (`data/goesWith.js`, rules, not AI): once a main is on the plate, three or four sides that suit it are offered, one tap each.
  - Fish gets new potatoes, green beans, broccoli and salad.
  - Curry gets basmati, spinach and cauliflower.
  - A roast gets roast potatoes, carrots, greens, gravy and Yorkshires.
  - A main that brings its own carb gets vegetables and salad only.
  - J2.sides now passes.
- **Ideas for Wednesday:** an empty plate offers five ideas that fit the day before any search.
  - They follow the same rules as Fill the week: weekday dinners take 45 minutes or less, and the household's diets apply.
  - Photographed ideas come first, at most one special-occasion dish, and the cuisines are spread.
  - "Different ideas" gives a new set.
  - J2.suggest now passes.
- **Meal picker:**
  - Cards now carry a photo plus cost, knives, prep and cook time and kcal.
  - A new "Time to cook" filter.
  - A dinner list is dinners: sides, starters, puddings and parts appear when you search.
  - With no search, photographed recipes come first.
  - J2.timefilter and J2.cardtime now pass.
- **Library:** 40 at a time with "Show 40 more", and photographed recipes first when not searching. The page is about 8,700 px instead of 537,030 px. J6.photos and J6.length now pass.

**12 Dec 2026, batch 3: 15 pass, 0 fail**

- **Not on a day yet:** Add to plan's day sheet now offers "Not on a day yet" first (`addToPool()`), for when you want it but not on a set day. J1.pool now passes.
- **Label in Name (WCAG 2.5.3):** every accessible name now holds the words shown. Covered:
  - Kitchen rows
  - Plan day buttons ("Wed 16: Wednesday 16 December, 1 planned")
  - + Meal, + Item and + Out
  - the library's "Add to my meals"
  - + My menu
  - Shape my week's "Plan it"
  - axe finds nothing on Kitchen, Meals, Plan, the plate, Shape my week, a recipe, the library or Shop.

**12 Dec 2026, batch 4: each day's feel, and batch cooking**

- **Each day's feel** (`data/dayFeel.js`). On any plate, "Ideas for Wednesday" carries a line with the day's feel. Change sets it for every Wednesday.
  - Time: quick (30 minutes or less), normal, or more time.
  - Mood: familiar favourites, or try something new.
  - Extra: batch cook, or bake.
  - It's kept in the household's Shape my week rules (`rules.days`), so both phones share it, with no migration.
  - The ideas follow it: time limit first, then familiar or new, then what batch-cooks well.
  - A bake day links to the library's cakes and bakes (`#/library?collection=cakes`).
  - Free sets it by hand; learning it from what you plan is for Hearth, later.
- **Batch cooking:** on a batch-cook day with a main on the plate, "+ 2 / + 4 / + 6 for the freezer" does three things:
  - makes the plate bigger, and the shopping list follows;
  - notes the extra on Cooked, ready to eat;
  - makes later days offer it first ("From the freezer · 4 portions · ready to heat").
  - Once on a plate, it counts as already cooked, so it isn't bought again.
  - Checked end to end in the browser: Sunday chilli +4, then Wednesday.

**Next, from the personas:**
- The photo backlog for mains (27% have one).
