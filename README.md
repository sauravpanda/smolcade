# Smolcade

A small, deterministic 2D game engine built for AI agents to write games with.
The engine is Rust. A game is a JSON file, a Lua script and gameplay tests.

    cargo run -- check games/pong
    cargo run -- test games/pong
    cargo run -- sim games/pong --ticks 300 --input up:60,none:30 --ascii

Status: early. The headless engine works; the browser player is next.
To write a game, read [GAMES.md](GAMES.md).

## Browser build

The core also runs in a browser. There is no drawing or input yet: the page runs
300 ticks of Pong and shows the state hash. The build needs
[WASI SDK 34](https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-34)
for Lua's C library. Nothing else in the repository does.

    rustup target add wasm32-unknown-unknown
    WASI_SDK_PATH=/path/to/wasi-sdk crates/web/build.sh
    python3 -m http.server 8000 --bind 127.0.0.1

Open http://127.0.0.1:8000/crates/web/ and compare with
`cargo run -- sim games/pong --ticks 300`. The browser must support the standard
WebAssembly exception instructions (`exnref`).
