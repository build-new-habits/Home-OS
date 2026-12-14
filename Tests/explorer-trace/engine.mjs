// Tests/explorer-trace/engine.mjs — 14 Dec 2026 v1
// The explorer: a first-timer with a goal and nothing else. On each screen it
// reads what is there and taps the thing whose words best match what it is
// looking for, as a person does. If nothing matches, it does what most people
// do: the big button, else the first thing on the screen. It never reads the
// code or types an address.
//
// It writes down what got in the way:
//   gave-up         the goal took too many taps, or it ran out of ideas
//   hunt            it got there, but in more than twice the ideal taps
//   loop            the same screen three times for one goal
//   nothing         a tap that changed nothing anyone could see
//   below-fold      what it needed was off the bottom of the screen
//   page-error      the app threw an error
//   slow            a screen took more than 1.5 s to settle
//   locked          a Free user hit the paid wall mid-goal
//   keyboard        (keyboard users) a control Tab can't reach, or focus you can't see
// and, once per screen it meets, an audit:
//   axe:<rule>      WCAG 2.0–2.2 A and AA (axe-core)
//   overflow        the page scrolls sideways
//   two-buttons     more than one big button
//   no-heading      no h1, or more than one
//   leak            "undefined", "NaN", "[object", "{{", raw-slug-words on screen
//   long            more than 300 words
//   crowded         more than 35 controls

import { readFileSync } from 'node:fs';

const AXE = readFileSync(process.env.AXE || '/tmp/h/node_modules/axe-core/axe.min.js', 'utf8');
const DESTRUCTIVE = /\b(delete|remove|clear|sign out|log out|reset|stop|forget|empty|archive|cancel subscription|start again|wipe)\b/i;
const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export async function playPersona(browser, persona, { base, screenshots } = {}) {
  const width = (persona.viewport && persona.viewport.width) || 390;
  const height = (persona.viewport && persona.viewport.height) || 844;
  const ctx = await browser.newContext({
    viewport: { width, height }, isMobile: !persona.keyboard, hasTouch: !persona.keyboard,
    serviceWorkers: 'block', reducedMotion: persona.reducedMotion ? 'reduce' : 'no-preference'
  });
  await ctx.addInitScript(({ tier, fontScale }) => {
    if (tier === 'hearth') { globalThis.__HOME_OS_SUPABASE_STUB__ = true; globalThis.__HOME_OS_TIER__ = 'hearth'; }
    if (fontScale && fontScale !== 1) {
      const put = () => { document.documentElement.style.fontSize = `${fontScale * 100}%`; };
      if (document.documentElement) put();
      document.addEventListener('DOMContentLoaded', put);
    }
  }, { tier: persona.tier, fontScale: persona.fontScale || 1 });
  const page = await ctx.newPage();
  const out = { id: persona.id, who: persona.who, tier: persona.tier, goals: [], frictions: [], screens: [], steps: [] };
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e && e.message || e).slice(0, 200)));
  const friction = (kind, detail, where) => {
    const route = where || routeOf();
    if (out.frictions.some((f) => f.kind === kind && f.where === route && f.detail === detail)) return;
    out.frictions.push({ kind, where: route, detail });
  };
  const routeOf = () => (page.url().split('#')[1] || '/');
  const pathOf = (r) => String(r).replace(/^\//, '').split('?')[0] || '(start)';

  // ---- Settling and reading the screen ------------------------------------
  async function settle(max = 3500) {
    const t0 = Date.now();
    let last = ''; let same = 0;
    while (Date.now() - t0 < max) {
      await page.waitForTimeout(150);
      const now = await page.evaluate(() => {
        const m = document.querySelector('#app-main') || document.body;
        const d = [...document.querySelectorAll('dialog[open], [role=dialog], [role=alertdialog]')].map((x) => x.innerText).join('|');
        const moving = document.getAnimations ? document.getAnimations().filter((a) => a.playState === 'running' && !(a.effect && a.effect.getTiming && a.effect.getTiming().iterations === Infinity)).length : 0;
        return `${location.hash}#${m.innerText.length}#${d.length}#${moving}#${/Loading|Looking/.test(m.innerText) ? 1 : 0}`;
      }).catch(() => '');
      if (now === last && !now.endsWith('#1')) { same += 1; if (same >= 3) break; } else same = 0;
      last = now;
    }
    return Date.now() - t0;
  }
  async function screen() {
    return page.evaluate(() => {
      const vis = (x) => x && (x.offsetParent || x.getClientRects().length);
      const m = document.querySelector('#app-main') || document.body;
      const dlg = (() => { const all = [...document.querySelectorAll('dialog[open], [role=dialog], [role=alertdialog]')].filter(vis); const hit = document.elementFromPoint(window.innerWidth / 2, window.innerHeight * 0.6); return all.find((d) => d.contains(hit)) || all.pop(); })();
      const h1 = (m.querySelector('h1') || document.querySelector('h1'));
      return { route: location.hash.slice(1) || '/', h1: h1 ? h1.innerText.trim() : '', text: m.innerText, sheet: dlg ? dlg.innerText : '', sheetTitle: dlg ? ((dlg.querySelector('h1,h2') || {}).innerText || 'sheet') : '' };
    });
  }

  // ---- The app's own saved data -------------------------------------------
  async function probe() {
    return page.evaluate(async (DAYS) => {
      const pad = (n) => String(n).padStart(2, '0');
      const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      const now = new Date(); now.setHours(12, 0, 0, 0);
      const dates = [...Array(21)].map((_, i) => { const d = new Date(now); d.setDate(d.getDate() + i - 0); return iso(d); });
      const out = { plan: [], dates, shop: [], shopCount: 0, stock: 0, jobs: 0, jobNames: [], doneToday: 0, homeType: null, pets: 0, lists: [], listItems: [], members: 0 };
      try {
        const mp = await import('/js/data/mealPlan.js');
        const pl = await import('/js/data/planLists.js');
        const weeks = new Set(dates.map((d) => pl.planKeys(d).week_start));
        for (const w of weeks) {
          const r = await mp.listPlan(w);
          for (const e of (r.ok ? r.data : [])) {
            const base = new Date(`${e.week_start}T12:00:00`);
            const dow = (mp.DAYS.find((d) => d.value === e.day_of_week) || {});
            // day_of_week follows DAYS order; find the date in this week with that weekday name.
            let date = null;
            for (let i = 0; i < 7; i++) { const d = new Date(base); d.setDate(d.getDate() + i); if (DAYS[d.getDay()] === dow.label || DAYS[d.getDay()].slice(0, 3) === String(dow.label || '').slice(0, 3)) { date = iso(d); break; } }
            out.plan.push({ id: e.id, slot: e.slot, meal_id: e.meal_id, name: (e.meals && e.meals.name) || '', date, dayName: date ? DAYS[new Date(`${date}T12:00:00`).getDay()] : '' });
          }
        }
      } catch (err) { out.planError = String(err); }
      try {
        const sh = await import('/js/data/shopping.js');
        const r = await sh.listItems();
        out.shop = (r.ok ? r.data : []).map((i) => ({ name: (i.foods && i.foods.name) || i.name || '', checked: i.status === 'bought' }));
        out.shopCount = out.shop.length;
      } catch { /* none */ }
      try { const pa = await import('/js/data/pantry.js'); const r = await pa.listStock(); out.stock = r.ok ? (r.data || []).length : 0; } catch { /* none */ }
      try {
        const up = await import('/js/data/upkeep.js'); const r = await up.loadUpkeep();
        if (r.ok) {
          const jobs = (r.data.jobs || []).filter((j) => !j.removed && !j.stopped);
          out.jobs = jobs.length; out.jobNames = jobs.map((j) => j.title || j.name || '');
          out.doneToday = (r.data.done || []).filter((d) => (d.on || d.on_date) === dates[0]).length;
          out.homeType = (r.data.home && r.data.home.homeType) || null;
          out.petJobs = jobs.filter((j) => (up.isPetJob ? up.isPetJob(j) : j.room === 'pets')).length;
        }
      } catch { /* none */ }
      try { const pl = await import('/js/data/planLists.js'); const r = await pl.loadLists(); out.lists = r.data.lists || []; out.listItems = (r.data.items || []).filter((i) => !i.removed); } catch { /* none */ }
      try { const hr = await import('/js/data/homeRooms.js'); out.pets = hr.readPets().length; } catch { /* none */ }
      try { const h = await import('/js/data/household.js'); const r = await h.getHousehold(); out.members = r.ok ? ((r.data && r.data.members) || []).length : 0; } catch { /* none */ }
      return out;
    }, DAY);
  }

  // ---- One audit per screen -----------------------------------------------
  const audited = new Set();
  async function audit() {
    const s = await screen();
    const key = `${pathOf(s.route)}${s.sheet ? ` › ${s.sheetTitle.slice(0, 30)}` : ''}`;
    if (!out.screens.includes(key)) out.screens.push(key);
    if (audited.has(key)) return;
    audited.add(key);
    const facts = await page.evaluate(() => {
      const vis = (x) => x && (x.offsetParent || x.getClientRects().length);
      const m = document.querySelector('#app-main') || document.body;
      const dlg = (() => { const all = [...document.querySelectorAll('dialog[open], [role=dialog], [role=alertdialog]')].filter(vis); const hit = document.elementFromPoint(window.innerWidth / 2, window.innerHeight * 0.6); return all.find((d) => d.contains(hit)) || all.pop(); })();
      const root = dlg || m;
      const words = (root.innerText.match(/\S+/g) || []).length;
      const controls = [...root.querySelectorAll('a, button, input, select, textarea')].filter(vis).length;
      const primaries = [...root.querySelectorAll('.btn-primary')].filter((x) => vis(x) && (dlg || !x.closest('dialog, [role=dialog], [role=alertdialog]'))).map((x) => x.innerText.trim());
      const h1s = [...document.querySelectorAll('#app-main h1')].filter(vis).length;
      // The phone's own width: a mobile browser widens its layout to fit
      // content that will not wrap, so innerWidth can hide the problem.
      const W = Math.min(window.innerWidth, window.screen.width || window.innerWidth);
      const overflow = document.documentElement.scrollWidth > W + 2;
      // Cut off at the right edge (overflow hidden hides the scroll, not the problem).
      const clipped = [...root.querySelectorAll('a, button, input, select, textarea, label, p, h1, h2')]
        .filter((x) => vis(x) && !x.closest('[style*="overflow-x"], .scroll-x, .chips-scroll, .plan-days, .upkeep-tabs'))
        .filter((x) => { const r = x.getBoundingClientRect(); return r.width > 0 && r.right > W + 2; })
        .slice(0, 3).map((x) => (x.getAttribute('aria-label') || x.innerText || x.placeholder || x.tagName).replace(/\s+/g, ' ').slice(0, 30));
      const t = root.innerText;
      const leaks = [];
      for (const re of [/\bundefined\b/, /\bNaN\b/, /\[object/, /\{\{/, /Invalid Date/, /\bnull\b/]) { const m2 = re.exec(t); if (m2) leaks.push(m2[0]); }
      const slug = /\b[a-z]+-[a-z]+-[a-z]+(-[a-z]+)*\b/.exec(t.replace(/https?:\S+/g, ''));
      if (slug && !/self-raising|semi-skimmed|ready-to|one-off|well-being|built-in|set-up|follow-up|up-to-date|day-to-day|mother-in-law|cold-smoked|non-stick|drop-down|good-to-go/.test(slug[0])) leaks.push(slug[0]);
      return { words, controls, primaries, h1s, overflow, clipped, leaks, isSheet: !!dlg };
    });
    if (facts.overflow) friction('overflow', 'the page scrolls sideways', key);
    if (facts.clipped.length) friction('clipped', `cut off at the right edge: ${facts.clipped.map((x) => `"${x}"`).join(', ')}`, key);
    if (facts.primaries.length > 1) friction('two-buttons', facts.primaries.map((x) => `"${x}"`).join(', '), key);
    if (!facts.isSheet && facts.h1s !== 1) friction('no-heading', `${facts.h1s} main headings`, key);
    for (const l of facts.leaks) friction('leak', `"${l}" on screen`, key);
    if (facts.words > 300) friction('long', `${facts.words} words`, key);
    if (facts.controls > 35) friction('crowded', `${facts.controls} controls`, key);
    try {
      await page.evaluate(AXE);
      const res = await page.evaluate(async (inSheet) => {
        const ctxSel = inSheet ? [...document.querySelectorAll('dialog[open], [role=dialog], [role=alertdialog]')].pop() : document;
        // eslint-disable-next-line no-undef
        const r = await axe.run(ctxSel, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }, resultTypes: ['violations'] });
        return r.violations.map((v) => ({ id: v.id, impact: v.impact, n: v.nodes.length, eg: (v.nodes[0] && v.nodes[0].target && v.nodes[0].target.join(' ')) || '' }));
      }, facts.isSheet);
      for (const v of res) friction(`axe:${v.id}`, `${v.n}× ${v.impact} (e.g. ${v.eg.slice(0, 60)})`, key);
    } catch (e) { /* axe could not run here */ }
    if (screenshots) await page.screenshot({ path: `${screenshots}/${persona.id}-${out.screens.length}.png` }).catch(() => {});
  }

  // ---- What can be tapped -------------------------------------------------
  async function candidates() {
    return page.evaluate((destructive) => {
      const vis = (x) => x && (x.offsetParent || x.getClientRects().length) && getComputedStyle(x).visibility !== 'hidden';
      const dlg = (() => { const all = [...document.querySelectorAll('dialog[open], [role=dialog], [role=alertdialog]')].filter(vis); const hit = document.elementFromPoint(window.innerWidth / 2, window.innerHeight * 0.6); return all.find((d) => d.contains(hit)) || all.pop(); })();
      const root = dlg || document;
      const out = [];
      // Fresh marks every time: an old mark on the page under a sheet
      // would point a tap at the wrong thing.
      for (const old of document.querySelectorAll('[data-xid]')) old.removeAttribute('data-xid');
      let n = 0;
      const nameOf = (x) => (x.getAttribute('aria-label') || x.innerText || x.title || x.value || '').replace(/\s+/g, ' ').trim();
      for (const x of root.querySelectorAll('a[href], button, [role=button], summary, label')) {
        if (!vis(x) || x.disabled) continue;
        if (x.tagName === 'LABEL') {
          const inp = x.control || x.querySelector('input');
          if (!inp || !/radio|checkbox/.test(inp.type) || inp.checked) continue;
        }
        if (x.closest('label') && x.tagName !== 'LABEL' && x.tagName !== 'BUTTON') continue;
        const name = nameOf(x);
        if (!name) continue;
        if (new RegExp(destructive, 'i').test(name)) continue;
        if (/^skip to/i.test(name)) continue;
        // Something already switched on stays on: people don't untick what they came to tick.
        if (x.getAttribute('aria-pressed') === 'true') continue;
        const r = x.getBoundingClientRect();
        const id = `x${n++}`;
        x.setAttribute('data-xid', id);
        out.push({
          id, name: name.slice(0, 80), tag: x.tagName, href: x.getAttribute('href') || '',
          primary: /btn-primary/.test(x.className),
          nav: !!x.closest('.bottom-nav, nav[aria-label="Main"]') || !x.closest('#app-main, dialog, [role=dialog], [role=alertdialog]'),
          current: x.getAttribute('aria-current') === 'page',
          back: /back-link/.test(x.className),
          below: r.top > window.innerHeight - 60,
          top: r.top + window.scrollY
        });
      }
      const fields = [...root.querySelectorAll('input:not([type=radio]):not([type=checkbox]):not([type=hidden]), textarea')].filter(vis).map((f) => {
        const id = `f${n++}`; f.setAttribute('data-xid', id);
        const lab = (f.labels && f.labels[0] && f.labels[0].innerText) || '';
        return { id, hint: `${f.getAttribute('aria-label') || ''} ${f.placeholder || ''} ${lab} ${f.name || ''} ${f.type}`.trim(), value: f.value };
      });
      return { items: out, fields, inSheet: !!dlg };
    }, DESTRUCTIVE.source);
  }

  const score = (c, goal, tried) => {
    const name = c.name.toLowerCase();
    let s = 0;
    // Tabs and the header (Settings, Help) are chosen by name, as people do:
    // "Shop" for shopping. Never because a word in them happens to match.
    if (c.nav) {
      if (c.current) return -9;
      const hit = goal.words.some((w) => w.toLowerCase() === name);
      return hit ? 4 - (tried.get(c.name) || 0) * 3 : -9;
    }
    if (/make an account|sign in|try it on this phone/i.test(name) && !goal.words.some((w) => /account|sign/.test(w))) return -9;
    // The best single match counts, and the words a person thinks of first
    // count most. Adding up every match let long labels win by length.
    // People read "Sat" as Saturday.
    const words = goal.words.flatMap((w) => (/^(monday|tuesday|wednesday|thursday|friday|saturday|sunday)$/i.test(w) ? [w, w.slice(0, 3)] : [w]));
    words.forEach((w, i) => {
      const ww = w.toLowerCase();
      const weight = Math.max(1, 5 - i * 0.6) + (ww.includes(' ') ? 1 : 0);
      let m = 0;
      if (name === ww) m = weight + 2;
      else if (new RegExp(`(^|\\W)${ww.replace(/[.*+?^${}()|[\]\\£]/g, '\\$&')}(\\W|$)`).test(name)) m = weight;
      s = Math.max(s, m);
    });
    for (const a of goal.avoid || []) if (name.includes(a)) s -= 4;
    if (c.primary) s += s > 0 ? 1.5 : 0.5;
    if (c.back) s -= 1.5;
    if (c.nav) s -= 0.5;
    s -= (tried.get(c.name) || 0) * 3;
    return s;
  };

  // ---- Doing it: tap, or Tab to it and press Enter --------------------------
  async function activate(c) {
    if (!persona.keyboard) {
      // A person scrolls until they can see it, then taps it.
      await page.evaluate((id) => { const x = document.querySelector(`[data-xid="${id}"]`); if (x) x.scrollIntoView({ block: 'center' }); }, c.id);
      await page.waitForTimeout(250);
      try {
        await page.locator(`[data-xid="${c.id}"]`).first().click({ timeout: 2500 }).catch(async () => {
          await page.waitForTimeout(800);
          await page.locator(`[data-xid="${c.id}"]`).first().click({ timeout: 2500 });
        });
      } catch (e) {
        const msg = String(e);
        const why = /intercepts pointer events/.test(msg) ? `covered by ${(/<(\w+)[^>]*class="([^"]*)"/.exec(msg.split('intercepts')[0].split('\n').pop()) || [])[2] || 'something else on screen'}` : 'would not take a tap';
        friction('covered', `"${c.name.slice(0, 40)}" ${why}`);
        if (process.env.DEBUG_COVER) {
          await page.screenshot({ path: `${process.env.DEBUG_COVER}/${persona.id}-covered-${Date.now()}.png` }).catch(() => {});
          console.log(c.name, JSON.stringify(await page.evaluate((id) => { const x = document.querySelector(`[data-xid="${id}"]`); if (!x) return 'gone'; const r = x.getBoundingClientRect(); const at = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { r: [r.x, r.y, r.width, r.height].map(Math.round), at: at && (at.tagName + '.' + at.className), inDialog: !!x.closest('[role=dialog]'), dialogs: document.querySelectorAll('[role=dialog]').length, xid: document.querySelectorAll(`[data-xid="${id}"]`).length }; }, c.id)));
        }
        await page.locator(`[data-xid="${c.id}"]`).first().click({ timeout: 2500, force: true });
      }
      return;
    }
    const target = await page.evaluate((id) => {
      const x = document.querySelector(`[data-xid="${id}"]`);
      const t = x && x.tagName === 'LABEL' ? (x.control || x.querySelector('input')) : x;
      if (t) t.setAttribute('data-kb-target', '1');
      return !!t;
    }, c.id);
    if (!target) return;
    let reached = false;
    for (let i = 0; i < 90; i++) {
      await page.keyboard.press('Tab');
      const st = await page.evaluate(() => {
        const a = document.activeElement;
        if (!a) return { on: false };
        const cs = getComputedStyle(a);
        const ring = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || (cs.boxShadow && cs.boxShadow !== 'none');
        return { on: a.getAttribute('data-kb-target') === '1', ring, name: (a.getAttribute('aria-label') || a.innerText || a.value || a.tagName).slice(0, 30) };
      });
      if (st.on) {
        reached = true;
        if (!st.ring) friction('keyboard', `can't see where focus is on "${c.name.slice(0, 40)}"`);
        break;
      }
    }
    await page.evaluate(() => { const t = document.querySelector('[data-kb-target]'); if (t) t.removeAttribute('data-kb-target'); });
    if (!reached) {
      friction('keyboard', `Tab never reaches "${c.name.slice(0, 40)}"`);
      await page.locator(`[data-xid="${c.id}"]`).first().click({ timeout: 4000 });
      return;
    }
    const kind = await page.evaluate(() => { const a = document.activeElement; return a && a.type; });
    await page.keyboard.press(/radio|checkbox/.test(kind || '') ? 'Space' : 'Enter');
  }

  // ---- The welcome ---------------------------------------------------------
  async function arrive() {
    await page.goto(base);
    await settle();
    await audit();
    const tryIt = page.getByRole('button', { name: /try it/i }).first();
    if (await tryIt.count()) { await tryIt.click(); await settle(); }
    // The welcome, answered as this person would. welcome: 'tonight' picks
    // the first dinner and puts it on today; 'later' answers who they cook
    // for and moves on; 'skip' says Not now.
    const mode = persona.welcome || 'later';
    for (let i = 0; i < 8 && /first-run/.test(routeOf()); i++) {
      await audit();
      const s = await screen();
      const click = async (loc) => { if (await loc.count()) { await loc.first().click().catch(() => {}); return true; } return false; };
      if (mode === 'skip') { await click(page.getByRole('button', { name: /not now/i })); await settle(); continue; }
      if (/who do you cook for/i.test(s.text)) {
        const want = persona.people === 1 ? 'Just me' : String(persona.people);
        await click(page.locator('label', { hasText: new RegExp(`^\\s*${want}\\s*$`) }));
        if (persona.diet) await click(page.locator('label', { hasText: persona.diet }));
        await click(page.getByRole('button', { name: /^next$/i }));
      } else if (/pick a dinner/i.test(s.text)) {
        if (mode === 'tonight') await click(page.locator('#app-main button', { hasText: /·/ }));
        await click(page.getByRole('button', { name: /^next$/i }));
      } else if (/when would you like/i.test(s.text)) {
        if (!(await click(page.getByRole('button', { name: /^today$/i })))) await click(page.getByRole('button', { name: /^next$|plan it later/i }));
      } else if (await click(page.getByRole('button', { name: /^finish$/i }))) {
        /* done */
      } else if (!(await click(page.getByRole('button', { name: /^next$/i })))) break;
      await settle();
    }
    if (/first-run/.test(routeOf())) {
      friction('stuck', 'still in the welcome after eight answers', 'first-run');
      await page.getByRole('button', { name: /not now/i }).first().click().catch(() => {});
      await settle();
    }
    out.steps.push({ goal: 'welcome', route: routeOf() });
  }

  // ---- A goal --------------------------------------------------------------
  async function pursue(goal) {
    const memo = goal.before ? goal.before(await probe()) : {};
    const tried = new Map();
    const seen = new Map();
    let taps = 0; let typed = false; let lastLock = false; let openedResult = false;
    const budget = Math.max(12, goal.ideal * 3);
    const t0 = Date.now();
    for (;;) {
      const s = await screen();
      const p = await probe();
      if (goal.done(p, s, memo)) {
        const res = { say: goal.say, ok: true, taps, ideal: goal.ideal, secs: Math.round((Date.now() - t0) / 1000) };
        out.goals.push(res);
        if (taps > goal.ideal * 2) friction('hunt', `"${goal.say}" took ${taps} taps (a good app: ${goal.ideal})`);
        return res;
      }
      if (taps >= budget) break;
      const key = `${pathOf(s.route)}|${s.sheetTitle}`;
      seen.set(key, (seen.get(key) || 0) + 1);
      if (seen.get(key) === 3) friction('loop', `back on the same screen three times trying to "${goal.say}"`);
      if (/hearth/i.test(s.sheet) && /£\d/.test(s.sheet) && persona.tier === 'free' && !lastLock) {
        lastLock = true;
        friction('locked', `the paid wall, trying to "${goal.say}"`);
      }
      const { items, fields } = await candidates();
      // Type, when the goal has words to type and a box that fits is here.
      if (goal.type && !typed) {
        const f = fields.find((x) => goal.type.field.test(x.hint) && !(goal.type.not && goal.type.not.test(x.hint)));
        if (f) {
          await page.locator(`[data-xid="${f.id}"]`).first().fill(goal.type.text);
          await page.keyboard.press('Enter');
          taps += 1; typed = true;
          out.steps.push({ goal: goal.say, route: s.route, typed: goal.type.text, into: f.hint.slice(0, 40) });
          await settle(); await audit();
          continue;
        }
      }
      const ranked = items.map((c) => ({ c, s: score(c, goal, tried) })).sort((a, b) => b.s - a.s || a.c.top - b.c.top);
      let pick = ranked[0] && ranked[0].s > 0 ? ranked[0].c : null;
      let why = 'words';
      // Just searched: people tap the first result that matches, then the first result.
      if (typed && !openedResult) {
        const t = goal.type.text.toLowerCase();
        const results = items.filter((c) => /#\/recipe\?/.test(c.href) || /^Choose /.test(c.name));
        const hit = results.find((c) => c.name.toLowerCase().includes(t)) || results[0];
        if (hit) { pick = hit; why = 'first result'; openedResult = true; }
      }
      if (!pick) {
        // Not sure: the big button, else the first thing in the page (not the tabs or back).
        const ok = (c) => !c.nav && !c.back && !(tried.get(c.name) >= 1) && !/make an account|sign in|try it on this phone|help|settings/i.test(c.name);
        pick = items.find((c) => c.primary && ok(c)) || items.find(ok);
        why = 'guess';
      }
      if (!pick) { friction('stuck', `nothing left to try for "${goal.say}"`); break; }
      if (pick.below && why === 'words') friction('below-fold', `"${pick.name.slice(0, 50)}" was off the bottom of the screen`);
      tried.set(pick.name, (tried.get(pick.name) || 0) + 1);
      const before = await page.evaluate(() => `${location.hash}|${(document.querySelector('#app-main') || document.body).innerText.length}|${document.querySelectorAll('dialog[open],[role=dialog],[role=alertdialog]').length}|${document.activeElement && document.activeElement.outerHTML.slice(0, 60)}`);
      const errs = errors.length;
      try { await activate(pick); } catch (e) { friction('stuck', `couldn't tap "${pick.name.slice(0, 40)}"`); }
      taps += 1;
      const ms = await settle();
      out.steps.push({ goal: goal.say, route: s.route, tapped: pick.name.slice(0, 60), why, ms });
      if (ms > 1500 && ms < 3400) friction('slow', `${(ms / 1000).toFixed(1)} s after "${pick.name.slice(0, 40)}"`);
      const after = await page.evaluate(() => `${location.hash}|${(document.querySelector('#app-main') || document.body).innerText.length}|${document.querySelectorAll('dialog[open],[role=dialog],[role=alertdialog]').length}|${document.activeElement && document.activeElement.outerHTML.slice(0, 60)}`);
      if (after === before) friction('nothing', `tapping "${pick.name.slice(0, 50)}" changed nothing you could see`, s.route);
      for (const e of errors.slice(errs)) friction('page-error', e);
      await audit();
    }
    // One last look: the last tap may still have been saving.
    await page.waitForTimeout(1200);
    if (goal.done(await probe(), await screen(), memo)) {
      const late = { say: goal.say, ok: true, taps, ideal: goal.ideal, secs: Math.round((Date.now() - t0) / 1000) };
      out.goals.push(late);
      if (taps > goal.ideal * 2) friction('hunt', `"${goal.say}" took ${taps} taps (a good app: ${goal.ideal})`);
      return late;
    }
    const res = { say: goal.say, ok: false, taps, ideal: goal.ideal, secs: Math.round((Date.now() - t0) / 1000) };
    out.goals.push(res);
    friction('gave-up', `couldn't "${goal.say}" in ${taps} taps`);
    return res;
  }

  // ---- A wanderer: taps everything it hasn't tapped yet ---------------------
  async function wander(n) {
    const tapped = new Set();
    for (let i = 0; i < n; i++) {
      const { items } = await candidates();
      const fresh = items.filter((c) => !tapped.has(`${pathOf(routeOf())}|${c.name}`));
      const pick = fresh.length ? fresh[(i * 7) % fresh.length] : items[i % Math.max(1, items.length)];
      if (!pick) break;
      tapped.add(`${pathOf(routeOf())}|${pick.name}`);
      const errs = errors.length;
      const r0 = routeOf();
      try { await activate(pick); } catch { /* moved on */ }
      await settle();
      out.steps.push({ goal: 'wander', route: r0, tapped: pick.name.slice(0, 60) });
      for (const e of errors.slice(errs)) friction('page-error', e);
      await audit();
      // Sheets are closed the way people close them.
      if (i % 3 === 2) await page.keyboard.press('Escape').catch(() => {});
    }
  }

  try {
    await arrive();
    for (const g of persona.goals) await pursue(g);
    if (persona.wander) await wander(persona.wander);
  } catch (e) {
    friction('crash', String(e && e.message || e).slice(0, 200));
  }
  for (const e of errors) friction('page-error', e);
  await ctx.close();
  return out;
}
