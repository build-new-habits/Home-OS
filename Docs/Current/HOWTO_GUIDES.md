# How-to guides — Alongside: Home
<!-- Docs/Current/HOWTO_GUIDES.md · v3 · 13 Dec 2026 -->

Graeme, 13 Dec 2026: "We need how to guides like Alongside: Move does." Built to Move's spec (`alongside-app/docs/specs/alongside_howto_guides_12nov2026_v3.md`).

## What there is

- **Help.** "Help" in words, with an icon, top right on every screen. The shell draws it once (WCAG 2.2 SC 3.2.6). It isn't fixed over content. It's hidden while cooking, during Do it with me and during the first-run tour.
- **How do I…? (`#/help`).** One screen, not a pop-out, with:
  - "On this screen": the guides for the screen you came from (left out if none);
  - search, matching titles and the words people use, with nothing sent;
  - seven categories;
  - "Still stuck?": hello@buildnewhabits.co.uk with a Copy button. The app sends nothing.
- **A guide** opens on what you'll end up with. Then:
  - **Guide me through it**, the main way;
  - the steps written out;
  - "Not quite what you need?".
- **Guide me through it (`components/guideMe.js`).** A box sits over the real app:
  - a thick ring on the real button, and the box names it;
  - you tap the real thing and the box moves on;
  - it docks away from the button;
  - Back a step and Stop the guide are always there, at 44 px or more;
  - it never times out;
  - each step is said once in the live region;
  - the pulse stops under reduced motion;
  - if you go off route: "You've left the guide", with Carry on from here or Stop;
  - when a label only shows once something is there (Done shopping, for example), the box says so and offers Next;
  - it ends with "That's it. Did that work?", then **Yes, back to where I was** or **Not quite** (2–4 other guides).
  - Nothing is stored or sent.
- **Text.** All guide text is in `js/data/guides.js`: 17 guides in 7 categories, each a question in the person's words, with 0–6 steps.

## The guides

| Category | Guides |
|---|---|
| Getting started | How do I start? |
| Planning meals | Plan this week's dinners (Hearth) · Put one dinner on a day · Cook today and eat it another day · Make something this week, day not decided |
| Recipes | Find a recipe · Add my own recipe |
| Shopping and the pantry | Where's my shopping list? · What if I already have something? · Do I have to tick meals off for the pantry? |
| Lists | Make a list for Christmas · Send a list to family |
| Upkeep | Set up Upkeep · What if I'm having a hard day? · Clean one room · Move a job to another day |
| Settings | Make the text bigger · Add someone who eats with us |

## Checks

- **Gate `Tests/guides.mjs` (405 checks)**, checked against the drawn screens (snapshots), not the source. It checks:
  - every route is real;
  - every label is on its screen, or on the bottom bar for "any screen";
  - steps that need your own data are marked `check: false`;
  - Not quite targets exist;
  - no banned words.
- **Browser walk.** All 17 guides were walked from start to "That's it." in the real app, clicking the ringed buttons.
- **axe.** Clean on the guide page and on the box over the app.

## Design faults the guides found

- Fixed: the Make it sheet said "Not a meal, just making it". "Just" is banned, so it now says "Making it, not eating it as a meal".
- Text size sits inside a fold in Settings, so changing it takes an extra step. That's a candidate to move.
- Settings is reached from a link on Today rather than its own place.

## Not built yet in v1 (see v2 below)

- Printable guide sheets and videos on the website.
- An export to the website from the same data file.

## v2 (13 Dec 2026): the website side of the spec

- **`scripts/record_guides.mjs`** opens a trial phone with a made-up household (Upkeep set up and dinners planned, except where the guide needs a fresh start), runs Guide me through it for each guide, and writes everything below:
  - one picture per step, with the ring and the box → `website/assets/img/home/help/<id>-<n>.webp`
  - a video of the whole walk, H.264 with an AAC voice track, captions that say exactly what the voice says, a poster and `lengths.json` → `website/assets/video/home/help/`.
  - `website/tools/home-guides/guides.json`, from `js/data/guides.js`, so the website's words can't drift from the app's.
- **Website** (`tools/build-pages.py` v12): Home's bar has **Help**.
  - `/home/help/` lists every guide by topic.
  - `/home/help/<id>/` has what you'll end up with, the video, each step with its picture, "Do it in the app", "Print or save this guide" and "Not quite what you need?".
  - A print stylesheet turns the page into the guide sheet.
  - axe is clean on the index and the guide pages.
- **In the app**, each guide links to its page: "Watch it, or print it, on our website (opens your browser)".
- **To remake after a change:** serve the app, run `BASE=http://localhost:8766/ WEBSITE=../website node scripts/record_guides.mjs`, then `python3 tools/build-pages.py` in the website repo.
- **Narration (13 Dec 2026, v3).** Graeme: "you can script the videos and use elevenlabs. Maybe use the alongside coach, or my cloned voice with digital coach."
  - Voice: **Digital Pedagogy Coach V3**, Graeme's cloned voice (ElevenLabs `wK1UNMiLpHHNSE1y5H2f`, model eleven_multilingual_v2), one take per guide. Chosen over the Alongside coach because the spec wants the guide voice to differ from the coach's In Step voice, and the guides are Graeme showing you round.
  - Script: `scripts/guide_narration.mjs` builds it from `js/data/guides.js`: the question, then each step led by First / Next / Then / After that / Last, then "That's it." and the end line. Every action is named (spec §5).
  - Timing: each take was transcribed (ElevenLabs Scribe, word times) to find where each part starts. Takes and timings: `website/tools/home-guides/narration/` (`<id>.mp3`, `narration.json`).
  - `scripts/record_guides.mjs` v2 waits on each screen for as long as its part is spoken, lays each part under the video at the moment that screen appears, and cuts the household set-up from the start. Videos are now 17–34 seconds, all with sound.
  - Website (`build-pages.py` v13): the video isn't muted, its label says it has a voice and captions, and "Read what the voice says" sits under it (closed), with the words to download as text. Print hides it. axe clean.
  - Cost: about 2,400 ElevenLabs characters (16 takes plus one test take); transcription was free.
  - To change a guide's words: edit `guides.js`, print the new script, voice that guide again in the same voice, update `narration.json`, re-record that guide.
- **Still to do:** the spec asks for 60–90 seconds; these are shorter because each guide is 2–5 taps. Lengthen only if testers say they're too quick.
