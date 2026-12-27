//! Deterministic simulation core. No file system, clock or OS access: callers
//! pass sources in as strings and drive the game one tick at a time.

mod landscape;
mod player;
mod random;
mod script;
mod suggest;
mod world;

pub use landscape::{Landscape, Picture};
pub use player::Player;
pub use random::RandomInput;
pub use script::{Game, ReadFile, TestResult};
pub use suggest::{group_names, group_title, list_names, split_number};
pub use world::{BUTTONS, Camera, Entity, Font, Input, Sprite, World, parse_buttons};

/// An error meant to be read by the author of a game, human or model.
#[derive(Debug, Clone)]
pub struct Error(pub String);

impl std::fmt::Display for Error {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(&self.0)
    }
}
impl std::error::Error for Error {}
