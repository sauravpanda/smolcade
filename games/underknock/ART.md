# The pictures of Underknock

All of them were made for this project, with nothing from other games or art packs.
`experiments/underknock/look/` draws them and writes the PNG files, `art.lua` and `game.json` here:

- `earth.png`: six kinds of earth, the walls behind them, 47 edges for each, and the ragged ends of three layers.
- `dark.png`: 14641 small squares of darkness, one for each mix of light in four corners.
- `things.png`: the pod, its echo, the crew, 20 finds, stones, worms, fire, water, bad air and sparks.
- `room.png`: the room at the bottom.
- `sky.png`: the evening sky.
- `screen.png`: bars, buttons, icons and signs.

The pod, the finds, the crew and the room are 3D shapes (`models.mjs`), lit by the renderer of Smolony.
Earth (`earth.mjs`), light, sky, water and buttons (`flat.mjs`) are painted from formulas.
