# The new look for Smolony: all pictures

Every unit, action, building and button of Smolony, drawn from our own 3D models. Nothing was
downloaded or copied. The real game in `games/smolony` is unchanged: moving it to these pictures comes next.

![A town](shots/town.jpg)
![A battle](shots/battle.jpg)

More: [people](shots/people.jpg), [buildings and their stages](shots/buildings.jpg), [river](shots/river.jpg),
[buttons](shots/buttons.jpg), [closest zoom on a sharp screen](shots/close.jpg),
and [both colors, enlarged](shots/colors.jpg).

## See it move

Build the engine for the browser (see the main README), then from the repository's root:

    python3 -m http.server 8000 --bind 127.0.0.1

Open http://127.0.0.1:8000/experiments/smolony/look/play.html. The camera moves by itself. Drag to look
around, press Space for the zoom and X for the buttons. `?at=1700` starts in the battle, `?at=5300` at the rows
with every action, and `?fps` shows the speed.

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
| Buildings | town center, house, barracks, farm: started, half built, done, damaged, ruin. The town center is never built, so it has the last three |
| On buildings | flags, mill sails, chimney smoke, fire, black smoke |
| Land | grass, paths, river, trees, woods, berries, gold, rocks of 2 to 4 by 2 to 5 cells, and small things such as a well, carts and fences |
| Screen | 16 icons, 4 goods, buttons, bars, paper, rings, places to build, cover |

All people and their actions are drawn in 8 directions. The list was checked against `games/smolony` on main
and against the first step of the deeper rules (`feat/smolony-charter`, not merged).

## Files

- `make.mjs` draws, `sprites.mjs` lists what to draw, `render.mjs` is the renderer, `pack.mjs` fills the images.
- `people.mjs`, `models.mjs`, `icons.mjs`, `effects.mjs`, `ground.mjs` and `materials.mjs` are the models.
- `art.lua` and the sprites in `game.json` are written by `pack.mjs`. Do not change them by hand.
- `main.lua` and the other Lua files are the scene.

**Team colors.** Cloth, flags and roofs are painted in magenta, and the engine puts the entity's `color` there.
The scene uses `#3b79f8` and `#f04026`. Magenta cannot be mixed with yellow or skin without a pink rim. So where cloth
meets something else, the pixels on the edge are stored as neutral grey of the same brightness. All other pixels of
colored pictures are kept free of magenta, so that bricks, barrels and red scarves do not change.

**Sprites.** A direction is part of the name: `settler_walk_0` looks right, `_2` down, `_4` left, `_6` up. For
each sprite `art.lua` gives its size `w`, `h` in game units and the place of the feet `x`, `y`. Buildings also have `foot`
(the ground they cover) and the places of `flag`, `smoke`, `fire` and `sails`. `pictures.lua` shows how to use this.

## Measured

| | |
|---|---|
| Pictures | 215 sprites, 995 frames |
| In memory | 92 MB for both colonies (the target was about 90) |
| To load | 14.3 MB (the target was 16) |
| Largest image | 4096 by 1053 |
| Entities | 948 at most, of 1000 allowed. Up to about 230 are on the screen |
| Work per tick | 0.37 ms in Chromium, plus 0.18 ms to list what to draw |
| Drawing | 1.3 ms at 1280 pixels wide, 3.4 ms at 2560 |
| Speed | 60 fps in headless Chromium on an M1 Max with its graphics chip (Metal), at 1280, 2560 and 3840 pixels wide. The slowest of 600 frames took 16.8 ms |

`settlers.png` is 1280 by 3477 and 2.0 MB, `soldiers.png` 3328 by 3079 and 4.4 MB, `buildings.png` 2304 by 1414 and
2.1 MB, `land.png` 4096 by 1053 and 5.3 MB, and `screen.png` 1536 by 554 and 0.5 MB.

**Not tested:** phones, Safari, Firefox, computers without a graphics chip, and the art program on other systems.

## What moving the game needs

- **Room.** Buildings are turned and cover more ground than the cells of today, where a cell is 10 units.
  `foot` in `art.lua` tells how much. The map must be larger, with a camera that moves.
- **Order.** Everything must be drawn by its feet: `layer = y`.
- **Entities.** Grass, paths and the river take several hundred here. The game must use fewer, or the engine
  must draw still pictures once.
- **The map has no river and no paths yet.** Both are blots laid along a line (`land.lua`), so a random map can have them.

## Known weak points

- Shadows add up where two meet, and fall flat over whoever stands behind.
- The dead vanish at once after 7 seconds, since the engine has no opacity to let them fade.
- People get a little soft at the closest zoom on a sharp screen: they have 4 image pixels per unit, to save memory.
- Two of the fires on the damaged house nearly touch.
- `woman` in `people.mjs` can only walk, and is left out of the images.
