# scripts/apply_detail.py — 04 Dec 2026 v2
# v2: rebuilds the parts of recipes (scripts/build_parts.py) after applying,
#     so a rewritten dish's sauce or mash is rewritten with it.
# Merges full-detail rewrites (RECIPE_STEP_STYLE.md v2) into the library.
#
#   python3 scripts/apply_detail.py rewrites.json [more.json ...]
#
# Each file maps a recipe slug to:
#   {
#     "prep_minutes": 15, "cook_minutes": 40, "wait_minutes": 60 (optional),
#     "equipment": ["a sharp knife and chopping board", ...],
#     "prep": { "<ingredient ref>": "finely chopped", ... },
#     "steps": [ { "step_group": "Get ready", "instruction": "...", "about_min": 3, ... }, ... ],
#     "method_note": "..." (optional, replaces the old one)
#   }
# Ingredients and amounts are never changed here: only their prep note is
# added. Sets "detail": 2. Every file the slug appears in is updated, so a
# recipe listed under two cuisines stays the same in both. Writes files in
# the library's own format (indent 1, UTF-8).
import glob
import json
import sys

KEEP_ORDER = ['slug', 'name', 'cuisine', 'budget_tier', 'default_slot', 'default_serves',
              'dietary_tags', 'detail', 'prep_minutes', 'cook_minutes', 'wait_minutes',
              'equipment', 'method_note', 'course', 'side', 'ingredients', 'steps', 'swaps']

patches = {}
for path in sys.argv[1:]:
    with open(path, encoding='utf-8') as fh:
        patches.update(json.load(fh))

seen = set()
for path in sorted(glob.glob('data/recipe_library/*.json')):
    if path.endswith('index.json'):
        continue
    with open(path, encoding='utf-8') as fh:
        doc = json.load(fh)
    changed = False
    for i, r in enumerate(doc['recipes']):
        p = patches.get(r['slug'])
        if not p:
            continue
        refs = {g['ref'] for g in r['ingredients'] if 'ref' in g}
        unknown = set(p.get('prep', {})) - refs
        if unknown:
            sys.exit(f"{r['slug']}: prep for refs not in the recipe: {sorted(unknown)}")
        for g in r['ingredients']:
            text = p.get('prep', {}).get(g.get('ref'))
            if text:
                g['prep'] = text
            else:
                g.pop('prep', None)
        r['detail'] = 2
        r['prep_minutes'] = p['prep_minutes']
        r['cook_minutes'] = p['cook_minutes']
        if p.get('wait_minutes'):
            r['wait_minutes'] = p['wait_minutes']
        else:
            r.pop('wait_minutes', None)
        r['equipment'] = p['equipment']
        r['steps'] = p['steps']
        if p.get('method_note'):
            r['method_note'] = p['method_note']
        ordered = {k: r[k] for k in KEEP_ORDER if k in r}
        ordered.update({k: v for k, v in r.items() if k not in ordered})
        doc['recipes'][i] = ordered
        seen.add(r['slug'])
        changed = True
    if changed:
        with open(path, 'w', encoding='utf-8') as fh:
            fh.write(json.dumps(doc, indent=1, ensure_ascii=False) + '\n')

missing = set(patches) - seen
if missing:
    sys.exit(f'Not found in the library: {sorted(missing)}')
print(f'Applied {len(seen)} rewrites.')

# v2: parts of recipes follow their dishes.
import os, subprocess
subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'build_parts.py')], check=True)
