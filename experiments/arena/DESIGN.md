# Kettle Clash: design

Two wind-up kettles fight on a kitchen table. Each is driven by a small Lua script, a bot, or by a
person. A match lasts at most 90 seconds. Health and steam are the only two numbers to watch.

## Rules

Steam pays for everything and comes back slowly. The three things to do with it beat each other in a circle:

- **Shoot** a drop of boiling water from the spout. It flies straight, so distance gives time to dodge.
- **Shield** with the lid. It stops shots from the front and wins back some steam, but slows the kettle
  and uses up steam. Shield beats shoot.
- **Dash** a short way in a straight line. Ramming hurts, and cracks a lid: its owner is stunned.
  Dash beats shield. A dash that misses leaves the kettle tired, so stepping aside and shooting beats dash.

From second 55 the edge of the table gets hot and the cool part shrinks, so nobody can hide until the end.
At 90 seconds the healthier kettle wins. Equal health, or both falling in the same tick, is a draw.

## Equal sides

An arena looks the same after half a turn. Each kettle lives in coordinates of its own, in which it starts
on the left; the other one is always "minus x, minus y" away. All rules run on both kettles from the same
moment, then both change. So swapping the sides gives exactly the same match, half a turn round, down to the last
bit. The seed sets the start position (the same for both) and the random numbers of each bot. Only when a bot fights
itself do the two start differently, or they would mirror each other for ever.

## Bots

A bot is one file that returns `{ name, about, think }`. `think(view)` runs 10 times a second and
returns `{ move, aim, act }`. The view is a new copy each time. `view.memory` belongs to the bot and is
empty when a match starts. `BOTS.md` is the whole manual.

What keeps a bot in its place, all in Lua:

- While a bot runs, the global table is empty. The bot finds only copies of `math`, `string`, `table`, `utf8`
  and a few functions. `state`, `entities`, `input` or a forgotten `local` give an error that says what to do.
- A bot thinks last in a tick, and never two in one tick. So when the engine stops a script after 5,000,000
  instructions, it hits only that bot. Bots have no `pcall`, so they cannot catch it.
- An error or a wrong answer costs that turn; 10 of them, or one turn with too much work, lose the match.

What Lua alone cannot do is listed in `README.md`.

## Files

`maps.lua` arenas, ways around walls. `rules.lua` a match, without any picture. `bots.lua` runs bots.
`screen.lua` draws. `main.lua` chooses and connects. The tournament uses the first three without the screen, and
checks a sample against the real game.
