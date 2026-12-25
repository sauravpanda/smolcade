import { tools } from "../../lib/score.mjs";
const { assert, near, same } = tools;

export const shape = { mole: "number", score: "number", misses: "number", seconds_left: "number", over: "boolean" };

const hole = (n) => [80 + 80 * ((n - 1) % 3), 40 + 50 * Math.floor((n - 1) / 3)];
const at = (n) => `@${hole(n).join(",")}`;

export const checks = {
  async "starts with a mole and 20 seconds"(g) {
    const s = await g.step(1);
    assert(Number.isInteger(s.mole) && s.mole >= 1 && s.mole <= 9, `mole should be from 1 to 9, got ${s.mole}`);
    same([s.score, s.misses, s.seconds_left, s.over], [0, 0, 20, false], "score, misses, seconds_left and over");
  },
  async "moves the mole to a different hole every second"(g) {
    const states = await g.trace(600);
    const moves = [];
    states.forEach((s, t) => t && s.mole !== states[t - 1].mole && moves.push(t));
    near(moves.length, 9.5, 0.6, "the number of moves in 10 seconds");
    for (let i = 1; i < moves.length; i++) near(moves[i] - moves[i - 1], 60, 2, "the ticks between moves");
    assert(new Set(states.map((s) => s.mole)).size >= 4, "the mole should use many holes");
    assert(states.every((s) => s.mole >= 1 && s.mole <= 9), "mole should stay from 1 to 9");
  },
  async "is random"(g, restart) {
    const seen = new Set();
    for (const seed of [1, 2, 3, 4, 5, 6]) seen.add((await (await restart(seed)).trace(200)).map((s) => s.mole).filter((m, i, all) => m !== all[i - 1]).join());
    assert(seen.size >= 3, "the mole should take different paths in different games");
  },
  async "scores a touch, moves at once and starts the second again"(g) {
    const s = await g.step(40);
    const hit = await g.step(3, at(s.mole));
    same([hit.score, hit.misses], [1, 0], "score and misses after touching the mole");
    assert(hit.mole !== s.mole, "the mole should move at once");
    same((await g.step(50)).mole, hit.mole, "the mole 50 ticks after the touch");
    assert((await g.step(15)).mole !== hit.mole, "the mole should move about 60 ticks after the touch");
  },
  async "scores a whole run of touches"(g) {
    let s = await g.step(2);
    for (let i = 0; i < 12; i++) s = await g.tap(...hole(s.mole));
    same([s.score, s.misses], [12, 0], "score and misses after 12 good touches");
  },
  async "counts touches elsewhere as misses"(g) {
    let s = await g.step(2);
    s = await g.tap(...hole((s.mole % 9) + 1));
    same([s.score, s.misses], [0, 1], "score and misses after touching an empty hole");
    s = await g.tap(20, 170);
    same([s.score, s.misses], [0, 2], "score and misses after touching outside the holes");
    s = await g.tap(hole(s.mole)[0] + 16, hole(s.mole)[1]);
    same([s.score, s.misses], [0, 3], "score and misses after touching the edge of the hole, beside the mole");
  },
  async "counts a long touch once"(g) {
    const s = await g.step(2);
    const later = await g.step(200, at(s.mole));
    same([later.score, later.misses], [1, 0], "score and misses while holding the pointer down");
  },
  async "counts down and ends after 20 seconds, and a starts again"(g) {
    let s = await g.step(82);
    await g.tap(...hole(s.mole));
    s = await g.step(0);
    same(s.seconds_left, 19, "seconds_left after 1.5 seconds");
    const states = await g.trace(1150);
    near(states.findIndex((s) => s.over) + 91, 1200, 4, "the tick when the game ends");
    s = states.at(-1);
    same([s.over, s.seconds_left], [true, 0], "over and seconds_left at the end");
    await g.tap(...hole(s.mole));
    s = await g.tap(20, 170);
    same([s.score, s.misses, s.over], [1, 0, true], "score, misses and over after touching when over");
    s = await g.press("a");
    same([s.over, s.seconds_left, s.score], [false, 20, 0], "over, seconds_left and score after pressing a");
  },
  async "draws the holes, the mole and both numbers"(g) {
    let s = await g.step(2);
    const other = (s.mole % 9) + 1;
    for (let n = 1; n <= 9; n++) assert((await g.drawn(...hole(n), 30, 30)) > 0.5, `hole ${n} should be drawn`);
    const look = () => g.picture(...hole(s.mole), 20, 20);
    assert((await look()) !== (await g.picture(...hole(other), 20, 20)), "the mole should look different from an empty hole");
    assert((await g.drawn(30, 12, 60, 24)) > 0.005, "the score should be drawn in the top left corner");
    assert((await g.drawn(290, 12, 60, 24)) > 0.005, "the seconds should be drawn in the top right corner");
    const hit = s.mole;
    await g.redraws([30, 12, 60, 24], () => g.tap(...hole(hit)), "the score");
    s = await g.step(1);
    assert((await g.picture(...hole(hit), 20, 20)) !== (await g.picture(...hole(s.mole), 20, 20)), "the mole should no longer be drawn where it was");
    await g.redraws([290, 12, 60, 24], () => g.step(65), "the number of seconds left");
  },
};
