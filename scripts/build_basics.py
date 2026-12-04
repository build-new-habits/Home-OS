#!/usr/bin/env python3
# scripts/build_basics.py — 4 Dec 2026 v1
# The Basics: the everyday things you cook beside a meal, written out in full
# for someone cooking for the first time (Graeme, 4 Dec 2026: "elements like
# broccoli, carrots, sprouts, rice ... step-by-step how-to instructions and
# what to watch for, how long, prep ... thinking of those who may be cooking
# for the first time ... predict as many of these as possible").
#
# Every vegetable is written for each way it is commonly cooked (boiled,
# steamed, microwaved, roasted, in a pan), plus potatoes, rice, grains,
# pasta, noodles, pulses, eggs, simple proteins and a few extras. Each meets
# the full-detail standard (Docs/Current/RECIPE_STEP_STYLE.md v2): Get ready
# first, a time on every step, what to look for on every timed step, how to
# do it, and a link to the how-to (data/techniques.json) for the skill.
# Writes data/recipe_library/basics.json and lists it in the index. Names
# already in the library are skipped, so nothing is written twice.
#   python3 scripts/build_basics.py
import json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIB = os.path.join(ROOT, 'data', 'recipe_library')
OUT_NAME = 'basics.json'
BANNED = ['simply', 'just', 'obviously', 'quickly', 'easy', 'easily', 'merely', 'meanwhile']
TIME_WORDS = re.compile(r'\b(\d+|a|one|two|few)\b[^.]*\b(minutes?|mins?|hours?|hrs?|seconds?|overnight)\b|\bovernight\b', re.I)
OVEN = 'Heat the oven to 200C (180C fan).'
OVEN_HOW = 'Put a shelf in the middle. Most ovens take about 10 minutes to heat up.'


def S(group, instruction, about=None, dur=None, how=None, look=None, note=None, tech=None, ww=False):
    s = {'step_group': group, 'instruction': instruction}
    if dur:
        s['duration_min'] = dur
    else:
        s['about_min'] = about or 1
    if how: s['how'] = how
    if look: s['look_for'] = look
    if note: s['note'] = note
    if tech: s['technique'] = tech
    if ww: s['while_waiting'] = True
    return s


def I(ref, qty, unit, prep=None):
    i = {'ref': ref, 'quantity': qty, 'unit': unit}
    if prep: i['prep'] = prep
    return i


SALT = I('salt', 5, 'ml')
PEPPER = I('black-pepper-ground', 1.25, 'ml')
SEASON = lambda: S('To serve', 'Season with {{ing:salt}} and {{ing:black-pepper-ground}}, then taste.', 1,
                   how='Taste a piece first. Add a pinch more salt if it tastes flat.', tech='season-taste')

KIT = {
    'board': 'a sharp knife and chopping board',
    'peeler': 'a peeler',
    'pan': 'a large saucepan with a lid',
    'colander': 'a colander',
    'steamer': 'a steamer basket, or a metal colander that sits on the pan',
    'bowl': 'a microwave-safe bowl',
    'plate': 'a plate or microwave lid to cover it',
    'gloves': 'oven gloves',
    'tin': 'a large roasting tin or baking tray',
    'spatula': 'a spatula or tongs for turning',
    'frying': 'a large frying pan or wok',
    'spoon': 'a wooden spoon or spatula',
    'kettle': 'a kettle',
    'masher': 'a potato masher',
    'sieve': 'a sieve',
    'jug': 'a measuring jug',
    'fork': 'a fork',
    'slotted': 'a slotted spoon',
    'thermo': 'a meat thermometer, if you have one',
    'nonstick': 'a non-stick frying pan',
}


def kit(*names):
    return [KIT[n] for n in names]


# ---- Vegetables -----------------------------------------------------------
# key: name, ingredient, how to get it ready, and each way to cook it with
# its time and what "done" looks like.
VEG = [
    dict(name='broccoli', ing=I('broccoli-head', 1, 'item', 'cut into florets'),
         prep='Cut {{ing:broccoli-head}} into walnut-sized florets. Slice the stalk into thin coins.', pmin=5,
         plook='Pieces about the same size, so they cook at the same rate.', ptech='cut-florets',
         boil=(4, 'Bright green, and a knife goes into a stalk with a little give. Dull olive-green means it went too far.'),
         steam=(5, 'Bright green, and a knife goes into a stalk with a little give. Dull olive-green means it went too far.'),
         micro=(2, 2, 'Bright green and tender to a knife, with a little bite left.'),
         roast=(10, 8, 'Tender, with dark crispy tips. Black all over means it was in too long.'),
         pan=('Stir-fried broccoli', 'vegetable-oil', 5, 'Bright green with a few browned edges, tender but still with some bite.')),
    dict(name='carrots', ing=I('carrot-medium', 6, 'item', 'peeled and cut into 1 cm rounds'),
         prep='Peel {{ing:carrot-medium}}. Cut into rounds about 1 cm thick.', pmin=6,
         plook='Rounds all the same thickness, so they are ready together.', ptech='peel-and-chop-roots',
         boil=(8, 'A knife slides in with a little resistance. Still bright orange, not soft enough to squash.'),
         steam=(10, 'A knife slides in with a little resistance. Still bright orange.'),
         micro=(3, 3, 'Tender to a knife, still holding their shape.'),
         roast=(12, 13, 'Tender, with golden, caramelised edges.')),
    dict(name='Brussels sprouts', ing=I('brussels-sprouts', 500, 'g', 'trimmed, big ones halved'),
         prep='Trim the base off {{ing:brussels-sprouts}}. Pull off yellow leaves. Halve the big ones.', pmin=8,
         plook='Clean, tight sprouts of a similar size.', ptech='prepare-sprouts',
         boil=(5, 'Bright green and a knife slides into the base with no resistance. Grey-green and soggy means overcooked.'),
         steam=(7, 'Bright green and a knife slides into the base with no resistance.'),
         micro=(3, 3, 'Bright green and tender to the middle.'),
         roast=(12, 13, 'Tender, with crisp, browned outer leaves and golden cut sides.'),
         pan=('Pan-fried sprouts', 'butter-block', 8, 'Golden brown on the cut sides and tender in the middle.')),
    dict(name='green beans', ing=I('green-beans', 300, 'g', 'stalk ends trimmed'),
         prep='Trim the stalk ends off {{ing:green-beans}}.', pmin=4,
         plook='Every bean has its stalk end off.', ptech='trim-beans',
         boil=(5, 'Bright green and tender with a slight snap. Limp and khaki means overcooked.'),
         steam=(6, 'Bright green and tender with a slight snap.'),
         micro=(2, 2, 'Bright green and tender with a slight snap.'),
         pan=('Pan-fried green beans', 'olive-oil', 6, 'Bright green with a few blistered spots, tender with a little snap.')),
    dict(name='peas', ing=I('peas-frozen', 400, 'g', 'from frozen'),
         prep='Measure out {{ing:peas-frozen}}. Keep them in the freezer until the heat is on.', pmin=1,
         boil=(3, 'Bright green and hot. Squash one: it should be soft all the way through.'),
         steam=(4, 'Bright green, hot and soft all the way through.'),
         micro=(2, 2, 'Bright green, steaming hot and soft all the way through.')),
    dict(name='cauliflower', ing=I('cauliflower-head', 1, 'item', 'cut into florets'),
         prep='Cut {{ing:cauliflower-head}} into florets about the size of a walnut.', pmin=5,
         plook='Florets about the same size.', ptech='cut-florets',
         boil=(6, 'A knife slides into a stalk with no push. Falling apart means it went too far.'),
         steam=(8, 'A knife slides into a stalk with no push, florets still whole.'),
         micro=(3, 3, 'Tender to a knife and steaming hot.'),
         roast=(12, 13, 'Golden brown at the edges and tender to a knife.')),
    dict(name='cabbage', ing=I('cabbage-white', 0.5, 'item', 'core cut out, shredded'),
         prep='Cut the core out of {{ing:cabbage-white}}. Shred the leaves thinly.', pmin=5,
         plook='Thin ribbons, about the width of a pencil.', ptech='shred-cabbage',
         boil=(4, 'Tender and bright, with a little bite. A strong smell and grey colour mean overcooked.'),
         steam=(5, 'Tender and bright, with a little bite.'),
         pan=('Buttered cabbage', 'butter-block', 5, 'Soft, glossy and bright, with no raw white crunch left.')),
    dict(name='spring greens', ing=I('spring-greens', 400, 'g', 'thick stalks removed, shredded'),
         prep='Cut the thick stalks out of {{ing:spring-greens}}. Roll the leaves up and shred them.', pmin=5,
         plook='Thin ribbons with no thick stalk left.', ptech='shred-cabbage',
         boil=(3, 'Dark green, tender and silky with no squeak when you bite.'),
         steam=(4, 'Dark green, tender and silky.'),
         pan=('Buttered spring greens', 'butter-block', 4, 'Dark green, glossy and tender.')),
    dict(name='kale', ing=I('kale', 200, 'g', 'leaves pulled off the stalks, torn'),
         prep='Pull the leaves of {{ing:kale}} off the tough stalks. Tear them into pieces.', pmin=4,
         plook='Bite-sized pieces with no stalk.',
         steam=(4, 'Dark green and tender, no longer squeaky when you bite.'),
         pan=('Pan-fried kale', 'olive-oil', 4, 'Dark green and wilted, with a few crisp edges.')),
    dict(name='cavolo nero', ing=I('cavolo-nero', 200, 'g', 'leaves pulled off the stalks, sliced'),
         prep='Pull the leaves of {{ing:cavolo-nero}} off the stalks. Slice into wide ribbons.', pmin=4,
         steam=(5, 'Dark and tender, no longer tough to bite.'),
         pan=('Pan-fried cavolo nero', 'olive-oil', 5, 'Dark, glossy and tender with a few crisp edges.')),
    dict(name='spinach', ing=I('spinach', 400, 'g', 'rinsed'),
         prep='Rinse {{ing:spinach}} in a colander. Shake off most of the water.', pmin=2,
         micro=(2, 1, 'Collapsed, dark green and hot all through.'),
         pan=('Wilted spinach', 'butter-block', 3, 'Dark green and fully collapsed, with no raw leaves left.')),
    dict(name='parsnips', ing=I('parsnip', 4, 'item', 'peeled and cut into batons'),
         prep='Peel {{ing:parsnip}}. Cut into quarters lengthways. Cut out any woody core.', pmin=8,
         plook='Batons of a similar size.', ptech='peel-and-chop-roots',
         boil=(10, 'A knife slides in with no resistance.'),
         steam=(12, 'A knife slides in with no resistance.'),
         roast=(15, 20, 'Golden and crisp at the edges, soft in the middle.'), mash=15),
    dict(name='swede', ing=I('swede', 800, 'g', 'peeled and cut into 2 cm cubes'),
         prep='Peel {{ing:swede}}. Cut into 2 cm cubes.', pmin=10,
         phow='Cut it in half first and lay the flat side down. It is hard, so take your time.',
         plook='Cubes about the same size.', ptech='peel-and-chop-roots',
         boil=(20, 'A knife slides into a cube with no resistance.'),
         roast=(20, 20, 'Golden at the edges and soft right through.'), mash=20),
    dict(name='celeriac', ing=I('celeriac', 750, 'g', 'peeled and cut into 2 cm cubes'),
         prep='Cut the knobbly skin off {{ing:celeriac}} with a knife. Cut into 2 cm cubes.', pmin=10,
         plook='Cubes about the same size, no brown skin left.', ptech='peel-and-chop-roots',
         roast=(20, 20, 'Golden at the edges and soft right through.'), mash=18),
    dict(name='leeks', ing=I('leek', 2, 'item', 'sliced into 1 cm rings, washed'),
         prep='Trim {{ing:leek}}. Slice into 1 cm rings and wash them in a bowl of water.', pmin=6,
         plook='Clean rings, with the grit left behind in the water.', ptech='wash-leeks',
         steam=(6, 'Soft and silky, bright green and white.'),
         pan=('Buttered leeks', 'butter-block', 8, 'Soft, silky and sweet. Browning means the heat is too high.')),
    dict(name='courgettes', ing=I('courgette', 2, 'item', 'sliced into 1 cm rounds'),
         prep='Trim the ends off {{ing:courgette}}. Slice into rounds about 1 cm thick.', pmin=3,
         roast=(10, 10, 'Golden at the edges and soft, but not collapsing.'),
         pan=('Pan-fried courgettes', 'olive-oil', 6, 'Golden on both sides and soft, but not mushy.')),
    dict(name='mushrooms', ing=I('mushroom-chestnut', 250, 'g', 'wiped and thickly sliced'),
         prep='Wipe {{ing:mushroom-chestnut}} with damp kitchen paper. Slice them thickly.', pmin=4,
         phow='Do not wash them under the tap. They soak up water and will not brown.',
         roast=(8, 7, 'Browned and shrunk, with the juices cooked off.'),
         pan=('Fried mushrooms', 'butter-block', 7, 'Golden brown, with their juices cooked away. Wet and grey means keep going.')),
    dict(name='peppers', ing=I('pepper-bell', 3, 'item', 'deseeded and sliced into strips'),
         prep='Halve {{ing:pepper-bell}}. Pull out the seeds and stalk. Slice into strips.', pmin=5,
         roast=(12, 13, 'Soft and sweet, with charred edges.'),
         pan=('Pan-fried peppers', 'olive-oil', 8, 'Soft and sweet with a few charred patches.')),
    dict(name='asparagus', ing=I('asparagus', 250, 'g', 'woody ends snapped off'),
         prep='Snap the woody ends off {{ing:asparagus}}. They break where the tender part starts.', pmin=2,
         boil=(3, 'Bright green and tender, bending a little when you lift a spear.'),
         steam=(4, 'Bright green and tender, bending a little when you lift a spear.'),
         roast=(5, 5, 'Tender, with light charring at the tips.')),
    dict(name='corn on the cob', ing=I('corn-on-the-cob', 4, 'item', 'husks and threads removed'),
         prep='Pull the husks and silky threads off {{ing:corn-on-the-cob}}.', pmin=4,
         boil=(6, 'Kernels bright yellow and plump. A kernel bursts when pressed.'),
         roast=(12, 13, 'Golden, with some charred kernels.')),
    dict(name='butternut squash', ing=I('butternut-squash', 1, 'item', 'peeled, deseeded and cut into 3 cm cubes'),
         prep='Peel {{ing:butternut-squash}}. Scoop out the seeds. Cut into 3 cm cubes.', pmin=10,
         plook='Even cubes with no peel or seeds left.', ptech='prepare-squash',
         steam=(12, 'Soft right through to a knife.'),
         roast=(20, 15, 'Soft right through, with caramelised, golden edges.')),
    dict(name='beetroot', ing=I('beetroot-raw', 4, 'item', 'scrubbed and quartered'),
         prep='Scrub {{ing:beetroot-raw}}. Trim the ends. Cut into quarters.', pmin=6,
         pnote='Beetroot stains hands and boards. Wear gloves and use a plate if you can.',
         boil=(25, 'A knife slides into the middle with no resistance.'),
         roast=(25, 25, 'A knife slides in with no resistance, and the edges look slightly wrinkled.')),
    dict(name='sweet potatoes', ing=I('sweet-potato', 4, 'item', 'peeled and cut into 3 cm cubes'),
         prep='Peel {{ing:sweet-potato}}. Cut into 3 cm cubes.', pmin=6, ptech='peel-and-chop-roots',
         steam=(12, 'Soft right through to a knife.'),
         roast=(15, 15, 'Soft inside, with caramelised edges.'), mash=12),
    dict(name='pak choi', ing=I('pak-choi', 4, 'item', 'halved lengthways and rinsed'),
         prep='Halve {{ing:pak-choi}} lengthways. Rinse out any grit between the leaves.', pmin=3,
         steam=(3, 'Leaves wilted and the white stalks tender but still crisp.'),
         pan=('Stir-fried pak choi', 'vegetable-oil', 3, 'Leaves wilted and bright, stalks tender but still crisp.')),
    dict(name='mangetout', ing=I('mangetout', 200, 'g', 'stalk ends trimmed'),
         prep='Trim the stalk ends off {{ing:mangetout}}.', pmin=3, ptech='trim-beans',
         steam=(3, 'Bright green and hot, still crunchy.'),
         pan=('Stir-fried mangetout', 'vegetable-oil', 3, 'Bright green and hot, still crunchy.')),
    dict(name='sugar snap peas', ing=I('sugar-snap-peas', 200, 'g', 'stalk ends trimmed'),
         prep='Trim the stalk ends off {{ing:sugar-snap-peas}}.', pmin=3, ptech='trim-beans',
         boil=(2, 'Bright green, hot and still crunchy.'),
         steam=(3, 'Bright green, hot and still crunchy.'),
         pan=('Stir-fried sugar snap peas', 'vegetable-oil', 3, 'Bright green, hot and still crunchy.')),
    dict(name='beansprouts', ing=I('beansprouts', 300, 'g', 'rinsed and drained'),
         prep='Rinse {{ing:beansprouts}} in a colander. Shake them dry.', pmin=2,
         pan=('Stir-fried beansprouts', 'vegetable-oil', 2, 'Hot and glossy, still crunchy. Limp and watery means too long.')),
    dict(name='broad beans', ing=I('broad-beans', 300, 'g', 'from frozen'),
         prep='Measure out {{ing:broad-beans}}. Keep them in the freezer until the water boils.', pmin=1,
         boil=(4, 'Bright green and tender to bite.'),
         bnote='For a sweeter, brighter bean, squeeze each one out of its pale skin after draining.'),
    dict(name='edamame beans', ing=I('edamame-frozen', 300, 'g', 'from frozen'),
         prep='Measure out {{ing:edamame-frozen}}. Keep them in the freezer until the water boils.', pmin=1,
         boil=(4, 'Bright green and tender to bite.'),
         micro=(2, 2, 'Bright green, hot and tender.')),
    dict(name='fennel', ing=I('fennel-bulb', 2, 'item', 'trimmed and cut into wedges'),
         prep='Trim the tops and base of {{ing:fennel-bulb}}. Cut each into 8 wedges through the root.', pmin=5,
         plook='Wedges held together at the root.',
         roast=(15, 15, 'Soft and sweet, with golden edges.')),
    dict(name='aubergine', ing=I('aubergine', 2, 'item', 'cut into 3 cm cubes'),
         prep='Trim the stalks off {{ing:aubergine}}. Cut into 3 cm cubes.', pmin=4,
         roast=(15, 15, 'Soft and creamy inside, golden outside. Firm and spongy means not yet.'), oil=45),
    dict(name='cherry tomatoes', ing=I('cherry-tomato', 300, 'g', 'whole'),
         prep='Rinse {{ing:cherry-tomato}} and pull off any stalks.', pmin=2,
         roast=(8, 7, 'Soft, wrinkled and starting to burst.')),
    dict(name='red onions', ing=I('red-onion', 3, 'item', 'peeled and cut into wedges'),
         prep='Peel {{ing:red-onion}}. Cut each into 8 wedges through the root.', pmin=5,
         plook='Wedges held together at the root, so they do not fall apart.',
         roast=(15, 15, 'Soft, sweet and charred at the tips.')),
]


def veg_tags(extra_refs):
    return extra_refs


def boil_recipe(v, slug_base):
    n, ref = v['name'], v['ing']['ref']
    mins, look = v['boil']
    steps = [
        S('Get ready', v['prep'], v['pmin'], how=v.get('phow'), look=v.get('plook'), note=v.get('pnote'), tech=v.get('ptech')),
        S('Get ready', 'Fill the saucepan two-thirds with boiling water from the kettle. Add {{ing:salt}}.', 2,
          how='A kettle gets the water hot faster than the hob. Fill it no more than two-thirds, so it cannot boil over.'),
        S('Cook', 'On a high heat, bring the water back to a rolling boil, about 2 minutes.', dur=2,
          look='Big bubbles rolling across the whole surface. Tiny bubbles at the edge only means not yet.', tech='boil-water'),
        S('Cook', f'Lower in the {n}. Boil for {mins} minutes, until tender.', dur=mins,
          how='Use a slotted spoon so the water does not splash. Start the timer when it bubbles again.',
          look=look, tech='boil-veg'),
        S('Cook', 'Drain in the colander in the sink. Shake off the water.', 1,
          how='Pour away from you, so the steam rises on the far side.', tech='drain-safely',
          note=v.get('bnote')),
        S('To serve', 'Tip into a warm dish. Season with {{ing:black-pepper-ground}}, then taste.', 1,
          tech='season-taste', note='A small knob of butter melted over the top is good too.'),
    ]
    eq = kit('kettle', 'pan', 'board', 'colander', 'slotted') + (kit('peeler') if 'peel' in (v['ing'].get('prep') or '') else [])
    return dict(slug=f'basic-boiled-{slug_base}', name=f'Boiled {n}', ings=[v['ing'], SALT, PEPPER], steps=steps, equipment=eq, cook=mins + 3)


def steam_recipe(v, slug_base):
    n = v['name']
    mins, look = v['steam']
    steps = [
        S('Get ready', v['prep'], v['pmin'], how=v.get('phow'), look=v.get('plook'), note=v.get('pnote'), tech=v.get('ptech')),
        S('Get ready', 'Pour boiling water from the kettle into the saucepan, about 3 cm deep.', 1,
          how='The water must not reach the bottom of the steamer.'),
        S('Cook', 'On a high heat, bring the water back to the boil with the lid on, about 2 minutes.', dur=2,
          look='Steam puffing out from under the lid.', tech='boil-water'),
        S('Cook', f'Put the {n} in the steamer over the pan. Cover and steam for {mins} minutes.', dur=mins,
          how='Spread them out in one layer if you can, so they cook evenly.', look=look, tech='steam-veg'),
        S('Cook', 'Lift the steamer off the pan, away from you.', 1, how='Use oven gloves. The steam is very hot.'),
        SEASON(),
    ]
    eq = kit('kettle', 'pan', 'steamer', 'board', 'gloves') + (kit('peeler') if 'peel' in (v['ing'].get('prep') or '') else [])
    return dict(slug=f'basic-steamed-{slug_base}', name=f'Steamed {n}', ings=[v['ing'], SALT, PEPPER], steps=steps, equipment=eq, cook=mins + 3)


def micro_recipe(v, slug_base):
    n = v['name']
    a, b, look = v['micro']
    steps = [
        S('Get ready', v['prep'], v['pmin'], how=v.get('phow'), look=v.get('plook'), note=v.get('pnote'), tech=v.get('ptech')),
        S('Get ready', f'Put the {n} in the bowl with 2 tablespoons of water. Cover with the plate.', 1,
          how='Leave a small gap at one side, so the steam can escape.'),
        S('Cook', f'Microwave on full power for {a} minutes.', dur=a,
          look='Steaming and starting to soften at the edges.', tech='microwave-veg'),
        S('Cook', f'Stir, cover again and microwave for {b} more minute{"" if b == 1 else "s"}.', dur=b,
          how='Lift the plate away from you. The steam is very hot.', look=look),
        S('Cook', 'Leave covered for 1 minute, then drain off any water.', dur=1,
          look='Steaming hot all the way through.', how='Hold the plate against the bowl and tip the water into the sink.'),
        SEASON(),
    ]
    eq = kit('bowl', 'plate', 'board', 'gloves') + (kit('peeler') if 'peel' in (v['ing'].get('prep') or '') else [])
    return dict(slug=f'basic-microwave-{slug_base}', name=f'Microwave {n}', ings=[v['ing'], SALT, PEPPER], steps=steps, equipment=eq, cook=a + b + 1)


def roast_recipe(v, slug_base):
    n = v['name']
    a, b, look = v['roast']
    oil = I('olive-oil', v.get('oil', 30), 'ml')
    steps = [
        S('Get ready', OVEN, 1, how=OVEN_HOW),
        S('Get ready', v['prep'], v['pmin'], how=v.get('phow'), look=v.get('plook'), note=v.get('pnote'), tech=v.get('ptech')),
        S('Get ready', 'Toss the ' + n + ' with {{ing:olive-oil}}, {{ing:salt}} and {{ing:black-pepper-ground}} in the tin.', 2,
          how='Use your hands to coat every piece. Spread them out in one layer with gaps; crowded vegetables steam instead of browning.',
          tech='roast-vegetables'),
        S('Roast', f'Roast on the middle shelf for {a} minutes.', dur=a,
          look='Starting to brown underneath and sizzling.'),
        S('Roast', f'Turn them over with a spatula. Roast for {b} more minutes, until golden and tender.', dur=b,
          how='Take the tin out onto the hob and close the oven door while you turn them.', look=look, tech='test-tender'),
        S('To serve', 'Taste one, and add a little more salt if it needs it.', 1, tech='season-taste'),
    ]
    eq = kit('tin', 'board', 'gloves', 'spatula') + (kit('peeler') if 'peel' in (v['ing'].get('prep') or '') else [])
    return dict(slug=f'basic-roast-{slug_base}', name=f'Roast {n}', ings=[v['ing'], oil, SALT, PEPPER], steps=steps, equipment=eq, cook=a + b + 10)


LEAFY = {'spinach', 'kale', 'cavolo nero', 'spring greens', 'cabbage'}


def pan_recipe(v, slug_base):
    n = v['name']
    name, fat, mins, look = v['pan']
    fat_ing = I(fat, 25, 'g') if fat == 'butter-block' else I(fat, 15, 'ml')
    heat = 'medium' if fat == 'butter-block' else 'medium-high'
    first = (S('Cook', f'On a {heat} heat, melt {{{{ing:butter-block}}}} in the pan for 1 minute.', dur=1,
               look='Melted and foaming. Brown and smoking means too hot: take it off the heat for a moment.')
             if fat == 'butter-block' else
             S('Cook', f'On a {heat} heat, warm {{{{ing:{fat}}}}} in the pan for 1 minute.', dur=1,
               look='The oil shimmers, and a piece sizzles when it goes in.'))
    tech = 'wilt-greens' if v['name'] in ('spinach',) else 'stir-fry'
    steps = [
        S('Get ready', v['prep'], v['pmin'], how=v.get('phow'), look=v.get('plook'), note=v.get('pnote'), tech=v.get('ptech')),
        S('Get ready', 'Put everything by the hob. This cooks in minutes.', 1),
        first,
        S('Cook', f'Add the {n}. Cook for {mins} minutes, stirring often, until {"wilted" if v["name"] in LEAFY else "tender"}.', dur=mins,
          how='Keep it moving with the spatula so it colours evenly. A splash of water helps leafy greens wilt.',
          look=look, tech=tech),
        SEASON(),
    ]
    eq = kit('frying', 'board', 'spoon') + (kit('sieve') if v['name'] == 'spinach' else [])
    return dict(slug=f'basic-pan-{slug_base}', name=name, ings=[v['ing'], fat_ing, SALT, PEPPER], steps=steps, equipment=eq, cook=mins + 2)


def mash_recipe(v, slug_base):
    n = v['name']
    mins = v['mash']
    steps = [
        S('Get ready', v['prep'], v['pmin'], how=v.get('phow'), look=v.get('plook'), tech=v.get('ptech')),
        S('Get ready', 'Put it in the saucepan. Cover with cold water and add {{ing:salt}}.', 2),
        S('Cook', f'On a high heat, bring to the boil. Simmer for {mins} minutes, until very soft.', dur=mins,
          look='A knife slides in with no resistance and the pieces break when pressed.', tech='test-tender'),
        S('Cook', 'Drain in the colander. Leave it to steam dry for 2 minutes.', dur=2,
          look='Steam has stopped rising and the pieces look dry on the outside.', tech='drain-safely',
          note='Dry pieces make a fluffy mash, not a watery one.'),
        S('Mash', 'Put it back in the pan off the heat. Mash with {{ing:butter-block}} until smooth.', 3,
          how='Press straight down with the masher, turning the pan as you go.',
          look='Smooth, with no lumps left.', tech='mash-potatoes'),
        S('To serve', 'Season with {{ing:black-pepper-ground}}, then taste.', 1, tech='season-taste'),
    ]
    return dict(slug=f'basic-mashed-{slug_base}', name=f'Mashed {n}',
                ings=[v['ing'], SALT, I('butter-block', 30, 'g'), PEPPER], steps=steps,
                equipment=kit('board', 'peeler', 'pan', 'colander', 'masher'), cook=mins + 8)


# ---- Hand-written basics ---------------------------------------------------
def R(slug, name, ings, steps, equipment, cook, serves=4, slot='dinner', side=True, tier='budget', wait=None):
    return dict(slug=slug, name=name, ings=ings, steps=steps, equipment=equipment, cook=cook,
                serves=serves, slot=slot, side=side, tier=tier, wait=wait)


HAND = []
H = HAND.append

# Potatoes
H(R('basic-boiled-new-potatoes', 'Boiled new potatoes',
    [I('new-potatoes', 750, 'g', 'washed, big ones halved'), SALT, I('butter-block', 20, 'g'), PEPPER],
    [S('Get ready', 'Wash {{ing:new-potatoes}}. Halve any big ones so they match the small ones.', 4,
       look='Pieces all about the size of a walnut.'),
     S('Get ready', 'Put them in the saucepan. Cover with cold water and add {{ing:salt}}.', 2,
       note='Potatoes start in cold water, so the outside does not fall apart before the middle cooks.'),
     S('Cook', 'On a high heat, bring to the boil. Simmer for 15 minutes, until tender.', dur=15,
       how='Turn the heat down once it boils, so it bubbles gently rather than hard.',
       look='A knife slides into the biggest one and it slips off the blade.', tech='test-tender'),
     S('Cook', 'Drain in the colander in the sink.', 1, tech='drain-safely'),
     S('To serve', 'Tip back into the pan. Toss with {{ing:butter-block}} and {{ing:black-pepper-ground}}.', 1,
       look='Every potato glossy with butter.', tech='season-taste')],
    kit('pan', 'board', 'colander'), 20))
H(R('basic-boiled-potatoes', 'Boiled potatoes',
    [I('potato-large', 4, 'item', 'peeled and cut into 4 cm chunks'), SALT, PEPPER],
    [S('Get ready', 'Peel {{ing:potato-large}}. Cut into even chunks, about 4 cm.', 8,
       look='All the chunks a similar size, so they cook at the same rate.', tech='peel-and-chop-roots'),
     S('Get ready', 'Put them in the saucepan. Cover with cold water and add {{ing:salt}}.', 2),
     S('Cook', 'On a high heat, bring to the boil. Simmer for 18 minutes, until tender.', dur=18,
       look='A knife slides into a chunk with no resistance. Edges breaking up means nearly overdone.', tech='test-tender'),
     S('Cook', 'Drain in the colander. Leave to steam dry for 2 minutes.', dur=2,
       look='Steam has stopped rising and the outsides look dry.', tech='drain-safely'),
     S('To serve', 'Season with {{ing:black-pepper-ground}}, then taste.', 1, tech='season-taste')],
    kit('board', 'peeler', 'pan', 'colander'), 25))
H(R('basic-mashed-potatoes', 'Mashed potatoes',
    [I('potato-large', 4, 'item', 'peeled and cut into 4 cm chunks'), SALT, I('butter-block', 40, 'g'),
     I('milk-semi-skimmed', 100, 'ml', 'warmed'), PEPPER],
    [S('Get ready', 'Peel {{ing:potato-large}}. Cut into even chunks, about 4 cm.', 8,
       look='All the chunks a similar size.', tech='peel-and-chop-roots'),
     S('Get ready', 'Put them in the saucepan. Cover with cold water and add {{ing:salt}}.', 2),
     S('Get ready', 'Measure {{ing:milk-semi-skimmed}} into a jug. Weigh {{ing:butter-block}}.', 1),
     S('Cook', 'On a high heat, bring to the boil. Simmer for 18 minutes, until very soft.', dur=18,
       look='A knife slides in with no resistance and a chunk breaks when pressed against the side.', tech='test-tender'),
     S('Cook', 'Drain in the colander. Leave to steam dry for 2 minutes.', dur=2,
       look='Steam has stopped rising and the outsides look floury and dry.', tech='drain-safely',
       note='Dry potatoes make fluffy mash. Wet ones make it gluey.'),
     S('Cook', 'Warm the milk in the microwave for 30 seconds.', dur=1, look='Warm, not boiling.',
       note='Cold milk cools the mash and makes it stiff.'),
     S('Mash', 'Put the potatoes back in the pan off the heat. Mash until no lumps are left.', 3,
       how='Press straight down with the masher, turning the pan as you go.', look='No lumps when you look closely.',
       tech='mash-potatoes'),
     S('Mash', 'Beat in the butter and warm milk with a wooden spoon.', 2,
       look='Smooth and soft, holding its shape on the spoon.', note='Never use a blender; it turns mash gluey.'),
     S('To serve', 'Season with {{ing:black-pepper-ground}}, then taste.', 1, tech='season-taste')],
    kit('board', 'peeler', 'pan', 'colander', 'jug', 'masher', 'spoon'), 28))
H(R('basic-roast-potatoes', 'Roast potatoes',
    [I('potato-large', 5, 'item', 'peeled and cut into 5 cm chunks'), I('vegetable-oil', 60, 'ml'), SALT],
    [S('Get ready', OVEN, 1, how=OVEN_HOW),
     S('Get ready', 'Peel {{ing:potato-large}}. Cut into chunks about 5 cm.', 10,
       look='Chunks of a similar size, about the size of an egg.', tech='peel-and-chop-roots'),
     S('Get ready', 'Put them in the saucepan. Cover with cold water and add {{ing:salt}}.', 2),
     S('Roast', 'Pour {{ing:vegetable-oil}} into the roasting tin. Heat in the oven for 10 minutes.', dur=10,
       look='The oil shimmers and ripples when you tilt the tin.', note='Hot oil is what makes them crisp.'),
     S('Roast', 'On a high heat, bring the potatoes to the boil. Simmer for 8 minutes.', dur=8,
       look='The edges are soft and starting to break up, the middles still firm.', tech='parboil', ww=True),
     S('Roast', 'Drain in the colander. Leave for 2 minutes, then shake to rough up the edges.', dur=2,
       look='Dry, fluffy, rough edges all over.', tech='drain-safely'),
     S('Roast', 'Carefully tip the potatoes into the hot oil. Turn to coat them.', 2,
       how='Take the tin out onto the hob with oven gloves. Lay the potatoes in away from you; they spit.',
       look='A loud sizzle as each one goes in.', tech='roast-potatoes'),
     S('Roast', 'Roast for 25 minutes.', dur=25, look='Golden underneath.'),
     S('Roast', 'Turn them over. Roast for 20 more minutes, until deep golden and crisp.', dur=20,
       look='Deep golden and crisp when tapped with a spoon. Pale means give them 10 minutes more.'),
     S('To serve', 'Sprinkle with a pinch of salt and serve hot.', 1)],
    kit('board', 'peeler', 'pan', 'tin', 'colander', 'gloves', 'spatula'), 65))
H(R('basic-jacket-potatoes', 'Jacket potatoes',
    [I('potato-large', 4, 'item', 'scrubbed'), I('olive-oil', 15, 'ml'), SALT],
    [S('Get ready', OVEN, 1, how=OVEN_HOW),
     S('Get ready', 'Scrub {{ing:potato-large}} under the tap. Dry them with a clean tea towel.', 3),
     S('Get ready', 'Prick each potato 4 times with a fork.', 1, note='This lets steam out, so they cannot burst.'),
     S('Get ready', 'Rub with {{ing:olive-oil}} and {{ing:salt}}.', 1, look='A thin shiny coat all over.'),
     S('Bake', 'Bake straight on the oven shelf for 60 minutes.', dur=60,
       look='Crisp, wrinkled skin. A knife slides into the middle with no resistance.', tech='bake-potato'),
     S('To serve', 'Cut a cross in the top and squeeze the sides to open it.', 1,
       how='Hold it in a tea towel; it is very hot.')],
    kit('fork', 'board', 'gloves'), 60))
H(R('basic-microwave-jacket-potato', 'Microwave jacket potato',
    [I('potato-large', 1, 'item', 'scrubbed'), SALT],
    [S('Get ready', 'Scrub {{ing:potato-large}} under the tap and dry it.', 2),
     S('Get ready', 'Prick it 6 times with a fork.', 1, note='Without holes it can burst in the microwave.'),
     S('Cook', 'Microwave on full power for 5 minutes.', dur=5, look='Hot and starting to soften.', tech='microwave-veg'),
     S('Cook', 'Turn it over. Microwave for 4 more minutes.', dur=4,
       how='Use oven gloves or a cloth. It is very hot.', look='A knife slides into the middle with no resistance.',
       tech='test-tender'),
     S('Cook', 'Leave it to stand for 2 minutes.', dur=2, look='Soft right through when squeezed in a cloth.'),
     S('To serve', 'Cut open and season with {{ing:salt}}.', 1)],
    kit('fork', 'plate', 'gloves'), 11, serves=1))
H(R('basic-oven-chips-homemade', 'Homemade oven chips',
    [I('potato-large', 4, 'item', 'cut into 1 cm chips'), I('vegetable-oil', 30, 'ml'), SALT],
    [S('Get ready', 'Heat the oven to 220C (200C fan).', 1, how=OVEN_HOW),
     S('Get ready', 'Cut {{ing:potato-large}} into 1 cm slices, then into 1 cm chips.', 8,
       look='Chips of the same thickness, so they crisp together.', tech='peel-and-chop-roots',
       note='Peeling is up to you. Skin-on chips are crunchier.'),
     S('Cook', 'Boil the chips in salted water for 4 minutes.', dur=4,
       look='Softened at the edges but still holding their shape.', tech='parboil'),
     S('Cook', 'Drain. Leave to steam dry for 3 minutes.', dur=3, look='Dry and slightly fluffy on the outside.',
       tech='drain-safely'),
     S('Cook', 'Toss with {{ing:vegetable-oil}} and {{ing:salt}} on the tray. Spread out in one layer.', 2,
       how='Leave gaps between them. Crowded chips go soggy.'),
     S('Bake', 'Bake for 15 minutes.', dur=15, look='Golden underneath.'),
     S('Bake', 'Turn them. Bake for 15 more minutes, until golden and crisp.', dur=15,
       look='Golden all over and crisp when you tap one.', tech='oven-chips')],
    kit('board', 'pan', 'colander', 'tin', 'spatula', 'gloves'), 40))
H(R('basic-potato-wedges', 'Potato wedges',
    [I('potato-large', 4, 'item', 'cut into 8 wedges each'), I('olive-oil', 30, 'ml'), SALT, PEPPER],
    [S('Get ready', OVEN, 1, how=OVEN_HOW),
     S('Get ready', 'Scrub {{ing:potato-large}}. Cut each in half lengthways, then each half into 4 wedges.', 6,
       look='Wedges about the same thickness.'),
     S('Get ready', 'Toss with {{ing:olive-oil}}, {{ing:salt}} and {{ing:black-pepper-ground}} in the tin.', 2,
       how='Lay them skin side down, with gaps between.'),
     S('Bake', 'Roast for 20 minutes.', dur=20, look='Golden underneath.'),
     S('Bake', 'Turn them. Roast for 15 more minutes, until golden and soft inside.', dur=15,
       look='Golden and crisp outside; a knife slides in with no resistance.', tech='test-tender')],
    kit('board', 'tin', 'spatula', 'gloves'), 35))
H(R('basic-crushed-new-potatoes', 'Crushed new potatoes',
    [I('new-potatoes', 750, 'g', 'washed'), SALT, I('olive-oil', 30, 'ml'), PEPPER],
    [S('Get ready', 'Wash {{ing:new-potatoes}}. Halve any big ones.', 4),
     S('Get ready', 'Put them in the saucepan. Cover with cold water and add {{ing:salt}}.', 2),
     S('Cook', 'On a high heat, bring to the boil. Simmer for 18 minutes, until very tender.', dur=18,
       look='A knife slides in with no resistance at all.', tech='test-tender'),
     S('Cook', 'Drain in the colander.', 1, tech='drain-safely'),
     S('To serve', 'Tip back in the pan. Crush each one lightly with a fork.', 2,
       look='Split and roughly broken, not smooth like mash.'),
     S('To serve', 'Stir in {{ing:olive-oil}} and {{ing:black-pepper-ground}}, then taste.', 1, tech='season-taste')],
    kit('pan', 'colander', 'fork'), 22))
H(R('basic-saute-potatoes', 'Sauté potatoes',
    [I('potato-large', 4, 'item', 'peeled and cut into 2 cm cubes'), SALT, I('vegetable-oil', 30, 'ml'), PEPPER],
    [S('Get ready', 'Peel {{ing:potato-large}}. Cut into 2 cm cubes.', 8, tech='peel-and-chop-roots',
       look='Cubes about the same size.'),
     S('Cook', 'Boil the cubes in salted water for 6 minutes.', dur=6,
       look='Tender at the edges, still firm in the middle.', tech='parboil'),
     S('Cook', 'Drain. Leave to steam dry for 3 minutes.', dur=3, look='Dry on the outside.', tech='drain-safely'),
     S('Cook', 'On a medium-high heat, warm {{ing:vegetable-oil}} in the frying pan for 1 minute.', dur=1,
       look='The oil shimmers.'),
     S('Cook', 'Add the potatoes in one layer. Fry for 12 minutes, turning every few minutes.', dur=12,
       how='Leave them alone for the first 3 minutes so they brown.',
       look='Golden and crisp on most sides, soft inside.'),
     S('To serve', 'Season with {{ing:salt}} and {{ing:black-pepper-ground}}, then taste.', 1, tech='season-taste')],
    kit('board', 'peeler', 'pan', 'colander', 'frying', 'spatula'), 25))
H(R('basic-frozen-oven-chips', 'Oven chips from frozen',
    [I('oven-chips', 600, 'g', 'from frozen')],
    [S('Get ready', 'Heat the oven to 200C (180C fan), or as the packet says.', 1, how=OVEN_HOW),
     S('Get ready', 'Spread {{ing:oven-chips}} on the baking tray in one layer.', 1,
       how='Leave gaps. Crowded chips steam and stay soft.'),
     S('Bake', 'Bake on the middle shelf for 12 minutes.', dur=12, look='Starting to turn golden.', tech='oven-chips'),
     S('Bake', 'Turn them with a spatula. Bake for 10 more minutes.', dur=10,
       look='Golden, crisp and piping hot all the way through.')],
    kit('tin', 'spatula', 'gloves'), 22))
H(R('basic-frozen-potato-wedges', 'Potato wedges from frozen',
    [I('potato-wedges', 600, 'g', 'from frozen')],
    [S('Get ready', 'Heat the oven to 200C (180C fan), or as the packet says.', 1, how=OVEN_HOW),
     S('Get ready', 'Spread {{ing:potato-wedges}} on the baking tray in one layer.', 1),
     S('Bake', 'Bake on the middle shelf for 12 minutes.', dur=12, look='Starting to turn golden.', tech='oven-chips'),
     S('Bake', 'Turn them. Bake for 12 more minutes.', dur=12, look='Golden, crisp and piping hot all the way through.')],
    kit('tin', 'spatula', 'gloves'), 24))
H(R('basic-sweet-potato-wedges', 'Sweet potato wedges',
    [I('sweet-potato', 4, 'item', 'cut into wedges'), I('olive-oil', 30, 'ml'), SALT, PEPPER],
    [S('Get ready', OVEN, 1, how=OVEN_HOW),
     S('Get ready', 'Scrub {{ing:sweet-potato}}. Cut each lengthways into 6 wedges.', 5, look='Wedges about the same thickness.'),
     S('Get ready', 'Toss with {{ing:olive-oil}}, {{ing:salt}} and {{ing:black-pepper-ground}} in the tin.', 2,
       how='Spread out with gaps, skin side down.'),
     S('Bake', 'Roast for 15 minutes.', dur=15, look='Browning underneath.'),
     S('Bake', 'Turn them. Roast for 15 more minutes, until soft and caramelised.', dur=15,
       look='Soft inside and dark golden at the edges. They do not go as crisp as potatoes.', tech='test-tender')],
    kit('board', 'tin', 'spatula', 'gloves'), 30))
H(R('basic-baked-sweet-potatoes', 'Baked sweet potatoes',
    [I('sweet-potato', 4, 'item', 'scrubbed'), SALT],
    [S('Get ready', OVEN, 1, how=OVEN_HOW),
     S('Get ready', 'Scrub {{ing:sweet-potato}}. Prick each one 4 times with a fork.', 2),
     S('Get ready', 'Put them on a baking tray lined with foil.', 1, note='They leak sticky juice as they bake.'),
     S('Bake', 'Bake for 45 minutes, until completely soft.', dur=45,
       look='Soft when squeezed in a cloth, a knife slides in with no resistance.', tech='bake-potato'),
     S('To serve', 'Split open and season with {{ing:salt}}.', 1)],
    kit('fork', 'tin', 'gloves'), 45))

# Rice, grains, pasta, noodles
H(R('basic-boiled-basmati-rice', 'Boiled basmati rice',
    [I('rice-basmati-dry', 300, 'g', 'rinsed'), SALT],
    [S('Get ready', 'Rinse {{ing:rice-basmati-dry}} in a sieve under the cold tap.', 2,
       look='The water running through is nearly clear, not milky.', note='Rinsing washes off starch that makes rice sticky.'),
     S('Get ready', 'Fill the saucepan two-thirds with boiling water from the kettle. Add {{ing:salt}}.', 2),
     S('Cook', 'On a high heat, bring back to a rolling boil, about 2 minutes.', dur=2,
       look='Big bubbles across the whole surface.', tech='boil-water'),
     S('Cook', 'Add the rice and stir once. Boil for 10 minutes.', dur=10,
       how='Stir once so it does not stick to the bottom, then leave it.',
       look='Bite a grain: soft all the way through, with no hard white centre.'),
     S('Cook', 'Drain in the sieve. Leave it for 2 minutes.', dur=2, look='Steam rising and no water dripping.',
       tech='drain-safely'),
     S('To serve', 'Tip into a dish and fluff with a fork.', 1, look='Separate, fluffy grains.')],
    kit('sieve', 'kettle', 'pan', 'fork'), 15))
H(R('basic-basmati-rice-absorption', 'Fluffy basmati rice (lid on)',
    [I('rice-basmati-dry', 300, 'g', 'rinsed'), I('water', 450, 'ml', 'cold'), SALT],
    [S('Get ready', 'Rinse {{ing:rice-basmati-dry}} in a sieve under the cold tap.', 2,
       look='The water running through is nearly clear.'),
     S('Get ready', 'Put the rice in the saucepan with {{ing:water}} and {{ing:salt}}.', 1,
       note='The water is one and a half times the rice. It all soaks in, so measure it.'),
     S('Cook', 'On a high heat, bring to the boil, about 3 minutes.', dur=3,
       look='Bubbling across the surface.', tech='cook-rice'),
     S('Cook', 'Put the lid on. Turn to the lowest heat. Cook for 10 minutes.', dur=10,
       look='Do not lift the lid. The steam inside is doing the cooking.'),
     S('Cook', 'Take off the heat. Leave covered for 5 minutes.', dur=5,
       look='Little holes in the surface and no water at the bottom.'),
     S('To serve', 'Fluff with a fork.', 1, look='Tender, separate grains.',
       note='Still hard: add 2 tablespoons of boiling water, cover and leave 3 minutes more.')],
    kit('sieve', 'jug', 'pan', 'fork'), 18))
H(R('basic-brown-rice', 'Boiled brown rice',
    [I('rice-brown-dry', 300, 'g', 'rinsed'), SALT],
    [S('Get ready', 'Rinse {{ing:rice-brown-dry}} in a sieve under the cold tap.', 2),
     S('Get ready', 'Fill the saucepan two-thirds with boiling water from the kettle. Add {{ing:salt}}.', 2),
     S('Cook', 'On a high heat, bring back to the boil, about 2 minutes.', dur=2, look='Big rolling bubbles.', tech='boil-water'),
     S('Cook', 'Add the rice. Simmer for 25 minutes, until tender.', dur=25,
       look='Bite a grain: tender, with a slight chew. Brown rice never goes as soft as white.'),
     S('Cook', 'Drain in the sieve. Leave for 2 minutes.', dur=2, look='No water dripping.', tech='drain-safely'),
     S('To serve', 'Fluff with a fork.', 1)],
    kit('sieve', 'kettle', 'pan', 'fork'), 30))
H(R('basic-jasmine-rice', 'Jasmine rice',
    [I('rice-jasmine-dry', 300, 'g', 'rinsed'), I('water', 400, 'ml', 'cold')],
    [S('Get ready', 'Rinse {{ing:rice-jasmine-dry}} in a sieve until the water runs nearly clear.', 2),
     S('Get ready', 'Put the rice in the saucepan with {{ing:water}}.', 1),
     S('Cook', 'On a high heat, bring to the boil, about 3 minutes.', dur=3, look='Bubbling across the surface.', tech='cook-rice'),
     S('Cook', 'Put the lid on. Turn to the lowest heat. Cook for 10 minutes.', dur=10,
       look='Keep the lid on the whole time.'),
     S('Cook', 'Take off the heat. Leave covered for 10 minutes.', dur=10,
       look='Soft, slightly sticky grains and no water left.'),
     S('To serve', 'Fluff gently with a fork.', 1)],
    kit('sieve', 'jug', 'pan', 'fork'), 23))
H(R('basic-microwave-rice', 'Microwave rice pouch',
    [I('microwave-rice-pouch', 2, 'item')],
    [S('Get ready', 'Squeeze each pouch of {{ing:microwave-rice-pouch}} to break up the rice.', 1),
     S('Get ready', 'Tear a 2 cm opening at the top of each pouch.', 1, note='This lets the steam out.'),
     S('Cook', 'Microwave both pouches side by side for 3 minutes.', dur=3,
       look='Steaming hot all through. Cook one at a time if your microwave is small: 2 minutes each.'),
     S('To serve', 'Hold the top corners and tip into a bowl.', 1, how='The steam is very hot. Open it away from you.')],
    kit('bowl', 'gloves'), 3))
H(R('basic-couscous', 'Couscous',
    [I('couscous-dry', 250, 'g'), I('stock-vegetable', 250, 'ml', 'boiling'), I('olive-oil', 15, 'ml'), PEPPER],
    [S('Get ready', 'Boil the kettle and make up {{ing:stock-vegetable}} in a jug.', 2),
     S('Get ready', 'Put {{ing:couscous-dry}} in a heatproof bowl.', 1),
     S('Cook', 'Pour the boiling stock over. Cover with a plate and leave for 5 minutes.', dur=5,
       look='All the stock soaked in and the grains swollen.', tech='cook-couscous'),
     S('To serve', 'Fluff with a fork. Stir in {{ing:olive-oil}} and {{ing:black-pepper-ground}}.', 2,
       look='Light, separate grains with no clumps.')],
    kit('kettle', 'jug', 'bowl', 'plate', 'fork'), 6))
H(R('basic-bulgur-wheat', 'Bulgur wheat',
    [I('bulgur', 200, 'g', 'rinsed'), SALT],
    [S('Get ready', 'Rinse {{ing:bulgur}} in a sieve.', 1),
     S('Get ready', 'Fill the saucepan two-thirds with boiling water. Add {{ing:salt}}.', 2),
     S('Cook', 'On a medium heat, simmer the bulgur for 12 minutes.', dur=12,
       look='Tender with a slight chew, no hard centre.', tech='cook-grains'),
     S('Cook', 'Drain well in the sieve.', 1, tech='drain-safely'),
     S('To serve', 'Fluff with a fork.', 1)],
    kit('sieve', 'kettle', 'pan', 'fork'), 14))
H(R('basic-quinoa', 'Quinoa',
    [I('quinoa-dry', 200, 'g', 'rinsed'), SALT],
    [S('Get ready', 'Rinse {{ing:quinoa-dry}} well in a sieve under the cold tap.', 2,
       note='Rinsing takes off a bitter coating.'),
     S('Get ready', 'Fill the saucepan two-thirds with boiling water. Add {{ing:salt}}.', 2),
     S('Cook', 'On a medium heat, simmer the quinoa for 15 minutes.', dur=15,
       look='Each grain shows a little curly white tail and is tender to bite.', tech='cook-grains'),
     S('Cook', 'Drain well in the sieve.', 1, tech='drain-safely'),
     S('To serve', 'Fluff with a fork.', 1)],
    kit('sieve', 'kettle', 'pan', 'fork'), 17))
H(R('basic-pearl-barley', 'Pearl barley',
    [I('pearl-barley', 200, 'g', 'rinsed'), SALT],
    [S('Get ready', 'Rinse {{ing:pearl-barley}} in a sieve.', 1),
     S('Get ready', 'Fill the saucepan two-thirds with boiling water. Add {{ing:salt}}.', 2),
     S('Cook', 'On a medium heat, simmer the barley for 30 minutes.', dur=30,
       look='Plump and tender with a pleasant chew.', tech='cook-grains'),
     S('Cook', 'Drain well in the sieve.', 1, tech='drain-safely')],
    kit('sieve', 'kettle', 'pan'), 32))
H(R('basic-soft-polenta', 'Soft polenta',
    [I('stock-vegetable', 750, 'ml'), I('polenta-dry', 150, 'g'), I('butter-block', 25, 'g'), I('parmesan', 30, 'g', 'finely grated')],
    [S('Get ready', 'Make up {{ing:stock-vegetable}}. Weigh {{ing:polenta-dry}} into a jug.', 2),
     S('Get ready', 'Grate {{ing:parmesan}}.', 2),
     S('Cook', 'On a high heat, bring the stock to the boil in the saucepan, about 4 minutes.', dur=4,
       look='Bubbling hard.', tech='boil-water'),
     S('Cook', 'Pour the polenta in slowly, whisking all the time.', 1,
       how='A thin steady stream stops lumps forming.', note='It spits as it thickens. Stand back a little.'),
     S('Cook', 'On a low heat, cook for 5 minutes, stirring often, until thick.', dur=5,
       look='Thick, smooth and pulling away from the sides, like soft mash.'),
     S('To serve', 'Stir in {{ing:butter-block}} and the cheese, then taste.', 1, tech='season-taste')],
    kit('jug', 'pan', 'spoon'), 10))
H(R('basic-spaghetti', 'Boiled spaghetti',
    [I('spaghetti-dry', 400, 'g'), SALT],
    [S('Get ready', 'Fill the large saucepan two-thirds with boiling water from the kettle.', 2),
     S('Cook', 'On a high heat, bring back to a rolling boil. Add {{ing:salt}}, about 2 minutes.', dur=2,
       look='Big rolling bubbles.', tech='boil-water'),
     S('Cook', 'Add {{ing:spaghetti-dry}}. Push it under as it softens.', 1,
       how='Hold it upright in the water; after a minute it bends and you can push it all under.'),
     S('Cook', 'Boil for 10 minutes, stirring now and then.', dur=10,
       look='Bite a strand: soft with a slight firmness in the middle. Check the packet time too.', tech='cook-pasta'),
     S('Cook', 'Scoop out a mugful of the water. Drain the rest.', 1, tech='drain-safely',
       note='The starchy water loosens a sauce later.')],
    kit('kettle', 'pan', 'colander', 'spoon'), 14))
H(R('basic-penne', 'Boiled penne',
    [I('penne-dry', 400, 'g'), SALT],
    [S('Get ready', 'Fill the large saucepan two-thirds with boiling water from the kettle.', 2),
     S('Cook', 'On a high heat, bring back to a rolling boil. Add {{ing:salt}}, about 2 minutes.', dur=2,
       look='Big rolling bubbles.', tech='boil-water'),
     S('Cook', 'Add {{ing:penne-dry}} and stir. Boil for 11 minutes, stirring now and then.', dur=11,
       look='Bite a piece: soft with a slight firmness in the middle. Check the packet time too.', tech='cook-pasta'),
     S('Cook', 'Scoop out a mugful of the water. Drain the rest.', 1, tech='drain-safely')],
    kit('kettle', 'pan', 'colander', 'spoon'), 14))
H(R('basic-egg-noodles', 'Egg noodles',
    [I('egg-noodles-dry', 250, 'g')],
    [S('Get ready', 'Fill the saucepan with boiling water from the kettle.', 2),
     S('Cook', 'On a high heat, bring back to the boil, about 2 minutes.', dur=2, look='Rolling bubbles.', tech='boil-water'),
     S('Cook', 'Add {{ing:egg-noodles-dry}}. Cook for 4 minutes, loosening with a fork.', dur=4,
       look='Soft but with a little bite, each strand separate.', tech='cook-noodles'),
     S('Cook', 'Drain in the colander.', 1, tech='drain-safely')],
    kit('kettle', 'pan', 'colander', 'fork'), 7))
H(R('basic-rice-noodles', 'Rice noodles',
    [I('rice-noodles-dry', 200, 'g')],
    [S('Get ready', 'Boil the kettle. Put {{ing:rice-noodles-dry}} in a large heatproof bowl.', 2),
     S('Cook', 'Cover with boiling water. Leave for 5 minutes, stirring once.', dur=5,
       look='Soft and white all through, no hard core.', tech='cook-noodles'),
     S('Cook', 'Drain. Rinse under the cold tap.', 1, note='Rinsing stops them sticking together.')],
    kit('kettle', 'bowl', 'colander', 'fork'), 6))
H(R('basic-cauliflower-rice', 'Cauliflower rice from frozen',
    [I('cauliflower-rice', 400, 'g'), I('olive-oil', 15, 'ml'), SALT, PEPPER],
    [S('Get ready', 'Put {{ing:cauliflower-rice}} out by the hob.', 1),
     S('Cook', 'On a medium-high heat, warm {{ing:olive-oil}} in the frying pan for 1 minute.', dur=1, look='The oil shimmers.'),
     S('Cook', 'Add the cauliflower rice. Fry for 6 minutes, stirring often.', dur=6,
       look='Hot through, the water cooked off, a few golden bits.'),
     SEASON()],
    kit('frying', 'spoon'), 7))

# Pulses and tins
H(R('basic-green-lentils', 'Green lentils',
    [I('lentils-green-dry', 200, 'g', 'rinsed'), SALT],
    [S('Get ready', 'Rinse {{ing:lentils-green-dry}} in a sieve. Pick out any little stones.', 2),
     S('Get ready', 'Put them in the saucepan and cover with plenty of cold water.', 1,
       note='No salt yet. It can keep them hard.'),
     S('Cook', 'On a high heat, bring to the boil. Simmer for 25 minutes, until tender.', dur=25,
       look='Tender all the way through but still holding their shape.', tech='cook-lentils'),
     S('Cook', 'Drain. Stir in {{ing:salt}}.', 1, tech='drain-safely')],
    kit('sieve', 'pan', 'colander'), 28))
H(R('basic-baked-beans', 'Warm baked beans',
    [I('baked-beans', 2, 'item')],
    [S('Get ready', 'Open {{ing:baked-beans}} and tip into the small saucepan.', 1),
     S('Cook', 'On a medium-low heat, warm for 5 minutes, stirring often.', dur=5,
       look='Bubbling gently and hot all through. Stir the bottom so they do not catch.')],
    ['a small saucepan', 'a tin opener', KIT['spoon']], 5))
H(R('basic-warm-chickpeas', 'Warm chickpeas',
    [I('chickpeas-tinned', 1, 'item', 'drained and rinsed'), I('olive-oil', 15, 'ml'), SALT],
    [S('Get ready', 'Drain {{ing:chickpeas-tinned}} in a sieve and rinse them.', 1),
     S('Cook', 'On a medium heat, warm {{ing:olive-oil}} in the frying pan for 1 minute.', dur=1, look='The oil shimmers.'),
     S('Cook', 'Add the chickpeas. Fry for 6 minutes, shaking the pan now and then.', dur=6,
       look='Hot through with golden, slightly crisp skins.'),
     S('To serve', 'Season with {{ing:salt}}.', 1)],
    ['a tin opener', KIT['sieve'], KIT['frying']], 7))

# Eggs (breakfast)
EGG_KIT = ['a small saucepan', KIT['slotted'], KIT['kettle']]
for slug, name, mins, look in [
    ('basic-soft-boiled-eggs', 'Soft-boiled eggs', 6, 'White set, yolk runny. Tap the top and peel it off to dip in.'),
    ('basic-jammy-eggs', 'Jammy boiled eggs', 8, 'White firm, yolk set at the edge and soft and sticky in the middle.'),
    ('basic-hard-boiled-eggs', 'Hard-boiled eggs', 10, 'White and yolk firm all through, yolk pale yellow. A grey ring means overcooked.')]:
    H(R(slug, name, [I('egg-medium', 4, 'item', 'at room temperature')],
        [S('Get ready', 'Take {{ing:egg-medium}} out of the fridge 10 minutes before.', 1,
           note='Cold eggs crack when they hit hot water.'),
         S('Get ready', 'Half-fill the small saucepan with boiling water from the kettle.', 1),
         S('Cook', 'On a medium heat, bring to a gentle boil, about 2 minutes.', dur=2,
           look='Steady bubbles, not a fierce rolling boil.', tech='boil-water'),
         S('Cook', f'Lower in the eggs on a spoon. Boil for {mins} minutes.', dur=mins,
           how='Lower each one gently so it does not crack on the bottom.', look=look, tech='boil-egg'),
         S('Cook', 'Lift out and cool under the cold tap for 1 minute.', dur=1,
           look='Cool enough to hold.', note='This stops them cooking further.')],
        EGG_KIT, mins + 3, serves=2, slot='breakfast', side=False))
H(R('basic-poached-eggs', 'Poached eggs',
    [I('egg-large', 4, 'item', 'as fresh as you have'), I('white-wine-vinegar', 15, 'ml')],
    [S('Get ready', 'Half-fill the saucepan with boiling water from the kettle. Add {{ing:white-wine-vinegar}}.', 1,
       note='Vinegar helps the white set.'),
     S('Get ready', 'Crack one of {{ing:egg-large}} into a cup.', 1),
     S('Cook', 'On a medium heat, bring to a gentle simmer, about 2 minutes.', dur=2,
       look='Small bubbles rising, not a rolling boil.', tech='simmer'),
     S('Cook', 'Stir the water to make a gentle whirl. Tip the egg into the middle.', 1, tech='poach-egg'),
     S('Cook', 'Poach for 3 minutes.', dur=3, look='White set and opaque, yolk soft and wobbly when pressed.'),
     S('Cook', 'Lift out with the slotted spoon onto kitchen paper.', 1,
       note='Do the others the same way, one or two at a time.')],
    ['a deep saucepan', KIT['slotted'], 'a cup', KIT['kettle'], 'kitchen paper'], 12, serves=2, slot='breakfast', side=False))
H(R('basic-scrambled-eggs', 'Scrambled eggs',
    [I('egg-medium', 4, 'item'), I('butter-block', 15, 'g'), SALT, PEPPER],
    [S('Get ready', 'Crack {{ing:egg-medium}} into a bowl. Beat with a fork.', 1,
       look='One even yellow colour, no streaks of white.', tech='scramble-eggs'),
     S('Cook', 'On a low heat, melt {{ing:butter-block}} in the non-stick pan for 1 minute.', dur=1, look='Melted, not browning.'),
     S('Cook', 'Pour in the eggs. Leave for 20 seconds, then stir slowly for 3 minutes.', dur=3,
       how='Push the spatula from the edges to the middle in slow sweeps.',
       look='Soft, creamy folds that still look a little wet. They finish cooking on the plate.'),
     S('To serve', 'Season with {{ing:salt}} and {{ing:black-pepper-ground}}.', 1)],
    ['a bowl', KIT['fork'], KIT['nonstick'], KIT['spoon']], 5, serves=2, slot='breakfast', side=False))
H(R('basic-fried-eggs', 'Fried eggs',
    [I('egg-medium', 4, 'item'), I('vegetable-oil', 15, 'ml')],
    [S('Get ready', 'Put {{ing:egg-medium}} and a cup by the hob.', 1),
     S('Cook', 'On a medium heat, warm {{ing:vegetable-oil}} in the non-stick pan for 1 minute.', dur=1, look='The oil shimmers.'),
     S('Cook', 'Crack each egg into the cup, then slide it into the pan.', 1, tech='fry-egg',
       note='Using a cup means you can fish out any bits of shell first.'),
     S('Cook', 'Fry for 3 minutes without moving them.', dur=3,
       look='White set right up to the yolk, edges lightly golden. Black frilly edges mean too hot.'),
     S('To serve', 'Lift out with a spatula.', 1)],
    [KIT['nonstick'], 'a cup', KIT['spatula']], 4, serves=2, slot='breakfast', side=False))
H(R('basic-plain-omelette', 'Plain omelette',
    [I('egg-medium', 3, 'item'), I('butter-block', 10, 'g'), SALT],
    [S('Get ready', 'Beat {{ing:egg-medium}} with {{ing:salt}} in a bowl.', 1, look='One even yellow colour.'),
     S('Cook', 'On a medium heat, melt {{ing:butter-block}} in the non-stick pan for 1 minute.', dur=1,
       look='Foaming, not browning.'),
     S('Cook', 'Pour in the eggs and tilt the pan to cover the base.', 1, tech='make-omelette'),
     S('Cook', 'Cook for 2 minutes, pushing set edges to the middle.', dur=2,
       how='Tilt the pan so the runny egg flows into the gaps.', look='Mostly set, still a little soft on top.'),
     S('To serve', 'Fold in half with the spatula and slide onto a plate.', 1)],
    ['a bowl', KIT['fork'], KIT['nonstick'], KIT['spatula']], 4, serves=1, slot='breakfast', side=False))
H(R('basic-toast', 'Buttered toast',
    [I('bread-slice-medium', 4, 'item'), I('butter-block', 20, 'g')],
    [S('Get ready', 'Take {{ing:butter-block}} out of the fridge so it softens.', 1),
     S('Cook', 'Toast {{ing:bread-slice-medium}} in the toaster for 2 minutes.', dur=2,
       look='Golden brown and crisp. Under a grill, turn after 1 to 2 minutes and watch closely.', tech='grill-safely'),
     S('To serve', 'Spread with the butter while hot.', 1)],
    ['a toaster or grill', 'a knife'], 2, serves=2, slot='breakfast', side=False))

# Simple proteins
H(R('basic-pan-fried-chicken-breasts', 'Pan-fried chicken breasts',
    [I('chicken-breast-skinless', 4, 'item'), I('olive-oil', 15, 'ml'), SALT, PEPPER],
    [S('Get ready', 'Lay {{ing:chicken-breast-skinless}} between baking paper. Bash the thick ends flat with a rolling pin.', 3,
       look='Even thickness all over, about 2 cm.', note='Wash your hands after touching raw chicken.', tech='pan-fry-chicken'),
     S('Get ready', 'Season both sides with {{ing:salt}} and {{ing:black-pepper-ground}}.', 1),
     S('Cook', 'On a medium-high heat, warm {{ing:olive-oil}} in the frying pan for 1 minute.', dur=1, look='The oil shimmers.'),
     S('Cook', 'Lay in the chicken, away from you. Fry for 6 minutes without moving it.', dur=6,
       look='Golden brown underneath when you lift a corner.'),
     S('Cook', 'Turn it. Fry for 5 minutes more.', dur=5,
       look='Golden on both sides. Cut into the thickest part: white all through, clear juices.', tech='check-chicken'),
     S('To serve', 'Rest on a plate for 3 minutes before slicing.', dur=3, look='Juices settle back in rather than running out.',
       tech='rest-meat')],
    ['baking paper', 'a rolling pin', KIT['frying'], KIT['spatula'], KIT['thermo']], 15, side=False, tier='everyday'))
H(R('basic-roast-chicken-thighs', 'Roast chicken thighs',
    [I('chicken-thigh-bone-in', 8, 'item'), I('olive-oil', 15, 'ml'), SALT, PEPPER],
    [S('Get ready', OVEN, 1, how=OVEN_HOW),
     S('Get ready', 'Rub {{ing:chicken-thigh-bone-in}} with {{ing:olive-oil}}, {{ing:salt}} and {{ing:black-pepper-ground}}.', 2,
       note='Wash your hands after touching raw chicken.'),
     S('Get ready', 'Lay them skin side up in the tin, with gaps between.', 1),
     S('Roast', 'Roast for 40 minutes, until the skin is crisp.', dur=40,
       look='Deep golden, crisp skin. The thickest part reads 75C, juices clear, no pink at the bone.', tech='check-chicken'),
     S('To serve', 'Rest for 5 minutes.', dur=5, look='Still sizzling gently, juices settled.', tech='rest-meat')],
    [KIT['tin'], KIT['gloves'], KIT['thermo']], 45, side=False))
H(R('basic-roast-chicken-drumsticks', 'Roast chicken drumsticks',
    [I('chicken-drumstick', 8, 'item'), I('olive-oil', 15, 'ml'), SALT, PEPPER],
    [S('Get ready', OVEN, 1, how=OVEN_HOW),
     S('Get ready', 'Rub {{ing:chicken-drumstick}} with {{ing:olive-oil}}, {{ing:salt}} and {{ing:black-pepper-ground}}.', 2,
       note='Wash your hands after touching raw chicken.'),
     S('Roast', 'Roast in the tin for 20 minutes.', dur=20, look='Starting to brown.'),
     S('Roast', 'Turn them. Roast for 20 more minutes.', dur=20,
       look='Golden all over. The thickest part reads 75C, juices clear, no pink at the bone.', tech='check-chicken')],
    [KIT['tin'], KIT['gloves'], KIT['spatula'], KIT['thermo']], 40, side=False))
H(R('basic-baked-salmon', 'Baked salmon fillets',
    [I('salmon-fillet', 4, 'item'), I('olive-oil', 15, 'ml'), I('lemon', 1, 'item', 'cut into wedges'), SALT, PEPPER],
    [S('Get ready', OVEN, 1, how=OVEN_HOW),
     S('Get ready', 'Line the tray with foil. Lay {{ing:salmon-fillet}} on it, skin side down.', 1),
     S('Get ready', 'Brush with {{ing:olive-oil}}. Season with {{ing:salt}} and {{ing:black-pepper-ground}}.', 1),
     S('Bake', 'Bake for 12 minutes.', dur=12,
       look='Pale pink and opaque all through; it flakes when pressed with a fork. Deep orange in the middle means not yet.',
       tech='check-fish'),
     S('To serve', 'Serve with {{ing:lemon}} wedges.', 1)],
    [KIT['tin'], 'foil', 'a pastry brush or spoon', KIT['gloves'], KIT['fork']], 12, side=False, tier='everyday'))
H(R('basic-pan-fried-salmon', 'Pan-fried salmon',
    [I('salmon-fillet', 4, 'item'), I('vegetable-oil', 15, 'ml'), SALT],
    [S('Get ready', 'Pat {{ing:salmon-fillet}} dry with kitchen paper. Season with {{ing:salt}}.', 1,
       note='Dry skin goes crisp; wet skin sticks.'),
     S('Cook', 'On a medium-high heat, warm {{ing:vegetable-oil}} in the non-stick pan for 1 minute.', dur=1, look='The oil shimmers.'),
     S('Cook', 'Lay in the salmon skin side down. Fry for 5 minutes.', dur=5,
       how='Press each fillet flat with the spatula for 10 seconds so the skin does not curl.',
       look='Skin crisp and golden; the colour change has crept two-thirds up the side.', tech='pan-fry-fish'),
     S('Cook', 'Turn over. Fry for 2 more minutes.', dur=2,
       look='Opaque and pale pink all through, flaking when pressed.', tech='check-fish')],
    ['kitchen paper', KIT['nonstick'], KIT['spatula']], 8, side=False, tier='everyday'))
H(R('basic-baked-cod', 'Baked cod',
    [I('cod-fillet', 4, 'item'), I('butter-block', 20, 'g'), I('lemon', 1, 'item', 'halved'), SALT, PEPPER],
    [S('Get ready', OVEN, 1, how=OVEN_HOW),
     S('Get ready', 'Lay {{ing:cod-fillet}} in a baking dish. Dot with {{ing:butter-block}}.', 1),
     S('Get ready', 'Squeeze over {{ing:lemon}}. Season with {{ing:salt}} and {{ing:black-pepper-ground}}.', 1),
     S('Bake', 'Bake for 12 minutes.', dur=12,
       look='White and opaque all through; it flakes into big pieces when pressed. Glassy in the middle means not yet.',
       tech='check-fish')],
    ['a baking dish', KIT['gloves'], KIT['fork']], 12, side=False, tier='everyday'))
H(R('basic-oven-sausages', 'Oven-cooked sausages',
    [I('sausage-pork', 8, 'item')],
    [S('Get ready', OVEN, 1, how=OVEN_HOW),
     S('Get ready', 'Lay {{ing:sausage-pork}} in the tin with gaps between.', 1),
     S('Roast', 'Roast for 15 minutes.', dur=15, look='Browning underneath.'),
     S('Roast', 'Turn them with tongs. Roast for 15 more minutes.', dur=15,
       look='Brown and sticky all over and firm. Cut one: no pink inside, juices clear, 70C in the middle.')],
    [KIT['tin'], 'tongs', KIT['gloves'], KIT['thermo']], 30, side=False))
H(R('basic-grilled-bacon', 'Grilled bacon',
    [I('bacon-rasher-back', 8, 'item')],
    [S('Get ready', 'Heat the grill on high for 5 minutes.', 1, tech='grill-safely'),
     S('Get ready', 'Lay {{ing:bacon-rasher-back}} on a foil-lined grill pan.', 1),
     S('Cook', 'Grill for 3 minutes.', dur=3, look='Fat turning golden and sizzling.'),
     S('Cook', 'Turn with tongs. Grill for 3 more minutes.', dur=3,
       look='Golden at the edges, no raw pink fat. Crisp it longer if you like it crunchy.')],
    ['a grill pan', 'foil', 'tongs', KIT['gloves']], 6, side=False, slot='breakfast'))
H(R('basic-pan-fried-pork-chops', 'Pan-fried pork chops',
    [I('pork-chops', 4, 'item'), I('vegetable-oil', 15, 'ml'), SALT, PEPPER],
    [S('Get ready', 'Snip the fat edge of {{ing:pork-chops}} every 3 cm with scissors.', 1,
       note='This stops them curling up in the pan.'),
     S('Get ready', 'Season with {{ing:salt}} and {{ing:black-pepper-ground}}.', 1),
     S('Cook', 'On a medium-high heat, warm {{ing:vegetable-oil}} in the frying pan for 1 minute.', dur=1, look='The oil shimmers.'),
     S('Cook', 'Fry the chops for 4 minutes.', dur=4, look='Golden brown underneath.'),
     S('Cook', 'Turn. Fry for 4 more minutes.', dur=4,
       look='Golden both sides. Cut beside the bone: no pink juices, 70C in the middle.'),
     S('To serve', 'Rest on a plate for 3 minutes.', dur=3, look='Juices settled.', tech='rest-meat')],
    ['kitchen scissors', KIT['frying'], 'tongs', KIT['thermo']], 12, side=False, tier='everyday'))
H(R('basic-pan-fried-steak', 'Pan-fried steak',
    [I('beef-sirloin', 2, 'item', 'out of the fridge for 20 minutes'), I('vegetable-oil', 15, 'ml'), SALT, PEPPER],
    [S('Get ready', 'Take {{ing:beef-sirloin}} out of the fridge 20 minutes before cooking.', 1,
       note='A cold steak cooks unevenly.'),
     S('Get ready', 'Pat dry. Season well with {{ing:salt}} and {{ing:black-pepper-ground}}.', 1),
     S('Cook', 'On a high heat, warm {{ing:vegetable-oil}} in the heavy pan for 2 minutes.', dur=2,
       look='Very hot, the oil starting to smoke.', tech='cook-steak'),
     S('Cook', 'Lay in the steaks, away from you. Fry for 4 minutes, turning every minute.', dur=4,
       how='Turning often gives an even colour. 4 minutes is medium-rare for a 2 cm steak; add 2 for medium.',
       look='Deep brown crust. Medium-rare springs back a little when pressed; soft and squashy is still rare.'),
     S('To serve', 'Rest on a plate for 5 minutes.', dur=5, look='Juices settle; slicing too soon floods the plate.',
       tech='rest-meat')],
    ['kitchen paper', 'a heavy frying pan', 'tongs'], 11, serves=2, side=False, tier='special'))
H(R('basic-browned-mince', 'Browned beef mince',
    [I('beef-mince-5-fat', 500, 'g'), I('onion-medium', 1, 'item', 'finely chopped'), I('vegetable-oil', 15, 'ml'), SALT, PEPPER],
    [S('Get ready', 'Peel and finely chop {{ing:onion-medium}}.', 4, tech='dice-onion'),
     S('Cook', 'On a medium heat, cook the onion in {{ing:vegetable-oil}} for 8 minutes, until soft.', dur=8,
       look='Soft and see-through.', tech='sweat-onions'),
     S('Cook', 'Turn up to medium-high. Add {{ing:beef-mince-5-fat}}. Fry for 8 minutes.', dur=8,
       how='Leave it for 2 minutes first to brown, then break it up with the spoon.',
       look='Brown all over in small crumbly pieces, no pink left.', tech='brown-mince'),
     S('To serve', 'Season with {{ing:salt}} and {{ing:black-pepper-ground}}.', 1,
       note='This is the start of bolognese, chilli and cottage pie.')],
    [KIT['board'], KIT['frying'], KIT['spoon']], 16, side=False))
H(R('basic-pan-fried-tofu', 'Crispy pan-fried tofu',
    [I('tofu-firm', 400, 'g', 'pressed and cubed'), I('cornflour', 15, 'g'), I('vegetable-oil', 30, 'ml'), SALT],
    [S('Get ready', 'Wrap {{ing:tofu-firm}} in a tea towel. Press under a heavy pan for 10 minutes.', 2,
       note='Pressing squeezes out water so it crisps.'),
     S('Get ready', 'Cut into 2 cm cubes. Toss with {{ing:cornflour}} and {{ing:salt}}.', 3, look='A thin dusty coat on every side.'),
     S('Cook', 'On a medium-high heat, warm {{ing:vegetable-oil}} in the non-stick pan for 1 minute.', dur=1, look='The oil shimmers.'),
     S('Cook', 'Fry the tofu for 8 minutes, turning every 2 minutes.', dur=8,
       look='Golden and crisp on most sides.')],
    ['a clean tea towel', KIT['board'], KIT['nonstick'], KIT['spatula']], 9, side=False, wait=10))
H(R('basic-fried-halloumi', 'Fried halloumi',
    [I('halloumi', 250, 'g', 'cut into 1 cm slices')],
    [S('Get ready', 'Cut {{ing:halloumi}} into 1 cm slices. Pat dry with kitchen paper.', 2),
     S('Cook', 'On a medium-high heat, warm a dry non-stick pan for 1 minute.', dur=1, look='Hot when you hold a hand over it.'),
     S('Cook', 'Fry the slices for 2 minutes each side.', dur=4,
       look='Golden brown on both sides and soft inside. Eat it warm; it turns rubbery as it cools.')],
    [KIT['board'], 'kitchen paper', KIT['nonstick'], KIT['spatula']], 5, side=False, tier='everyday'))
H(R('basic-oven-fish-fingers', 'Oven fish fingers',
    [I('fish-fingers', 12, 'item', 'from frozen')],
    [S('Get ready', 'Heat the oven to 200C (180C fan), or as the packet says.', 1, how=OVEN_HOW),
     S('Get ready', 'Lay {{ing:fish-fingers}} on the baking tray with gaps.', 1),
     S('Bake', 'Bake for 10 minutes.', dur=10, look='Golden underneath.', tech='oven-chips'),
     S('Bake', 'Turn them. Bake for 8 more minutes.', dur=8, look='Crisp, golden and piping hot in the middle.')],
    [KIT['tin'], KIT['spatula'], KIT['gloves']], 18, side=False))
H(R('basic-pan-fried-prawns', 'Pan-fried king prawns',
    [I('king-prawns-raw', 300, 'g', 'defrosted and patted dry'), I('olive-oil', 15, 'ml'), I('garlic-clove', 2, 'item', 'crushed'), SALT],
    [S('Get ready', 'Pat {{ing:king-prawns-raw}} dry with kitchen paper.', 1, note='Defrost them in the fridge overnight first.'),
     S('Get ready', 'Peel and crush {{ing:garlic-clove}}.', 2, tech='crush-garlic'),
     S('Cook', 'On a medium-high heat, warm {{ing:olive-oil}} in the frying pan for 1 minute.', dur=1, look='The oil shimmers.'),
     S('Cook', 'Add the prawns and garlic. Fry for 3 minutes, turning once.', dur=3,
       look='Pink all over and curled into a C. Tightly curled into an O means overcooked.'),
     S('To serve', 'Season with {{ing:salt}}.', 1)],
    ['kitchen paper', KIT['board'], KIT['frying'], 'tongs'], 4, side=False, tier='everyday'))

# Extras
H(R('basic-gravy-granules', 'Gravy from granules',
    [I('gravy-granules', 25, 'g'), I('water', 300, 'ml', 'boiling')],
    [S('Get ready', 'Boil the kettle. Put {{ing:gravy-granules}} in a jug.', 2),
     S('Cook', 'Pour in {{ing:water}} a little at a time, stirring all the time, for 1 minute.', dur=1,
       look='Smooth, glossy and thick enough to coat a spoon.', tech='make-gravy')],
    [KIT['kettle'], KIT['jug'], 'a fork or small whisk'], 2))
H(R('basic-frozen-yorkshire-puddings', 'Yorkshire puddings from frozen',
    [I('yorkshire-pudding', 8, 'item', 'from frozen')],
    [S('Get ready', 'Heat the oven to 220C (200C fan), or as the packet says.', 1, how=OVEN_HOW),
     S('Get ready', 'Put {{ing:yorkshire-pudding}} on a baking tray.', 1),
     S('Bake', 'Bake for 5 minutes.', dur=5, look='Crisp, golden edges and hot through.', tech='oven-chips')],
    [KIT['tin'], KIT['gloves']], 5))
H(R('basic-frozen-garlic-bread', 'Garlic bread from frozen',
    [I('garlic-bread', 1, 'item', 'from frozen')],
    [S('Get ready', 'Heat the oven to 200C (180C fan), or as the packet says.', 1, how=OVEN_HOW),
     S('Get ready', 'Unwrap {{ing:garlic-bread}} and put it on a baking tray.', 1),
     S('Bake', 'Bake for 10 minutes.', dur=10, look='Golden and crisp on the edges, butter bubbling.', tech='oven-chips')],
    [KIT['tin'], KIT['gloves'], 'a bread knife'], 10))
H(R('basic-green-salad', 'Simple green salad',
    [I('cos-lettuce', 1, 'item', 'washed and torn'), I('cucumber', 0.5, 'item', 'sliced'), I('cherry-tomato', 200, 'g', 'halved'),
     I('olive-oil', 45, 'ml'), I('white-wine-vinegar', 15, 'ml'), I('mustard-dijon', 5, 'ml'), SALT],
    [S('Get ready', 'Wash {{ing:cos-lettuce}}. Tear the leaves into bite-sized pieces.', 3,
       how='Dry them in a clean tea towel; wet leaves make the dressing slide off.'),
     S('Get ready', 'Slice {{ing:cucumber}}. Halve {{ing:cherry-tomato}}.', 3),
     S('Dressing', 'Shake {{ing:olive-oil}}, {{ing:white-wine-vinegar}}, {{ing:mustard-dijon}} and {{ing:salt}} in a jar.', 1,
       look='Cloudy and mixed, not in layers.', tech='make-dressing'),
     S('To serve', 'Toss the salad with the dressing at the last minute.', 1,
       note='Dressing too early makes the leaves go limp.')],
    [KIT['board'], 'a clean tea towel', 'a jam jar with a lid', 'a salad bowl'], 1))


# ---- Build ---------------------------------------------------------------
DAIRY = {'butter-block', 'milk-semi-skimmed', 'parmesan', 'halloumi', 'garlic-bread'}
EGG = {'egg-medium', 'egg-large', 'egg-noodles-dry', 'yorkshire-pudding'}
MEAT_FISH = {'chicken-breast-skinless', 'chicken-thigh-bone-in', 'chicken-drumstick', 'salmon-fillet', 'cod-fillet',
             'sausage-pork', 'bacon-rasher-back', 'pork-chops', 'beef-sirloin', 'beef-mince-5-fat', 'fish-fingers',
             'king-prawns-raw'}
GLUTEN = {'spaghetti-dry', 'penne-dry', 'couscous-dry', 'bulgur', 'pearl-barley', 'egg-noodles-dry', 'bread-slice-medium',
          'gravy-granules', 'yorkshire-pudding', 'garlic-bread', 'fish-fingers', 'oven-chips', 'potato-wedges',
          'sausage-pork', 'stock-vegetable', 'baked-beans', 'microwave-rice-pouch', 'cornflour'}
NOT_VEGAN_EXTRA = {'gravy-granules'}


def tags(refs):
    t = []
    meat = refs & MEAT_FISH
    if not meat:
        t.append('vegetarian')
        if not (refs & DAIRY) and not (refs & EGG) and not (refs & NOT_VEGAN_EXTRA):
            t.append('vegan')
    if not (refs & GLUTEN):
        t.append('gluten_free')
    if not (refs & DAIRY):
        t.append('dairy_free')
    return t


def words(s):
    return len(re.sub(r'\{\{ing:[a-z0-9-]+\}\}', 'X', s or '').split())


def check(r):
    errs = []
    for i, s in enumerate(r['steps']):
        t = s['instruction']
        if words(t) > 20: errs.append(f'step {i+1} {words(t)} words: {t}')
        if 'duration_min' in s:
            if not TIME_WORDS.search(t): errs.append(f'step {i+1} timed but no time words: {t}')
            if not s.get('look_for'): errs.append(f'step {i+1} timed but no look_for')
        for k in ('how', 'look_for'):
            if s.get(k) and words(s[k]) > 40: errs.append(f'step {i+1} {k} {words(s[k])} words')
        text = ' '.join(str(s.get(k, '')) for k in ('instruction', 'how', 'look_for', 'note'))
        for b in BANNED:
            if re.search(r'\b' + b + r'\b', text, re.I): errs.append(f'step {i+1} uses "{b}"')
        refs = {x['ref'] for x in r['ingredients']}
        for tok in re.findall(r'\{\{ing:([a-z0-9-]+)\}\}', text):
            if tok not in refs: errs.append(f'step {i+1} token {tok} not an ingredient')
    if not r['steps'][0]['step_group'].startswith('Get ready'): errs.append('does not start with Get ready')
    return errs


def main():
    index_path = os.path.join(LIB, 'index.json')
    index = json.load(open(index_path))
    known_refs = {f['slug'] for f in json.load(open(os.path.join(ROOT, 'data', 'food_reference.json')))['foods']}
    tech = {t['slug'] for t in json.load(open(os.path.join(ROOT, 'data', 'techniques.json')))['techniques']}
    existing = set()
    licence = None
    for f in index['files']:
        if f['path'].endswith(('/' + OUT_NAME, '/parts.json')):
            continue
        doc = json.load(open(os.path.join(ROOT, f['path'])))
        licence = licence or doc.get('licence')
        for r in doc['recipes']:
            existing.add(r['name'].strip().lower())

    drafts = []
    for v in VEG:
        base = re.sub(r'[^a-z0-9]+', '-', v['name'].lower()).strip('-')
        for key, fn in (('boil', boil_recipe), ('steam', steam_recipe), ('micro', micro_recipe),
                        ('roast', roast_recipe), ('pan', pan_recipe), ('mash', mash_recipe)):
            if key in v:
                d = fn(v, base)
                d.setdefault('serves', 4); d.setdefault('slot', 'dinner'); d.setdefault('side', True); d.setdefault('tier', 'budget')
                drafts.append(d)
    drafts += HAND

    out, skipped, problems = [], [], []
    for d in drafts:
        if d['name'].strip().lower() in existing:
            skipped.append(d['name'])
            continue
        steps = d['steps']
        prep = sum(s.get('about_min', 0) for s in steps if s['step_group'].startswith('Get ready'))
        r = {
            'slug': d['slug'], 'name': d['name'], 'cuisine': 'Basics', 'budget_tier': d['tier'],
            'default_slot': d['slot'], 'default_serves': d['serves'], 'dietary_tags': tags({i['ref'] for i in d['ings']}),
            'detail': 2, 'prep_minutes': max(1, prep), 'cook_minutes': int(d['cook']),
        }
        if d.get('wait'): r['wait_minutes'] = d['wait']
        r['equipment'] = d['equipment']
        r['method_note'] = 'A basic, written out in full for a first-time cook. Every step links to its how-to.'
        if d.get('side'): r['side'] = True
        r['ingredients'] = d['ings']
        r['steps'] = steps
        errs = check(r)
        for i in r['ingredients']:
            if i['ref'] not in known_refs: errs.append(f"unknown ref {i['ref']}")
        for s in steps:
            if s.get('technique') and s['technique'] not in tech: errs.append(f"unknown technique {s['technique']}")
        if errs:
            problems.append((r['slug'], errs))
        out.append(r)
    if problems:
        for slug, errs in problems:
            print(slug); [print('  ', e) for e in errs]
        sys.exit(1)
    slugs = [r['slug'] for r in out]
    assert len(slugs) == len(set(slugs)), 'duplicate slugs'
    doc = {'version': 1, 'updated': '2026-12-04', 'cuisine': 'Basics',
           'licence': licence or 'Original formulations written for Home-OS.',
           'note': 'Generated by scripts/build_basics.py. The everyday things beside a meal, for a first-time cook.',
           'recipes': out}
    with open(os.path.join(LIB, OUT_NAME), 'w', encoding='utf-8') as fh:
        fh.write(json.dumps(doc, indent=1, ensure_ascii=False) + '\n')
    files = [x for x in index['files'] if not x['path'].endswith('/' + OUT_NAME)]
    # Basics sit before the generated parts.
    at = next((i for i, x in enumerate(files) if x['path'].endswith('/parts.json')), len(files))
    files.insert(at, {'cuisine': 'Basics', 'path': f'data/recipe_library/{OUT_NAME}', 'count': len(out)})
    index['files'] = files
    with open(index_path, 'w', encoding='utf-8') as fh:
        fh.write(json.dumps(index, indent=1, ensure_ascii=False) + '\n')
    print(f'{len(out)} basics written; skipped (already in the library): {", ".join(skipped) or "none"}')


if __name__ == '__main__':
    main()
