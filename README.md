# Smolcade

A small, deterministic 2D game engine built for AI agents to write games with.
The engine is Rust. A game is a JSON file, a Lua script and gameplay tests.

    cargo run -- check games/pong
    cargo run -- test games/pong
    cargo run -- sim games/pong --ticks 300 --input up:60,none:30 --ascii

Status: early. The headless engine and a basic browser player work.
To write a game, read [GAMES.md](GAMES.md). `games/lawn` is its example, and
`games/pong` is a second one.

## Browser build

The build needs [WASI SDK 34](https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-34)
for Lua's C library. Nothing else in the repository does.

    rustup target add wasm32-unknown-unknown
    WASI_SDK_PATH=/path/to/wasi-sdk crates/web/build.sh
    python3 -m http.server 8000 --bind 127.0.0.1

Open http://127.0.0.1:8000/crates/web/ to play Pong, or add `?game=<folder>` for
another game in `games/`. Move with the arrow keys or WASD. `a` is Z or Space and
`b` is X. Touch or hold the mouse button to point.

The browser must support the standard WebAssembly exception instructions
(`exnref`).
