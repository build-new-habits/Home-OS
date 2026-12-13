// scripts/record_guides.mjs — 13 Dec 2026 v2 (narrated)
// Pictures and videos for the website's how-to guides, made from the real
// app (Move's how-to spec v3, §4–5: "Claude records them as scripted
// Chromium screen recordings: 390 × 844 … the fixture person … no real
// data. They can be remade whenever the check fails").
//
//   BASE=http://localhost:8766/ WEBSITE=../website node scripts/record_guides.mjs [id …]
//
// For each guide it opens a fresh trial phone (local mode, Hearth, a made-up
// household), runs "Guide me through it", and at each step:
//   - takes one picture (the ring on the button, the box saying the step)
//     → website/assets/img/home/help/<id>-<n>.webp
//   - holds long enough to read, then taps the ringed button.
// The whole walk is recorded → website/assets/video/home/help/<id>.mp4,
// with captions written from the same step text → <id>.vtt, a poster and
// lengths.json.
// v2: narrated. website/tools/home-guides/narration/ holds one take per guide
// (Graeme's cloned voice, from scripts/guide_narration.mjs) and narration.json
// with where each part starts. The walk now waits on each screen for as long
// as its part is spoken, and the voice is laid under the video at the moment
// that screen appears, so what you hear always matches what you see.
// Also writes website/tools/home-guides/guides.json from js/data/guides.js,
// so the website's words come from the app's one file and can't drift.

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const BASE = process.env.BASE || 'http://localhost:8766/';
const SITE = path.resolve(process.env.WEBSITE || path.join(root, '../website'));
const PW = process.env.PLAYWRIGHT || '/opt/npm-tools/node_modules/playwright/index.mjs';
const { chromium } = await import(PW);
const { GUIDES, CATEGORIES } = await import(path.join(root, 'js/data/guides.js'));

const only = process.argv.slice(2);
const imgDir = path.join(SITE, 'assets/img/home/help');
const vidDir = path.join(SITE, 'assets/video/home/help');
const dataDir = path.join(SITE, 'tools/home-guides');
for (const d of [imgDir, vidDir, dataDir]) fs.mkdirSync(d, { recursive: true });

// ---- The words, for the website (one file, no drift) ----
const plain = (t) => String(t || '').replace(/\*\*/g, '');
fs.writeFileSync(path.join(dataDir, 'guides.json'), JSON.stringify({
  from: 'Home-OS js/data/guides.js', written: new Date().toISOString().slice(0, 10),
  categories: CATEGORIES,
  guides: GUIDES.map((g) => ({ id: g.id, category: g.category, title: g.title, end: g.end, hearth: Boolean(g.hearth), notQuite: g.notQuite || [], steps: g.steps.map((s) => ({ say: s.say })) }))
}, null, 2) + '\n');
console.log('wrote', path.relative(process.cwd(), path.join(dataDir, 'guides.json')));

// Where each guide starts, with the made-up household's things in place.
const START = { 'cook-ahead': 'recipe?r=chilli-con-carne', 'make-week': 'recipe?r=chilli-con-carne', 'send-list': 'LIST' };
const NAR_DIR = path.join(SITE, 'tools/home-guides/narration');
const NAR = JSON.parse(fs.readFileSync(path.join(NAR_DIR, 'narration.json'), 'utf8')).guides;
const HOLD = 3500; // ms on a step with no narration
// How long part k of a guide's narration lasts, in ms.
const partMs = (n, k) => Math.round(((k + 1 < n.starts.length ? n.starts[k + 1] : n.duration) - n.starts[k]) * 1000);

const lengths = fs.existsSync(path.join(vidDir, 'lengths.json')) ? JSON.parse(fs.readFileSync(path.join(vidDir, 'lengths.json'), 'utf8')) : {};
const stamp = (ms) => { const s = ms / 1000; const hh = Math.floor(s / 3600); const mm = Math.floor((s % 3600) / 60); const ss = (s % 60).toFixed(3).padStart(6, '0'); return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${ss}`; };

const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome' });
for (const g of GUIDES) {
  if (only.length && !only.includes(g.id)) continue;
  if (!g.steps.length) continue;
  const tmp = fs.mkdtempSync('/tmp/guidevid-');
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, recordVideo: { dir: tmp, size: { width: 390, height: 844 } } });
  const t0 = Date.now();
  await context.addInitScript(() => {
    localStorage.setItem('home-os-mode', 'local');
    globalThis.__HOME_OS_SUPABASE_STUB__ = true;
    globalThis.__HOME_OS_TIER__ = 'hearth';
    localStorage.setItem('home-os-first-run-done', '1');
  });
  const page = await context.newPage();
  await page.goto(`${BASE}#/dashboard`); await page.waitForTimeout(1500);
  // The made-up household: Upkeep set up (except for the setup guide), a
  // few dinners planned (so the shop has a list), a Christmas list.
  if (['shop-list', 'have-it'].includes(g.id)) {
    for (const slug of ['chilli-con-carne', 'spaghetti-bolognese', 'chicken-tikka-masala']) {
      await page.goto(`${BASE}#/recipe?r=${slug}`); await page.waitForTimeout(1800);
      const add = page.getByRole('button', { name: 'Add to plan' }).first();
      if (!(await add.count())) continue;
      await add.click(); await page.waitForTimeout(600);
      await page.locator('[role=dialog] label', { hasText: /^(Today|Tomorrow|Mon|Tue|Wed)/ }).first().click().catch(() => {});
      await page.locator('[role=dialog] label', { hasText: 'Dinner' }).click().catch(() => {});
      await page.locator('[role=dialog] .btn-primary').click().catch(() => {});
      await page.waitForTimeout(1500);
    }
    await page.goto(`${BASE}#/shopping`); await page.waitForTimeout(5000);
  }
  if (g.id !== 'upkeep-setup') await page.evaluate(async () => {
    const u = await import('./js/data/upkeep.js');
    const c = await import('./js/lib/choreCoach.js');
    const content = await u.loadContent();
    if (content.ok) await u.setUpHome({ homeType: 'house', bedrooms: 2, bathrooms: 1, garden: true, daily: 30, answers: {} }, {}, new Date().toISOString().slice(0, 10));
    void c;
  }).catch(() => {});
  let start = START[g.id] || 'dashboard';
  if (start === 'LIST') {
    const id = await page.evaluate(async () => { const m = await import('./js/data/planLists.js'); const r = await m.createList({ title: 'Christmas' }); await m.addItems(r.data.id, 'Roast turkey\nTrifle\nMince pies'); return r.data.id; });
    start = `plan-list?id=${id}`;
  }
  await page.goto(`${BASE}#/${start}`); await page.waitForTimeout(1800);
  const from = `#/${start}`;
  const nar = NAR[g.id] || null;
  const parts = []; // { at, k } — when part k of the narration starts
  const tIntro = Date.now() - t0;
  if (nar) { parts.push({ at: tIntro, k: 0 }); await page.waitForTimeout(partMs(nar, 0) + 300); }
  await page.evaluate(async ({ id, from }) => {
    const { guideById } = await import('./js/data/guides.js');
    const { startGuide } = await import('./js/components/guideMe.js');
    startGuide(guideById(id), { from });
  }, { id: g.id, from });
  await page.waitForTimeout(1200);

  const cues = [];
  for (let i = 0; i < 10; i += 1) {
    const st = await page.evaluate(() => {
      const b = document.querySelector('.guide-box');
      return b ? { text: b.innerText, ring: Boolean(document.querySelector('.guide-ring')) } : null;
    });
    if (!st) break;
    const at = Date.now() - t0;
    if (/That’s it\./.test(st.text)) {
      cues.push({ at, text: `That’s it. ${plain(g.end)}` });
      if (nar) parts.push({ at, k: nar.starts.length - 1 });
      await page.waitForTimeout(nar ? partMs(nar, nar.starts.length - 1) + 1500 : HOLD + 1000); break;
    }
    const n = cues.length + 1;
    if (nar && n < nar.starts.length - 1) parts.push({ at, k: n });
    cues.push({ at, text: plain(g.steps[Math.min(n - 1, g.steps.length - 1)].say) });
    await page.screenshot({ path: path.join(tmp, `${n}.png`) });
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', path.join(tmp, `${n}.png`), '-vf', 'scale=600:-1', '-quality', '80', path.join(imgDir, `${g.id}-${n}.webp`)]);
    await page.waitForTimeout(nar && n < nar.starts.length - 1 ? Math.max(2200, partMs(nar, n) + 600) : HOLD);
    if (st.ring) { await page.locator('.guide-ring').first().click(); }
    else {
      const next = page.locator('.guide-box button', { hasText: /^(Next|Done)$/ });
      if (await next.count()) await next.first().click(); else break;
    }
    await page.waitForTimeout(1300);
  }
  const end = Date.now() - t0;
  await page.close();
  const webm = await page.video().path();
  await context.close();
  // The video starts where the narration does (the made-up household's
  // setting-up is cut). Each spoken part is cut from the take and laid at
  // the moment its screen appeared. H.264 at veryfast; AAC voice.
  const cut = nar ? tIntro / 1000 : 0;
  const mp4 = path.join(vidDir, `${g.id}.mp4`);
  const vArgs = ['-vf', 'scale=720:-2,fps=30', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26', '-pix_fmt', 'yuv420p', '-movflags', '+faststart'];
  if (nar) {
    const mp3 = path.join(NAR_DIR, `${g.id}.mp3`);
    const total = ((end - tIntro) / 1000).toFixed(3);
    const chains = parts.map((p, j) => {
      const a = nar.starts[p.k]; const b = p.k + 1 < nar.starts.length ? nar.starts[p.k + 1] : nar.duration;
      const delay = Math.max(0, Math.round(p.at - tIntro));
      return `[s${j}]atrim=${a.toFixed(3)}:${b.toFixed(3)},asetpts=PTS-STARTPTS,adelay=${delay}:all=1[p${j}]`;
    });
    const graph = [
      `[0:v]trim=start=${cut.toFixed(3)},setpts=PTS-STARTPTS,scale=720:-2,fps=30[v]`,
      `[1:a]asplit=${parts.length}${parts.map((_, j) => `[s${j}]`).join('')}`,
      ...chains,
      `${parts.map((_, j) => `[p${j}]`).join('')}amix=inputs=${parts.length}:normalize=0:duration=longest,apad=whole_dur=${total}[a]`
    ].join(';');
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', webm, '-i', mp3, '-filter_complex', graph, '-map', '[v]', '-map', '[a]',
      '-t', total, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-c:a', 'aac', '-b:a', '96k', mp4]);
  } else {
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', webm, ...vArgs, '-an', mp4]);
  }
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', nar ? '4' : '6', '-i', mp4, '-frames:v', '1', '-vf', 'scale=720:-2', '-quality', '75', path.join(vidDir, `${g.id}_poster.webp`)]);
  // Captions say exactly what the voice says, when it says it.
  const vtt = ['WEBVTT', ''];
  if (nar) {
    parts.forEach((p, j) => {
      const at = p.at - tIntro; const to = j + 1 < parts.length ? parts[j + 1].at - tIntro : end - tIntro;
      vtt.push(`${j + 1}`, `${stamp(at)} --> ${stamp(Math.max(at + 1000, to - 100))}`, nar.segments[p.k], '');
    });
  } else cues.forEach((c, k) => {
    const to = k + 1 < cues.length ? cues[k + 1].at : end;
    vtt.push(`${k + 1}`, `${stamp(c.at)} --> ${stamp(Math.max(c.at + 1000, to - 100))}`, c.text, '');
  });
  fs.writeFileSync(path.join(vidDir, `${g.id}.vtt`), vtt.join('\n'));
  const secs = Math.round((end - (nar ? tIntro : 0)) / 1000);
  lengths[g.id] = { secs, steps: cues.length - 1, sound: Boolean(nar), transcript: nar ? nar.segments : undefined };
  console.log(`recorded ${g.id}: ${secs} s, ${cues.length - 1} pictures${nar ? `, ${parts.length} spoken parts` : ''}`);
  fs.rmSync(tmp, { recursive: true, force: true });
}
fs.writeFileSync(path.join(vidDir, 'lengths.json'), JSON.stringify(lengths, null, 2) + '\n');
await browser.close();
