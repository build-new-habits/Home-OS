// Tests/explorer-trace/run.mjs — 14 Dec 2026 v1
// Explorer trace: twenty-one first-timers, each with their own goals, let
// loose on the app with no map. See personas.mjs for who, engine.mjs for how.
//
//   python3 -m http.server 8765        (repo root, another shell)
//   node Tests/explorer-trace/run.mjs               every persona
//   node Tests/explorer-trace/run.mjs sam priya     just these
//   node Tests/explorer-trace/report.mjs            the write-up
//
// Each persona's result goes to Tests/explorer-trace/results/<id>.json.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PERSONAS } from './personas.mjs';
import { playPersona } from './engine.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const PW = process.env.PLAYWRIGHT || '/opt/npm-tools/node_modules/playwright/index.mjs';
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const BASE = process.env.BASE || 'http://localhost:8765/';
const SHOTS = process.env.SHOTS || '';
const { chromium } = await import(PW);

const want = process.argv.slice(2);
const who = want.length ? PERSONAS.filter((p) => want.includes(p.id)) : PERSONAS;
mkdirSync(join(HERE, 'results'), { recursive: true });
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
for (const persona of who) {
  const t0 = Date.now();
  const res = await playPersona(browser, persona, { base: BASE, screenshots: SHOTS });
  res.ran = new Date().toISOString();
  res.secs = Math.round((Date.now() - t0) / 1000);
  writeFileSync(join(HERE, 'results', `${persona.id}.json`), JSON.stringify(res, null, 2));
  const ok = res.goals.filter((g) => g.ok).length;
  console.log(`${persona.id.padEnd(9)} ${ok}/${res.goals.length} goals · ${res.frictions.length} frictions · ${res.screens.length} screens · ${res.secs}s`);
  for (const g of res.goals) console.log(`   ${g.ok ? '✓' : '✗'} ${g.say} (${g.taps} taps, ideal ${g.ideal})`);
}
await browser.close();
