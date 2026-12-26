//! A world that is larger than the screen.

use smolcade_core::{Game, Input, Player};
use std::rc::Rc;

const JSON: &str = r##"{"name":"t","size":[100,100],"entities":{
  "ball":{"pos":[150,20],"size":[10,10]},"button":{"pos":[0,90],"size":[20,10],"fixed":true}}}"##;

fn start(lua: &str) -> Game {
    Game::new(JSON, lua, 1).unwrap()
}

/// Runs one tick with this input after `lua`, which may define `update`.
fn run(lua: &str, held: &str) -> Game {
    let lua = format!("function update() end\n{lua}");
    let mut game = start(&lua);
    game.tick(Input::parse(held).unwrap()).unwrap();
    game
}

fn drawn(game: &Game) -> Vec<String> {
    let world = game.world();
    world
        .drawn()
        .iter()
        .map(|(name, _)| name.to_string())
        .collect()
}

#[test]
fn a_game_that_leaves_the_camera_alone_has_the_same_hash() {
    let plain = run("", "none").hash().unwrap();
    let back = "assert(camera.x == 0 and camera.y == 0 and camera.zoom == 1)
         camera.x = 5 function update() camera.x = 0 end";
    assert_eq!(run(back, "none").hash().unwrap(), plain);
    let mut hashes = vec![plain];
    for change in [
        "camera.x = 1",
        "camera.y = 1",
        "camera.zoom = 2",
        "entities.ball.fixed = true",
        "entities.button.fixed = false",
    ] {
        let hash = run(change, "none").hash().unwrap();
        assert!(!hashes.contains(&hash), "{change}");
        hashes.push(hash);
    }
}

#[test]
fn only_what_is_on_the_screen_is_drawn() {
    for (lua, want) in [
        ("", "button"),
        ("camera.x = 60", "ball button"),
        ("camera.x, camera.y = 150, 20", "ball button"),
        ("camera.x = 170", "button"),
        ("camera.x, camera.y = 60, 200", "button"),
        ("camera.x, camera.zoom = 60, 2", "button"), // shows 60 to 110
        ("camera.x, camera.zoom = 120, 2", "ball button"),
        ("camera.zoom = 0.5", "ball button"),
        ("entities.button.x = 200", ""),
        ("camera.x = 60 entities.ball.visible = false", "button"),
        // Fixed ones cover the world on any layer, and each other by layer.
        ("camera.x = 60 entities.ball.layer = 99", "ball button"),
        (
            "camera.x = 60 create('a', { x = 0, y = 0, w = 9, h = 9, layer = 1, fixed = true })",
            "ball button a",
        ),
        // The edge of the screen, without a camera, cuts nothing off.
        ("entities.ball.x = 99.9", "ball button"),
        (
            "entities.ball.x, entities.ball.y = -9.9, -9.9",
            "ball button",
        ),
    ] {
        assert_eq!(drawn(&run(lua, "none")).join(" "), want, "{lua}");
    }
}

#[test]
fn ascii_shows_what_the_camera_shows() {
    let game = run(
        "entities.ball.w, entities.ball.h = 20, 20
         create('sign', { x = 180, y = 40, w = 20, h = 20, text = 'hi' })
         camera.x, camera.y, camera.zoom = 140, 10, 2",
        "none",
    );
    // The view is 50 by 50, so the ball goes from 20,20 to 60,60.
    assert_eq!(
        game.world().ascii(10),
        "..........\n..bbbb....\n..bbbb....\n..........\nbb.......h\n"
    );
}

#[test]
fn the_pointer_has_world_positions() {
    let lua = "camera.x, camera.y, camera.zoom = 100, 50, 2
         function update()
           local x, y = input.pointer()
           local before_x, before_y = input.world_pointer()
           camera.x = camera.x + 10  -- the player pointed at the picture before this
           local after_x, after_y = input.world_pointer()
           assert(before_x == after_x and before_y == after_y)
           state.at = { x or 'none', y or 'none', after_x or 'none', after_y or 'none' }
         end";
    let mut game = start(lua);
    for (held, want) in [
        ("@40,20", "[40.0,20.0,120.0,60.0]"),
        ("@40,20", "[40.0,20.0,130.0,60.0]"),
        ("@-10,20", "[-10.0,20.0,115.0,60.0]"),
        ("up", r#"["none","none","none","none"]"#),
    ] {
        game.tick(Input::parse(held).unwrap()).unwrap();
        assert_eq!(game.state().unwrap()["at"].to_string(), want);
    }
}

#[test]
fn fixed_entities_do_not_meet_the_world() {
    run(
        "local ball, button = entities.ball, entities.button
         create('wall', { x = 30, y = 90, w = 5, h = 10 })
         create('wall_fixed', { x = 60, y = 90, w = 5, h = 10, fixed = true })
         assert(move(button, 200, 0, 'wall') == entities.wall_fixed and button.x == 40)
         ball.x, ball.y = 0, 90
         assert(move(ball, 200, 0, 'wall') == entities.wall)
         ball.x = 50
         assert(move(ball, 200, 0, 'wall') == nil and ball.x == 250)
         assert(hit(button, create('b', { x = 40, y = 90, w = 1, h = 1, fixed = true })))",
        "none",
    );
}

#[test]
fn camera_errors_say_what_to_do() {
    for (lua, expected) in [
        (
            "camera.zom = 2",
            "Unknown field `zom` on camera. Did you mean `zoom`?",
        ),
        ("local a = camera.w", "Unknown field `w` on camera."),
        (
            "camera.zoom = 0",
            "camera.zoom must be from 0.01 to 100, got 0.",
        ),
        (
            "camera.zoom = -1",
            "camera.zoom must be from 0.01 to 100, got -1.",
        ),
        (
            "camera.x = 0/0",
            "camera.x must be a finite number, got NaN",
        ),
        (
            "camera.x = nil",
            "camera.x must be a finite number, got a nil",
        ),
        (
            "entities.ball.fixed = 1",
            "entities.ball.fixed must be true or false",
        ),
        (
            "camra.x = 1",
            "Unknown global `camra`. Did you mean `camera`?",
        ),
        (
            "hit(entities.ball, entities.button)",
            "hit() cannot compare `button`, which is fixed on the screen, with `ball`, which is in",
        ),
    ] {
        let mut game = start(&format!("function update()\n {lua} end"));
        let error = game.tick(Input::default()).unwrap_err().0;
        assert!(error.starts_with("main.lua:2: "), "{error}");
        assert!(
            error.contains(expected),
            "\nwanted: {expected}\ngot:    {error}"
        );
    }
}

#[test]
fn a_player_can_touch_things_in_the_world() {
    let game = "camera.x, camera.zoom = 60, 1.5
         function update()
           camera.x = camera.x + 1
           local x, y = input.world_pointer()
           local ball = entities.ball
           assert(x > ball.x and x < ball.x + 10 and y > ball.y and y < ball.y + 10, x)
         end";
    let bot = "function play()
           local ball = entities.ball
           local x, y = (ball.x + 5 - camera.x) * camera.zoom, (ball.y + 5 - camera.y) * camera.zoom
           camera.x = 0  -- only its own copy
           return '@' .. x .. ',' .. y
         end";
    let none = Rc::new(|_: &str| unreachable!());
    let mut bot = Player::new(JSON, "bot.lua", bot, "", none, 1).unwrap();
    let mut game = start(game);
    for _ in 0..30 {
        let input = bot.next(&game).unwrap();
        game.tick(input).unwrap();
    }
}

/// Made on macOS. CI checks it on Linux and Windows.
#[test]
fn a_large_world_matches_the_pinned_hash() {
    let read = |file| {
        let folder = concat!(env!("CARGO_MANIFEST_DIR"), "/tests/camera/");
        std::fs::read_to_string(format!("{folder}{file}")).unwrap()
    };
    let mut game = Game::new(&read("game.json"), &read("main.lua"), 1).unwrap();
    let held = [
        "right",
        "a",
        "right+down",
        "@50,60",
        "none",
        "@10,170",
        "a",
        "@200,20",
        "left",
    ];
    for tick in 0..1000 {
        let input = Input::parse(held[tick / 13 % held.len()]).unwrap();
        game.tick(input).unwrap();
    }
    let state = game.state().unwrap();
    assert!(state["orders"].as_u64() > Some(5) && state["presses"].as_u64() > Some(5));
    let got = game.hash().unwrap();
    assert_eq!(got, 0x6a68_6c15_1f39_7d56, "got {got:#018x}");
}
