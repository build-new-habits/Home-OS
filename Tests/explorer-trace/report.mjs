// Tests/explorer-trace/report.mjs — 14 Dec 2026 v1
// Turns results/*.json into Docs/Current/EXPLORER_TRACE_<date>.md: who got
// where, and what got in the way, ranked by how many people it stopped.
//   node Tests/explorer-trace/report.mjs

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PERSONAS } from './personas.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const results = readdirSync(join(HERE, 'results')).filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(readFileSync(join(HERE, 'results', f), 'utf8')))
  .sort((a, b) => PERSONAS.findIndex((p) => p.id === a.id) - PERSONAS.findIndex((p) => p.id === b.id));

// How bad each kind is for a person, 3 = stops them.
const WEIGHT = { 'gave-up': 3, stuck: 3, crash: 3, 'page-error': 3, keyboard: 3, overflow: 2, clipped: 3, loop: 2, nothing: 2, covered: 2, locked: 1, hunt: 2, leak: 2, 'below-fold': 1, slow: 1, 'two-buttons': 1, 'no-heading': 1, long: 1, crowded: 1 };
const weight = (k) => (k.startsWith('axe:') ? 2 : (WEIGHT[k] || 1));
const PLAIN = {
  'gave-up': 'Couldn’t do it', stuck: 'Ran out of things to try', crash: 'The trace itself broke', 'page-error': 'The app threw an error',
  keyboard: 'Keyboard: can’t reach it, or can’t see focus', overflow: 'Page scrolls sideways', clipped: 'Cut off at the edge of the screen', loop: 'Going round in circles',
  nothing: 'A tap that did nothing visible', covered: 'Something on top of what you tap', locked: 'Hit the paid wall',
  hunt: 'Got there, the long way round', leak: 'Code words on screen', 'below-fold': 'Needed thing off the bottom of the screen',
  slow: 'Slow to settle', 'two-buttons': 'More than one big button', 'no-heading': 'No single main heading', long: 'Long screen (300+ words)', crowded: 'Crowded screen (35+ controls)'
};
const plain = (k) => (k.startsWith('axe:') ? `Accessibility: ${k.slice(4)}` : (PLAIN[k] || k));
const where = (w) => String(w).replace(/^\//, '').replace(/[?&]e=[\w-]+/, '').replace(/[?&]job=[\w-]+/, '').replace(/r=[\w-]+/, 'r=…') || '(start)';

// Group the same problem on the same screen across people.
const groups = new Map();
for (const r of results) {
  for (const f of r.frictions) {
    const k = `${f.kind}|${where(f.where).split('?')[0]}|${f.kind.startsWith('axe:') || ['two-buttons', 'long', 'crowded', 'no-heading', 'overflow'].includes(f.kind) ? '' : f.detail.replace(/\d+ taps/, 'n taps')}`;
    if (!groups.has(k)) groups.set(k, { kind: f.kind, where: where(f.where).split('?')[0], detail: f.detail, people: new Set() });
    groups.get(k).people.add(r.id);
  }
}
const ranked = [...groups.values()].map((g) => ({ ...g, score: g.people.size * weight(g.kind) }))
  .sort((a, b) => b.score - a.score || b.people.size - a.people.size);

const goalsAll = results.flatMap((r) => r.goals);
const okAll = goalsAll.filter((g) => g.ok).length;
const today = new Date().toISOString().slice(0, 10);
const L = [];
L.push(`# Explorer trace — ${today}`, '');
L.push(`${results.length} people, each arriving cold (the sign-in page, "Try it on this phone", the welcome), then chasing their own goals with nothing but the words on screen. Every screen they reached was also checked against WCAG 2.2 AA (axe-core) and for sideways scrolling, code words, crowding and more than one big button.`, '');
L.push(`**Goals met: ${okAll} of ${goalsAll.length}.** Problems found: ${ranked.length} (the same problem on the same screen counts once).`, '');
L.push('Re-run: `python3 -m http.server 8765 &` then `node Tests/explorer-trace/run.mjs` and `node Tests/explorer-trace/report.mjs`.', '');
L.push('## The people and how they got on', '');
L.push('| Person | Settings | Goals | Taps (ideal) |', '|---|---|---|---|');
for (const r of results) {
  const p = PERSONAS.find((x) => x.id === r.id) || {};
  const set = [r.tier === 'hearth' ? 'Hearth' : 'Free', p.fontScale ? `text ×${p.fontScale}` : '', p.keyboard ? 'keyboard only' : '', p.viewport ? `${p.viewport.width} px wide` : '', p.wander ? `${p.wander} random taps` : ''].filter(Boolean).join(', ');
  const goals = r.goals.length ? r.goals.map((g) => `${g.ok ? '✓' : '✗'} ${g.say}`).join('<br>') : '(wandering)';
  const taps = r.goals.map((g) => `${g.taps} (${g.ideal})`).join('<br>');
  L.push(`| **${r.who}** | ${set} | ${goals} | ${taps} |`);
}
L.push('', '## What got in the way, worst first', '');
L.push('Ranked by how many people met it, times how badly it stops someone.', '');
L.push('| # | Problem | Where | Detail | People |', '|---|---|---|---|---|');
ranked.forEach((g, i) => L.push(`| ${i + 1} | ${plain(g.kind)} | ${g.where} | ${String(g.detail).replace(/\|/g, '/')} | ${[...g.people].join(', ')} |`));
L.push('', '## Each journey, tap by tap', '');
for (const r of results) {
  L.push(`### ${r.who}`, '');
  let goal = '';
  for (const s of r.steps) {
    if (s.goal !== goal) { goal = s.goal; L.push(`*${goal}*`, ''); }
    if (s.tapped) L.push(`- ${where(s.route)}: tapped "${s.tapped}"${s.why === 'guess' ? ' (a guess: nothing matched)' : ''}`);
    else if (s.typed) L.push(`- ${where(s.route)}: typed "${s.typed}"`);
    else L.push(`- arrived at ${where(s.route)}`);
  }
  L.push('');
}
const file = join(ROOT, 'Docs', 'Current', `EXPLORER_TRACE_${today}.md`);
writeFileSync(file, `${L.join('\n')}\n`);
console.log(`wrote ${file}: ${okAll}/${goalsAll.length} goals, ${ranked.length} problems`);
