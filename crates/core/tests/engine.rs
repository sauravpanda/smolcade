use smolcade_core::{Game, Input};

const JSON: &str = r##"{"name":"t","size":[100,100],"entities":{
  "ball":{"pos":[0,0],"size":[5,5]},"wall":{"pos":[50,0],"size":[5,5]}}}"##;

/// Error from loading `lua` and running one tick.
fn failure(lua: &str) -> String {
    match Game::new(JSON, lua, 1) {
        Err(e) => e.to_string(),
        Ok(mut g) => match g.tick(Input::default()) {
            Err(e) => e.to_string(),
            Ok(()) => panic!("script should fail: {lua}"),
        },
    }
}

fn run(lua: &str) -> Game {
    let mut game = Game::new(JSON, lua, 1).unwrap();
    game.tick(Input::default()).unwrap();
    game
}

#[test]
fn errors_name_the_line_and_the_fix() {
    for (lua, expected) in [
        (
            "function update()\n entities.bal.x = 1 end",
            "main.lua:2: Unknown entity `bal`. Did you mean `ball`?",
        ),
        (
            "function update() entities.ball.colr = 1 end",
            "main.lua:1: Unknown field `colr` on entities.ball. Did you mean `color`?",
        ),
        (
            "function update() entitys.ball.x = 1 end",
            "main.lua:1: Unknown global `entitys`. Did you mean `entities`?",
        ),
        (
            "function update() entities.ball.x = 0/0 end",
            "main.lua:1: entities.ball.x must be a finite number",
        ),
        (
            "function update()\n while true do end end",
            "main.lua:2: Script ran too long",
        ),
        (
            "function update() local s = string.rep('x', 1000000000) end",
            "more than 64 MB",
        ),
        (
            "function update() input.down('jump') end",
            "main.lua:1: Unknown button `jump`",
        ),
        ("state.a = 1", "missing `function update()"),
    ] {
        let got = failure(lua);
        assert!(
            got.contains(expected),
            "\nwanted: {expected}\ngot:    {got}"
        );
    }
}

#[test]
fn json_errors_suggest_the_field() {
    let json = JSON.replacen("size\":[5,5]", "sise\":[5,5]", 1);
    let error = Game::new(&json, "", 1).err().unwrap().to_string();
    assert!(
        error.contains("Unknown field `sise`. Did you mean `size`?"),
        "{error}"
    );
}

#[test]
fn scripts_cannot_reach_the_host() {
    for name in [
        "os",
        "io",
        "require",
        "load",
        "dofile",
        "debug",
        "package",
        "collectgarbage",
        "next",
    ] {
        let error = failure(&format!("function update() {name}() end"));
        assert!(error.contains("Unknown global"), "{name}: {error}");
    }
}

#[test]
fn pairs_visits_keys_in_sorted_order() {
    let game = run("state.t = {b=1, a=2, c=3, [2]=0, [1]=0} state.o = ''
         function update() for k in pairs(state.t) do state.o = state.o .. k end end");
    assert_eq!(game.state().unwrap()["o"], "12abc");
}

#[test]
fn sort_is_stable_for_large_tables() {
    let game = run("function update()
           local t = {}
           for i = 1, 500 do t[i] = {key = i % 7, i = i} end
           table.sort(t, function(a, b) return a.key < b.key end)
           state.ok = true
           for i = 2, 500 do
             local a, b = t[i-1], t[i]
             if a.key > b.key or (a.key == b.key and a.i > b.i) then state.ok = false end
           end
         end");
    assert_eq!(game.state().unwrap()["ok"], true);
}

#[test]
fn pressed_fires_once_per_press() {
    let lua = "state.n = 0
         function update() if input.pressed('a') then state.n = state.n + 1 end end";
    let mut game = Game::new(JSON, lua, 1).unwrap();
    for buttons in [16, 16, 16, 0, 16] {
        let input = Input {
            buttons,
            pointer: None,
        };
        game.tick(input).unwrap();
    }
    assert_eq!(game.state().unwrap()["n"], 2);
}

#[test]
fn seed_controls_the_run() {
    let lua = "function update() entities.ball.x = math.random(1, 1000000) end";
    let hash = |seed| {
        let mut game = Game::new(JSON, lua, seed).unwrap();
        game.tick(Input::default()).unwrap();
        game.hash().unwrap()
    };
    assert_eq!(hash(1), hash(1));
    assert_ne!(hash(1), hash(2));
}
