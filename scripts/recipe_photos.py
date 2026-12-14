#!/usr/bin/env python3
# scripts/recipe_photos.py — 12 Dec 2026 v9
# v9: priority sets first. Graeme, 12 Dec 2026: take the photos the app
# suggests most first. scripts/photo_priority.mjs ranks the dishes without a
# photo by how often Ideas for <day>, Fill the week and the first run offer
# them; this makes them into their own fixed grids (photo_priority_grids.json),
# saved as prio-SS/NN.jpg, and puts them at the top of the copy page. The
# ordinary sets are untouched: a set-SS/NN.jpg still means the same grid.
# v8: ingredient notes go in brackets and the prompt says never to write them on
# the picture (set 09 came back with "Made with:" captions printed on photos).
# v7: grids of four across the whole list, in sets of ten prompts (40 dishes
# a set). Grids are fixed once made, in Docs/Current/photo_grids.json, so a
# saved set-02/07.jpg always means grid 17. Each photo in a grid gets its own
# angle and prop (photo_style.shot_for). Single photos named by batch still work.
# v6: grids. Graeme, 1 Dec 2026: one dish per prompt was too slow. A batch of
# ten is now three prompts: four dishes in a 2x2 grid (01-04), four more
# (05-08), and two side by side (09-10). Grid membership is fixed by position
# in the batch, so a saved batch-011/g2.jpg always means dishes 05-08. The add
# step finds the white dividing lines, cuts the grid into its photos and adds
# each under its recipe; single photos named 01-10 still work as before.
# v5: passes the batch number to photo_style, which sets that batch's shoot day.
# v4: how each photo is shot now lives in scripts/photo_style.py: three
# angles chosen by the dish's shape, a close crop, three plates chosen for
# contrast, and one setting (the same oak table, nothing but soft blur
# behind) so the kitchen no longer changes from photo to photo. Also writes
# Docs/Current/photo_prompts.json, which the "Recipe photo prompts" copy page
# reads, so the page and this file can never drift apart.
# v3: Christmas first (Graeme, 27 Nov 2026), then everyday cooking, then the
# year. Each prompt sits alone in its own block, so it copies whole with
# nothing to add or trim; the save name sits above it.
# v2 (Phase 41): written for Microsoft Copilot. Every prompt carries the
# house style itself, because Copilot does not hold a style across messages.
# Prompts come in a fixed order (everyday food first, then what is in season,
# then the rest of the year, shop-bought last) and in numbered batches of 10,
# kept in Docs/Current/photo_batches.json so a batch means the same ten
# recipes next week. Photos can be named by slug, or by their number inside a
# folder named after the batch (batch-007/03.png): no slugs to type.
# Meat and fish words cover the whole library now (duck, venison, scallops...).
#
# Recipe photos for the library: prompts out, photos in.
#
#   python3 scripts/recipe_photos.py prompts
#       Writes Docs/Current/PHOTO_PROMPTS.md: the house style, then one
#       prompt per recipe built from what is actually in it, in batches of
#       ten for pasting into an image model.
#
#   python3 scripts/recipe_photos.py add <folder>
#       Takes images named <slug>.<ext> (png, jpg, webp), crops each to 4:3,
#       resizes to 800 x 600, saves assets/recipes/<slug>.webp, and records it
#       in data/recipe_images.json with draft alt text. Draft alt text is
#       checked against the photo by eye before committing.
#
# Why prompts are built from the ingredient list: an AI photo that shows
# prawns in a dish with no prawns is worse than no photo. The prompt names
# what is in the dish, and for vegetarian dishes says there is no meat or
# fish, so the picture cannot promise something the recipe does not have.

import json, sys, os, re

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from photo_style import style, grid_style, grid_plate, shot_for, shot_words, set_day  # noqa: E402

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIB = os.path.join(REPO, 'data', 'recipe_library')
MANIFEST = os.path.join(REPO, 'data', 'recipe_images.json')
OUT_DIR = os.path.join(REPO, 'assets', 'recipes')

HOUSE_STYLE = (
    'Photograph, 4:3 landscape. A real home-cooked dish, generous but realistic portion, '
    'served on plain off-white stoneware on a pale oak table. Soft natural daylight from the left, '
    'gentle shadows, shot from about 45 degrees. Simple linen napkin at most. '
    'No hands, no people, no text, no logos, no brand packaging, no extra dishes in focus. '
    'Colours true to life, not oversaturated. Looks appetising and achievable at home.'
)

# Not worth naming in a picture: they are in the dish but not visible.
INVISIBLE = {
    'salt', 'black-pepper-ground', 'olive-oil', 'vegetable-oil', 'sesame-oil', 'water', 'stock-chicken',
    'stock-vegetable', 'stock-cube', 'sugar-caster', 'sugar-soft-brown', 'icing-sugar', 'flour-plain',
    'flour-self-raising', 'cornflour', 'baking-powder', 'bicarbonate-of-soda', 'vanilla-extract',
    'cumin-ground', 'coriander-ground', 'turmeric-ground', 'chilli-powder', 'cinnamon-ground', 'garam-masala',
    'curry-powder', 'dried-oregano', 'dried-thyme', 'paprika', 'bay-leaf', 'fish-sauce', 'soy-sauce',
    'worcestershire-sauce', 'white-wine-vinegar', 'balsamic-vinegar', 'rice-vinegar', 'honey', 'maple-syrup',
    'golden-syrup', 'garlic-clove', 'ginger-fresh', 'mustard-dijon', 'tomato-ketchup', 'lemon-juice',
    'curry-paste', 'thai-green-curry-paste', 'thai-red-curry-paste', 'massaman-curry-paste', 'miso-paste',
    'gochujang', 'tomato-purée', 'marmite', 'tea-bags', 'lemongrass',
}

MEAT_FISH = re.compile(r'cornish-pasty|scotch-egg|sushi-|pork-pie|kebab|cottage-pie|fish-pie|samosa-meat|blt|all-day-breakfast|chicken|beef|lamb|pork|turkey|bacon|sausage|\bham\b|ham-|gammon|chorizo|pancetta|prosciutto|salami|nduja|duck|goose|venison|pheasant|quail|steak|mince|liver|chipolata|brisket|ribs|wings|chops|'
                       r'prawn|cod|salmon|sea-bass|sea-bream|tuna|sardine|anchov|mackerel|haddock|hake|monkfish|trout|turbot|halibut|crab|lobster|scallop|mussel|clam|oyster|langoustine|squid|caviar|scampi|fish')
PLANT = {'plant-sausages', 'plant-burger', 'plant-mince', 'plant-bacon', 'plant-chicken-pieces', 'plant-nuggets', 'plant-fillets-breaded', 'sausage-roll-plant'}


def reference():
    doc = json.load(open(os.path.join(REPO, 'data', 'food_reference.json')))
    return {f['slug']: f for f in doc['foods']}


DESCRIPTORS = re.compile(r'\b(dry|dried|tinned|frozen|medium|large|small|very large|skinless|boneless|concentrated|in spring water|block|slice|sliced loaf|head|rasher|fillet|pitted|ground|cooked)\b')


def plain_name(name):
    # "Rice, basmati, dry" -> "basmati rice"; "Chicken thigh, boneless" -> "chicken thigh"
    parts = [DESCRIPTORS.sub('', p).strip() for p in name.lower().split(',')]
    parts = [p for p in parts if p]
    if len(parts) >= 2:
        parts = parts[1:] + parts[:1]
    return re.sub(r'\s+', ' ', ' '.join(parts)).strip()


def all_recipes():
    index = json.load(open(os.path.join(LIB, 'index.json')))
    for f in index['files']:
        for r in json.load(open(os.path.join(REPO, f['path'])))['recipes']:
            yield r


def vessel(r):
    slot, course, name = r.get('default_slot'), r.get('course'), r['name'].lower()
    if slot == 'drink':
        return 'in a clear glass or a mug, as suits the drink'
    if 'soup' in name or 'dhal' in name or 'stew' in name or 'curry' in name:
        return 'in a wide shallow bowl'
    if course == 'pudding':
        return 'in a small bowl or on a small plate, as a pudding'
    if course == 'starter':
        return 'as a starter on a small plate'
    if slot == 'snack':
        return 'on a small plate or board'
    if slot == 'breakfast':
        return 'on a plate or in a bowl, as breakfast'
    return 'on a dinner plate or in a wide bowl'


def visible(r, ref):
    names = []
    for i in r['ingredients']:
        if i['ref'] in INVISIBLE:
            continue
        entry = ref.get(i['ref'])
        n = plain_name(entry['name']) if entry else i['ref'].replace('-', ' ')
        if n not in names:
            names.append(n)
    return names


def prompt_for(r, ref):
    names = visible(r, ref)
    meatless = not any(MEAT_FISH.search(i['ref']) and i['ref'] not in PLANT and not i['ref'].startswith('stock-') for i in r['ingredients'])
    lines = [f"{r['name']}, served {vessel(r)}."]
    if names:
        lines.append(f"Made with: {', '.join(names)}.")
    lines.append('Show the finished dish, ready to eat. No garnish or ingredient that is not in this list.')
    if meatless:
        lines.append('There is no meat or fish anywhere in the picture.')
    return ' '.join(lines)


def alt_for(r, ref):
    names = visible(r, ref)[:4]
    return f"{r['name']}, {vessel(r).replace('as a starter ', '').replace(', as a pudding', '').replace(', as breakfast', '')}" + (f", with {', '.join(names)}." if names else '.')


SEASON_ORDER = ['Christmas', 'Winter', 'Spring', 'Easter', 'Summer', 'BBQ', 'Outdoor cooking', 'Autumn', 'Halloween', 'Birthday']
COURSE_ORDER = {'main': 0, 'starter': 1, 'pudding': 2, 'side': 3, 'drink': 4}
BATCHES = os.path.join(REPO, 'Docs', 'Current', 'photo_batches.json')


def course_key(r):
    if r.get('default_slot') == 'drink':
        return 'drink'
    if r.get('side'):
        return 'side'
    return r.get('course') or 'main'


def priority(r):
    c = r.get('cuisine', '')
    if c == 'Grab and go':
        group = 99                      # shop-bought: last, and optional
    elif c == 'Christmas':
        group = 0                       # Christmas first
    elif c in SEASON_ORDER:
        group = 2 + SEASON_ORDER.index(c)
    else:
        group = 1                       # then everyday cooking
    return (group, COURSE_ORDER[course_key(r)], r['name'].lower())


GRID_POSITIONS = {
    4: ('2x2', ['Top left', 'Top right', 'Bottom left', 'Bottom right']),
    3: ('1x3', ['Left', 'Middle', 'Right']),
    2: ('1x2', ['Left', 'Right']),
}


GRIDS = os.path.join(REPO, 'Docs', 'Current', 'photo_grids.json')
PRIO_GRIDS = os.path.join(REPO, 'Docs', 'Current', 'photo_priority_grids.json')
PRIO_RANK = os.path.join(REPO, 'Docs', 'Current', 'photo_priority.json')
# v10 (14 Dec 2026): photos to take again. A slug here whose photo has been
# removed gets its own one-dish prompt at the top of the page, saved as
# redo/<slug>.jpg, and its old grid stays finished.
REDO = os.path.join(REPO, 'Docs', 'Current', 'photo_redo.json')


def priority_grids(have, top=400):
    """The most-suggested dishes without a photo, in grids of four, fixed once
    made (a prio-01/03.jpg always means the same four dishes)."""
    grids = json.load(open(PRIO_GRIDS))['grids'] if os.path.exists(PRIO_GRIDS) else []
    placed = {x for g in grids for x in g}
    ranked = json.load(open(PRIO_RANK))['ranked'] if os.path.exists(PRIO_RANK) else []
    queue = [r['slug'] for r in ranked if r['slug'] not in have and r['slug'] not in placed][:max(0, top - len(placed))]
    queue = queue[:len(queue) - len(queue) % 4] if len(queue) > 4 else queue
    grids += [queue[i:i + 4] for i in range(0, len(queue), 4)]
    json.dump({'note': 'Priority grid n is set prio-SS (SS=(n-1)//10+1), photo NN=((n-1)%10)+1. Do not reorder.',
               'grids': grids}, open(PRIO_GRIDS, 'w'), indent=1)
    return grids


def fixed_grids(batches, have):
    """Grids of four, fixed once made. New dishes without a photo join the end."""
    grids = json.load(open(GRIDS))['grids'] if os.path.exists(GRIDS) else []
    placed = {x for g in grids for x in g}
    queue = [x for b in batches for x in b if x not in placed and x not in have]
    if grids and len(grids[-1]) < 4:
        last = grids.pop()
        queue = last + queue
    grids += [queue[i:i + 4] for i in range(0, len(queue), 4)]
    json.dump({'note': 'Grid n is set (n-1)//10+1, photo ((n-1)%10)+1, saved as set-SS/NN.jpg. Do not reorder.',
               'grids': grids}, open(GRIDS, 'w'), indent=1)
    return grids


def dish_line(pos, r, ref, g=0, k=0, s=1):
    names = visible(r, ref)
    meatless = not any(MEAT_FISH.search(i['ref']) and i['ref'] not in PLANT and not i['ref'].startswith('stock-') for i in r['ingredients'])
    _, _, blur, tilt = set_day(s)
    kind, prop = shot_for(r, g, k)
    line = f"{pos}: {r['name']}, served {grid_plate(r)}; {shot_words(kind, tilt, blur)}; {prop}."
    if names:
        line += f" (cooked with {', '.join(names)})"
    if meatless:
        line += ' (no meat or fish)'
    return line


def grid_prompt(rs, ref, gnum):
    sset = (gnum - 1) // 10 + 1
    if len(rs) == 1:
        rs = rs  # a lone last dish still goes through the grid wording
    layout, positions = GRID_POSITIONS.get(len(rs), ('1x1', ['The photo']))
    shape = {'2x2': 'a 2×2 grid of four', '1x3': 'a row of three', '1x2': 'two side-by-side', '1x1': 'one'}[layout]
    head = (f"Create an image: {shape} separate food photographs, each the same size, divided by a thin white line, "
            "with no text or labels anywhere. Each photo is its own dish on its own plate, and nothing crosses between photos. "
            if len(rs) > 1 else
            "Create an image: one food photograph, with no text or labels anywhere. "
            "The notes in brackets are only for you: never write them, or any captions, labels, ingredient lists or other words, on the picture.")
    dishes = ' '.join(dish_line(p, r, ref, gnum, k, sset) for k, (p, r) in enumerate(zip(positions, rs)))
    return f"{head} {dishes} {grid_style(sset)}"


def copilot_prompt(r, ref, n=1, b=1):
    return f"Create an image: {prompt_for(r, ref)} {style(r, n, b)}"


def write_prompts():
    ref = reference()
    have = json.load(open(MANIFEST))['images'] if os.path.exists(MANIFEST) else {}
    every = sorted(all_recipes(), key=priority)
    # Batches are fixed once made: a new recipe joins the end, never reshuffles.
    batches = json.load(open(BATCHES))['batches'] if os.path.exists(BATCHES) else []
    placed = {s for b in batches for s in b}
    extra = [r['slug'] for r in every if r['slug'] not in placed]
    for n in range(0, len(extra), 10):
        batches.append(extra[n:n + 10])
    json.dump({'note': 'Batch n is a folder batch-NNN of photos named 01 to 10. Do not reorder.', 'batches': batches},
              open(BATCHES, 'w'), indent=1)
    by = {r['slug']: r for r in every}
    todo = [r for r in every if r['slug'] not in have]
    out = ['# Recipe photo prompts for Copilot', '',
           f'{len(todo)} of {len(every)} recipes have no photo yet. Generated by `python3 scripts/recipe_photos.py prompts`.', '',
           'Order: Christmas first, then everyday cooking, then the rest of the year by season, shop-bought food last.', '',
           '## How to do a batch', '',
           '1. Open Copilot (the app or copilot.microsoft.com). Start a new chat for each batch.',
           '2. Copy one whole prompt block and send it as it is. Nothing to add at the start or the end.',
           '3. Look at it against the recipe. Reject it and ask again if it shows anything the recipe does not have, or meat or fish in a dish that has none.',
           '4. Save it as the name shown above its prompt, e.g. `batch-001/01.png`: a folder per batch, the number inside. A skipped one is fine: leave its number out.',
           '5. When a batch folder is done (or several), zip it and drop it into a Home OS chat. It is cropped to 4:3, resized, checked and committed.', '',
           'The house style is inside every prompt, so each one stands on its own.', '']
    for i, batch in enumerate(batches, start=1):
        rows = [(n, by[s]) for n, s in enumerate(batch, start=1) if s in by and s not in have]
        if not rows:
            continue
        first = by[batch[0]] if batch[0] in by else None
        c = (first.get('cuisine') if first else '') or ''
        label = 'Shop-bought' if c == 'Grab and go' else c if c in SEASON_ORDER else 'Everyday cooking'
        out.append(f'## Batch {i:03d}' + (f' · {label}' if label else ''))
        out.append('')
        for n, r in rows:
            out.append(f"**{i:03d}·{n:02d} {r['name']}** — save as `batch-{i:03d}/{n:02d}.png`")
            out.append('')
            out.append('```text')
            out.append(copilot_prompt(r, ref, n, i))
            out.append('```')
            out.append('')
    page = []
    redo_raw = json.load(open(REDO))['redo'] if os.path.exists(REDO) else []
    # An entry is a slug, or {"slug": ..., "note": ...} where the note says what to fix.
    notes = {x['slug']: x.get('note', '') for x in redo_raw if isinstance(x, dict)}
    redo = [x['slug'] if isinstance(x, dict) else x for x in redo_raw]
    for k, slug in enumerate([x for x in redo if x in by and x not in have], start=1):
        page.append({'b': 'R', 'n': k, 'slug': f'redo-{slug}', 'save': f'redo/{slug}.jpg',
                     'name': by[slug]['name'], 'g': 'Take again',
                     'p': grid_prompt([by[slug]], ref, 1).replace(' (cooked with', ' (show only what the recipe has, nothing else in it; ' + (notes.get(slug, '') + '; ' if notes.get(slug) else '') + 'cooked with', 1)
                     .replace('These are four different set-ups from one shoot on the same day, not the same shot repeated: each photo has its own angle, framing and props, as a food photographer would vary them. ', '')})
    done = lambda rs: all(r['slug'] in have or r['slug'] in redo for r in rs)
    pout = ['# Recipe photo prompts: most suggested first', '',
            'The dishes the app offers most (Ideas for a day, Fill the week, first run) that have no photo yet,',
            'ranked by scripts/photo_priority.mjs. Four photos a prompt, ten prompts a set.',
            'Save each picture as the name above its prompt, for example `prio-01/07.jpg`, and drop them into a Home OS chat.', '']
    for gnum, grid in enumerate(priority_grids(have), start=1):
        rs = [by[x] for x in grid if x in by]
        if not rs or done(rs):
            continue
        sset, n = (gnum - 1) // 10 + 1, (gnum - 1) % 10 + 1
        prompt = grid_prompt(rs, ref, gnum)
        save = f'prio-{sset:02d}/{n:02d}.jpg'
        page.append({'b': f'P{sset}', 'n': n, 'slug': f'prio-{gnum:03d}', 'save': save,
                     'name': ' · '.join(r['name'] for r in rs), 'g': 'Most suggested', 'p': prompt})
        pout += [f'**Priority set {sset:02d} · {n:02d}** — save as `{save}`', '', '```text', prompt, '```', '']
    open(os.path.join(REPO, 'Docs', 'Current', 'PHOTO_PRIORITY_PROMPTS.md'), 'w').write('\n'.join(pout))
    gout = ['# Recipe photo prompts: grids of four', '',
            'Each prompt makes four photos in one picture. Ten prompts make a set (40 dishes).',
            'Save each picture as the name above its prompt, for example `set-02/07.jpg`, and drop them into a Home OS chat.', '']
    for gnum, grid in enumerate(fixed_grids(batches, have), start=1):
        rs = [by[x] for x in grid if x in by]
        if not rs or done(rs):
            continue
        sset, n = (gnum - 1) // 10 + 1, (gnum - 1) % 10 + 1
        c = rs[0].get('cuisine') or ''
        g = 'Shop-bought' if c == 'Grab and go' else c if c in SEASON_ORDER else 'Everyday cooking'
        prompt = grid_prompt(rs, ref, gnum)
        save = f'set-{sset:02d}/{n:02d}.jpg'
        page.append({'b': sset, 'n': n, 'slug': f'grid-{gnum:03d}', 'save': save,
                     'name': ' · '.join(r['name'] for r in rs), 'g': g, 'p': prompt})
        gout += [f'**Set {sset:02d} · {n:02d}** — save as `{save}`', '', '```text', prompt, '```', '']
    open(os.path.join(REPO, 'Docs', 'Current', 'PHOTO_GRID_PROMPTS.md'), 'w').write('\n'.join(gout))
    json.dump(page, open(os.path.join(REPO, 'Docs', 'Current', 'photo_prompts.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    path = os.path.join(REPO, 'Docs', 'Current', 'PHOTO_PROMPTS.md')
    open(path, 'w').write('\n'.join(out))
    print(f'wrote {path}: {len(todo)} prompts in {len(batches)} batches')


def _divider(profile, lo, hi):
    # The brightest, flattest line between lo and hi: the white gap between photos.
    best, at = None, (lo + hi) // 2
    for x in range(lo, hi):
        mean, spread = profile[x]
        score = mean - 2 * spread
        if best is None or score > best:
            best, at = score, x
    return at


def split_grid(im, count):
    """Cut a grid picture into its photos: 2x2 for four, a row for three or two."""
    import numpy as np
    a = np.asarray(im.convert('L'), dtype=float)
    h, w = a.shape
    cols = [(a[:, x].mean(), a[:, x].std()) for x in range(w)]
    rows = [(a[y, :].mean(), a[y, :].std()) for y in range(h)]
    ncol = 2 if count in (2, 4) else 3
    nrow = 2 if count == 4 else 1
    xs = [0] + [_divider(cols, int(w * (k / ncol - 0.06)), int(w * (k / ncol + 0.06))) for k in range(1, ncol)] + [w]
    ys = [0] + [_divider(rows, int(h * (k / nrow - 0.06)), int(h * (k / nrow + 0.06))) for k in range(1, nrow)] + [h]
    pad = max(6, w // 200)  # trim the white line and any soft edge
    tiles = []
    for r in range(nrow):
        for c in range(ncol):
            box = (xs[c] + (pad if c else 0), ys[r] + (pad if r else 0),
                   xs[c + 1] - (pad if c < ncol - 1 else 0), ys[r + 1] - (pad if r < nrow - 1 else 0))
            tiles.append(_trim_white(im.crop(box)))
    return tiles[:count]


def _trim_white(t):
    """Drop any plain white border left on a tile's outer edges."""
    import numpy as np
    a = np.asarray(t.convert('L'), dtype=float)
    plain = lambda v: v.mean() > 235 and v.std() < 10
    top, bot, lef, rig = 0, a.shape[0], 0, a.shape[1]
    while top < bot // 4 and plain(a[top, :]): top += 1
    while bot > a.shape[0] * 3 // 4 and plain(a[bot - 1, :]): bot -= 1
    while lef < rig // 4 and plain(a[:, lef]): lef += 1
    while rig > a.shape[1] * 3 // 4 and plain(a[:, rig - 1]): rig -= 1
    return t.crop((lef, top, rig, bot))


def add_photos(folder):
    from PIL import Image
    ref = reference()
    recipes = {r['slug']: r for r in all_recipes()}
    doc = json.load(open(MANIFEST))
    os.makedirs(OUT_DIR, exist_ok=True)
    added, skipped = [], []
    m = re.search(r'batch-(\d+)', os.path.basename(os.path.normpath(folder)))
    batch = []
    if m and os.path.exists(BATCHES):
        all_b = json.load(open(BATCHES))['batches']
        k = int(m.group(1))
        batch = all_b[k - 1] if 0 < k <= len(all_b) else []
    work = []
    sm = re.search(r'set-(\d+)', os.path.basename(os.path.normpath(folder)))
    grids = json.load(open(GRIDS))['grids'] if sm and os.path.exists(GRIDS) else []
    pm = re.search(r'prio-(\d+)', os.path.basename(os.path.normpath(folder)))
    if pm and os.path.exists(PRIO_GRIDS):
        sm, grids = pm, json.load(open(PRIO_GRIDS))['grids']
    for fname in sorted(os.listdir(folder)):
        stem, ext = os.path.splitext(fname)
        if sm and stem.isdigit() and ext.lower() in ('.png', '.jpg', '.jpeg', '.webp'):
            gnum = (int(sm.group(1)) - 1) * 10 + int(stem)
            if not 0 < gnum <= len(grids):
                skipped.append(fname)
                continue
            members = grids[gnum - 1]
            im0 = Image.open(os.path.join(folder, fname)).convert('RGB')
            tiles = split_grid(im0, len(members)) if len(members) > 1 else [im0]
            work += [(f'{fname}[{k + 1}]', x, t) for k, (x, t) in enumerate(zip(members, tiles))]
        else:
            work.append((fname, None, None))
    for fname, gslug, gimg in work:
        if gslug:
            slug, ext = gslug, '.jpg'
        else:
            slug, ext = os.path.splitext(fname)
        slug = slug.lower()
        if slug.isdigit() and batch:
            n = int(slug)
            slug = batch[n - 1] if 0 < n <= len(batch) else slug
        if ext.lower() not in ('.png', '.jpg', '.jpeg', '.webp'):
            continue
        if slug not in recipes:
            skipped.append(fname)
            continue
        im = gimg if gimg is not None else Image.open(os.path.join(folder, fname)).convert('RGB')
        w, h = im.size
        target = 4 / 3
        if w / h > target:
            nw = int(h * target); im = im.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
        else:
            nh = int(w / target); im = im.crop((0, (h - nh) // 2, w, (h - nh) // 2 + nh))
        im = im.resize((800, 600), Image.LANCZOS)
        out = os.path.join(OUT_DIR, f'{slug}.webp')
        im.save(out, 'WEBP', quality=78, method=6)
        doc['images'][slug] = {'src': f'assets/recipes/{slug}.webp', 'alt': alt_for(recipes[slug], ref), 'width': 800, 'height': 600}
        added.append((slug, os.path.getsize(out) // 1024))
    json.dump(doc, open(MANIFEST, 'w'), indent=1, ensure_ascii=False)
    open(MANIFEST, 'a').write('\n')
    for slug, kb in added:
        print(f'added {slug} ({kb} KB)')
    for f in skipped:
        print(f'skipped {f}: no recipe with that slug')


if __name__ == '__main__':
    if len(sys.argv) >= 2 and sys.argv[1] == 'prompts':
        write_prompts()
    elif len(sys.argv) >= 3 and sys.argv[1] == 'add':
        add_photos(sys.argv[2])
    else:
        print(__doc__ or 'usage: recipe_photos.py prompts | add <folder>')
