//! Several images in one game, and sprites that take the color of their entity.

use smolcade_core::{Game, Input};

const JSON: &str = include_str!("team/game.json");
const MAIN: &str = include_str!("team/main.lua");
const QUIET: &str = "function update() end";

fn error(json: &str) -> String {
    Game::new(json, QUIET, 1).err().expect("must fail").0
}

#[test]
fn sprites_name_their_image_or_take_the_one_at_the_top() {
    let game = Game::new(JSON, MAIN, 1).unwrap();
    let world = game.world();
    let images: Vec<_> = world.images.iter().map(String::as_str).collect();
    assert_eq!(images, ["land.png", "people.png"]);
    assert_eq!(world.sprites["tree"].image, "land.png");
    assert!(!world.sprites["tree"].recolor);
    assert_eq!(world.sprites["flag"].image, "people.png");
    assert!(world.sprites["flag"].recolor);

    // No image at the top is needed if each sprite names its own.
    let json = r#"{"name": "t", "size": [9, 9], "entities": {},
        "sprites": {"a": {"image": "a.png", "at": [0, 0], "size": [8, 8]}}}"#;
    let game = Game::new(json, QUIET, 1).unwrap();
    assert_eq!(game.world().images.len(), 1);
}

#[test]
fn mistakes_with_images_are_explained() {
    for (from, to, want) in [
        (
            "\"image\": \"land.png\",",
            "",
            "game.json: sprite `grass` names no image. Give it an `image`, or set one at the top",
        ),
        (
            "\"image\": \"people.png\"",
            "\"image\": \"../people.png\"",
            "`image` must name a file in the game's own folder, got \"../people.png\"",
        ),
        (
            "\"tile\": [16, 16]",
            "\"tile\": [16, 16], \"recolor\": true",
            "sprite `grass`: `tile` and `recolor` cannot be used together",
        ),
        (
            "\"recolor\": true",
            "\"recolour\": true",
            "Unknown field `recolour`. Did you mean `recolor`?",
        ),
        ("\"recolor\": true", "\"recolor\": 1", "expected a boolean"),
        (
            "\"image\": \"people.png\"",
            "\"image\": 2",
            "expected a string",
        ),
    ] {
        assert!(JSON.contains(from));
        let got = error(&JSON.replace(from, to));
        assert!(got.contains(want), "{got}");
    }
    // The old message, for a game without any image.
    let json = JSON
        .replace("\"image\": \"land.png\",", "")
        .replace("\"image\": \"people.png\",", "");
    assert!(error(&json).contains("`image` and `sprites` go together"));
}

#[test]
fn images_do_not_change_how_a_game_plays_out_but_colors_do() {
    let play = |json: &str, lua: &str| {
        let mut game = Game::new(json, lua, 1).unwrap();
        for _ in 0..300 {
            game.tick(Input::default()).unwrap();
        }
        game.hash().unwrap()
    };
    let hash = play(JSON, MAIN);
    let plain = JSON
        .replace(", \"recolor\": true", "")
        .replace("people.png", "land.png");
    assert_eq!(play(&plain, MAIN), hash);
    let green = MAIN.replace("#2f5fd0", "#2fd05f");
    assert_ne!(play(JSON, &green), hash);
}

#[test]
fn the_team_game_matches_the_pinned_hash() {
    let mut game = Game::new(JSON, MAIN, 7).unwrap();
    for i in 0..1200 {
        let held = ["right", "down", "none", "left+up"][i / 40 % 4];
        game.tick(Input::parse(held).unwrap()).unwrap();
    }
    assert!(!game.world().events.is_empty());
    assert_eq!(
        game.hash().unwrap(),
        0x1785_4078_4642_aaab,
        "got {:#x}",
        game.hash().unwrap()
    );
}
