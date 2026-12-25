//! Plays one Smolcade game for the hidden checks, one JSON request per line.
//!
//!     {"n": 10, "input": "up+a", "trace": false}
//!
//! runs 10 ticks and answers with the state after them (after each one with
//! `trace`) and what is on screen.
use serde_json::{Value, json};
use smolcade_core::{Error, Game, Input};
use std::io::{BufRead, Write};

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let mut game = load(&args[1], &args[2]);
    let mut out = std::io::stdout().lock();
    for line in std::io::stdin().lock().lines() {
        let request: Value = serde_json::from_str(&line.unwrap()).unwrap();
        let answer = match &mut game {
            Ok(game) => play(game, &request),
            Err(e) => Err(Error(e.to_string())),
        };
        let answer = answer.unwrap_or_else(|e| json!({ "error": e.to_string() }));
        writeln!(out, "{answer}").unwrap();
        out.flush().unwrap();
    }
}

fn load(dir: &str, seed: &str) -> Result<Game, Error> {
    let read = |file: &str| {
        std::fs::read_to_string(format!("{dir}/{file}")).map_err(|e| Error(format!("{file}: {e}")))
    };
    Game::new(
        &read("game.json")?,
        &read("main.lua")?,
        seed.parse().unwrap(),
    )
}

fn play(game: &mut Game, request: &Value) -> Result<Value, Error> {
    let input = Input::parse(request["input"].as_str().unwrap_or("none"))?;
    let mut states = vec![];
    for _ in 0..request["n"].as_u64().unwrap_or(0) {
        game.tick(input)?;
        if request["trace"] == true {
            states.push(game.state()?);
        }
    }
    if request["trace"] != true {
        states.push(game.state()?);
    }
    let world = game.world();
    Ok(json!({
        "states": states,
        "screen": { "size": world.size, "background": world.background, "entities": world.entities },
    }))
}
