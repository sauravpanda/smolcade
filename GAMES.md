# Writing a Smolcade game

A game is a folder with three files. See `games/pong` for a full example.

## game.json: what exists

```json
{
  "name": "Pong",
  "size": [320, 180],
  "background": "#101820",
  "entities": {
    "ball": { "pos": [157, 87], "size": [6, 6], "velocity": [2, 0], "color": "#ffffff" },
    "score": { "pos": [140, 8], "size": [40, 12], "text": "0" }
  }
}
```

Entities need `pos` (top-left corner) and `size`. Optional: `velocity`, `color`, `visible`, `text`.
Y grows downward. Entities are drawn as rectangles in name order, later names on top.
One with `text` shows only the text: above all rectangles, centred, `h` pixels tall or smaller to fit `w`.
Declare every entity here; hide unused ones with `"visible": false`.

## main.lua: what happens

Define `function update()`. It runs once per tick, 60 ticks per second.
After each update the engine adds `vx`, `vy` (pixels per tick) to `x`, `y`.

| API | Meaning |
|---|---|
| `entities.ball.x` | Read or set `x y w h vx vy color visible text` |
| `state.score = 0` | Your own values. Keep everything that changes here so tests and `sim` can see it |
| `input.down("up")` | Held now. Buttons: `up down left right a b` |
| `input.pressed("a")` | True only on the tick the button goes down |
| `input.pointer()` | `x, y` while touching or holding the mouse button, else `nil` |
| `hit(a, b)` | Do two entities overlap? Ignores `visible` |
| `emit("bounce")` | Record an event for tests and `sim` |
| `screen.w`, `screen.h` | Screen size |
| `math.random(lo, hi)` | Seeded: the same seed gives the same game |
| `print(...)` | Debug output, shown by `sim` |

Standard `math`, `string`, `table`, `utf8`, `pairs` and `ipairs` work. There is no `os`, `io` or `require`. To keep games identical on every platform, `string.pack`, `string.dump`, `__gc` and `__mode` are not available either, and `%p` prints `(hidden)`.
Reading an unknown name is an error, so declare variables with `local`.

## tests.lua: how you know it works

```lua
test("holding up stops the paddle at the top", function()
  step(120, "up")          -- run 120 ticks holding a button ("up+a" for two)
  assert(entities.player.y == 0)
  assert(event_count("bounce") == 0)
end)
```

Each test starts a fresh game with seed 1.

## The loop

1. `smolcade check <game>` finds typos and crashes.
2. `smolcade test <game>` checks the gameplay.
3. `smolcade sim <game> --ticks 300 --input up:60,none:30 --ascii` shows what happened.
