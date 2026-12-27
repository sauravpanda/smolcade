pub(crate) use crate::landscape::Picture;
use crate::{Error, landscape::Landscape, suggest::hint};
use serde::{Deserialize, Serialize};
use std::{
    cmp::Ordering,
    collections::{BTreeMap, BTreeSet},
    ops::Bound::{Included, Unbounded},
};

pub const BUTTONS: [&str; 6] = ["up", "down", "left", "right", "a", "b"];

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct GameDef {
    name: String,
    size: [f64; 2],
    #[serde(default = "black")]
    background: String,
    #[serde(default)]
    font: Font,
    #[serde(default)]
    pixelated: bool,
    #[serde(default)]
    image: String,
    #[serde(default)]
    sprites: BTreeMap<String, Sprite>,
    entities: BTreeMap<String, EntityDef>,
}

#[derive(Clone, Copy, Debug, Default, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Font {
    #[default]
    Mono,
    Sans,
    Serif,
}

/// A part of the game's image. The player of a game draws it, so nothing here
/// changes how a game plays out.
#[derive(Clone, Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Sprite {
    pub at: [u32; 2],
    pub size: [u32; 2],
    #[serde(default = "one")]
    pub frames: u32,
    /// Frames in a row of the image, before they go on below. 0 means all of them.
    #[serde(default)]
    pub columns: u32,
    /// The size in game pixels of one copy, if the sprite repeats instead of stretching.
    pub tile: Option<[f64; 2]>,
    /// File name of its image. Once a game is loaded, this is never empty.
    #[serde(default)]
    pub image: String,
    /// Whether what is magenta in the image shows in the color of the entity.
    #[serde(default)]
    pub recolor: bool,
}

impl Sprite {
    /// How far the frames reach in the image, to the right and down.
    pub fn end(&self) -> [u64; 2] {
        let columns = if self.columns == 0 {
            self.frames
        } else {
            self.columns.min(self.frames)
        };
        let rows = self.frames.div_ceil(columns.max(1));
        let end = |i: usize, n: u32| u64::from(self.at[i]) + u64::from(self.size[i]) * u64::from(n);
        [end(0, columns), end(1, rows)]
    }

    fn check(&self) -> Result<(), &'static str> {
        if self.size.contains(&0) {
            return Err("`size` must be [width, height] of at least 1 image pixel");
        }
        if self.frames == 0 {
            return Err("`frames` must be at least 1");
        }
        if self.tile.is_some_and(|t| !t.iter().all(|v| *v >= 1.0)) {
            return Err("`tile` must be [width, height] of at least 1 game pixel");
        }
        if self.tile.is_some() && self.recolor {
            return Err("`tile` and `recolor` cannot be used together");
        }
        Ok(())
    }
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct EntityDef {
    pos: [f64; 2],
    size: [f64; 2],
    #[serde(default)]
    velocity: [f64; 2],
    #[serde(default = "white")]
    color: String,
    #[serde(default = "yes")]
    visible: bool,
    #[serde(default)]
    text: String,
    #[serde(default)]
    sprite: String,
    #[serde(default)]
    frame: u32,
    #[serde(default)]
    layer: f64,
    #[serde(default)]
    fixed: bool,
}

fn one() -> u32 {
    1
}
fn is_zero<T: Default + PartialEq>(value: &T) -> bool {
    *value == T::default()
}
fn black() -> String {
    "#000000".into()
}
fn white() -> String {
    "#ffffff".into()
}
fn yes() -> bool {
    true
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Entity {
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
    pub vx: f64,
    pub vy: f64,
    pub color: String,
    pub visible: bool,
    pub text: String,
    /// Name of what to draw instead of a rectangle, or empty.
    #[serde(skip_serializing_if = "String::is_empty")]
    pub sprite: String,
    #[serde(skip_serializing_if = "is_zero")]
    pub frame: u32,
    #[serde(skip_serializing_if = "is_zero")]
    pub layer: f64,
    /// Whether it keeps its place on the screen when the camera moves.
    #[serde(skip_serializing_if = "is_zero")]
    pub fixed: bool,
}

/// What part of the world the screen shows: `x` and `y` are at its top left.
#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
pub struct Camera {
    pub x: f64,
    pub y: f64,
    pub zoom: f64,
}

impl Camera {
    /// Where the screen shows a box of the world.
    fn shows(&self, [x, y, w, h]: [f64; 4]) -> [f64; 4] {
        let zoom = self.zoom;
        [(x - self.x) * zoom, (y - self.y) * zoom, w * zoom, h * zoom]
    }
}

impl Default for Camera {
    /// With this, positions in the world and on the screen are the same.
    fn default() -> Camera {
        Camera {
            x: 0.0,
            y: 0.0,
            zoom: 1.0,
        }
    }
}

impl Default for Entity {
    /// What an entity has when nothing else is said, as in game.json.
    fn default() -> Entity {
        Entity {
            x: 0.0,
            y: 0.0,
            w: 0.0,
            h: 0.0,
            vx: 0.0,
            vy: 0.0,
            color: white(),
            visible: true,
            text: String::new(),
            sprite: String::new(),
            frame: 0,
            layer: 0.0,
            fixed: false,
        }
    }
}

impl Entity {
    pub fn overlaps(&self, o: &Entity) -> bool {
        self.x < o.x + o.w && o.x < self.x + self.w && self.y < o.y + o.h && o.y < self.y + self.h
    }
}

/// Input for one tick. `buttons` has one bit per entry of [`BUTTONS`].
/// `pointer` is in game pixels and may lie outside the screen.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Input {
    pub buttons: u8,
    pub pointer: Option<(f64, f64)>,
}

#[derive(Clone, Debug)]
pub struct World {
    pub name: String,
    pub size: [f64; 2],
    pub background: String,
    pub font: Font,
    /// Whether the image is drawn with sharp pixels instead of smoothly.
    pub pixelated: bool,
    /// File names of the images that hold the sprites.
    pub images: BTreeSet<String>,
    pub sprites: BTreeMap<String, Sprite>,
    pub entities: BTreeMap<String, Entity>,
    pub tick: u64,
    pub events: Vec<(u64, String)>,
    pub log: Vec<String>,
    pub camera: Camera,
    pub landscape: Landscape,
    /// The camera of the last picture, which is what the player points at.
    pub(crate) seen: Camera,
    pub(crate) input: Input,
    pub(crate) previous_buttons: u8,
    pub(crate) rng: u64,
    /// Whether the script ever removed an entity. Only changes what `move` accepts as a mistake.
    pub(crate) removed_any: bool,
    /// Entities that `move` and `pairs(entities)` went through so far, for `Game::work`.
    pub(crate) visited: u64,
}

impl World {
    pub(crate) fn parse(json: &str, seed: u64) -> Result<World, Error> {
        let mut def: GameDef = serde_json::from_str(json).map_err(|e| json_error(&e))?;
        let fail = |m: String| Error(format!("game.json: {m}"));
        if !def.size.iter().all(|v| *v >= 1.0) {
            return Err(fail(format!(
                "`size` must be [width, height] of at least 1, got {:?}",
                def.size
            )));
        }
        check_color(&def.background).map_err(|m| fail(format!("`background`: {m}")))?;
        let mut images: BTreeSet<String> = def.sprites.values().map(|s| s.image.clone()).collect();
        images.insert(def.image.clone());
        images.remove("");
        if images.is_empty() != def.sprites.is_empty() {
            return Err(fail(
                "`image` and `sprites` go together, like \"image\": \"art.png\", \
                 \"sprites\": { \"tree\": { \"at\": [0, 0], \"size\": [32, 32] } }"
                    .into(),
            ));
        }
        if let Some(image) = images.iter().find(|i| i.contains(['/', '\\', ':'])) {
            return Err(fail(format!(
                "`image` must name a file in the game's own folder, got {image:?}"
            )));
        }
        for (name, sprite) in &mut def.sprites {
            if sprite.image.is_empty() {
                sprite.image.clone_from(&def.image);
            }
            if sprite.image.is_empty() {
                return Err(fail(format!(
                    "sprite `{name}` names no image. Give it an `image`, or set one at the top \
                     for all sprites that name none."
                )));
            }
            sprite
                .check()
                .map_err(|m| fail(format!("sprite `{name}`: {m}")))?;
        }
        let mut entities = BTreeMap::new();
        for (name, e) in def.entities {
            check_color(&e.color).map_err(|m| fail(format!("entity `{name}`: {m}")))?;
            if e.size.iter().any(|v| *v < 0.0) {
                return Err(fail(format!(
                    "entity `{name}`: `size` cannot be negative, got {:?}",
                    e.size
                )));
            }
            if !e.sprite.is_empty() {
                check_sprite(&def.sprites, &e.sprite, e.frame)
                    .map_err(|m| fail(format!("entity `{name}`: {m}")))?;
            }
            entities.insert(
                name,
                Entity {
                    x: e.pos[0],
                    y: e.pos[1],
                    w: e.size[0],
                    h: e.size[1],
                    vx: e.velocity[0],
                    vy: e.velocity[1],
                    color: e.color,
                    visible: e.visible,
                    text: e.text,
                    sprite: e.sprite,
                    frame: e.frame,
                    layer: e.layer,
                    fixed: e.fixed,
                },
            );
        }
        Ok(World {
            name: def.name,
            size: def.size,
            background: def.background,
            font: def.font,
            pixelated: def.pixelated,
            images,
            sprites: def.sprites,
            entities,
            tick: 0,
            events: vec![],
            log: vec![],
            camera: Camera::default(),
            landscape: Landscape::default(),
            seen: Camera::default(),
            input: Input::default(),
            previous_buttons: 0,
            rng: seed,
            removed_any: false,
            visited: 0,
        })
    }

    /// Moves an entity by `dx`, then by `dy`. Each way it stops at the nearest
    /// entity whose name starts with `solids`, however far it moves. Those that it
    /// already overlaps do not stop it. Returns what stopped it, first by name.
    pub(crate) fn move_entity(
        &mut self,
        name: &str,
        [dx, dy]: [f64; 2],
        solids: &str,
    ) -> [Option<String>; 2] {
        self.visited += self.entities.len() as u64;
        let e = &self.entities[name];
        let fixed = e.fixed;
        let (mut x, mut y, w, h) = (e.x, e.y, e.w, e.h);
        let others = self
            .entities
            .range::<str, _>((Included(solids), Unbounded))
            .take_while(|(other, _)| other.starts_with(solids))
            .filter(|(other, s)| *other != name && s.fixed == fixed);
        let mut stops = [None, None];
        let mut target = x + dx;
        for (other, s) in others.clone() {
            if s.y < y + h
                && y < s.y + s.h
                && let Some(stop) = stop([x, target], w, [s.x, s.w])
            {
                target = stop;
                stops[0] = Some(other);
            }
        }
        x = target;
        target = y + dy;
        for (other, s) in others {
            if s.x < x + w
                && x < s.x + s.w
                && let Some(stop) = stop([y, target], h, [s.y, s.h])
            {
                target = stop;
                stops[1] = Some(other);
            }
        }
        y = target;
        let stops = stops.map(|s| s.cloned());
        let e = self.entities.get_mut(name).expect("looked up above");
        (e.x, e.y) = (x, y);
        stops
    }

    pub(crate) fn finish_tick(&mut self) {
        for e in self.entities.values_mut() {
            e.x += e.vx;
            e.y += e.vy;
        }
        self.previous_buttons = self.input.buttons;
        self.tick += 1;
    }

    /// FNV-1a over everything that affects the simulation.
    pub(crate) fn hash(&self, state_json: &str) -> u64 {
        let mut h = 0xcbf2_9ce4_8422_2325u64;
        let mut add = |bytes: &[u8]| {
            for b in (bytes.len() as u64).to_le_bytes().iter().chain(bytes) {
                h = (h ^ u64::from(*b)).wrapping_mul(0x100_0000_01b3);
            }
        };
        add(&self.tick.to_le_bytes());
        add(&self.rng.to_le_bytes());
        for (name, e) in &self.entities {
            add(name.as_bytes());
            for v in [e.x, e.y, e.w, e.h, e.vx, e.vy] {
                add(&v.to_bits().to_le_bytes());
            }
            add(e.color.as_bytes());
            add(&[u8::from(e.visible)]);
            add(e.text.as_bytes());
            // Only if used, so that games without them keep their hashes.
            if !e.sprite.is_empty() || e.layer != 0.0 {
                add(e.sprite.as_bytes());
                add(&e.frame.to_le_bytes());
                add(&e.layer.to_bits().to_le_bytes());
            }
            if e.fixed {
                add(b"fixed");
            }
        }
        if self.camera != Camera::default() {
            add(b"camera");
            for v in [self.camera.x, self.camera.y, self.camera.zoom] {
                add(&v.to_bits().to_le_bytes());
            }
        }
        self.landscape.hash(&mut add);
        for (tick, name) in &self.events {
            add(&tick.to_le_bytes());
            add(name.as_bytes());
        }
        add(state_json.as_bytes());
        h
    }

    /// Position and size on the screen, as the camera shows it.
    pub(crate) fn on_screen(&self, e: &Entity) -> [f64; 4] {
        if e.fixed {
            return [e.x, e.y, e.w, e.h];
        }
        self.camera.shows([e.x, e.y, e.w, e.h])
    }

    /// Whether any of it can show on the screen. Letters may reach a little out of their
    /// box, and drawing on whole pixels may move an edge by up to one.
    fn in_view(&self, e: &Entity) -> bool {
        let [x, y, w, h] = self.on_screen(e);
        let margin = if e.text.is_empty() { 1.0 } else { h.max(1.0) };
        let shows =
            |from: f64, length: f64, size: f64| from < size + margin && from + length > -margin;
        shows(x, w, self.size[0]) && shows(y, h, self.size[1])
    }

    /// The visible entities on the screen, in the order in which they are drawn: first
    /// the world, then what is fixed. Each is ordered by layer. Within a layer, text
    /// comes last, and the rest is ordered by name.
    pub fn drawn(&self) -> Vec<(&String, &Entity)> {
        let entities = self.entities.iter();
        let mut list: Vec<_> = entities
            .filter(|(_, e)| e.visible && self.in_view(e))
            .collect();
        let text = |e: &Entity| !e.text.is_empty();
        list.sort_by(|(_, a), (_, b)| {
            let layers = a.layer.partial_cmp(&b.layer).unwrap_or(Ordering::Equal);
            let kinds = a.fixed.cmp(&b.fixed).then(layers);
            kinds.then_with(|| text(a).cmp(&text(b)))
        });
        list
    }

    /// Text picture of the screen. Rectangles and sprites are drawn as the first letter
    /// of their name. Text is centred, one character per column.
    pub fn ascii(&self, columns: usize) -> String {
        let cell_w = self.size[0] / columns as f64;
        let cell_h = cell_w * 2.0;
        let rows = (self.size[1] / cell_h).ceil() as usize;
        let mut grid = vec![vec!['.'; columns]; rows];
        let mut fill = |name: &str, [left, top, w, h]: [f64; 4], text: &str| {
            if !text.is_empty() {
                let middle = [left + w / 2.0, top + h / 2.0];
                write_text(&mut grid, text, middle, [cell_w, cell_h]);
                return;
            }
            let mark = name.chars().next().unwrap_or('?');
            for (r, row) in grid.iter_mut().enumerate() {
                for (c, cell) in row.iter_mut().enumerate() {
                    let (x, y) = (c as f64 * cell_w, r as f64 * cell_h);
                    if x < left + w && left < x + cell_w && y < top + h && top < y + cell_h {
                        *cell = mark;
                    }
                }
            }
        };
        for p in self.landscape.drawn() {
            fill(&p.sprite, self.camera.shows([p.x, p.y, p.w, p.h]), "");
        }
        for (name, e) in self.drawn() {
            fill(name, self.on_screen(e), &e.text);
        }
        grid.into_iter()
            .map(|r| r.into_iter().collect::<String>() + "\n")
            .collect()
    }
}

/// SplitMix64, mapped to [0, 1).
pub(crate) fn random(state: &mut u64) -> f64 {
    *state = state.wrapping_add(0x9E37_79B9_7F4A_7C15);
    let mut z = *state;
    z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
    z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
    ((z ^ (z >> 31)) >> 11) as f64 / (1u64 << 53) as f64
}

fn write_text(grid: &mut [Vec<char>], text: &str, [x, y]: [f64; 2], [cell_w, cell_h]: [f64; 2]) {
    let row = (y / cell_h).floor();
    let left = (x / cell_w - text.chars().count() as f64 / 2.0).round();
    for (i, letter) in text.chars().enumerate() {
        let column = left + i as f64;
        // Negative numbers would become 0 below.
        if row < 0.0 || column < 0.0 {
            continue;
        }
        let line = grid.get_mut(row as usize);
        if let Some(cell) = line.and_then(|l| l.get_mut(column as usize)) {
            *cell = if letter.is_control() { ' ' } else { letter };
        }
    }
}

pub(crate) fn check_sprite(
    sprites: &BTreeMap<String, Sprite>,
    name: &str,
    frame: u32,
) -> Result<(), String> {
    let Some(sprite) = sprites.get(name) else {
        return Err(format!(
            "Unknown sprite `{name}`.{} Sprites are listed in game.json.",
            hint(name, sprites.keys().map(String::as_str))
        ));
    };
    if frame >= sprite.frames {
        return Err(format!(
            "Sprite `{name}` has no frame {frame}. Its frames are 0 to {}.",
            sprite.frames - 1
        ));
    }
    Ok(())
}

/// Where something `size` long that moves along one axis stops at a solid, if it does.
fn stop([from, to]: [f64; 2], size: f64, [start, length]: [f64; 2]) -> Option<f64> {
    if to > from && from + size <= start && start < to + size {
        let mut stop = start - size;
        // Rounding may leave a tiny overlap, and the solid would not stop the next move.
        while stop + size > start {
            stop = stop.next_down();
        }
        return Some(stop);
    }
    let end = start + length;
    (to < from && end <= from && to < end).then_some(end)
}

pub(crate) fn check_color(c: &str) -> Result<(), String> {
    let hex = c.strip_prefix('#').unwrap_or("");
    if hex.len() == 6 && hex.bytes().all(|b| b.is_ascii_hexdigit()) {
        return Ok(());
    }
    Err(format!("color must look like \"#ff8800\", got \"{c}\""))
}

impl Input {
    /// Parses "up+a", "@160,90" (the pointer), "@160,90+a" or "none".
    pub fn parse(text: &str) -> Result<Input, Error> {
        let mut input = Input::default();
        if text == "none" {
            return Ok(input);
        }
        for part in text.split('+') {
            if !part.starts_with('@') {
                input.buttons |= parse_buttons(part)
                    .map_err(|e| Error(format!("{e} A touch looks like @160,90.")))?;
            } else if input.pointer.is_some() {
                return Err(Error(format!(
                    "Only one pointer position at a time, got `{text}`. Use separate steps to move it."
                )));
            } else {
                input.pointer = Some(parse_pointer(part)?);
            }
        }
        Ok(input)
    }
}

/// Writes what `Input::parse` reads.
impl std::fmt::Display for Input {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        let held = (0..BUTTONS.len()).filter(|i| self.buttons & 1 << i != 0);
        let mut parts: Vec<String> = held.map(|i| BUTTONS[i].to_string()).collect();
        parts.extend(self.pointer.map(|(x, y)| format!("@{x},{y}")));
        if parts.is_empty() {
            parts.push("none".into());
        }
        f.write_str(&parts.join("+"))
    }
}

/// Positions outside the screen are fine: players can drag off its edge.
fn parse_pointer(text: &str) -> Result<(f64, f64), Error> {
    let number = |s: &str| s.trim().parse().ok().filter(|v: &f64| v.is_finite());
    text.strip_prefix('@')
        .and_then(|position| position.split_once(','))
        .and_then(|(x, y)| Some((number(x)?, number(y)?)))
        .ok_or_else(|| {
            Error(format!(
                "Pointer `{text}` should be @x,y in pixels, like @160,90"
            ))
        })
}

/// Parses "up+a" (or "none") into button bits.
pub fn parse_buttons(text: &str) -> Result<u8, Error> {
    if text == "none" {
        return Ok(0);
    }
    text.split('+').try_fold(0, |bits, name| {
        let i = BUTTONS.iter().position(|b| *b == name);
        i.map(|i| bits | 1 << i)
            .ok_or_else(|| Error(format!("Unknown button `{name}`.{}", hint(name, BUTTONS))))
    })
}

/// serde lists the valid fields for an unknown one; turn that into a suggestion.
fn json_error(e: &serde_json::Error) -> Error {
    let text = e.to_string();
    let quoted: Vec<&str> = text.split('`').skip(1).step_by(2).collect();
    let message = match quoted.split_first() {
        Some((name, options)) if text.starts_with("unknown field") => {
            format!(
                "Unknown field `{name}`.{}",
                hint(name, options.iter().copied())
            )
        }
        _ => text.split(" at line ").next().unwrap_or(&text).to_string(),
    };
    Error(format!("game.json:{}:{}: {message}", e.line(), e.column()))
}
