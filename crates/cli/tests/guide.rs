//! GAMES.md is all that most authors read, so its example must really work.

use std::process::Command;

fn path(file: &str) -> String {
    format!("{}/../../{file}", env!("CARGO_MANIFEST_DIR"))
}

fn read(file: &str) -> String {
    std::fs::read_to_string(path(file)).unwrap()
}

fn smolcade(args: &[&str]) -> (bool, String) {
    let output = Command::new(env!("CARGO_BIN_EXE_smolcade"))
        .args(args)
        .output()
        .unwrap();
    let text = String::from_utf8(output.stdout).unwrap();
    (output.status.success(), text)
}

#[test]
fn the_guide_shows_the_lawn_game() {
    let guide = read("GAMES.md");
    for file in ["game.json", "main.lua", "tests.lua"] {
        let source = read(&format!("games/lawn/{file}"));
        assert!(
            guide.contains(&format!("\n{source}```\n")),
            "GAMES.md must show games/lawn/{file} exactly as it is"
        );
    }
}

#[test]
fn the_lawn_game_passes_and_check_draws_it() {
    let lawn = path("games/lawn");
    let (ok, text) = smolcade(&["test", &lawn]);
    assert!(ok && text.ends_with("2 passed\n"), "{text}");
    let (ok, text) = smolcade(&["check", &lawn]);
    assert!(
        ok && text.starts_with("ok: Lawn loads and runs\n"),
        "{text}"
    );
    assert!(text.contains(".mmmm.") && text.contains("gggggg"), "{text}");
}

#[test]
fn failed_tests_are_indented_below_their_name() {
    let folder = std::env::temp_dir().join(format!("smolcade-guide-{}", std::process::id()));
    std::fs::create_dir_all(&folder).unwrap();
    for file in ["game.json", "main.lua"] {
        std::fs::write(folder.join(file), read(&format!("games/lawn/{file}"))).unwrap();
    }
    let tests = "test('a', function() step(2) assert(state.mowed == 0) end)";
    std::fs::write(folder.join("tests.lua"), tests).unwrap();
    let (ok, text) = smolcade(&["test", folder.to_str().unwrap()]);
    std::fs::remove_dir_all(&folder).unwrap();
    assert!(!ok);
    assert!(
        text.starts_with("FAIL  a\n      tests.lua:1: assertion failed!\n      line: test('a'"),
        "{text}"
    );
    assert!(
        text.contains("\n      at tick 2, state: {\"grown\":128,"),
        "{text}"
    );
}

#[test]
fn sim_reports_leave_out_what_says_nothing() {
    let (_, text) = smolcade(&["sim", &path("games/lawn"), "--ticks", "1"]);
    assert!(text.contains("  mower: pos 152,90\n"), "{text}");
    assert!(text.contains("  score: pos 120,8 text \"4\"\n"), "{text}");
    let (_, text) = smolcade(&["sim", &path("games/pong"), "--ticks", "1"]);
    assert!(text.contains("  ball: pos 154.5,"), "{text}");
    assert!(text.contains(" vel -2.5,"), "{text}");
}
