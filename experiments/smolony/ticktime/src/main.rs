//! Time per tick of a game: ticktime <game folder> <ticks> <seed> [player.lua] [skill]
use smolcade_core::{Error, Game, Input, Player, ReadFile};
use std::{rc::Rc, time::Instant};

/// Reads the other files that the game or the player asks for.
fn files(folder: &str) -> ReadFile {
    let folder = folder.to_string();
    Rc::new(move |file: &str| {
        std::fs::read_to_string(format!("{folder}/{file}")).map_err(|e| Error(e.to_string()))
    })
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let read = |file: &str| std::fs::read_to_string(format!("{}/{file}", args[1])).unwrap();
    let ticks: usize = args[2].parse().unwrap();
    let seed = args[3].parse().unwrap();
    let (json, main) = (read("game.json"), read("main.lua"));
    let mut game = Game::with_files(&json, &main, files(&args[1]), seed).unwrap();
    let skill = args.get(5).map_or("", |skill| skill.as_str());
    let mut player = args.get(4).map(|file| {
        let source = std::fs::read_to_string(file).unwrap();
        Player::new(&json, file, &source, skill, files(&args[1]), seed).unwrap()
    });
    let mut times: Vec<f64> = (0..ticks)
        .map(|_| {
            let input = match &mut player {
                Some(player) => player.next(&game).unwrap(),
                None => Input::default(),
            };
            let start = Instant::now();
            game.tick(input).unwrap();
            start.elapsed().as_secs_f64() * 1000.0
        })
        .collect();
    times.sort_by(f64::total_cmp);
    let at = |share: f64| times[((ticks - 1) as f64 * share) as usize];
    println!(
        "ms per tick: median {:.3}, 99% {:.3}, 99.9% {:.3}, worst {:.3}",
        at(0.5),
        at(0.99),
        at(0.999),
        at(1.0)
    );
}
