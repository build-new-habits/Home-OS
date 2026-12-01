# scripts/show_recipes.py — 01 Dec 2026 v1
# Prints library recipes compactly for rewriting: python3 scripts/show_recipes.py slug [slug...]
import json, glob, sys
lib = {}
for f in glob.glob('data/recipe_library/*.json'):
    if f.endswith('index.json'): continue
    for r in json.load(open(f))['recipes']: lib.setdefault(r['slug'], r)
for slug in sys.argv[1:]:
    r = lib[slug]
    print(f"## {slug} | {r['name']} | serves {r['default_serves']} | {r.get('course','main')} | {','.join(r.get('dietary_tags',[]))}")
    if r.get('method_note'): print('  note:', r['method_note'])
    print('  ING:', '; '.join(f"{i['ref']} {i['quantity']}{i['unit']}" for i in r['ingredients']))
    for n, s in enumerate(r['steps'], 1):
        extra = ' '.join(f"[{k}={s[k]}]" for k in ('duration_min','step_group','note','while_waiting') if k in s)
        print(f"  {n}. {s['instruction']} {extra}")
