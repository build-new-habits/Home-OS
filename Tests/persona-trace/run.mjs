// Tests/persona-trace/run.mjs — 12 Dec 2026 v2
// v2: Add to plan uses the day sheet (dates from today).
// Persona trace: the meal-planning journeys run in a real browser on a
// phone-sized screen, against "Try it on this phone" (local mode), so no
// live data is touched. Each check is a journey step a real person takes.
// A FAIL is a real problem someone hit. See Docs/Current/PERSONA_TRACE.md.
//
//   python3 -m http.server 8765   (from the repo root, in another shell)
//   node Tests/persona-trace/run.mjs
//
// Needs Playwright and Chrome. PLAYWRIGHT and CHROME env vars override paths.
const PW = process.env.PLAYWRIGHT || '/opt/npm-tools/node_modules/playwright/index.mjs';
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const BASE = process.env.BASE || 'http://localhost:8765/';
const { chromium } = await import(PW);
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });

const results = [];
const check = (id, persona, ok, detail) => { results.push({ id, persona, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}  [${persona}]  ${detail}`); };
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = new Date(); today.setHours(12, 0, 0, 0);
const plus = (n) => { const d = new Date(today); d.setDate(d.getDate() + n); return d; };
const DAYNAME = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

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
const go = async (page, r) => { await page.goto(BASE + '#/' + r); await page.waitForTimeout(1200); };
const text = (page) => page.evaluate(() => document.querySelector('#app-main').innerText);
async function pickMeal(page, dayIso, query, name) {
  await go(page, `plan-plate?d=${dayIso}&s=dinner`);
  await page.getByRole('button', { name: /^\+ Meal from recipes/ }).click(); await page.waitForTimeout(1200);
  await page.fill('input[placeholder*="Search"]', query); await page.waitForTimeout(700);
  await page.locator('button', { hasText: name }).first().click(); await page.waitForTimeout(1200);
}

// ---- J1 Inspired in Meals, then into the plan (Graeme, Wed/Thu "try something") ----
{
  const { ctx, page } = await fresh();
  // The Wednesday someone means: the next one in the Plan's seven days.
  let target = 1; while (plus(target).getDay() !== 3) target++;
  await go(page, 'recipe?r=pf-salsa-verde-salmon');
  await page.getByRole('button', { name: 'Add to plan' }).first().click(); await page.waitForTimeout(600);
  const sheet = await page.evaluate(() => [...document.querySelectorAll('select')].map((s) => [...s.options].map((o) => o.text)));
  const sheetText = await page.evaluate(() => { const d = [...document.querySelectorAll('[role=dialog]')].pop(); return d ? d.innerText : ''; });
  check('J1.pool', 'Graeme', sheet.some((o) => o.some((t) => /not on a day|pool|decide later/i.test(t))) || /not on a day yet/i.test(sheetText),
    'Add to plan offers "not on a day yet"');
  // The coming Wednesday, by date (the day sheet lists the Plan's days).
  const wedIso = iso(plus(target));
  const radio = page.locator(`input[type=radio][value="${wedIso}"]`);
  if (await radio.count()) { await radio.check({ force: true }); }
  else {
    const sels = page.locator('select'); const n = await sels.count();
    await sels.nth(n - 3).selectOption({ label: 'This week' });
    await sels.nth(n - 2).selectOption({ label: 'Wednesday' });
  }
  const goBtn = page.locator('.list-place-go');
  if (await goBtn.count()) await goBtn.click(); else await page.getByRole('button', { name: 'Add to plan' }).last().click();
  await page.waitForTimeout(1500);
  await go(page, 'plan-this-week');
  const label = `${DAYNAME[3]} ${plus(target).getDate()} `;
  const wed = await page.evaluate((l) => [...document.querySelectorAll('button')].map((b) => b.getAttribute('aria-label') || b.textContent).find((t) => t && (t.startsWith(l) || t.includes(`: ${l}`) || t.includes(`, ${l}`))) || '', label);
  check('J1.week', 'Graeme', /planned/.test(wed) && !/nothing planned/.test(wed),
    `"This week, Wednesday" lands on a Wednesday the Plan shows (got: ${wed || 'no Wednesday in view'})`);
  await ctx.close();
}

// ---- J2 Plan first: "what could I do Wednesday?" ----
{
  const { ctx, page } = await fresh();
  let target = 1; while (plus(target).getDay() !== 3) target++;
  await go(page, `plan-plate?d=${iso(plus(target))}&s=dinner`);
  const before = await text(page);
  check('J2.suggest', 'Graeme', /idea|suggest|try|fits/i.test(before.replace(/Type anything[\s\S]*eating out/i, '')),
    'An empty Wednesday plate offers a few ideas before any search');
  await page.getByRole('button', { name: /^\+ Meal from recipes/ }).click(); await page.waitForTimeout(1200);
  const pick = await text(page);
  check('J2.timefilter', 'Graeme', /minutes|quick|time to cook/i.test(pick.split('to choose from')[0]),
    'The meal picker can filter by cooking time');
  const firstCard = await page.locator('button', { hasText: /serves \d/ }).first().textContent();
  check('J2.cardtime', 'Graeme', /min/.test(firstCard || ''), `Picker cards show time (first card: "${(firstCard || '').trim().slice(0, 60)}")`);
  await page.fill('input[placeholder*="Search"]', 'salmon'); await page.waitForTimeout(700);
  await page.locator('button', { hasText: 'Baked salmon fillets' }).first().click(); await page.waitForTimeout(1500);
  const plate = await text(page);
  check('J2.sides', 'Graeme', /goes with|side|potatoes|rice|greens|salad/i.test(plate.replace('Baked salmon fillets', '')),
    'A bare main on the plate is offered sides');
  await ctx.close();
}

// ---- J3 Plate reaches Shop for any day the Plan shows ----
{
  const { ctx, page } = await fresh();
  let far = 1; while (far < 7 && plus(far).getDay() !== 3) far++; // a midweek day in view
  await pickMeal(page, iso(plus(far)), 'salmon', 'Baked salmon fillets');
  await page.waitForTimeout(4000);
  await go(page, 'shopping'); await page.waitForTimeout(2000);
  const t = await text(page);
  check('J3.shop', 'Graeme', /salmon/i.test(t), `A plate on ${DAYNAME[plus(far).getDay()]} ${plus(far).getDate()} (in the Plan's seven days) is on the shopping list, or Shop says when it will be`);
  await ctx.close();
}

// ---- J4 Parts never offered as a meal ----
{
  const { ctx, page } = await fresh();
  await go(page, 'plan-this-week');
  await page.getByRole('button', { name: /^Fill \d+ open dinners/ }).click(); await page.waitForTimeout(1500);
  const seen = [];
  for (let i = 0; i < 4; i++) {
    seen.push(...await page.evaluate(() => [...document.querySelectorAll('dialog li, [role=dialog] li')].map((l) => l.innerText)));
    const b = page.getByRole('button', { name: 'Different ideas' }); if (await b.count()) { await b.click(); await page.waitForTimeout(800); }
  }
  const parts = seen.filter((s) => /\(from /.test(s));
  const eg = parts[0] ? parts[0].split('\n').find((l) => /\(from /.test(l)) : '';
  check('J4.fill', 'Busy parent', parts.length === 0, `Fill the week: ${parts.length} of ${seen.length} ideas were parts${eg ? ` (e.g. ${eg.trim()})` : ''}`);
  await ctx.close();
  const f = await fresh('free');
  await go(f.page, 'first-run'); await f.page.locator('input[value="4"]').check({ force: true }).catch(() => {});
  await f.page.getByRole('button', { name: 'Next' }).click(); await f.page.waitForTimeout(2500);
  const picks = await f.page.evaluate(() => [...document.querySelectorAll('button')].map((b) => b.getAttribute('aria-label') || b.textContent).filter((t) => /^Choose /.test(t)));
  const p2 = picks.filter((t) => /\(from /.test(t));
  check('J4.firstrun', 'First-timer', picks.length > 0 && p2.length === 0, `First run's ${picks.length} dinners: ${p2.length} were parts${p2[0] ? ` (${p2.join('; ')})` : ''}`);
  await f.ctx.close();
}

// ---- J5 A part leads to its meal, and plans the meal ----
{
  const { ctx, page } = await fresh();
  await go(page, 'recipe?r=part-bangers-and-mash-gravy');
  const t = await text(page);
  const up = await page.locator('a[href="#/recipe?r=bangers-and-mash"]').count();
  check('J5.up', 'Graeme', up > 0, 'A part links up to its whole meal');
  const primary = await page.locator('.btn-primary').first().textContent();
  check('J5.primary', 'Graeme', /bangers|whole|meal/i.test(primary || ''), `A part's main button plans the whole meal (it says "${(primary || '').trim()}")`);
  await ctx.close();
}

// ---- J6 Inspiration needs pictures ----
{
  const { ctx, page } = await fresh();
  await go(page, 'library');
  const withPhoto = await page.evaluate(() => [...document.querySelectorAll('a[href^="#/recipe?r="]')].slice(0, 40).filter((a) => { const li = a.closest('li'); return li && li.querySelector('img'); }).length);
  check('J6.photos', 'Graeme', withPhoto >= 30, `${withPhoto} of the first 40 library cards have a photo`);
  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  check('J6.length', 'Neurodivergent', h < 20000, `Library page is ${h.toLocaleString()} px long`);
  await ctx.close();
}

// ---- J7 Free: one answer from both doors, and Back closes a sheet ----
{
  const { ctx, page } = await fresh('free');
  await go(page, 'library');
  await go(page, 'recipe?r=pf-salsa-verde-salmon');
  await page.getByRole('button', { name: 'Add to plan' }).first().click(); await page.waitForTimeout(800);
  const walled = await page.locator('[role=alertdialog]').count() > 0; // the Hearth card, not the day sheet
  await page.goBack(); await page.waitForTimeout(900);
  const stuck = await page.locator('[role=alertdialog]').count();
  check('J7.back', 'Free user', stuck === 0, `Phone Back closes the open dialog (${stuck} still open on ${await page.evaluate(() => location.hash)})`);
  await page.reload(); await page.waitForTimeout(1000);
  await pickMeal(page, iso(plus(1)), 'salmon', 'Crisp-skinned salmon with salsa verde');
  const planned = /Crisp-skinned salmon/.test(await text(page));
  check('J7.tier', 'Free user', walled === planned ? false : true,
    `Same recipe: from its page Add to plan ${walled ? 'asks for Hearth' : 'works'}; from the Plan it ${planned ? 'is planned' : 'is refused'}`);
  await ctx.close();
}

await browser.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed} pass, ${failed} fail`);
process.exitCode = failed ? 1 : 0;
