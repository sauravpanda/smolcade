//! A simulated player: a script that sees a game and answers with input.

use crate::{
    Error, Input,
    script::{
        Entities, EntityRef, Files, Game, ReadFile, STATE_DEPTH, Shared, TICK_BUDGET, lua_error,
        setup,
    },
    world::World,
};
use mlua::{AnyUserData, Function, Lua, Table, Value};
use std::{
    cell::{Cell, RefCell},
    collections::{BTreeMap, HashMap},
    ffi::c_void,
    rc::Rc,
};

/// Plays a game through a script's `play()`, which returns what to hold and for how many
/// ticks. The script runs apart from the game and sees a copy of `state` and `entities`,
/// with random numbers of its own. So all it can change is the input, and the same input
/// without the player gives the same game.
pub struct Player {
    lua: Lua,
    world: Shared,
    budget: Rc<Cell<u32>>,
    copies: Copies,
    /// The script's file name, for errors.
    file: String,
    held: Input,
    left: u32,
}

impl Player {
    /// `source` is the text of the script `file`. It can `require` the game's files, and
    /// finds `skill` in a global of that name.
    pub fn new(
        game_json: &str,
        file: &str,
        source: &str,
        skill: &str,
        read: ReadFile,
        seed: u64,
    ) -> Result<Player, Error> {
        // Not the game's own random numbers, which would tell the player what comes next.
        let world = Rc::new(RefCell::new(World::parse(game_json, !seed)?));
        let budget = Rc::new(Cell::new(TICK_BUDGET));
        let files = Rc::new(Files::new(read));
        let start = || {
            let lua = setup(&world, &budget, &files)?;
            lua.globals().raw_set("skill", skill)?;
            Ok(lua)
        };
        let lua = start().map_err(|e| lua_error(&e))?;
        // Before the script runs, which could assign to them.
        let copies = Copies::new(&lua).map_err(|e| lua_error(&e))?;
        files.run(&lua, source, file)?;
        match lua.globals().raw_get::<Value>("play") {
            Ok(Value::Function(_)) => Ok(Player {
                lua,
                world,
                budget,
                copies,
                file: file.to_string(),
                held: Input::default(),
                left: 0,
            }),
            _ => Err(Error(format!(
                "{file}: missing `function play() ... end`. It returns what to hold and for how \
                 many ticks, like: return \"up+a\", 30"
            ))),
        }
    }

    /// The input for the game's next tick. Call it once before each.
    pub fn next(&mut self, game: &Game) -> Result<Input, Error> {
        if self.left == 0 {
            (self.held, self.left) = self.decide(game)?;
        }
        self.left -= 1;
        Ok(self.held)
    }

    fn decide(&mut self, game: &Game) -> Result<(Input, u32), Error> {
        self.look(game)?;
        self.budget.set(TICK_BUDGET);
        let play = self.lua.globals().raw_get::<Function>("play");
        let answer = play.and_then(|play| play.call::<(Value, Value)>(()));
        let mut world = self.world.borrow_mut();
        let lines = world.log.drain(..);
        game.world
            .borrow_mut()
            .log
            .extend(lines.map(|line| line.replacen("] ", "] player: ", 1)));
        let (held, ticks) = answer.map_err(|e| lua_error(&e))?;
        let fail = |message: String| Error(format!("{}: play(): {message}", self.file));
        let input = match &held {
            Value::Nil => Input::default(),
            Value::String(s) => Input::parse(&s.to_string_lossy()).map_err(|e| fail(e.0))?,
            other => {
                return Err(fail(format!(
                    "the first result must be what to hold, like \"up+a\", \"@160,90\" or \
                     \"none\", got a {}",
                    other.type_name()
                )));
            }
        };
        let count = match ticks {
            Value::Nil => Some(1),
            Value::Integer(n) => u32::try_from(n).ok(),
            Value::Number(n) if n.fract() == 0.0 && (1.0..1e9).contains(&n) => Some(n as u32),
            _ => None,
        };
        match count {
            Some(count) if count > 0 => Ok((input, count)),
            _ => Err(fail(
                "the second result must be the number of ticks, a whole number from 1".into(),
            )),
        }
    }

    /// Brings the player's copy of the game up to date.
    fn look(&mut self, game: &Game) -> Result<(), Error> {
        let stale = {
            let theirs = game.world.borrow();
            let mut own = self.world.borrow_mut();
            own.tick = theirs.tick;
            own.removed_any = theirs.removed_any;
            own.camera = theirs.camera;
            let mut stale = vec![];
            own.entities.retain(|name, _| {
                let keep = theirs.entities.contains_key(name);
                if !keep {
                    stale.push(name.clone());
                }
                keep
            });
            for (name, e) in &theirs.entities {
                match own.entities.get_mut(name) {
                    Some(own) if own == e => {}
                    Some(own) => own.clone_from(e),
                    None => {
                        own.entities.insert(name.clone(), e.clone());
                    }
                }
            }
            stale
        };
        self.copies
            .update(&self.lua, game, &stale)
            // The game says best what is wrong with its state.
            .map_err(|e| game.state().err().unwrap_or_else(|| lua_error(&e)))
    }
}

/// The player's copies of the tables in the game's `state`. A table keeps its copy for as
/// long as it is in `state`, so a script can hold on to it and compare it.
struct Copies {
    entities: AnyUserData,
    state: Table,
    /// By address. Holds the game's table too, so that its address is not used again.
    by_table: HashMap<*const c_void, (Table, Table)>,
}

impl Copies {
    fn new(lua: &Lua) -> mlua::Result<Copies> {
        Ok(Copies {
            entities: lua.globals().raw_get("entities")?,
            state: lua.globals().raw_get("state")?,
            by_table: HashMap::new(),
        })
    }

    /// `gone` has the names of entities that the game removed.
    fn update(&mut self, lua: &Lua, game: &Game, gone: &[String]) -> mlua::Result<()> {
        self.entities.borrow::<Entities>()?.forget(gone)?;
        let state: Table = game.lua.globals().raw_get("state")?;
        let old = std::mem::take(&mut self.by_table);
        let entry = (state.clone(), self.state.clone());
        self.by_table.insert(state.to_pointer(), entry);
        self.fill(lua, &old, &state, &self.state.clone(), 0)?;
        // In case the script assigned to it.
        lua.globals().raw_set("state", &self.state)
    }

    /// Makes `own` hold copies of what is in `theirs`.
    fn fill(
        &mut self,
        lua: &Lua,
        old: &HashMap<*const c_void, (Table, Table)>,
        theirs: &Table,
        own: &Table,
        depth: usize,
    ) -> mlua::Result<()> {
        if depth > STATE_DEPTH {
            return Err(mlua::Error::runtime("state is nested too deeply"));
        }
        // Filled in order, because Lua's own order is not repeatable and `#` of a list
        // with gaps depends on it.
        let (mut list, mut named) = (BTreeMap::new(), BTreeMap::new());
        for pair in theirs.pairs::<Value, Value>() {
            let (key, value) = pair?;
            let value = self.copy(lua, old, value, depth)?;
            match key {
                Value::Integer(i) => drop(list.insert(i, value)),
                Value::String(s) => drop(named.insert(s.as_bytes().to_vec(), value)),
                _ => return Err(mlua::Error::runtime("state has a key of another type")),
            }
        }
        own.clear()?;
        for (i, value) in list {
            own.raw_set(i, value)?;
        }
        for (key, value) in named {
            own.raw_set(lua.create_string(key)?, value)?;
        }
        Ok(())
    }

    fn copy(
        &mut self,
        lua: &Lua,
        old: &HashMap<*const c_void, (Table, Table)>,
        value: Value,
        depth: usize,
    ) -> mlua::Result<Value> {
        Ok(match value {
            Value::Nil | Value::Boolean(_) | Value::Integer(_) | Value::Number(_) => value,
            Value::String(s) => Value::String(lua.create_string(s.as_bytes())?),
            Value::Table(theirs) => {
                let address = theirs.to_pointer();
                if let Some((_, own)) = self.by_table.get(&address) {
                    return Ok(Value::Table(own.clone()));
                }
                let own = match old.get(&address) {
                    Some((_, own)) => own.clone(),
                    None => lua.create_table()?,
                };
                self.by_table.insert(address, (theirs.clone(), own.clone()));
                self.fill(lua, old, &theirs, &own, depth + 1)?;
                Value::Table(own)
            }
            Value::UserData(e) => {
                let e = e.borrow::<EntityRef>()?;
                let entities = self.entities.borrow::<Entities>()?;
                Value::UserData(entities.copy_handle(lua, &e)?)
            }
            _ => return Err(mlua::Error::runtime("state holds a value of another type")),
        })
    }
}
