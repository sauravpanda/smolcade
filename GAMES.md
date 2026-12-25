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
With `text`, only the text shows: above all rectangles, centred, `h` pixels tall or smaller to fit `w`.
Declare every entity here; hide unused ones with `"visible": false`.

## main.lua: what happens

Define `function update()`. It runs once per tick, 60 ticks per second.
After each update the engine adds `vx`, `vy` (pixels per tick) to `x`, `y`.

| API | Meaning |
|---|---|
| `entities.ball.x` | Read or set `x y w h vx vy color visible text` |
| `state.score = 0` | Your own values. Keep all that changes here, for tests and `sim` to see |
| `input.down("up")` | Held now. Buttons: `up down left right a b` |
| `input.pressed("a")` | Only on the tick it goes down |
| `input.pointer()` | `x, y` while touching or mouse button held, else `nil`. Can be off screen |
| `hit(a, b)` | Do two entities overlap? Ignores `visible` |
| `emit("bounce")` | Record an event for tests and `sim` |
| `screen.w`, `screen.h` | Screen size |
| `math.random(lo, hi)` | Seeded: same seed, same game |
| `print(...)` | Debug output, shown by `sim` |

Standard `math`, `string`, `table`, `utf8`, `pairs` and `ipairs` work. There is no `os`, `io`, `require`, `string.pack`, `string.dump`, `__gc` or `__mode`, and `%p` prints `(hidden)`.
Unknown names are errors, so declare variables with `local`.

## tests.lua: how you know it works

```lua
test("holding up stops the paddle at the top", function()
  step(120, "up")          -- hold a button for 120 ticks
  assert(entities.player.y == 0)
  assert(event_count("bounce") == 0)
end)
```

Each test starts a fresh game with seed 1. `step(30)` holds nothing, `"up+a"` holds two buttons,
`"@160,90"` touches x 160, y 90, and `"@160,90+a"` does both.

## The loop

1. `smolcade check <game>` finds typos and crashes.
2. `smolcade test <game>` checks the gameplay.
3. `smolcade sim <game> --ticks 300 --input up:60,none:30,@160,90:60 --ascii` shows what happened.
