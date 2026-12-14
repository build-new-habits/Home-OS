// Tests/explorer-trace/personas.mjs — 14 Dec 2026 v1
// The people the explorer trace plays. Each arrives cold: the sign-in page,
// "Try it on this phone", the welcome questions, then their own goals in
// their own words. Nobody is given a route. The explorer picks what to tap
// from the words on screen (engine.mjs), the way a first-timer does.
//
// A goal:
//   say    what they'd tell a friend they were trying to do
//   words  what they'd look for on screen, most telling first
//   avoid  words that would put them off
//   type   { text, field } to type into a box whose label matches `field`
//   ideal  taps a good app would need
//   done   (probe, screen) => true when the goal is met. `probe` is the
//          app's own saved data; `screen` is { route, h1, text, sheet }.
//
// Settings: tier ('free' | 'hearth'), people (the welcome answer, or 'skip'),
// viewport, fontScale, keyboard (no touch at all), reducedMotion.

const has = (re) => (s) => re.test(`${s.h1}\n${s.text}\n${s.sheet}`);
const all = (s) => `${s.text}\n${s.sheet}`;
const at = (path) => (s) => s.route.replace(/^\//, '').split('?')[0] === path;
const dinnerOn = (offset) => (p) => p.plan.some((e) => e.slot === 'dinner' && e.date === p.dates[offset]);
const DOW = (name) => (p) => p.plan.some((e) => e.slot === 'dinner' && e.dayName === name);

const tonight = {
  say: 'Get a dinner sorted for tonight',
  words: ['tonight', 'dinner', 'plan a meal', 'choose', 'pick', 'add', 'meal'],
  avoid: ['whole week', 'upkeep', 'christmas'],
  ideal: 5,
  done: (p) => dinnerOn(0)(p)
};
const howToCook = {
  say: 'See how to cook it',
  words: ['open the recipe', 'recipe', 'cook', 'method', 'open', 'tonight'],
  ideal: 2,
  done: (p, s) => /^(recipe|plan-cook|cook)$/.test(s.route.replace(/^\//, '').split('?')[0]) && /method|step|0:00|ingredients/i.test(s.text)
};
const whatToBuy = {
  say: 'See what I need to buy',
  words: ['shop', 'shopping', 'list', 'to buy', 'buy'],
  ideal: 1,
  done: (p, s) => at('shopping')(s) && p.shopCount > 0 && !/nothing to buy/i.test(s.text)
};

export const PERSONAS = [
  {
    id: 'sam', who: 'Sam, 34, first time, tired after work', tier: 'free', people: 2,
    goals: [tonight, howToCook, whatToBuy]
  },
  {
    id: 'priya', welcome: 'tonight', who: 'Priya, parent of four, plans on a Sunday', tier: 'hearth', people: 4,
    goals: [
      { say: 'Plan dinners for the whole week', words: ['fill', 'plan the whole week', 'whole week', 'plan', 'week'], ideal: 4,
        done: (p) => p.dates.slice(0, 7).filter((d) => p.plan.some((e) => e.slot === 'dinner' && e.date === d)).length >= 5 },
      whatToBuy,
      { say: 'Swap Wednesday and Friday round', words: ['plan', 'wednesday', 'move to another day', 'move', 'friday'], ideal: 5,
        before: (p) => ({ wed: p.plan.find((e) => e.slot === 'dinner' && e.dayName === 'Wednesday') }),
        done: (p, s, memo) => !!(memo.wed && p.plan.some((e) => e.slot === 'dinner' && e.dayName === 'Friday' && e.meal_id === memo.wed.meal_id)
          && !p.plan.some((e) => e.id === memo.wed.id && e.dayName === 'Wednesday')) }
    ]
  },
  {
    id: 'jordan', who: 'Jordan, 19, student, cooks for one on a budget', tier: 'free', people: 1,
    goals: [
      { say: 'Find a cheap dinner I can make', words: ['kitchen', 'recipes', 'budget', 'cheap', '£'], ideal: 4,
        done: (p, s) => at('recipe')(s) && /budget|£/i.test(s.text) },
      { say: 'Put it on Tuesday', words: ['add to plan', 'plan', 'tuesday', 'add'], ideal: 3, done: DOW('Tuesday') },
      whatToBuy
    ]
  },
  {
    id: 'graeme', welcome: 'tonight', who: 'Graeme, keen cook, family of four, wants something new', tier: 'hearth', people: 4,
    goals: [
      { say: 'Find something Thai to try', words: ['kitchen', 'recipes', 'search', 'find', 'thai'], type: { text: 'thai', field: /search|find|type/i }, ideal: 4,
        done: (p, s) => at('recipe')(s) && /thai/i.test(s.text) },
      { say: 'Cook it, step by step', words: ['make it', 'cook', 'start cooking', 'step', 'cook now', 'today'], ideal: 3,
        done: (p, s) => /^(cook|plan-cook)$/.test(s.route.replace(/^\//, '').split('?')[0]) || /step 1\b|done — next step/i.test(all(s)) }
    ]
  },
  {
    id: 'helen', welcome: 'tonight', who: 'Helen, hosting Christmas for six', tier: 'hearth', people: 6,
    goals: [
      { say: 'Find a Christmas dinner menu', words: ['kitchen', 'christmas', 'menus', 'menu', 'occasion'], ideal: 3,
        done: (p, s) => /menu/i.test(s.route) && /christmas/i.test(s.text) },
      { say: 'Put the whole menu on Christmas Day', words: ['add', 'plan', 'christmas day', 'friday 25', '25', 'add to plan', 'menu'], ideal: 3,
        done: (p) => p.plan.filter((e) => e.date === '2026-12-25').length >= 2 }
    ]
  },
  {
    id: 'mo', who: 'Mo, standing in the supermarket', tier: 'free', people: 'skip',
    goals: [
      { say: 'Put milk on my list', words: ['shop', 'add something', '+ add', 'add'], type: { text: 'milk', field: /add|item|what|name|type/i }, ideal: 3,
        done: (p) => p.shop.some((i) => /milk/i.test(i.name)) },
      { say: 'Tick milk off, I’ve got it', words: ['shop', 'milk', 'got it', 'tick'], ideal: 2,
        done: (p) => p.shop.some((i) => /milk/i.test(i.name) && (i.checked || i.got_at || i.is_checked || i.done)) }
    ]
  },
  {
    id: 'ana', welcome: 'tonight', who: 'Ana, wants to use what’s in the cupboard', tier: 'free', people: 2,
    goals: [
      { say: 'Tell it what I’ve already got', words: ['shop', 'what we have', 'pantry', 'quick start', 'tick', 'milk', 'eggs', 'pasta', 'done', 'add'], ideal: 6,
        done: (p) => p.stock >= 3 },
      { say: 'What can I make with it?', words: ['kitchen', 'what can i make', 'tonight', 'use up', 'you have', 'have'], ideal: 3,
        done: (p, s) => /you have everything|need \d|uses up|what you have/i.test(s.text) && /recipe|tonight|kitchen/.test(s.route) }
    ]
  },
  {
    id: 'chris', welcome: 'tonight', who: 'Chris, batch cooks on Sunday for the week', tier: 'hearth', people: 3,
    goals: [
      { say: 'Plan a big chilli on Sunday', words: ['kitchen', 'recipes', 'search', 'chilli', 'make it', 'add to plan', 'sunday'], type: { text: 'chilli', field: /search|find|type/i }, ideal: 6,
        done: (p) => p.plan.some((e) => /chilli/i.test(e.name) && e.dayName === 'Sunday') },
      { say: 'Have the rest on Wednesday from the freezer', words: ['wednesday', 'freezer', 'ready', 'leftover', 'from the freezer', 'plan'], ideal: 4,
        done: (p) => p.plan.some((e) => /chilli/i.test(e.name) && e.dayName === 'Wednesday') }
    ]
  },
  {
    id: 'kerry', welcome: 'skip', who: 'Kerry, tired parent, house feels out of control', tier: 'free', people: 4,
    goals: [
      { say: 'Get the cleaning sorted', words: ['upkeep', 'set up my home', 'a house', 'next', 'set up my jobs'], ideal: 4, done: (p) => p.jobs > 0 },
      { say: 'Do one quick job now', words: ['15', 'start with', 'do it with me', 'next step', 'mark done', 'done'], ideal: 4,
        before: (p) => ({ start: p.doneToday }), done: (p, s, memo) => p.doneToday > memo.start }
    ]
  },
  {
    id: 'tom', welcome: 'skip', who: 'Tom, shares a house with three others', tier: 'free', people: 4,
    goals: [
      { say: 'Set it up for a shared house', words: ['upkeep', 'set up my home', 'a shared house', 'next', 'set up my jobs'], ideal: 4,
        done: (p) => p.homeType === 'shared' && p.jobs > 0 },
      { say: 'See whose turn it is', words: ['rota', 'whose turn', 'turn', 'share'], ideal: 2, done: (p, s) => /rota|turn/i.test(s.text) && at('upkeep')(s) }
    ]
  },
  {
    id: 'dev', welcome: 'skip', who: 'Dev, first-time homeowner', tier: 'hearth', people: 2,
    goals: [
      { say: 'Get reminded to service the boiler every year', words: ['upkeep', 'add jobs myself', 'add this job', 'every year', 'once a year', 'year', 'boiler', 'add'], type: { text: 'Service the boiler', field: /job|what|name|title|write/i }, ideal: 5,
        done: (p) => p.jobNames.some((n) => /boiler/i.test(n)) }
    ]
  },
  {
    id: 'lou', welcome: 'skip', who: 'Lou, has a guinea pig called Nibbles', tier: 'free', people: 1,
    goals: [
      { say: 'Add my guinea pig so I remember to clean the cage', words: ['upkeep', 'set up my home', 'next', 'set up my jobs', 'rooms, pets', 'your pets', 'pets', 'guinea pig', 'cage', 'clean', 'add'], ideal: 7,
        done: (p) => p.pets > 0 && p.petJobs > 0 }
    ]
  },
  {
    id: 'fran', welcome: 'skip', who: 'Fran, planning party food', tier: 'free', people: 3,
    goals: [
      { say: 'Start a list for party food', words: ['lists', 'new list', 'list', 'plan'], type: { text: 'Party food', field: /name/i, not: /search/i }, ideal: 4,
        done: (p) => p.lists.some((l) => /party/i.test(l.title || l.name || '')) },
      { say: 'Add sausage rolls to it', words: ['party food', 'add'], type: { text: 'Sausage rolls', field: /add|write|type|item|list/i, not: /search|name$/i }, ideal: 2,
        done: (p) => p.listItems.some((i) => /sausage/i.test(i.name)) },
      { say: 'Put sausage rolls on Saturday', words: ['sausage rolls', 'put on a day', 'saturday', 'day'], ideal: 3,
        done: (p) => p.listItems.some((i) => /sausage/i.test(i.name) && i.placed_on && new Date(`${i.placed_on}T12:00:00`).getDay() === 6) }
    ]
  },
  {
    id: 'pat', who: 'Pat, 74, reads with text at double size', tier: 'free', people: 2, fontScale: 2,
    goals: [tonight, howToCook]
  },
  {
    id: 'rui', who: 'Rui, uses a keyboard, not a mouse or touch', tier: 'free', people: 2, keyboard: true,
    goals: [tonight, howToCook]
  },
  {
    id: 'bea', who: 'Bea, small old phone, one hand on the bus', tier: 'free', people: 1, viewport: { width: 320, height: 640 },
    goals: [tonight, whatToBuy]
  },
  {
    id: 'gita', who: 'Gita, vegetarian family of four', tier: 'free', people: 4, diet: 'Vegetarian',
    goals: [
      { say: 'Check it knows we’re vegetarian', words: ['settings', 'household', 'who eats', 'diet', 'vegetarian', 'people'], ideal: 3,
        done: (p, s) => /vegetarian/i.test(s.text) && /settings|household/.test(s.route) },
      tonight
    ]
  },
  {
    id: 'hamid', welcome: 'skip', who: 'Hamid, likes to read the help first', tier: 'free', people: 2,
    goals: [
      { say: 'Find out how to plan a week', words: ['help', 'plan', 'week', 'how'], ideal: 3, done: (p, s) => at('help')(s) && /week/i.test(s.text) && /plan/i.test(s.text) }
    ]
  },
  {
    id: 'ola', welcome: 'tonight', who: 'Ola, on Free, wonders what paying gets her', tier: 'free', people: 2,
    goals: [
      { say: 'See what Hearth is and what it costs', words: ['hearth', 'more', 'upgrade', 'settings', 'see what'], ideal: 3, done: (p, s) => /hearth/i.test(s.text) && /£\d/.test(s.text) }
    ]
  },
  {
    id: 'ken', who: 'Ken, tried it, now wants to keep his plan', tier: 'free', people: 2,
    goals: [
      tonight,
      { say: 'Make an account so I don’t lose it', words: ['settings', 'account', 'keep', 'sign up', 'save'], ideal: 3,
        done: (p, s) => /email/i.test(s.text) && /account|sign/i.test(s.text) && !/first-run/.test(s.route) }
    ]
  },
  {
    id: 'wanderer', welcome: 'tonight', who: 'A curious first-timer who taps everything', tier: 'free', people: 3, wander: 45,
    goals: []
  }
];
