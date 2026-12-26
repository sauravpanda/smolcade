//! `sim --player`: a script that plays through input alone.

use std::{fs, path::PathBuf, process::Command};

const PONG: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../../games/pong");
const PLAYER: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/tests/players/pong.lua");

fn sim(game: &str, options: &[&str]) -> Result<serde_json::Value, String> {
    let output = Command::new(env!("CARGO_BIN_EXE_smolcade"))
        .args(["sim", game, "--json"])
        .args(options)
        .output()
        .unwrap();
    if output.status.success() {
        Ok(serde_json::from_slice(&output.stdout).unwrap())
    } else {
        Err(String::from_utf8(output.stderr).unwrap())
    }
}

#[test]
fn a_match_is_repeatable_and_its_input_plays_the_same_game() {
    for (skill, seed) in [("quick", "1"), ("quick", "2"), ("touch", "1"), ("", "3")] {
        let options = ["--ticks", "5000", "--seed", seed];
        let player = [&options[..], &["--player", PLAYER, "--skill", skill]].concat();
        let first = sim(PONG, &player).unwrap();
        assert_eq!(first, sim(PONG, &player).unwrap());
        let input = first["input"].as_str().unwrap();
        assert!(input.contains(if skill == "touch" { "@13," } else { "up:" }));
        let again = sim(PONG, &[&options[..], &["--input", input]].concat()).unwrap();
        assert_eq!(first["hash"], again["hash"], "{skill}, seed {seed}");
        assert!(again.get("input").is_none());
    }
}

#[test]
fn a_skilled_player_does_better() {
    let points = |skill| -> i64 {
        let play = |seed: u32| {
            let seed = seed.to_string();
            let options = ["--ticks", "5000", "--seed", &seed];
            let player = ["--player", PLAYER, "--skill", skill];
            let events = sim(PONG, &[options, player].concat()).unwrap()["events"].clone();
            let count = |name| {
                let events = events.as_array().unwrap().iter();
                events.filter(|event| event[1] == name).count() as i64
            };
            count("bounce")
        };
        (1..=3).map(play).sum()
    };
    let (quick, slow) = (points("quick"), points("slow"));
    assert!(quick > slow, "{quick} against {slow}");
}

/// Writes files into a folder of their own, and returns it.
fn folder(name: &str, files: &[(&str, &str)]) -> PathBuf {
    let folder = PathBuf::from(env!("CARGO_TARGET_TMPDIR")).join(name);
    let _ = fs::remove_dir_all(&folder);
    fs::create_dir_all(&folder).unwrap();
    for (file, text) in files {
        fs::write(folder.join(file), text).unwrap();
    }
    folder
}

#[test]
fn a_player_can_use_the_games_files_from_another_folder() {
    let json = r#"{"name": "t", "size": [80, 40], "entities": {}}"#;
    let main = "local units = require('units')
        state.units = { { x = 3 }, { x = 40 } }
        function update()
          local x = input.pointer()
          if x and x == units.last().x then state.found = true end
        end";
    let units = "return { last = function() return state.units[#state.units] end }";
    let game = folder(
        "player-game",
        &[
            ("game.json", json),
            ("main.lua", main),
            ("units.lua", units),
        ],
    );
    let player = "local units = require('units')
        function play() return '@' .. units.last().x .. ',5', 3 end";
    let player = folder("player-script", &[("clever.lua", player)]).join("clever.lua");
    let options = ["--ticks", "4", "--player", player.to_str().unwrap()];
    let report = sim(game.to_str().unwrap(), &options).unwrap();
    assert_eq!(report["state"]["found"], true);
    assert_eq!(report["input"], "@40,5:4");
}

#[test]
fn options_that_do_not_fit_together_are_errors() {
    for (options, expected) in [
        (
            vec!["--player", PLAYER, "--input", "up:5"],
            "Use either --input or --player",
        ),
        (vec!["--skill", "quick"], "--skill needs --player"),
        (vec!["--player", "none.lua"], "none.lua: "),
        (vec!["--player", PONG], "--player needs a Lua file"),
    ] {
        let error = sim(PONG, &options).unwrap_err();
        assert!(error.contains(expected), "{error}");
    }
}

#[test]
fn the_player_in_the_guide_works() {
    let root = concat!(env!("CARGO_MANIFEST_DIR"), "/../../");
    let guide = fs::read_to_string(format!("{root}GAMES.md")).unwrap();
    let start = guide.find("-- player.lua").unwrap();
    let source = guide[start..].split("```").next().unwrap();
    let player = folder("guide-player", &[("player.lua", source)]).join("player.lua");
    let options = ["--ticks", "300", "--player", player.to_str().unwrap()];
    let report = sim(&format!("{root}games/lawn"), &options).unwrap();
    assert!(report["state"]["mowed"].as_u64().unwrap() > 20, "{report}");
}
