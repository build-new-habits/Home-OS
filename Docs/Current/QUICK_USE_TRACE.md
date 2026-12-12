# Quick-use persona trace — 12 Dec 2026

Real people opening the app for one quick job: get an idea, plan the week, or get the shopping list. The app was run in a real browser on a phone-sized screen, and every tap and screen was counted. Scores are judged from what each persona actually met on the way, not from opinion.

"Before" is the app at the start of this trace (after persona-trace batches 1–4). "After" is the app once PR #234 was merged.

## Scores

| Persona | Job | Taps before → after | Before | After |
|---|---|---|---|---|
| **Graeme**: Hearth, family, keen cooks | An idea for Wednesday | Plan-first 6 → 6; library-first 7 → 7 | 6/10 ★★★☆☆ | **7/10 ★★★★☆** |
| **First-timer**: Free, neurodivergent, cold open | Dinner tonight, then Shop | 5 → 5 | 5/10 ★★★☆☆ | **8/10 ★★★★☆** |
| **Student**: Free, cooking for one, cheap | Four cheap dinners and a list | about 30 → about 17 | 4/10 ★★☆☆☆ | **6/10 ★★★☆☆** |
| **Busy parent**: Hearth, family of four | The whole week, then the shop | 4 → 4 | 4/10 ★★☆☆☆ | **8/10 ★★★★☆** |
| **Average** | | | 4.8/10, about 2.75★ | **7.3/10, about 3.75★** |

Tap counts include opening a dropdown and choosing from it, which counts as two taps.

## What each would say

### Graeme: 7/10, ★★★★☆

**Good**
- "Tap Wednesday, and there are five ideas with pictures before I've searched for anything."
- "Sides come up on their own: salmon, then new potatoes and green beans."
- "Setting Wednesday to quick and new actually changes what it suggests."
- "When I add a recipe, the date is a real date. Nothing goes missing any more."

**Bad**
- "Lots of the ideas have a blank tile instead of a photo." Only 27% of mains have one.
- "In December almost everything is Christmas: shellfish platters and Armagnac on a Tuesday."
- "Fill the week ignores the days I set up."
- "The library is still mostly filter chips before the food." The first recipe now starts at 625 px; it was 905.

### First-timer: 8/10, ★★★★☆

**Good**
- "The first screen says 'Plan a meal'. One tap, five dinners with pictures, tap one, done."
- "Five taps to dinner tonight with a side, and the shopping is already there."
- The Today screen is 56 words.

**Bad (before)**
- "Shop said 'Nothing to buy. The list is clear' right after I planned dinner, so I thought it was broken." **Fixed:** Shop now brings in the plan at once.

**Bad (still)**
- "The Plan page has five 'Add' rows. I only wanted dinner."
- "It says 'For 1 person'. I didn't know I could change that."

### Student: 6/10, ★★★☆☆

**Good**
- "'Next: Tuesday dinner' takes me straight on."
- "Budget stays set now."
- "The list is in shop order, with real amounts."

**Bad (before, now fixed)**
- "I set Budget four times."
- "The list said 'bacon-streaky-raw' and '0.2 egg yolk'."

**Bad (still)**
- "There's no quick way to plan a cheap week on Free; it's one day at a time." Fill the week is Hearth, by design.
- "The ideas on an empty plate aren't the cheap ones."
- "The filters on Choose a meal take a whole screen before any meals."

### Busy parent: 8/10, ★★★★☆

**Good**
- "Four taps: Plan, Fill 7 open dinners, Add these, Shop, and the whole week's list is there, in aisle order."

**Bad (before, now fixed)**
- "The Fill button was hidden behind the menu bar."
- "Shop was empty until I reloaded."

**Bad (still)**
- "Beef fillet with peppercorn sauce and pork with Armagnac on school nights? Not the week I want."
- "The list is long: 52 rows, each with 'Have it'. In the shop I want to tick, not read." 22 of them are "check you have some".

## Fixed in this pass (PR #234)

1. **Shop:** shows a plan made a moment ago straight away, and reloads when the plan changes the list.
2. **The list:** shows no reference codes, and amounts read like a person ("¼ egg yolk", "122 g").
3. **Fill 7 open dinners** sits above the bottom nav, not behind it.
4. **The library** shows recipes first; the tools moved under "More ways in".
5. **"Next: Tuesday dinner ›"** on a plate with something on it.
6. **The meal picker** remembers Budget, Time to cook and Cuisine for the visit.
7. **Goes with:** soups get bread or salad, one-pot dishes get a salad, and laksa, ramen and pho get nothing.
8. **Boxing Day dishes** only from 26 December to 6 January.

## Fixed in the second pass (PR #235)

- **Fill the week follows each day's feel** (time, familiar or new, cost, batch cook).
  - School nights lean everyday: a special dish takes −3 on a weeknight.
  - A season's or occasion's dish lifts a week but can't take it over (at most two lead).
  - The busy parent's filled week went from beef fillet, Armagnac pork and a Boxing Day laksa to trout, an egg and potato salad, vegetable chilli and a tofu stir-fry.
- **Cost in the day's feel:** "Keep it cheap" or "A treat". A cheap Tuesday never gets beef fillet (gate test).
- **Shop:** "Check the cupboard (22): …" folds into one row, starts folded, and has "Have all 22". The visible list is the 33 things to buy, down from 52 rows (566 words → 408).

**Re-scored after both passes** (judged from the re-run journeys):
- Graeme: 8/10 ★★★★☆. Still missing photos on most mains.
- First-timer: 8/10 ★★★★☆. The Plan page still has five Add rows.
- Student: 7/10 ★★★☆☆. Planning is still one day at a time on Free.
- Busy parent: 9/10 ★★★★★.
- **Average 8/10, about 4★.**

## Third pass: the fix plan (PRs #237–#239), reassessed 12 Dec 2026

Plan: `QUICK_USE_FIX_PLAN_2026-12-12.md` in the project.

**What was done**
- **Photo priority sets** (PR #237).
  - `photo_priority.mjs` asks the idea engine what it offers across the coming year and each day feel, and ranks the 480 suggested dishes with no photo.
  - The top 200 are five priority sets (`prio-SS/NN.jpg`), first on the copy page.
  - They're handed to the photo chat (`PHOTO_PRIORITY_HANDOFF.md`).
- **Dinner leads the day.** Empty breakfast, lunch, snacks and drinks are small "+" buttons in one row.
- **Choose a meal:** Meal time, Time to cook and Budget stay on show; the rest go under More filters. The first meal card moved from below the fold to 607 px.
- **Library:** four quick chips and Favourites stay on show. The first recipe moved from 625 px to 521 px (905 px at the start of the day).
- **The day's feel:** "Use this for every day of the week".
- **The plate:** "For 1 person · cooking for more? Change" until someone is set up.
- **Fill the week:** a photo beside each idea, and Another idea follows the day's feel.
- **Found in the re-run and fixed:** a salad added from Goes with was badged "Main". Goes with sides now count as sides (PR #239).

**Re-run results**
- Persona trace: 15/15.
- axe: clean on Plan, the plate, Choose a meal and the library.
- All gates pass.

| Persona | Taps now | Score now | Was (start of day) |
|---|---|---|---|
| Graeme | 6 plan-first, 7 library-first | **8/10 ★★★★☆**, 9 once the priority photos land | 6/10 |
| First-timer | 5 | **9/10 ★★★★★** | 5/10 |
| Student | about 17 (Budget set once) | **8/10 ★★★★☆** | 4/10 |
| Busy parent | 4, list 371 words | **9/10 ★★★★★** | 4/10 |
| **Average** | | **8.5/10, about 4.5★** | 4.8/10 |

**What they'd still say**
- **Graeme:** "Most idea cards and the Fill sheet still show a plain tile." This is the photo backlog; the priority sets fix it first.
- **Student:** "Free still plans one day at a time." By design: it's the pull to Hearth.
- **Busy parent:** "The Fill sheet rows are tall now there are photos; seven dinners need a scroll." Minor.

## Earlier work list (from the second pass)

| # | Fix | Lifts |
|---|---|---|
| 1 | Fill the week follows each day's feel, and keeps weeknights everyday: cost and effort, not just time | Graeme, Busy parent |
| 2 | A cheap option in the day's feel ("Budget"), so ideas and Fill lean cheap | Student, Busy parent |
| 3 | Seasonal sets lift ideas but don't take them over (at most one or two a week) | Graeme |
| 4 | Shop in store: "Check you have some" folded into one row, so the list is what to buy | Busy parent, First-timer |
| 5 | Photographed recipes lead more strongly in ideas and Fill, plus a short list of the most-suggested mains without a photo for Gemini | Graeme, everyone |
| 6 | The Plan screen leads with dinner (other meals one tap away); the meal picker's filters fold under the results | First-timer, Student |
