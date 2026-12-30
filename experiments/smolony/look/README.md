# The new look for Smolony: all pictures

Every unit, action, building and button of Smolony, drawn from our own 3D models. Nothing was
downloaded or copied. `games/smolony` has its own copies of the images, `art.lua`, `land.lua` and `pictures.lua`.
This scene stays, to look at every picture and action in one place.

![A town](shots/town.jpg)
![A battle](shots/battle.jpg)
![All of a large random map](shots/map.jpg)

![Foundries, blockhouses and rangers in the game](shots/foundry.jpg)

![A Province and the upgrades](shots/province.jpg)
![A siege gun and its escort](shots/siege.jpg)
![The rival takes a landing place](shots/landing.jpg)
![Soldiers go ashore at a landing place, at phone size](shots/landing_phone.jpg)
![The title screen with the three packs](shots/title.jpg)
![The title screen at phone size](shots/title_phone.jpg)
![A harbour takes two cards of a shipment](shots/harbour.jpg)

More: [a ford on that map](shots/ford.jpg), [people](shots/people.jpg), [buildings and their stages](shots/buildings.jpg), [river](shots/river.jpg),
[buttons](shots/buttons.jpg), [closest zoom on a sharp screen](shots/close.jpg),
and [both colors, enlarged](shots/colors.jpg).

## See it move

Build the engine for the browser (see the main README), then from the repository's root:

    python3 -m http.server 8000 --bind 127.0.0.1

Open http://127.0.0.1:8000/experiments/smolony/look/play.html. The camera moves by itself. Drag to look
around, press Space for the zoom and X for the buttons. `?at=1700` starts in the battle, `?at=5300` at the rows
with every action, and `?fps` shows the speed. The up arrow makes a large random map, and the down arrow
goes back. `?map&seed=5` starts with one.

    node experiments/smolony/look/make.mjs                      # draws everything again, in about 5 minutes
    node experiments/smolony/look/make.mjs 'town,oak*' out.png  # only these, in both colors
    target/release/smolcade test experiments/smolony/look

The same models always give the same files, byte for byte: checked with two full runs on one Mac with
Node 25, with 8 and with 5 threads.

## What there is

| | |
|---|---|
| Settler | walk, chop (also the fight), mine, build, forage, farm, fall |
| Musketeer | walk, shoot, fall |
| Pikeman | walk, stab, fall |
| Cavalry | walk, strike, fall |
| Ranger | walk, kneel and shoot, fall |
| Siege gun, with a crew of two | walk, shoot and load, fall |
| Buildings | town center, house, barracks, farm, foundry, blockhouse: started, half built, done, damaged, ruin. The town center is never built, so it has the last three, and the same three again for a Province |
| On buildings | flags, mill sails, chimney smoke, fire, black smoke |
| Land | grass, paths, river, trees, woods, berries, gold, rocks of 2 to 4 by 2 to 5 cells, and small things such as a well, carts and fences |
| Screen | 26 icons, 4 goods, buttons, bars, paper, rings, places to build, cover |

All people and their actions are drawn in 8 directions. The list was checked against `games/smolony` on main
and against the first step of the deeper rules (`feat/smolony-charter`, not merged).

## Files

- `make.mjs` draws, `sprites.mjs` lists what to draw, `render.mjs` is the renderer, `pack.mjs` fills the images.
- `people.mjs`, `models.mjs`, `icons.mjs`, `effects.mjs`, `ground.mjs` and `materials.mjs` are the models.
- `art.lua` and the sprites in `game.json` are written by `pack.mjs`. Do not change them by hand.
- `land.lua` draws the land of any map, and `pictures.lua` puts pictures on it. The game can take both, with `art.lua`.
- `main.lua` shows either `scene.lua`, the sample, or `large.lua`, a large random map. `people.lua`, `buildings.lua` and
  `field.lua` (the rows with every action) belong to the scene.

**Team colors.** Cloth, flags and roofs are painted in magenta, and the engine puts the entity's `color` there.
The scene uses `#3b79f8` and `#f04026`. Magenta cannot be mixed with yellow or skin without a pink rim. So where cloth
meets something else, the pixels on the edge are stored as neutral grey of the same brightness. All other pixels of
colored pictures are kept free of magenta, so that bricks, barrels and red scarves do not change.

**Sprites.** A direction is part of the name: `settler_walk_0` looks right, `_2` down, `_4` left, `_6` up. For
each sprite `art.lua` gives its size `w`, `h` in game units and the place of the feet `x`, `y`. Buildings also have `foot`
(the ground they cover) and the places of `flag`, `smoke`, `fire` and `sails`. `pictures.lua` shows how to use this.

## Drawing the land of a map

The game makes the map, and `land.lua` only draws it. It never moves or adds anything that stands in the way.

```lua
local land = require("land")
land.start({
  w = 1600, h = 1440, seed = 7,
  things = { { kind = "wood", x = 90, y = 70, columns = 2, rows = 2 } }, -- x, y is the middle
  buildings = { town, house },                 -- tables with kind, x, y
  roads = { { town, house }, { town, { x = 700, y = 300 } } },
  river = { { 0, 300 }, { 1600, 380 } }, fords = { { x = 700, y = 330 } }, -- both optional
})
```

| | |
|---|---|
| `land.start(map)` | Clears the old land and draws this one |
| `land.update()` | Every tick, after the camera has moved: the waves |
| `land.left(thing, 0.5)` | A wood or bush gets smaller as it is used |
| `land.used_up(thing)` | It disappears, and leaves stumps or pebbles |
| `land.add(thing)` | A new thing |
| `land.build(building)` | The yard of a new building, and a path to the nearest path |
| `land.unbuild(building)` | Takes both away, unless another path begins there |
| `land.road(a, b)` | One more path. Returns its points for people to walk on, or nil if there is no way |
| `land.lines` | The points of the paths in `roads`, in the same order. `false` if there is no way |
| `land.room(kind)` | How far a building and its yard reach left, up, right and down of its `x`, `y`. Keep other things out |
| `land.on_road(x1, y1, x2, y2)` | If a path crosses this box |

- Kinds are `wood`, `food`, `gold`, `rock`, `tree` (one tree), or a sprite such as `well`.
- The game keeps the tables it hands over: the same table goes to `left`, `used_up` and `unbuild`.
- The game draws the building itself. A building's `x`, `y` is the place of its feet in `art.lua`.
- Looks come from `seed` and never from `math.random`, so a match does not depend on them.
- Paths go around everything, and cross water only at fords. They do not stop people from walking elsewhere.

## Measured

| | |
|---|---|
| Pictures | 276 sprites, 1330 frames |
| In memory | 124 MB for both colonies (the target was about 90. It was 107 before the siege gun and the Province). The siege gun is drawn a little coarser than the others, else it would be 131 |
| To load | 18.8 MB (the target was 16, and it was 16.0 before) |
| Largest image | 4096 by 1053 |
| Entities in the sample | 477 at most, of 1000 allowed (948 before still pictures were placed) |
| Large map, 1600 by 1440 | Land and buildings: 202 entities, at most 211 on 40 maps. With up to 283 people, and smoke: at most 567 |
| Placed on it | About 1840 still pictures, at most 1921, of 10,000 allowed |
| Work per tick | 0.33 ms in Chromium for the sample, 0.50 ms for the large map. Plus 0.10 to 0.14 ms to list what to draw |
| Making a large map | 25 to 50 ms, in one tick. At least 1 of the 5 million Lua instructions of a tick was left on 200 maps |
| Drawing | About 4 ms at 1280 pixels wide, 7 ms at 2560. The 1.3 and 3.4 ms given here before were wrong: the pictures had not arrived yet |
| Speed | 60 fps in headless Chromium on an M1 Max with its graphics chip (Metal), at 1280, 2560 and 3840 pixels wide. The slowest of 600 frames took 16.8 ms, on the large map too |

`settlers.png` is 1280 by 3477 and 2.0 MB, `soldiers.png` 3968 by 3282 and 5.5 MB, `guns.png` 1408 by 2307 and
2.2 MB, `buildings.png` 3968 by 1285 and 3.3 MB, `land.png` 4096 by 1053 and 5.3 MB, and `screen.png` 1664 by 560 and 0.6 MB.

**Not tested:** the real game with this land, phones, Safari, Firefox, computers without a graphics chip, and the art program on other systems.

## What moving the game needs

- **Room.** Buildings are turned and cover more ground than the cells of today, where a cell is 10 units.
  `foot` in `art.lua` tells how much. The map must be larger, with a camera that moves.
- **Order.** Everything must be drawn by its feet: `layer = y`.
- **The work of one tick.** Map and land are made in the same tick. See the table above: a much larger map, or one with
  many more paths, may need two ticks.
- **Buildings on paths.** A path does not move when something is built on it. `land.on_road` tells the game.

## Known weak points

- Shadows add up where two meet, and fall flat over whoever stands behind.
- The dead vanish at once after 7 seconds, since the engine has no opacity to let them fade.
- People get a little soft at the closest zoom on a sharp screen: they have 4 image pixels per unit, to save memory.
- Two of the fires on the damaged house nearly touch.
- `woman` in `people.mjs` can only walk, and is left out of the images.
