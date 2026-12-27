use crate::{
    Error,
    suggest::hint,
    world::{
        BUTTONS, Camera, Entity, Input, Picture, Sprite, World, check_color, check_sprite,
        parse_buttons, random,
    },
};
use mlua::{
    AnyUserData, Function, HookTriggers, Lua, LuaOptions, LuaString, MetaMethod, StdLib, Table,
    UserData, UserDataMethods, UserDataRef, Value, VmState,
    chunk::{Chunk, ChunkMode},
};
use serde_json::Value as Json;
use std::{
    cell::{Cell, RefCell},
    collections::BTreeMap,
    fmt::Arguments,
    rc::Rc,
};

pub(crate) type Shared = Rc<RefCell<World>>;
type Unary = fn(f64) -> f64;

/// Returns the text of a file such as `units.lua` in the game's folder, or an error
/// that says why it cannot. The core has no file system, so its caller supplies this.
pub type ReadFile = Rc<dyn Fn(&str) -> Result<String, Error>>;

/// `sprite` comes before `frame`, because setting it starts at frame 0.
const FIELDS: [&str; 13] = [
    "x", "y", "w", "h", "vx", "vy", "color", "visible", "text", "sprite", "frame", "layer", "fixed",
];
/// What `place` takes.
const PICTURE_FIELDS: [&str; 7] = ["x", "y", "w", "h", "frame", "layer", "color"];
const HOOK_INTERVAL: u32 = 10_000;
/// Lua instructions allowed per tick, in units of HOOK_INTERVAL.
pub(crate) const TICK_BUDGET: u32 = 500;
const MEMORY_LIMIT: usize = 64 * 1024 * 1024;
/// `create` refuses to go past this many entities, so a leak shows up early.
const ENTITY_LIMIT: usize = 1000;
/// `place` refuses to go past this many pictures.
const PICTURE_LIMIT: usize = 10_000;
/// Longest name for `require`. Lua cuts the names of files in errors after 59 characters.
const FILE_NAME_LIMIT: usize = 50;
/// How deep tables in `state` can go.
pub(crate) const STATE_DEPTH: usize = 16;
/// Longest `state` shown with a failed test, in characters.
const STATE_SHOWN: usize = 1000;

fn err<T>(message: impl Into<String>) -> mlua::Result<T> {
    Err(mlua::Error::runtime(message.into()))
}

/// Lua's `^` operator, called from C (see `lua_config.h`).
#[unsafe(no_mangle)]
extern "C" fn smolcade_pow(x: f64, y: f64) -> f64 {
    libm::pow(x, y)
}

/// Handle given to scripts, so every field access can be checked. Each entity
/// has one handle at most (see `Entities`), so scripts can compare handles and
/// use them as table keys.
pub(crate) struct EntityRef {
    name: String,
    world: Shared,
    removed: Cell<bool>,
}

impl EntityRef {
    fn check(&self) -> mlua::Result<()> {
        if !self.removed.get() {
            return Ok(());
        }
        err(format!(
            "Entity `{}` was removed, so it can no longer be used. Test with exists(entity) first.",
            self.name
        ))
    }
}

impl UserData for EntityRef {
    fn add_methods<M: UserDataMethods<Self>>(methods: &mut M) {
        methods.add_meta_method(MetaMethod::Index, |lua, this, key: String| {
            this.check()?;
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
                "sprite" => Value::String(lua.create_string(&e.sprite)?),
                "frame" => Value::Integer(e.frame.into()),
                "layer" => Value::Number(e.layer),
                "fixed" => Value::Boolean(e.fixed),
                _ => {
                    let label = format_args!("entities.{}", this.name);
                    return err(unknown_field(label, &key));
                }
            })
        });
        methods.add_meta_method(
            MetaMethod::NewIndex,
            |_, this, (key, value): (String, Value)| {
                this.check()?;
                let world = &mut *this.world.borrow_mut();
                let e = world
                    .entities
                    .get_mut(&this.name)
                    .expect("a handle that is not removed has an entity");
                let label = format_args!("entities.{}", this.name);
                set_field(e, &world.sprites, label, &key, &value)
            },
        );
    }
}

fn set_field(
    e: &mut Entity,
    sprites: &BTreeMap<String, Sprite>,
    label: Arguments,
    key: &str,
    value: &Value,
) -> mlua::Result<()> {
    let bad = |want: &str| {
        let got = match value {
            Value::Number(n) => n.to_string(),
            v => v.type_name().to_string(),
        };
        err(format!("{label}.{key} must be {want}, got {got}"))
    };
    let slot = match key {
        "x" => &mut e.x,
        "y" => &mut e.y,
        "w" => &mut e.w,
        "h" => &mut e.h,
        "vx" => &mut e.vx,
        "vy" => &mut e.vy,
        "layer" => &mut e.layer,
        "sprite" => match value {
            Value::String(s) => {
                let sprite = s.to_str()?.to_string();
                if !sprite.is_empty() {
                    check_sprite(sprites, &sprite, 0).map_err(mlua::Error::runtime)?;
                }
                (e.sprite, e.frame) = (sprite, 0);
                return Ok(());
            }
            _ => return bad("the name of a sprite, or \"\" for a rectangle"),
        },
        "frame" => {
            let frame = match value {
                Value::Integer(i) => u32::try_from(*i).ok(),
                Value::Number(n) if n.fract() == 0.0 && (0.0..1e9).contains(n) => Some(*n as u32),
                _ => None,
            };
            let Some(frame) = frame else {
                return bad("a whole number from 0");
            };
            if e.sprite.is_empty() {
                return err(format!("{label} has no sprite. Set `sprite` first."));
            }
            check_sprite(sprites, &e.sprite, frame).map_err(mlua::Error::runtime)?;
            e.frame = frame;
            return Ok(());
        }
        "visible" => match value {
            Value::Boolean(b) => {
                e.visible = *b;
                return Ok(());
            }
            _ => return bad("true or false"),
        },
        "fixed" => match value {
            Value::Boolean(b) => {
                e.fixed = *b;
                return Ok(());
            }
            _ => return bad("true or false"),
        },
        "color" => match value {
            Value::String(s) => {
                let color = s.to_str()?.to_string();
                check_color(&color).map_err(mlua::Error::runtime)?;
                e.color = color;
                return Ok(());
            }
            _ => return bad("a string like \"#ff8800\""),
        },
        "text" => {
            e.text = match value {
                Value::String(s) => s.to_str()?.to_string(),
                Value::Integer(i) => i.to_string(),
                Value::Number(n) => n.to_string(),
                _ => return bad("a string or number"),
            };
            return Ok(());
        }
        _ => return err(unknown_field(label, key)),
    };
    *slot = match value {
        Value::Integer(i) => *i as f64,
        Value::Number(n) if n.is_finite() => *n,
        _ => return bad("a finite number"),
    };
    Ok(())
}

fn unknown_field(label: Arguments, key: &str) -> String {
    let in_lua = match key {
        "pos" => " In Lua, `pos` is `x` and `y`.".into(),
        "size" => " In Lua, `size` is `w` and `h`.".into(),
        "velocity" => " In Lua, `velocity` is `vx` and `vy`.".into(),
        _ => hint(key, FIELDS),
    };
    format!("Unknown field `{key}` on {label}.{in_lua} Keep your own values in the `state` table.")
}

/// Smallest and largest `camera.zoom`. Beyond these nothing useful would show.
const ZOOM: std::ops::RangeInclusive<f64> = 0.01..=100.0;

/// The `camera` global.
struct CameraRef(Shared);

fn unknown_camera_field(key: &str) -> String {
    format!(
        "Unknown field `{key}` on camera.{}",
        hint(key, ["x", "y", "zoom"])
    )
}

impl UserData for CameraRef {
    fn add_methods<M: UserDataMethods<Self>>(methods: &mut M) {
        methods.add_meta_method(MetaMethod::Index, |_, this, key: String| {
            let camera = this.0.borrow().camera;
            match key.as_str() {
                "x" => Ok(camera.x),
                "y" => Ok(camera.y),
                "zoom" => Ok(camera.zoom),
                _ => err(unknown_camera_field(&key)),
            }
        });
        methods.add_meta_method(
            MetaMethod::NewIndex,
            |_, this, (key, value): (String, Value)| {
                let camera = &mut this.0.borrow_mut().camera;
                let slot = match key.as_str() {
                    "x" => &mut camera.x,
                    "y" => &mut camera.y,
                    "zoom" => &mut camera.zoom,
                    _ => return err(unknown_camera_field(&key)),
                };
                let number = match value {
                    Value::Integer(i) => i as f64,
                    Value::Number(n) if n.is_finite() => n,
                    Value::Number(n) => {
                        return err(format!("camera.{key} must be a finite number, got {n}"));
                    }
                    v => {
                        let got = v.type_name();
                        return err(format!("camera.{key} must be a finite number, got a {got}"));
                    }
                };
                if key == "zoom" && !ZOOM.contains(&number) {
                    return err(format!(
                        "camera.zoom must be from {} to {}, got {number}. \
                         1 is the normal size and 2 is twice as large.",
                        ZOOM.start(),
                        ZOOM.end()
                    ));
                }
                *slot = number;
                Ok(())
            },
        );
    }
}

/// The `entities` global. `handles` maps names to the handles made so far.
pub(crate) struct Entities {
    world: Shared,
    handles: Table,
}

impl Entities {
    /// The handle of an entity that exists.
    fn handle(&self, lua: &Lua, name: &str) -> mlua::Result<AnyUserData> {
        if let Some(handle) = self.handles.raw_get(name)? {
            return Ok(handle);
        }
        let handle = lua.create_userdata(EntityRef {
            name: name.to_string(),
            world: self.world.clone(),
            removed: Cell::new(false),
        })?;
        self.handles.raw_set(name, &handle)?;
        Ok(handle)
    }

    /// Marks the handles of entities that are gone as removed.
    pub(crate) fn forget(&self, names: &[String]) -> mlua::Result<()> {
        for name in names {
            if let Some(handle) = self.handles.raw_get::<Option<AnyUserData>>(name.as_str())? {
                handle.borrow::<EntityRef>()?.removed.set(true);
                self.handles.raw_set(name.as_str(), Value::Nil)?;
            }
        }
        Ok(())
    }

    /// This side's handle for one of another game with the same entities.
    pub(crate) fn copy_handle(&self, lua: &Lua, other: &EntityRef) -> mlua::Result<AnyUserData> {
        if !other.removed.get() {
            return self.handle(lua, &other.name);
        }
        lua.create_userdata(EntityRef {
            name: other.name.clone(),
            world: self.world.clone(),
            removed: Cell::new(true),
        })
    }
}

impl UserData for Entities {
    fn add_methods<M: UserDataMethods<Self>>(methods: &mut M) {
        methods.add_meta_method(MetaMethod::Index, |lua, this, key: LuaString| {
            if let Some(handle) = this.handles.raw_get::<Option<AnyUserData>>(&key)? {
                return Ok(handle);
            }
            let name = key.to_string_lossy();
            {
                let world = this.world.borrow();
                if !world.entities.contains_key(&name) {
                    let names = world.entities.keys().map(String::as_str);
                    return err(format!(
                        "Unknown entity `{name}`.{} If it may not exist, ask exists({name:?}) first.",
                        hint(&name, names)
                    ));
                }
            }
            this.handle(lua, &name)
        });
        methods.add_meta_method(
            MetaMethod::NewIndex,
            |_, _, (name, value): (String, Value)| -> mlua::Result<()> {
                let instead = if value.is_nil() {
                    format!("remove(entities.{name})")
                } else {
                    format!("create(\"{name}\", {{ x = 0, y = 0, w = 8, h = 8 }})")
                };
                err(format!("Cannot assign entities.{name}. Use {instead}."))
            },
        );
    }
}

/// The handle in a script's value, if it is one.
fn entity(value: &Value) -> Option<UserDataRef<EntityRef>> {
    value.as_userdata()?.borrow::<EntityRef>().ok()
}

/// The first key in name order that is not one of `known`. Lua's own order is not
/// repeatable, so always report the same one.
fn unknown_key(fields: &Table, known: &[&str]) -> mlua::Result<Option<String>> {
    let mut unknown = vec![];
    for pair in fields.pairs::<Value, Value>() {
        match pair?.0 {
            Value::String(key) if known.iter().any(|f| key == *f) => {}
            Value::String(key) => unknown.push(key.to_string_lossy()),
            Value::Integer(i) => unknown.push(i.to_string()),
            key => unknown.push(key.type_name().to_string()),
        }
    }
    Ok(unknown.into_iter().min())
}

/// Sets the fields of `e` that the script gave. For errors, `call` is what it called,
/// `label` stands before the name of a field, and `what` is what it makes.
fn set_fields(
    e: &mut Entity,
    sprites: &BTreeMap<String, Sprite>,
    [call, label, what]: [Arguments; 3],
    known: &[&str],
    fields: &Table,
) -> mlua::Result<()> {
    for key in known {
        match fields.raw_get::<Value>(*key)? {
            Value::Nil if ["x", "y", "w", "h"].contains(key) => {
                return err(format!("{call} needs `{key}`. {what} needs x, y, w and h."));
            }
            Value::Nil => {}
            value => set_field(e, sprites, label, key, &value)?,
        }
    }
    if e.w < 0.0 || e.h < 0.0 {
        return err(format!(
            "{call}: `w` and `h` cannot be negative, got {} and {}",
            e.w, e.h
        ));
    }
    Ok(())
}

/// The entity described by `create(name, fields)`.
fn new_entity(
    sprites: &BTreeMap<String, Sprite>,
    name: &str,
    fields: &Table,
) -> mlua::Result<Entity> {
    let label = format_args!("entities.{name}");
    if let Some(key) = unknown_key(fields, &FIELDS)? {
        return err(unknown_field(label, &key));
    }
    let mut e = Entity::default();
    let call = format_args!("create(\"{name}\", ...)");
    let texts = [call, label, format_args!("An entity")];
    set_fields(&mut e, sprites, texts, &FIELDS, fields)?;
    Ok(e)
}

/// The picture described by `place(sprite, fields)`.
fn new_picture(
    sprites: &BTreeMap<String, Sprite>,
    sprite: &str,
    fields: &Table,
) -> mlua::Result<Picture> {
    let call = format_args!("place(\"{sprite}\", ...)");
    check_sprite(sprites, sprite, 0).map_err(mlua::Error::runtime)?;
    if let Some(key) = unknown_key(fields, &PICTURE_FIELDS)? {
        return err(format!(
            "Unknown field `{key}` in {call}.{} What moves, changes or has a text must be an entity.",
            hint(&key, PICTURE_FIELDS)
        ));
    }
    let mut e = Entity {
        sprite: sprite.to_string(),
        ..Entity::default()
    };
    let texts = [call, call, format_args!("A picture")];
    set_fields(&mut e, sprites, texts, &PICTURE_FIELDS, fields)?;
    Ok(Picture {
        sprite: e.sprite,
        frame: e.frame,
        x: e.x,
        y: e.y,
        w: e.w,
        h: e.h,
        color: e.color,
        // Adding 0 turns -0, which would have an order of its own, into 0.
        layer: e.layer + 0.0,
    })
}

/// Adds `entities`, `create`, `place`, `remove`, `move` and `exists`. Everything is ordered by
/// name, so the order in which entities were created never matters.
fn add_entity_api(lua: &Lua, world: &Shared) -> mlua::Result<()> {
    let globals = lua.globals();
    let handles = lua.create_table()?;
    let new_list = || Entities {
        world: world.clone(),
        handles: handles.clone(),
    };
    globals.raw_set("entities", new_list())?;

    let list = new_list();
    globals.raw_set(
        "create",
        lua.create_function(move |lua, (name, fields): (Value, Value)| {
            let (Value::String(name), Value::Table(fields)) = (&name, &fields) else {
                return err(format!(
                    "create(name, fields) needs a string and a table, like \
                     create(\"shot1\", {{ x = 10, y = 20, w = 4, h = 4 }}), got a {} and a {}",
                    name.type_name(),
                    fields.type_name()
                ));
            };
            let name = name.to_str()?.to_string();
            if name.is_empty() {
                return err("create(name, fields) needs a name that is not empty");
            }
            {
                let world = list.world.borrow();
                if world.entities.contains_key(&name) {
                    return err(format!(
                        "Entity `{name}` already exists. Give each entity its own name, \
                         such as \"{name}\" .. n, or remove the old one first."
                    ));
                }
                if world.entities.len() >= ENTITY_LIMIT {
                    return err(format!(
                        "Cannot create `{name}`: there are already {} entities, and the limit is \
                         {ENTITY_LIMIT}. Remove those that are no longer needed, such as shots \
                         that left the screen.",
                        world.entities.len()
                    ));
                }
            }
            let e = new_entity(&list.world.borrow().sprites, &name, fields)?;
            let handle = list.handle(lua, &name)?;
            list.world.borrow_mut().entities.insert(name, e);
            Ok(handle)
        })?,
    )?;

    let w = world.clone();
    globals.raw_set(
        "place",
        lua.create_function(move |_, (sprite, fields): (Value, Value)| {
            let (Value::String(sprite), Value::Table(fields)) = (&sprite, &fields) else {
                return err(format!(
                    "place(sprite, fields) needs the name of a sprite and a table, like \
                     place(\"tree\", {{ x = 10, y = 20, w = 16, h = 16 }}), got a {} and a {}",
                    sprite.type_name(),
                    fields.type_name()
                ));
            };
            let mut world = w.borrow_mut();
            if world.landscape.len() >= PICTURE_LIMIT {
                return err(format!(
                    "Cannot place another picture: there are already {PICTURE_LIMIT}, which is \
                     the limit. Use larger pictures, or a sprite with `tile` for the ground."
                ));
            }
            let picture = new_picture(&world.sprites, &sprite.to_str()?, fields)?;
            Ok(world.landscape.place(picture))
        })?,
    )?;

    let list = new_list();
    globals.raw_set(
        "remove",
        lua.create_function(move |_, value: Value| {
            let number = match value {
                Value::Integer(i) => Some(i as f64),
                Value::Number(n) => Some(n),
                _ => None,
            };
            if let Some(number) = number {
                let landscape = &mut list.world.borrow_mut().landscape;
                // Too large, negative or broken numbers stay different from any that exists.
                if f64::from(number as u32) == number && landscape.remove(number as u32) {
                    return Ok(());
                }
                return err(format!(
                    "remove({number}): place() never returned this number."
                ));
            }
            let Some(e) = entity(&value) else {
                return err(format!(
                    "remove(entity) needs an entity, like remove(entities.shot1), got a {}",
                    value.type_name()
                ));
            };
            if !e.removed.replace(true) {
                list.handles.raw_set(e.name.as_str(), Value::Nil)?;
                let mut world = list.world.borrow_mut();
                world.entities.remove(&e.name);
                world.removed_any = true;
            }
            Ok(())
        })?,
    )?;

    let list = new_list();
    globals.raw_set(
        "move",
        lua.create_function(
            move |lua, (e, dx, dy, solids): (Value, Value, Value, Value)| {
                let number = |v: &Value| match v {
                    Value::Integer(i) => Some(*i as f64),
                    Value::Number(n) if n.is_finite() => Some(*n),
                    _ => None,
                };
                let args = (entity(&e), number(&dx), number(&dy), &solids);
                let (Some(e), Some(dx), Some(dy), Value::String(solids)) = args else {
                    return err(
                        "move(entity, dx, dy, solids) needs an entity, two finite numbers and the \
                         start of the solids' names, like move(entities.player, 2, 0, \"wall\")",
                    );
                };
                e.check()?;
                let solids = solids.to_str()?;
                {
                    let world = list.world.borrow();
                    let mut names = world.entities.keys().map(String::as_str);
                    // Once something was removed, all solids may be gone on purpose.
                    if !world.removed_any && !names.any(|n| n.starts_with(&*solids)) {
                        return err(format!(
                            "move() found no solids: no entity has a name that starts with \
                             `{solids}`.{}",
                            hint(&solids, world.entities.keys().map(String::as_str))
                        ));
                    }
                }
                let [x, y] = list
                    .world
                    .borrow_mut()
                    .move_entity(&e.name, [dx, dy], &solids);
                let handle = |name: Option<String>| name.map(|n| list.handle(lua, &n)).transpose();
                Ok((handle(x)?, handle(y)?))
            },
        )?,
    )?;

    let w = world.clone();
    globals.raw_set(
        "exists",
        lua.create_function(move |_, value: Value| match &value {
            Value::String(name) => Ok(w.borrow().entities.contains_key(&name.to_string_lossy())),
            _ => match entity(&value) {
                Some(e) => Ok(!e.removed.get()),
                None => err(format!(
                    "exists(entity) needs a name or an entity, like exists(\"shot1\"), got a {}",
                    value.type_name()
                )),
            },
        })?,
    )?;

    // For `pairs(entities)` in prelude.lua: all names and handles, in name order.
    let list = new_list();
    globals.raw_set(
        "__entity_list",
        lua.create_function(move |lua, value: Value| {
            if !value.as_userdata().is_some_and(AnyUserData::is::<Entities>) {
                return Ok((None, None));
            }
            let names: Vec<String> = list.world.borrow().entities.keys().cloned().collect();
            list.world.borrow_mut().visited += names.len() as u64;
            let handles: Vec<AnyUserData> = names
                .iter()
                .map(|name| list.handle(lua, name))
                .collect::<mlua::Result<_>>()?;
            Ok((Some(names), Some(handles)))
        })?,
    )?;
    Ok(())
}

/// The game's other files, for `require`.
pub(crate) struct Files {
    read: ReadFile,
    /// Files are only read while the game loads. The browser cannot wait for one later.
    open: Cell<bool>,
    /// The first file that could not be read. The game must not go on without it, even
    /// if it caught the error, or it would play differently where the file exists.
    failed: RefCell<Option<Error>>,
}

impl Files {
    pub(crate) fn new(read: ReadFile) -> Files {
        Files {
            read,
            open: Cell::new(false),
            failed: RefCell::default(),
        }
    }

    /// For `require` in prelude.lua: compiles `name`.lua, without running it.
    fn compile(&self, lua: &Lua, name: &Value) -> mlua::Result<Function> {
        let Value::String(name) = name else {
            return err(format!(
                "require(name) needs the name of a file, like require(\"units\"), got a {}",
                name.type_name()
            ));
        };
        let name = name.to_string_lossy();
        let allowed = |c: char| c.is_ascii_alphanumeric() || c == '_' || c == '-';
        if name.is_empty() || name.len() > FILE_NAME_LIMIT || !name.chars().all(allowed) {
            return err(format!(
                "require(\"{name}\") needs the name of a file next to main.lua, without `.lua`: \
                 require(\"units\") loads units.lua. A name can have letters, digits, `_` and `-`, \
                 up to {FILE_NAME_LIMIT} in all."
            ));
        }
        if name == "main" || name == "tests" {
            return err(format!(
                "require(\"{name}\") is not possible: the engine runs {name}.lua itself. \
                 Move what you need into another file."
            ));
        }
        if !self.open.get() {
            return err(format!(
                "require(\"{name}\") comes too late: the game is already running. \
                 Call it at the top of the file."
            ));
        }
        let file = format!("{name}.lua");
        let source = (self.read)(&file).or_else(|e| {
            let error = format!("require(\"{name}\"): {e}");
            self.failed.borrow_mut().get_or_insert(Error(error.clone()));
            err(error)
        })?;
        chunk(lua, &source, &file).into_function()
    }

    /// Runs one of the two files that the engine starts itself, and those it requires.
    pub(crate) fn run(&self, lua: &Lua, source: &str, file: &str) -> Result<(), Error> {
        self.open.set(true);
        let result = chunk(lua, source, file).exec();
        self.open.set(false);
        result.map_err(|e| lua_error(&e))?;
        self.failed.take().map_or(Ok(()), Err)
    }
}

fn chunk<'a>(lua: &Lua, source: &'a str, file: &str) -> Chunk<'a> {
    lua.load(source)
        .set_name(format!("={file}"))
        .set_mode(ChunkMode::Text)
}

/// A running game.
pub struct Game {
    pub(crate) lua: Lua,
    pub(crate) world: Shared,
    budget: Rc<Cell<u32>>,
    files: Rc<Files>,
    /// Lua instructions of all ticks so far.
    instructions: u64,
}

type Tests = Rc<RefCell<Vec<(String, Function)>>>;

/// Outcome of one gameplay test: `Err` holds the failure message.
pub struct TestResult {
    pub name: String,
    pub outcome: Result<(), Error>,
}

impl Game {
    /// A game without other Lua files.
    pub fn new(game_json: &str, main_lua: &str, seed: u64) -> Result<Game, Error> {
        let read = |file: &str| Err(Error(format!("there is no file {file}")));
        Game::with_files(game_json, main_lua, Rc::new(read), seed)
    }

    /// A game whose main.lua can `require` the files that `read` returns.
    pub fn with_files(
        game_json: &str,
        main_lua: &str,
        read: ReadFile,
        seed: u64,
    ) -> Result<Game, Error> {
        let world = Rc::new(RefCell::new(World::parse(game_json, seed)?));
        let budget = Rc::new(Cell::new(TICK_BUDGET));
        let files = Rc::new(Files::new(read));
        let lua = setup(&world, &budget, &files).map_err(|e| lua_error(&e))?;
        files.run(&lua, main_lua, "main.lua")?;
        match lua.globals().raw_get::<Value>("update") {
            Ok(Value::Function(_)) => Ok(Game {
                lua,
                world,
                budget,
                files,
                instructions: 0,
            }),
            _ => Err(Error(
                "main.lua: missing `function update() ... end`. The engine calls it once per tick (60 per second).".into(),
            )),
        }
    }

    pub fn tick(&mut self, input: Input) -> Result<(), Error> {
        let result = advance(&self.lua, &self.world, &self.budget, input);
        self.instructions += u64::from((TICK_BUDGET - self.budget.get()) * HOOK_INTERVAL);
        result.map_err(|e| lua_error(&e))
    }

    /// How much work all ticks took so far: Lua instructions, to the nearest 10,000, and
    /// entities that the engine went through for the script. Unlike time, it is the same
    /// on every computer.
    pub fn work(&self) -> u64 {
        self.instructions + self.world.borrow().visited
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
        read: &ReadFile,
    ) -> Result<Vec<TestResult>, Error> {
        let mut results = vec![];
        loop {
            let game = Game::with_files(game_json, main_lua, read.clone(), 1)?;
            let tests = game.load_tests(tests_lua)?;
            let Some((name, body)) = tests.into_iter().nth(results.len()) else {
                return Ok(results);
            };
            game.budget.set(TICK_BUDGET);
            let outcome = body.call::<()>(()).map_err(|e| {
                let error = lua_error(&e);
                game.explain(error, main_lua, tests_lua)
            });
            results.push(TestResult { name, outcome });
        }
    }

    /// Adds the failing line and the game's values to a failed test, so that its
    /// author need not run the game again to see them.
    fn explain(&self, error: Error, main_lua: &str, tests_lua: &str) -> Error {
        let mut text = error.0;
        let mut position = text.splitn(3, ':');
        let source = match position.next() {
            Some("main.lua") => main_lua.to_string(),
            Some("tests.lua") => tests_lua.to_string(),
            Some(file) if is_lua_file(file) => (self.files.read)(file).unwrap_or_default(),
            _ => String::new(),
        };
        let number = position.next().and_then(|n| n.parse::<usize>().ok());
        let line = number.and_then(|n| source.lines().nth(n.checked_sub(1)?));
        if let Some(line) = line {
            text += &format!("\nline: {}", line.trim());
        }
        if let Ok(state) = self.state() {
            let state = state.to_string();
            let shown: String = state.chars().take(STATE_SHOWN).collect();
            let cut = if shown.len() < state.len() { "..." } else { "" };
            text += &format!(
                "\nat tick {}, state: {shown}{cut}",
                self.world.borrow().tick
            );
        }
        Error(text)
    }

    fn load_tests(&self, source: &str) -> Result<Vec<(String, Function)>, Error> {
        let tests = self.add_test_api().map_err(|e| lua_error(&e))?;
        self.budget.set(TICK_BUDGET);
        self.files.run(&self.lua, source, "tests.lua")?;
        Ok(tests.take())
    }

    /// Returns the list that each `test(name, fn)` adds itself to.
    fn add_test_api(&self) -> mlua::Result<Tests> {
        let tests = Tests::default();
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
                .create_function(move |lua, (ticks, input): (u32, Option<String>)| {
                    let input = Input::parse(input.as_deref().unwrap_or("none"))
                        .map_err(|e| mlua::Error::runtime(e.0))?;
                    for _ in 0..ticks {
                        advance(lua, &world, &budget, input)?;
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
        Ok(tests)
    }
}

fn advance(lua: &Lua, world: &Shared, budget: &Cell<u32>, input: Input) -> mlua::Result<()> {
    {
        let mut world = world.borrow_mut();
        world.input = input;
        world.seen = world.camera;
    }
    budget.set(TICK_BUDGET);
    lua.globals()
        .raw_get::<Function>("update")?
        .call::<()>(())?;
    world.borrow_mut().finish_tick();
    Ok(())
}

pub(crate) fn setup(
    world: &Shared,
    budget: &Rc<Cell<u32>>,
    files: &Rc<Files>,
) -> mlua::Result<Lua> {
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
        lua.create_function(move |_, ()| Ok(random(&mut w.borrow_mut().rng)))?,
    )?;
    globals.raw_set(
        "__error_text",
        lua.create_function(|lua, value: Value| match value {
            Value::Error(e) => Ok(Value::String(lua.create_string(lua_error(&e).0)?)),
            // Lua reports this one as a plain text of its own.
            Value::String(s) if s == "not enough memory" => {
                let text = message(&mlua::Error::MemoryError(String::new()));
                Ok(Value::String(lua.create_string(text)?))
            }
            other => Ok(other),
        })?,
    )?;
    let f = files.clone();
    globals.raw_set(
        "__compile_file",
        lua.create_function(move |lua, name: Value| f.compile(lua, &name))?,
    )?;
    add_entity_api(&lua, world)?;
    lua.load(include_str!("prelude.lua"))
        .set_name("=(engine)")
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
            let entity = |v: &Value| {
                let Some(e) = entity(v) else {
                    return err(format!(
                        "hit(a, b) needs two entities, like hit(entities.ball, entities.wall), got a {}",
                        v.type_name()
                    ));
                };
                e.check()?;
                Ok(e)
            };
            let (a, b) = (entity(&a)?, entity(&b)?);
            let world = a.world.borrow();
            let (first, second) = (&world.entities[&a.name], &world.entities[&b.name]);
            if first.fixed != second.fixed {
                let (fixed, other) = if first.fixed { (&a, &b) } else { (&b, &a) };
                return err(format!(
                    "hit() cannot compare `{}`, which is fixed on the screen, with `{}`, which \
                     is in the world.",
                    fixed.name, other.name
                ));
            }
            Ok(first.overlaps(second))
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
    let w = world.clone();
    input.raw_set(
        "world_pointer",
        lua.create_function(move |_, ()| {
            let world = w.borrow();
            let Camera { x, y, zoom } = world.seen;
            let p = world.input.pointer;
            Ok((p.map(|p| x + p.0 / zoom), p.map(|p| y + p.1 / zoom)))
        })?,
    )?;
    globals.raw_set("input", input)?;
    globals.raw_set("camera", CameraRef(world.clone()))?;
    globals.raw_set("state", lua.create_table()?)?;
    let screen = lua.create_table()?;
    screen.raw_set("w", world.borrow().size[0])?;
    screen.raw_set("h", world.borrow().size[1])?;
    globals.raw_set("screen", screen)?;

    let strict = lua.create_table()?;
    strict.raw_set(
        "__index",
        lua.create_function(|_, (_, name): (Value, String)| -> mlua::Result<()> {
            const API: [&str; 19] = [
                "entities", "create", "remove", "exists", "move", "state", "input", "screen",
                "hit", "emit", "print", "math", "string", "table", "pairs", "ipairs", "require",
                "camera", "place",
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

/// How `state` shows an entity. No string in `state` may start like this.
const ENTITY_MARKS: [&str; 2] = ["<entity ", "<removed entity "];

/// `state` as JSON, for reports and the hash. Two different states never give the same
/// JSON: what could be mistaken for something else is an error.
fn to_json(value: &Value, path: &str, depth: usize) -> Result<Json, String> {
    if depth > STATE_DEPTH {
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
        Value::String(s) => {
            let text = readable(s, path)?;
            if ENTITY_MARKS.iter().any(|mark| text.starts_with(mark)) {
                return Err(format!(
                    "{path} is {text:?}, which looks like an entity. Start it another way."
                ));
            }
            text.into()
        }
        Value::Table(t) => {
            let entries: Vec<(Value, Value)> = t
                .pairs()
                .collect::<mlua::Result<_>>()
                .map_err(|e| e.to_string())?;
            // A list has the keys 1, 2, 3 and so on, without a gap. `#` can see past one.
            let len = entries.len();
            let in_list = |k: &Value| match k {
                Value::Integer(i) => (1..=len as i64).contains(i),
                _ => false,
            };
            if len > 0 && entries.iter().all(|(k, _)| in_list(k)) {
                let items = (1..=len).map(|i| {
                    let v: Value = t.raw_get(i).map_err(|e| e.to_string())?;
                    to_json(&v, &format!("{path}[{i}]"), depth + 1)
                });
                return Ok(Json::Array(items.collect::<Result<_, _>>()?));
            }
            let mut map = serde_json::Map::new();
            for (k, v) in entries {
                let key = match &k {
                    Value::Integer(i) => i.to_string(),
                    Value::String(s) => {
                        let key = readable(s, &format!("a key in {path}"))?;
                        if key.parse::<i64>().is_ok_and(|i| i.to_string() == key) {
                            return Err(format!(
                                "{path} has the string \"{key}\" as a key, which looks like the \
                                 number {key}. Use the number: tonumber(key)."
                            ));
                        }
                        key
                    }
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
        Value::UserData(u) if u.is::<EntityRef>() => {
            let e = u.borrow::<EntityRef>().map_err(|e| e.to_string())?;
            let mark = ENTITY_MARKS[usize::from(e.removed.get())];
            format!("{mark}{}>", e.name).into()
        }
        other => {
            return Err(format!(
                "{path} holds a {}; `state` may only hold numbers, strings, booleans and tables",
                other.type_name()
            ));
        }
    })
}

/// A string from `state`, which must be text. Other bytes would all look the same.
fn readable(s: &LuaString, path: &str) -> Result<String, String> {
    let text = s.to_str().map_err(|_| {
        format!("{path} is not text (UTF-8). Was it made with string.char or cut inside a letter?")
    })?;
    Ok(text.to_string())
}

/// Whether a place in an error is in a file of the game, not in the engine.
fn is_lua_file(name: &str) -> bool {
    name.ends_with(".lua")
}

/// Keeps the message and position, drops Lua's traceback.
pub(crate) fn lua_error(e: &mlua::Error) -> Error {
    let text = match e {
        mlua::Error::CallbackError { traceback, cause } => {
            let mut cause = cause.as_ref();
            while let mlua::Error::CallbackError { cause: inner, .. } = cause {
                cause = inner.as_ref();
            }
            // The position of a mistake in how a file is written is in the text.
            if let mlua::Error::SyntaxError { .. } = cause {
                return Error(message(cause));
            }
            let position = traceback
                .lines()
                .map(str::trim)
                .filter_map(|l| l.split(": ").next())
                .find(|l| l.split_once(':').is_some_and(|(file, _)| is_lua_file(file)))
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
