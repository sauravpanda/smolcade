use smolcade_core::{Camera, Error, Game, Input, Player, ReadFile, World, list_names};
use std::{collections::BTreeMap, io::Write, path::Path, process::ExitCode, rc::Rc};

/// Like println, but tolerates a closed pipe, as in `smolcade sim ... | head`.
macro_rules! out {
    ($($arg:tt)*) => {{
        let _ = writeln!(std::io::stdout(), $($arg)*);
    }};
}

/// Width of the screen when drawn as text.
const COLUMNS: usize = 64;

const USAGE: &str = "\
smolcade check <game>            Load the game, run 60 ticks without input and draw the screen
smolcade test <game>             Run the gameplay tests in tests.lua
smolcade sim <game> [options]    Run headless and print what happened
  --ticks N        Ticks to run, 60 per second (default 600)
  --input SCRIPT   What is held, and for how many ticks, e.g.
                   up:60,none:30,down+a:10 or a touch at x,y: @160,90:60
  --player FILE    A Lua script that plays instead: its play() sees the game and
                   returns what to hold and for how many ticks. With --json the
                   report has that `input`, to run again with --input
  --skill NAME     Text for the player's global `skill`, to make one script play
                   in several ways
  --seed N         Random seed (default 1)
  --every N        Also report every N ticks
  --ascii          Draw the final screen as text
  --json           Print the final report as one JSON object";

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let args: Vec<&str> = args.iter().map(String::as_str).collect();
    let result = match args.as_slice() {
        ["check", dir] => check(dir),
        ["test", dir] => test(dir),
        ["sim", dir, options @ ..] => sim(dir, options),
        ["help" | "--help" | "-h"] => {
            out!("{USAGE}");
            Ok(())
        }
        _ => Err(Error(format!("Usage:\n{USAGE}"))),
    };
    match result {
        Ok(()) => ExitCode::SUCCESS,
        Err(e) => {
            eprintln!("error: {e}");
            ExitCode::FAILURE
        }
    }
}

fn read(dir: &str, file: &str) -> Result<String, Error> {
    let path = Path::new(dir).join(file);
    std::fs::read_to_string(&path).map_err(|e| Error(format!("{}: {e}", path.display())))
}

/// The Lua files that main.lua can `require`. Read once, so that every test sees the
/// same ones, and listed, so that `Units` does not find units.lua on some systems only.
fn lua_files(dir: &str) -> Result<ReadFile, Error> {
    let failed = |e| Error(format!("{dir}: {e}"));
    let mut files = BTreeMap::new();
    for entry in std::fs::read_dir(dir).map_err(failed)? {
        let name = entry.map_err(failed)?.file_name();
        if let Some(name) = name.to_str()
            && name.ends_with(".lua")
            && !["main.lua", "tests.lua"].contains(&name)
        {
            files.insert(name.to_string(), read(dir, name));
        }
    }
    Ok(Rc::new(move |file: &str| {
        files.get(file).cloned().unwrap_or_else(|| {
            let others = list_names(files.keys().map(String::as_str));
            let others = if others.is_empty() {
                String::new()
            } else {
                format!(". It has: {others}")
            };
            Err(Error(format!(
                "there is no file {file} in the game's folder{others}"
            )))
        })
    }))
}

fn load(dir: &str, seed: u64) -> Result<Game, Error> {
    let (json, main) = (read(dir, "game.json")?, read(dir, "main.lua")?);
    Game::with_files(&json, &main, lua_files(dir)?, seed)
}

/// A script that plays the game. It can be in any folder, and `require` finds the
/// files of the game.
fn load_player(dir: &str, path: &str, skill: &str, seed: u64) -> Result<Player, Error> {
    let name = Path::new(path).file_name().and_then(|name| name.to_str());
    let Some(name) = name.filter(|name| name.ends_with(".lua")) else {
        return Err(Error(format!("--player needs a Lua file, got {path}")));
    };
    let source = std::fs::read_to_string(path).map_err(|e| Error(format!("{path}: {e}")))?;
    let json = read(dir, "game.json")?;
    Player::new(&json, name, &source, skill, lua_files(dir)?, seed)
}

fn check(dir: &str) -> Result<(), Error> {
    let mut game = load(dir, 1)?;
    for _ in 0..60 {
        game.tick(Input::default())?;
    }
    game.hash()?;
    check_image(dir, &game.world())?;
    out!("ok: {} loads and runs", game.world().name);
    out!("The screen after 60 ticks without input:");
    out!("{}", game.world().ascii(COLUMNS).trim_end());
    Ok(())
}

/// The engine never opens the image, so a wrong name or sprite would only show in
/// the browser.
fn check_image(dir: &str, world: &World) -> Result<(), Error> {
    if world.image.is_empty() {
        return Ok(());
    }
    let path = Path::new(dir).join(&world.image);
    let bytes = std::fs::read(&path).map_err(|e| Error(format!("{}: {e}", path.display())))?;
    // A PNG file starts with a signature, and then its width and height at byte 16.
    let number = |at: usize| {
        let bytes = bytes.get(at..at + 4)?;
        Some(u64::from(u32::from_be_bytes(bytes.try_into().ok()?)))
    };
    let size = number(16).zip(number(20));
    let Some((w, h)) = size.filter(|_| bytes.starts_with(b"\x89PNG\r\n\x1a\n")) else {
        return Err(Error(format!("{} is not a PNG image", path.display())));
    };
    for (name, sprite) in &world.sprites {
        let [right, bottom] = sprite.end();
        if right > w || bottom > h {
            return Err(Error(format!(
                "game.json: sprite `{name}` reaches to {right},{bottom}, but {} is {w} by {h} pixels",
                world.image
            )));
        }
    }
    Ok(())
}

fn test(dir: &str) -> Result<(), Error> {
    let results = Game::run_tests(
        &read(dir, "game.json")?,
        &read(dir, "main.lua")?,
        &read(dir, "tests.lua")?,
        &lua_files(dir)?,
    )?;
    for r in &results {
        match &r.outcome {
            Ok(()) => out!("pass  {}", r.name),
            Err(e) => out!("FAIL  {}\n{}", r.name, indent(&e.0)),
        }
    }
    let failed = results.iter().filter(|r| r.outcome.is_err()).count();
    if results.is_empty() {
        return Err(Error(
            "tests.lua defines no tests. Add test(\"name\", function() ... end).".into(),
        ));
    }
    if failed > 0 {
        return Err(Error(format!("{failed} of {} tests failed", results.len())));
    }
    out!("{} passed", results.len());
    Ok(())
}

fn indent(text: &str) -> String {
    let lines: Vec<String> = text.lines().map(|l| format!("      {l}")).collect();
    lines.join("\n")
}

fn sim(dir: &str, options: &[&str]) -> Result<(), Error> {
    let (mut ticks, mut seed, mut every) = (600u64, 1u64, 0u64);
    let (mut ascii, mut json) = (false, false);
    let (mut script, mut player, mut skill) = (None, None, None);
    let mut options = options.iter();
    while let Some(option) = options.next() {
        let mut value = || {
            options
                .next()
                .ok_or_else(|| Error(format!("{option} needs a value")))
        };
        match *option {
            "--ticks" => ticks = number(value()?)?,
            "--seed" => seed = number(value()?)?,
            "--every" => every = number(value()?)?,
            "--input" => script = Some(parse_script(value()?)?),
            "--player" => player = Some(value()?),
            "--skill" => skill = Some(value()?),
            "--ascii" => ascii = true,
            "--json" => json = true,
            _ => return Err(Error(format!("Unknown option {option}\n{USAGE}"))),
        }
    }
    if script.is_some() && player.is_some() {
        return Err(Error("Use either --input or --player, not both.".into()));
    }
    if skill.is_some() && player.is_none() {
        return Err(Error("--skill needs --player.".into()));
    }
    let mut game = load(dir, seed)?;
    let mut player = player
        .map(|file| load_player(dir, file, skill.copied().unwrap_or_default(), seed))
        .transpose()?;
    let mut held = script
        .into_iter()
        .flatten()
        .flat_map(|(input, n)| std::iter::repeat_n(input, n));
    let mut played: Vec<(Input, u64)> = vec![];
    for tick in 1..=ticks {
        let failed = |e| Error(format!("tick {tick}: {e}"));
        let input = match &mut player {
            Some(player) => player.next(&game).map_err(failed)?,
            None => held.next().unwrap_or_default(),
        };
        if player.is_some() {
            match played.last_mut() {
                Some((last, count)) if *last == input => *count += 1,
                _ => played.push((input, 1)),
            }
        }
        game.tick(input).map_err(failed)?;
        if every > 0 && tick % every == 0 && tick != ticks && !json {
            report(&game)?;
        }
    }
    for line in &game.world().log {
        eprintln!("{line}");
    }
    if json {
        let world = game.world();
        let mut report = serde_json::json!({
            "tick": world.tick, "hash": format!("{:016x}", game.hash()?),
            "entities": world.entities, "state": game.state()?, "events": world.events,
        });
        if world.camera != Camera::default() {
            report["camera"] = serde_json::json!(world.camera);
        }
        if player.is_some() {
            let steps: Vec<String> = played.iter().map(|(i, n)| format!("{i}:{n}")).collect();
            report["input"] = steps.join(",").into();
        }
        out!("{report}");
    } else {
        report(&game)?;
        for (tick, name) in &game.world().events {
            out!("  event {tick}: {name}");
        }
    }
    if ascii {
        out!("{}", game.world().ascii(COLUMNS).trim_end());
    }
    Ok(())
}

fn report(game: &Game) -> Result<(), Error> {
    let world = game.world();
    out!(
        "tick {} hash {:016x} state {}",
        world.tick,
        game.hash()?,
        game.state()?
    );
    let Camera { x, y, zoom } = world.camera;
    if world.camera != Camera::default() {
        out!(
            "  camera: pos {},{} zoom {}",
            short(x),
            short(y),
            short(zoom)
        );
    }
    for (name, e) in world.entities.iter().filter(|(_, e)| e.visible) {
        let mut line = format!("  {name}: pos {},{}", short(e.x), short(e.y));
        if e.vx != 0.0 || e.vy != 0.0 {
            line += &format!(" vel {},{}", short(e.vx), short(e.vy));
        }
        if !e.text.is_empty() {
            line += &format!(" text {:?}", e.text);
        }
        if e.fixed {
            line += " fixed";
        }
        out!("{line}");
    }
    let hidden = world.entities.iter().filter(|(_, e)| !e.visible);
    let hidden = list_names(hidden.map(|(name, _)| name.as_str()));
    if !hidden.is_empty() {
        out!("  not visible: {hidden}");
    }
    Ok(())
}

/// At most two decimals, and none that are zero.
fn short(v: f64) -> String {
    let text = format!("{v:.2}");
    let text = text.trim_end_matches('0').trim_end_matches('.');
    if text == "-0" { "0" } else { text }.to_string()
}

fn number(text: &str) -> Result<u64, Error> {
    text.parse()
        .map_err(|_| Error(format!("Expected a whole number, got `{text}`")))
}

/// Parses steps like "up:60,@160,90:30". A pointer position has a comma of its
/// own, so each step runs to its colon, then to the comma after its ticks.
fn parse_script(text: &str) -> Result<Vec<(Input, usize)>, Error> {
    let malformed = |step: &str| {
        Error(format!(
            "Input `{step}` should look like up:60 or @160,90:60"
        ))
    };
    let mut steps = vec![];
    let mut rest = Some(text);
    while let Some(text) = rest {
        let (held, after) = text.split_once(':').ok_or_else(|| malformed(text))?;
        // As in "up,down:30", where the first step has no ticks.
        if let Some((first, _)) = held.split_once(',')
            && !first.contains('@')
        {
            return Err(malformed(first));
        }
        let (ticks, next) = match after.split_once(',') {
            Some((ticks, next)) => (ticks, Some(next)),
            None => (after, None),
        };
        steps.push((Input::parse(held)?, number(ticks)? as usize));
        rest = next;
    }
    Ok(steps)
}
