#!/usr/bin/env python3
# scripts/build_parts.py — 4 Dec 2026 v1
# Parts of library recipes as their own elements (Graeme, 4 Dec 2026):
# "elements in meals and recipes already in the library are copied out as
# independent elements (no need for photos but it does need ingredients and
# steps) like salsa verde, or mash potatoes, or potato bake."
#
# Reads every library recipe, takes each step group that names a thing you
# could make on its own (salsa verde, gravy, mash, a sauce, custard, pastry),
# and writes it as its own recipe in data/recipe_library/parts.json: the
# group's steps, and the ingredients those steps use, at the recipe's
# quantities and serving size. Each keeps `part_of` (the dish it came from).
# Groups that are verbs (Get ready, Bake, To serve) or the dish itself (The
# soup, The fish) are left alone. Identical parts (same ingredients and the
# same steps) are written once. Run again whenever the library changes:
#   python3 scripts/build_parts.py
import json, re, os, sys, hashlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIB = os.path.join(ROOT, 'data', 'recipe_library')
OUT_NAME = 'parts.json'

# Step group (lower case, without a leading "the " / "make the ") -> the
# part's own name. Only these are copied out.
NAMED = {
    'salsa verde': 'Salsa verde', 'green sauce': 'Green sauce', 'gravy': 'Gravy', 'jus': 'Jus',
    'mash': 'Mash', 'potatoes': 'Potatoes', 'chips': 'Chips', 'rice': 'Rice', 'boil the rice': 'Rice',
    'couscous': 'Couscous', 'pilaf': 'Pilaf', 'polenta': 'Polenta', 'risotto': 'Risotto',
    'rice and peas': 'Rice and peas', 'kimchi rice': 'Kimchi rice', 'noodles': 'Noodles',
    'dumplings': 'Dumplings', 'gnocchi': 'Gnocchi', 'greens': 'Greens', 'crispy onions': 'Crispy onions',
    'slaw': 'Slaw', 'stuffing': 'Stuffing', 'dhal': 'Dhal', 'tarka': 'Tarka', 'purée': 'Purée',
    'sauce': 'Sauce', 'white sauce': 'White sauce', 'plum sauce': 'Plum sauce', 'béarnaise': 'Béarnaise',
    'romesco': 'Romesco', 'rouille': 'Rouille', 'remoulade': 'Remoulade', 'mignonette': 'Mignonette',
    'tzatziki': 'Tzatziki', 'raita': 'Raita', 'dressing': 'Dressing', 'marinade': 'Marinade',
    'glaze': 'Glaze', 'brown butter': 'Brown butter', 'sage butter': 'Sage butter', 'chilli oil': 'Chilli oil',
    'chilli honey': 'Chilli honey', 'dukkah': 'Dukkah', 'chutney': 'Chutney', 'pickle': 'Pickle',
    'labneh': 'Labneh', 'ragu': 'Ragù', 'ragù': 'Ragù', 'broth': 'Broth', 'stock': 'Stock',
    'meatballs': 'Meatballs', 'falafel': 'Falafel',
    'pastry': 'Pastry', 'choux': 'Choux pastry', 'dough': 'Dough', 'batter': 'Batter', 'crumble': 'Crumble topping',
    'custard': 'Custard', 'cream': 'Cream', 'meringue': 'Meringue', 'meringues': 'Meringues',
    'ganache': 'Ganache', 'caramel': 'Caramel', 'praline': 'Praline', 'brittle': 'Brittle',
    'frangipane': 'Frangipane', 'icing': 'Icing', 'syrup': 'Syrup', 'rosemary syrup': 'Rosemary syrup',
    'sponge': 'Sponge', 'topping': 'Topping', 'duxelles': 'Duxelles',
}
# A sauce, dressing or glaze is named for its dish: "Sauce (from Chicken and
# peanut stew)". Every part says where it came from the same way.
STRIP = re.compile(r'^(make the |make |the )', re.I)


def group_key(group):
    g = STRIP.sub('', (group or '').strip()).lower()
    return g


def tokens(text):
    return re.findall(r'\{\{ing:([a-z0-9-]+)\}\}', text or '', re.I)


# Words in a reference too general to find it by ("fresh parsley" is found
# by "parsley", "olive-oil" by "oil").
VAGUE_WORDS = {'fresh', 'medium', 'large', 'small', 'tinned', 'dry', 'dried', 'whole', 'ground', 'item',
               'boneless', 'skinless', 'frozen', 'chopped', 'plain', 'light', 'dark', 'extra', 'virgin',
               'unsalted', 'salted', 'free', 'range', 'white', 'red', 'green', 'black', 'golden', 'clove'}


def named_in(ref, text):
    """An ingredient a step names in plain words: 'the oil', 'half the lemon'."""
    words = [w for w in ref.split('-') if w not in VAGUE_WORDS and len(w) >= 3]
    t = ' ' + re.sub(r'[^a-z ]', ' ', (text or '').lower()) + ' '
    return any(re.search(r'\b' + re.escape(w) + r's?\b', t) for w in words)


# A sauce with the chicken in it is the dish, not a part of it. Only these
# parts are meant to carry meat or fish.
MEAT_FISH = re.compile(r'(beef|lamb|pork|chicken|turkey|bacon|sausage|ham|chorizo|duck|steak|gammon|mince|pancetta|'
                       r'venison|goose|pheasant|prosciutto|salami|salmon|tuna|cod|haddock|prawn|anchov|mackerel|'
                       r'crab|lobster|mussel|scallop|squid|trout|bass|hake|monkfish|clam|oyster)')
MAY_HAVE_MEAT = {'Ragù', 'Meatballs', 'Broth', 'Stock', 'Gravy', 'Jus', 'Stuffing'}


def minutes(step):
    for k in ('duration_min', 'about_min'):
        v = step.get(k)
        if isinstance(v, (int, float)) and v > 0:
            return int(round(v))
    return 0


def main():
    index_path = os.path.join(LIB, 'index.json')
    index = json.load(open(index_path))
    licence = None
    parts, seen, slugs = [], set(), set()
    for f in index['files']:
        path = os.path.join(ROOT, f['path'])
        # The Basics are already elements on their own (scripts/build_basics.py).
        if os.path.basename(path) in (OUT_NAME, 'basics.json'):
            continue
        doc = json.load(open(path))
        licence = licence or doc.get('licence')
        for r in doc['recipes']:
            # A drink's syrup is the drink: not a part to plan with.
            if r.get('default_slot') == 'drink':
                continue
            steps = r.get('steps') or []
            order = []
            for s in steps:
                g = s.get('step_group')
                if g and g not in order:
                    order.append(g)
            for g in order:
                key = group_key(g)
                if key not in NAMED:
                    continue
                own = [s for s in steps if s.get('step_group') == g]
                used = []
                for s in own:
                    for t in tokens(s.get('instruction')):
                        if t not in used:
                            used.append(t)
                # Plain words too: "3 tablespoons of the oil", "half the lemon".
                text = ' '.join(s.get('instruction', '') for s in own)
                for i in r.get('ingredients', []):
                    ref = i.get('ref')
                    if ref and ref not in used and named_in(ref, text):
                        used.append(ref)
                ings = [dict(i) for i in r.get('ingredients', []) if i.get('ref') in used]
                # A part that is most of the dish is the dish: it is in the
                # library already.
                if len(own) >= 0.7 * len(steps):
                    continue
                if len(own) < 2 or len(ings) < 2:
                    continue
                if NAMED[key] not in MAY_HAVE_MEAT and any(MEAT_FISH.search(i.get('ref', '')) and not i.get('ref', '').startswith(('stock-', 'fish-sauce')) for i in ings):
                    continue
                # Every token must be one of the part's own ingredients.
                if any(t not in {i.get('ref') for i in ings} for t in used):
                    continue
                # The dish's Get ready steps for these ingredients come too
                # (chop the parsley before the salsa verde), so a full-detail
                # dish gives a full-detail part.
                refs = {i.get('ref') for i in ings}
                ready = [st for st in steps if re.match(r'^Get ready\b', st.get('step_group') or '')
                         and tokens(st.get('instruction')) and set(tokens(st.get('instruction'))) <= refs]
                full = r.get('detail') == 2 and bool(ready)
                if full:
                    clean_steps = [dict(st) for st in ready + own]
                else:
                    clean_steps = [{k: v for k, v in st.items() if k != 'step_group'} for st in own]
                sig = hashlib.sha1(json.dumps([ings, [c.get('instruction') for c in clean_steps]], sort_keys=True).encode()).hexdigest()
                if sig in seen:
                    continue
                seen.add(sig)
                slug = f"part-{r['slug']}-{re.sub(r'[^a-z0-9]+', '-', key).strip('-')}"
                if slug in slugs:
                    continue
                slugs.add(slug)
                prep = sum(int(st['about_min']) for st in clean_steps if isinstance(st.get('about_min'), (int, float)))
                cook = sum(int(st['duration_min']) for st in clean_steps if isinstance(st.get('duration_min'), (int, float)))
                part = {
                    'slug': slug,
                    'name': f"{NAMED[key]} (from {r['name']})",
                    'part': NAMED[key],
                    'part_of': {'slug': r['slug'], 'name': r['name']},
                    'cuisine': r.get('cuisine') or 'Parts',
                    'budget_tier': r.get('budget_tier', 'everyday'),
                    'default_slot': r.get('default_slot', 'dinner'),
                    'default_serves': r.get('default_serves', 4),
                    'dietary_tags': list(r.get('dietary_tags') or []),
                    'prep_minutes': max(1, prep) if full else (prep or None),
                    'cook_minutes': cook if full else (cook or None),
                    'method_note': f"Part of {r['name']}, on its own.",
                    'ingredients': ings,
                    'steps': clean_steps,
                }
                if full:
                    part['detail'] = 2
                    part['equipment'] = list(r.get('equipment') or [])
                parts.append({k: v for k, v in part.items() if v is not None})
    # One part per name: where a dish's part comes twice, keep the fuller one.
    best = {}
    for p in parts:
        k = p['name']
        if k not in best or len(p['ingredients']) + len(p['steps']) > len(best[k]['ingredients']) + len(best[k]['steps']):
            best[k] = p
    parts = sorted(best.values(), key=lambda p: (p['part'], p['part_of']['name']))
    out = {
        'version': 1,
        'updated': '2026-12-04',
        'cuisine': 'Parts of recipes',
        'licence': licence or 'Original formulations written for Home-OS.',
        'note': 'Generated by scripts/build_parts.py from the rest of the library. Do not edit by hand.',
        'recipes': parts,
    }
    with open(os.path.join(LIB, OUT_NAME), 'w') as fh:
        json.dump(out, fh, ensure_ascii=False, indent=1)
        fh.write('\n')
    entry = {'cuisine': 'Parts of recipes', 'path': f'data/recipe_library/{OUT_NAME}', 'count': len(parts)}
    files = [x for x in index['files'] if not x['path'].endswith('/' + OUT_NAME)]
    files.append(entry)
    index['files'] = files
    with open(index_path, 'w') as fh:
        json.dump(index, fh, ensure_ascii=False, indent=1)
        fh.write('\n')
    from collections import Counter
    c = Counter(p['part'] for p in parts)
    print(len(parts), 'parts:', ', '.join(f'{k} {v}' for k, v in c.most_common()))


if __name__ == '__main__':
    main()
