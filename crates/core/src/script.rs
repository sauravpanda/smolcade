use crate::{
    Error,
    suggest::hint,
    world::{BUTTONS, Input, World, check_color, parse_buttons},
};
use mlua::{
    Function, HookTriggers, Lua, LuaOptions, MetaMethod, StdLib, Table, UserData, UserDataMethods,
    UserDataRef, Value, VmState,
};
use serde_json::Value as Json;
use std::{
    cell::{Cell, RefCell},
    rc::Rc,
};

type Shared = Rc<RefCell<World>>;
type Unary = fn(f64) -> f64;

const FIELDS: [&str; 9] = ["x", "y", "w", "h", "vx", "vy", "color", "visible", "text"];
const HOOK_INTERVAL: u32 = 10_000;
/// Lua instructions allowed per tick, in units of HOOK_INTERVAL.
const TICK_BUDGET: u32 = 500;
const MEMORY_LIMIT: usize = 64 * 1024 * 1024;

fn err<T>(message: impl Into<String>) -> mlua::Result<T> {
    Err(mlua::Error::runtime(message.into()))
}

/// Lua's `^` operator, called from C (see `lua_config.h`).
#[unsafe(no_mangle)]
extern "C" fn smolcade_pow(x: f64, y: f64) -> f64 {
    libm::pow(x, y)
}

/// Handle given to scripts, so every field access can be checked.
struct EntityRef {
    name: String,
    world: Shared,
}

impl UserData for EntityRef {
    fn add_methods<M: UserDataMethods<Self>>(methods: &mut M) {
        methods.add_meta_method(MetaMethod::Index, |lua, this, key: String| {
            let world = this.world.borrow();
            let e = &world.entities[&this.name];
            Ok(match key.as_str() {
                "x" => Value::Number(e.x),
                "y" => Value::Number(e.y),
                "w" => Value::Number(e.w),
                "h" => Value::Number(e.h),
                "vx" => Value::Number(e.vx),
                "vy" => Value::Number(e.vy),
                "visible" => Value::Boolean(e.visible),
                "color" => Value::String(lua.create_string(&e.color)?),
                "text" => Value::String(lua.create_string(&e.text)?),
                _ => return err(unknown_field(&this.name, &key)),
            })
        });
        methods.add_meta_method(
            MetaMethod::NewIndex,
            |_, this, (key, value): (String, Value)| {
                let mut world = this.world.borrow_mut();
                let e = world
                    .entities
                    .get_mut(&this.name)
                    .expect("entities are never removed");
                let bad = |want: &str| {
                    let got = match &value {
                        Value::Number(n) => n.to_string(),
                        v => v.type_name().to_string(),
                    };
                    err(format!(
                        "entities.{}.{key} must be {want}, got {got}",
                        this.name
                    ))
                };
                let slot = match key.as_str() {
                    "x" => &mut e.x,
                    "y" => &mut e.y,
                    "w" => &mut e.w,
                    "h" => &mut e.h,
                    "vx" => &mut e.vx,
                    "vy" => &mut e.vy,
                    "visible" => match value {
                        Value::Boolean(b) => {
                            e.visible = b;
                            return Ok(());
                        }
                        _ => return bad("true or false"),
                    },
                    "color" => match &value {
                        Value::String(s) => {
                            let color = s.to_str()?.to_string();
                            check_color(&color).map_err(mlua::Error::runtime)?;
                            e.color = color;
                            return Ok(());
                        }
                        _ => return bad("a string like \"#ff8800\""),
                    },
                    "text" => {
                        e.text = match &value {
                            Value::String(s) => s.to_str()?.to_string(),
                            Value::Integer(i) => i.to_string(),
                            Value::Number(n) => n.to_string(),
                            _ => return bad("a string or number"),
                        };
                        return Ok(());
                    }
                    _ => return err(unknown_field(&this.name, &key)),
                };
                *slot = match value {
                    Value::Integer(i) => i as f64,
                    Value::Number(n) if n.is_finite() => n,
                    _ => return bad("a finite number"),
                };
                Ok(())
            },
        );
    }
}

fn unknown_field(entity: &str, key: &str) -> String {
    format!(
        "Unknown field `{key}` on entities.{entity}.{} Keep your own values in the `state` table.",
        hint(key, FIELDS)
    )
}

struct Entities(Shared);

impl UserData for Entities {
    fn add_methods<M: UserDataMethods<Self>>(methods: &mut M) {
        methods.add_meta_method(MetaMethod::Index, |_, this, name: String| {
            let world = this.0.borrow();
            if !world.entities.contains_key(&name) {
                let names = world.entities.keys().map(String::as_str);
                return err(format!("Unknown entity `{name}`.{}", hint(&name, names)));
            }
            Ok(EntityRef {
                name,
                world: this.0.clone(),
            })
        });
        methods.add_meta_method(
            MetaMethod::NewIndex,
            |_, _, (name, _): (String, Value)| -> mlua::Result<()> {
                err(format!(
                    "Cannot assign entities.{name}. Declare entities in game.json."
                ))
            },
        );
    }
}

/// A running game.
pub struct Game {
    lua: Lua,
    world: Shared,
    budget: Rc<Cell<u32>>,
}

/// Outcome of one gameplay test: `Err` holds the failure message.
pub struct TestResult {
    pub name: String,
    pub outcome: Result<(), Error>,
}

impl Game {
    pub fn new(game_json: &str, main_lua: &str, seed: u64) -> Result<Game, Error> {
        let world = Rc::new(RefCell::new(World::parse(game_json, seed)?));
        let budget = Rc::new(Cell::new(TICK_BUDGET));
        let lua = setup(&world, &budget).map_err(|e| lua_error(&e))?;
        lua.load(main_lua)
            .set_name("=main.lua")
            .exec()
            .map_err(|e| lua_error(&e))?;
        match lua.globals().raw_get::<Value>("update") {
            Ok(Value::Function(_)) => Ok(Game { lua, world, budget }),
            _ => Err(Error(
                "main.lua: missing `function update() ... end`. The engine calls it once per tick (60 per second).".into(),
            )),
        }
    }

    pub fn tick(&mut self, input: Input) -> Result<(), Error> {
        advance(&self.lua, &self.world, &self.budget, input).map_err(|e| lua_error(&e))
    }

    pub fn world(&self) -> std::cell::Ref<'_, World> {
        self.world.borrow()
    }

    /// The script's `state` table as JSON, with keys sorted.
    pub fn state(&self) -> Result<Json, Error> {
        let state = self
            .lua
            .globals()
            .raw_get::<Value>("state")
            .map_err(|e| lua_error(&e))?;
        to_json(&state, "state", 0).map_err(Error)
    }

    pub fn hash(&self) -> Result<u64, Error> {
        Ok(self.world.borrow().hash(&self.state()?.to_string()))
    }

    /// Runs every `test(name, fn)` in `tests_lua`, each in a fresh game.
    pub fn run_tests(
        game_json: &str,
        main_lua: &str,
        tests_lua: &str,
    ) -> Result<Vec<TestResult>, Error> {
        let mut results = vec![];
        loop {
            let game = Game::new(game_json, main_lua, 1)?;
            let tests = game.load_tests(tests_lua).map_err(|e| lua_error(&e))?;
            let Some((name, body)) = tests.into_iter().nth(results.len()) else {
                return Ok(results);
            };
            game.budget.set(TICK_BUDGET);
            let outcome = body.call::<()>(()).map_err(|e| lua_error(&e));
            results.push(TestResult { name, outcome });
        }
    }

    fn load_tests(&self, source: &str) -> mlua::Result<Vec<(String, Function)>> {
        let tests = Rc::new(RefCell::new(vec![]));
        let globals = self.lua.globals();
        let list = tests.clone();
        globals.raw_set(
            "test",
            self.lua
                .create_function(move |_, (name, body): (String, Function)| {
                    list.borrow_mut().push((name, body));
                    Ok(())
                })?,
        )?;
        let (world, budget) = (self.world.clone(), self.budget.clone());
        globals.raw_set(
            "step",
            self.lua
                .create_function(move |lua, (ticks, buttons): (u32, Option<String>)| {
                    let buttons = parse_buttons(buttons.as_deref().unwrap_or("none"))
                        .map_err(|e| mlua::Error::runtime(e.0))?;
                    for _ in 0..ticks {
                        advance(
                            lua,
                            &world,
                            &budget,
                            Input {
                                buttons,
                                pointer: None,
                            },
                        )?;
                    }
                    Ok(())
                })?,
        )?;
        let world = self.world.clone();
        globals.raw_set(
            "event_count",
            self.lua.create_function(move |_, name: String| {
                Ok(world
                    .borrow()
                    .events
                    .iter()
                    .filter(|(_, n)| *n == name)
                    .count())
            })?,
        )?;
        self.budget.set(TICK_BUDGET);
        self.lua.load(source).set_name("=tests.lua").exec()?;
        Ok(tests.take())
    }
}

fn advance(lua: &Lua, world: &Shared, budget: &Cell<u32>, input: Input) -> mlua::Result<()> {
    world.borrow_mut().input = input;
    budget.set(TICK_BUDGET);
    lua.globals()
        .raw_get::<Function>("update")?
        .call::<()>(())?;
    world.borrow_mut().finish_tick();
    Ok(())
}

fn setup(world: &Shared, budget: &Rc<Cell<u32>>) -> mlua::Result<Lua> {
    let lua = Lua::new_with(
        StdLib::MATH | StdLib::TABLE | StdLib::STRING | StdLib::UTF8,
        LuaOptions::default(),
    )?;
    lua.set_memory_limit(MEMORY_LIMIT)?;
    let globals = lua.globals();

    // libc math functions round differently per platform, so use libm everywhere.
    let math: Table = globals.raw_get("math")?;
    let unary: [(&str, Unary); 10] = [
        ("sin", libm::sin),
        ("cos", libm::cos),
        ("tan", libm::tan),
        ("asin", libm::asin),
        ("acos", libm::acos),
        ("exp", libm::exp),
        ("sinh", libm::sinh),
        ("cosh", libm::cosh),
        ("tanh", libm::tanh),
        ("log10", libm::log10),
    ];
    for (name, f) in unary {
        math.raw_set(name, lua.create_function(move |_, x: f64| Ok(f(x)))?)?;
    }
    math.raw_set(
        "atan",
        lua.create_function(|_, (y, x): (f64, Option<f64>)| Ok(libm::atan2(y, x.unwrap_or(1.0))))?,
    )?;
    math.raw_set(
        "log",
        lua.create_function(|_, (x, base): (f64, Option<f64>)| {
            Ok(base.map_or(libm::log(x), |b| libm::log(x) / libm::log(b)))
        })?,
    )?;
    math.raw_set(
        "pow",
        lua.create_function(|_, (x, y): (f64, f64)| Ok(libm::pow(x, y)))?,
    )?;
    // C leaves the exponent of inf and nan undefined.
    math.raw_set(
        "frexp",
        lua.create_function(|_, x: f64| Ok(libm::frexp(x)))?,
    )?;

    let w = world.clone();
    globals.raw_set(
        "__random_float",
        lua.create_function(move |_, ()| Ok(w.borrow_mut().random()))?,
    )?;
    lua.load(include_str!("prelude.lua"))
        .set_name("=prelude.lua")
        .exec()?;

    let w = world.clone();
    globals.raw_set(
        "print",
        lua.create_function(move |lua, args: mlua::Variadic<Value>| {
            let to_string: Function = lua.globals().raw_get("tostring")?;
            let parts: Vec<String> = args
                .iter()
                .map(|v| to_string.call(v.clone()))
                .collect::<mlua::Result<_>>()?;
            let mut world = w.borrow_mut();
            let line = format!("[tick {}] {}", world.tick, parts.join(" "));
            world.log.push(line);
            Ok(())
        })?,
    )?;
    let w = world.clone();
    globals.raw_set(
        "emit",
        lua.create_function(move |_, name: String| {
            let mut world = w.borrow_mut();
            let tick = world.tick;
            world.events.push((tick, name));
            Ok(())
        })?,
    )?;
    globals.raw_set(
        "hit",
        lua.create_function(|_, (a, b): (Value, Value)| {
            let entity = |v: &Value| -> mlua::Result<UserDataRef<EntityRef>> {
                let found = v.as_userdata().and_then(|u| u.borrow::<EntityRef>().ok());
                found.ok_or_else(|| {
                    mlua::Error::runtime(format!(
                        "hit(a, b) needs two entities, like hit(entities.ball, entities.wall), got a {}",
                        v.type_name()
                    ))
                })
            };
            let (a, b) = (entity(&a)?, entity(&b)?);
            let world = a.world.borrow();
            Ok(world.entities[&a.name].overlaps(&world.entities[&b.name]))
        })?,
    )?;

    let input = lua.create_table()?;
    for (name, edge) in [("down", false), ("pressed", true)] {
        let w = world.clone();
        let read = move |_: &Lua, button: String| {
            let bit = parse_buttons(&button).map_err(|e| mlua::Error::runtime(e.0))?;
            let world = w.borrow();
            let blocked = if edge { world.previous_buttons } else { 0 };
            Ok(bit != 0 && world.input.buttons & !blocked & bit == bit)
        };
        input.raw_set(name, lua.create_function(read)?)?;
    }
    let w = world.clone();
    input.raw_set(
        "pointer",
        lua.create_function(move |_, ()| {
            let p = w.borrow().input.pointer;
            Ok((p.map(|p| p.0), p.map(|p| p.1)))
        })?,
    )?;
    globals.raw_set("input", input)?;
    globals.raw_set("entities", Entities(world.clone()))?;
    globals.raw_set("state", lua.create_table()?)?;
    let screen = lua.create_table()?;
    screen.raw_set("w", world.borrow().size[0])?;
    screen.raw_set("h", world.borrow().size[1])?;
    globals.raw_set("screen", screen)?;

    let strict = lua.create_table()?;
    strict.raw_set(
        "__index",
        lua.create_function(|_, (_, name): (Value, String)| -> mlua::Result<()> {
            const API: [&str; 12] = [
                "entities", "state", "input", "screen", "hit", "emit", "print", "math", "string",
                "table", "pairs", "ipairs",
            ];
            err(format!(
                "Unknown global `{name}`.{} Declare your own with `local`, or keep it in `state`.",
                hint(&name, API)
            ))
        })?,
    )?;
    globals.set_metatable(Some(strict))?;

    let budget = budget.clone();
    lua.set_hook(
        HookTriggers::new().every_nth_instruction(HOOK_INTERVAL),
        move |_, debug| match budget.get().checked_sub(1) {
            Some(left) => {
                budget.set(left);
                Ok(VmState::Continue)
            }
            None => {
                let file = debug
                    .source()
                    .short_src
                    .map_or("main.lua".into(), |s| s.into_owned());
                let line = debug
                    .current_line()
                    .map_or(String::new(), |l| format!(":{l}"));
                err(format!(
                    "{file}{line}: Script ran too long in a single tick. Is there an infinite loop?"
                ))
            }
        },
    )?;
    Ok(lua)
}

fn to_json(value: &Value, path: &str, depth: usize) -> Result<Json, String> {
    if depth > 16 {
        return Err(format!(
            "{path} is nested too deeply. Does it contain itself?"
        ));
    }
    Ok(match value {
        Value::Nil => Json::Null,
        Value::Boolean(b) => (*b).into(),
        Value::Integer(i) => (*i).into(),
        Value::Number(n) => serde_json::Number::from_f64(*n)
            .map(Json::Number)
            .ok_or_else(|| format!("{path} is {n}, which is not a finite number"))?,
        Value::String(s) => s.to_string_lossy().into(),
        Value::Table(t) => {
            let len = t.raw_len();
            let entries: Vec<(Value, Value)> = t
                .pairs()
                .collect::<mlua::Result<_>>()
                .map_err(|e| e.to_string())?;
            if len > 0 && entries.len() == len {
                let items = (1..=len).map(|i| {
                    let v: Value = t.raw_get(i).map_err(|e| e.to_string())?;
                    to_json(&v, &format!("{path}[{i}]"), depth + 1)
                });
                return Ok(Json::Array(items.collect::<Result<_, _>>()?));
            }
            let mut map = serde_json::Map::new();
            for (k, v) in entries {
                let key = match &k {
                    Value::String(s) => s.to_string_lossy(),
                    Value::Integer(i) => i.to_string(),
                    _ => {
                        return Err(format!(
                            "{path} has a {} key; use strings or integers",
                            k.type_name()
                        ));
                    }
                };
                let item = to_json(&v, &format!("{path}.{key}"), depth + 1)?;
                map.insert(key, item);
            }
            Json::Object(map)
        }
        other => {
            return Err(format!(
                "{path} holds a {}; `state` may only hold numbers, strings, booleans and tables",
                other.type_name()
            ));
        }
    })
}

/// Keeps the message and position, drops Lua's traceback.
fn lua_error(e: &mlua::Error) -> Error {
    let text = match e {
        mlua::Error::CallbackError { traceback, cause } => {
            let mut cause = cause.as_ref();
            while let mlua::Error::CallbackError { cause: inner, .. } = cause {
                cause = inner.as_ref();
            }
            let position = traceback
                .lines()
                .map(str::trim)
                .find(|l| l.starts_with("main.lua:") || l.starts_with("tests.lua:"))
                .and_then(|l| l.split(": ").next())
                .unwrap_or("main.lua");
            format!("{position}: {}", message(cause))
        }
        other => message(other),
    };
    Error(text)
}

fn message(e: &mlua::Error) -> String {
    if let mlua::Error::MemoryError(_) = e {
        return format!(
            "Script used more than {} MB of memory.",
            MEMORY_LIMIT / 1024 / 1024
        );
    }
    let text = e.to_string();
    let text = text.split("\nstack traceback:").next().unwrap_or(&text);
    text.trim_start_matches("runtime error: ")
        .trim_start_matches("syntax error: ")
        .to_string()
}

const _: () = assert!(BUTTONS.len() <= 8);
