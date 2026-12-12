# Assume it was made · lists that find the recipe — 12 Dec 2026
<!-- Docs/Current/ASSUME_MADE_AND_SMART_LISTS_2026-12-12.md · v1 -->

## 1. The plan is assumed to have happened

Graeme: ticking each meal done for the pantry to update "is just too awkward".
We should assume the plan was followed, for the whole family, and ask once
what wasn't.

- Every meal on a day that has gone by (yesterday back seven days) that wasn't
  ticked takes its ingredients out of the pantry by itself. It's scaled to who
  it was for, which is everyone unless the plan says otherwise.
  Leftovers, ideas and eating out take nothing. Meals already ticked are left
  alone. (`js/data/settleUp.js`)
- Both the Plan and the Shop show **"Did you make these?"** once, listing those
  meals. Tapping one marks it "Didn't make it", and its food goes back. Tapping
  it again takes the food back out. **That's right** puts the card away.
  (`js/components/lastWeekCard.js`)
- The Eaten tick still works for anyone who likes it, and never takes food
  twice.
- Checked: chilli for 12 Dec, then opened on 14 Dec. Beef mince went from 1000 g
  to 875 g; tapping "Didn't make it" put it back to 1000 g, and tapping again
  took it to 875 g. On the Shop, the card was gone once confirmed.

## 2. Typing on a list finds the recipe

Graeme: "I type in lentil and butternut squash curry, and it draws up the
options that are in the library … if it's not there, would you like to make
this a recipe?"

- On food lists, recipes that match appear as you type, yours first and then
  the library's. One tap adds the recipe itself. (`js/lib/recipeMatch.js`, `planList.js` v11)
- If a name has every word you typed, in any order, it comes first. "and",
  "with" and "the" don't count, and "chill" finds "chilli". If no name has
  every word, the list shows **Close recipes** instead.
- Pressing Enter on a recipe's exact name adds the recipe, not just the words.
- Pressing Enter on anything else keeps your words, then asks **"Is it one of
  these?"** with one-tap links. If nothing is close, it says it isn't a recipe
  yet and offers **Write it as a recipe**, which opens the editor with the name
  already filled in (`#/recipe-edit?name=`).
- The "Add a recipe" finder uses the same matching.

## Checks

All gates pass, and the plan, shopping and list snapshots were updated on
purpose. The persona trace passes 15 of 15. axe finds no problems on Plan,
Shop, the card or the suggestions.
