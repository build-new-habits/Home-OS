#!/usr/bin/env python3
# scripts/new_recipes.py — 10 Dec 2026 v1
# The new-recipe queue for Healthy meals, Bake & make, lunch boxes and sport
# (Graeme, 10 Dec 2026: "We need a full and impressive library").
#
#   python3 scripts/new_recipes.py next 20        the next 20 dishes to write
#   python3 scripts/new_recipes.py add batch.json add a written batch, tick it off,
#                                                 rebuild parts, tags and photo prompts
#   python3 scripts/new_recipes.py status         done and left, by collection
#
# The queue is Docs/Current/new_recipes/queue.json. Each item names the dish,
# the file it goes in and a one-line brief. A batch file is a JSON list of
# full recipes, each with an extra "file" key (healthy.json, bake_make.json,
# lunchbox.json, sport.json) and "queue_name" (the queue item it answers).
# New recipes go in their own files, never the older ones, so the 3-hourly
# detail rewrite and these runs never touch the same file.

import json, os, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
QUEUE = os.path.join(ROOT, 'Docs', 'Current', 'new_recipes', 'queue.json')
LIB = os.path.join(ROOT, 'data', 'recipe_library')
FILES = {
    'healthy.json': 'Healthy',
    'bake_make.json': 'Bake & make',
    'lunchbox.json': 'Lunch boxes',
    'sport.json': 'Sport',
}
LICENCE = ('Original formulations written for Home-OS. Ingredient lists and functional method are facts and '
           'procedures; nothing is transcribed from any published source.')


def load(path):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def save(path, doc):
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(doc, f, indent=1, ensure_ascii=False)
        f.write('\n')


def cmd_next(n):
    q = load(QUEUE)
    left = [i for i in q['items'] if not i.get('done')]
    # 11 Dec 2026: an item marked "skipped" (with the reason) is passed over
    # until the reason is fixed; it still counts as not done.
    for item in [i for i in left if not i.get('skipped')][:n]:
        print(f"{item['file']:16} {item['collection']:18} {item['name']} — {item['brief']}")
    print(f"\n{len(q['items']) - len(left)} of {len(q['items'])} done.")


def cmd_status():
    q = load(QUEUE)
    by = {}
    for i in q['items']:
        d = by.setdefault(i['collection'], [0, 0])
        d[1] += 1
        if i.get('done'):
            d[0] += 1
    for k, (done, total) in by.items():
        print(f'{k:20} {done:4} of {total}')
    done = sum(v[0] for v in by.values())
    print(f"{'All':20} {done:4} of {sum(v[1] for v in by.values())}")


def cmd_add(batch_path):
    batch = load(batch_path)
    q = load(QUEUE)
    names = {i['name'].lower(): i for i in q['items']}
    taken = set()
    for name in os.listdir(LIB):
        if name.endswith('.json') and name != 'index.json':
            for r in load(os.path.join(LIB, name)).get('recipes', []):
                taken.add((name, r['slug']))
    added = 0
    for recipe in batch:
        file = recipe.pop('file')
        queue_name = recipe.pop('queue_name', recipe['name'])
        if file not in FILES:
            sys.exit(f'{recipe["slug"]}: file must be one of {", ".join(FILES)}')
        if any(s == recipe['slug'] and f != file for f, s in taken):
            sys.exit(f'{recipe["slug"]} is already used in another file')
        path = os.path.join(LIB, file)
        doc = load(path) if os.path.exists(path) else {
            'version': 1, 'updated': '', 'cuisine': FILES[file], 'licence': LICENCE, 'recipes': []}
        doc['recipes'] = [r for r in doc['recipes'] if r['slug'] != recipe['slug']] + [recipe]
        doc['updated'] = '2026-12-10' if not doc.get('updated') else doc['updated']
        save(path, doc)
        item = names.get(queue_name.lower())
        if item:
            item['done'] = True
            item['slug'] = recipe['slug']
        added += 1
    save(QUEUE, q)

    index_path = os.path.join(LIB, 'index.json')
    index = load(index_path)
    for file, cuisine in FILES.items():
        path = os.path.join(LIB, file)
        if not os.path.exists(path):
            continue
        rel = f'data/recipe_library/{file}'
        count = len(load(path)['recipes'])
        index['files'] = [f for f in index['files'] if f['path'] != rel] + [{'cuisine': cuisine, 'path': rel, 'count': count}]
    index['files'].sort(key=lambda f: f['path'])
    save(index_path, index)

    for cmd in (['python3', 'scripts/build_parts.py'], ['node', 'scripts/build_recipe_tags.mjs'],
                ['python3', 'scripts/recipe_photos.py', 'prompts']):
        subprocess.run(cmd, cwd=ROOT, check=True, stdout=subprocess.DEVNULL)
    print(f'Added {added}. Parts, tags and photo prompts rebuilt.')
    cmd_status()


if __name__ == '__main__':
    args = sys.argv[1:]
    if args[:1] == ['next']:
        cmd_next(int(args[1]) if len(args) > 1 else 20)
    elif args[:1] == ['add'] and len(args) == 2:
        cmd_add(args[1])
    elif args[:1] == ['status']:
        cmd_status()
    else:
        sys.exit(__doc__ if __doc__ else 'usage: new_recipes.py next N | add batch.json | status')
