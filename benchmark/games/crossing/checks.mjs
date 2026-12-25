import { tools } from "../../lib/score.mjs";
const { assert, near, same } = tools;

export const shape = { player_x: "number", player_y: "number", cars_x: ["number", "number", "number", "number"], score: "number", lives: "number", over: "boolean" };

const CARS = [{ y: 142, v: 1 }, { y: 122, v: -1.5 }, { y: 82, v: 2 }, { y: 62, v: -2.5 }];

/** Is this row free of cars where the player is, from tick `from` to tick `to`? */
function free(s, y, from, to) {
  const lane = CARS.findIndex((car) => car.y === y);
  if (lane < 0) return true;
  for (let t = from; t <= to; t++) {
    let x = s.cars_x[lane] + CARS[lane].v * t;
    if (x > 320) x -= 352;
    if (x < -32) x += 352;
    if (x < s.player_x + 16 + 8 && x + 32 > s.player_x - 8) return false;
  }
  return true;
}

/** Waits beside each pair of lanes until both are clear, then hops over them. */
async function cross(g, s) {
  const goal = s.score + 1;
  for (let waited = 0; s.score < goal && waited < 3000; ) {
    const y = Math.round(s.player_y);
    const hops = y === 42 ? 2 : 3;
    // One press takes 8 ticks.
    const clear = [1, 2].every((n) => free(s, y - 20 * n, 8 * (n - 1), 8 * n + 2));
    if (clear) for (let i = 0; i < hops; i++) s = await g.press("up");
    else s = await g.step(1);
    waited++;
    same(s.lives, 3, "lives while crossing safely");
  }
  same(s.score, goal, "the score after crossing the road");
  return s;
}

export const checks = {
  async "starts with everything in place"(g) {
    const s = await g.step(1);
    same([s.player_x, s.player_y], [152, 162], "the player's position");
    [0, 288, 0, 288].forEach((x, i) => near(s.cars_x[i], x, 6, `the x of car ${i + 1}`));
    same([s.score, s.lives, s.over], [0, 3, false], "score, lives and over");
  },
  async "hops 20 pixels per press, however long it is held"(g) {
    await g.step(1);
    let s = await g.step(20, "right");
    near(s.player_x, 172, 0.01, "player_x after holding right");
    await g.step(3);
    s = await g.press("left");
    s = await g.press("left");
    near(s.player_x, 132, 0.01, "player_x after two presses of left");
    near(s.player_y, 162, 0.01, "player_y after hopping sideways");
  },
  async "does not hop off the screen"(g) {
    await g.step(1);
    let s;
    for (let i = 0; i < 10; i++) s = await g.press("left");
    near(s.player_x, 12, 0.01, "player_x after 10 presses of left");
    s = await g.press("down");
    near(s.player_y, 162, 0.01, "player_y after pressing down at the bottom");
    for (let i = 0; i < 18; i++) s = await g.press("right");
    near(s.player_x, 292, 0.01, "player_x after 18 presses of right");
  },
  async "moves each car at its own speed"(g) {
    const a = await g.step(10);
    const b = await g.step(40);
    [40, -60, 80, -100].forEach((d, i) => near(b.cars_x[i] - a.cars_x[i], d, 5, `the distance car ${i + 1} moves in 40 ticks`));
  },
  async "brings cars back in from the other side"(g) {
    const states = await g.trace(900);
    CARS.forEach((car, i) => {
      const xs = states.map((s) => s.cars_x[i]);
      const jumps = xs.slice(1).filter((x, t) => Math.abs(x - xs[t]) > 200).length;
      near(jumps, Math.floor((900 * Math.abs(car.v)) / 352), 1.01, `the number of times car ${i + 1} comes back`);
      assert(Math.min(...xs) >= -40 && Math.max(...xs) <= 328, `car ${i + 1} should come back as soon as it is off screen`);
      assert(Math.min(...xs) <= -24 && Math.max(...xs) >= 312, `car ${i + 1} should leave the screen completely first`);
    });
  },
  async "scores for crossing and goes back to the start"(g) {
    let s = await cross(g, await g.step(1));
    near(s.player_y, 162, 0.01, "player_y after scoring");
    s = await cross(g, s);
    same([s.score, s.lives], [2, 3], "score and lives after crossing twice");
  },
  async "takes a life for each hit, and a starts again"(g) {
    let s = await cross(g, await g.step(1));
    for (let lives = 2; lives >= 0; lives--) {
      // Wait until car 1 is well clear, then stand in its way.
      for (let i = 0; i < 400 && !free(s, 142, 0, 20); i++) s = await g.step(1);
      s = await g.press("up");
      near(s.player_y, 142, 0.01, "player_y in the first lane");
      for (let i = 0; i < 400 && s.lives > lives; i++) s = await g.step(1);
      same([s.lives, s.over], [lives, lives === 0], "lives and over after a hit");
      if (lives) near(s.player_y, 162, 0.01, "player_y after a hit");
    }
    await g.press("left");
    const later = await g.step(30);
    near(later.cars_x[2], s.cars_x[2], 5, "car 3 while over");
    near(later.player_x, s.player_x, 0.01, "player_x after pressing left while over");
    const again = await g.press("a");
    same([again.lives, again.score, again.over], [3, 0, false], "lives, score and over after pressing a");
    same([again.player_x, again.player_y], [152, 162], "the player's position after pressing a");
    [4, 282, 8, 278].forEach((x, i) => near(again.cars_x[i], x, 14, `the x of car ${i + 1} after pressing a`));
  },
  async "is hit by the cars in every lane"(g, restart) {
    for (const lane of [1, 2, 3]) {
      let s = await (g = await restart(1)).step(1);
      for (let waited = 0; s.player_y > CARS[lane].y && waited < 3000; waited++) {
        const y = Math.round(s.player_y) - 20;
        // Lanes 1 and 2 are crossed together, lane 3 is entered from the strip before it.
        const rows = y === 142 ? [142, 122] : [y];
        if (rows.every((r, n) => free(s, r, 8 * n, 8 * n + 10))) for (const _ of rows) s = await g.press("up");
        else s = y === 62 ? await g.press("down") : await g.step(1);
        same(s.lives, 3, "lives on the way to a car");
      }
      near(s.player_y, CARS[lane].y, 0.01, `player_y in lane ${lane + 1}`);
      for (let i = 0; i < 400 && s.lives === 3; i++) s = await g.step(1);
      same(s.lives, 2, `lives after waiting for car ${lane + 1}`);
    }
  },
  async "draws the player, the cars and the score"(g) {
    const s = await g.step(30);
    assert((await g.drawn(s.player_x + 8, s.player_y + 8, 8, 8)) > 0.9, "the player should be drawn at player_x, player_y");
    for (const [i, car] of CARS.entries()) {
      assert((await g.drawn(s.cars_x[i] + 16, car.y + 8, 20, 8)) > 0.9, `car ${i + 1} should be drawn at its x`);
    }
    assert((await g.drawn(40, 14, 80, 28)) > 0.005, "the score should be drawn in the top left corner");
    await g.redraws([40, 14, 80, 28], () => cross(g, s), "the score");
  },
};
