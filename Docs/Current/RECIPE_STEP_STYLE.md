# Home-OS: Recipe Step Style (Canonical)
01 Dec 2026 v2

**v2 (1 Dec 2026): the full-detail standard.** The eleven rules still hold.
v2 adds what a cookbook gives you and a bare method does not: how long the
prep takes, what you need out, how each ingredient is cut, and, for every
step, how to do it and what it should look like when it is right. See
"Full detail (v2)" at the end. Every library recipe is being rewritten to
it; a recipe marked `"detail": 2` has been.

**Every recipe method in this app is written to this style** — the seeded
library (Phase 16), anything imported from a photograph (Phase 17), and
anything typed in by hand. There is no "author's voice" tier. A recipe you
cannot follow while tired, distracted or overloaded is not a recipe, it is
a paragraph.

This exists because instructions in cookbooks are written to be *read*, and
these are written to be *executed*, one at a time, standing up, holding
something hot.

---

## The eleven rules

**1. One action per step.** If the sentence contains "and" joining two
physical actions, it is two steps. "Chop the onion and fry it" is two steps.
"Salt and pepper" is one thing and stays.

**2. No "meanwhile".** Parallel work gets its own numbered step, placed
where you actually start it, flagged `while_waiting` so the card can show it
alongside the timer rather than after it.

**3. Restate the quantity inside the step.** "Add the 400g tin of chopped
tomatoes", never "add the tomatoes". You should never have to scroll back
to the ingredient list mid-cook. The step-to-ingredient link makes this
automatic — write `{{ing:tomatoes}}` and the renderer substitutes the real
quantity, scaled for however many you are serving.

**4. Name the equipment the first time it appears.** "Put a large pan on a
medium heat", not "heat the pan". You do not yet have a pan.

**5. Give a clock time AND a finish signal.** "Fry for 8 minutes, until the
onion is see-through and soft." The clock is for planning, the signal is for
knowing. Either alone is a guess.

**6. Twenty words is the ceiling.** If a step needs more, it is two steps or
it contains an explanation that belongs in `note`.

**7. Plain words. Gloss anything technical, once, inline.** "Simmer (small
bubbles, not a rolling boil)". "Deglaze" does not appear at all; write what
you actually do.

**8. Explanations go in `note`, not in the instruction.** The instruction is
what to do. The note is why, or what it should look like, or what to do if
it has gone wrong. The card shows notes smaller and secondary, so a step can
be read without them.

**9. No implied prior knowledge and no forward references.** Never "as
before", "the usual way", or "reserve some for later" without saying how
much and putting it somewhere named.

**10. Steps are tickable and the ticks persist.** Cook mode holds state
through a screen lock, a phone call and a page reload. Losing your place
because you answered the door is exactly the failure this app exists to
prevent.

**11. No-shame framing holds here too.** No "simply", "just", "obviously",
"quickly" or "easy". They are all ways of telling someone that struggling is
their fault. Behavioural principle 1, applied to cooking.

---

## Structure of a step

| Field | Purpose |
|---|---|
| `instruction` | The action. Imperative, ≤20 words, one thing. |
| `note` | Optional. Why, what it looks like, what to do if wrong. |
| `duration_min` | Optional. Drives a timer button on the card. |
| `step_group` | Optional. "Prep", "Sauce", "To serve". Groups the list. |
| `while_waiting` | Boolean. Rule 2. |

---

## Worked example — Puttanesca

Wrong (how a cookbook writes it):

> Gently sauté the garlic and anchovies in olive oil until the anchovies
> have melted, then add the tomatoes, olives and capers and simmer until
> reduced. Meanwhile cook the spaghetti.

Right:

1. Put a large pan of water on a high heat for the pasta. *(note: it takes
   a while to boil, so it goes on first.)*
2. Put a wide frying pan on a low heat. Add 2 tbsp olive oil.
3. Add 3 chopped garlic cloves. Cook 2 minutes, until it smells sweet.
   *(note: low heat. Browned garlic turns bitter.)*
4. Add 4 anchovy fillets. Stir 2 minutes, until they fall apart.
   *(note: they dissolve into the oil. This is meant to happen.)*
5. Add the 400g tin of chopped tomatoes.
6. Add 100g olives and 2 tbsp capers.
7. Turn the heat to medium. Cook 12 minutes, until it looks thick rather
   than watery.
8. `while_waiting` — the water should be boiling now. Add 300g spaghetti.
   Cook for the time on the packet.
9. Drain the spaghetti. Keep a mugful of the water.
10. Tip the spaghetti into the sauce. Stir. *(note: if it looks dry, add
    the pasta water a splash at a time.)*

Ten short steps instead of two long sentences, and every quantity is where
you need it.

---

## Copyright, stated plainly

Ingredient lists and functional cooking method are facts and procedures, and
are not protected. The author's prose, headnotes and descriptions are.

So: **nothing is ever transcribed.** Phase 17 extracts the ingredients and
the sequence of actions from a photograph and rewrites the method into this
style from scratch. The eleven rules above make that rewrite mandatory
anyway — a cookbook paragraph cannot survive rule 1 intact.

One rule serves both the legal position and the accessibility goal. That is
not a coincidence; both want the same thing, which is the procedure separated
from the performance.

---

## Full detail (v2) — 1 Dec 2026

Graeme, 1 Dec 2026: the photos look like a cookbook and the methods read
like a shopping note. A cook needs to know **how long**, **on what heat**,
**with what**, and **what success looks like**. A first-time cook needs the
same, plus everything ready before the heat goes on.

One recipe is written once, in full. The app shows it two ways (a setting,
kept on the phone, switchable in the method and in cook mode):

- **Simple** — the `instruction` lines, with their times. Every step is
  still there, the "Get ready" steps included.
- **Full** — each instruction, then *how*, *what you're looking for* and
  the note.

So the `instruction` must stand on its own. It is not a headline for the
detail; it is the whole step for someone in Simple.

### Recipe fields

| Field | Rule |
|---|---|
| `detail` | `2` once the recipe meets this standard. The gate checks every rule below for these recipes. |
| `prep_minutes` | Hands-on time before the heat: weighing, peeling, chopping, laying out. A real estimate for an ordinary home cook, not a chef. |
| `cook_minutes` | From first heat (or oven on) to on the plate, including resting. |
| `wait_minutes` | Optional. Hands-off time that is neither: marinating, chilling, rising, setting, soaking overnight. Shown separately, never hidden in the total. |
| `equipment` | What to get out, in the order you will use it. Specific: "a large, wide frying pan (about 28 cm)", "a sharp knife and chopping board", "a stick blender or jug blender". Shown at the top of the recipe. |

Total is worked out by the app: prep + cook (+ wait, said separately).

### Ingredient field

| Field | Rule |
|---|---|
| `prep` | How it goes into the dish: "finely chopped", "diced (1 cm)", "thinly sliced", "crushed", "zested, then juiced", "drained and rinsed", "at room temperature", "torn". Every ingredient that is cut, crushed, drained, softened or measured out in a way that matters has one. A pinch of salt does not. |

The shopping list and nutrition never see `prep`: an onion is bought as an
onion.

### Step fields

| Field | Rule |
|---|---|
| `instruction` | Rule 1–11 as before, ≤20 words. **Every step has a time in it**, and every heated step names the heat: "On a medium-low heat, cook the onion for 10 minutes, until soft." |
| `duration_min` | Time you wait on, with a timer: cooking, simmering, roasting, resting. |
| `about_min` | Rough hands-on time with no timer: chopping, weighing, stirring together. Every step has `duration_min` or `about_min`. |
| `step_group` | The first group is always **"Get ready"**: oven on, kit out, everything weighed, cut and laid out before any heat. A recipe started the day before (salting, soaking, brining) calls it **"Get ready (the day before)"**. For a stir-fry or anything fast this is the most important part, and the step says so. Later groups name the stage: "The sauce", "Roast", "To serve". |
| `how` | Full only. Equipment, heat, technique, how much: "Use the wide pan so the onion sits in one layer. Stir every minute or two, scraping the bottom." ≤40 words. |
| `look_for` | Full only. What success looks, sounds, smells or feels like, and the sign it has gone too far: "Soft enough to squash with the spoon, see-through, golden at the edges. Dark brown bits mean the heat is too high." ≤40 words. Every step with heat has one; a prep step has one when the cut matters ("pieces about the size of a pea"). |
| `note` | Why, or what to do if it goes wrong. Optional. |
| `technique` | Optional. A slug from `data/techniques.json` ("roux", "fold", "sweat-onions"). The step shows "How to …" and opens the written how-to. |
| `while_waiting` | As before. |

### Timing words

"About 5 minutes" for anything that varies with the cook or the knife;
"8 minutes" for anything a timer should hold. Ranges are fine where a range
is honest ("12–15 minutes"); `duration_min` then holds the lower number and
`look_for` says how to tell.

### Voice

Warm, plain and specific, like a good friend who cooks well standing beside
you. Not a chef's voice and not a cookbook author's. The rules on banned
words still hold in `how` and `look_for`. Never copy wording from a book,
site or scan: the procedure is a fact, the prose is ours.

### Worked example — one step, both ways

```json
{
  "step_group": "The base",
  "instruction": "On a medium-low heat, cook {{ing:onion-medium}} in {{ing:olive-oil}} for 10 minutes, until soft.",
  "duration_min": 10,
  "how": "Use the wide pan so the onion sits in a thin layer. Add a pinch of salt; it draws the water out. Stir every minute or two.",
  "look_for": "Soft enough to squash with the spoon, see-through, lightly golden at the edges. Dark brown bits mean the heat is too high: turn it down.",
  "technique": "sweat-onions"
}
```

Simple shows: *On a medium-low heat, cook the onion in the olive oil for 10
minutes, until soft.* Full shows that, then how, then what to look for, then
"How to soften onions".

### Get ready — worked example (stir-fry)

1. Put out a wok or your widest frying pan, a sharp knife, a chopping board
   and a small bowl. (`about_min` 1)
2. Thinly slice {{ing:chicken-breast}} across the grain, about 5 mm thick.
   (`about_min` 5)
3. Slice {{ing:pepper-red}} into thin strips. (`about_min` 3)
4. Mix {{ing:soy-sauce}} and {{ing:honey}} in the small bowl. (`about_min` 1)
5. Line everything up by the hob in the order it goes in. (`about_min` 1,
   note: once the wok is hot, everything happens in about 6 minutes. There
   is no time to chop then.)
