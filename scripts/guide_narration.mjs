// scripts/guide_narration.mjs — 13 Dec 2026 v1
// What the voice says in each guide video (Move's how-to spec §5: "The sheet
// is the script", and "the narration names every action"). Built from
// js/data/guides.js, so the video, its captions, the sheet and the app say
// the same thing. Segments: the question, each step, then "That's it."
//   node scripts/guide_narration.mjs          → prints them as JSON
// What was actually spoken is kept with the takes, in the website repo's
// tools/home-guides/narration/narration.json (each part's words and where it
// starts in the take). Change a guide's words → print, voice the guide again
// in the same voice, update that file, then run scripts/record_guides.mjs.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { GUIDES } = await import(path.join(root, 'js/data/guides.js'));

const LEAD = ['First', 'Next', 'Then', 'After that', 'Then', 'Last'];
/** A step as it's spoken: no bold marks, no "+", no "…", numbers kept. */
export function spoken(text) {
  return String(text || '')
    .replace(/\*\*/g, '')
    .replace(/\+\s*/g, '')
    .replace(/\s*…\s*/g, ' ')
    .replace(/\bMon\b/g, 'Monday')
    .replace(/\s+\?/g, '?')
    .replace(/Next: when did you last\??/g, 'Next, when did you last.')
    .replace(/\s+/g, ' ')
    .trim();
}

export function narration(g) {
  const n = g.steps.length;
  const steps = g.steps.map((s, i) => {
    const t = spoken(s.say);
    if (n === 1) return t;
    if (/^(This is|Open the|When you)/.test(t) && i > 0) return `${i === n - 1 ? 'Last' : 'Now'}, ${t.charAt(0).toLowerCase()}${t.slice(1)}`;
    const lead = i === n - 1 ? 'Last' : LEAD[Math.min(i, LEAD.length - 2)];
    return `${lead}, ${t.charAt(0).toLowerCase()}${t.slice(1)}`;
  });
  return [g.title, ...steps, `That’s it. ${spoken(g.end)}`];
}

if (process.argv[1] && process.argv[1].endsWith('guide_narration.mjs')) {
  const out = {};
  for (const g of GUIDES) if (g.steps.length) out[g.id] = narration(g);
  console.log(JSON.stringify(out, null, 2));
}
