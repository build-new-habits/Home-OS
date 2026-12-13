// js/data/guides.js — 13 Dec 2026 v1
// How-to guides (Graeme, 13 Dec 2026: "We need how to guides like
// Alongside: Move does"). Built to Move's spec, alongside_howto_guides v3:
//   - Guides follow what people are trying to do, not the screens. Each
//     title is a question in the person's own words; 1–6 steps.
//   - "Guide me through it" is the main way: the box sits over the real app
//     and you tap the real buttons (components/guideMe.js).
//   - Every guide ends with "Did that work?"; "Not quite" offers 2–4 other
//     guides, one level deep, never looping back.
//   - The text lives here, once. Tests/guides.mjs checks each route exists,
//     each label is on that screen (where the screen can be drawn without
//     your data), and every "Not quite" target exists.
//   - A guide that has to explain a workaround is a design fault to fix.
//
// A step: { route, target, say, check }
//   route   the screen the step happens on ('' = any screen)
//   target  the start of the button's name, as a person reads it
//   say     what the box says; **bold** is the label on the button
//   check   false when the label only shows with your own data (the gate
//           can't draw it; it's walked in the browser trace instead)
// A step with no target is read, then "Next".

export const CATEGORIES = [
  { key: 'start', label: 'Getting started' },
  { key: 'meals', label: 'Planning meals' },
  { key: 'recipes', label: 'Recipes' },
  { key: 'shop', label: 'Shopping and the pantry' },
  { key: 'lists', label: 'Lists' },
  { key: 'upkeep', label: 'Upkeep' },
  { key: 'settings', label: 'Settings and your household' }
];

export const GUIDES = [
  // ---- Getting started ----
  {
    id: 'start', category: 'start', title: 'How do I start?',
    keywords: 'begin new first tour show me how',
    end: 'You’ll have seen the four parts of the app, and you can come back to this any time.',
    screens: ['dashboard'],
    steps: [
      { route: '', target: 'Today', say: 'Tap **Today** at the bottom.' },
      { route: 'dashboard', target: 'Show me how this works', say: 'Tap **Show me how this works**. It takes about a minute.' }
    ],
    notQuite: ['plan-week', 'upkeep-setup', 'text-size']
  },

  // ---- Planning meals ----
  {
    id: 'plan-week', category: 'meals', title: 'How do I plan this week’s dinners?',
    keywords: 'fill week dinners plan meals ideas suggest',
    end: 'Every open dinner this week has an idea. Keep the ones you like; the shopping list fills itself.',
    screens: ['plan-this-week', 'dashboard'],
    hearth: true,
    steps: [
      { route: '', target: 'Plan', say: 'Tap **Plan** at the bottom.' },
      { route: 'plan-this-week', target: 'Fill', say: 'Tap **Fill … open dinners**. You get an idea for each open dinner.' },
      { route: 'plan-this-week', say: 'Change any idea you don’t fancy with **Another**. Then keep the rest.' }
    ],
    notQuite: ['plan-one', 'find-recipe', 'shop-list']
  },
  {
    id: 'plan-one', category: 'meals', title: 'How do I put one dinner on a day?',
    keywords: 'add meal dinner day monday choose',
    end: 'That dinner is on the day, and what it needs is on your shopping list.',
    screens: ['plan-this-week', 'plan-plate', 'plan-choose'],
    steps: [
      { route: '', target: 'Plan', say: 'Tap **Plan** at the bottom.' },
      { route: 'plan-this-week', say: 'Tap the day you want along the top, for example **Mon**.' },
      { route: 'plan-this-week', target: '+ Add dinner', say: 'Tap **+ Add dinner**.', match: 'Dinner+ Add dinner' },
      { route: 'plan-plate', target: '+ Meal from recipes', say: 'Tap **+ Meal from recipes**.', check: false },
      { route: 'plan-choose', say: 'Search or scroll, then tap the recipe you want. Back here, **Next: tomorrow** goes straight on to the next day.' }
    ],
    notQuite: ['plan-week', 'find-recipe', 'cook-ahead']
  },
  {
    id: 'cook-ahead', category: 'meals', title: 'How do I cook today and eat it another day?',
    keywords: 'batch cook make ahead leftovers bake later mince pies freezer make it',
    end: 'It’s on “To make” for the day you cook, and on the plan as leftovers for the day you eat it.',
    screens: ['recipe'],
    steps: [
      { route: 'recipe', say: 'Open the recipe. You can find it in **Kitchen**, then **Community library** or **Your meals**.' },
      { route: 'recipe', target: 'Make it', say: 'Tap **Make it**.', check: false },
      { route: 'recipe', say: 'Choose the day you make it. Then choose when you eat it: the same day, another day, or **Making it, not eating it as a meal**. Tap **Save**.' }
    ],
    notQuite: ['plan-one', 'make-week', 'find-recipe']
  },
  {
    id: 'make-week', category: 'meals', title: 'How do I make something this week, day not decided?',
    keywords: 'this week no day undecided someday bake',
    end: 'It sits under “To make this week, no day yet” on the Plan until you choose a day.',
    screens: ['recipe', 'plan-this-week'],
    steps: [
      { route: 'recipe', target: 'Make it', say: 'On the recipe, tap **Make it**.', check: false },
      { route: 'recipe', say: 'Choose **This week, not sure which day**, then **Save**.' },
      { route: 'plan-this-week', say: 'When you know the day, open **Plan** and tap **Choose a day** beside it.' }
    ],
    notQuite: ['cook-ahead', 'plan-one']
  },

  // ---- Recipes ----
  {
    id: 'find-recipe', category: 'recipes', title: 'How do I find a recipe?',
    keywords: 'search library browse baking dinners truffles',
    end: 'Back from a recipe takes you to the same search, so you can pick another.',
    screens: ['library', 'kitchen'],
    steps: [
      { route: '', target: 'Kitchen', say: 'Tap **Kitchen** at the bottom.' },
      { route: 'kitchen', target: 'Community library', say: 'Tap **Community library**.' },
      { route: 'library', target: 'Dinners', say: 'Choose a kind of food, for example **Dinners** or **Baking and treats**. Or type in the search box.', check: false },
      { route: 'library', say: 'Choose a type to narrow it down, then open a recipe.' }
    ],
    notQuite: ['plan-one', 'cook-ahead', 'write-recipe']
  },
  {
    id: 'write-recipe', category: 'recipes', title: 'How do I add my own recipe?',
    keywords: 'write own recipe import link family',
    end: 'Your recipe is in Your recipes, ready to plan.',
    screens: ['meals-home', 'kitchen'],
    steps: [
      { route: '', target: 'Kitchen', say: 'Tap **Kitchen** at the bottom.' },
      { route: 'kitchen', target: 'Your meals', say: 'Tap **Your meals**.' },
      { route: 'meals-home', target: 'Write your own', say: 'Tap **Write your own**. If it’s on a website, tap **Import a recipe** instead.' }
    ],
    notQuite: ['find-recipe', 'plan-one']
  },

  // ---- Shopping and the pantry ----
  {
    id: 'shop-list', category: 'shop', title: 'Where’s my shopping list?',
    keywords: 'shop list buy groceries supermarket',
    end: 'Everything your plan needs is here, in packs you can buy. Tick things as they go in the basket.',
    screens: ['shopping'],
    steps: [
      { route: '', target: 'Shop', say: 'Tap **Shop** at the bottom.' },
      { route: 'shopping', target: 'To buy', say: 'This is **To buy**. Tick each thing as it goes in the basket.' },
      { route: 'shopping', target: 'Done shopping', say: 'When you’re finished, tap **Done shopping**. What you bought goes into the pantry.', check: false, ifMissing: 'It shows once there’s something in the basket.' }
    ],
    notQuite: ['have-it', 'pantry-cook']
  },
  {
    id: 'have-it', category: 'shop', title: 'What if I already have something?',
    keywords: 'have it cupboard already got remove',
    end: 'Things you have come off the list and stay in the pantry.',
    screens: ['shopping'],
    steps: [
      { route: '', target: 'Shop', say: 'Tap **Shop** at the bottom.' },
      { route: 'shopping', target: 'I have some of these', say: 'Tap **I have some of these**.', check: false, ifMissing: 'It shows once your plan puts something on the list.' },
      { route: 'shopping', say: 'Tap **Have it** on anything you already have. Tap **I have some of these** again when you’re done.' }
    ],
    notQuite: ['shop-list', 'pantry-cook']
  },
  {
    id: 'pantry-cook', category: 'shop', title: 'Do I have to tick meals off for the pantry?',
    keywords: 'pantry eaten ticked cooked update stock',
    end: 'No. Once a day has passed, the app takes its meals’ food out of the pantry for you, for everyone they were planned for. On the Plan or the Shop, a card asks “Did you make these?”. Tap any you didn’t make and the food goes back.',
    screens: ['plan-this-week', 'shopping'],
    steps: [],
    notQuite: ['shop-list', 'have-it']
  },

  // ---- Lists ----
  {
    id: 'christmas-list', category: 'lists', title: 'How do I make a list for Christmas?',
    keywords: 'list christmas occasion party menu notes',
    end: 'Type each dish on its own line. If it matches a recipe, you’ll be offered the recipe, so its shopping and nutrition come with it.',
    screens: ['plan-lists'],
    steps: [
      { route: '', target: 'Plan', say: 'Tap **Plan** at the bottom.' },
      { route: 'plan-this-week', target: 'Lists', say: 'Tap **Lists**.', match: 'ListsWrite down what you fancy' },
      { route: 'plan-lists', target: 'New list', say: 'Tap **New list**, then **Christmas**, then **Start the list**.' }
    ],
    notQuite: ['send-list', 'plan-one']
  },
  {
    id: 'send-list', category: 'lists', title: 'How do I send a list to family?',
    keywords: 'send share list message family whatsapp',
    end: 'Your phone’s share menu opens. Choose who to send it to. If your phone has no share menu, the list is copied, ready to paste.',
    screens: ['plan-list'],
    steps: [
      { route: 'plan-list', say: 'Open the list from **Plan**, then **Lists**.' },
      { route: 'plan-list', target: 'Send', say: 'Tap **Send**, beside the list’s name.' }
    ],
    notQuite: ['christmas-list']
  },

  // ---- Upkeep ----
  {
    id: 'upkeep-setup', category: 'upkeep', title: 'How do I set up Upkeep?',
    keywords: 'upkeep chores cleaning set up house rooms start',
    end: 'Your jobs are set up. Each day, Upkeep shows the ones that fit.',
    screens: ['upkeep', 'upkeep-setup', 'upkeep-last'],
    steps: [
      { route: '', target: 'Upkeep', say: 'Tap **Upkeep** at the bottom.' },
      { route: 'upkeep', target: 'Set up my home', say: 'Tap **Set up my home**.' },
      { route: 'upkeep-setup', target: 'A house', say: 'Choose where you live: **A house**, **A flat** or **A shared house**. Then choose about how long a day.' },
      { route: 'upkeep-setup', target: 'Next: when did you last', say: 'Tap **Next: when did you last…?**' },
      { route: 'upkeep-last', target: 'Set up my jobs', say: 'Answer what you can. **Not sure** is fine. Then tap **Set up my jobs**.' }
    ],
    notQuite: ['hard-day', 'clean-room']
  },
  {
    id: 'hard-day', category: 'upkeep', title: 'What if I’m having a hard day?',
    keywords: 'tired low energy hard day ill less time gentle',
    end: 'Today is smaller, and the cleaning that keeps you healthy still gets done. Stopping partway still counts.',
    screens: ['upkeep'],
    steps: [
      { route: '', target: 'Upkeep', say: 'Tap **Upkeep** at the bottom.' },
      { route: 'upkeep', target: 'Low', say: 'Under “Today feels”, tap **Low**.', check: false },
      { route: 'upkeep', target: '15', say: 'Under “Minutes”, tap **15**. Today shrinks to fit.', check: false }
    ],
    notQuite: ['clean-room', 'move-job']
  },
  {
    id: 'clean-room', category: 'upkeep', title: 'How do I clean one room?',
    keywords: 'room bathroom kitchen clean steps do it with me',
    end: 'Every job in that room is listed, with how often it comes round. Do it with me shows one step at a time.',
    screens: ['upkeep', 'upkeep-room'],
    steps: [
      { route: '', target: 'Upkeep', say: 'Tap **Upkeep** at the bottom.' },
      { route: 'upkeep', target: 'Bathroom', say: 'Under **Rooms**, tap the room, for example **Bathroom**.', check: false },
      { route: 'upkeep-room', say: 'Choose a job. On Upkeep’s Today, a job’s name opens **Do it with me**: one step at a time.' }
    ],
    notQuite: ['hard-day', 'move-job']
  },
  {
    id: 'move-job', category: 'upkeep', title: 'How do I move a job to another day?',
    keywords: 'move job day week swap later heavy',
    end: 'The job is on the day you chose. On Hearth the week is spread for you, so no day is heavy.',
    screens: ['upkeep-week'],
    steps: [
      { route: '', target: 'Upkeep', say: 'Tap **Upkeep** at the bottom.' },
      { route: 'upkeep', target: 'The week', say: 'Tap **The week**.', check: false },
      { route: 'upkeep-week', say: 'Open a day, then tap **Move to another day** beside a job.' }
    ],
    notQuite: ['hard-day', 'clean-room']
  },

  // ---- Settings ----
  {
    id: 'text-size', category: 'settings', title: 'How do I make the text bigger?',
    keywords: 'text size bigger font read contrast theme dark easier',
    end: 'Every screen uses your size. There’s also a theme, high contrast and an easier-to-read font.',
    screens: ['settings'],
    steps: [
      { route: '', target: 'Today', say: 'Tap **Today** at the bottom.' },
      { route: 'dashboard', target: 'Settings', say: 'Tap **Settings**.', check: false },
      { route: 'settings', target: 'How it looks', say: 'Tap **How it looks: text size, theme, contrast**.' },
      { route: 'settings', target: 'Large', say: 'Under text size, tap **Large** or **Largest**.' }
    ],
    notQuite: ['start', 'household']
  },
  {
    id: 'household', category: 'settings', title: 'How do I add someone who eats with us?',
    keywords: 'household family partner children portions people add',
    end: 'Meals and the shopping list now count them.',
    screens: ['settings'],
    steps: [
      { route: '', target: 'Today', say: 'Tap **Today** at the bottom.' },
      { route: 'dashboard', target: 'Settings', say: 'Tap **Settings**.', check: false },
      { route: 'settings', target: '+ Add someone who eats with you', say: 'Tap **+ Add someone who eats with you**.', check: false }
    ],
    notQuite: ['text-size', 'plan-week']
  }
];

/** Guides for a screen (On this screen), best first. Pure. */
export function guidesFor(path, { hearth = false } = {}) {
  return GUIDES.filter((g) => (g.screens || []).includes(path) && (hearth || !g.hearth)).slice(0, 3);
}

/** Plain matching on titles and keywords; nothing sent anywhere. Pure. */
export function searchGuides(term, { hearth = false } = {}) {
  const words = String(term || '').toLowerCase().split(/\s+/).filter((w) => w.length > 1);
  if (!words.length) return [];
  return GUIDES
    .filter((g) => hearth || !g.hearth)
    .map((g) => {
      const hay = `${g.title} ${g.keywords || ''}`.toLowerCase();
      return { g, n: words.filter((w) => hay.includes(w)).length };
    })
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n)
    .map((x) => x.g);
}

export function guideById(id) {
  return GUIDES.find((g) => g.id === id) || null;
}
