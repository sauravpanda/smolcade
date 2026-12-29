# The pictures of Wickwork

All of them were made for this project, with nothing from other games or art packs.
`experiments/factory/look/` draws them and writes the PNG files, `art.lua` and `game.json` here:

- `land.png`: the bay, the fields of wax, sand and ore, rocks, the pier, the lighthouse and the lamps on the water.
- `works.png`: belts in 28 shapes, crossings, machines and goods.
- `screen.png`: bars, buttons, icons and signs.

Machines, goods and the lighthouse are 3D shapes (`shapes.mjs`), lit by the renderer of Smolony. Belts,
ground, signs and buttons are painted from formulas (`flat.mjs`).
