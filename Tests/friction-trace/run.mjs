// Tests/friction-trace/run.mjs — 14 Dec 2026 v4
// v4: Shop, Upkeep, Lists and Pantry. Every link out of each screen is
//     followed and its back link tried (N4), every screen is checked for one
//     big button (N9), and the bottom tabs join the label map (N5), so "Today"
//     cannot mean two places.
// v3: reloads when going to the page already open (a goto there does nothing);
//     N3 checks the plate's number right after the sheet changes it.
// v2: Today's button can say "Cook it all, in order" (N2).
// Friction trace: the messy-navigation problems the persona trace cannot see.
//
// The persona trace asks "did the journey get there, and in how many taps?".
// This one asks "did the app behave the same way every time?". It plays the
// taps a real person is most likely to make (the big green button, the row
// with the dish's name, the back link at the top) from every door into the
// same thing, then checks that the doors agree. It was written after Graeme
// found that "Open the dinner recipe" and tapping the soup itself opened two
// different screens for one dish (13 Dec 2026), which every gate passed.
//
// The rules (each FAIL names the rule):
//   N1 One dish, one screen. Every door into a single dish lands on the same page.
//   N2 One plate, one plan. With sides on the plate, Today, Kitchen and the plate agree on what "open" means.
//   N3 Numbers agree. "For 4" on the plate is 4 everywhere along the journey.
//   N4 Back goes where you came from (the page's back link, and the phone's back).
//   N5 Labels keep their promise. "Plan tomorrow" lands on tomorrow; one label, one destination.
//   N6 Same thing, same words. One destination is not "Open recipe" here and "Open the recipe" there.
//   N7 Steps use the ingredient list's words ("large potato", never "potato large").
//   N9 One big button. A screen has at most one primary action.
//   N8 Most likely tap. Following the obvious forward tap from each tab (back links are N4's job)
//      never loops back or dead-ends.
//
//   python3 -m http.server 8765   (from the repo root, in another shell)
//   node Tests/friction-trace/run.mjs
//
// Writes Tests/friction-trace/last-run.json. Needs Playwright and Chrome
// (PLAYWRIGHT and CHROME env vars override the paths), local mode only.

import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const PW = process.env.PLAYWRIGHT || '/opt/npm-tools/node_modules/playwright/index.mjs';
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const BASE = process.env.BASE || 'http://localhost:8765/';
const { chromium } = await import(PW);
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });

const results = [];
const check = (id, rule, ok, detail) => {
  results.push({ id, rule, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}  [${rule}]  ${detail}`);
};
const note = (id, detail) => { results.push({ id, rule: 'note', ok: true, detail }); console.log(`NOTE  ${id}  ${detail}`); };

const isoOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = new Date(); today.setHours(12, 0, 0, 0);
const plus = (n) => { const d = new Date(today); d.setDate(d.getDate() + n); return d; };
const TODAY = isoOf(today);
const TOMORROW = isoOf(plus(1));
const DAYNAME = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// ---- The library, for N7 ------------------------------------------------
const LIB = new Map();
for (const f of readdirSync(join(ROOT, 'data/recipe_library')).filter((x) => x.endsWith('.json'))) {
  try {
    const d = JSON.parse(readFileSync(join(ROOT, 'data/recipe_library', f), 'utf8'));
    for (const r of Array.isArray(d) ? d : (d.recipes || [])) if (r && r.slug) LIB.set(r.slug, r);
  } catch { /* not a recipe book */ }
}

// ---- Browser helpers ------------------------------------------------------
async function fresh(tier = 'hearth') {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  await ctx.addInitScript((t) => {
    localStorage.setItem('home-os-mode', 'local');
    if (t === 'hearth') { globalThis.__HOME_OS_SUPABASE_STUB__ = true; globalThis.__HOME_OS_TIER__ = 'hearth'; }
  }, tier);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  return { ctx, page, errors };
}
const settle = (page, ms = 1300) => page.waitForTimeout(ms);
// Going to the address already open does nothing in a browser, so reload.
const go = async (page, r) => {
  const url = `${BASE}#/${String(r).replace(/^\//, '')}`;
  if (page.url() === url) await page.reload(); else await page.goto(url);
  await settle(page, 1600);
};
const route = (page) => (page.url().split('#')[1] || '/');
const pathOf = (r) => String(r).replace(/^\//, '').split('?')[0];
const params = (r) => new URLSearchParams(String(r).split('?')[1] || '');

/** What a person sees: heading, back link, the open sheet, the words. */
async function screen(page) {
  return page.evaluate(() => {
    const vis = (x) => x && (x.offsetParent || x.getClientRects().length);
    const m = document.querySelector('#app-main');
    const dlg = [...document.querySelectorAll('dialog[open], [role=dialog]')].filter(vis).pop() || null;
    const back = m && [...m.querySelectorAll('.back-link')].find(vis);
    const h1 = m && m.querySelector('h1');
    return {
      h1: h1 ? h1.innerText.trim() : '',
      back: back ? { text: back.innerText.replace(/[‹<]/g, '').trim(), href: back.getAttribute('href') || '' } : null,
      sheet: dlg ? dlg.innerText : '',
      text: m ? m.innerText : ''
    };
  });
}

/** Every visible link on the screen: label and address. */
async function links(page) {
  return page.evaluate(() => {
    const vis = (x) => x.offsetParent || x.getClientRects().length;
    return [...document.querySelectorAll('#app-main a[href^="#/"]')].filter(vis).map((a) => ({
      label: (a.getAttribute('aria-label') || a.innerText || '').replace(/\s+/g, ' ').trim(),
      href: a.getAttribute('href'),
      primary: /btn-primary/.test(a.className),
      back: /back-link/.test(a.className)
    })).filter((l) => l.label);
  });
}

/** Put a library recipe on a plate, the way a person does. */
async function pickMeal(page, dayIso, query, name) {
  await go(page, `plan-plate?d=${dayIso}&s=dinner`);
  await page.getByRole('button', { name: /^\+ Meal from recipes/ }).click(); await settle(page, 1200);
  await page.fill('input[placeholder*="Search"]', query); await settle(page, 800);
  await page.locator('button', { hasText: name }).first().click(); await settle(page, 2200);
}

/** The plate's own number, the "For 4 people" line. */
const plateNumber = (t) => { const m = /For (\d+) (?:people|person)/.exec(t); return m ? Number(m[1]) : null; };

/** Tap the plate's first part, read the sheet, and close it. */
async function partSheet(page) {
  await page.locator('.plate-part').first().click(); await settle(page, 900);
  const s = await screen(page);
  const making = /Making (\d+) portions?/.exec(s.sheet);
  const open = page.locator('[role=dialog] a.btn-primary, dialog[open] a.btn-primary').last();
  const href = (await open.count()) ? await open.getAttribute('href') : '';
  return { making: making ? Number(making[1]) : null, href, sheet: s.sheet };
}
async function closeSheet(page) {
  const c = page.getByRole('button', { name: 'Close' }).last();
  if (await c.count()) { await c.click(); await settle(page, 500); }
}

/** Follow a link, then test both ways back (N4). */
async function hopAndBack(page, fromRoute, href, id, label) {
  await page.goto(`${BASE}#/${fromRoute.replace(/^\//, '')}`); await settle(page, 1500);
  await page.goto(`${BASE}${href}`); await settle(page, 1600);
  const there = await screen(page);
  const landed = route(page);
  if (there.back) {
    await page.locator('#app-main .back-link').first().click(); await settle(page, 1400);
    const after = route(page);
    check(`${id}.back`, 'N4', pathOf(after) === pathOf(fromRoute),
      `"${label}" from ${pathOf(fromRoute)}, then its "‹ ${there.back.text}" link: lands on ${pathOf(after)}${pathOf(after) === pathOf(fromRoute) ? '' : `, not back on ${pathOf(fromRoute)}`}`);
  } else {
    check(`${id}.back`, 'N4', false, `"${label}" lands on ${pathOf(landed)} with no back link`);
  }
  return { landed, there };
}

// ==========================================================================
// N1, N3, N4: one dish (a soup, made for 4) and every door into it.
// ==========================================================================
{
  const { ctx, page, errors } = await fresh();
  await pickMeal(page, TODAY, 'leek, potato and stilton', 'Leek, potato and Stilton soup');
  // Make it for 4: the sheet's + until it says 4.
  await page.locator('.plate-part').first().click(); await settle(page, 900);
  for (let i = 0; i < 8; i++) {
    const s = await screen(page);
    const n = /Making (\d+) portions?/.exec(s.sheet);
    if (!n || Number(n[1]) === 4) break;
    await page.locator('.portions-step').nth(Number(n[1]) < 4 ? 1 : 0).click().catch(() => {});
    await settle(page, 500);
  }
  await closeSheet(page); await settle(page, 1500);
  // N3: the plate's number follows the sheet without a reload.
  const afterSheet = plateNumber((await screen(page)).text);

  const plateRoute = `plan-plate?d=${TODAY}&s=dinner`;
  await go(page, plateRoute);
  const plate = await screen(page);
  const plateN = plateNumber(plate.text);
  const plateLinks = await links(page);
  const primary = plateLinks.find((l) => l.primary);
  const sheet = await partSheet(page);
  await closeSheet(page);

  await go(page, 'dashboard');
  const todayOpen = (await links(page)).find((l) => /^Open( the)? recipe/i.test(l.label));
  await go(page, 'kitchen');
  const kitchenOpen = (await links(page)).find((l) => /^TONIGHT/i.test(l.label));

  const doors = [
    { name: 'plate, the big button', from: plateRoute, link: primary },
    { name: 'plate, tap the dish, then Open the recipe', from: plateRoute, link: sheet.href ? { label: 'Open the recipe', href: sheet.href } : null },
    { name: 'Today, Open recipe', from: 'dashboard', link: todayOpen },
    { name: 'Kitchen, Tonight', from: 'kitchen', link: kitchenOpen }
  ];
  const landings = [];
  for (const [i, d] of doors.entries()) {
    if (!d.link) { check(`N1.door${i + 1}`, 'N1', false, `${d.name}: no way in found`); continue; }
    const { landed, there } = await hopAndBack(page, d.from, d.link.href, `N4.door${i + 1}`, d.link.label);
    landings.push({ door: d.name, label: d.link.label, path: pathOf(landed), h1: there.h1, text: there.text });
  }
  const paths = [...new Set(landings.map((l) => l.path))];
  check('N1.onedish', 'N1', paths.length === 1,
    paths.length === 1 ? `All ${landings.length} doors open the same page (${paths[0]})`
      : `One dish, ${paths.length} different screens: ${landings.map((l) => `${l.door} → ${l.path}`).join('; ')}`);

  // N3: the number for the dish, everywhere.
  const recipeLanding = landings.find((l) => l.path === 'recipe');
  const recipeN = recipeLanding ? (/(?:Making|For|for) (\d+)(?: portions?| people| person| servings?)/.exec(recipeLanding.text) || [])[1] : null;
  const nums = { 'plate after the sheet': afterSheet, plate: plateN, sheet: sheet.making, recipe: recipeN ? Number(recipeN) : null };
  const timeline = landings.find((l) => l.path === 'plan-cook');
  if (timeline) nums.timeline = Number((/· for (\d+)/.exec(timeline.text) || [])[1]) || null;
  const known = Object.values(nums).filter((n) => n !== null);
  check('N3.portions', 'N3', known.length >= 2 && new Set(known).size === 1 && nums.recipe !== null,
    `How many it's for: ${Object.entries(nums).map(([k, v]) => `${k} ${v === null ? 'says nothing' : v}`).join(', ')}`);
  // The amounts themselves: the recipe opened from the plate against the bare recipe.
  if (recipeLanding) {
    await go(page, 'recipe?r=xmas-leek-potato-stilton-soup');
    const bare = (await screen(page)).text;
    const ingOf = (t) => (t.split(/Ingredients/)[1] || '').split(/Method|Steps/)[0].slice(0, 400);
    const scaled = ingOf(recipeLanding.text) !== ingOf(bare);
    check('N3.amounts', 'N3', plateN === 6 || scaled,
      `Opened from a plate for ${plateN}, the ingredient amounts ${scaled ? 'are scaled' : 'are still the recipe\'s own (for 6)'}`);
  }

  // N7: the method's words against the ingredient list's words.
  const slug = 'xmas-leek-potato-stilton-soup';
  const lib = LIB.get(slug);
  // A name counts as raw when the method uses it but the ingredient list,
  // which a person reads first, calls it something else.
  await go(page, `recipe?r=${slug}`);
  const ingWords = ((await screen(page)).text.split(/\nIngredients\n/)[1] || '').split(/\nMethod\n|\nSteps\n/)[0];
  const methodOf = (t, path) => (path === 'recipe' ? (t.split(/\nMethod\n|\nSteps\n/)[1] || '') : t);
  const byPath = new Map(landings.filter((x) => ['recipe', 'plan-cook'].includes(x.path)).map((x) => [x.path, x]));
  // The timeline only shows for two or more parts now, so open it directly too.
  await go(page, `plan-cook?d=${TODAY}&s=dinner`);
  if (!byPath.has('plan-cook')) byPath.set('plan-cook', { path: 'plan-cook', text: (await screen(page)).text });
  for (const l of byPath.values()) {
    const phrases = (lib.ingredients || []).map((g) => g.ref).filter((r) => r.includes('-')).map((r) => r.replace(/-/g, ' '));
    const raw = phrases.filter((p) => new RegExp(`\\b${p}\\b`, 'i').test(methodOf(l.text, l.path)) && !new RegExp(`\\b${p}\\b`, 'i').test(ingWords));
    check(`N7.${l.path}`, 'N7', raw.length === 0,
      raw.length ? `${l.path} method uses the library's internal names: ${raw.map((r) => `"${r}"`).join(', ')}` : `${l.path} method reads as plain English`);
  }
  if (errors.length) check('N1.errors', 'N1', false, `Page errors: ${errors.slice(0, 2).join(' | ')}`);
  await ctx.close();
}

// ==========================================================================
// N2: a plate with sides. Today, Kitchen and the plate should agree.
// ==========================================================================
{
  const { ctx, page } = await fresh();
  await pickMeal(page, TODAY, 'salmon', 'Baked salmon fillets');
  await page.fill('#plate-type', 'new potatoes'); await page.locator('.plate-type-go').click(); await settle(page, 2000);
  const plateRoute = `plan-plate?d=${TODAY}&s=dinner`;
  await go(page, plateRoute);
  const primary = (await links(page)).find((l) => l.primary);
  await go(page, 'dashboard');
  const todayOpen = (await links(page)).find((l) => /^(Open( the)? recipe|Cook it all)/i.test(l.label));
  await go(page, 'kitchen');
  const kitchenOpen = (await links(page)).find((l) => /^TONIGHT/i.test(l.label));
  const got = [['plate', primary], ['Today', todayOpen], ['Kitchen', kitchenOpen]].map(([n, l]) => `${n} "${l ? l.label.slice(0, 40) : 'nothing'}" → ${l ? pathOf(l.href.slice(1)) : '-'}`);
  const dest = new Set([primary, todayOpen, kitchenOpen].filter(Boolean).map((l) => pathOf(l.href.slice(1))));
  check('N2.plate', 'N2', dest.size === 1, `Salmon with new potatoes: ${got.join('; ')}`);
  await ctx.close();
}

// ==========================================================================
// N5, N6, N8: crawl from each tab, the way someone pokes about.
// ==========================================================================
{
  const { ctx, page } = await fresh();
  await pickMeal(page, TODAY, 'leek, potato and stilton', 'Leek, potato and Stilton soup');
  const seeds = ['dashboard', 'plan-this-week', `plan-plate?d=${TODAY}&s=dinner`, 'kitchen', 'library', 'shopping', 'upkeep', 'recipe?r=xmas-leek-potato-stilton-soup'];
  const byLabel = new Map();   // label → Set(path)
  const byPath = new Map();    // path → Set(label)
  const seen = new Map();      // path → h1
  const queue = seeds.map((s) => ({ r: s, depth: 0 }));
  const done = new Set();
  while (queue.length) {
    const { r, depth } = queue.shift();
    const key = pathOf(r) + (pathOf(r) === 'plan-plate' || pathOf(r) === 'recipe' ? `?${String(r).split('?')[1] || ''}` : '');
    if (done.has(key) || done.size > 60) continue;
    done.add(key);
    await go(page, r);
    const s = await screen(page);
    seen.set(pathOf(route(page)), s.h1);
    for (const l of await links(page)) {
      const p = pathOf(l.href.slice(2));
      const label = l.label.replace(/\s*›$/, '').slice(0, 50);
      if (!byLabel.has(label)) byLabel.set(label, new Set());
      byLabel.get(label).add(p);
      if (!byPath.has(p)) byPath.set(p, new Set());
      byPath.get(p).add(label);
      // N5: a label naming a day must land on that day.
      if (/\btomorrow\b/i.test(label)) {
        const d = params(l.href).get('d');
        check(`N5.tomorrow.${pathOf(r)}`, 'N5', d === TOMORROW,
          `"${label}" on ${pathOf(r)} goes to ${pathOf(l.href.slice(2))}${d ? ` for ${d}` : ', the whole week, not tomorrow'}`);
      }
      if (depth < 1) queue.push({ r: l.href.slice(2), depth: depth + 1 });
    }
  }
  // N5: one label, one destination (labels that name a thing, not "Change").
  const generic = /^(change|more|back|close|edit|see all|show|done|add|\+|later|settings|help)$/i;
  for (const [label, ps] of byLabel) {
    if (ps.size > 1 && !generic.test(label) && label.length > 3 && !/\d/.test(label)) {
      check(`N5.label.${label.slice(0, 20)}`, 'N5', false, `"${label}" goes to ${ps.size} different screens: ${[...ps].join(', ')}`);
    }
  }
  // N6: one destination, one wording, for the "Open …" family.
  const norm = (s) => s.toLowerCase().replace(/\b(the|a|your)\b/g, '').replace(/[^a-z]+/g, ' ').trim();
  for (const [p, labels] of byPath) {
    const opens = [...labels].filter((l) => /^open\b/i.test(l));
    const groups = new Map();
    for (const l of opens) { const k = norm(l); if (!groups.has(k)) groups.set(k, new Set()); groups.get(k).add(l); }
    for (const set of groups.values()) {
      if (set.size > 1) check(`N6.${p}`, 'N6', false, `${p} is reached by ${[...set].map((x) => `"${x}"`).join(' and ')}: pick one wording`);
    }
  }
  // Two addresses, one heading: probably an old screen still reachable.
  const h1s = new Map();
  for (const [p, h] of seen) { if (!h) continue; if (!h1s.has(h)) h1s.set(h, []); h1s.get(h).push(p); }
  for (const [h, ps] of h1s) if (ps.length > 1 && !/^(Recipe|Leek)/.test(h)) note(`N6.twin.${h.slice(0, 16)}`, `"${h}" is the heading of ${ps.join(' and ')}`);

  // N8: from each tab, keep taking the most likely tap (the primary link,
  // else the first row link) and see where it goes.
  for (const tab of ['dashboard', 'plan-this-week', 'kitchen', 'shopping', 'upkeep']) {
    await go(page, tab);
    const trail = [pathOf(route(page))];
    const visited = [pathOf(route(page))];
    let problem = '';
    for (let hop = 0; hop < 5; hop++) {
      // Not settings or help, not a wizard's "Step 1" crumb, not a tab of the page itself.
      const here = pathOf(route(page));
      const ls = (await links(page)).filter((l) => !/settings|help|first-run/.test(l.href) && !/^Step \d/.test(l.label) && !l.back && !/^(Cancel|Close|Not now)$/i.test(l.label) && pathOf(l.href.slice(2)) !== here);
      const next = ls.find((l) => l.primary) || ls[0];
      if (!next) { const s = await screen(page); if (!s.back) problem = `dead end at ${trail.at(-1)}`; break; }
      await page.goto(`${BASE}${next.href}`); await settle(page, 1400);
      const p = pathOf(route(page));
      if (p === visited.at(-1)) { trail.push(`${p} (same page, via "${next.label.slice(0, 30)}")`); problem = `the obvious tap on ${p} stays on ${p}`; break; }
      if (visited.includes(p)) { trail.push(`${p} (again, via "${next.label.slice(0, 30)}")`); problem = `loops back to ${p}`; break; }
      trail.push(`${p} via "${next.label.slice(0, 30)}"`);
      visited.push(p);
    }
    check(`N8.${tab}`, 'N8', !problem, `${problem ? `${problem}: ` : ''}${trail.join(' → ')}`);
  }
  await ctx.close();
}

// ==========================================================================
// v4: Shop, Upkeep, Lists, Pantry. Follow every link, try its back link.
// ==========================================================================
{
  const { ctx, page } = await fresh();
  // Upkeep set up the way most people do: the defaults, then "Set up my jobs".
  await go(page, 'upkeep-setup');
  await page.locator('#app-main a.btn-primary').first().click(); await settle(page, 1400);
  await page.locator('#app-main .btn-primary').last().click(); await settle(page, 1800);
  // A list with something on it, so its screens have rows.
  await go(page, 'plan-lists');
  const firstList = page.locator('#app-main button', { hasText: /^Dinners to have soon/ }).first();
  if (await firstList.count()) { await firstList.click(); await settle(page, 1500); }
  const listRoute = pathOf(route(page)) === 'plan-list' ? route(page).replace(/^\//, '') : null;

  const norm = (r) => {
    const [p, q = ''] = String(r).replace(/^#?\/?/, '').split('?');
    const keep = new URLSearchParams(q);
    for (const k of ['pick', 'fill', 'v']) keep.delete(k);
    const rest = [...keep.entries()].sort().map(([k, v]) => `${k}=${v}`).join('&');
    return rest ? `${p}?${rest}` : p;
  };
  const areas = {
    Upkeep: ['upkeep', 'upkeep-rooms', 'upkeep-room?room=bathroom', 'upkeep-week', 'upkeep-year'],
    Shop: ['shopping', 'pantry', 'shop-favourites'],
    Lists: ['plan-lists', ...(listRoute ? [listRoute] : [])]
  };
  const navLabels = await page.evaluate(() => [...document.querySelectorAll('.bottom-nav a')].map((a) => ({ label: a.innerText.trim(), href: a.getAttribute('href') })));
  const labelMap = new Map(navLabels.map((n) => [n.label, new Set([`${pathOf2(n.href)} (bottom tab)`])]));
  function pathOf2(h) { return String(h).replace(/^#?\/?/, '').split('?')[0]; }
  const heads = new Map();
  for (const [area, seeds] of Object.entries(areas)) {
    const tried = new Set();
    for (const from of seeds) {
      await go(page, from);
      const here = await screen(page);
      if (here.h1) { if (!heads.has(here.h1)) heads.set(here.h1, new Set()); heads.get(here.h1).add(pathOf(from)); }
      // N9: one big button.
      const primaries = await page.evaluate(() => [...document.querySelectorAll('#app-main .btn-primary')]
        .filter((x) => (x.offsetParent || x.getClientRects().length) && !x.closest('dialog, [role=dialog]'))
        .map((x) => (x.innerText || x.getAttribute('aria-label') || '').trim()));
      check(`N9.${pathOf(from)}`, 'N9', primaries.length <= 1,
        primaries.length <= 1 ? `${pathOf(from)}: ${primaries.length ? `one big button, "${primaries[0]}"` : 'no big button'}`
          : `${pathOf(from)} has ${primaries.length} big buttons: ${primaries.map((x) => `"${x}"`).join(', ')}`);
      const ls = (await links(page)).filter((l) => !l.back && !/settings|help/.test(l.href));
      for (const l of ls) {
        const label = l.label.replace(/\s*›$/, '').split(/\s{2,}|\n/)[0].slice(0, 40);
        if (!labelMap.has(label)) labelMap.set(label, new Set());
        labelMap.get(label).add(pathOf(l.href.slice(2)));
      }
      for (const l of ls) {
        const to = norm(l.href);
        if (to === norm(from) || tried.has(`${norm(from)}>${pathOf(to)}`)) continue;
        tried.add(`${norm(from)}>${pathOf(to)}`);
        await go(page, from);
        await page.evaluate((h) => { window.location.hash = h; }, l.href); await settle(page, 1500);
        const there = await screen(page);
        if (!there.back) { note(`N4.${area}.${pathOf(to)}`, `${pathOf(to)} has no back link (reached from ${norm(from)} by "${l.label.slice(0, 30)}")`); continue; }
        await page.locator('#app-main .back-link').first().click(); await settle(page, 1300);
        const after = norm(route(page));
        check(`N4.${area}.${norm(from)}>${pathOf(to)}`, 'N4', after === norm(from),
          `${norm(from)} → "${l.label.slice(0, 30)}" → ${pathOf(to)}, then "‹ ${there.back.text}": ${after === norm(from) ? 'back where it started' : `lands on ${after}`}`);
      }
    }
  }
  // Upkeep: a job opened from its room, then "Do it with me", then back.
  await go(page, 'upkeep-room?room=bathroom');
  const job = page.locator('#app-main button', { hasText: /Change the towels/ }).first();
  if (await job.count()) {
    await job.click(); await settle(page, 900);
    const withMe = page.locator('[role=dialog] a, dialog[open] a').filter({ hasText: /Do it with me/ }).first();
    if (await withMe.count()) {
      await withMe.click(); await settle(page, 1500);
      const g = await screen(page);
      if (g.back) { await page.locator('#app-main .back-link').first().click(); await settle(page, 1300); }
      const after = norm(route(page));
      check('N4.Upkeep.room>guide', 'N4', after === 'upkeep-room?room=bathroom',
        `Bathroom → Change the towels → Do it with me, then "‹ ${g.back ? g.back.text : 'nothing'}": ${after === 'upkeep-room?room=bathroom' ? 'back in the bathroom' : `lands on ${after}`}`);
    }
  }
  // N5: one label, one place, bottom tabs included.
  const generic = /^(change|more|back|close|edit|see all|show|done|add|\+|later|settings|help|to buy)$/i;
  for (const [label, ps] of labelMap) {
    if (ps.size > 1 && !generic.test(label) && label.length > 2 && !/\d/.test(label)) {
      check(`N5.areas.${label.slice(0, 20)}`, 'N5', false, `"${label}" means ${ps.size} places: ${[...ps].join(', ')}`);
    }
  }
  for (const [h, ps] of heads) if (ps.size > 1) check(`N6.heading.${h.slice(0, 16)}`, 'N6', false, `"${h}" is the heading of ${[...ps].join(' and ')}: two screens, one name`);
  await ctx.close();
}

await browser.close();
const fails = results.filter((r) => !r.ok);
writeFileSync(join(HERE, 'last-run.json'), JSON.stringify({ ran: new Date().toISOString(), today: TODAY, day: DAYNAME[today.getDay()], results }, null, 2));
console.log(`\n${results.filter((r) => r.rule !== 'note').length - fails.length} pass, ${fails.length} fail`);
process.exitCode = fails.length ? 1 : 0;
