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

## Fixed in the second PR (now 14 pass, 2 fail)

- **Back goes where you came from (N4).** A recipe opened from a plate says "‹ Sunday dinner" and goes back to that plate. From Today it says "‹ Today", and from Kitchen "‹ Kitchen" (`lib/cameFrom.js`).
- **One way into each meal (N2).** The plate, Today and Kitchen's Tonight all use `data/mealDoor.js`. One recipe opens that recipe; with sides, all three say "Cook it all, in order". Today and Kitchen lead with the main and show "with new potatoes", not whichever part was added first.
- **"Plan tomorrow's dinner" (N5)** opens tomorrow's dinner plate, ready to choose.
- **One wording (N6).** "Open the recipe" everywhere.

## Fixed in the third PR (now 16 of 16)

- **The timeline uses the recipe's names (N7).** Both screens read steps through `lib/stepWords.js`, so it's "large potato" and "vegetable stock" in both. Saved copies of library recipes are covered too.
- **The recipe says who it's for (N3).** Opened from a plan, the "Serves 6" chip becomes "For 4 people", and a line above the ingredients says the recipe is written for 6 and these amounts are for 4.
- **The plate's number follows its sheet (N3).** Changing portions in a part's sheet now updates "For 4 people" on the plate at once. Before, it waited for a reload. This was a real bug: the trace first missed it because going to the page already open doesn't reload it, which the trace now does.

## Fixed in the fourth PR

- **Cooking names read well.** "Butter, block" now reads "butter", not "block butter". How a food is sold (block, jar, takeaway) is dropped. A long note such as "tinned in spring water" goes after the food in the ingredients ("Tuna (tinned in spring water)") and is left out of the steps ("drain the tuna"). Sizes and kinds still go in front: "large potato", "vegetable stock".

## Shop, Upkeep, Lists and Pantry (14 Dec, fifth PR)

The trace now follows every link out of each screen in these areas and tries its back link. It also checks that each screen has one big button (N9), and that the bottom tabs share no label with anything else (N5).

**Found (8 fails):**

- A room opened from Upkeep went back to Rooms. A job added from the Bathroom went back to Rooms. Rooms opened from The week went back to Upkeep. "Do it with me" from a room's job went back to Upkeep.
- The pantry's five pages were all headed "Pantry" and had no way back. Add to the list had no way back either.
- The week and Seasons had a tab strip (Today, Week, Rooms, Seasons) that no other Upkeep screen had. Its "Today" meant Upkeep, while the bottom tab "Today" means the app's Today. The week was also headed "Upkeep", the same as Upkeep itself.
- Upkeep and a list each had two big buttons ("Add" beside the typing box).

**Fixed:**

- Every back link goes where you came from. The shell points each one at the place you came from, named as that place was headed ("‹ Bathroom", "‹ Dinners to have soon"). Going back is never itself remembered, so two pages can't send you round in a loop (`lib/cameFrom.js` v2).
- Each pantry page has its own heading and "‹ Pantry". Add to the list has "‹ Shop".
- The week and Seasons are Upkeep pages with "‹ Upkeep", headed "The week" and "Seasons". The log says "‹ Upkeep", not "‹ Today".
- "Add" beside a typing box is an ordinary button.

**Result:** 46 pass, 0 fail. The two notes left are Shop's own tabs ("To buy" and "What we have"), which need no back link.

## Limits

- It runs in local mode on Hearth, with one household and no members, so number checks for a set-up family still need a device check.
- N8 only follows links. Buttons that open sheets (such as Add to plan and Make it) are covered by N1 to N3, not N8.
