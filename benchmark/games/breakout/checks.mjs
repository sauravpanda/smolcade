import { tools } from "../../lib/score.mjs";
const { assert, near, same } = tools;

export const shape = { paddle_x: "number", ball_x: "number", ball_y: "number", bricks: "number", lives: "number", over: "boolean", won: "boolean" };

const toward = (from, to) => (Math.abs(to - from) < 3 ? "none" : to > from ? "right" : "left");

/** Keeps the ball in play, hitting it with a different part of the paddle each time. */
async function play(g, ticks, done = () => false) {
  const offsets = [6, -14, 11, -5, 16, -10, 3, -17, 8, -2, 13, -7];
  let hits = 0;
  let before = await g.step(1);
  let s = await g.step(1);
  const states = [before, s];
  for (let i = 0; i < ticks && !done(s) && !s.over && !s.won; i++) {
    if (before.ball_y > 150 && s.ball_y < before.ball_y) hits++;
    before = s;
    s = await g.step(1, toward(s.paddle_x, s.ball_x - offsets[hits % offsets.length]));
    states.push(s);
  }
  return states;
}

export const checks = {
  async "starts with everything in place"(g) {
    const s = await g.step(1);
    near(s.paddle_x, 160, 1, "paddle_x");
    near(s.ball_x, 160, 5, "ball_x");
    near(s.ball_y, 140, 5, "ball_y");
    same([s.bricks, s.lives, s.over, s.won], [10, 3, false, false], "bricks, lives, over and won");
  },
  async "launches the ball right and up"(g) {
    const a = await g.step(3);
    const b = await g.step(20);
    near(b.ball_x - a.ball_x, 40, 3, "the ball's move right in 20 ticks");
    near(b.ball_y - a.ball_y, -40, 3, "the ball's move down in 20 ticks");
  },
  async "moves the paddle at the right speed and stops at both edges"(g) {
    await g.step(1);
    near((await g.step(20, "left")).paddle_x, 80, 9, "paddle_x after 20 ticks of left");
    near((await g.step(30, "left")).paddle_x, 24, 1, "paddle_x at the left edge");
    near((await g.step(90, "right")).paddle_x, 296, 1, "paddle_x at the right edge");
  },
  async "breaks one brick and bounces back down"(g) {
    const states = await g.trace(60);
    const hit = states.findIndex((s) => s.bricks < 10);
    assert(hit > 0, "the first shot should hit a brick within 60 ticks");
    same(states[hit].bricks, 9, "bricks after the first hit");
    near(states[hit].ball_y, 64, 8, "ball_y at the first hit");
    assert(states[hit + 5].ball_y > states[hit + 1].ball_y, "the ball should move down after hitting a brick");
    same(states[hit + 10].bricks, 9, "bricks 10 ticks after the first hit");
  },
  async "bounces off the side of the screen"(g) {
    const states = await play(g, 400);
    const xs = states.map((s) => s.ball_x);
    assert(Math.min(...xs) >= -3 && Math.max(...xs) <= 323, `the ball should stay on screen, got x ${Math.min(...xs)} to ${Math.max(...xs)}`);
    assert(Math.min(...states.map((s) => s.ball_y)) >= -3, "the ball should not leave through the top");
  },
  async "aims with the part of the paddle that is hit"(g) {
    const states = await play(g, 1500);
    let seen = 0;
    for (let i = 3; i < states.length - 8; i++) {
      const [a, b] = [states[i], states[i + 1]];
      // Some games put the ball on top of the paddle, so it may stay level for one tick.
      const [y1, y2] = [states[i - 1].ball_y, states[i - 2].ball_y];
      const turned = a.ball_y > 150 && a.ball_y >= y1 && a.ball_y > y2 && b.ball_y < a.ball_y;
      if (!turned) continue;
      const [c, d] = [states[i + 2], states[i + 7]];
      near((d.ball_y - c.ball_y) / 5, -2, 0.2, "the ball's speed down after the paddle");
      const speed = (d.ball_x - c.ball_x) / 5;
      if (Math.min(c.ball_x, d.ball_x) < 15 || Math.max(c.ball_x, d.ball_x) > 305) continue;
      near(speed, (a.ball_x - a.paddle_x) / 8, 1.3, "the ball's sideways speed after the paddle");
      seen++;
    }
    assert(seen >= 3, `the ball should come back from the paddle at least 3 times, saw ${seen}`);
  },
  async "takes a life for a miss, then ends the game"(g) {
    let s = await g.step(1);
    let ticks = 0;
    const dodge = () => (s.ball_x < 160 ? "right" : "left");
    for (; s.lives === 3 && ticks < 1500; ticks += 2) s = await g.step(2, dodge());
    same([s.lives, s.over], [2, false], "lives and over after the first miss");
    near(s.ball_y, 138, 8, "ball_y after a miss");
    const start = await g.step(1);
    const later1 = await g.step(10);
    near(later1.ball_x - start.ball_x, 20, 3, "the ball's move right in 10 ticks after a miss");
    near(later1.ball_y - start.ball_y, -20, 3, "the ball's move down in 10 ticks after a miss");
    s = later1;
    for (; !s.over && ticks < 5000; ticks += 2) s = await g.step(2, dodge());
    same([s.lives, s.over, s.won], [0, true, false], "lives, over and won after three misses");
    const later = await g.step(30, "left");
    near(later.ball_y, s.ball_y, 5, "ball_y while over");
    const again = await g.press("a");
    same([again.bricks, again.lives, again.over], [10, 3, false], "bricks, lives and over after pressing a");
  },
  async "is won when the last brick is gone"(g) {
    let s = await g.step(1);
    for (let i = 0; i < 750 && s.lives === 3; i++) s = await g.step(2, s.ball_x < 160 ? "right" : "left");
    s = (await play(g, 15000)).at(-1);
    // The description does not say what `over` is after a win, so it is not checked.
    same([s.bricks, s.won], [0, true], "bricks and won after clearing the bricks");
    const later = await g.step(30);
    near(later.ball_y, s.ball_y, 5, "ball_y after winning");
    const again = await g.press("a");
    same([again.bricks, again.won, again.lives], [10, false, 3], "bricks, won and lives after pressing a");
  },
  async "draws the bricks, the paddle, the ball and the lives"(g) {
    const s = await g.step(10, "right");
    assert((await g.drawn(s.paddle_x, 170, 30, 4)) > 0.9, "the paddle should be drawn at paddle_x");
    assert((await g.drawn(s.ball_x, s.ball_y)) > 0.7, "the ball should be drawn at ball_x, ball_y");
    for (const x of [32, 160, 288]) for (const y of [40, 56]) {
      assert((await g.drawn(x, y, 40, 6)) > 0.9, `a brick should be drawn at ${x},${y}`);
    }
    assert((await g.drawn(160, 15, 320, 30)) > 0.001, "the lives should be drawn at the top");
    let ball = s;
    for (let i = 0; i < 60 && ball.bricks === 10; i++) ball = await g.step(1);
    await g.step(12);
    const gone = [];
    for (const x of [32, 96, 160, 224, 288]) for (const y of [40, 56]) if ((await g.drawn(x, y, 40, 6)) < 0.5) gone.push([x, y]);
    assert(gone.length === 1 && Math.abs(gone[0][0] - ball.ball_x) < 40, `only the brick that was hit should disappear, got ${JSON.stringify(gone)}`);
  },
};
