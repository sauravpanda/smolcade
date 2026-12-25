use smolcade_core::{Error, Game, Input};
use std::{io::Write, path::Path, process::ExitCode};

/// Like println, but tolerates a closed pipe, as in `smolcade sim ... | head`.
macro_rules! out {
    ($($arg:tt)*) => {{
        let _ = writeln!(std::io::stdout(), $($arg)*);
    }};
}

const USAGE: &str = "\
smolcade check <game>            Load the game and run 60 ticks without input
smolcade test <game>             Run the gameplay tests in tests.lua
smolcade sim <game> [options]    Run headless and print what happened
  --ticks N        Ticks to run, 60 per second (default 600)
  --input SCRIPT   What is held, and for how many ticks, e.g.
                   up:60,none:30,down+a:10 or a touch at x,y: @160,90:60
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

fn load(dir: &str, seed: u64) -> Result<Game, Error> {
    Game::new(&read(dir, "game.json")?, &read(dir, "main.lua")?, seed)
}

fn check(dir: &str) -> Result<(), Error> {
    let mut game = load(dir, 1)?;
    for _ in 0..60 {
        game.tick(Input::default())?;
    }
    game.hash()?;
    out!("ok: {} loads and runs", game.world().name);
    Ok(())
}

fn test(dir: &str) -> Result<(), Error> {
    let results = Game::run_tests(
        &read(dir, "game.json")?,
        &read(dir, "main.lua")?,
        &read(dir, "tests.lua")?,
    )?;
    for r in &results {
        match &r.outcome {
            Ok(()) => out!("pass  {}", r.name),
            Err(e) => out!("FAIL  {}\n      {e}", r.name),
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

fn sim(dir: &str, options: &[&str]) -> Result<(), Error> {
    let (mut ticks, mut seed, mut every) = (600u64, 1u64, 0u64);
    let (mut ascii, mut json) = (false, false);
    let mut script = vec![];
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
            "--input" => script = parse_script(value()?)?,
            "--ascii" => ascii = true,
            "--json" => json = true,
            _ => return Err(Error(format!("Unknown option {option}\n{USAGE}"))),
        }
    }
    let mut game = load(dir, seed)?;
    let mut held = script
        .into_iter()
        .flat_map(|(input, n)| std::iter::repeat_n(input, n));
    for tick in 1..=ticks {
        game.tick(held.next().unwrap_or_default())
            .map_err(|e| Error(format!("tick {tick}: {e}")))?;
        if every > 0 && tick % every == 0 && tick != ticks && !json {
            report(&game)?;
        }
    }
    for line in &game.world().log {
        eprintln!("{line}");
    }
    if json {
        let world = game.world();
        out!(
            "{}",
            serde_json::json!({
                "tick": world.tick, "hash": format!("{:016x}", game.hash()?),
                "entities": world.entities, "state": game.state()?, "events": world.events,
            })
        );
    } else {
        report(&game)?;
        for (tick, name) in &game.world().events {
            out!("  event {tick}: {name}");
        }
    }
    if ascii {
        out!("{}", game.world().ascii(64).trim_end());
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
    for (name, e) in &world.entities {
        out!(
            "  {name}: pos {:.2},{:.2} vel {:.2},{:.2}",
            e.x,
            e.y,
            e.vx,
            e.vy
        );
    }
    Ok(())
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
