# Smolcade

**A small 2D game engine built for AI agents to write games with.**

A game is text: one JSON file, some Lua, and tests. An agent can write it, play it and check it without
a screen. People play the same game in a browser. The engine is written in Rust.

**[Play the games at smolcade.com](https://smolcade.com)**

![A battle in Smolony: blue musketeers and cavalry attack a red town](docs/images/smolony-battle.jpg)

*Smolony, a strategy game in this repository. AI agents wrote its code and tests and made its pictures.*

> **Status: early.** The engine and the browser player work, but the format of games can still change.
> There is no sound yet.

## Why Smolcade

- **The same input always gives the same game.** With one seed and the same buttons, every run ends the same way:
  [0 of 900 reruns differed](EXPERIMENTS.md#1-does-the-same-game-always-replay-the-same-way) on our Mac. So a failed test can be
  repeated, and a fix can be proven.
- **It needs no screen.** An hour of Pong takes
  [about half a second](EXPERIMENTS.md#2-how-fast-is-it) to simulate. `check` draws the screen as text.
- **Tests are part of a game.** They press buttons, let time pass and look at the result, in a few lines of Lua.
- **Errors say what to do.** In a test with 1,000 typos in names,
  [every error gave the right line and listed the valid names](EXPERIMENTS.md#4-do-error-messages-help-fix-typos).
- **Scripts can play whole matches.** That is how Smolony was balanced:
  [420 matches](EXPERIMENTS.md#22-smolony-with-packs-of-shipments) at three levels of skill.
- **The browser plays the same game.** Firefox, and Safari on a Mac and in iPhone simulators, matched the native engine in
  [every game compared](EXPERIMENTS.md#12-real-browsers). Touch, mouse and keyboard work.
- **The manual is one page.** [GAMES.md](GAMES.md) is all an agent has to read.

**What we have not shown:** that agents do better with Smolcade than with another engine. In our latest small test
against Phaser, both made about as many correct games, and Smolcade used
[20% more tokens](EXPERIMENTS.md#15-fourth-pilot-14-new-and-longer-games). No real phone has been tested yet.

## Quick start

You need [Rust](https://rustup.rs) 1.88 or newer and a C compiler. Install the command from this repository, because the
version on crates.io is older:

```bash
cargo install --git https://github.com/sauravpanda/smolcade smolcade
```

Make a folder `catch` with three files. In this game you catch a falling apple.

`catch/game.json` says what exists at the start:

```json
{
  "name": "Catch",
  "size": [320, 180],
  "background": "#101820",
  "entities": {
    "apple": { "pos": [200, 0], "size": [10, 10], "velocity": [0, 2], "color": "#f72585" },
    "basket": { "pos": [140, 160], "size": [40, 10], "color": "#4cc9f0" },
    "score": { "pos": [120, 8], "size": [80, 12], "text": "0" }
  }
}
```

`catch/main.lua` says what happens, 60 times a second:

```lua
local apple, basket = entities.apple, entities.basket
state.score = 0

local function drop()
  apple.x, apple.y = math.random(0, screen.w - apple.w), 0
end

function update()
  if input.down("left") then basket.x = math.max(0, basket.x - 4) end
  if input.down("right") then basket.x = math.min(screen.w - basket.w, basket.x + 4) end
  if hit(apple, basket) then
    state.score = state.score + 1
    emit("catch")
    drop()
  elseif apple.y > screen.h then
    drop()
  end
  entities.score.text = state.score
end
```

`catch/tests.lua` says how you know it works:

```lua
test("moving under the apple catches it", function()
  step(15, "right")
  step(75)
  assert(state.score == 1, "score is " .. state.score)
end)

test("standing still misses it", function()
  step(90)
  assert(event_count("catch") == 0)
end)
```

Then look for mistakes, crashes and failed tests:

```bash
smolcade check catch
```

And see how it stands after some input, with the screen as text:

```bash
smolcade sim catch --ticks 60 --input right:15 --ascii
```

### With an AI agent

Give the agent [GAMES.md](GAMES.md), a description of the game you want, and leave to run `smolcade`. For example:

> Read GAMES.md. Write a game in `games/snake` where a snake eats apples and grows. Write tests for it, and run
> `smolcade check games/snake` until everything passes.

## Games in this repository

| Game | What it shows |
|---|---|
| [Smolony](games/smolony) | A strategy game with a computer opponent: pictures, a large map, a camera, several Lua files |
| [Second Helping](games/pudding) | Launch a pudding, buy upgrades, and hop off your own earlier throws |
| [Five More Minutes](games/snooze) | A tower defence game where you can turn back time |
| [Underknock](games/underknock) | Dig down, get home before the air runs out, and find out who knocks |
| [Wickwork](games/factory) | A small factory: belts, machines and nine goals |
| [Kettle Clash](games/arena) | Two scripts fight each other. [Write your own bot](games/arena/BOTS.md) in one file |
| [Platformer](games/platformer) | Gravity, walls and enemies |
| [Shooter](games/shooter) | Many objects that come and go |
| [Pong](games/pong) | A computer opponent in one short file |
| [Lawn](games/lawn) | The example from the manual |

![The rival town center burns in Smolony](docs/images/smolony-siege.jpg)

![Kettle Clash, two kettles fighting, and Wickwork, a small factory with belts](docs/images/new-games.jpg)

![Platformer, Shooter, Pong and Lawn](docs/images/small-games.png)

## Play in a browser

The browser build needs [WASI SDK 34](https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-34)
for Lua's C library. Nothing else in the repository does.

```bash
git clone https://github.com/sauravpanda/smolcade
cd smolcade
rustup target add wasm32-unknown-unknown
WASI_SDK_PATH=/path/to/wasi-sdk crates/web/build.sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open http://127.0.0.1:8000/crates/web/ for a list of the games and their controls. Touch screens get on-screen
buttons where a game needs them. To play your own game there, put its folder in `games/` and add it to `crates/web/games.js`, which says
how it is played and which buttons it uses.

Each load of a game starts with a random seed. Add `&seed=5` to the address of a game to always start it the same way.

`node crates/web/bundle.mjs` puts the page, the engine and the games into `target/demo`. Those are plain static
files that work from any path of a web server. It stops if the licence notice of anything in the engine is missing.
With `--draft` it goes on, for testing only.

The browser must support the standard WebAssembly exception instructions (`exnref`).

## More

- [GAMES.md](GAMES.md): how to write a game
- [EXPERIMENTS.md](EXPERIMENTS.md): what we measured, how, and how sure we are
- [PLAN.md](PLAN.md): what comes next
- [benchmark](benchmark/README.md): Smolcade against Phaser
- [apps/ios](apps/ios/README.md): the games as an iPhone app

## Licence

[MIT](LICENSE-MIT) or [Apache 2.0](LICENSE-APACHE), as you prefer.
