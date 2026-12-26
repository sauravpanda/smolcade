//! Input made up at random, to find crashes.

use crate::{
    BUTTONS, Input,
    world::{World, random},
};

/// Longest time that the same input is held, in ticks.
const LONGEST: usize = 40;

/// Holds random buttons and touches. It has random numbers of its own, so the game plays
/// out as it does with the same input from anywhere else.
pub struct RandomInput {
    rng: u64,
    held: Input,
    left: usize,
}

impl RandomInput {
    /// The same seed and the same game give the same input.
    pub fn new(seed: u64) -> RandomInput {
        RandomInput {
            // Not the numbers that the game gets from this seed.
            rng: !seed,
            held: Input::default(),
            left: 0,
        }
    }

    /// The input for the game's next tick. Call it once before each.
    pub fn next(&mut self, world: &World) -> Input {
        if self.left == 0 {
            self.held = self.decide(world);
            self.left = 1 + self.below(LONGEST);
        }
        self.left -= 1;
        self.held
    }

    fn below(&mut self, n: usize) -> usize {
        (random(&mut self.rng) * n as f64) as usize
    }

    /// Each button is held a quarter of the time. A third of the time there is a touch,
    /// and every second touch is on an entity, because buttons on the screen are small.
    fn decide(&mut self, world: &World) -> Input {
        let mut input = Input::default();
        for i in 0..BUTTONS.len() {
            input.buttons |= u8::from(self.below(4) == 0) << i;
        }
        if self.below(3) == 0 {
            let [mut x, mut y] = world.size.map(|size| random(&mut self.rng) * size);
            let drawn = world.drawn();
            if self.below(2) == 0 && !drawn.is_empty() {
                let (_, e) = drawn[self.below(drawn.len())];
                let [left, top, w, h] = world.on_screen(e);
                (x, y) = (left + w / 2.0, top + h / 2.0);
            }
            input.pointer = Some((x.floor(), y.floor()));
        }
        input
    }
}
