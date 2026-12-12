# Friction audit — library, adding, making — 12 Dec 2026
<!-- Docs/Current/FRICTION_AUDIT_2026-12-12.md · v1 -->

Graeme's ask: the library categories are confusing and should branch; cooking
is not always eating (bake today, eat later; batch two dinners; "this week, no
day yet"); and after adding a recipe, going back loses the search. Then: find
every other friction of that kind, not just the examples.

## What the audit found (before)

| # | Friction | Where |
|---|---|---|
| F1 | Library opened as ~1,240 words and eight dropdowns (Cuisine alone has 60 options). No way in by kind of food. | Library |
| F2 | Search for "truffles" led with protein balls; names matching every word were not ranked first. | Library |
| F3 | After adding a recipe, phone Back reset the library: empty search, top of page, filters gone. | Library ↔ recipe |
| F4 | The recipe page's back link always said "All recipes" and went to the bare library. | Recipe |
| F5 | Only one way to put food on the plan: a meal on a day. No "make" without eating, no "cook today, eat Wednesday", no "this week, no day". | Recipe, day sheet |
| F6 | The day sheet offered 15 days plus 3 meal slots: a long scroll for a short choice. | Day sheet |
| F7 | Things to eat "this week, no day yet" were saved but never shown on the Plan. | Plan |
| F8 | Back from Wednesday's plate jumped the Plan to today. | Plate → Plan |
| F9 | The meal picker forgot its search between dishes, so two dishes from one search meant typing twice. | Meal picker |

## What changed (after)

- **Branches (F1).** The library opens on a Browse grid: Dinners, Lunches,
  Breakfasts, Starters, Puddings, Baking, Snacks, Drinks, Sides, Seasons, each
  with a count. Choosing one shows its types as chips (e.g. Baking → Cakes,
  Biscuits, Bread, Truffles and sweet treats…). Every recipe sits in at least
  one branch. Detailed filters moved into "More filters". (`js/data/libraryBranches.js`)
- **Search order (F2).** Names containing every search word come first.
- **Keeps your place (F3, F4).** Branch, type and search live in the address
  (`#/library?b=baking&t=truffles&q=orange`); scroll and how many are shown are
  remembered. The recipe's back link reads "Back to your search" and returns
  to exactly where you were.
- **Make it (F5).** New button beside Add to plan. Asks *When will you make
  it?* (a day, or "this week, not sure which day"), and for a meal *When will
  you eat it?* (same time, another day, or not as a meal). Making goes on a
  "To make" list; eating on another day goes on the plan as leftovers. What
  you're making goes on the shopping list and comes off when ticked made.
  (`js/data/toMake.js`)
- **Plan shows it (F7).** "To make today / on Sunday" sits under each day with
  tick boxes; "To make this week, no day yet" has a Choose a day button.
- **Shorter day sheet (F6).** Seven days. Hearth keeps "Another day".
- **Back keeps the day (F8).** The plate's back link returns to that day.
- **Picker remembers the search (F9)** for this visit, like Budget and Time.

## Checks

- All gates pass; library and plan snapshots updated on purpose.
- Browser runs: truffle search restored after Back (search, scroll, type);
  mince pies made Sunday; chilli cooked today, eaten Wednesday; truffles this
  week with no day; shopping list gains and loses the right items; beef mince
  counted once.
- Persona trace: 15 of 15 pass.
- axe (WCAG 2.0/2.1/2.2 A and AA): no violations on library, branch view,
  recipe, Make it sheet, plan and shopping.

## Still worth doing

- Collections chosen from old links (`?collection=`) map onto branches; check
  any saved bookmarks still land sensibly.
- "To make" items are scaled as written (4 servings); a serves control would
  help bakes that make 24.
