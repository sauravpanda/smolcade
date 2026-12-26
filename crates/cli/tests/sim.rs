use std::process::Command;

const PONG: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../../games/pong");

/// Runs Pong with an input script. Returns the report, or the error text.
fn sim(ticks: &str, input: &str) -> Result<serde_json::Value, String> {
    let output = Command::new(env!("CARGO_BIN_EXE_smolcade"))
        .args(["sim", PONG, "--json", "--ticks", ticks, "--input", input])
        .output()
        .unwrap();
    if output.status.success() {
        Ok(serde_json::from_slice(&output.stdout).unwrap())
    } else {
        Err(String::from_utf8(output.stderr).unwrap())
    }
}

#[test]
fn input_scripts_drive_the_pointer() {
    // The paddle starts at 75, is 30 tall and moves 3 pixels per tick.
    for (ticks, input, y) in [
        ("60", "@13,40:60", 25.0),
        ("60", "@13.5,40.5:60", 25.5),
        ("60", "@-50,-50:60", 0.0),
        ("60", "@13,9999:60", 150.0),
        ("10", "up:5,@13,170:3,none:2", 69.0),
        ("10", "@13,170:3,up:5", 69.0),
        ("5", "@13,0+up:5", 45.0),
        ("5", "up+@13,0:5", 45.0),
    ] {
        let report = sim(ticks, input).unwrap();
        assert_eq!(report["entities"]["player"]["y"], y, "{input}");
    }
}

#[test]
fn button_scripts_keep_their_results() {
    let report = sim("600", "up:5,none:80,down+a:4,none:60,up:12").unwrap();
    assert_eq!(report["hash"], "fb1ed9f2ca0adae9");
}

#[test]
fn malformed_scripts_show_the_right_form() {
    for (input, expected) in [
        (
            "@13,40",
            "Input `@13,40` should look like up:60 or @160,90:60",
        ),
        ("up,down:30", "Input `up` should look like up:60"),
        (
            "13,40:60",
            "Input `13` should look like up:60 or @160,90:60",
        ),
        ("up:60,", "Input `` should look like"),
        ("", "Input `` should look like"),
        (
            "@13:60",
            "Pointer `@13` should be @x,y in pixels, like @160,90",
        ),
        ("@13,y:60", "Pointer `@13,y` should be @x,y"),
        ("@13,40:x", "Expected a whole number, got `x`"),
        ("jump:5", "Unknown button `jump`"),
    ] {
        let error = sim("10", input).unwrap_err();
        assert!(error.contains(expected), "{input}: {error}");
    }
}

#[test]
fn reports_show_a_camera_that_was_moved() {
    let camera = concat!(env!("CARGO_MANIFEST_DIR"), "/../core/tests/camera");
    let run = |game: &str, options: &[&str]| {
        let output = Command::new(env!("CARGO_BIN_EXE_smolcade"))
            .args(["sim", game, "--ticks", "10", "--input", "right:10"])
            .args(options)
            .output()
            .unwrap();
        String::from_utf8(output.stdout).unwrap()
    };
    let text = run(camera, &[]);
    assert!(text.contains("\n  camera: pos 37,0 zoom 1\n"), "{text}");
    assert!(text.contains("\n  bar: pos 0,160 fixed\n"), "{text}");
    let json: serde_json::Value = serde_json::from_str(&run(camera, &["--json"])).unwrap();
    assert_eq!(json["camera"]["zoom"], 1.0);
    assert!(!run(PONG, &[]).contains("camera"));
    assert!(!run(PONG, &["--json"]).contains("camera"));
}

/// Runs a game of 80 by 40 pixels with only these entities, and this main.lua.
fn small(name: &str, main: &str, options: &[&str]) -> String {
    let folder = std::path::Path::new(env!("CARGO_TARGET_TMPDIR")).join(name);
    std::fs::create_dir_all(&folder).unwrap();
    let json = r#"{"name": "t", "size": [80, 40], "entities": {}}"#;
    std::fs::write(folder.join("game.json"), json).unwrap();
    std::fs::write(folder.join("main.lua"), main).unwrap();
    let output = Command::new(env!("CARGO_BIN_EXE_smolcade"))
        .arg("sim")
        .arg(folder)
        .args(options)
        .output()
        .unwrap();
    assert!(output.status.success());
    String::from_utf8(output.stdout).unwrap()
}

#[test]
fn similar_names_share_a_line_that_shows_what_differs() {
    let main = "
        local function add(name, x, y, more)
          local e = create(name, { x = x, y = y, w = 1, h = 1 })
          for key, value in pairs(more or {}) do e[key] = value end
        end
        for i = 1, 11 do add('car' .. i, i, 5, { vx = 1.5 }) end
        remove(entities.car3)
        for i = 1, 4 do add('lamp' .. i, 7, 7, { text = 'x', fixed = true }) end
        for i = 1, 4 do add('mix' .. i, i, 0) end
        entities.mix2.vy, entities.mix3.vy = 1, -1
        entities.mix1.text, entities.mix4.text = 'a b', '2=c'
        entities.mix4.fixed = true
        for i = 1, 3 do add('rock' .. i, i, 0) end
        for i = 1, 5 do add('wall' .. i, i, 0, { visible = i > 1 }) end
        function update() end";
    let text = small("similar", main, &["--ticks", "0"]);
    let lines: Vec<&str> = text.lines().skip(1).collect();
    let want = [
        "  car1 to car11 (10 names): pos 1=1,5 2=2,5 4=4,5 5=5,5 6=6,5 7=7,5 8=8,5 9=9,5 \
         10=10,5 11=11,5 vel 1.5,0",
        "  lamp1 to lamp4 (4 names): pos 7,7 text \"x\" fixed",
        "  mix1 to mix4 (4 names): pos 1=1,0 2=2,0 3=3,0 4=4,0 vel 2=0,1 3=0,-1 \
         text 1=\"a b\" 4=\"2=c\" fixed 4=yes",
        "  rock1: pos 1,0",
        "  rock2: pos 2,0",
        "  rock3: pos 3,0",
        "  wall2 to wall5 (4 names): pos 2=2,0 3=3,0 4=4,0 5=5,0",
        "  not visible: wall1",
    ];
    assert_eq!(lines, want);
}

#[test]
fn random_input_is_repeatable_and_leaves_the_game_alone() {
    let main = "function update() state.r = math.random() end";
    let run = |input: &str, seed: &str| -> serde_json::Value {
        let options = ["--json", "--ticks", "500", "--seed", seed, "--input", input];
        serde_json::from_str(&small("random", main, &options)).unwrap()
    };
    let random = run("random", "1");
    assert_eq!(random, run("random", "1"));
    let input = random["input"].as_str().unwrap();
    assert!(input.contains('@') && input.contains("up"), "{input}");
    assert_ne!(run("random", "2")["input"], random["input"]);
    // The report's input gives the same game, and the game's random numbers are its own.
    assert_eq!(run(input, "1")["hash"], random["hash"]);
    assert_eq!(run("none:500", "1")["state"], random["state"]);
}
