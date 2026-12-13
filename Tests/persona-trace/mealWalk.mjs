// Tests/persona-trace/mealWalk.mjs — 13 Dec 2026 v1
// Make it a meal, walked in a real browser (Hearth and Free, then lunch,
// vegan, a side, a part, 320 px and double text). Run like run.mjs:
//   python3 -m http.server 8765 &   then   node Tests/persona-trace/mealWalk.mjs
// AXE (axe.min.js) and SHOTS (a folder for screenshots) are optional.
const { chromium } = await import(process.env.PLAYWRIGHT || '/opt/npm-tools/node_modules/playwright/index.mjs');
const fs = await import('node:fs');
const AXE = process.env.AXE ? fs.readFileSync(process.env.AXE, 'utf8') : '';
const SHOTS = process.env.SHOTS || '/tmp';
const BASE = process.env.BASE || 'http://localhost:8765/';
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const out = []; const check = (id, ok, d = '') => { out.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}  ${d}`); };
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
async function fresh(tier, w = 390) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  await ctx.addInitScript((t) => { localStorage.setItem('home-os-mode', 'local'); if (t === 'hearth') { globalThis.__HOME_OS_SUPABASE_STUB__ = true; globalThis.__HOME_OS_TIER__ = 'hearth'; } }, tier);
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  return { ctx, page, errors };
}
const go = async (page, r) => { await page.goto(BASE + '#/' + r); await page.waitForTimeout(2500); };

for (const tier of ['hearth', 'free']) {
  console.log(`\n== ${tier} ==`);
  const { ctx, page, errors } = await fresh(tier);
  await go(page, 'recipe?r=gr-chilli-lime-seabass');
  const sec = page.locator('section.recipe-meal');
  check(`${tier}: Make it a meal is on the page`, await sec.count() === 1);
  const add = page.getByRole('button', { name: /^Add to plan/ }).first();
  check(`${tier}: Add to plan counts the ticked sides`, (await add.textContent()) === 'Add to plan with 2 sides', await add.textContent());
  const ticked = await page.$$eval('.recipe-sides input:checked', (b) => b.map((x) => x.value));
  check(`${tier}: rice and pak choi ticked`, ticked.join() === 'basic-jasmine-rice,basic-pan-pak-choi', ticked.join());
  const drinks = await page.$$eval('.recipe-drink', (l) => l.map((x) => x.innerText.replace(/\n/g, ': ')));
  check(`${tier}: drinks shown`, drinks.length === 2, drinks.join(' | '));
  const have1 = await page.locator('#recipe-have-h').textContent().catch(() => '');
  if (tier === 'hearth') {
    await sec.screenshot({ path: `${SHOTS}/section.png` });
    await page.screenshot({ path: `${SHOTS}/top.png`, fullPage: false });
    // axe on the page
    if (AXE) {
    await page.addScriptTag({ content: AXE });
    const axe = await page.evaluate(async () => { const r = await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }); return r.violations.map((v) => `${v.id}: ${v.nodes.length} ${v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(' ; ')}`); });
    check('axe: recipe page clean (WCAG 2.2 AA)', axe.length === 0, axe.join(' || '));
    }
  }
  // Change the ticks: rice off, mangetout on.
  await page.locator('label[for$="basic-jasmine-rice"]').click();
  await page.locator('label[for$="basic-pan-mangetout"]').click();
  check(`${tier}: the button follows the ticks`, (await add.textContent()) === 'Add to plan with 2 sides');
  const have2 = await page.locator('#recipe-have-h').textContent().catch(() => '');
  const haveNote = await page.locator('.recipe-have .field-hint').textContent().catch(() => '');
  check(`${tier}: What you have counts the sides`, have1 !== '' && /ticked sides/.test(haveNote), `${have1} → ${have2}; ${haveNote}`);
  // Untick all → plain
  await page.locator('label[for$="basic-pan-pak-choi"]').click();
  await page.locator('label[for$="basic-pan-mangetout"]').click();
  check(`${tier}: nothing ticked → Add to plan`, (await add.textContent()) === 'Add to plan');
  await page.locator('label[for$="basic-pan-pak-choi"]').click();
  await page.locator('label[for$="basic-pan-mangetout"]').click();
  // Plan it: two days on.
  await add.click(); await page.waitForTimeout(700);
  const dlg = page.locator('[role=dialog]').last();
  const dlgText = await dlg.innerText();
  check(`${tier}: the sheet says what comes with it`, /With stir-fried pak choi and stir-fried mangetout/.test(dlgText), dlgText.split('\n').slice(0, 3).join(' / '));
  if (tier === 'hearth') await page.screenshot({ path: `${SHOTS}/sheet.png` });
  const d = new Date(); d.setDate(d.getDate() + 2); const day = iso(d);
  const radio = dlg.locator(`input[type=radio][value="${day}"]`);
  if (await radio.count()) await radio.check({ force: true });
  await dlg.locator('.list-place-go').click(); await page.waitForTimeout(3000);
  const status = await page.locator('.recipe-page > [role=status]').first().textContent();
  check(`${tier}: it says what went on`, /dinner, with stir-fried pak choi and stir-fried mangetout/.test(status), status);
  // The plate for that day
  await go(page, `plan-plate?d=${day}&s=dinner`);
  const plate = await page.evaluate(() => document.querySelector('#app-main').innerText);
  check(`${tier}: the plate has the main and both sides`, /Grilled sea bass/.test(plate) && /pak choi/i.test(plate) && /mangetout/i.test(plate), plate.slice(0, 400).replace(/\n/g, ' / '));
  if (tier === 'hearth') await page.screenshot({ path: `${SHOTS}/plate.png`, fullPage: true });
  // Shop
  await go(page, 'shopping'); await page.waitForTimeout(2500);
  const shop = await page.evaluate(() => document.querySelector('#app-main').innerText);
  check(`${tier}: Shop has the sea bass and the sides' veg`, /sea bass/i.test(shop) && /pak choi/i.test(shop) && /mangetout/i.test(shop), shop.slice(0, 300).replace(/\n/g, ' / '));
  // Hide alcohol, persists over reload
  await go(page, 'recipe?r=gr-chilli-lime-seabass');
  await page.getByRole('button', { name: 'Hide drinks with alcohol' }).click();
  await page.reload(); await page.waitForTimeout(2500);
  const shown = await page.$$eval('.recipe-drink', (l) => l.filter((x) => !x.hidden).length);
  check(`${tier}: alcohol stays hidden after a reload`, shown === 1 && await page.getByRole('button', { name: 'Show drinks with alcohol' }).count() === 1);
  check(`${tier}: no page errors`, errors.length === 0, errors.join(' | '));
  await ctx.close();
}

// Lunch, vegan switch, opened from the plan, a part, a side, narrow screen
{
  const { ctx, page, errors } = await fresh('hearth', 320);
  await go(page, 'recipe?r=bought-ham-and-cheese-sandwich');
  const t = await page.evaluate(() => document.querySelector('section.recipe-meal')?.innerText || '');
  check('lunch sandwich: soft drink only, no sides', /To drink with it/.test(t) && /Soft/.test(t) && !/With alcohol/.test(t) && !/Goes with/.test(t), t.replace(/\n/g, ' / '));
  await go(page, 'recipe?r=op-tikka-chicken&diet=vegan');
  const v = await page.evaluate(() => document.querySelector('section.recipe-meal')?.innerText || '');
  check('vegan tikka masala: no lassi, label note', !/lassi/i.test(v) && /label/i.test(v), v.replace(/\n/g, ' / '));
  const wide = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  check('320 px wide: no sideways scroll', wide);
  await page.screenshot({ path: `${SHOTS}/narrow.png` });
  await go(page, 'recipe?r=basic-jasmine-rice');
  check('a side has no Make it a meal', await page.locator('section.recipe-meal').count() === 0);
  await go(page, 'recipe?r=part-chef-red-wine-onion-gravy-gravy');
  check('a part has no Make it a meal', await page.locator('section.recipe-meal').count() === 0);
  // Big text: 200% via root font size
  await go(page, 'recipe?r=gr-chilli-lime-seabass');
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  await page.waitForTimeout(300);
  const wide2 = await page.evaluate(() => { const s = document.querySelector('section.recipe-meal'); return s && s.scrollWidth <= s.clientWidth + 1; });
  check('200% text at 320 px: the section reflows', wide2);
  await page.locator('section.recipe-meal').screenshot({ path: `${SHOTS}/big-text.png` });
  check('no page errors', errors.length === 0, errors.join(' | '));
  await ctx.close();
}
await browser.close();
console.log(`\n${out.filter(Boolean).length}/${out.length} pass`);
process.exit(out.every(Boolean) ? 0 : 1);
