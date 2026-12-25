# Smolcade plan

Smolcade is a 2D game engine for AI agents: write a game, run it, read what
happened and fix it, all as text. This file tracks what is next and why.

## Rules that shape every change

- Game authors see three small files and never touch Rust.
- The same inputs give the same result, on every platform.
- `GAMES.md` stays small enough for a cheap model to read in full.
- `smolcade-core` has no file system, clock or OS access. The CLI and the
  browser player are thin shells around it.

## 0. Ownership

- [x] Engine in the main checkout, with licences and package metadata
- [x] `cargo publish --workspace --dry-run` passes
- [ ] First commit pushed to GitHub, CI green
- [x] `smolcade` and `smolcade-core` 0.0.1 published to crates.io
- [ ] `smolcade` claimed on npm, when the browser package exists

Publishing makes the source public for good, even while the GitHub repository
is private. crates.io forbids crates that only reserve a name, so publish the
working engine, not an empty placeholder.

## 1. Native engine and Pong: done

## 2. Pong in the browser: next

Do these in order. The first two decide whether the approach works.

1. **Build the core for `wasm32-unknown-unknown`.** Needs the WASI SDK: without
   it the build stops at a missing `string.h`. mlua documents this target, and
   needs WASI imports from the page, Wasm exceptions and a shared allocator.
   Done when one Pong tick runs in a browser. If it does not work, try
   Emscripten next, then a Lua written in Rust.
2. **Close the known determinism gap.** Lua's `^` operator calls the platform's
   C `pow`, unlike `math.sin` and friends, which already use `libm`. Route it
   through `libm`, and check how numbers are turned into text (`..`,
   `string.format`) for the same problem.
3. **Prove web and native match.** Record `sim` hashes for several input
   scripts and seeds. Run them natively on macOS and Linux and in a browser, in CI.
4. **Draw and play.** Canvas drawing for rectangles and text, a fixed 60 ticks
   per second whatever the display rate, keyboard, and touch.
5. **Close the tooling gap.** `sim --input` and `step` cannot send pointer input,
   so agents cannot test touch controls yet.

Done when Pong plays on a phone and every recorded hash matches.

## 3. Benchmark against Phaser

- About 10 games, each built by the same small model with each engine.
- Same prompts, token limit and number of attempts. Several runs per game.
- Pass or fail comes from checks written before any run, not from the agent's
  own tests.
- Measure success rate, tokens used and number of fixes.
- Choose games that need only what Smolcade has at that point, and say so in
  the results. Otherwise missing features decide the outcome.

Agree on what counts as success before running it. Suggested bar: at least 20
percentage points higher success rate, or equal success with half the tokens.
If neither holds, change the design before adding features.

## 4. Platformer and top-down shooter

- Create and remove objects during play, in an order that stays repeatable.
- Decide on collision help for platforms, then sprites and sound, only as these
  two games need them.

## 5. First public release

- Playable demo online, `cargo install smolcade`, public repository.

## 6. Android and iOS apps: later

Out of scope for now: 3D, a visual editor and consoles.

## Open decisions

| Decision | Suggestion |
|---|---|
| Benchmark success bar | The one in milestone 3 |
| Target dates | Set them after milestone 2, step 1, the largest unknown |
| Who can see the code | Decide before publishing, which makes it public |
