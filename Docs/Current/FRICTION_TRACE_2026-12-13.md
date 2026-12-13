# Friction trace — 13 Dec 2026

The persona trace asks whether a journey gets there, and in how many taps. It passed 15 of 15 while one soup had two different screens. This trace asks a different question: **does the app behave the same way every time?** It plays the taps a person is most likely to make (the big green button, the row with the dish's name, the back link at the top) from every door into the same thing, then checks that the doors agree.

Run it from the repo root:

```
python3 -m http.server 8765 &
node Tests/friction-trace/run.mjs
```

## The rules

| Rule | What it checks |
|---|---|
| N1 One dish, one screen | Every door into a single dish lands on the same page |
| N2 One plate, one plan | With sides on the plate, Today, Kitchen and the plate agree on what "open" does |
| N3 Numbers agree | "For 4" on the plate is 4 on the sheet, the recipe and the timeline, and the amounts are scaled |
| N4 Back goes where you came from | The page's back link returns you to the screen you tapped from |
| N5 Labels keep their promise | "Plan tomorrow" lands on tomorrow; one label always goes to one place |
| N6 Same thing, same words | One destination is not "Open recipe" in one place and "Open the recipe" in another |
| N7 Steps use the ingredient list's words | "large potato", never "potato large" |
| N8 Most likely tap | Following the obvious forward tap from each tab never loops or dead-ends |

## Fixed in this PR

- **One recipe, one screen (N1).** With one recipe on the plate, the big button now says "Open the recipe" and opens the recipe page, the same one you get by tapping the dish. With two or more parts it says "Cook it all, in order" and opens the timeline.
- **The timeline's "for 6" (N3).** It now uses the plate's portions, not the recipe's own serving count.

## Still failing (8 pass, 9 fail)

1. **Back from a recipe always goes to the week (N4, 4 fails).** Whether you came from the plate, Today or Kitchen, "‹ Plan" takes you to the Plan week. Coming from a plate, it should go back to that plate and say "‹ Sunday dinner". From Today it should go back to Today.
2. **Today and Kitchen ignore the sides (N2).** For salmon with new potatoes, the plate's button opens "Cook it all, in order", but Today's "Open recipe" and Kitchen's "Tonight" open only the salmon. All three should do the same thing.
3. **"Plan tomorrow" opens the whole week (N5).** It should open tomorrow's dinner plate, ready to choose.
4. **The timeline uses the library's internal names (N7).** It shows "butter block", "potato large" and "stock vegetable". The timeline fills in step words without the ingredient list, so it falls back to the internal names. It should use the same names, and the same amounts, as the recipe page.
5. **"Open recipe" and "Open the recipe" (N6).** Today uses one wording and the plate the other. Use "Open the recipe" everywhere.
6. **The recipe page doesn't say how many it's for (N3).** Opened from a plate, the amounts are scaled, but nothing on the page says "for 4". The only number on it is the recipe's own "Serves 6" chip, which now reads as wrong.
7. **The plate and its sheet can disagree (N3).** In a household that isn't set up yet, the sheet said "Making 4 portions" while the plate still said "For 1 person".

## Limits

- It runs in local mode on Hearth, with one household and no members, so number checks for a set-up family still need a device check.
- N8 only follows links. Buttons that open sheets (such as Add to plan and Make it) are covered by N1 to N3, not N8.
