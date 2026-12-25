//! C interface to the core for a browser page. Each call returns true on
//! success. Text goes in through `reserve` and comes out through `text_ptr`
//! and `text_len`: the state hash after `hash`, or the message after a failure.

use smolcade_core::{Error, Game, Input};
use std::cell::RefCell;

#[cfg(target_os = "unknown")]
mod allocator;

#[derive(Default)]
struct Player {
    game: Option<Game>,
    text: Vec<u8>,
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

fn loaded(player: &mut Player) -> Result<&mut Game, Error> {
    player
        .game
        .as_mut()
        .ok_or_else(|| Error("No game is loaded.".into()))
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

/// Starts a game from the reserved input: game.json, whose length is
/// `json_len`, followed directly by main.lua.
#[unsafe(no_mangle)]
pub extern "C" fn load(json_len: usize, seed: u64) -> bool {
    run(|player| {
        player.game = None;
        let sources = std::str::from_utf8(&player.text).ok();
        let (json, lua) = sources
            .and_then(|s| s.split_at_checked(json_len))
            .ok_or_else(|| Error("Game files must be UTF-8 text.".into()))?;
        player.game = Some(Game::new(json, lua, seed)?);
        Ok(String::new())
    })
}

/// Runs one tick with the given button bits held.
#[unsafe(no_mangle)]
pub extern "C" fn tick(buttons: u8) -> bool {
    run(|player| {
        let input = Input {
            buttons,
            pointer: None,
        };
        loaded(player)?.tick(input).map(|()| String::new())
    })
}

/// Leaves the state hash in the text buffer, formatted as `smolcade sim` does.
#[unsafe(no_mangle)]
pub extern "C" fn hash() -> bool {
    run(|player| Ok(format!("{:016x}", loaded(player)?.hash()?)))
}

#[unsafe(no_mangle)]
pub extern "C" fn text_ptr() -> *const u8 {
    PLAYER.with_borrow(|player| player.text.as_ptr())
}

#[unsafe(no_mangle)]
pub extern "C" fn text_len() -> usize {
    PLAYER.with_borrow(|player| player.text.len())
}
