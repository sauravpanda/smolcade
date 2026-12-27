"""Packs the pictures of Smolony into games/smolony/art.png and lists them in game.json.

    python3 experiments/smolony/art/pack.py <folder>

Needs Pillow. The folder holds the two downloads named in games/smolony/ART.md:
the unzipped MiniWorldSprites folder and punyworld-overworld-tileset.png.
"""

import json
import math
import random
import re
import sys
from pathlib import Path

from PIL import Image

GAME = Path(__file__).resolve().parents[3] / "games/smolony"
SOURCE = Path(sys.argv[1])
MINI = SOURCE / "MiniWorldSprites"
SHEET_WIDTH = 512
CLEAR = (0, 0, 0, 0)
TEAMS = {"blue": "Cyan", "red": "Red"}


def rgb(text, alpha=255):
    return (*bytes.fromhex(text), alpha)


def recolor(picture, colors):
    colors = {rgb(old): rgb(new) for old, new in colors.items()}
    out = picture.copy()
    out.putdata([colors.get(p, p) for p in picture.getdata()])
    return out


# The pack's cyan is close to grass and water for some eyes, a real blue is not.
BLUE = {"349aa4": "2450b0", "4ebcb9": "3f7be0", "44a7b1": "2f63c8", "60cdca": "6ba2f5"}
OUTLINE, WHITE = rgb("171717"), rgb("f4f4f4")


def load(path):
    picture = Image.open(path).convert("RGBA")
    return recolor(picture, BLUE) if "Cyan" in path.name else picture


def mini(name):
    return load(MINI / f"{name}.png")


def cell(picture, column, row, columns=1, rows=1):
    x, y = column * 16, row * 16
    return picture.crop((x, y, x + columns * 16, y + rows * 16))


def canvas(w, h, color=CLEAR):
    return Image.new("RGBA", (w, h), color)


def compose(w, h, *parts):
    """Puts (picture, x, y) on each other, the last one on top."""
    out = canvas(w, h)
    for picture, x, y in parts:
        out.alpha_composite(picture, (max(x, 0), max(y, 0)), (max(-x, 0), max(-y, 0)))
    return out


sprites = {}


def add(name, *frames, columns=None, tile=None):
    sprites[name] = (frames, columns or len(frames), tile)


puny = Image.open(SOURCE / "punyworld-overworld-tileset.png").convert("RGBA")
trees, pines, rocks = mini("Nature/Trees"), mini("Nature/PineTrees"), mini("Nature/Rocks")
wheat = mini("Nature/Wheatfield")
icons, signs = mini("User Interface/Icons-Essentials"), mini("User Interface/UiIcons")

# ---- Units: 32 by 32, feet at 24. For right, down, left and up: standing, 4 steps, 2 strikes.
RIGHT, DOWN, LEFT, UP = "right", "down", "left", "up"
WALK_ROW = {DOWN: 0, UP: 1, RIGHT: 2, LEFT: 3}


def in_middle(picture):
    return compose(32, 32, (picture, 8, 8))


def soldier(sheet, strikes):
    frames = []
    for side in (RIGHT, DOWN, LEFT, UP):
        frames += [in_middle(cell(sheet, column, WALK_ROW[side])) for column in range(5)]
        frames += strikes(sheet, side)
    return frames


def fires(sheet, side):
    return [in_middle(cell(sheet, column, 4 + WALK_ROW[side])) for column in (1, 3)]


def swings(sheet, side):
    return [in_middle(cell(sheet, column, 8 + WALK_ROW[side])) for column in (0, 1)]


def thrusts(sheet, side):
    # The spear reaches into the next cell.
    def longer(column, row, columns, rows, x, y):
        return compose(32, 32, (cell(sheet, column, row, columns, rows), x, y))

    return {
        RIGHT: [longer(2, row, 2, 1, 8, 8) for row in (8, 9)],
        LEFT: [longer(2, row, 2, 1, -8, 8) for row in (5, 6)],
        DOWN: [longer(0, row, 1, 2, 8, 8) for row in (8, 6)],
        UP: [longer(1, row, 1, 2, 8, -8) for row in (6, 8)],
    }[side]


def rider(sheet):
    first_row = {DOWN: 0, RIGHT: 3, LEFT: 6, UP: 9}

    def frame(column, row):
        return compose(32, 32, (cell(sheet, column * 2, row * 2, 2, 2), 0, -1))

    frames = []
    for side in (RIGHT, DOWN, LEFT, UP):
        row = first_row[side]
        frames += [frame(0, row)] + [frame(column, row + 1) for column in range(4)]
        frames += [frame(1, row + 2), frame(2, row + 2)]
    return frames


# ---- Buildings: started, half built and done.
def stages(wooden, done):
    start = canvas(*wooden.size)
    half = wooden.height // 2
    start.paste(wooden.crop((0, half, wooden.width, wooden.height)), (0, half))
    return start, wooden, done


for team, color in TEAMS.items():
    people = MINI / "Characters"
    add(f"settler_{team}", *soldier(load(people / f"Workers/{color}Worker/Farmer{color}.png"), swings), columns=7)
    add(f"musketeer_{team}", *soldier(load(people / f"Soldiers/Ranged/{color}Ranged/Musketeer{color}.png"), fires), columns=7)
    add(f"pikeman_{team}", *soldier(load(people / f"Soldiers/Melee/{color}Melee/Spearman{color}.png"), thrusts), columns=7)
    add(f"cavalry_{team}", *rider(load(people / f"Soldiers/Mounted/{color}Knight.png")), columns=7)

    def part(name, column, row, columns=1, rows=1):
        return cell(mini(f"Buildings/{color}/{color}{name}"), column, row, columns, rows)

    tower, keep = part("Tower", 1, 3), part("Keep", 2, 0, 2, 2)
    town = compose(48, 46, (tower, 16, 0), (tower, 0, 8), (tower, 32, 8), (tower, 0, 24), (tower, 32, 24), (keep, 8, 12))
    add(f"town_{team}", town)
    house = [compose(24, 26, (part("Houses", c, r), 0, 0), (part("Huts", hut, 0), 8, 10)) for c, r, hut in ((1, 0, 0), (1, 2, 1))]
    add(f"house_{team}", *stages(*house))
    yard = [(part("Barracks", 1, 3), 0, 16), (part("Barracks", 3, 2), 16, 16)]
    wooden = compose(32, 34, *yard, (part("Barracks", 0, 2), 0, 1), (part("Barracks", 2, 3), 16, 1))
    done = compose(32, 34, *yard, (part("Barracks", 0, 3), 0, 1), (part("Barracks", 3, 3), 16, 1))
    add(f"barracks_{team}", *stages(wooden, done))
    # Bare earth, then green, then ripe with a mill.
    fields = [compose(32, 34, *[(cell(wheat, step, 0), x, y) for x in (0, 16) for y in (2, 18)]) for step in (0, 1, 3)]
    add(f"farm_{team}", fields[0], fields[1], compose(32, 34, (fields[2], 0, 0), (part("Resources", 0, 1), 8, 4)))

# ---- Land
grass = puny.crop((0, 0, 48, 48))
add("grass", grass, tile=[48, 48])
GRASS = set(grass.getdata())


def blob(columns, rows, w, h, colors=None):
    """The round patch of earth, made larger with its middle, without its grass."""
    patch = puny.crop((160, 0, 208, 48))
    out = canvas(w, h)
    left, top = (w - columns * 16) // 2, (h - rows * 16) // 2
    for row in range(rows):
        for column in range(columns):
            from_x = 0 if column == 0 else 2 if column == columns - 1 else 1
            from_y = 0 if row == 0 else 2 if row == rows - 1 else 1
            out.paste(cell(patch, from_x, from_y), (left + column * 16, top + row * 16))
    out.putdata([CLEAR if p in GRASS else p for p in out.getdata()])
    if colors:
        pixels = [p for p in out.getdata() if p[3]]
        middle = max(set(pixels), key=pixels.count)
        out.putdata([CLEAR if not p[3] else colors[0] if p == middle else colors[1] for p in out.getdata()])
    return out


add("dirt", blob(3, 3, 80, 80), blob(4, 3, 80, 80), blob(5, 5, 80, 80))
LIGHT = [rgb("93af45"), rgb("8daa43")]
add("meadow", blob(5, 3, 112, 80, LIGHT), blob(3, 3, 112, 80, LIGHT), blob(7, 5, 112, 80, LIGHT))


def flower(petals, middle="f7e240"):
    out = canvas(12, 12)
    for x, y in ((2, 3), (8, 6), (4, 9)):
        for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            out.putpixel((x + dx, y + dy), rgb(petals))
        out.putpixel((x, y), rgb(middle))
        out.putpixel((x, y + 2), rgb("5d7f2e"))
    return out


stones = puny.crop((16, 416, 32, 432)).crop((2, 2, 14, 14))
add("tuft", flower("f4f4f4"), flower("f7e240", "e2ad6e"), flower("ea8fa0"), stones, stones.transpose(Image.FLIP_LEFT_RIGHT), flower("b9c8f7"))

# ---- What settlers gather, and what is in the way
tree = [cell(trees, 1, 0), cell(trees, 2, 0), cell(trees, 3, 0), cell(pines, 1, 0)]
PLACES = ((7, 0), (0, 6), (15, 7), (7, 14))
add("trees", *[
    compose(32, 32, *[(tree[kind], x, y) for kind, (x, y) in zip(kinds, PLACES)])
    for kinds in ((0, 1, 2, 0), (3, 3, 0, 3), (1, 0, 3, 2), (2, 3, 1, 1))
])
bush = cell(puny, 2, 27)
add("berries", compose(28, 26, (bush, 6, 0), (bush, 0, 8), (bush, 12, 9)))
GOLD = {"d7dade": "fff3a0", "bbbdc0": "f7c93c", "989898": "c98a2b", "4e4e4e": "5c3a14"}
ore = [recolor(cell(rocks, column, 0), GOLD) for column in range(3)]
add("gold", compose(28, 26, (cell(rocks, 0, 0), 6, 0), (ore[1], 0, 8), (ore[2], 12, 8)))
for columns in (2, 3, 4):
    for rows in (2, 3, 4, 5):
        dice = random.Random(columns * 10 + rows)
        w, h = columns * 10 + 6, rows * 10 + 6
        across, down = max(2, round(w / 13)), max(2, round(h / 11))
        pieces = []
        for row in range(down):
            for column in range(across):
                corner = row in (0, down - 1) and column in (0, across - 1)
                if corner and columns > 2 and dice.random() < 0.6:
                    continue
                x = round(column * (w - 16) / (across - 1)) + dice.randint(-3, 3)
                y = round(row * (h - 16) / (down - 1)) + dice.randint(-2, 2)
                mossy = 1 if dice.random() < 0.25 else 0
                pieces.append((cell(rocks, dice.randrange(3), mossy), max(0, min(w - 16, x)), max(0, min(h - 16, y))))
        pieces.sort(key=lambda piece: piece[2])
        add(f"rocks{columns}x{rows}", compose(w, h, *pieces))

# ---- Marks and effects, drawn here
def paint(w, h, color):
    out = canvas(w, h)
    out.putdata([color(x, y) or CLEAR for y in range(h) for x in range(w)])
    return out


def ring(color):
    def pixel(x, y):
        far = math.hypot((x - 7.5) / 8, (y - 3.5) / 4)
        return color if 0.78 < far <= 1.02 else None

    return paint(16, 8, pixel)


add("ring", ring(rgb("fff6b0")), ring(rgb("ff5a3c")))
add("ball", mini("Objects/Bullet").crop((5, 5, 11, 11)))


def plot(color):
    return paint(10, 10, lambda x, y: (*color, 190 if x in (0, 9) or y in (0, 9) else 90))


add("plot", plot((140, 240, 110)), plot((255, 80, 60)), tile=[10, 10])


def smoke(step):
    puffs = [(8, 9, 4), (5, 7, 3), (11, 7, 3.4), (8, 5, 3)]
    size, spread = (0.7, 1, 1.05, 0.75, 0.45)[step], (0.6, 0.9, 1.1, 1.3, 1.5)[step]
    light, dark = [("ffffff", "d7dade"), ("f4f4f4", "ced1d5"), ("dfe2e6", "bbbec2"), ("ced1d5", "a8a8a8"), ("bbbec2", "a0a2a5")][step]

    def pixel(x, y):
        for px, py, radius in puffs:
            cx, cy = 8 + (px - 8) * spread, 8 + (py - 8) * spread
            if math.hypot(x + 0.5 - cx, y + 0.5 - cy) < radius * size:
                return rgb(dark if y + 0.5 > cy + radius * size * 0.35 else light)

    return paint(16, 16, pixel)


add("smoke", *[smoke(step) for step in range(5)])


def fire(step):
    def pixel(x, y):
        up = (15.5 - y) / 16
        sway = math.sin(step / 6 * 2 * math.pi + up * 5) * up * 2.2
        half = 5.2 * (1 - up) ** 0.7 * min(1, 0.6 + up * 3) + 0.6 * math.sin(step * 2.1 + y)
        off = abs(x + 0.5 - 6 - sway) / max(half, 0.1)
        if up > 0.8 + 0.15 * math.sin(step * 1.7) or off > 1:
            return None
        heat = off + up * 0.7
        return rgb("fff3a0" if heat < 0.4 else "f7c93c" if heat < 0.75 else "f08a2c" if heat < 1.1 else "c9402a")

    return paint(12, 16, pixel)


add("fire", *[fire(step) for step in range(6)])

# ---- The bars, buttons and the title
def plank(x, y):
    y %= 8
    if y == 7:
        return rgb("2a1a10")
    if (x + (0 if y < 8 else 20)) % 48 == 0:
        return rgb("33210f")
    grain = (x * 7 + y * 31) % 61 < 6
    return rgb("5b3d24" if y == 0 else "432b18" if grain else "4b311c")


add("board", paint(48, 8, plank), tile=[48, 8])


def button(w, h, light, face, dark):
    def pixel(x, y):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        corner = min(x, w - 1 - x) + min(y, h - 1 - y)
        if corner < 2:
            return None
        if edge == 0 or corner == 2:
            return OUTLINE
        if y == 1 or x == 1:
            return rgb(light)
        return rgb(dark if y >= h - 3 or x == w - 2 else face)

    return paint(w, h, pixel)


READY, SPECIAL, OFF = ("6f9fd8", "34598f", "22406c"), ("ffd977", "a8721f", "74490f"), ("6f6558", "4a4238", "342e27")
add("button", *[button(60, 36, *colors) for colors in (READY, SPECIAL, OFF)])
add("wide", *[button(124, 36, *colors) for colors in (READY, SPECIAL, OFF)])


def paper(x, y):
    edge = min(x, y, 419 - x, 199 - y)
    corner = min(x, 419 - x) + min(y, 199 - y)
    if corner < 4:
        return None
    if edge == 0 or corner == 4:
        return OUTLINE
    if edge < 5:
        return rgb("93674d" if edge in (1, 4) else "bc8b4d")
    if edge == 5:
        return OUTLINE
    if edge < 8:
        return rgb("cbb087")
    return rgb("e0caa2" if (x * 13 + y * 29) % 97 < 3 else "ead7b3")


add("scroll", paint(420, 200, paper))


def icon(picture, w=20, h=24):
    box = picture.getbbox()
    picture = picture.crop(box)
    return compose(w, h, (picture, (w - picture.width) // 2, max(0, (h - picture.height) // 2)))


for kind in ("settler", "musketeer", "pikeman", "cavalry"):
    add(f"icon_{kind}", icon(sprites[f"{kind}_blue"][0][7 if kind != "cavalry" else 0]))
add("icon_house", icon(cell(mini("Buildings/Cyan/CyanHouses"), 1, 2)))
add("icon_barracks", icon(cell(mini("Buildings/Cyan/CyanBarracks"), 2, 1)))
add("icon_farm", icon(cell(mini("Buildings/Cyan/CyanResources"), 0, 1)))
add("icon_build", icon(cell(signs, 0, 0)))
add("icon_train", icon(sprites["settler_blue"][0][7]))
add("icon_charter", icon(cell(signs, 0, 10)))
add("icon_growers", icon(cell(icons, 0, 2)))
add("icon_militia", icon(cell(signs, 2, 0)))
add("cover", cell(signs, 2, 0))
add("icon_army", icon(cell(signs, 1, 0)))
add("icon_idle", icon(cell(signs, 1, 3)))
add("icon_retreat", icon(cell(signs, 1, 4)))
add("icon_ship", icon(cell(mini("Buildings/Cyan/CyanShip"), 0, 0, 2, 2), 32, 24))
add("good_food", bush)
add("good_wood", tree[0])
add("good_gold", cell(icons, 0, 0))
add("good_people", cell(icons, 2, 2))


# ---- One sheet, the tallest sprites first
def write():
    names = sorted(sprites, key=lambda n: (-sprites[n][0][0].height, n))
    x = y = shelf = 0
    places, listed = [], {}
    for name in names:
        frames, columns, tile = sprites[name]
        w, h = frames[0].size
        rows = math.ceil(len(frames) / columns)
        if x + w * columns > SHEET_WIDTH:
            x, y, shelf = 0, y + shelf, 0
        listed[name] = {"at": [x, y], "size": [w, h]}
        if len(frames) > 1:
            listed[name]["frames"] = len(frames)
        if rows > 1:
            listed[name]["columns"] = columns
        if tile:
            listed[name]["tile"] = tile
        for i, frame in enumerate(frames):
            places.append((frame, (x + i % columns * w, y + i // columns * h)))
        x, shelf = x + w * columns, max(shelf, h * rows)
    sheet = canvas(SHEET_WIDTH, y + shelf)
    for frame, place in places:
        sheet.paste(frame, place)
    sheet.save(GAME / "art.png", optimize=True)
    lines = ",\n".join(f'    "{name}": {json.dumps(listed[name], separators=(",", ":"))}' for name in sorted(listed))
    path = GAME / "game.json"
    text = re.sub(r'  "sprites": \{\n.*?\n  \},', f'  "sprites": {{\n{lines}\n  }},', path.read_text(), flags=re.S)
    path.write_text(text)
    print(f"{len(listed)} sprites in {sheet.width}x{sheet.height}, {(GAME / 'art.png').stat().st_size // 1024} KB")


write()
