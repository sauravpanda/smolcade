use std::{fs, path::Path, process::Command};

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
