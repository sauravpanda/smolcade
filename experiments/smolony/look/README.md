# A new look for Smolony: one sample scene

One settlement, drawn from our own 3D models, to decide on the style before the whole game is
redrawn. Nothing was downloaded or copied. The real game in `games/smolony` is unchanged.

![The town](shots/town.jpg)
![The skirmish](shots/skirmish.jpg)

More: [river](shots/river.jpg), [farm](shots/farm.jpg), [closest zoom on a sharp screen](shots/close.jpg),
and [all three looks at the same screen size](shots/comparison.jpg).

## See it move

Build the engine for the browser (see the main README), then from the repository's root:

    python3 -m http.server 8000 --bind 127.0.0.1

Open http://127.0.0.1:8000/experiments/smolony/look/play.html. The camera moves by itself. Drag to
look around, and press Space or Z to change the zoom. `?at=5300` starts in the skirmish, `?fps` shows the speed.

    node experiments/smolony/look/make.mjs                     # draws everything again, in about a minute
    node experiments/smolony/look/make.mjs town,oak1 out.png   # only these
    target/release/smolcade test experiments/smolony/look

The same models always give the same `art.png`, byte for byte (checked on one Mac with Node 25).

## What changed from the first rendered look

- The camera has a true angle, so people are no longer stretched. Buildings are turned and show two sides.
- One sun from the left, with soft shadows and darker corners, for every picture.
- Shingles, bricks, logs and boards stand out of the walls instead of being painted on.
- People have joints, faces, hats and belts, and 8 steps in 8 directions. Their feet do not slide.
- Grass is made of single blades. Paths and the river are blots laid along a line by the game, so
  a random map can have them too.
- People are about 55 to 60 pixels tall in a window 1280 wide. They were about 30 before.

## Measured

| | |
|---|---|
| Image | 4096 by 3690, 9.7 MB as a file, about 60 MB in memory |
| Pictures | 57 sprites, 478 frames |
| Entities | 738 at most, of 1000 allowed. Up to about 305 are on the screen |
| Work per tick | 0.21 ms in Chromium, plus 0.6 ms to list what to draw |
| Speed | 60 fps in headless Chromium on an M1 Max, at 1280, 1920, 2560 and 3840 pixels wide |

One of the first runs gave 33 fps for its first 18 seconds. Later runs, also in the same order, did not
repeat it, and the cause is unknown. Without a graphics chip, drawing takes about 31 ms at 1280
pixels wide, so about 30 fps. Phones, Safari and Firefox were not tested.

## The whole game in this style

These are estimates from the sizes of the pictures here. Today's sample has 3 kinds of people, with
shots, falls and wood cutting only to the left and right.

| For both colonies | Frames | Million pixels |
|---|---|---|
| Settler: walk, 3 kinds of work, fall | 512 | 14 |
| Musketeer: walk, shoot, fall | 320 | 9 |
| Pikeman: walk, stab, fall | 320 | 9 |
| Cavalry: walk, strike, fall | 320 | 18 |
| Buildings, 6 kinds with 2 stages of building | 36 | 3 |
| Land, trees, rocks, smoke, buttons | about 150 | 5 |
| Total | about 1,650 | about 58 |

That is about 230 MB in memory and 40 MB to load: **too much**. What brings it down:

1. Tint in the engine, so that both colonies share pictures: about 32 million pixels.
2. People at 4 image pixels per unit instead of 5: about 22 million pixels, 90 MB in memory, 16 MB to load.
   They get a little softer on sharp screens at the closest zoom.
3. Several images for one game. One image of that size may be too large for phones.

Without engine changes, a smaller set also works: 4 kinds of work and attacks in 4 directions, and no fading.

The work, in order: tint and several images in the engine; pikeman, cavalry and the other kinds of
work as models; building stages, damage and fire; the remaining buildings; rocks in the shapes of
the map; buttons and icons in the same style; then the change of `games/smolony` itself, with a
larger world, a moving camera and sorting by the feet. The last step is the largest, because the map
of today fits one screen and buildings there stand straight on square cells, while these are turned.

## What the engine lacks

Ordered by how much each would help. The scene works without them.

1. **Tint or team colors.** Half the pictures of people and buildings would do.
2. **Several images**, loaded when needed. Now one file holds everything.
3. **Opacity.** Here the fading of the dead, smoke and shadows is drawn into extra frames. It would also allow
   fog of war, and trees that turn clear when somebody stands behind them.
4. **Shadows that do not add up.** Where two shadows meet it gets too dark, and a shadow falls flat over
   whoever stands behind. A way to draw all shadows together below the people would fix both.
5. **Still pictures drawn once.** Grass, paths and river take several hundred entities, which are
   drawn again in every frame. A larger map would pass the limit of 1000.
6. **Multiply and add** as ways to draw, for warmer light, water glints and flashes.
7. **Rotation and mirroring**, for shots, debris and mill sails. Not for people: mirrored light comes from the wrong side.
8. **Zoom with the mouse wheel or two fingers.** Now it needs a button.

## Known weak points

- Soldiers' hats are dark and busy at the farthest zoom.
- Oaks look a little like cauliflower up close.
- The marching soldiers overlap for a moment when they turn around, since nothing keeps people apart here.
- Dead raiders lie still for 7 seconds and then fade in two steps, not smoothly.
