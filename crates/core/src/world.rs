use crate::{Error, suggest::hint};
use serde::{Deserialize, Serialize};
use std::{
    collections::BTreeMap,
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
    entities: BTreeMap<String, EntityDef>,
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

#[derive(Clone, Debug, Serialize)]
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
#[derive(Clone, Copy, Debug, Default)]
pub struct Input {
    pub buttons: u8,
    pub pointer: Option<(f64, f64)>,
}

#[derive(Clone, Debug)]
pub struct World {
    pub name: String,
    pub size: [f64; 2],
    pub background: String,
    pub entities: BTreeMap<String, Entity>,
    pub tick: u64,
    pub events: Vec<(u64, String)>,
    pub log: Vec<String>,
    pub(crate) input: Input,
    pub(crate) previous_buttons: u8,
    pub(crate) rng: u64,
    /// Whether the script ever removed an entity. Only changes an error message.
    pub(crate) removed_any: bool,
}

impl World {
    pub(crate) fn parse(json: &str, seed: u64) -> Result<World, Error> {
        let def: GameDef = serde_json::from_str(json).map_err(|e| json_error(&e))?;
        let fail = |m: String| Error(format!("game.json: {m}"));
        if !def.size.iter().all(|v| *v >= 1.0) {
            return Err(fail(format!(
                "`size` must be [width, height] of at least 1, got {:?}",
                def.size
            )));
        }
        check_color(&def.background).map_err(|m| fail(format!("`background`: {m}")))?;
        let mut entities = BTreeMap::new();
        for (name, e) in def.entities {
            check_color(&e.color).map_err(|m| fail(format!("entity `{name}`: {m}")))?;
            if e.size.iter().any(|v| *v < 0.0) {
                return Err(fail(format!(
                    "entity `{name}`: `size` cannot be negative, got {:?}",
                    e.size
                )));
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
                },
            );
        }
        Ok(World {
            name: def.name,
            size: def.size,
            background: def.background,
            entities,
            tick: 0,
            events: vec![],
            log: vec![],
            input: Input::default(),
            previous_buttons: 0,
            rng: seed,
            removed_any: false,
        })
    }

    /// SplitMix64, mapped to [0, 1).
    pub(crate) fn random(&mut self) -> f64 {
        self.rng = self.rng.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = self.rng;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        ((z ^ (z >> 31)) >> 11) as f64 / (1u64 << 53) as f64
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
        let e = &self.entities[name];
        let (mut x, mut y, w, h) = (e.x, e.y, e.w, e.h);
        let others = self
            .entities
            .range::<str, _>((Included(solids), Unbounded))
            .take_while(|(other, _)| other.starts_with(solids))
            .filter(|(other, _)| *other != name);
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
        }
        for (tick, name) in &self.events {
            add(&tick.to_le_bytes());
            add(name.as_bytes());
        }
        add(state_json.as_bytes());
        h
    }

    /// Text picture of the screen. Rectangles are drawn as the first letter of
    /// their name. Text is centred above them, one character per column.
    pub fn ascii(&self, columns: usize) -> String {
        let cell_w = self.size[0] / columns as f64;
        let cell_h = cell_w * 2.0;
        let rows = (self.size[1] / cell_h).ceil() as usize;
        let mut grid = vec![vec!['.'; columns]; rows];
        let shown = |text: bool| {
            let entities = self.entities.iter();
            entities.filter(move |(_, e)| e.visible && e.text.is_empty() != text)
        };
        for (name, e) in shown(false) {
            let mark = name.chars().next().unwrap_or('?');
            for (r, row) in grid.iter_mut().enumerate() {
                for (c, cell) in row.iter_mut().enumerate() {
                    let (x, y) = (c as f64 * cell_w, r as f64 * cell_h);
                    if x < e.x + e.w && e.x < x + cell_w && y < e.y + e.h && e.y < y + cell_h {
                        *cell = mark;
                    }
                }
            }
        }
        for (_, e) in shown(true) {
            let row = ((e.y + e.h / 2.0) / cell_h).floor();
            let middle = (e.x + e.w / 2.0) / cell_w;
            let left = (middle - e.text.chars().count() as f64 / 2.0).round();
            for (i, letter) in e.text.chars().enumerate() {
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
        grid.into_iter()
            .map(|r| r.into_iter().collect::<String>() + "\n")
            .collect()
    }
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
