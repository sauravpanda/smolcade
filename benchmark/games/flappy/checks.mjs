import { tools } from "../../lib/score.mjs";
const { assert, near, same } = tools;

export const shape = { bird_y: "number", pipe_x: "number", gap_y: "number", score: "number", over: "boolean" };

/** Flaps whenever the bird sinks below the target height. */
async function fly(g, ticks, target = (s) => s.gap_y + 14) {
  const states = [await g.step(1)];
  let pressed = false;
  for (let i = 0; i < ticks && !states.at(-1).over; i++) {
    const flap = !pressed && states.at(-1).bird_y > target(states.at(-1));
    states.push(await g.step(1, flap ? "a" : "none"));
    pressed = flap;
  }
  return states;
}

export const checks = {
  async "starts with everything in place"(g) {
    const s = await g.step(1);
    near(s.bird_y, 90, 1, "bird_y");
    near(s.pipe_x, 335, 4, "pipe_x");
    assert(s.gap_y >= 55 && s.gap_y <= 125, `gap_y should be from 55 to 125, got ${s.gap_y}`);
    same([s.score, s.over], [0, false], "score and over");
  },
  async "falls faster and faster"(g) {
    near((await g.step(20)).bird_y, 111, 4, "bird_y after 20 ticks");
    near((await g.step(15)).bird_y, 151, 7, "bird_y after 35 ticks");
  },
  async "flaps once per press"(g) {
    const before = await g.step(20);
    const states = await g.trace(40, "a");
    const rise = before.bird_y - Math.min(...states.map((s) => s.bird_y));
    near(rise, 28, 5, "the height gained by one flap, holding a");
    near(states[39].bird_y, before.bird_y - 14, 6, "bird_y 40 ticks after the flap, still holding a");
  },
  async "moves the pipes at the right speed"(g) {
    const states = await fly(g, 60, () => 100);
    near(states[50].pipe_x - states[10].pipe_x, -60, 4, "the distance the pipes move in 40 ticks");
  },
  async "scores once per pair and keeps the pipes coming"(g) {
    const states = await fly(g, 1000);
    const last = states.at(-1);
    same(last.over, false, "over while flying through every gap");
    same(last.score, 4, "the score after 1000 ticks");
    const first = states.findIndex((s) => s.score === 1);
    near(states[first].pipe_x, 60, 5, "pipe_x when the score goes up");
    assert(Math.min(...states.map((s) => s.pipe_x)) <= -10, "the pipes should leave the screen completely");
  },
  async "puts the gap at different heights"(g, restart) {
    const seen = new Set();
    for (const seed of [1, 2, 3, 4]) seen.add(Math.round((await (await restart(seed)).step(1)).gap_y));
    const states = await fly(await restart(5), 500);
    for (const s of states) {
      assert(s.gap_y >= 55 && s.gap_y <= 125, `gap_y should be from 55 to 125, got ${s.gap_y}`);
      seen.add(Math.round(s.gap_y));
    }
    assert(seen.size >= 3, `gap_y should be random, only saw ${[...seen]}`);
  },
  async "ends at the bottom of the screen, and a starts again"(g) {
    const states = await g.trace(60);
    const end = states.findIndex((s) => s.over);
    near(end, 41, 4, "the tick when a bird that never flaps lands");
    const s = await g.step(30);
    near(s.bird_y, states[end].bird_y, 5, "bird_y while over");
    near(s.pipe_x, states[end].pipe_x, 4, "pipe_x while over");
    const again = await g.press("a");
    same([again.over, again.score], [false, 0], "over and score after pressing a");
    near(again.bird_y, 90, 20, "bird_y after pressing a");
    near(again.pipe_x, 325, 12, "pipe_x after pressing a");
  },
  async "starts again with score 0"(g) {
    const states = await fly(g, 200);
    same(states.at(-1).score, 1, "the score after the first pair");
    for (let i = 0; i < 80; i++) await g.step(1);
    const again = await g.press("a");
    same([again.over, again.score], [false, 0], "over and score after pressing a");
  },
  async "ends at the top of the screen"(g) {
    let s = await g.step(1);
    for (let i = 0; i < 20 && !s.over; i++) s = await g.press("a");
    assert(s.over, "the game should be over after flying into the top");
    assert(s.bird_y < 15, `the bird should be at the top, got bird_y ${s.bird_y}`);
  },
  async "ends when the bird hits a pipe"(g) {
    // Aim well above or below the gap, but away from the screen edges.
    const states = await fly(g, 300, (s) => (s.gap_y > 90 ? s.gap_y - 48 + 15 : s.gap_y + 48 + 15));
    const s = states.at(-1);
    same([s.over, s.score], [true, 0], "over and score after hitting a pipe");
    near(s.pipe_x, 72, 22, "pipe_x at the hit");
  },
  async "draws the bird, both pipes and the score"(g) {
    const states = await fly(g, 100, () => 100);
    const s = states.at(-1);
    assert((await g.drawn(60, s.bird_y, 5, 5)) > 0.8, "the bird should be drawn at bird_y");
    assert((await g.drawn(s.pipe_x, (s.gap_y - 35) / 2, 20, 10)) > 0.9, "the top pipe should be drawn at pipe_x");
    assert((await g.drawn(s.pipe_x, (s.gap_y + 35 + 180) / 2, 20, 10)) > 0.9, "the bottom pipe should be drawn at pipe_x");
    assert((await g.drawn(s.pipe_x, s.gap_y, 20, 50)) < 0.1, "the gap should be empty");
    assert((await g.drawn(40, 14, 80, 28)) > 0.005, "the score should be drawn in the top left corner");
  },
};
