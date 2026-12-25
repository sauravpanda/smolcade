import { tools } from "../../lib/score.mjs";
const { assert, near, same } = tools;

export const shape = { paddle_x: "number", ball_x: "number", ball_y: "number", score: "number", lives: "number", over: "boolean" };

const toward = (from, to) => (Math.abs(to - from) < 3 ? "none" : to > from ? "right" : "left");
const away = (s) => (s.ball_x < 160 ? "right" : "left");

async function lose(g) {
  let s = await g.step(1);
  for (let i = 0; i < 80 && !s.over; i++) s = await g.step(10, away(s));
  assert(s.over, "the game should be over after missing 3 balls");
  return s;
}

export const checks = {
  async "starts with the paddle, ball, score and lives in place"(g) {
    const s = await g.step(1);
    near(s.paddle_x, 160, 1, "paddle_x");
    near(s.ball_y, 10, 6, "ball_y");
    assert(s.ball_x >= 3 && s.ball_x <= 317, `the ball should be on screen, got ball_x ${s.ball_x}`);
    same([s.score, s.lives, s.over], [0, 3, false], "score, lives and over");
  },
  async "moves the paddle at the right speed and stops at both edges"(g) {
    await g.step(1);
    near((await g.step(20, "right")).paddle_x, 240, 9, "paddle_x after 20 ticks of right");
    near((await g.step(40, "right")).paddle_x, 300, 1, "paddle_x at the right edge");
    near((await g.step(20, "left")).paddle_x, 220, 9, "paddle_x after 20 ticks of left");
    near((await g.step(70, "left")).paddle_x, 20, 1, "paddle_x at the left edge");
  },
  async "drops the ball straight down at the right speed"(g) {
    const a = await g.step(5);
    const b = await g.step(30);
    near(b.ball_y - a.ball_y, 60, 5, "the fall in 30 ticks");
    near(b.ball_x, a.ball_x, 0.01, "ball_x while falling");
  },
  async "scores when the paddle catches the ball"(g) {
    let s = await g.step(1);
    for (let i = 0; i < 600; i++) s = await g.step(1, toward(s.paddle_x, s.ball_x));
    near(s.score, 7, 2, "the score after 10 seconds of catching everything");
    same(s.lives, 3, "lives after catching everything");
  },
  async "takes a life for a miss and drops another ball"(g) {
    let s = await g.step(1);
    let last = s;
    for (let i = 0; i < 130 && s.lives === 3; i++) {
      last = s;
      s = await g.step(1, away(s));
    }
    same([s.lives, s.score, s.over], [2, 0, false], "lives, score and over after one miss");
    assert(last.ball_y > 174, `the ball should fall below the screen first, got ball_y ${last.ball_y}`);
    near((await g.step(2)).ball_y, 12, 6, "ball_y after a miss");
  },
  async "drops balls at different places"(g, restart) {
    const seen = new Set();
    for (const seed of [1, 2, 3]) {
      const game = await restart(seed);
      let s = await game.step(1);
      for (let i = 0; i < 25; i++) seen.add(Math.round((s = await game.step(10, away(s))).ball_x));
    }
    assert(seen.size >= 3, `ball_x should be random, only saw ${[...seen]}`);
  },
  async "stops when the lives run out, and a starts again"(g) {
    let s = await g.step(1);
    for (let i = 0; i < 200 && !s.score; i++) s = await g.step(1, toward(s.paddle_x, s.ball_x));
    same(s.score, 1, "the score after one catch");
    s = await lose(g);
    same(s.lives, 0, "lives when over");
    const later = await g.step(150, "left");
    same([later.over, later.lives, later.score], [true, 0, s.score], "over, lives and score while over");
    near(later.paddle_x, s.paddle_x, 5, "paddle_x while over");
    const again = await g.press("a");
    same([again.over, again.lives, again.score], [false, 3, 0], "over, lives and score after pressing a");
    near(again.ball_y, 22, 14, "ball_y after pressing a");
  },
  async "draws the paddle, the ball and the score"(g) {
    const s = await g.step(30, "right");
    assert((await g.drawn(s.paddle_x, 170, 30, 4)) > 0.9, "the paddle should be drawn at paddle_x");
    assert((await g.drawn(s.ball_x, s.ball_y)) > 0.7, "the ball should be drawn at ball_x, ball_y");
    assert((await g.drawn(40, 15, 80, 30)) > 0.005, "the score should be drawn in the top left corner");
    await g.redraws([40, 15, 80, 30], async () => {
      for (let i = 0, t = s; i < 200 && !t.score; i++) t = await g.step(1, toward(t.paddle_x, t.ball_x));
    }, "the score");
  },
};
