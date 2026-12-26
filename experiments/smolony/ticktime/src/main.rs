//! Time per tick of a game without input: ticktime <game folder> <ticks> <seed>
use smolcade_core::{Game, Input};
use std::time::Instant;

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let read = |file: &str| std::fs::read_to_string(format!("{}/{file}", args[1])).unwrap();
    let ticks: usize = args[2].parse().unwrap();
    let seed = args[3].parse().unwrap();
    let mut game = Game::new(&read("game.json"), &read("main.lua"), seed).unwrap();
    let mut times: Vec<f64> = (0..ticks)
        .map(|_| {
            let start = Instant::now();
            game.tick(Input::default()).unwrap();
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
