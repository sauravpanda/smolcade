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
