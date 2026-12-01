# scripts/photo_style.py — 1 Dec 2026 v3
# v3: grid_style() and grid_plate() for prompts that make four photos at once.
# A grid is one shoot day (the batch's day), one angle for all its photos:
# grid 1 at the day's 45-degree height, grid 2 overhead, grid 3 at 45 again,
# so a batch still mixes views.
# v2: shoot days (Graeme, 30 Nov 2026: "the images where the corner can be
# seen are starting to look the same... like a new set and a new day for
# photographing the food"). Each batch is one shoot day: its own table, light
# and background, the same for all ten photos in it, so a batch hangs
# together and the next one looks like a different day. Batches 1-3 keep the
# first day (oak table, light from the left), as they were shot that way.
# How every recipe photo is shot, written into each prompt.
#
# Graeme, 30 Nov 2026, after batches 001 and 002:
#   "Close cropped images of the food, less kitchen. The kitchen keeps
#    changing and it really shouldn't. The plate can change amongst a few
#    options to help the food look more vibrant."
#
# What food photographers do, and what this copies:
#   - Three angles only, chosen by the shape of the dish:
#       overhead  flat food (tarts, pizza, salads, boards, toast, soups)
#       45°       most plated food: the diner's view, with depth
#       side-on   tall food (burgers, stacks, cakes, trifles) and drinks
#   - Fill the frame with the food, the plate rim can run off the edge, focus
#     on the food, little else in shot.
#   - Plates chosen to contrast with the food: three, not many.
#   - One setting, every time: the same oak table and window light. Behind the
#     plate only a soft blur, so there is no kitchen to change from shot to
#     shot. (v1 of the varied prompts named cabinets, tiles and a sink; image
#     models drew a different kitchen each time, often with two sinks.)
#
# Choices come from the recipe's name, so a prompt is the
# same every time it is generated.

import hashlib, re

# (surface, light, background, how high the 45-degree view sits)
DAYS = [
    ("a pale oak kitchen table", "soft daylight from a window on the left",
     "warm white and pale sage green", "about 45 degrees"),
    ("a dark walnut table", "soft daylight from the right",
     "warm stone and greige", "about 35 degrees, a little lower"),
    ("a pale grey linen tablecloth", "bright, even overcast daylight from behind and to the left",
     "soft white", "about 50 degrees"),
    ("a light grey stone worktop", "fresh morning light from the right",
     "pale blue-grey", "about 40 degrees"),
    ("a scrubbed pine table", "warm late-afternoon sun from the left, gentle long shadows",
     "warm cream and soft terracotta", "about 45 degrees, from slightly to one side"),
]


def day(b):
    # Batches 1-3 were shot on the first day; from batch 4 a new day each batch.
    return DAYS[0] if b <= 3 else DAYS[(b - 3) % len(DAYS)]


TALL = re.compile(r'burger|sandwich|stack|layer|cake|gateau|trifle|sundae|tower|pancakes|eclair|profiterole|choux|tiramisu|bun|bap|wrap|roll\b')
FLAT = re.compile(r'tart|tatin|pizza|flatbread|salad|board|platter|toast|omelette|frittata|carpaccio|galette|tray ?bake|traybake|soup|crostini|bruschetta|quesadilla|tortilla|focaccia|pavlova|cheeseboard|antipasti|mezze|poke|bowl|dhal|dal\b|ramen|pho\b|laksa|porridge|granola|shakshuka')

PALE = re.compile(r'cod|hake|haddock|halibut|turbot|plaice|sole|scallop|squid|cauliflower|risotto|carbonara|alfredo|macaroni|mac and cheese|mash|rice pudding|porridge|panna cotta|posset|meringue|pavlova|vanilla|cream|custard|blancmange|white chocolate|coconut rice|celeriac|parsnip|leek|chicken breast|korma|fondue|rarebit|cheese sauce|gratin|dauphinoise|potato salad|coleslaw|tzatziki|hummus|yogurt|yoghurt|bread sauce|egg fried|eggs?\b|omelette|mozzarella|ricotta|burrata|feta|halloumi|tofu|noodle')
DARK = re.compile(r'beef|steak|bourguignon|rendang|stew|casserole|ragu|bolognese|chilli|chili|goulash|oxtail|venison|lamb|braise|gravy|chocolate|brownie|coffee|mushroom|lentil|black bean|mole|teriyaki|bbq|barbecue|jerk|curry|tagine|red wine|ribs|brisket|pulled|sausage|meatball|liver|kidney|pudding|christmas pudding|figgy|sticky toffee|treacle|ginger|beetroot|red cabbage|aubergine|tomato')

PLATES = {
    'white': "plain matte white",
    'cream': "warm cream speckled stoneware",
    'dark': "dark charcoal stoneware",
}

TAIL = ("Close crop: the food fills most of the frame and the plate rim may run off the edges. "
        "Sharp focus on the food, the rest falls away softly. Real home-cooked food, a generous but "
        "realistic portion, as if photographed on a good phone camera in a real home: natural "
        "perspective, slightly imperfect, everything the right size. No hands, no people, no text, "
        "no logos, no packaging, no other food or dishes in the picture. Colours fresh and vivid "
        "but true to life.")


def _h(slug, salt):
    return int(hashlib.sha256(f'{salt}:{slug}'.encode()).hexdigest(), 16)


def angle(r, n):
    if r.get('default_slot') == 'drink':
        return 'side'
    name = r['name'].lower()
    if TALL.search(name):
        return 'side'
    if FLAT.search(name):
        return 'overhead'
    # Most plated food: 45 degrees, with every third one overhead so a batch
    # of ten is not all the same view.
    return 'overhead' if n % 3 == 0 else '45'


def plate(r):
    name = r['name'].lower()
    if PALE.search(name):
        return 'dark'
    if DARK.search(name):
        return 'white'
    return 'cream'


def style(r, n, b=1):
    a = angle(r, n)
    surface, light, blur, tilt = day(b)
    drink = r.get('default_slot') == 'drink'
    out = ["Photograph, 4:3 landscape."]
    if a == 'overhead':
        out.append("Shot from directly overhead. Only the table top is in the frame.")
    elif a == 'side':
        out.append("Shot almost straight on, from just above table height, so its height shows.")
    else:
        out.append(f"Shot from {tilt}, as if seated at the table.")
    if not drink:
        out.append(f"The plate or bowl is {PLATES[plate(r)]}.")
    out.append(f"Set on {surface}, lit by {light}.")
    if a != 'overhead':
        out.append(f"Behind it only a soft, plain blur of {blur}: no walls, corners, windows, "
                   "cabinets or other room details can be made out.")
    out.append("The corner of a plain oatmeal linen napkin at the edge of the frame."
               if _h(r['slug'], 'napkin') % 3 == 0 else "Nothing else on the table.")
    out.append(TAIL)
    return ' '.join(out)


def grid_plate(r):
    if r.get('default_slot') == 'drink':
        return 'in a clear glass'
    return f"on a {PLATES[plate(r)]} plate or bowl"


def grid_style(b, gi):
    surface, light, blur, tilt = day(b)
    view = ("Every photo shot from directly overhead, showing only the table top"
            if gi == 2 else f"Every photo shot from {tilt}, as if seated at the table, with behind it only a soft, plain blur of {blur}")
    return (f"All the photos are shot the same way, as one shoot. {view}. Set on {surface}, lit by {light}. "
            "No walls, corners, windows, cabinets or other room details can be made out. "
            "Close crop: the food fills most of each photo. Real home-cooked food, generous but realistic portions, "
            "like phone photos taken in a real home: natural perspective, slightly imperfect, everything the right size. "
            "No hands, no people, no text, no logos, no packaging, no other food or dishes in any photo. "
            "Colours fresh and vivid but true to life.")
