# Writing a Smolcade game

A game is a folder with three files. This page is the whole manual, and its three
examples form one complete game.

## game.json: what exists at the start

```json
{
  "name": "Lawn",
  "size": [320, 180],
  "background": "#101820",
  "entities": {
    "mower": { "pos": [152, 90], "size": [16, 16], "color": "#ffb703" },
    "score": { "pos": [120, 8], "size": [80, 12], "text": "0" }
  }
}
```

Entities need `pos` (top-left corner) and `size`. Optional: `velocity`, `color`, `visible`, `text`, `layer`, `sprite`, `frame`, `fixed`.
Y grows downward. Entities are drawn as rectangles in name order, later names on top (`a10` before `a2`).
With `text`, only the text shows: above all rectangles, centred, `h` pixels tall or smaller to fit `w`.
A higher `layer` (0 if not set) covers all of a lower one, text too. For a view from above, set it to `y`.

For pictures, put a PNG file in the folder and name its parts in `game.json`. `at` and `size` are in image pixels:

```json
  "image": "art.png",
  "sprites": {
    "hero": { "at": [0, 0], "size": [32, 32], "frames": 8, "columns": 4 },
    "grass": { "at": [0, 64], "size": [64, 64], "tile": [32, 32] }
  },
```

An entity with `sprite = "hero"` shows it stretched to `w` by `h`. `frame` counts from 0, to the right and then down
after `columns`. A sprite with `tile` repeats at that size in game pixels. `"font": "serif"` or `"sans"` changes all text.
For pixel art, `"pixelated": true` next to `image` keeps its pixels sharp.
A sprite can have its own file: `"image": "people.png"` in the sprite. With `"recolor": true`, what is pure magenta in it, from
`#ff00ff` to dark, takes the entity's `color`, so all teams share one picture.

Ground, paths and rocks that never move need no entities: `place` puts up to 10,000 pictures below all entities.

## main.lua: what happens

Create grids and other repeated entities in a loop, not in `game.json`.

```lua
-- Arrows drive the mower. `a` sows grass where the mower stands.
local mower, score = entities.mower, entities.score
local SPEED = 2
state.mowed, state.grown = 0, 0

local function grow(x, y)
  state.grown = state.grown + 1
  return create("grass" .. state.grown, { x = x, y = y, w = 14, h = 14, color = "#2a9d8f" })
end

for row = 0, 7 do
  for column = 0, 15 do grow(32 + column * 16, 36 + row * 16) end
end

local function drive(dx, dy)
  mower.x = math.max(0, math.min(screen.w - mower.w, mower.x + dx))
  mower.y = math.max(0, math.min(screen.h - mower.h, mower.y + dy))
end

function update()
  if input.down("left") then drive(-SPEED, 0) end
  if input.down("right") then drive(SPEED, 0) end
  if input.down("up") then drive(0, -SPEED) end
  if input.down("down") then drive(0, SPEED) end
  for name, e in pairs(entities) do
    if name:find("^grass") and hit(e, mower) then
      remove(e)
      state.mowed = state.mowed + 1
      emit("mow")
    end
  end
  if input.pressed("a") then grow(mower.x, mower.y) end
  score.text = state.mowed
end
```

`update()` runs once per tick, 60 ticks per second.
After each update the engine adds `vx`, `vy` (pixels per tick) to `x`, `y`.
Leave them at 0 for what must stop at walls and floors, and use `move`. With gravity in `state.vy`:

```lua
local _, stop = move(player, dx, state.vy, "wall")   -- the floor is a wall too
state.grounded = stop ~= nil and state.vy > 0
if stop then state.vy = 0 end
```

A world can be larger than the screen. `camera.x` and `camera.y` say which position in the world is at the top left of the screen.
At `camera.zoom = 2` the world looks twice as large. To follow the player, but not past the edges of the world:

```lua
camera.x = math.max(0, math.min(WORLD_W - screen.w / camera.zoom, player.x - screen.w / 2 / camera.zoom))
```

Give scores and buttons `fixed = true`: they stay in place on the screen, above the world. `hit` cannot compare them with the world.

A long game can have more Lua files next to `main.lua`. End `units.lua` with `return Units`, a table with its functions.
Write `local Units = require("units")` at the top of each file that uses it. Two files cannot require each other.

| API | Meaning |
|---|---|
| `entities.ball.x` | Read or set `x y w h vx vy color visible text layer sprite frame fixed`. A new `sprite` starts at frame 0; `""` is a rectangle again. No fields of your own: use `state.hp[name]`. A name that does not exist is an error: ask `exists("ball")` first |
| `create(name, { x=, y=, w=, h= })` | Add an entity and return it. Also takes the other fields. Names must be unique; at most 1000 entities |
| `place("rock", { x=, y=, w=, h= })` | Add a still picture of a sprite below all entities, whatever their layer. Also takes `frame layer color`; in a layer, later ones are on top. Returns a number for `remove`. Nothing else sees it: for what is solid, keep your own table |
| `remove(e)` | Remove an entity or placed picture now. Using it afterwards is an error, but removing it again is not. Its name is free again |
| `exists(e)` | Is it there? Takes an entity or a name |
| `pairs(entities)` | All names and entities, in name order. You may create and remove inside the loop; new ones are not visited |
| `state.score = 0` | Your own values. Keep all that changes here, for tests and `sim` to see. Holds numbers, strings, booleans, entities and tables. Table keys must be strings or whole numbers, not entities |
| `input.down("up")` | Held now. Buttons: `up down left right a b` |
| `input.pressed("a")` | Only on the tick it goes down |
| `input.pointer()` | `x, y` while touching or mouse button held, else `nil`. Can be off screen. Like `x` and `y` of entities, these print as `43.0`; `math.floor` gives `43` |
| `input.world_pointer()` | The same, as a position in the world |
| `hit(a, b)` | Do two entities overlap? Edges that only touch do not count. Ignores `visible` |
| `move(e, dx, dy, "wall")` | Move by `dx`, then by `dy`, up to the first entity whose name starts with `wall`, at any speed. Returns what stopped it each way, or `nil` |
| `emit("bounce")` | Record an event for tests and `sim` |
| `screen.w`, `screen.h` | Screen size |
| `math.random(lo, hi)` | Seeded: same seed, same game. In a browser each load has a new seed; `?seed=5` in the address fixes it |
| `print(...)` | Debug output, shown by `sim` |

Standard `math`, `string`, `table`, `utf8`, `pairs` and `ipairs` work. There is no `next`, `os`, `io`, `string.pack`, `string.dump`, `__gc` or `__mode`, and `%p` prints `(hidden)`.
Unknown names are errors, so declare variables with `local`.

## tests.lua: how you know it works

```lua
test("driving right mows the grass in the way", function()
  step(60, "right")
  assert(state.mowed == event_count("mow"))
  assert(state.mowed > 4, "mowed " .. state.mowed)
  assert(exists("grass1") and entities.mower.x == 272)
end)

test("each press of a sows once", function()
  step(1, "a")
  step(1, "a")   -- still held, so not another press
  assert(state.grown == 129)
  step(1)        -- let go
  step(1, "a")
  assert(state.grown == 130)
end)
```

Tests may also set entities and `state`. Each test starts a fresh game with seed 1. `step(30)` holds nothing, `"up+a"` holds two buttons,
`"@160,90"` touches x 160, y 90, and `"@160,90+a"` does both.
Touches are on the screen: an entity in the world is at `(e.x - camera.x) * camera.zoom`.
Two steps in a row with the same button or touch are one long press. Put `step(1)` between them to let go.

## The loop

Write all three files, then run `smolcade check <game>`. It finds typos, looks for crashes in 3,000 ticks of random
buttons and touches, runs `tests.lua` and draws the screen as text. `smolcade test <game>` runs only the tests.

- For a closer look, `smolcade sim <game> --ticks 300 --input up:60,none:30,@160,90:60 --ascii`
  shows every entity and event after that input.
- For balance, write a player and run it with several seeds:
  `smolcade sim <game> --player player.lua --seed 2 --ticks 9000`.

```lua
-- player.lua: drives to the first grass that is left.
local mower = entities.mower

function play()
  for name, e in pairs(entities) do
    if name:find("^grass") then
      if e.x > mower.x + 8 then return "right", 4 end   -- what to hold, for how many ticks
      if e.x < mower.x - 8 then return "left", 4 end
      return e.y < mower.y and "up" or "down", 4
    end
  end
end
```

`play()` runs again when its last answer has run out. It sees copies of `entities` and `state`, so only its answers change the game.
It can `require` the game's files. `--skill quick` sets its global `skill`, so that one script can play in several ways.
