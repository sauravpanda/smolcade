# The pictures of Second Helping

All of them were made for this project, with nothing from other games or art packs.
`experiments/pudding/look/` draws them and writes the PNG files, `art.lua` and `game.json` here:

- `food.png`: the pudding in 16 turns and 4 moods, the leftovers, and the glow of the sky.
- `things.png`: everything to bump into, the spoon, and dust.
- `back.png`, `hills.png`: ground, scenery, the sundae and the hills of the five lands.
- `screen.png`: the name, the shop and its buttons.

Puddings, things and scenery are 3D shapes (`models.mjs`), lit by a small renderer for things seen from the
side (`render.mjs`). Sky, hills, ground, dust and buttons are painted from formulas (`flat.mjs`).
Leftovers and the glow take the color of their entity, so one picture serves for all flavors and lands.
