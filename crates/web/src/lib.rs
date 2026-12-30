//! C interface to the core for a browser page. Each call returns true on
//! success. Text goes in through `reserve` and comes out through `text_ptr`
//! and `text_len`: the result of `hash`, `state` or `scene`, or the message after a failure.

use serde_json::json;
use smolcade_core::{Error, Game, Input};
use std::{
    cell::RefCell,
    collections::{BTreeMap, BTreeSet},
    rc::Rc,
};

#[cfg(target_os = "unknown")]
mod allocator;

#[derive(Default)]
struct Player {
    game: Option<Game>,
    text: Vec<u8>,
    /// The game's Lua files other than main.lua, as far as the page has sent them.
    files: Rc<RefCell<BTreeMap<String, String>>>,
    /// The first file that the last `load` asked for and did not have.
    missing: Rc<RefCell<Option<String>>>,
    /// The numbers of the still pictures that the page knows.
    pictures: BTreeSet<u32>,
}

impl Player {
    /// The two texts that the page wrote, of which the first has `len` bytes.
    fn two_texts(&self, len: usize) -> Result<(&str, &str), Error> {
        std::str::from_utf8(&self.text)
            .ok()
            .and_then(|s| s.split_at_checked(len))
            .ok_or_else(|| Error("Game files must be UTF-8 text.".into()))
    }
}

thread_local! {
    static PLAYER: RefCell<Player> = RefCell::default();
}

fn run(action: impl FnOnce(&mut Player) -> Result<String, Error>) -> bool {
    PLAYER.with_borrow_mut(|player| {
        let result = action(player);
        let ok = result.is_ok();
        player.text = result.unwrap_or_else(|e| e.0).into_bytes();
        ok
    })
}

fn no_game() -> Error {
    Error("No game is loaded.".into())
}

fn loaded(player: &mut Player) -> Result<&mut Game, Error> {
    player.game.as_mut().ok_or_else(no_game)
}

/// Sets up the C library. The page calls this once, before anything else.
/// Without a call to the constructors, the linker assumes a program that runs
/// once and shuts the C library down after every exported call.
#[cfg(target_os = "unknown")]
#[unsafe(no_mangle)]
pub extern "C" fn _initialize() {
    unsafe extern "C" {
        fn __wasm_call_ctors();
    }
    unsafe { __wasm_call_ctors() }
}

/// Makes room for `len` bytes of input and returns where to write them.
#[unsafe(no_mangle)]
pub extern "C" fn reserve(len: usize) -> *mut u8 {
    PLAYER.with_borrow_mut(|player| {
        player.text = vec![0; len];
        player.text.as_mut_ptr()
    })
}

/// Adds a file for `require` from the reserved input: its name, such as `units.lua`,
/// whose length is `name_len`, followed directly by its text.
#[unsafe(no_mangle)]
pub extern "C" fn add_file(name_len: usize) -> bool {
    run(|player| {
        let (name, source) = player.two_texts(name_len)?;
        let mut files = player.files.borrow_mut();
        files.insert(name.to_string(), source.to_string());
        Ok(String::new())
    })
}

/// Leaves the name of the file that the last `load` failed without in the text buffer,
/// or nothing if that was not the reason. The page can add the file and load again.
#[unsafe(no_mangle)]
pub extern "C" fn missing_file() -> bool {
    run(|player| Ok(player.missing.borrow().clone().unwrap_or_default()))
}

/// Starts a game from the reserved input: game.json, whose length is
/// `json_len`, followed directly by main.lua.
#[unsafe(no_mangle)]
pub extern "C" fn load(json_len: usize, seed: u64) -> bool {
    run(|player| {
        player.game = None;
        player.pictures.clear();
        player.missing.take();
        let (files, missing) = (player.files.clone(), player.missing.clone());
        let read = move |file: &str| {
            files.borrow().get(file).cloned().ok_or_else(|| {
                let mut missing = missing.borrow_mut();
                missing.get_or_insert(file.to_string());
                Error(format!("there is no file {file} in the game's folder"))
            })
        };
        let (json, lua) = player.two_texts(json_len)?;
        player.game = Some(Game::with_files(json, lua, Rc::new(read), seed)?);
        Ok(String::new())
    })
}

/// Runs one tick with the given button bits held. `x` and `y` are where the
/// player is pointing, in game pixels, and count only if `pointing` is true.
#[unsafe(no_mangle)]
pub extern "C" fn tick(buttons: u8, pointing: bool, x: f64, y: f64) -> bool {
    run(|player| {
        let input = Input {
            buttons,
            pointer: pointing.then_some((x, y)),
        };
        loaded(player)?.tick(input).map(|()| String::new())
    })
}

/// Leaves what to draw in the text buffer, as JSON. Entities are an array of those
/// on the screen, in the order in which to draw them: first those in the world, at world
/// positions, then those that are `fixed`, at screen positions. `landscape` is a number that
/// changes whenever there is something new for `landscape()` to return.
#[unsafe(no_mangle)]
pub extern "C" fn scene() -> bool {
    run(|player| {
        let world = loaded(player)?.world();
        let entities: Vec<_> = world.drawn().into_iter().map(|(_, e)| e).collect();
        let scene = json!({
            "name": world.name,
            "size": world.size,
            "background": world.background,
            "camera": world.camera,
            "landscape": world.landscape.revision(),
            "entities": entities,
        });
        Ok(scene.to_string())
    })
}

/// Leaves in the text buffer what changed about the still pictures since the last call, as
/// JSON: the numbers of those `removed`, and those `placed` as pairs of number and picture.
/// They are below all entities, a higher `layer` above a lower one, and in a layer a higher
/// number above a lower one. Also those that are not on the screen.
#[unsafe(no_mangle)]
pub extern "C" fn landscape() -> bool {
    run(|player| {
        let world = player.game.as_ref().ok_or_else(no_game)?.world();
        let now = world.landscape.pictures();
        let known = &mut player.pictures;
        let removed: Vec<_> = known.iter().filter(|n| !now.contains_key(n)).collect();
        let placed: Vec<_> = now.iter().filter(|(n, _)| !known.contains(n)).collect();
        let changes = json!({ "removed": removed, "placed": placed }).to_string();
        *known = now.keys().copied().collect();
        Ok(changes)
    })
}

/// Leaves the state hash in the text buffer, formatted as `smolcade sim` does.
#[unsafe(no_mangle)]
pub extern "C" fn hash() -> bool {
    run(|player| Ok(format!("{:016x}", loaded(player)?.hash()?)))
}

/// Leaves the script's `state` table in the text buffer, as JSON.
#[unsafe(no_mangle)]
pub extern "C" fn state() -> bool {
    run(|player| Ok(loaded(player)?.state()?.to_string()))
}

#[unsafe(no_mangle)]
pub extern "C" fn text_ptr() -> *const u8 {
    PLAYER.with_borrow(|player| player.text.as_ptr())
}

#[unsafe(no_mangle)]
pub extern "C" fn text_len() -> usize {
    PLAYER.with_borrow(|player| player.text.len())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn text() -> String {
        PLAYER.with_borrow(|player| String::from_utf8(player.text.clone()).unwrap())
    }

    /// Plays Pong with the same input every time, and returns the state hash.
    fn play(draw: bool) -> String {
        let json = include_str!("../../../games/pong/game.json");
        let lua = include_str!("../../../games/pong/main.lua");
        PLAYER.with_borrow_mut(|player| player.text = [json, lua].concat().into_bytes());
        assert!(load(json.len(), 1), "{}", text());
        for i in 0..600 {
            assert!(tick(1, i % 3 == 0, 20.0, f64::from(i % 180)), "{}", text());
            if draw {
                assert!(scene());
                assert!(text().contains("#101820"), "{}", text());
            }
        }
        assert!(state());
        assert!(text().starts_with('{'), "{}", text());
        assert!(hash());
        text()
    }

    #[test]
    fn a_missing_file_can_be_added() {
        let write = |a: &str, b: &str| {
            PLAYER.with_borrow_mut(|player| player.text = [a, b].concat().into_bytes());
            a.len()
        };
        let json = include_str!("../../../games/pong/game.json");
        let lua = "local n = require('units') function update() state.n = n end";
        assert!(!load(write(json, lua), 1));
        assert!(text().starts_with("main.lua:1: require(\"units\"): there is no file units.lua"));
        assert!(missing_file());
        assert_eq!(text(), "units.lua");
        assert!(add_file(write("units.lua", "return 5")));
        assert!(load(write(json, lua), 1), "{}", text());
        assert!(missing_file());
        assert_eq!(text(), "");
        assert!(tick(0, false, 0.0, 0.0), "{}", text());
    }

    #[test]
    fn the_landscape_comes_as_changes() {
        let json = r#"{"name": "t", "size": [9, 9], "entities": {}, "image": "a.png",
            "sprites": {"a": {"at": [0, 0], "size": [8, 8]}}}"#;
        let lua = "local function put(x) return place('a', { x = x, y = 0, w = 1, h = 1 }) end
            local a, b = put(1), put(2) remove(a)
            function update() remove(b) put(3) end";
        let changes = || {
            assert!(landscape());
            serde_json::from_str::<serde_json::Value>(&text()).unwrap()
        };
        for _ in 0..2 {
            PLAYER.with_borrow_mut(|player| player.text = [json, lua].concat().into_bytes());
            assert!(load(json.len(), 1), "{}", text());
            let first = changes();
            assert_eq!(first["removed"], json!([]));
            assert_eq!(first["placed"][0][0], 2);
            assert_eq!(first["placed"][0][1]["x"], 2.0);
            assert_eq!(changes(), json!({ "removed": [], "placed": [] }));
            assert!(tick(0, false, 0.0, 0.0));
            let second = changes();
            assert_eq!(second["removed"], json!([2]));
            assert_eq!(second["placed"][0][0], 3);
        }
    }

    #[test]
    fn drawing_does_not_change_the_simulation() {
        assert_eq!(play(false), play(true));
    }
}
