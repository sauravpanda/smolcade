import { tools } from "../../lib/score.mjs";
import { follow, must } from "../../lib/twin.mjs";
const { assert, near, same } = tools;

export const shape = { x: "number", y: "number", platform_x: "number", coins: Array(5).fill("boolean"), lives: "number", over: "boolean", won: "boolean" };

const FLOORS = [[60, 170, 120, 20], [255, 170, 130, 20], [90, 123, 40, 6], [275, 83, 50, 6], [160, 48, 40, 6], [40, 63, 40, 6]];
const COINS = [[90, 110], [275, 70], [160, 35], [40, 50], [285, 150]];
const SPIKES = [240, 156, 20, 8], DOOR = [312, 150, 12, 20];

class Model {
  constructor() {
    this.held = false;
    this.restart();
  }
  restart() {
    Object.assign(this, { platform: 140, way: 1, coins: COINS.map(() => false), lives: 3, over: false, won: false });
    this.home();
  }
  home() {
    Object.assign(this, { x: 20, y: 154, v: 0, on: 0, sinceStanding: 0, sincePress: 99 });
  }
  copy() {
    return Object.assign(Object.create(Model.prototype), this, { coins: [...this.coins] });
  }
  overlaps([x, y, w, h]) {
    return Math.abs(this.x - x) < (10 + w) / 2 && Math.abs(this.y - y) < (12 + h) / 2;
  }
  tick(input) {
    const keys = input.split("+");
    const a = keys.includes("a"), pressed = a && !this.held;
    this.held = a;
    if (this.over || this.won) {
      if (pressed) this.restart();
      return;
    }
    this.sincePress = pressed ? 0 : this.sincePress + 1;
    this.platform += this.way;
    if (this.platform === 200 || this.platform === 140) this.way *= -1;
    // `way` may just have turned, so the player moves with the step that was made.
    const moved = this.platform === 200 ? 1 : this.platform === 140 ? -1 : this.way;
    if (this.on === 6) this.x += moved;
    this.x += 2 * (keys.includes("right") - keys.includes("left"));
    this.x = Math.min(315, Math.max(5, this.x));
    if (this.sincePress <= 6 && this.sinceStanding < 6) {
      this.v = -5;
      this.sincePress = this.sinceStanding = 99;
    }
    if (!a && this.v < -2) this.v = -2;
    this.v = Math.min(5, this.v + 0.25);
    const feet = this.y + 6;
    this.y += this.v;
    this.on = -1;
    this.sinceStanding++;
    [...FLOORS, [this.platform, 103, 30, 6]].forEach(([x, y, w, h], i) => {
      const top = y - h / 2;
      if (this.v > 0 && feet <= top && this.y + 6 > top && Math.abs(this.x - x) < (10 + w) / 2) {
        Object.assign(this, { y: top - 6, v: 0, on: i, sinceStanding: 0 });
      }
    });
    COINS.forEach(([x, y], i) => (this.coins[i] ||= this.overlaps([x, y, 8, 8])));
    if (this.overlaps(SPIKES) || this.y > 200) {
      this.lives--;
      this.home();
      this.over = this.lives === 0;
    } else if (this.overlaps(DOOR) && this.coins.every(Boolean)) this.won = true;
  }
}

const compare = {
  exact: ({ coins, lives, over, won }) => ({ coins: [...coins], lives, over, won }),
  close: ({ x, y, platform }) => ({ x, y, platform_x: platform }),
};
/** Checks a script in the model first, for a game that is 0 to 3 ticks ahead. */
function always(script, wanted, what) {
  for (let ahead = 0; ahead < 4; ahead++) {
    const m = new Model();
    for (let i = 0; i < ahead; i++) m.tick("none");
    const heights = [];
    for (const [n, input] of script) for (let i = 0; i < n; i++) {
      m.tick(input);
      heights.push(m.y);
    }
    must(wanted(m, heights), `${what}, ${ahead} ticks ahead`);
  }
}
const play = (g, script) => follow(g, new Model(), script, compare);

/** Finds what to hold to collect all coins and reach the door, for all four starts at once. */
let route;
function wayToWin() {
  if (route) return route;
  route = [];
  let now = [0, 1, 2, 3].map((ahead) => {
    const m = new Model();
    for (let i = 0; i < ahead; i++) m.tick("none");
    return m;
  });
  const goals = [...COINS.map((_, i) => (m) => m.coins[i]), (m) => m.won];
  for (const goal of goals) {
    let edge = [{ models: now, script: [] }];
    const seen = new Set();
    let found;
    for (let depth = 0; depth < 60 && !found; depth++) {
      const next = [];
      for (const { models, script } of edge) for (const input of ["right", "left", "none", "right+a", "left+a"]) {
        const after = models.map((m) => m.copy());
        for (const m of after) for (let i = 0; i < 8; i++) m.tick(input);
        if (after.some((m) => m.lives < 3)) continue;
        // All four must stand on the same thing, or all be in the air.
        if (new Set(after.map((m) => m.on)).size > 1) continue;
        const key = after.map((m) => [m.x >> 2, m.y >> 2, Math.round(m.v), m.held, m.platform >> 3, m.way]).join();
        if (seen.has(key)) continue;
        seen.add(key);
        const step = { models: after, script: [...script, [8, input]] };
        if (after.every(goal)) {
          found = step;
          break;
        }
        next.push(step);
      }
      if (found) break;
      edge = next;
    }
    must(found, `no way to goal ${goals.indexOf(goal) + 1}`);
    now = found.models;
    route.push(...found.script);
  }
  return route;
}

export const checks = {
  async "starts in place, with the platform moving"(g) {
    const first = await g.step(1);
    same([first.lives, first.over, first.won, first.coins], [3, false, false, Array(5).fill(false)], "lives, over, won and coins at the start");
    near(first.x, 20, 0.5, "x at the start");
    near(first.y, 154, 0.5, "y at the start");
    await play(g, [[150, "none"]]);
  },
  async "walks, and stops at the side of the screen"(g) {
    await play(g, [[20, "right"], [40, "left"], [10, "left+right"], [15, "right"]]);
  },
  async "jumps high with a long press and low with a short one"(g) {
    const s = [[10, "none"], [30, "a"], [30, "none"], [3, "a"], [40, "none"]];
    always(s, (m, y) => Math.min(...y.slice(0, 70)) < 110 && Math.min(...y.slice(75)) > 125, "the two jumps are not different");
    await play(g, s);
  },
  async "jumps once per press"(g) {
    const s = [[10, "none"], [120, "a"], [10, "none"]];
    always(s, (m, y) => y.slice(80).every((v) => v === 154), "the second jump");
    await play(g, s);
  },
  async "still jumps just after an edge, but not later"(g, restart) {
    // The left ground ends at x = 120. The player leaves it when x is 125.
    for (const [wait, jumps] of [[3, true], [12, false]]) {
      const s = [[53 + wait, "right"], [25, "right+a"]];
      always(s, (m, y) => (Math.min(...y) < 140) === jumps, `jumping ${wait} ticks after the edge`);
      await play(g, [...s, [20, "right"]]);
      g = await restart(1);
    }
  },
  async "jumps when a is pressed just before landing, but not earlier"(g, restart) {
    // A full jump takes 41 ticks.
    for (const [early, jumps] of [[3, true], [12, false]]) {
      const s = [[10, "none"], [25, "a"], [15 - early, "none"], [30, "a"], [30, "none"]];
      always(s, (m, y) => (Math.min(...y.slice(54)) < 140) === jumps, `pressing ${early} ticks before landing`);
      await play(g, s);
      g = await restart(1);
    }
  },
  async "loses lives in the gap and on the spikes, until the game is over"(g) {
    const fall = [[80, "right"], [30, "none"]];
    const spikes = [[53, "right"], [34, "right+a"], [30, "right"]];
    const s = [...fall, ...spikes];
    always([...s, [10, "none"]], (m) => m.lives === 1 && !m.over, "two lives lost");
    const after = [...s, [20, "none"], [80, "left"], [80, "none"], ...fall, [30, "none"]];
    always(after, (m) => m.over, "the game is not over");
    const again = [...after, [6, "a"], [20, "none"], [10, "right"]];
    always(again, (m) => !m.over && m.lives === 3, "no new game");
    await play(g, again);
  },
  async "is won with all coins at the door, and only then"(g, restart) {
    const direct = [[53, "right"], [34, "right+a"], [2, "right"], [4, "none"], [34, "right+a"], [40, "right"]];
    always(direct, (m) => m.lives === 3 && m.x === 315 && !m.won, "the direct way to the door");
    await play(g, direct);
    g = await restart(1);
    const s = wayToWin();
    always(s, (m) => m.won, "the way to win");
    await play(g, [...s, [40, "none"]]);
  },
  async "carries the player on the moving platform"(g) {
    const s = wayToWin();
    const m = new Model();
    const ride = [];
    for (const step of s) {
      ride.push(step);
      for (let i = 0; i < step[0]; i++) m.tick(step[1]);
      if (m.on === 6) break;
    }
    must(m.on === 6, "the way to win does not use the moving platform");
    await play(g, [...ride, [130, "none"]]);
  },
  async "does not jump again in the air"(g) {
    const s = [[10, "none"], [2, "a"], [1, "none"], [20, "a"], [20, "none"]];
    always(s, (m, y) => Math.min(...y) > 125, "a second jump");
    await play(g, s);
  },
  async "draws everything, with the lives, and removes collected coins"(g, restart) {
    await g.step(1);
    const look = await g.look();
    for (const [name, [x, y], size] of [
      ["the player", [20, 154], 8], ["the left ground", [60, 170], 16], ["the right ground", [255, 170], 16], ["a platform", [90, 123], 4], ["a platform", [275, 83], 4],
      ["a platform", [160, 48], 4], ["a platform", [40, 63], 4], ["the moving platform", [142, 103], 4], ["the spikes", [240, 157], 5], ["the door", [312, 150], 8],
      ...COINS.map((at, i) => [`coin ${i + 1}`, at, 6]),
    ]) assert(look(x, y, size, size) !== look(115, 80, size, size), `${name} should be drawn at ${x},${y}`);
    // Losing a life puts the player back, so only the lives and the moving platform look different.
    const still = async () => {
      const now = await g.look();
      return now(160, 49, 320, 98) + now(160, 144, 320, 72);
    };
    const before = await still();
    await g.step(60, "right");
    const s = await g.step(60);
    same([s.lives, Math.round(s.x)], [2, 20], "lives and x after falling into the gap");
    assert((await still()) !== before, "the number of lives should look different after it changed");
    // Collects coin 1 and moves on.
    g = await restart(1);
    const m = new Model();
    for (const [n, input] of wayToWin()) {
      for (let k = 0; k < n; k++) m.tick(input);
      await g.step(n, input);
      if (m.coins[0] && Math.abs(m.x - 90) > 20) break;
    }
    const gone = await g.picture(...COINS[0], 6, 6);
    assert(gone !== look(...COINS[0], 6, 6), "a collected coin should disappear");
    for (let i = 0; i < 1500 && !m.over; i++) {
      m.tick("right");
      await g.step(1, "right");
    }
    must(m.over, "the game did not end");
    await g.step(200, "right");
    const again = await g.press("a");
    same([again.lives, again.coins[0]], [3, false], "lives and coin 1 in a new game");
    assert((await g.picture(...COINS[0], 6, 6)) !== gone, "coin 1 should be drawn again in a new game");
  },
};
