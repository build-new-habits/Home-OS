# Explorer trace: what it found — 14 Dec 2026

21 people arrived cold, with no map: the sign-in page, "Try it on this phone", the welcome questions, then their own goals in their own words. The explorer taps what a first-timer would: the words that match what they want, else the big button, else the first thing. Every screen they reached was also checked for WCAG 2.2 AA (axe-core), content cut off at the edge, more than one big button, crowding and code words. The full tap-by-tap record is in `EXPLORER_TRACE_2026-12-14.md`.

**31 of 40 goals were met.** Each finding below was checked by hand (a screenshot, the DOM or the code), so none is a quirk of the trace.

## The people

| Person | Who | Goals |
|---|---|---|
| Sam | 34, first time, tired after work | Dinner tonight · how to cook it · what to buy |
| Priya | Parent of four, plans on a Sunday (Hearth) | Fill the week · shopping · swap Wednesday and Friday |
| Jordan | 19, student, one person, a budget | A cheap dinner · put it on Tuesday · what to buy |
| Graeme | Keen cook, family of four (Hearth) | Something Thai · cook it step by step |
| Helen | Christmas for six (Hearth) | A Christmas menu · put it all on Christmas Day |
| Mo | In the supermarket, skipped the welcome | Put milk on the list · tick it off |
| Ana | Wants to use what's in the cupboard | Tell it what she has · what can she make |
| Chris | Batch cooks on Sunday (Hearth) | A big chilli on Sunday · the rest on Wednesday |
| Kerry | Tired parent, house out of control | Set up cleaning · do one quick job |
| Tom | Shares a house with three others | Set up a shared house · whose turn |
| Dev | First-time homeowner (Hearth) | A yearly boiler service reminder |
| Lou | Has a guinea pig | Add the pet and its cage job |
| Fran | Planning party food | A list · add sausage rolls · put them on Saturday |
| Pat | 74, text at double size | Dinner tonight · how to cook it |
| Rui | Keyboard only, no touch | Dinner tonight · how to cook it |
| Bea | Small phone (320 px), one hand | Dinner tonight · what to buy |
| Gita | Vegetarian family of four | Check it knows · dinner tonight |
| Hamid | Reads the help first | How to plan a week |
| Ola | On Free, curious about paying | What Hearth is and costs |
| Ken | Tried it, wants to keep it | Dinner tonight · make an account |
| Wanderer | Taps everything | 45 taps anywhere |

## Stops someone (fix first)

1. **Mo can't put milk on the list.** On Free with nothing planned, "Add to the list" has no box to type in. "Item" is a dropdown that says "Nothing to choose yet", so a first-timer can't add anything. *(shopping-add)*
2. **The plate is cut off at double text size and on a small phone.** At 200% text (Pat) and 320 px wide (Bea), the "Type anything" box, its Add button and the hint run off the right edge, and the plate scrolls sideways. This fails WCAG 1.4.4 and 1.4.10. The recipe page and Choose a meal also scroll sideways at 200%. *(plan-plate, plan-choose, recipe)*
3. **Keyboard users can't see where they are in Choose a meal.** The recipe picks and the filter chips have `outline-style: none` with no other focus style. Rui tabbed through five controls without seeing focus. This fails WCAG 2.4.7. *(plan-choose)*
4. **Helen can't put a whole menu on Christmas Day.** A menu page offers "Add this menu to My meals", and a "menu of yours" or a list for each course, but nothing to put the menu on a day. She went round in circles. *(menu)*
5. **Priya can't move a dinner from Wednesday to Friday.** On the Plan week, tapping Wednesday offers "Open Wednesday's recipe". She ended up adding a second copy to Friday from the recipe. "Move to another day" exists only on the plate, which she never reached. *(plan-this-week)*
6. **Chris can't find Sunday's chilli for Wednesday.** After "Make it" on Sunday, nothing on Wednesday offered the leftovers, so he planned a new dinner instead. *(plan-this-week, plan-plate)*

## Slows everyone down

7. **"Dinner tonight" takes 12 taps, where 5 would do.** This is true for Sam, Pat, Rui, Bea and Ken. "Choose tonight's dinner" opens Choose a meal: 1,485 words and 77 controls, with search, four source chips, three dropdowns and More filters before the first recipe. Several of them tapped "Library" (already on, so nothing happens) and the filters before finding a recipe below the fold. *(plan-choose)*
8. **The Shop doesn't fill itself for Hearth.** Priya planned a week and opened Shop, but had to find "More › Add everything from the plan" before anything was on it. *(shopping)*
9. **"Add to household" does nothing visible when the name is empty.** There's no message, so Gita tapped it twice. *(settings)*
10. **Upkeep is below the fold on Today.** For Kerry, Tom, Dev and Lou, the way into cleaning is a card under the fold. *(dashboard)*

## Tidy-ups (each small, together noticeable)

11. **Several big buttons on one screen.** Settings has four ("Create a code", "Join", "Add to household", "Make an account"). The recipe page has two ("Add to plan", "Start cooking"), and so does the sign-in page.
12. **Names that don't match the words on screen (WCAG 2.5.3, 8 screens).** The visible label isn't part of the accessible name, so "say what you see" voice control misses them. Examples: "Who's doing the shop: change" (Shop), the pantry tiles, Plan day rows, menu "Add" buttons and upkeep room rows.
13. **Small targets (WCAG 2.5.8).** Two "how often" chips on Add a job are under 24 px.
14. **No main heading on the sign-in page.**
15. **Very long screens.** The Christmas menus list (5,073 words, 138 controls) and the library (1,244 words, 118 controls).

## Went well

- **Fran** made a list, added sausage rolls and put them on Saturday in 10 taps, against an ideal of 9.
- **Graeme** searched "thai", opened the first result and started cooking in 5 taps.
- **Kerry and Tom** set up Upkeep and did a job, or saw the rota, quickly.
- **Dev** added a yearly boiler job, and **Lou** added the guinea pig and its cage job.
- **Hamid** found the week explained in Help, **Ola** found Hearth and its price, and **Ken** found where to make an account.
- **The wanderer** made 45 random taps with no page errors and nothing showing code words.

## About the trace

- Run it with `node Tests/explorer-trace/run.mjs` (all, or name people), then `node Tests/explorer-trace/report.mjs`.
- People are defined in `Tests/explorer-trace/personas.mjs`. Adding one is a few lines: who they are, their settings, and their goals in their words.
- It runs in "Try it on this phone" mode, so nothing touches live data. Hearth is simulated for subscribers.
