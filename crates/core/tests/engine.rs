use smolcade_core::{Error, Game, Input, Player, ReadFile};
use std::rc::Rc;

const JSON: &str = r##"{"name":"t","size":[100,100],"entities":{
  "ball":{"pos":[0,0],"size":[5,5]},"wall":{"pos":[50,0],"size":[5,5]}}}"##;

/// Error from loading `lua` and running one tick.
fn failure(lua: &str) -> String {
    match Game::new(JSON, lua, 1) {
        Err(e) => e.to_string(),
        Ok(mut g) => match g.tick(Input::default()) {
            Err(e) => e.to_string(),
            Ok(()) => panic!("script should fail: {lua}"),
        },
    }
}

fn run(lua: &str) -> Game {
    let mut game = Game::new(JSON, lua, 1).unwrap();
    game.tick(Input::default()).unwrap();
    game
}

#[test]
fn errors_name_the_line_and_the_fix() {
    for (lua, expected) in [
        (
            "function update()\n entities.bal.x = 1 end",
            "main.lua:2: Unknown entity `bal`. Did you mean `ball`?",
        ),
        (
            "function update() entities.ball.colr = 1 end",
            "main.lua:1: Unknown field `colr` on entities.ball. Did you mean `color`?",
        ),
        (
            "function update() entitys.ball.x = 1 end",
            "main.lua:1: Unknown global `entitys`. Did you mean `entities`?",
        ),
        (
            "function update() entities.ball.x = 0/0 end",
            "main.lua:1: entities.ball.x must be a finite number",
        ),
        (
            "function update()\n while true do end end",
            "main.lua:2: Script ran too long",
        ),
        (
            "function update() local s = string.rep('x', 1000000000) end",
            "more than 64 MB",
        ),
        (
            "function update() input.down('jump') end",
            "main.lua:1: Unknown button `jump`",
        ),
        ("state.a = 1", "missing `function update()"),
    ] {
        let got = failure(lua);
        assert!(
            got.contains(expected),
            "\nwanted: {expected}\ngot:    {got}"
        );
    }
}

#[test]
fn json_errors_suggest_the_field() {
    let json = JSON.replacen("size\":[5,5]", "sise\":[5,5]", 1);
    let error = Game::new(&json, "", 1).err().unwrap().to_string();
    assert!(
        error.contains("Unknown field `sise`. Did you mean `size`?"),
        "{error}"
    );
}

#[test]
fn scripts_cannot_reach_the_host() {
    for name in [
        "os",
        "io",
        "load",
        "dofile",
        "debug",
        "package",
        "collectgarbage",
        "next",
    ] {
        let error = failure(&format!("function update() {name}() end"));
        assert!(error.contains("Unknown global"), "{name}: {error}");
    }
}

#[test]
fn pairs_visits_keys_in_sorted_order() {
    let game = run("state.t = {b=1, a=2, c=3, [2]=0, [1]=0} state.o = ''
         function update() for k in pairs(state.t) do state.o = state.o .. k end end");
    assert_eq!(game.state().unwrap()["o"], "12abc");
}

#[test]
fn sort_is_stable_for_large_tables() {
    let game = run("function update()
           local t = {}
           for i = 1, 500 do t[i] = {key = i % 7, i = i} end
           table.sort(t, function(a, b) return a.key < b.key end)
           state.ok = true
           for i = 2, 500 do
             local a, b = t[i-1], t[i]
             if a.key > b.key or (a.key == b.key and a.i > b.i) then state.ok = false end
           end
         end");
    assert_eq!(game.state().unwrap()["ok"], true);
}

#[test]
fn pressed_fires_once_per_press() {
    let lua = "state.n = 0
         function update() if input.pressed('a') then state.n = state.n + 1 end end";
    let mut game = Game::new(JSON, lua, 1).unwrap();
    for buttons in [16, 16, 16, 0, 16] {
        let input = Input {
            buttons,
            pointer: None,
        };
        game.tick(input).unwrap();
    }
    assert_eq!(game.state().unwrap()["n"], 2);
}

#[test]
fn input_text_covers_buttons_and_the_pointer() {
    for (text, buttons, pointer) in [
        ("none", 0, None),
        ("up+a", 17, None),
        ("@160,90", 0, Some((160.0, 90.0))),
        ("@160, 90", 0, Some((160.0, 90.0))),
        ("@12.5,0.25+a", 16, Some((12.5, 0.25))),
        ("up+@-20,9999", 1, Some((-20.0, 9999.0))),
    ] {
        let input = Input::parse(text).unwrap();
        assert_eq!((input.buttons, input.pointer), (buttons, pointer), "{text}");
    }
    let wrong_form = "should be @x,y in pixels, like @160,90";
    for (text, expected) in [
        ("@160", wrong_form),
        ("@", wrong_form),
        ("@160,", wrong_form),
        ("@160,90,5", wrong_form),
        ("@left,90", wrong_form),
        ("@nan,90", wrong_form),
        ("@160,1e999", wrong_form),
        ("@1,2+@3,4", "Only one pointer position at a time"),
        ("160,90", "A touch looks like @160,90."),
        ("touch", "Unknown button `touch`"),
        ("upp", "Did you mean `up`?"),
        ("", "Unknown button ``"),
    ] {
        let error = Input::parse(text).unwrap_err().to_string();
        assert!(error.contains(expected), "{text}: {error}");
    }
}

#[test]
fn step_drives_the_pointer() {
    let lua = "function update()
           state.x, state.y = input.pointer()
           state.a = input.down('a')
         end";
    let tests = "test('touch', function()
           step(1, '@-2.5,300+a')
           assert(state.x == -2.5 and state.y == 300 and state.a)
           step(1)
           assert(state.x == nil and state.y == nil and not state.a)
         end)
         test('malformed', function()
           step(1, '@5')
         end)";
    let results = Game::run_tests(JSON, lua, tests, &files(&[])).unwrap();
    assert!(results[0].outcome.is_ok(), "{:?}", results[0].outcome);
    let error = results[1].outcome.as_ref().unwrap_err().to_string();
    assert!(
        error.contains("tests.lua:8: Pointer `@5` should be @x,y"),
        "{error}"
    );
}

#[test]
fn seed_controls_the_run() {
    let lua = "function update() entities.ball.x = math.random(1, 1000000) end";
    let hash = |seed| {
        let mut game = Game::new(JSON, lua, seed).unwrap();
        game.tick(Input::default()).unwrap();
        game.hash().unwrap()
    };
    assert_eq!(hash(1), hash(1));
    assert_ne!(hash(1), hash(2));
}

/// The numbers a script left in `state.out`.
fn numbers(lua: &str) -> Vec<f64> {
    let state = run(&format!("state.out = {{}}\n{lua}\nfunction update() end"))
        .state()
        .unwrap();
    let out = state["out"].as_array().unwrap();
    out.iter().map(|v| v.as_f64().unwrap()).collect()
}

fn assert_same_bits(got: &[f64], want: &[f64], what: &str) {
    assert_eq!(got.len(), want.len(), "{what}");
    for (i, (got, want)) in got.iter().zip(want).enumerate() {
        assert_eq!(got.to_bits(), want.to_bits(), "{what}, result {i}: {got}");
    }
}

#[test]
fn power_operator_uses_libm_in_every_form() {
    let want = libm::pow(0.37, 0.4);
    for source in [
        "0.37 ^ 0.4", // folded by the compiler
        "x ^ 0.4",
        "0.37 ^ y",
        "x ^ y",
        "'0.37' ^ y",
        "math.pow(x, y)",
    ] {
        let lua = format!("local x, y = 0.37, 0.4 x = x + 0 y = y + 0 state.out[1] = {source}");
        assert_same_bits(&numbers(&lua), &[want], source);
    }

    let lua = "for i = 1, 60 do for j = -30, 30 do
           state.out[#state.out + 1] = (i / 7) ^ (j / 9)
         end end";
    let want: Vec<f64> = (1..=60)
        .flat_map(|i| (-30..=30).map(move |j| (i, j)))
        .map(|(i, j)| libm::pow(f64::from(i) / 7.0, f64::from(j) / 9.0))
        .collect();
    assert_same_bits(&numbers(lua), &want, "x ^ y");

    assert_same_bits(
        &numbers("state.out = {2 ^ 3 ^ 2, -2 ^ 2, 2 ^ -1, 2 * 3 ^ 2}"),
        &[512.0, -4.0, 0.5, 18.0],
        "precedence",
    );
    let error = failure("function update()\n local a = 2 ^ 0.5\n local b = a ^ {}\nend");
    assert!(error.starts_with("main.lua:3: attempt to"), "{error}");
}

#[test]
fn deprecated_math_functions_use_libm() {
    type Unary = fn(f64) -> f64;
    let functions: [(&str, Unary); 4] = [
        ("sinh", libm::sinh),
        ("cosh", libm::cosh),
        ("tanh", libm::tanh),
        ("log10", libm::log10),
    ];
    for (name, f) in functions {
        let lua = format!("for i = 1, 2000 do state.out[i] = math.{name}(i / 97) end");
        let want: Vec<f64> = (1..=2000).map(|i| f(f64::from(i) / 97.0)).collect();
        assert_same_bits(&numbers(&lua), &want, name);
    }
}

#[test]
fn text_never_shows_addresses_or_the_sign_of_nan() {
    let game = run(r#"function update()
           local t, nan = {}, 0/0
           state.pointers = string.format("%s|%s|%p|%12p|%-12p|", t, print, t, t, t)
           state.nan = nan .. " " .. -nan .. " " .. tostring(-nan)
           state.format = string.format("%f|%+f|%06.2f|%-6g|%G", -nan, nan, -nan, nan, -nan)
         end"#);
    let state = game.state().unwrap();
    assert_eq!(
        state["pointers"],
        "table: (hidden)|function: (hidden)|(hidden)|    (hidden)|(hidden)    |"
    );
    assert_eq!(state["nan"], "nan nan nan");
    assert_eq!(state["format"], "nan|nan|   nan|nan   |NAN");
    assert_eq!(
        failure("function update() error({}) end"),
        "table: (hidden)"
    );
}

#[test]
fn hex_floats_do_not_use_the_c_library() {
    let game = run("function update()
           state.a = string.format('%a %A %q', 1, 0.1, 5e-324)
           state.ok = pcall(string.format, '%.3a', 0.1)
         end");
    let state = game.state().unwrap();
    assert_eq!(state["a"], "0x1p+0 0X1.999999999999AP-4 0x1p-1074");
    assert_eq!(state["ok"], false);
}

#[test]
fn binary_strings_are_not_available() {
    for name in ["pack", "unpack", "packsize", "dump"] {
        let error = failure(&format!("function update()\n string.{name}('d', 1) end"));
        let expected = format!("main.lua:2: string.{name}() is not available");
        assert!(error.starts_with(&expected), "{error}");
    }
}

/// Which hole `#t` finds depends on the table's layout, which Lua seeds from
/// the clock and memory addresses by default.
#[test]
fn length_of_tables_with_holes_is_repeatable() {
    let lua = "local sum = 0
         for trial = 1, 3000 do
           local t = {}
           for k = 1, math.random(3, 40) do
             local key = math.random(1, 12)
             if math.random() < 0.5 then key = 'k' .. math.random(1, 40) end
             if math.random() < 0.4 then t[key] = nil else t[key] = 1 end
             if math.random() < 0.3 then t[math.random(1, 12)] = nil end
           end
           sum = (sum * 31 + #t) % 1000000007
         end
         state.sum = sum
         function update() end";
    assert_eq!(run(lua).state().unwrap()["sum"], 26752230);
}

/// When the collector runs depends on object sizes, so scripts must not see it.
#[test]
fn garbage_collection_is_not_observable() {
    for (field, value) in [("__gc", "print"), ("__mode", "'k'")] {
        let error = failure(&format!(
            "function update()\n setmetatable({{}}, {{{field} = {value}}}) end"
        ));
        let expected = format!("main.lua:2: {field} is not available");
        assert!(error.starts_with(&expected), "{error}");
    }
    let game = run("function update()
           local t = setmetatable({}, {__index = {a = 1}})
           state.a = t.a + getmetatable(setmetatable(t, {__index = {}, b = 2})).b
           setmetatable(t, nil)
         end");
    assert_eq!(game.state().unwrap()["a"], 3);
}

/// Everything that still goes through the C library, on values spread over the
/// whole range of doubles, plus reading and writing hex floats. The hash was
/// made on macOS; CI checks it on Linux.
#[test]
fn numbers_and_text_match_the_pinned_hash() {
    let lua = r#"
         local hash = 0
         local function add(text)
           for i = 1, #text do hash = (hash ~ text:byte(i)) * 0x100000001b3 end
         end
         local formats = {"%.14g", "%.17g", "%.3f", "%.99f", "%e", "%+.0f", "%#.5G", "%a", "%q"}
         local function any()
           return (math.random() - 0.5) * 2.0 ^ math.random(-1080, 1024)
         end
         local function near() return math.random(-99999, 99999) / 2 ^ math.random(0, 12) end
         local function bytes()
           local t = {}
           for i = 1, math.random(0, 4) do t[i] = string.char(math.random(0, 3) * 85) end
           return table.concat(t)
         end
         local function trial()
           for _, x in ipairs({any(), near()}) do
             for _, f in ipairs(formats) do
               local text = string.format(f, x)
               add(text)
               if f ~= "%q" then add(string.format("%q", tonumber(text))) end
             end
             local y = near()
             add(x .. " " .. x % y .. " " .. math.fmod(x, y) .. " " .. x // y)
             add(math.sqrt(math.abs(x)) .. " " .. math.floor(y) .. " " .. math.ceil(y))
             add(string.format("%q", math.abs(y) ^ (y / 1e4)))
             local m, e = math.frexp(x)
             add(string.format("%q %d %q", m, e, math.ldexp(m, e - 3)))
           end
           -- More digits than a double holds, so reading must round.
           local digits = {}
           for d = 1, 30 do digits[d] = math.random(0, 9) end
           digits = table.concat(digits)
           add(string.format("%q %q", tonumber("0." .. digits), tonumber("0x1." .. digits)))
           add(string.format("%q", tonumber(digits .. "e" .. math.random(-340, 280))))
           local a, b = bytes(), bytes()
           add(tostring(a < b) .. tostring(a <= b) .. a:upper() .. a:lower())
         end
         for c = 0, 255 do
           for _, class in ipairs({"%a", "%c", "%d", "%g", "%l", "%p", "%s", "%u", "%w", "%x"}) do
             add(tostring(string.char(c):find(class)))
           end
         end
         function update()
           for i = 1, 10 do trial() end
           state.hash = string.format("%016x", hash)
         end"#;
    let mut game = Game::new(JSON, lua, 1).unwrap();
    for _ in 0..80 {
        game.tick(Input::default()).unwrap();
    }
    assert_eq!(game.state().unwrap()["hash"], "bdf673755b5e72e4");
}

/// Final hashes of Pong runs, made on macOS. CI checks them on Linux.
#[test]
fn pong_matches_the_pinned_hashes() {
    let read = |file| {
        let games = concat!(env!("CARGO_MANIFEST_DIR"), "/../../games/pong/");
        std::fs::read_to_string(format!("{games}{file}")).unwrap()
    };
    let (json, lua) = (read("game.json"), read("main.lua"));
    let idle = |_| Input::default();
    let weave = |tick: u32| Input {
        buttons: [1, 0, 2, 3][tick as usize / 25 % 4],
        pointer: None,
    };
    let touch = |tick: u32| Input {
        buttons: 0,
        pointer: (tick % 200 < 150).then(|| (12.5, f64::from(tick * 7 % 1801) / 10.0)),
    };
    type Player = fn(u32) -> Input;
    let runs: [(u64, u32, Player, u64); 4] = [
        (1, 600, idle, 0x90e6_9302_d65c_1733),
        (7, 5_000, weave, 0xfb46_7db6_6224_f21c),
        (42, 20_000, touch, 0x3508_102d_dbe2_49d3),
        (u64::MAX, 20_000, weave, 0x3f86_a2cf_f017_e830),
    ];
    for (seed, ticks, player, want) in runs {
        let mut game = Game::new(&json, &lua, seed).unwrap();
        for tick in 0..ticks {
            game.tick(player(tick)).unwrap();
        }
        let got = game.hash().unwrap();
        assert_eq!(got, want, "seed {seed}, {ticks} ticks: got {got:#018x}");
    }
}

#[test]
fn created_entities_work_like_those_in_game_json() {
    let mut game = Game::new(
        JSON,
        "local ball = entities.ball
         for i = 1, 128 do
           local e = create('cell' .. i, { x = i, y = 2, w = 3, h = 4 })
           assert(e == entities['cell' .. i] and e.color == '#ffffff' and e.visible)
         end
         local e = create('shot', { x = 50, y = 0, w = 5, h = 5, vx = 2, vy = -1.5,
           color = '#ff8800', visible = false, text = 7 })
         assert(hit(e, entities.wall) and entities.ball == ball and e ~= ball)
         function update() end",
        1,
    )
    .unwrap();
    game.tick(Input::default()).unwrap();
    let world = game.world();
    assert_eq!(world.entities.len(), 131);
    let shot = &world.entities["shot"];
    assert_eq!((shot.x, shot.y, shot.vx), (52.0, -1.5, 2.0));
    assert_eq!((shot.color.as_str(), shot.text.as_str()), ("#ff8800", "7"));
    assert!(!shot.visible);
}

/// The order of creation must not show, or two ways to reach the same game
/// would differ. The same entities in game.json must also give the same hash.
#[test]
fn entities_are_ordered_by_name_and_not_by_creation() {
    let declared = JSON.replacen(
        "\"wall\"",
        r#""b":{"pos":[1,1],"size":[2,2]},"a":{"pos":[1,1],"size":[2,2]},"wall""#,
        1,
    );
    let show = "state.seen = {}
         for name, e in pairs(entities) do
           assert(e == entities[name])
           state.seen[#state.seen + 1] = name
         end
         function update() end";
    let hash = |json: &str, create: &str| {
        let mut game = Game::new(json, &format!("{create}\n{show}"), 1).unwrap();
        game.tick(Input::default()).unwrap();
        let seen = game.state().unwrap()["seen"].to_string();
        assert_eq!(seen, r#"["a","b","ball","wall"]"#);
        game.hash().unwrap()
    };
    let new = |name| format!("create('{name}', {{ x = 1, y = 1, w = 2, h = 2 }})");
    let want = hash(&declared, "");
    assert_eq!(hash(JSON, &[new("a"), new("b")].join("\n")), want);
    assert_eq!(hash(JSON, &[new("b"), new("a")].join("\n")), want);
    let again = [&new("c"), "remove(entities.c)", &new("b"), &new("a")].join("\n");
    assert_eq!(hash(JSON, &again), want);
}

#[test]
fn loops_over_entities_allow_creating_and_removing() {
    let game = run(
        "for i = 1, 9 do create('e' .. i, { x = 0, y = 0, w = 1, h = 1 }) end
         state.seen = ''
         function update()
           for name, e in pairs(entities) do
             if name:find('^e') then
               state.seen = state.seen .. name:sub(2)
               remove(e)                                     -- the current one
               if name == 'e2' then remove(entities.e3) end  -- one still to come
               if name == 'e5' then                          -- a new one, under an old name
                 remove(entities.e7)
                 create('e7', { x = 9, y = 9, w = 1, h = 1 })
                 create('e99', { x = 9, y = 9, w = 1, h = 1 })
               end
             end
           end
         end",
    );
    assert_eq!(game.state().unwrap()["seen"], "1245689");
    let left: Vec<String> = game.world().entities.keys().cloned().collect();
    assert_eq!(left, ["ball", "e7", "e99", "wall"]);
}

#[test]
fn removed_entities_are_gone_for_good() {
    let game = run("function update()
           local fields = { x = 1, y = 1, w = 1, h = 1 }
           local old = create('shot', fields)
           state.held = { old, entities.ball }
           assert(exists(old) and exists('shot'))
           remove(old)
           remove(old)  -- no effect
           assert(not exists(old) and not exists('shot'))
           local new = create('shot', fields)
           remove(old)  -- must not touch the new one
           assert(exists('shot') and exists(new) and not exists(old) and new ~= old)
         end");
    assert!(game.world().entities.contains_key("shot"));
    assert_eq!(
        game.state().unwrap()["held"].to_string(),
        r#"["<removed entity shot>","<entity ball>"]"#
    );
}

#[test]
fn errors_about_creating_and_removing_say_what_to_do() {
    const GOOD: &str = "{ x = 1, y = 1, w = 1, h = 1 }";
    for (lua, expected) in [
        (
            "create('ball', GOOD)",
            "Entity `ball` already exists. Give each entity its own name, such as \"ball\" .. n",
        ),
        (
            "for i = 1, 2000 do create('shot' .. i, GOOD) end",
            "Cannot create `shot999`: there are already 1000 entities, and the limit is 1000.",
        ),
        (
            "create('a', { x = 1, y = 1, w = 1 })",
            "create(\"a\", ...) needs `h`. An entity needs x, y, w and h.",
        ),
        (
            "create('a', { x = 1, y = 1, w = 1, h = 1, colour = '#ffffff', zz = 1 })",
            "Unknown field `colour` on entities.a. Did you mean `color`?",
        ),
        (
            "create('a', { pos = {1, 1}, size = {1, 1} })",
            "Unknown field `pos` on entities.a. In Lua, `pos` is `x` and `y`.",
        ),
        (
            "entities.ball.velocity = 1",
            "Unknown field `velocity` on entities.ball. In Lua, `velocity` is `vx` and `vy`.",
        ),
        (
            "create('a', { 1, 1, 1, 1 })",
            "Unknown field `1` on entities.a.",
        ),
        (
            "create('a', { x = '1', y = 1, w = 1, h = 1 })",
            "entities.a.x must be a finite number, got string",
        ),
        (
            "create('a', { x = 1, y = 0/0, w = 1, h = 1 })",
            "entities.a.y must be a finite number, got NaN",
        ),
        (
            "create('a', { x = 1, y = 1, w = 1, h = -1 })",
            "`w` and `h` cannot be negative, got 1 and -1",
        ),
        (
            "create('a', { x = 1, y = 1, w = 1, h = 1, color = 'red' })",
            "color must look like \"#ff8800\", got \"red\"",
        ),
        (
            "create({ x = 1 })",
            "create(name, fields) needs a string and a table, like create(\"shot1\", { x = 10",
        ),
        ("create('', GOOD)", "a name that is not empty"),
        (
            "remove('ball')",
            "remove(entity) needs an entity, like remove(entities.shot1), got a string",
        ),
        (
            "exists(nil)",
            "exists(entity) needs a name or an entity, like exists(\"shot1\"), got a nil",
        ),
        (
            "local b = entities.ball remove(b) b.x = 1",
            "Entity `ball` was removed, so it can no longer be used. Test with exists(entity)",
        ),
        (
            "local b = entities.ball remove(b) print(b.x)",
            "Entity `ball` was removed",
        ),
        (
            "local b = entities.ball remove(b) hit(entities.wall, b)",
            "Entity `ball` was removed",
        ),
        (
            "remove(entities.ball) entities.ball.x = 1",
            "Valid names: wall. If it may not exist, ask exists(\"ball\") first.",
        ),
        (
            "for i = 1, 12 do create('c' .. i, GOOD) end entities.c13.x = 1",
            "Unknown entity `c13`. Valid names: ball, c1 to c12 (12 names), wall. If it may not exist, ask exists(\"c13\") first.",
        ),
        (
            "entities.shot = GOOD",
            "Cannot assign entities.shot. Use create(\"shot\", {",
        ),
        (
            "entities.ball = nil",
            "Cannot assign entities.ball. Use remove(entities.ball).",
        ),
        (
            "for k in pairs(entities.ball) do end",
            "pairs() needs a table or `entities`, got one entity",
        ),
        ("creat('a', {})", "Did you mean `create`?"),
        ("__entity_list(entities)", "Unknown global"),
    ] {
        let lua = lua.replace("GOOD", GOOD);
        let got = failure(&format!("function update()\n {lua} end"));
        assert!(
            got.starts_with("main.lua:2: ") && got.contains(expected),
            "\nwanted: {expected}\ngot:    {got}"
        );
    }
}

/// A game may already have functions with these names.
#[test]
fn games_can_define_their_own_create_and_remove() {
    let game = run("function create() return 1 end
         function remove() return 2 end
         function exists() return 4 end
         function update()
           state.sum, state.n = create() + remove() + exists(), 0
           for _ in pairs(entities) do state.n = state.n + 1 end
         end");
    let state = game.state().unwrap();
    assert_eq!(state["sum"], 7);
    assert_eq!(state["n"], 2);
}

#[test]
fn failed_tests_show_the_line_and_the_state() {
    let tests = "test('one', function()
           step(3)
           assert(state.n == 4)
         end)
         test('two', function() entities.bal.x = 1 end)
         test('three', function() state.long = string.rep('é', 5000) error('no') end)";
    let lua = "state.n = 0 function update() state.n = state.n + 1 end";
    let results = Game::run_tests(JSON, lua, tests, &files(&[])).unwrap();
    let errors: Vec<String> = results
        .into_iter()
        .map(|r| r.outcome.unwrap_err().to_string())
        .collect();
    assert_eq!(
        errors[0],
        "tests.lua:3: assertion failed!\nline: assert(state.n == 4)\nat tick 3, state: {\"n\":3}"
    );
    assert!(errors[1].contains("Did you mean `ball`?"), "{}", errors[1]);
    assert!(errors[2].ends_with("é..."), "{}", errors[2]);
    assert!(errors[2].chars().count() < 1200);
}

#[test]
fn ascii_shows_text_above_rectangles() {
    let game = run(
        "create('sign', { x = 0, y = 0, w = 100, h = 20, text = 'Hi 5' })
         create('zone', { x = 0, y = 0, w = 100, h = 50 })
         create('off', { x = -500, y = -50, w = 5, h = 5, text = 'x' })
         function update() end",
    );
    assert_eq!(
        game.world().ascii(10),
        "zzzHi 5zzz\nzzzzzzzzzz\nzzzzzzzzzz\n..........\n..........\n"
    );
}

/// Runs `lua` with a 10 by 10 `player` at 100, 100 and solids around it.
fn with_solids(lua: &str) -> Game {
    let json = r#"{"name":"t","size":[320,180],"entities":{
      "player":{"pos":[100,100],"size":[10,10]},
      "right2":{"pos":[130,90],"size":[5,40]},"right1":{"pos":[120,105],"size":[5,40]},
      "below":{"pos":[90,120],"size":[25,5]},"thin":{"pos":[0,60],"size":[320,0.5]}}}"#;
    let lua = format!("local p = entities.player\n{lua}\nfunction update() end");
    Game::new(json, &lua, 1).unwrap()
}

#[test]
fn move_stops_at_solids_whose_names_match() {
    with_solids(
        "local function same(x, y, dx, dy, solids, want_x, want_y, stop_x, stop_y)
           p.x, p.y = x, y
           local a, b = move(p, dx, dy, solids)
           local got = p.x .. ',' .. p.y
           assert(got == want_x + 0.0 .. ',' .. want_y + 0.0, got)
           assert(a == (stop_x and entities[stop_x]) and b == (stop_y and entities[stop_y]), got)
         end
         same(100, 100, 5, 5, 'right', 105, 105)                      -- nothing in the way
         same(100, 100, 50, 0, 'right', 110, 100, 'right1')           -- the nearest, not the first
         same(100, 90, 50, 0, 'right', 120, 90, 'right2')             -- below right1's top edge
         same(100, 100, 50, 0, 'right2', 120, 100, 'right2')          -- only the one named
         same(110, 100, 1, 0, 'right', 110, 100, 'right1')            -- already flush
         same(110, 100, 3, -3, 'right', 110, 97, 'right1')            -- slides along it
         same(110, 100, -3, 0, 'right', 107, 100)                     -- and away from it
         same(200, 110, -500, 0, 'right', 135, 110, 'right2')         -- from the other side
         same(100, 100, 0, 30, 'below', 100, 110, nil, 'below')       -- falls onto it
         same(115, 100, 0, 30, 'below', 115, 130)                     -- edges only touch
         same(100, 100, 0, -9999, 'thin', 100, 60.5, nil, 'thin')     -- however fast
         same(100, 0, 0, 9999, 'thin', 100, 50, nil, 'thin')
         same(100, 100, 50, 50, '', 110, 110, 'right1', 'below')      -- both ways at once
         same(122, 110, 3, 0, 'right1', 125, 110)                     -- inside: not stopped
         same(100, 100, 0, 0, 'right', 100, 100)",
    );
}

#[test]
fn move_errors_say_what_to_do() {
    let usage = "move(entity, dx, dy, solids) needs an entity, two finite numbers and the start";
    for (lua, expected) in [
        ("move(entities.ball, 1, 1)", usage),
        ("move('ball', 1, 1, 'wall')", usage),
        ("move(entities.ball, 1, nil, 'wall')", usage),
        ("move(entities.ball, 0/0, 1, 'wall')", usage),
        ("move(entities.ball, 1/0, 1, 'wall')", usage),
        ("move(entities.ball, 1, 1, entities.wall)", usage),
        (
            "move(entities.ball, 1, 1, 'walls')",
            "no entity has a name that starts with `walls`. Did you mean `wall`?",
        ),
        (
            "local b = entities.ball remove(b) move(b, 1, 1, 'wall')",
            "Entity `ball` was removed",
        ),
    ] {
        let got = failure(&format!("function update()\n {lua} end"));
        assert!(
            got.starts_with("main.lua:2: ") && got.contains(expected),
            "\nwanted: {expected}\ngot:    {got}"
        );
    }
    // All crates may be gone on purpose.
    run("function update()
           remove(entities.wall)
           assert(move(entities.ball, 60, 0, 'wall') == nil and entities.ball.x == 60)
         end");
}

fn play(folder: &str, seed: u64, ticks: u32) -> Game {
    let folder = format!("{}/{folder}/", env!("CARGO_MANIFEST_DIR"));
    let read = move |file: &str| std::fs::read_to_string(format!("{folder}{file}")).unwrap();
    let (json, main) = (read("game.json"), read("main.lua"));
    let other = Rc::new(move |file: &str| Ok(read(file)));
    let mut game = Game::with_files(&json, &main, other, seed).unwrap();
    for tick in 0..ticks {
        // Holds each mix of buttons for a while, and points now and then.
        let step = u64::from(tick / 23)
            .wrapping_mul(0x9E37_79B9_7F4A_7C15)
            .wrapping_add(seed);
        let input = Input {
            buttons: (step >> 32) as u8 & 0b1_1111,
            pointer: (step >> 60 == 0).then_some((f64::from(tick % 320), 40.5)),
        };
        game.tick(input).unwrap();
    }
    game
}

#[test]
fn move_never_jumps_or_ends_inside_a_wall() {
    for seed in 1..=10 {
        let game = play("tests/walls", seed, 400);
        let stops = game.state().unwrap()["stops"].as_u64().unwrap();
        assert!(stops > 200, "seed {seed}: {stops} stops");
    }
}

/// Made on macOS. CI checks them on Linux and Windows.
#[test]
fn walls_and_example_games_match_the_pinned_hashes() {
    for (folder, ticks, want) in [
        ("tests/walls", 400, 0xd2ec_2950_f3c2_5b63),
        ("tests/files", 400, 0x2582_9eac_2572_a1d2),
        ("tests/sprites", 400, 0x64b7_6b94_0b9b_54e1),
        ("../../games/platformer", 3_000, 0x1ff1_66a9_8928_693d),
        ("../../games/shooter", 3_000, 0x5454_b520_538a_11e8),
        ("../../games/smolony", 6_000, 0xdde9_2acb_4bc5_a7a1),
    ] {
        let got = play(folder, 1, ticks).hash().unwrap();
        assert_eq!(got, want, "{folder}: got {got:#018x}");
    }
}

fn objects(seed: u64, ticks: u32) -> Game {
    let folder = concat!(env!("CARGO_MANIFEST_DIR"), "/tests/objects/");
    let read = |file| std::fs::read_to_string(format!("{folder}{file}")).unwrap();
    let mut game = Game::new(&read("game.json"), &read("main.lua"), seed).unwrap();
    for _ in 0..ticks {
        game.tick(Input::default()).unwrap();
    }
    game
}

/// Each game runs in two threads at once, with different memory addresses, so an
/// order that depended on them would show. crates/web/tests/objects.mjs has more seeds.
#[test]
fn creating_and_removing_is_repeatable() {
    let games: Vec<_> = (0..16)
        .map(|i| {
            std::thread::spawn(move || {
                let game = objects(i / 2, 30);
                (game.hash().unwrap(), game.state().unwrap())
            })
        })
        .collect();
    let results: Vec<_> = games.into_iter().map(|g| g.join().unwrap()).collect();
    let mut hashes = std::collections::BTreeSet::new();
    for pair in results.chunks(2) {
        assert_eq!(pair[0], pair[1]);
        let state = &pair[0].1;
        assert!(state["removed"].as_u64().unwrap() > 200, "{state}");
        assert!(state["most"].as_u64().unwrap() > 300, "{state}");
        hashes.insert(pair[0].0);
    }
    assert_eq!(hashes.len(), 8);
}

/// Made on macOS. CI checks it on Linux.
#[test]
fn creating_and_removing_matches_the_pinned_hash() {
    let got = objects(1, 60).hash().unwrap();
    assert_eq!(got, 0xa8dc_9126_00a3_721f, "got {got:#018x}");
}

/// A caught error must read like an uncaught one, whichever way it is caught.
#[test]
fn caught_errors_have_the_same_text_as_uncaught_ones() {
    for code in [
        "entities.bal.x = 1",
        "entities.ball.colr = 1",
        "create('ball', {})",
        "remove('ball')",
        "input.down('jump')",
        "hit(1, 2)",
        "unknown()",
        "while true do end",
        "local s = string.rep('x', 1000000000)",
        "local s = 'x' .. nil",
        "error('mine')",
        "pairs({ [{}] = 1 })",
    ] {
        let uncaught = failure(&format!("function update()\n {code} end"));
        let game = run(&format!(
            "local ok, e = pcall(function()\n {code} end)
             local ok2, e2 = xpcall(function() assert(not ok) error(e, 0) end, function(m) return m end)
             assert(ok2 == false and type(e) == 'string' and e2 == e and tostring(e) == e)
             state.e = e
             function update() end"
        ));
        let state = game.state().unwrap();
        assert_eq!(state["e"], uncaught, "{code}");
        assert!(!uncaught.contains("traceback"), "{uncaught}");
    }
}

#[test]
fn pcall_and_xpcall_keep_what_lua_promises() {
    let game = run("function update()
           local t = {}
           local function same(want, ...)
             local got = table.pack(...)
             assert(got.n == want.n)
             for i = 1, want.n do assert(got[i] == want[i], i) end
           end
           same({ n = 4, true, nil, 2, nil }, pcall(function(...) return ... end, nil, 2, nil))
           same({ n = 4, true, nil, 2, nil }, xpcall(function(...) return ... end, print, nil, 2, nil))
           same({ n = 2, false, t }, pcall(error, t))            -- a script's own value
           same({ n = 2, false, nil }, pcall(error))
           same({ n = 2, false, 'seen' }, xpcall(function() entities.bal() end, function(e)
             assert(e:find('Did you mean `ball`', 1, true))
             return 'seen'
           end))
           same({ n = 2, false, 'attempt to call a nil value' }, pcall())
           -- Directly, without a function around it.
           local _, e = pcall(create, 'ball', {})
           assert(e:find('^main.lua:%d+: Entity `ball` already exists'), e)
           state.ok = true
         end");
    assert_eq!(game.state().unwrap()["ok"], true);
}

/// Passing an error on must not lose where it came from.
#[test]
fn caught_errors_can_be_raised_again() {
    let error = failure(
        "function update()
           local ok, e = pcall(function() entities.bal.x = 1 end)
           error(e, 0)
         end",
    );
    assert!(
        error.starts_with("main.lua:2: Unknown entity `bal`"),
        "{error}"
    );
}

const SPRITES: &str = r##"{"name": "t", "size": [80, 40], "image": "art.png",
    "sprites": {"tree": {"at": [0, 0], "size": [8, 8], "frames": 4, "columns": 2},
                "grass": {"at": [16, 0], "size": [8, 8], "tile": [4, 4]}},
    "entities": {"a": {"pos": [0, 0], "size": [80, 40], "sprite": "grass", "layer": -1}}}"##;

#[test]
fn layers_set_what_covers_what() {
    let lua = r#"
        create("z", { x = 0, y = 0, w = 40, h = 20, layer = 2 })
        create("b", { x = 0, y = 0, w = 80, h = 40, text = "HI", layer = 1 })
        create("c", { x = 0, y = 0, w = 80, h = 40, layer = 1 })
        entities.a.x = 0
        function update() end"#;
    let mut game = Game::new(SPRITES, lua, 1).unwrap();
    let order = |game: &Game| {
        let world = game.world();
        let names: Vec<_> = world.drawn().into_iter().map(|(n, _)| n.clone()).collect();
        names.concat()
    };
    // Text comes last within its layer, but the next layer covers it.
    assert_eq!(order(&game), "acbz");
    let zero = "create('b', { x = 0, y = 0, w = 1, h = 1, layer = -0.0 }) entities.a.layer = 0
        function update() end";
    assert_eq!(order(&Game::new(SPRITES, zero, 1).unwrap()), "ab");
    game.tick(Input::default()).unwrap();
    assert!(game.world().ascii(20).starts_with("zzzzzzzzzz"));
}

#[test]
fn sprites_are_checked_when_they_are_set() {
    let run = |code: &str| {
        let lua = format!("local a = entities.a\n{code}\nfunction update() end");
        Game::new(SPRITES, &lua, 1).err().map(|e| e.0)
    };
    assert_eq!(
        run(
            r#"a.sprite = "tree" a.frame = 3 a.sprite = "grass" assert(a.frame == 0) a.sprite = """#
        ),
        None
    );
    for (code, want) in [
        (
            r#"a.sprite = "tre""#,
            "Unknown sprite `tre`. Did you mean `tree`?",
        ),
        (
            r#"a.sprite = "tree" a.frame = 4"#,
            "Sprite `tree` has no frame 4. Its frames are 0 to 3.",
        ),
        (r#"a.frame = 0.5"#, "must be a whole number from 0"),
        (
            r#"a.sprite = "" a.frame = 0"#,
            "has no sprite. Set `sprite` first.",
        ),
    ] {
        let error = run(code).unwrap();
        assert!(error.contains(want), "{error}");
    }
    let json = SPRITES.replace("\"image\": \"art.png\",", "");
    let error = Game::new(&json, "function update() end", 1).err().unwrap();
    assert!(
        error.0.contains("`image` and `sprites` go together"),
        "{error}"
    );
}

#[test]
fn sprites_know_how_far_they_reach() {
    let game = Game::new(SPRITES, "function update() end", 1).unwrap();
    assert_eq!(game.world().sprites["tree"].end(), [16, 16]);
    assert_eq!(game.world().sprites["grass"].end(), [24, 8]);
}

/// The files that a game can `require`, as (name, text).
fn files(list: &[(&str, &str)]) -> ReadFile {
    let list: Vec<(String, String)> = list
        .iter()
        .map(|(name, text)| (name.to_string(), text.to_string()))
        .collect();
    Rc::new(move |file| {
        let found = list.iter().find(|(name, _)| name == file);
        found
            .map(|(_, text)| text.clone())
            .ok_or_else(|| Error(format!("there is no file {file}")))
    })
}

/// Error from loading a game with these files and running one tick.
fn files_failure(main: &str, others: &[(&str, &str)]) -> String {
    match Game::with_files(JSON, main, files(others), 1) {
        Err(e) => e.to_string(),
        Ok(mut game) => game.tick(Input::default()).unwrap_err().to_string(),
    }
}

#[test]
fn files_run_once_and_share_what_they_return() {
    let main = "local units, map = require('units'), require('map')
        assert(units == require('units') and map.units == units)
        assert(require('plain') == true and require('off') == false)
        assert(state.loads == 1 and helper() == 7)
        function update() state.speed = require('units').speed end";
    let others = [
        (
            "units.lua",
            "state.loads = (state.loads or 0) + 1 return { speed = 3 }",
        ),
        ("map.lua", "return { units = require('units') }"),
        ("plain.lua", "function helper() return 7 end"),
        ("off.lua", "return false"),
    ];
    let mut game = Game::with_files(JSON, main, files(&others), 1).unwrap();
    game.tick(Input::default()).unwrap();
    assert_eq!(game.state().unwrap()["speed"], 3);
}

/// Lua allows 200 local names in a file, which is why games need several.
#[test]
fn each_file_has_its_own_200_local_names() {
    let names = |n| {
        (0..n)
            .map(|i| format!("local v{i} = {i}\n"))
            .collect::<String>()
    };
    let main = format!("{}function update() end", names(199));
    let main = format!("local units = require('units')\n{main}");
    let units = names(200);
    Game::with_files(JSON, &main, files(&[("units.lua", &units)]), 1).unwrap();
    let error = files_failure(&main, &[("units.lua", &names(201))]);
    assert!(
        error.starts_with("units.lua:201: too many local"),
        "{error}"
    );
}

#[test]
fn errors_in_other_files_name_the_file_and_line() {
    let main = "local units = require('units')\nfunction update()\n units.go() end";
    for (units, expected) in [
        (
            "local x = 1\nlocal = 2",
            "units.lua:2: <name> expected near '='",
        ),
        (
            "\nentities.bal.x = 1",
            "units.lua:2: Unknown entity `bal`. Did you mean `ball`?",
        ),
        ("\nerror('mine')", "units.lua:2: mine"),
        (
            "\nlocal x = nil + 1",
            "units.lua:2: attempt to perform arithmetic on a nil value",
        ),
        ("\nwhile true do end", "units.lua:2: Script ran too long"),
        (
            "local U = {}\nfunction U.go()\n entities.ball.colr = 1 end\nreturn U",
            "units.lua:3: Unknown field `colr`",
        ),
        (
            "local U = {}\nfunction U.go()\n while true do end end\nreturn U",
            "units.lua:3: Script ran too long",
        ),
        (
            "return {}",
            "main.lua:3: attempt to call a nil value (field 'go')",
        ),
        (
            "\nrequire('map')",
            "units.lua:2: require(\"map\"): there is no file map.lua",
        ),
        (
            "return { go = function()\n require('map') end }",
            "units.lua:2: require(\"map\") comes too late",
        ),
    ] {
        let got = files_failure(main, &[("units.lua", units)]);
        assert!(
            got.starts_with(expected),
            "\nwanted: {expected}\ngot:    {got}"
        );
        assert!(!got.contains("(engine)"), "{got}");
    }
}

#[test]
fn require_takes_only_files_in_the_games_folder() {
    let usage = "needs the name of a file next to main.lua, without `.lua`";
    let long = "x".repeat(51);
    for (name, expected) in [
        ("'units.lua'", usage),
        ("'../units'", usage),
        ("'/etc/passwd'", usage),
        ("'maps/one'", usage),
        ("'maps.one'", usage),
        ("'maps\\\\one'", usage),
        ("''", usage),
        (&format!("'{long}'"), usage),
        (
            "nil",
            "require(name) needs the name of a file, like require(\"units\"), got a nil",
        ),
        ("'main'", "the engine runs main.lua itself"),
        ("'tests'", "the engine runs tests.lua itself"),
    ] {
        let got = files_failure(&format!("\nrequire({name})"), &[]);
        assert!(
            got.starts_with("main.lua:2: ") && got.contains(expected),
            "\nwanted: {expected}\ngot:    {got}"
        );
    }
}

#[test]
fn files_that_load_each_other_are_an_error() {
    let main = "require('a')\nfunction update() end";
    let circle = [
        ("a.lua", "\nrequire('b')"),
        ("b.lua", "\n\nrequire('c')"),
        ("c.lua", "require('b')"),
    ];
    assert_eq!(
        files_failure(main, &circle),
        "c.lua:1: require(\"b\") goes round in a circle: b.lua, c.lua wait for each other. \
         Move what they share into another file."
    );
    assert_eq!(
        files_failure(main, &[("a.lua", "\nrequire('a')")]),
        "a.lua:2: a.lua requires itself"
    );
    let error = files_failure(main, &[("a.lua", "require('main')")]);
    let want = "a.lua:1: require(\"main\") is not possible: the engine runs main.lua itself.";
    assert!(error.starts_with(want), "{error}");
}

/// Otherwise a game could go on without a file in one place, and with it in another.
#[test]
fn a_missing_file_cannot_be_caught() {
    let main = "\npcall(require, 'units')\nfunction update() end";
    let error = Game::with_files(JSON, main, files(&[]), 1).err().unwrap();
    assert_eq!(error.0, "require(\"units\"): there is no file units.lua");
    // Other errors can be caught, and the file can then be asked for again.
    let main = "local ok, text = pcall(require, 'units')
        assert(not ok and text == 'units.lua:1: no', text)
        ok, text = pcall(require, 'units')
        assert(not ok and text == 'units.lua:1: no', text)
        function update() end";
    Game::with_files(JSON, main, files(&[("units.lua", "error('no')")]), 1).unwrap();
}

#[test]
fn tests_can_use_the_games_files() {
    let main = "local units = require('units') function update() units.go() end";
    let others = [
        (
            "units.lua",
            "local U = { n = 0 }\nfunction U.go()\n U.n = U.n + 1 assert(U.n < 3) end\nreturn U",
        ),
        ("helpers.lua", "return { twice = function() step(2) end }"),
    ];
    let tests = "local units, helpers = require('units'), require('helpers')
         test('same table', function() helpers.twice() assert(units.n == 2) end)
         test('fails inside', function() step(3) end)
         test('too late', function() require('other') end)";
    let results = Game::run_tests(JSON, main, tests, &files(&others)).unwrap();
    assert!(results[0].outcome.is_ok(), "{:?}", results[0].outcome);
    let error = |i: usize| results[i].outcome.as_ref().unwrap_err().to_string();
    let want = "tests.lua:3: units.lua:3: assertion failed!\nline: test(";
    assert!(error(1).starts_with(want), "{}", error(1));
    assert!(
        error(2).starts_with("tests.lua:4: require(\"other\") comes too late"),
        "{}",
        error(2)
    );
}

/// GAMES.md says all of this.
#[test]
fn state_and_names_work_as_the_guide_says() {
    let game = run("state.hp = {}
         function update()
           local e = create('shot', { x = 1, y = 0, w = 1, h = 1 })
           remove(e)
           e = create('shot', { x = 2, y = 0, w = 1, h = 1 })
           assert(entities.shot.x == 2 and entities.shot == e)
           state.hp.shot, state.target, state.list = 3, e, { [1] = 'a', [5] = 'b' }
           state.shown = e.x .. ' ' .. math.floor(e.x)
         end");
    let want =
        r#"{"hp":{"shot":3},"list":{"1":"a","5":"b"},"shown":"2.0 2","target":"<entity shot>"}"#;
    assert_eq!(game.state().unwrap().to_string(), want);
    for key in ["entities.ball", "{}", "true", "1.5"] {
        let game = run(&format!(
            "function update() state.t = {{ [{key}] = 1 }} end"
        ));
        let error = game.hash().unwrap_err().0;
        assert!(error.contains("use strings or integers"), "{key}: {error}");
    }
}

fn player(source: &str) -> Player {
    Player::new(JSON, "bot.lua", source, "", files(&[]), 1).unwrap()
}

/// Plays `ticks` ticks of a game with one unit list, and returns the game.
fn play_with(player: &mut Player, lua: &str, ticks: u32) -> Result<Game, Error> {
    let mut game = Game::new(JSON, lua, 1)?;
    for _ in 0..ticks {
        let input = player.next(&game)?;
        game.tick(input)?;
    }
    Ok(game)
}

const UNITS: &str = "state.units, state.n = { { hp = 1 }, { hp = 2 } }, 0
     state.chosen, state.ball = state.units[2], entities.ball
     function update()
       state.n = state.n + 1
       state.roll = math.random()
       if state.n == 3 then table.remove(state.units, 1) end
       if state.n == 5 then remove(entities.wall) create('new', { x = 7, y = 0, w = 1, h = 1 }) end
     end";

#[test]
fn a_player_sees_the_game_as_it_is_now() {
    // `play` runs again only when its last answer has run out: at tick 0, 4 and 5.
    let mut player = player(
        "local n, second, wall = 0, nil, entities.wall
         function play()
           n = n + 1
           assert(state.chosen == state.units[#state.units], 'one table, one copy')
           assert(state.ball == entities.ball)
           if n == 1 then
             second = state.units[2]
             assert(state.n == 0 and #state.units == 2 and exists(wall))
             return 'right', 4
           elseif n == 2 then
             assert(state.n == 4 and #state.units == 1)
             assert(state.units[1] == second and second.hp == 2, 'the same unit')
             return
           end
           assert(state.n == 5 and not exists(wall) and entities.new.x == 7)
           return 'up+@3.5,-4', 100
         end",
    );
    play_with(&mut player, UNITS, 50).unwrap();
    let game = Game::new(JSON, UNITS, 1).unwrap();
    assert_eq!(player.next(&game).unwrap().to_string(), "up+@3.5,-4");
}

#[test]
fn a_player_changes_only_the_input() {
    let hash = |source: &str| {
        let game = play_with(&mut player(source), UNITS, 20).unwrap();
        (game.hash().unwrap(), game.world().log.len())
    };
    let (idle, _) = hash("function play() end");
    let cheat = "function play()
           state.n, state.units[1].hp, state.more = 99, 99, {}
           state = { n = 5 }
           entities.ball.x = 50
           if exists('wall') then move(entities.ball, 60, 0, 'wall') remove(entities.wall) end
           create('mine' .. math.random(), { x = 0, y = 0, w = 1, h = 1 })
           emit('win')
           print('cheating')
         end";
    assert_eq!(hash(cheat), (idle, 20));
    let game = play_with(&mut player(cheat), UNITS, 2).unwrap();
    assert_eq!(game.world().log[1], "[tick 1] player: cheating");
}

#[test]
fn a_player_has_random_numbers_of_its_own() {
    let mut rolls = player("function play() print(math.random()) end");
    let game = play_with(&mut rolls, UNITS, 2).unwrap();
    let game_roll = game.state().unwrap()["roll"].to_string();
    assert!(
        !game
            .world()
            .log
            .iter()
            .any(|line| line.contains(&game_roll[..8]))
    );
}

#[test]
fn errors_in_a_player_name_its_file() {
    let error = |source: &str| match Player::new(JSON, "bot.lua", source, "", files(&[]), 1) {
        Err(e) => e.0,
        Ok(mut player) => play_with(&mut player, UNITS, 1).err().unwrap().0,
    };
    for (source, expected) in [
        ("local = 1", "bot.lua:1: <name> expected"),
        (
            "function update() end",
            "bot.lua: missing `function play() ... end`",
        ),
        (
            "function play()\n entities.bal.x = 1 end",
            "bot.lua:2: Unknown entity `bal`",
        ),
        (
            "function play()\n while true do end end",
            "bot.lua:2: Script ran too long",
        ),
        (
            "function play() return 'jump' end",
            "bot.lua: play(): Unknown button `jump`",
        ),
        (
            "function play() return 5 end",
            "bot.lua: play(): the first result must be what to hold",
        ),
        (
            "function play() return 'up', 0 end",
            "bot.lua: play(): the second result must be",
        ),
        (
            "function play() return 'up', 1.5 end",
            "bot.lua: play(): the second result must be",
        ),
        (
            "function play() return 'up', 'a' end",
            "bot.lua: play(): the second result must be",
        ),
    ] {
        let got = error(source);
        assert!(
            got.starts_with(expected),
            "\nwanted: {expected}\ngot:    {got}"
        );
    }
    let mut idle = player("function play() end");
    for (value, expected) in [
        ("{ [entities.ball] = 1 }", "state.t has a userdata key"),
        ("{ print }", "state.t[1] holds a function"),
    ] {
        let lua = format!("state.t = {value} function update() end");
        let got = play_with(&mut idle, &lua, 1).err().unwrap().0;
        assert!(got.starts_with(expected), "{got}");
    }
    let circle = "state.a = {} state.a.a = state.a function update() end";
    let got = play_with(&mut idle, circle, 1)
        .and_then(|game| game.hash())
        .unwrap_err()
        .0;
    assert!(got.contains("nested too deeply"), "{got}");
}

/// The state and hash of a game with `state.t` set to this, or the error.
fn with_state(value: &str) -> Result<(String, u64), String> {
    let lua = format!(
        "local gone = create('gone', {{ x = 0, y = 0, w = 1, h = 1 }}) remove(gone)
         state.t = {value} function update() end"
    );
    let game = Game::new(JSON, &lua, 1).unwrap();
    let state = game.state().map_err(|e| e.0)?;
    Ok((state["t"].to_string(), game.hash().unwrap()))
}

#[test]
fn different_states_never_look_the_same() {
    let mut hashes = std::collections::BTreeMap::new();
    for (value, shown) in [
        ("{}", "{}"),
        ("{ 1, 2 }", "[1,2]"),
        ("{ 1.0, 2 }", "[1.0,2]"),
        // Lists with a gap, whose length `#` may see past.
        ("{ 1, 2, nil, 4 }", r#"{"1":1,"2":2,"4":4}"#),
        ("{ 1, 2, nil, 4, x = 3 }", r#"{"1":1,"2":2,"4":4,"x":3}"#),
        ("{ 1, 2, nil, 4, x = 9 }", r#"{"1":1,"2":2,"4":4,"x":9}"#),
        ("{ 1, nil, 3, x = 3 }", r#"{"1":1,"3":3,"x":3}"#),
        (
            "{ [1]=1, [2]=2, [4]=4, y = 3 }",
            r#"{"1":1,"2":2,"4":4,"y":3}"#,
        ),
        ("{ 1, 2, x = 3 }", r#"{"1":1,"2":2,"x":3}"#),
        ("{ [0] = 1, 2 }", r#"{"0":1,"1":2}"#),
        ("{ ['01'] = 1, ['1.0'] = 2 }", r#"{"01":1,"1.0":2}"#),
        ("'ball'", r#""ball""#),
        ("entities.ball", r#""<entity ball>""#),
        ("gone", r#""<removed entity gone>""#),
        ("'gone (removed)'", r#""gone (removed)""#),
        ("'<b>'", r#""<b>""#),
    ] {
        let (state, hash) = with_state(value).unwrap();
        assert_eq!(state, shown, "{value}");
        assert_eq!(hashes.insert(hash, value), None, "{value}");
    }
    for (value, expected) in [
        (
            "{ ['1'] = 1 }",
            "state.t has the string \"1\" as a key, which looks like the number 1",
        ),
        ("{ 5, ['1'] = 1 }", "state.t has the string \"1\" as a key"),
        ("{ ['-3'] = 1 }", "state.t has the string \"-3\" as a key"),
        (
            "'<entity ball>'",
            "state.t is \"<entity ball>\", which looks like an entity",
        ),
        ("'<removed entity gone>'", "which looks like an entity"),
        ("'\\xff'", "state.t is not text (UTF-8)"),
        ("{ ['\\xfe'] = 1 }", "a key in state.t is not text (UTF-8)"),
    ] {
        let error = with_state(value).unwrap_err();
        assert!(error.contains(expected), "{value}: {error}");
    }
}
