# Writing a bot for Kettle Clash

A bot is one Lua file. It drives a kettle against another kettle. This page is all you need.

## A complete bot

```lua
-- Teaspoon: the example from BOTS.md. Copy it to start a bot of your own.
local function think(view)
  local me, foe, memory = view.me, view.foe, view.memory

  -- Walk to the foe, around the walls, until it is near and in sight.
  local dx, dy, distance = view.way(foe.x, foe.y)
  local in_sight = view.clear(foe.x, foe.y)
  local answer = { aim = { foe.x, foe.y }, move = { dx, dy } }

  if in_sight and distance < 100 then
    -- Near enough: walk around it, and change the direction now and then.
    if not memory.side or math.random(20) == 1 then memory.side = math.random(2) == 1 and 1 or -1 end
    answer.move = { -dy * memory.side, dx * memory.side }
  end

  if foe.state == "shielding" and distance < 80 and me.can_dash then
    answer.move = { dx, dy }
    answer.act = "dash"
  elseif in_sight and me.can_shoot then
    answer.act = "shoot"
  end
  return answer
end

return {
  name = "Teaspoon",
  about = "The example to copy for a bot of your own.",
  look = "teaspoon",
  think = think,
}
```

To add yours:

1. Save it as `games/arena/bot_yourname.lua` (small letters, digits and `_`).
2. Add `"yourname"` to the list `Bots.files` in `games/arena/bots.lua`.
3. Run `smolcade check games/arena`. It says if your file does not work.
4. Measure it against the others: `node experiments/arena/tournament.mjs 10 --bots yourname,earl,simmer --pairs`

`name` has up to 12 letters. `about` is one line for the menu. `look` is optional: `simmer`, `potlid`, `whistler`,
`drizzle`, `percolator`, `earl` or `teaspoon`.

## think(view)

Your function runs 10 times a second, every 6 ticks. (A tick is 1/60 second.) It gets a new `view` each time,
and returns a table. Its answer starts 6 ticks after the moment
that the view shows, and holds for 6 ticks. Both bots see the same moment and start together.

| Answer | Meaning |
|---|---|
| `move = { dx, dy }` | Walk in this direction. The length does not matter from 1 up; a shorter one is slower. Without it, or with `{ 0, 0 }`, you stand still. Along a wall or the edge you slide |
| `aim = { x, y }` | Turn the spout towards this place, at most 5 degrees a tick, also behind the lid. Without it you keep your aim |
| `act = "shoot"` | One drop where the spout points in that tick, even if it is still turning. Again as soon as you can while you keep saying it |
| `act = "shield"` | Hold the lid in front of the spout. It is up at once, and down at once without this |
| `act = "dash"` | Ram in the direction of `move`, or where the spout points without a `move`. The direction is fixed when the winding up starts |

All three are optional, and `{}` is an answer too. If you say `shoot` or `dash` and cannot, nothing happens and nothing is lost.

## The view

The middle of the table is `0, 0`. X grows to the right and y **downward**. The table goes from -232 to 232 and from -122 to 122.
**You always start on the left**, whichever side you are on: the game turns the view for you.

| Field | Meaning |
|---|---|
| `view.me` | You: `x y`, `vx vy` (pixels moved in the last tick), `aim_x aim_y` (direction of the spout, length 1), `health` (120 to 0), `steam` (0 to 100), `state`, and `can_shoot`, `can_dash`: could you, when this answer starts? |
| `view.foe` | The other one: the same, but without `steam`, `can_shoot` and `can_dash`. You always see it, even behind walls. While it winds up or dashes, its aim is where it goes |
| `view.shots` | A list of the foe's drops in the air: `x y vx vy` |
| `view.walls` | A list of walls: `left top right bottom`. They stop kettles and drops. There are three arenas, and the walls never move |
| `view.cool` | The part of the table that does not burn: `left top right bottom`. All of it until second 55 |
| `view.time`, `view.time_left` | Seconds since the start, and until the end |
| `view.memory` | Your own table. What you put in is there next time. Empty when a match starts |
| `view.clear(x, y)` | Could a drop fly from you to there, past the walls? It counts the size of the drop, but a kettle is wider. `view.clear(x1, y1, x2, y2)` asks for any two places |
| `view.way(x, y)` | Returns `dx, dy, distance`: the direction to walk to get there around the walls, and how far that way is |

`state` is one of `"ready"`, `"shielding"`, `"winding"`, `"dashing"`, `"tired"` or `"stunned"`. Only in the first two can you act.
How long a state lasts is in the next table, but not in the view: count in `view.memory` if you need it.

## The rules in numbers

| | |
|---|---|
| A kettle | A circle with radius 13, so a drop hits at 17 from the middle and a dash at 26. Kettles push each other apart. Walks 1.5 pixels a tick. Health 120, steam 100 |
| Steam | Comes back at 0.15 a tick (9 a second), but not while you shield |
| Shoot | Costs 13 steam, then 30 ticks until the next. The drop (radius 4) starts 18 pixels from your middle, flies 4.6 pixels a tick, and takes 3 health |
| Shield | Costs 0.42 steam a tick, and needs 5 to start. Stops drops that come from within 60 degrees of your aim, and each gives you 5 steam. You walk at half speed |
| Dash | Costs 30 steam. First 14 ticks of winding up: you stand still and point where you will go. Then 78 pixels in 13 ticks. Takes 12 health if it hits. Then you are tired for 24 ticks (8 after a hit): you walk at a third of the speed and can turn, but not act. A wall ends it early |
| Dash into a lid | The one who holds the lid towards the dash loses 8 health instead of 12, and is stunned for 48 ticks: it cannot walk, turn or act |
| Hot edge | From second 55 to 82 the cool part shrinks to 88 by 80 pixels. With your middle outside it you lose 9 health a second |

So a lid beats drops, a dash beats a lid, and stepping aside beats a dash.

**Winning:** the other one has no health left, or less than you after 90 seconds. Equal health is a draw.

## Good to know

- Drops are slow. Aim ahead: a drop needs `distance / 4.6` ticks, and `foe.vx, foe.vy` say where the foe goes in each.
- `math.random()` works and depends on the seed of the match, so the same match can be played again.
- Keep what changes in `view.memory`, not in a `local` at the top of the file. Those stay from one match to the next, and
  two copies of your bot share them.
- You have `math`, `string` (without `rep` and the pattern functions `find`, `match`, `gmatch`, `gsub`), `table` (without
  `move`), `utf8`, `pairs`, `ipairs`, `type`, `tostring`, `tonumber`, `select`, `error`, `assert` and `print`. `print` shows up to 5
  lines each time in `smolcade sim` and in the console of the tournament. There is no `require`, `pcall` or `setmetatable`.
- An error, or an answer that makes no sense, costs that turn: you stand still, and the screen says why. After 10 lost
  turns you lose the match. Thinking too long loses it at
  once: the limit is about 5,000,000 Lua instructions each time. A few thousand steps of a loop are nothing.
