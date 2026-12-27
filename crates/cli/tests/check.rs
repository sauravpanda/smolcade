use std::{
    fs,
    path::{Path, PathBuf},
    process::Command,
};

/// The start of a PNG file, as far as `check` reads it.
fn png(width: u32, height: u32) -> Vec<u8> {
    let mut bytes = b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR".to_vec();
    bytes.extend(width.to_be_bytes());
    bytes.extend(height.to_be_bytes());
    bytes
}

fn check(folder: &Path) -> Result<(), String> {
    let output = Command::new(env!("CARGO_BIN_EXE_smolcade"))
        .arg("check")
        .arg(folder)
        .output()
        .unwrap();
    let error = String::from_utf8(output.stderr).unwrap();
    output.status.success().then_some(()).ok_or(error)
}

#[test]
fn check_finds_a_missing_or_too_small_image() {
    let folder = Path::new(env!("CARGO_TARGET_TMPDIR")).join("image");
    let _ = fs::remove_dir_all(&folder);
    fs::create_dir_all(&folder).unwrap();
    let json = r#"{"name": "t", "size": [80, 40], "image": "art.png", "entities": {},
        "sprites": {"hero": {"at": [2, 0], "size": [8, 8], "frames": 6, "columns": 4}}}"#;
    fs::write(folder.join("game.json"), json).unwrap();
    fs::write(folder.join("main.lua"), "function update() end").unwrap();
    let image = folder.join("art.png");

    assert!(check(&folder).unwrap_err().contains("art.png"));
    fs::write(&image, "not an image").unwrap();
    assert!(check(&folder).unwrap_err().contains("is not a PNG image"));
    fs::write(&image, png(33, 16)).unwrap();
    let error = check(&folder).unwrap_err();
    let want = "sprite `hero` reaches to 34,16, but art.png is 33 by 16 pixels";
    assert!(error.contains(want), "{error}");
    fs::write(&image, png(34, 16)).unwrap();
    assert_eq!(check(&folder), Ok(()));
}

#[test]
fn games_can_have_several_files() {
    let folder = Path::new(env!("CARGO_TARGET_TMPDIR")).join("files");
    let _ = fs::remove_dir_all(&folder);
    fs::create_dir_all(&folder).unwrap();
    let write = |file: &str, text: &[u8]| fs::write(folder.join(file), text).unwrap();
    write(
        "game.json",
        br#"{"name": "t", "size": [80, 40], "entities": {}}"#,
    );
    write(
        "main.lua",
        b"local units = require('units')\nfunction update() end",
    );
    write("map.lua", b"");
    let error = check(&folder).unwrap_err();
    let want = "main.lua:1: require(\"units\"): there is no file units.lua in the game's folder. \
                It has: map.lua";
    assert!(error.contains(want), "{error}");
    // The same on every system, also where the file system ignores case.
    write("Units.lua", b"");
    assert!(
        check(&folder)
            .unwrap_err()
            .contains("It has: Units.lua, map.lua")
    );
    fs::remove_file(folder.join("Units.lua")).unwrap();
    write("units.lua", b"return {}");
    // Files that the game does not ask for do not matter.
    write("notes.lua", b"\xff not Lua");
    assert_eq!(check(&folder), Ok(()));
    write("units.lua", b"\xff");
    let error = check(&folder).unwrap_err();
    assert!(
        error.contains("units.lua: stream did not contain valid UTF-8"),
        "{error}"
    );
}

/// A folder with a game of 80 by 40 pixels that has a ball.
fn game(name: &str, main: &str, tests: Option<&str>) -> PathBuf {
    let folder = Path::new(env!("CARGO_TARGET_TMPDIR")).join(name);
    let _ = fs::remove_dir_all(&folder);
    fs::create_dir_all(&folder).unwrap();
    let json = r#"{"name": "T", "size": [80, 40],
        "entities": {"ball": {"pos": [70, 30], "size": [4, 4]}}}"#;
    fs::write(folder.join("game.json"), json).unwrap();
    fs::write(folder.join("main.lua"), main).unwrap();
    if let Some(tests) = tests {
        fs::write(folder.join("tests.lua"), tests).unwrap();
    }
    folder
}

/// Whether it went well, its output and its errors.
fn smolcade(command: &str, folder: &Path, options: &[&str]) -> (bool, String, String) {
    let output = Command::new(env!("CARGO_BIN_EXE_smolcade"))
        .arg(command)
        .arg(folder)
        .args(options)
        .output()
        .unwrap();
    let text = |bytes| String::from_utf8(bytes).unwrap();
    (
        output.status.success(),
        text(output.stdout),
        text(output.stderr),
    )
}

const QUIET: &str = "function update() end";

#[test]
fn check_finds_a_crash_with_random_input_and_says_how_to_replay_it() {
    // Needs two buttons and a touch at once, which 60 ticks without input never have.
    let main = "function update()\n\
                local x = input.pointer()\n\
                if x and input.down('a') and input.down('left') then state.a.b = 1 end\n\
                end";
    let folder = game("random crash", main, Some("test('fine', function() end)"));
    let (ok, text, error) = smolcade("check", &folder, &[]);
    assert!(!ok);
    // The tests ran all the same, and the screen is there.
    assert!(
        text.starts_with("ok: T loads and runs\nok: tests.lua: 1 passed\nThe screen after 60"),
        "{text}"
    );
    assert!(error.starts_with("error: tick "), "{error}");
    assert!(
        error.contains(" of random play, holding ") && error.contains(": main.lua:3: "),
        "{error}"
    );
    assert_eq!(
        smolcade("check", &folder, &[]),
        (ok, text, error.clone()),
        "must be repeatable"
    );
    // What it says to run gives the same crash, and one tick less gives none.
    let replay = error
        .lines()
        .find_map(|l| l.strip_prefix("To replay it: smolcade sim "));
    let options = replay
        .unwrap()
        .strip_prefix(&format!("\"{}\" ", folder.display()))
        .unwrap();
    let mut options: Vec<&str> = options.split(' ').collect();
    let (ok, _, replayed) = smolcade("sim", &folder, &options);
    assert!(!ok && replayed.contains(": main.lua:3: "), "{replayed}");
    let tick: u32 = options.pop().unwrap().parse().unwrap();
    assert!(replayed.starts_with(&format!("error: tick {tick}: ")));
    let before = (tick - 1).to_string();
    assert!(error.contains(&format!("With --ticks {before} --ascii")));
    options.push(&before);
    assert!(smolcade("sim", &folder, &options).0);
}

#[test]
fn check_finds_a_state_that_random_play_broke() {
    let main = "function update() if input.down('b') then state.f = update end end";
    let (ok, _, error) = smolcade("check", &game("broken-state", main, None), &[]);
    assert!(!ok && error.contains("tick 3000 of random play"), "{error}");
    assert!(error.contains("state.f holds a function"), "{error}");
}

#[test]
fn check_plays_a_slow_game_for_fewer_ticks() {
    let (_, text, _) = smolcade("check", &game("quick", QUIET, None), &[]);
    let all = "ok: T loads and runs\nok: no crash in 3,000 ticks of random play\nThe screen";
    assert!(text.starts_with(all), "{text}");
    let main = "function update() for i = 1, 500000 do state.i = i end end";
    let folder = game("slow", main, None);
    let (ok, text, _) = smolcade("check", &folder, &[]);
    let line = text.lines().nth(1).unwrap();
    let ticks = line.strip_prefix("ok: no crash in ").and_then(|l| {
        l.strip_suffix(" ticks of random play (fewer than usual, because its update() does a lot)")
    });
    let ticks: u32 = ticks.unwrap_or_else(|| panic!("{text}")).parse().unwrap();
    assert!(ok && (5..100).contains(&ticks), "{text}");
    // It counts work and not time, so it is the same each time.
    assert_eq!(smolcade("check", &folder, &[]).1, text);

    // The engine's own work counts too.
    let main = "for i = 1, 500 do create('e' .. i, { x = i, y = i, w = 1, h = 1 }) end\n\
                function update() for i = 1, 200 do move(entities.e1, 0, 0, 'e') end end";
    let (_, text, _) = smolcade("check", &game("many-moves", main, None), &[]);
    assert!(text.contains("fewer than usual"), "{text}");
}

#[test]
fn check_runs_the_tests_with_the_messages_of_test() {
    let tests = "test('good', function() end)\ntest('bad', function() step(2) assert(false) end)";
    let folder = game("failing", QUIET, Some(tests));
    let (ok, text, error) = smolcade("check", &folder, &[]);
    let (_, tested, test_error) = smolcade("test", &folder, &[]);
    assert!(!ok);
    assert_eq!(error, "error: 1 of 2 tests failed\n");
    assert_eq!(error, test_error);
    // Only the failed one, below the screen, just as `test` shows it.
    let failed = tested.strip_prefix("pass  good\n").unwrap();
    assert!(failed.starts_with("FAIL  bad\n      tests.lua:2: "));
    assert!(text.ends_with(failed), "{text}");
    assert!(
        text.contains("random play") && text.contains("The screen after"),
        "{text}"
    );
    assert!(!text.contains("good") && !text.contains("passed"), "{text}");

    for (tests, want) in [
        ("", "tests.lua defines no tests"),
        ("test(", "tests.lua:1:"),
    ] {
        let folder = game("no-tests", QUIET, Some(tests));
        let (ok, _, error) = smolcade("check", &folder, &[]);
        assert!(!ok && error.contains(want), "{error}");
        assert_eq!(error, smolcade("test", &folder, &[]).2);
    }
}

#[test]
fn check_looks_at_every_image() {
    let folder = game("images", QUIET, None);
    let json = r#"{"name": "T", "size": [80, 40], "image": "land.png", "entities": {},
        "sprites": {"tree": {"at": [0, 0], "size": [8, 8]},
                    "man": {"image": "people.png", "at": [8, 0], "size": [8, 8], "frames": 2}}}"#;
    fs::write(folder.join("game.json"), json).unwrap();
    let write = |file: &str, bytes: &[u8]| fs::write(folder.join(file), bytes).unwrap();
    let error = || check(&folder).unwrap_err();
    write("land.png", &png(8, 8));
    let missing = "there is no file people.png in the game's folder, which sprite `man` needs";
    assert!(error().contains(missing), "{}", error());
    // A web server tells these apart, so it must not pass on a Mac or on Windows.
    write("People.png", &png(24, 8));
    assert!(error().contains(missing), "{}", error());
    fs::remove_file(folder.join("People.png")).unwrap();
    write("people.png", b"GIF89a");
    assert!(error().contains("people.png is not a PNG image"));
    write("people.png", &png(23, 8));
    let want = "sprite `man` reaches to 24,8, but people.png is 23 by 8 pixels";
    assert!(error().contains(want), "{}", error());
    write("people.png", &png(24, 8));
    assert_eq!(check(&folder), Ok(()));
}
