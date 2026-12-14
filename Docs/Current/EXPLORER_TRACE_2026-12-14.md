# Explorer trace — 2026-12-14

21 people, each arriving cold (the sign-in page, "Try it on this phone", the welcome), then chasing their own goals with nothing but the words on screen. Every screen they reached was also checked against WCAG 2.2 AA (axe-core) and for sideways scrolling, code words, crowding and more than one big button.

**Goals met: 31 of 40.** Problems found: 89 (the same problem on the same screen counts once).

Re-run: `python3 -m http.server 8765 &` then `node Tests/explorer-trace/run.mjs` and `node Tests/explorer-trace/report.mjs`.

## The people and how they got on

| Person | Settings | Goals | Taps (ideal) |
|---|---|---|---|
| **Sam, 34, first time, tired after work** | Free | ✓ Get a dinner sorted for tonight<br>✓ See how to cook it<br>✓ See what I need to buy | 12 (5)<br>1 (2)<br>1 (1) |
| **Priya, parent of four, plans on a Sunday** | Hearth | ✓ Plan dinners for the whole week<br>✓ See what I need to buy<br>✗ Swap Wednesday and Friday round | 3 (4)<br>3 (1)<br>15 (5) |
| **Jordan, 19, student, cooks for one on a budget** | Free | ✗ Find a cheap dinner I can make<br>✗ Put it on Tuesday<br>✗ See what I need to buy | 12 (4)<br>12 (3)<br>12 (1) |
| **Graeme, keen cook, family of four, wants something new** | Hearth | ✓ Find something Thai to try<br>✓ Cook it, step by step | 4 (4)<br>1 (3) |
| **Helen, hosting Christmas for six** | Hearth | ✓ Find a Christmas dinner menu<br>✗ Put the whole menu on Christmas Day | 3 (3)<br>12 (3) |
| **Mo, standing in the supermarket** | Free | ✗ Put milk on my list<br>✗ Tick milk off, I’ve got it | 12 (3)<br>7 (2) |
| **Ana, wants to use what’s in the cupboard** | Free | ✓ Tell it what I’ve already got<br>✓ What can I make with it? | 8 (6)<br>2 (3) |
| **Chris, batch cooks on Sunday for the week** | Hearth | ✓ Plan a big chilli on Sunday<br>✗ Have the rest on Wednesday from the freezer | 7 (6)<br>12 (4) |
| **Kerry, tired parent, house feels out of control** | Free | ✓ Get the cleaning sorted<br>✓ Do one quick job now | 6 (4)<br>3 (4) |
| **Tom, shares a house with three others** | Free | ✓ Set it up for a shared house<br>✓ See whose turn it is | 7 (4)<br>0 (2) |
| **Dev, first-time homeowner** | Hearth | ✓ Get reminded to service the boiler every year | 5 (5) |
| **Lou, has a guinea pig called Nibbles** | Free | ✓ Add my guinea pig so I remember to clean the cage | 10 (7) |
| **Fran, planning party food** | Free | ✓ Start a list for party food<br>✓ Add sausage rolls to it<br>✓ Put sausage rolls on Saturday | 4 (4)<br>2 (2)<br>4 (3) |
| **Pat, 74, reads with text at double size** | Free, text ×2 | ✓ Get a dinner sorted for tonight<br>✓ See how to cook it | 12 (5)<br>1 (2) |
| **Rui, uses a keyboard, not a mouse or touch** | Free, keyboard only | ✓ Get a dinner sorted for tonight<br>✓ See how to cook it | 12 (5)<br>1 (2) |
| **Bea, small old phone, one hand on the bus** | Free, 320 px wide | ✓ Get a dinner sorted for tonight<br>✓ See what I need to buy | 12 (5)<br>1 (1) |
| **Gita, vegetarian family of four** | Free | ✓ Check it knows we’re vegetarian<br>✗ Get a dinner sorted for tonight | 1 (3)<br>15 (5) |
| **Hamid, likes to read the help first** | Free | ✓ Find out how to plan a week | 4 (3) |
| **Ola, on Free, wonders what paying gets her** | Free | ✓ See what Hearth is and what it costs | 2 (3) |
| **Ken, tried it, now wants to keep his plan** | Free | ✓ Get a dinner sorted for tonight<br>✓ Make an account so I don’t lose it | 12 (5)<br>2 (3) |
| **A curious first-timer who taps everything** | Free, 45 random taps | (wandering) |  |

## What got in the way, worst first

Ranked by how many people met it, times how badly it stops someone.

| # | Problem | Where | Detail | People |
|---|---|---|---|---|
| 1 | More than one big button | (start) | "Try it on this phone", "Sign in" | sam, priya, jordan, graeme, helen, mo, ana, chris, kerry, tom, dev, lou, fran, pat, rui, bea, gita, hamid, ola, ken, wanderer |
| 2 | No single main heading | (start) | 0 main headings | sam, priya, jordan, graeme, helen, mo, ana, chris, kerry, tom, dev, lou, fran, pat, rui, bea, gita, hamid, ola, ken, wanderer |
| 3 | Going round in circles | plan-choose | back on the same screen three times trying to "Get a dinner sorted for tonight" | sam, pat, rui, bea, ken |
| 4 | A tap that did nothing visible | plan-choose | tapping "Library" changed nothing you could see | sam, pat, rui, bea, ken |
| 5 | Got there, the long way round | plan-plate | "Get a dinner sorted for tonight" took 12 taps (a good app: 5) | sam, pat, rui, bea, ken |
| 6 | More than one big button | recipe | "Add to plan", "Start cooking" | sam, priya, graeme, chris, pat, rui, gita, wanderer |
| 7 | Long screen (300+ words) | recipe | 392 words | sam, priya, graeme, chris, pat, rui, gita, wanderer |
| 8 | Accessibility: label-content-name-mismatch | shopping | 1× serious (e.g. button[aria-label="Who’s doing the shop: change"]) | sam, priya, ana, wanderer |
| 9 | Accessibility: label-content-name-mismatch | plan-this-week | 1× serious (e.g. .plan-home-row) | priya, chris, hamid, wanderer |
| 10 | Long screen (300+ words) | plan-choose | 1485 words | sam, jordan, pat, rui, bea, hamid, ken |
| 11 | Crowded screen (35+ controls) | plan-choose | 77 controls | sam, jordan, pat, rui, bea, hamid, ken |
| 12 | Accessibility: label-content-name-mismatch | pantry | 2× serious (e.g. a[href$="#/pantry-fix"]) | mo, ana, wanderer |
| 13 | Long screen (300+ words) | library | 1244 words | jordan, graeme, chris, wanderer |
| 14 | Crowded screen (35+ controls) | library | 118 controls | jordan, graeme, chris, wanderer |
| 15 | Needed thing off the bottom of the screen | dashboard | "+ Upkeep Set up your home in a minute ›" was off the bottom of the screen | kerry, tom, dev, lou |
| 16 | More than one big button | settings | "", "", "", "Make an account" | gita, ola, ken, wanderer |
| 17 | Long screen (300+ words) | settings | 432 words | gita, ola, ken, wanderer |
| 18 | Crowded screen (35+ controls) | settings | 49 controls | gita, ola, ken, wanderer |
| 19 | Page scrolls sideways | plan-plate | the page scrolls sideways | pat, bea |
| 20 | Needed thing off the bottom of the screen | plan-plate | "Open the recipe" was off the bottom of the screen | sam, pat, rui |
| 21 | Couldn’t do it | recipe | couldn't "Swap Wednesday and Friday round" in 15 taps | priya |
| 22 | Couldn’t do it | meal-coach | couldn't "Find a cheap dinner I can make" in 12 taps | jordan |
| 23 | Couldn’t do it | plan-plate | couldn't "Put it on Tuesday" in 12 taps | jordan |
| 24 | Couldn’t do it | shopping | couldn't "See what I need to buy" in 12 taps | jordan |
| 25 | Couldn’t do it | menu | couldn't "Put the whole menu on Christmas Day" in 12 taps | helen |
| 26 | Couldn’t do it | shopping | couldn't "Put milk on my list" in 12 taps | mo |
| 27 | Ran out of things to try | shopping | nothing left to try for "Tick milk off, I’ve got it" | mo |
| 28 | Couldn’t do it | shopping | couldn't "Tick milk off, I’ve got it" in 7 taps | mo |
| 29 | Couldn’t do it | recipe | couldn't "Have the rest on Wednesday from the freezer" in 12 taps | chris |
| 30 | Cut off at the edge of the screen | plan-plate | cut off at the right edge: "Type anything", "INPUT", "Add" | pat |
| 31 | Keyboard: can’t reach it, or can’t see focus | plan-choose | can't see where focus is on "My meals" | rui |
| 32 | Keyboard: can’t reach it, or can’t see focus | plan-choose | can't see where focus is on "Everything" | rui |
| 33 | Keyboard: can’t reach it, or can’t see focus | plan-choose | can't see where focus is on "Library" | rui |
| 34 | Keyboard: can’t reach it, or can’t see focus | plan-choose | can't see where focus is on "Meat" | rui |
| 35 | Keyboard: can’t reach it, or can’t see focus | plan-choose | can't see where focus is on "Browned beef mince Library · Basics · se" | rui |
| 36 | Cut off at the edge of the screen | plan-plate | cut off at the right edge: "Add", "Sea bass, chips, peas: commas " | bea |
| 37 | Couldn’t do it | recipe | couldn't "Get a dinner sorted for tonight" in 15 taps | gita |
| 38 | Needed thing off the bottom of the screen | plan-this-week | "Add these to the plan" was off the bottom of the screen | priya, chris |
| 39 | Long screen (300+ words) | meal-coach | 314 words | jordan, gita |
| 40 | Crowded screen (35+ controls) | meal-coach | 88 controls | jordan, gita |
| 41 | Got there, the long way round | shopping | "See what I need to buy" took 3 taps (a good app: 1) | priya |
| 42 | Going round in circles | recipe | back on the same screen three times trying to "Swap Wednesday and Friday round" | priya |
| 43 | Going round in circles | plan-this-week | back on the same screen three times trying to "Swap Wednesday and Friday round" | priya |
| 44 | Going round in circles | library | back on the same screen three times trying to "Find a cheap dinner I can make" | jordan |
| 45 | A tap that did nothing visible | plan-plate | tapping "Add" changed nothing you could see | jordan |
| 46 | Going round in circles | plan-plate | back on the same screen three times trying to "Put it on Tuesday" | jordan |
| 47 | Going round in circles | plan-this-week | back on the same screen three times trying to "Put it on Tuesday" | jordan |
| 48 | A tap that did nothing visible | plan-plate | tapping "Add to the plate" changed nothing you could see | jordan |
| 49 | Going round in circles | plan-plate | back on the same screen three times trying to "See what I need to buy" | jordan |
| 50 | Going round in circles | shopping | back on the same screen three times trying to "See what I need to buy" | jordan |
| 51 | Code words on screen | menus | "vol-au-vents" on screen | helen |
| 52 | Accessibility: label-content-name-mismatch | menu | 3× serious (e.g. section[aria-labelledby="menu-starter-h"] > .menu-course-add) | helen |
| 53 | Going round in circles | menu | back on the same screen three times trying to "Put the whole menu on Christmas Day" | helen |
| 54 | Accessibility: label-content-name-mismatch | menu › Add to a list | 1× serious (e.g. button[aria-label="Add to Snack ideas"]) | helen |
| 55 | Going round in circles | shopping | back on the same screen three times trying to "Put milk on my list" | mo |
| 56 | Going round in circles | shopping-add | back on the same screen three times trying to "Put milk on my list" | mo |
| 57 | Going round in circles | shopping | back on the same screen three times trying to "Tick milk off, I’ve got it" | mo |
| 58 | Going round in circles | pantry-start | back on the same screen three times trying to "Tell it what I’ve already got" | ana |
| 59 | Going round in circles | plan-this-week | back on the same screen three times trying to "Have the rest on Wednesday from the freezer" | chris |
| 60 | Going round in circles | recipe | back on the same screen three times trying to "Have the rest on Wednesday from the freezer" | chris |
| 61 | Going round in circles | upkeep-setup | back on the same screen three times trying to "Set it up for a shared house" | tom |
| 62 | Accessibility: target-size | upkeep-job | 2× serious (e.g. .chip-toggle:nth-child(7)) | dev |
| 63 | Going round in circles | upkeep-job | back on the same screen three times trying to "Get reminded to service the boiler every year" | dev |
| 64 | Accessibility: label-content-name-mismatch | upkeep-room | 1× serious (e.g. .row-link) | dev |
| 65 | Going round in circles | upkeep | back on the same screen three times trying to "Add my guinea pig so I remember to clean the cage" | lou |
| 66 | Page scrolls sideways | plan-choose | the page scrolls sideways | pat |
| 67 | Something on top of what you tap | plan-plate | "Add" covered by help-link | pat |
| 68 | Something on top of what you tap | plan-plate | "Open the recipe" covered by plate-idea | pat |
| 69 | Page scrolls sideways | recipe | the page scrolls sideways | pat |
| 70 | Going round in circles | settings | back on the same screen three times trying to "Get a dinner sorted for tonight" | gita |
| 71 | A tap that did nothing visible | settings | tapping "Add to household" changed nothing you could see | gita |
| 72 | Going round in circles | meal-coach | back on the same screen three times trying to "Get a dinner sorted for tonight" | gita |
| 73 | Crowded screen (35+ controls) | shopping | 58 controls | priya |
| 74 | Needed thing off the bottom of the screen | library | "Your recipes" was off the bottom of the screen | jordan |
| 75 | More than one big button | foods | "Scan a barcode", "" | jordan |
| 76 | Needed thing off the bottom of the screen | recipe | "Start cooking" was off the bottom of the screen | graeme |
| 77 | Long screen (300+ words) | menus | 5073 words | helen |
| 78 | Crowded screen (35+ controls) | menus | 138 controls | helen |
| 79 | Needed thing off the bottom of the screen | menu | "Add the main, Roast turkey crown with lemon and th" was off the bottom of the screen | helen |
| 80 | Needed thing off the bottom of the screen | menu | "Add the pudding, Christmas pudding, to a menu of y" was off the bottom of the screen | helen |
| 81 | Crowded screen (35+ controls) | pantry-start | 41 controls | ana |
| 82 | Needed thing off the bottom of the screen | pantry-start | "Add to the pantry" was off the bottom of the screen | ana |
| 83 | Needed thing off the bottom of the screen | pantry-start | "Add 19 to the pantry" was off the bottom of the screen | ana |
| 84 | Needed thing off the bottom of the screen | recipe | "Save" was off the bottom of the screen | chris |
| 85 | Needed thing off the bottom of the screen | upkeep | "Rooms, pets and times of year Rename rooms, how ti" was off the bottom of the screen | lou |
| 86 | Needed thing off the bottom of the screen | settings | "+ Add someone who eats with you" was off the bottom of the screen | gita |
| 87 | Needed thing off the bottom of the screen | settings | "Add to household" was off the bottom of the screen | gita |
| 88 | Needed thing off the bottom of the screen | plan-choose | "Pumpkin and black bean chilli Library · Autumn · s" was off the bottom of the screen | hamid |
| 89 | Needed thing off the bottom of the screen | settings | "Make an account" was off the bottom of the screen | ken |

## Each journey, tap by tap

### Sam, 34, first time, tired after work

*welcome*

- arrived at dashboard
*Get a dinner sorted for tonight*

- dashboard: tapped "Choose tonight’s dinner"
- plan-choose: tapped "Back to the plan" (a guess: nothing matched)
- plan-plate?d=2026-12-14&s=dinner: tapped "Add"
- plan-plate?d=2026-12-14&s=dinner: tapped "+ Meal from recipes"
- plan-choose: tapped "Cheapest first" (a guess: nothing matched)
- plan-choose: tapped "My meals" (a guess: nothing matched)
- plan-choose: tapped "Everything" (a guess: nothing matched)
- plan-choose: tapped "Library" (a guess: nothing matched)
- plan-choose: tapped "More filters" (a guess: nothing matched)
- plan-choose: tapped "Meat" (a guess: nothing matched)
- plan-choose: tapped "More filters (1 on)" (a guess: nothing matched)
- plan-choose: tapped "Browned beef mince Library · Basics · serves 4 £ Budget Stea" (a guess: nothing matched)
*See how to cook it*

- plan-plate?d=2026-12-14&s=dinner: tapped "Open the recipe"
*See what I need to buy*

- recipe?r=…: tapped "Shop"

### Priya, parent of four, plans on a Sunday

*welcome*

- arrived at dashboard
*Plan dinners for the whole week*

- dashboard: tapped "Plan"
- plan-this-week: tapped "Fill 6 open dinners"
- plan-this-week: tapped "Add these to the plan"
*See what I need to buy*

- plan-this-week: tapped "More: shopping list, the whole week, the grid"
- plan-this-week: tapped "Update the shopping list"
- plan-this-week: tapped "Shop"
*Swap Wednesday and Friday round*

- shopping: tapped "More: send the list, add from the plan, arrange"
- shopping: tapped "Add everything from the plan"
- shopping: tapped "Plan"
- plan-this-week: tapped "Wed 16: Wednesday 16 December, 1 planned"
- plan-this-week: tapped "Open Wednesday’s recipe"
- recipe?r=…: tapped "Add to plan"
- recipe?r=…: tapped "Wed 16 Dec"
- recipe?r=…: tapped "Put on Wednesday 16 December"
- recipe?r=…: tapped "Add to plan"
- recipe?r=…: tapped "Fri 18 Dec"
- recipe?r=…: tapped "Put on Friday 18 December"
- recipe?r=…: tapped "Plan"
- plan-this-week: tapped "Wed 16: Wednesday 16 December, 2 planned"
- plan-this-week: tapped "Open Wednesday’s recipe"
- recipe?r=…: tapped "Add to plan"

### Jordan, 19, student, cooks for one on a budget

*welcome*

- arrived at dashboard
*Find a cheap dinner I can make*

- dashboard: tapped "Kitchen"
- kitchen: tapped "Community library Recipes that come with the app, ready to c"
- library: tapped "Your recipes"
- meals: tapped "What could I make? Recipes you could cook from the cupboards"
- meals-match: tapped "Kitchen"
- kitchen: tapped "Community library Recipes that come with the app, ready to c"
- library: tapped "Your recipes"
- meals: tapped "Community library Recipes to add from, ready to cook. ›"
- library: tapped "What Hearth opens" (a guess: nothing matched)
- library: tapped "See Hearth"
- hearth: tapped "Back to Meals"
- meals-home: tapped "Help me choose A few taps, and the recipes that fit: what it"
*Put it on Tuesday*

- meal-coach: tapped "Plan"
- plan-this-week: tapped "Add tonight’s dinner"
- plan-plate?d=2026-12-14&s=dinner: tapped "Add"
- plan-plate?d=2026-12-14&s=dinner: tapped "Add"
- plan-plate?d=2026-12-14&s=dinner: tapped "Plan"
- plan-this-week: tapped "Tue 15: Tuesday 15 December, nothing planned"
- plan-this-week: tapped "Add Tuesday’s dinner"
- plan-plate?d=2026-12-15&s=dinner: tapped "+ Meal from recipes" (a guess: nothing matched)
- plan-choose: tapped "Back to the plan"
- plan-plate?d=2026-12-15&s=dinner: tapped "+ Item broccoli, chips" (a guess: nothing matched)
- plan-plate?d=2026-12-15&s=dinner: tapped "Add to the plate"
- plan-plate?d=2026-12-15&s=dinner: tapped "Add to the plate"
*See what I need to buy*

- plan-plate?d=2026-12-15&s=dinner: tapped "Add to the plate"
- plan-plate?d=2026-12-15&s=dinner: tapped "Quick steps" (a guess: nothing matched)
- plan-plate?d=2026-12-15&s=dinner: tapped "Just the name" (a guess: nothing matched)
- plan-plate?d=2026-12-15&s=dinner: tapped "Find a recipe" (a guess: nothing matched)
- plan-plate?d=2026-12-15&s=dinner: tapped "Close" (a guess: nothing matched)
- plan-plate?d=2026-12-15&s=dinner: tapped "Shop"
- shopping: tapped "To buy"
- shopping: tapped "More: send the list, add from the plan, arrange"
- shopping: tapped "Things you buy"
- foods: tapped "Shop"
- shopping: tapped "To buy"
- shopping: tapped "More: send the list, add from the plan, arrange"

### Graeme, keen cook, family of four, wants something new

*welcome*

- arrived at dashboard
*Find something Thai to try*

- dashboard: tapped "Kitchen"
- kitchen: tapped "Community library Recipes that come with the app, ready to c"
- library: typed "thai"
- library?q=thai: tapped "Thai crab cakes with lime leaf and sweet chilli"
*Cook it, step by step*

- recipe?r=…: tapped "Start cooking"

### Helen, hosting Christmas for six

*welcome*

- arrived at dashboard
*Find a Christmas dinner menu*

- dashboard: tapped "Kitchen"
- kitchen: tapped "Menus Build your own, or pick one for any season or occasion"
- occasions: tapped "Christmas menus Starter to pudding, every kind of Christmas "
*Put the whole menu on Christmas Day*

- menus?o=christmas: tapped "Traditional Christmas Day Turkey with every trimming, from s"
- menu?o=christmas&m=traditional-christmas-day: tapped "Add this menu to My meals"
- menu?o=christmas&m=traditional-christmas-day: tapped "Add the starter, Spiced parsnip and apple soup, to a menu of"
- menu?o=christmas&m=traditional-christmas-day: tapped "+ A new menu"
- menu?o=christmas&m=traditional-christmas-day: tapped "Add Spiced parsnip and apple soup to a list, such as lunch i"
- menu?o=christmas&m=traditional-christmas-day: tapped "Add to Breakfast ideas"
- menu?o=christmas&m=traditional-christmas-day: tapped "Add the main, Roast turkey crown with lemon and thyme, to a "
- menu?o=christmas&m=traditional-christmas-day: tapped "My starter menu Adds a main"
- menu?o=christmas&m=traditional-christmas-day: tapped "Add Roast turkey crown with lemon and thyme to a list, such "
- menu?o=christmas&m=traditional-christmas-day: tapped "Add to Lunch ideas"
- menu?o=christmas&m=traditional-christmas-day: tapped "Add the pudding, Christmas pudding, to a menu of yours, with"
- menu?o=christmas&m=traditional-christmas-day: tapped "My starter menu Adds a pudding"

### Mo, standing in the supermarket

*welcome*

- arrived at dashboard
*Put milk on my list*

- dashboard: tapped "Shop"
- shopping: tapped "+ Add something"
- shopping-add: tapped "Add to list"
- shopping-add: tapped "Shop"
- shopping: tapped "More: send the list, add from the plan, arrange"
- shopping: tapped "Add everything from the plan"
- shopping: tapped "+ Add something"
- shopping-add: tapped "Add to list"
- shopping-add: tapped "Back to the list" (a guess: nothing matched)
- shopping: tapped "More: send the list, add from the plan, arrange"
- shopping: tapped "Add everything from the plan"
- shopping: tapped "To buy" (a guess: nothing matched)
*Tick milk off, I’ve got it*

- shopping: tapped "More: send the list, add from the plan, arrange" (a guess: nothing matched)
- shopping: tapped "Aisle order" (a guess: nothing matched)
- shopping: tapped "To buy" (a guess: nothing matched)
- shopping: tapped "What we have" (a guess: nothing matched)
- pantry: tapped "Shop"
- shopping: tapped "+ Add something" (a guess: nothing matched)
- shopping-add: tapped "Shop"

### Ana, wants to use what’s in the cupboard

*welcome*

- arrived at dashboard
*Tell it what I’ve already got*

- dashboard: tapped "Shop"
- shopping: tapped "What we have"
- pantry: tapped "Quick start Tick the everyday things you already have. ›"
- pantry-start: tapped "Add to the pantry"
- pantry-start: tapped "Pantry"
- pantry: tapped "Quick start Tick the everyday things you already have. ›"
- pantry-start: tapped "Tick all of these"
- pantry-start: tapped "Add 19 to the pantry"
*What can I make with it?*

- pantry: tapped "Kitchen"
- kitchen: tapped "What can I make? Meals from what is already in the house. ›"

### Chris, batch cooks on Sunday for the week

*welcome*

- arrived at dashboard
*Plan a big chilli on Sunday*

- dashboard: tapped "Kitchen"
- kitchen: tapped "Community library Recipes that come with the app, ready to c"
- library: typed "chilli"
- library?q=chilli: tapped "Pumpkin and black bean chilli"
- recipe?r=…: tapped "Make it"
- recipe?r=…: tapped "Sunday 20 December"
- recipe?r=…: tapped "Save"
*Have the rest on Wednesday from the freezer*

- recipe?r=…: tapped "Plan"
- plan-this-week: tapped "Wed 16: Wednesday 16 December, nothing planned"
- plan-this-week: tapped "Fill 5 open dinners"
- plan-this-week: tapped "Another idea for Wed 16 dinner"
- plan-this-week: tapped "Add these to the plan"
- plan-this-week: tapped "Open Wednesday’s recipe"
- recipe?r=…: tapped "Add to plan"
- recipe?r=…: tapped "Wed 16 Dec"
- recipe?r=…: tapped "Put on Wednesday 16 December"
- recipe?r=…: tapped "Plan"
- plan-this-week: tapped "Wed 16: Wednesday 16 December, 2 planned"
- plan-this-week: tapped "Open Wednesday’s recipe"

### Kerry, tired parent, house feels out of control

*welcome*

- arrived at dashboard
*Get the cleaning sorted*

- dashboard: tapped "+ Upkeep Set up your home in a minute ›"
- upkeep: tapped "Set up my home"
- upkeep-setup: tapped "Upkeep"
- upkeep: tapped "Set up my home"
- upkeep-setup: tapped "Next: when did you last…?"
- upkeep-last: tapped "Set up my jobs"
*Do one quick job now*

- upkeep: tapped "Start with change the towels"
- upkeep-guide&v=full: tapped "Next step"
- upkeep-guide&v=full: tapped "Finish"

### Tom, shares a house with three others

*welcome*

- arrived at dashboard
*Set it up for a shared house*

- dashboard: tapped "+ Upkeep Set up your home in a minute ›"
- upkeep: tapped "Set up my home"
- upkeep-setup: tapped "A shared house"
- upkeep-setup: tapped "Upkeep"
- upkeep: tapped "Set up my home"
- upkeep-setup: tapped "Next: when did you last…?"
- upkeep-last: tapped "Set up my jobs"

### Dev, first-time homeowner

*welcome*

- arrived at dashboard
*Get reminded to service the boiler every year*

- dashboard: tapped "+ Upkeep Set up your home in a minute ›"
- upkeep: tapped "Add jobs myself instead"
- upkeep-job: typed "Service the boiler"
- upkeep-job: tapped "Choose my own"
- upkeep-job: tapped "Add this job"

### Lou, has a guinea pig called Nibbles

*welcome*

- arrived at dashboard
*Add my guinea pig so I remember to clean the cage*

- dashboard: tapped "+ Upkeep Set up your home in a minute ›"
- upkeep: tapped "Set up my home"
- upkeep-setup: tapped "Upkeep"
- upkeep: tapped "Set up my home"
- upkeep-setup: tapped "Next: when did you last…?"
- upkeep-last: tapped "Set up my jobs"
- upkeep: tapped "Rooms, pets and times of year Rename rooms, how tidy you lik"
- upkeep-rooms: tapped "Your pets Who lives with you, and what they need ›"
- upkeep-pets: tapped "Guinea pig"
- upkeep-pets: tapped "Spot-clean the hutch Every day · 5 min"

### Fran, planning party food

*welcome*

- arrived at dashboard
*Start a list for party food*

- dashboard: tapped "Plan"
- plan-this-week: tapped "Lists Write down what you fancy ›"
- plan-lists: tapped "New list"
- plan-lists: typed "Party food"
*Add sausage rolls to it*

- plan-lists: tapped "Party food Nothing written yet ›"
- plan-list?id=770ec5c9-794b-4c5a-ac0d-8c0ea8d1d4e6: typed "Sausage rolls"
*Put sausage rolls on Saturday*

- plan-list?id=770ec5c9-794b-4c5a-ac0d-8c0ea8d1d4e6: tapped "Sausage rolls"
- plan-list?id=770ec5c9-794b-4c5a-ac0d-8c0ea8d1d4e6: tapped "Put on a day"
- plan-list?id=770ec5c9-794b-4c5a-ac0d-8c0ea8d1d4e6: tapped "Sat 19 Dec"
- plan-list?id=770ec5c9-794b-4c5a-ac0d-8c0ea8d1d4e6: tapped "Put on Saturday 19 December"

### Pat, 74, reads with text at double size

*welcome*

- arrived at dashboard
*Get a dinner sorted for tonight*

- dashboard: tapped "Choose tonight’s dinner"
- plan-choose: tapped "Back to the plan" (a guess: nothing matched)
- plan-plate?d=2026-12-14&s=dinner: tapped "Add"
- plan-plate?d=2026-12-14&s=dinner: tapped "+ Meal from recipes"
- plan-choose: tapped "Cheapest first" (a guess: nothing matched)
- plan-choose: tapped "My meals" (a guess: nothing matched)
- plan-choose: tapped "Everything" (a guess: nothing matched)
- plan-choose: tapped "Library" (a guess: nothing matched)
- plan-choose: tapped "More filters" (a guess: nothing matched)
- plan-choose: tapped "Meat" (a guess: nothing matched)
- plan-choose: tapped "More filters (1 on)" (a guess: nothing matched)
- plan-choose: tapped "Browned beef mince Library · Basics · serves 4 £ Budget Stea" (a guess: nothing matched)
*See how to cook it*

- plan-plate?d=2026-12-14&s=dinner: tapped "Open the recipe"

### Rui, uses a keyboard, not a mouse or touch

*welcome*

- arrived at dashboard
*Get a dinner sorted for tonight*

- dashboard: tapped "Choose tonight’s dinner"
- plan-choose: tapped "Back to the plan" (a guess: nothing matched)
- plan-plate?d=2026-12-14&s=dinner: tapped "Add"
- plan-plate?d=2026-12-14&s=dinner: tapped "+ Meal from recipes"
- plan-choose: tapped "Cheapest first" (a guess: nothing matched)
- plan-choose: tapped "My meals" (a guess: nothing matched)
- plan-choose: tapped "Everything" (a guess: nothing matched)
- plan-choose: tapped "Library" (a guess: nothing matched)
- plan-choose: tapped "More filters" (a guess: nothing matched)
- plan-choose: tapped "Meat" (a guess: nothing matched)
- plan-choose: tapped "More filters (1 on)" (a guess: nothing matched)
- plan-choose: tapped "Browned beef mince Library · Basics · serves 4 £ Budget Stea" (a guess: nothing matched)
*See how to cook it*

- plan-plate?d=2026-12-14&s=dinner: tapped "Open the recipe"

### Bea, small old phone, one hand on the bus

*welcome*

- arrived at dashboard
*Get a dinner sorted for tonight*

- dashboard: tapped "Choose tonight’s dinner"
- plan-choose: tapped "Back to the plan" (a guess: nothing matched)
- plan-plate?d=2026-12-14&s=dinner: tapped "Add"
- plan-plate?d=2026-12-14&s=dinner: tapped "+ Meal from recipes"
- plan-choose: tapped "Cheapest first" (a guess: nothing matched)
- plan-choose: tapped "My meals" (a guess: nothing matched)
- plan-choose: tapped "Everything" (a guess: nothing matched)
- plan-choose: tapped "Library" (a guess: nothing matched)
- plan-choose: tapped "More filters" (a guess: nothing matched)
- plan-choose: tapped "Meat" (a guess: nothing matched)
- plan-choose: tapped "More filters (1 on)" (a guess: nothing matched)
- plan-choose: tapped "Browned beef mince Library · Basics · serves 4 £ Budget Stea" (a guess: nothing matched)
*See what I need to buy*

- plan-plate?d=2026-12-14&s=dinner: tapped "Shop"

### Gita, vegetarian family of four

*welcome*

- arrived at dashboard
*Check it knows we’re vegetarian*

- dashboard: tapped "Settings"
*Get a dinner sorted for tonight*

- settings: tapped "+ Add someone who eats with you"
- settings: tapped "Add to household"
- settings: tapped "Add to household"
- settings: tapped "Free and Hearth" (a guess: nothing matched)
- hearth: tapped "Back to Meals"
- meals-home: tapped "Help me choose A few taps, and the recipes that fit: what it"
- meal-coach: tapped "Dinner, 386 recipes"
- meal-coach: tapped "Show 386 recipes"
- meal-coach-results?for=…: tapped "Change my answers"
- meal-coach?for=…: tapped "Any, 2239 recipes" (a guess: nothing matched)
- meal-coach?for=…: tapped "Dinner, 386 recipes"
- meal-coach?for=…: tapped "Breakfast, 95 recipes" (a guess: nothing matched)
- meal-coach?for=…: tapped "Show 95 recipes"
- meal-coach-results?for=…: tapped "Scrambled eggs" (a guess: nothing matched)
- recipe?r=…: tapped "Add to plan"

### Hamid, likes to read the help first

*welcome*

- arrived at dashboard
*Find out how to plan a week*

- dashboard: tapped "Plan tomorrow’s dinner"
- plan-choose: tapped "Pumpkin and black bean chilli Library · Autumn · serves 6 £ "
- plan-plate?d=2026-12-15&s=dinner: tapped "Plan"
- plan-this-week?d=2026-12-15: tapped "Help"

### Ola, on Free, wonders what paying gets her

*welcome*

- arrived at dashboard
*See what Hearth is and what it costs*

- dashboard: tapped "Settings"
- settings: tapped "Free and Hearth"

### Ken, tried it, now wants to keep his plan

*welcome*

- arrived at dashboard
*Get a dinner sorted for tonight*

- dashboard: tapped "Choose tonight’s dinner"
- plan-choose: tapped "Back to the plan" (a guess: nothing matched)
- plan-plate?d=2026-12-14&s=dinner: tapped "Add"
- plan-plate?d=2026-12-14&s=dinner: tapped "+ Meal from recipes"
- plan-choose: tapped "Cheapest first" (a guess: nothing matched)
- plan-choose: tapped "My meals" (a guess: nothing matched)
- plan-choose: tapped "Everything" (a guess: nothing matched)
- plan-choose: tapped "Library" (a guess: nothing matched)
- plan-choose: tapped "More filters" (a guess: nothing matched)
- plan-choose: tapped "Meat" (a guess: nothing matched)
- plan-choose: tapped "More filters (1 on)" (a guess: nothing matched)
- plan-choose: tapped "Browned beef mince Library · Basics · serves 4 £ Budget Stea" (a guess: nothing matched)
*Make an account so I don’t lose it*

- plan-plate?d=2026-12-14&s=dinner: tapped "Settings"
- settings: tapped "Make an account"

### A curious first-timer who taps everything

*welcome*

- arrived at dashboard
*wander*

- dashboard: tapped "Settings"
- settings: tapped "I have a code"
- settings: tapped "Make an account"
- (start): tapped "Sign in"
- (start): tapped "Email me a sign-in link instead"
- (start): tapped "I have forgotten my password"
- (start): tapped "Try it on this phone"
- first-run: tapped "Shop"
- shopping: tapped "Chickpeas, tinned 1 tin Recipes use ½ tin"
- shopping: tapped "Kitchen"
- kitchen: tapped "Shop"
- shopping: tapped "CHECK THE CUPBOARD (3): HONEY, OLIVE OIL, WHOLEGRAIN MUSTARD"
- shopping: tapped "New potatoes 4 potatoes"
- shopping: tapped "Upkeep"
- upkeep: tapped "Shop"
- shopping: tapped "Today"
- dashboard: tapped "Help"
- help?from=%23%2Fdashboard: tapped "What if I’m having a hard day?"
- help?g=hard-day&from=%23%2Fdashboard: tapped "Plan"
- plan-this-week: tapped "Lists Write down what you fancy ›"
- plan-lists: tapped "Kitchen"
- kitchen: tapped "Community library Recipes that come with the app, ready to c"
- library: tapped "Pan-fried salmon"
- recipe?r=…: tapped "Add to favourites"
- recipe?r=…: tapped "Settings"
- settings: tapped "Today"
- dashboard: tapped "Change portions of Honey mustard chickpea traybake with new "
- dashboard: tapped "Kitchen"
- kitchen: tapped "Today"
- dashboard: tapped "6 Things to buy Open the shopping list ›"
- shopping: tapped "Who’s doing the shop: change"
- shopping: tapped "Person 1"
- shopping: tapped "Me"
- shopping: tapped "+ Add something"
- shopping-add: tapped "Shop"
- shopping: tapped "I’ll go"
- shopping: tapped "Done shopping"
- shopping: tapped "What we have"
- pantry: tapped "Today"
- dashboard: tapped "Upkeep"
- upkeep: tapped "Settings"
- settings: tapped "Shop"
- shopping: tapped "Fresh parsley 1 pack Recipes use about 3 g"
- shopping: tapped "Help"
- help?from=%23%2Fshopping: tapped "Today"

