# Smolcade

A small, deterministic 2D game engine built for AI agents to write games with.
The engine is Rust. A game is a JSON file, a Lua script and gameplay tests.

    cargo run -- check games/pong
    cargo run -- test games/pong
    cargo run -- sim games/pong --ticks 300 --input up:60,none:30 --ascii

Status: early. The headless engine works; the browser player is next.
To write a game, read [GAMES.md](GAMES.md).
