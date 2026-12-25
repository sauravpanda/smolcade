import { tools } from "../../lib/score.mjs";
import { Steps, apart, byKind, chooser, must, endsWhileHeld } from "../../lib/twin.mjs";
const { assert, same } = tools;

export const shape = {
  steps: "number", score: "number", lives: "number", power: "number", bombs: "number", ship: ["number", "number"], shield: "boolean", safe: "number", guard: "number",
  enemies: "string", shots: "string", bullets: "string", drops: "string", over: "boolean", won: "boolean",
};

const COLS = 16, ROWS = 12;
const HEALTH = { D: 1, W: 2, G: 4, X: 36 }, POINTS = { D: 10, W: 20, G: 40, X: 200 };
const SQUADS = [
  [3, "D", [5, 5, 5, 5], "W"], [16, "D", [11, 10, 9, 8], "S"], [26, "W", [0, 0, 0], "W"], [44, "G", [4, 11], "B"], [58, "D", [2, 5, 8, 11, 14], "S"],
  [66, "W", [15, 15, 15, 15], "W"], [88, "G", [3, 8, 13], "B"], [100, "D", [1, 14, 1, 14, 1, 14], "S"], [112, "W", [0, 15, 0, 15], "B"],
];
const centre = (c, r) => [15 + 14 * c, 13 + 14 * r];
const inside = (c, r) => c >= 0 && c < COLS && r >= 0 && r < ROWS;

class Model {
  constructor() {
    this.seen = new Set();
    this.restart();
  }
  restart() {
    Object.assign(this, {
      steps: 0, score: 0, lives: 3, power: 1, bombs: 2, ship: [7, 10], shield: false, safe: 0, guard: 0, enemies: [], shots: [], bullets: [], drops: [],
      over: false, won: false, fired: false, bWas: false, extra: false, bossCame: false, bossGone: false, calls: [], lost: SQUADS.map(() => 0),
    });
  }
  copy() {
    const each = (list) => list.map((o) => ({ ...o }));
    return Object.assign(Object.create(Model.prototype), this, {
      seen: new Set(), ship: [...this.ship], lost: [...this.lost], calls: [...this.calls], shots: this.shots.map((s) => [...s]),
      enemies: each(this.enemies), bullets: each(this.bullets), drops: each(this.drops),
    });
  }
  add(kind, c, r, squad = -1) {
    this.enemies.push({ kind, c, r, squad, health: HEALTH[kind], age: 0, way: kind === "X" || c < 8 ? 1 : -1 });
  }
  covers(e, c, r) {
    return e.kind === "X" ? c >= e.c && c <= e.c + 2 && r >= e.r && r <= e.r + 1 : e.c === c && e.r === r;
  }
  destroy(e) {
    this.enemies.splice(this.enemies.indexOf(e), 1);
    this.score += POINTS[e.kind];
    if (e.kind === "X") {
      this.bossGone = true;
      if (this.enemies.length) this.seen.add("boss destroyed with helpers left");
    }
    if (e.squad < 0) return;
    const [first, , members, leaves] = SQUADS[e.squad];
    if (++this.lost[e.squad] < members.length) {
      const last = this.steps > first + 2 * members.length - 2 && !this.enemies.some((other) => other.squad === e.squad);
      if (last) this.seen.add("last of a squad with a gap destroyed");
      return;
    }
    this.drops.push({ kind: leaves, c: e.c, r: e.r, born: this.steps });
    this.seen.add(`squad ${e.squad + 1} destroyed`);
  }
  harm(e, n) {
    if (e.kind === "X" && this.guard > 0) return void this.seen.add("guarded");
    const before = e.health;
    e.health -= n;
    for (const edge of e.kind === "X" ? [24, 12] : []) {
      if (before <= edge || e.health > edge) continue;
      if (e.health < edge) this.seen.add("stopped at the edge of a phase");
      e.health = edge;
      this.guard = 8;
      if (this.bullets.length) this.seen.add("bullets gone with a phase");
      if (this.bullets.some((b) => b.born === this.steps)) this.seen.add("a bullet of the same step gone with a phase");
      this.bullets = [];
      this.calls = edge === 24 ? [["D", 2], ["D", 13]] : [["W", 0], ["W", 15]];
      this.seen.add(edge === 24 ? "phase 2" : "phase 3");
      return;
    }
    if (e.health <= 0) this.destroy(e);
  }
  /** Lets a shot hit the first enemy in its square. */
  hits([c, r]) {
    const here = this.enemies.filter((e) => this.covers(e, c, r));
    if (here.length > 1) this.seen.add("a shot meets two enemies");
    if (here.length) this.harm(here[0], 1);
    return here.length > 0;
  }
  shoot(c, r, way) {
    if (inside(c, r)) this.bullets.push({ c, r, way, born: this.steps });
  }
  act(e) {
    if (e.kind === "X" && this.guard > 0) return;
    e.age++;
    const sideways = (width) => {
      if (e.c + e.way < 0 || e.c + e.way + width > COLS) e.way *= -1;
      e.c += e.way;
    };
    const aim = (c) => Math.sign(this.ship[0] - c);
    if (e.kind === "D") e.r++;
    if (e.kind === "W") {
      if (e.age % 4 === 0) e.r++;
      else sideways(1);
      if (e.age % 6 === 0) this.shoot(e.c, e.r + 1, aim(e.c));
    }
    if (e.kind === "G") {
      if (e.age <= 3) e.r++;
      if (e.age >= 28) e.r--;
      if ([6, 12, 18, 24].includes(e.age)) this.shoot(e.c, e.r + 1, 0);
    }
    if (e.kind === "X") {
      const phase = e.health > 24 ? 1 : e.health > 12 ? 2 : 3;
      if (phase === 3 || e.age % 2 === 0) sideways(3);
      if (phase === 1 && e.age % 6 === 0) for (const i of [0, 1, 2]) this.shoot(e.c + i, 2, 0);
      if (phase === 2 && e.age % 4 === 0) for (const i of [0, 2]) this.shoot(e.c + i, 2, aim(e.c + i));
      if (phase === 3 && e.age % 5 === 0) for (const i of [0, 1, 2]) this.shoot(e.c + i, 2, i - 1);
    }
    if (e.r < 0 || e.r >= ROWS) {
      this.enemies.splice(this.enemies.indexOf(e), 1);
      this.seen.add(e.r < 0 ? "flew away at the top" : "flew away at the bottom");
    }
  }
  step(hold = "none") {
    const from = [...this.ship];
    const held = hold.split("+"), down = (b) => held.includes(b);
    const n = ++this.steps, old = (o) => o.born !== n;
    this.safe = Math.max(0, this.safe - 1);
    this.guard = Math.max(0, this.guard - 1);
    this.ship[0] = Math.min(15, Math.max(0, this.ship[0] + down("right") - down("left")));
    this.ship[1] = Math.min(11, Math.max(6, this.ship[1] + down("down") - down("up")));
    if (down("b") && !this.bWas && this.bombs > 0) {
      this.bombs--;
      this.seen.add(this.bullets.length ? "bomb clears bullets" : "bomb");
      this.bullets = [];
      for (const e of [...this.enemies]) this.harm(e, 3);
    }
    if (down("b") && this.bWas && this.bombs) this.seen.add("b still held");
    this.bWas = down("b");
    this.shots = this.shots.filter((shot) => {
      for (let i = 0; i < 2; i++) if (--shot[1] < 0 || this.hits(shot)) return false;
      return true;
    });
    this.fired = down("a") && !this.fired;
    if (this.fired) {
      const columns = [[0], [-1, 1], [-1, 0, 1]][this.power - 1].map((d) => this.ship[0] + d);
      if (columns.some((c) => !inside(c, 0))) this.seen.add("shot outside the field");
      this.shots.push(...columns.filter((c) => inside(c, 0)).map((c) => [c, this.ship[1]]));
      this.seen.add(`power ${this.power}`);
    }
    for (const e of [...this.enemies]) this.act(e);
    this.shots = this.shots.filter((shot) => {
      const hit = this.hits(shot);
      if (hit) this.seen.add("meeting");
      return !hit;
    });
    for (const b of this.bullets.filter(old)) {
      if (b.way === 0 && b.c === from[0] && b.c === this.ship[0] && b.r === this.ship[1] && b.r === from[1] - 1) this.seen.add("changed places with a bullet");
      b.r++;
      b.c += b.way;
    }
    this.bullets = this.bullets.filter((b) => inside(b.c, b.r));
    if (n % 2 === 0) for (const d of this.drops.filter(old)) d.r++;
    if (this.drops.some((d) => d.r >= ROWS)) this.seen.add("fell out of the field");
    this.drops = this.drops.filter((d) => d.r < ROWS);
    let toCome = false;
    SQUADS.forEach(([first, kind, columns], squad) => columns.forEach((c, i) => {
      if (n === first + 2 * i) this.add(kind, c, 0, squad);
      if (n < first + 2 * i) toCome = true;
    }));
    for (const [kind, c] of this.calls) this.add(kind, c, 0);
    this.calls = [];
    if (!toCome && !this.enemies.length && !this.bossCame) {
      this.bossCame = true;
      this.add("X", 6, 0);
    }
    const here = (o) => o.c === this.ship[0] && o.r === this.ship[1];
    this.drops = this.drops.filter((d) => {
      if (here(d) && !old(d)) this.seen.add("appeared on the ship");
      if (!here(d) || !old(d)) return true;
      const full = { W: this.power === 3, S: this.shield, B: this.bombs === 3 }[d.kind];
      this.seen.add(`took ${d.kind}${full ? " for points" : ""}`);
      if (full) this.score += 50;
      else if (d.kind === "W") this.power++;
      else if (d.kind === "S") this.shield = true;
      else this.bombs++;
      return false;
    });
    this.touch(here);
    if (this.score >= 300 && !this.extra) {
      this.extra = true;
      if (this.lives === 0) this.seen.add("saved by one more life");
      this.lives++;
      this.seen.add("one more life");
    }
    if (this.lives === 0) this.over = true;
    else if (this.bossGone) this.won = true;
  }
  touch(here) {
    const enemies = this.enemies.filter(here);
    if (!enemies.length && !this.bullets.some(here)) return;
    if (this.safe) return void this.seen.add("touched while safe");
    if (enemies.length) this.seen.add(enemies.some((e) => e.squad >= 0 && this.lost[e.squad] === SQUADS[e.squad][2].length - 1) ? "rammed the last of a squad" : "rammed");
    if (enemies.length + this.bullets.filter(here).length > 1) this.seen.add("hit by two things at once");
    this.bullets = this.bullets.filter((b) => !here(b));
    for (const e of enemies) this.destroy(e);
    if (this.shield) {
      this.shield = false;
      this.safe = 4;
      this.seen.add(this.bullets.length ? "shield used, with other bullets" : "shield used");
      return;
    }
    this.lives--;
    this.seen.add(this.power > 1 ? "lost power" : "lost a life");
    Object.assign(this, { bullets: [], power: 1, safe: 10, ship: [7, 10] });
  }
}

const list = (all) => all.map((o) => (Array.isArray(o) ? `${o[0]},${o[1]}` : `${o.c},${o.r}`)).join(" ");
const view = (m) => ({
  steps: m.steps, score: m.score, lives: m.lives, power: m.power, bombs: m.bombs, ship: m.ship, shield: m.shield, safe: m.safe, guard: m.guard,
  enemies: m.enemies.map((e) => `${e.kind}${e.c},${e.r}:${e.health}`).join(" "), shots: list(m.shots), bullets: list(m.bullets),
  drops: m.drops.map((d) => `${d.kind}${d.c},${d.r}`).join(" "), over: m.over, won: m.won,
});
/** Lets go of everything and presses `a`. The first step of the new game comes 8 ticks later, so there is no time to wait after the press. */
async function again(t) {
  t.done.push("letting go of everything");
  t.compare(await t.g.step(3));
  await t.act({ input: "a", change: (m) => m.restart() }, 3, 0);
}
async function begin(g) {
  const t = new Steps(g, new Model(), view, 8);
  await t.start();
  return t;
}
const reached = (t, ...what) => what.forEach((w) => must(t.model.seen.has(w), `never saw: ${w}`));
/** [steps, what is held], one after another. */
async function script(t, ...parts) {
  for (const [n, hold] of parts) await t.run(n, hold);
}

const WAYS = ["none", "left", "right", "up", "down", "left+up", "right+up", "left+down", "right+down"];
/** Looks ahead in the model for what to hold: `value` says how good a game is. */
function best(model, value, fire = "a") {
  let top;
  for (const first of WAYS) for (const second of ["none", "left", "right"]) {
    const m = model.copy();
    for (let i = 0; i < 9 && !m.over && !m.won; i++) m.step(both(i < 3 ? first : i < 6 ? second : "none", fire));
    const v = value(m);
    if (!top || v > top.v) top = { v, first };
  }
  return both(top.first, fire);
}
/** Two inputs held together, without "none". */
const both = (...inputs) => inputs.filter((i) => i && i !== "none").join("+") || "none";
const near = (m, things) => Math.min(30, ...things.map(([c, weight = 1]) => Math.abs(c - m.ship[0]) * weight));
const strong = (m) => (m.won ? 5000 : 0) + m.score + 400 * m.lives + 120 * m.power + 100 * m.shield + 50 * m.bombs
  - 5 * m.enemies.reduce((sum, e) => sum + e.health, 0) - 2 * near(m, m.drops.length ? m.drops.map((d) => [d.c]) : m.enemies.map((e) => [e.c + (e.kind === "X")])) - Math.abs(m.ship[1] - 9) - m.bullets.length;
/** Plays well until `enough` says so. */
async function play(t, enough = () => false, value = strong, fire = "a", n = 400) {
  for (let i = 0; i < n && !t.model.over && !t.model.won && !enough(t.model); i++) {
    // Bombs are for the moments in which they would take more from the boss than the phase allows.
    const boss = t.model.enemies.find((e) => e.kind === "X");
    const bomb = boss && !t.model.guard && [26, 25, 14, 13].includes(boss.health) ? "b" : "";
    await t.run(1, both(best(t.model, value, fire), bomb));
  }
}

/** Random play, with every choice kept for a few steps. The seeds were picked so that rare things happen. */
async function random(t, seed, n, ways = HOLDS) {
  const { pick, below } = chooser(seed);
  for (let i = 0; i < n;) {
    if (t.model.over || t.model.won) await again(t);
    const hold = pick(ways);
    for (let k = below(4) + 1; k > 0 && i < n && !t.model.over && !t.model.won; k--, i++) await t.run(1, hold);
  }
}
const HOLDS = [...WAYS, ...WAYS.slice(1)].map((w) => both(w, "a")).concat("left", "none", "up", "a+b", "left+b");

/** Firing all the time, with a digit from WAYS for every two steps. Found by a search for things that are 50 points because there is no room for them. */
const COLLECT = "4500032582483111625706073544262683161463148476575777618732686163333";

/** The same with a digit for every step. The boss and the last life go in the same step. */
const TOGETHER = "34011520033883513088424517504338080213733168678170451006228100006262214411113854710300361668004002621767662802225734717000821851655072232800024614162057171666473300000055330000000016330000011335501134842022222";

/** A new game with random play. `what` are the rare things that must happen in it. */
async function seeded(newGame, seed, n, ...what) {
  const t = await begin(await newGame(1));
  await random(t, seed, n);
  reached(t, ...what);
}

/** Every square of the field with nothing in it must look as it did at the start, and different things must look different. */
async function drawing(g, m, start) {
  const things = [
    ...m.enemies.filter((e) => e.kind !== "X").map((e) => [{ D: "a dart", W: "a weaver", G: "a gunner" }[e.kind], e.c, e.r]),
    ...m.shots.map(([c, r]) => ["a shot", c, r]), ...m.bullets.map((b) => ["a bullet", b.c, b.r]),
    ...m.drops.map((d) => [{ W: "a weapon", S: "a shield", B: "a bomb" }[d.kind], d.c, d.r]),
    [m.shield ? "the ship with a shield" : "the ship without a shield", ...m.ship],
  ];
  const boss = m.enemies.find((e) => e.kind === "X");
  const squares = Array.from({ length: COLS * ROWS }, (_, i) => [i % COLS, Math.floor(i / COLS)]);
  const at = ([c, r]) => things.filter((t) => t[1] === c && t[2] === r);
  const free = ([c, r]) => !boss || !m.covers(boss, c, r);
  const look = await g.look();
  const empty = squares.filter((s) => free(s) && !at(s).length && String(s) !== "7,10");
  for (const s of empty) assert(look(...centre(...s), 14, 14) === start(...centre(...s), 14, 14), `square ${s} should be empty after step ${m.steps}`);
  const kinds = byKind(squares, (s) => (free(s) && at(s).length === 1 ? at(s)[0][0] : undefined), (s) => centre(...s));
  if (empty.length) kinds["an empty square"] = [centre(...empty[0])];
  await apart({ look: () => look }, kinds, 14);
  return boss && !things.some((t) => m.covers(boss, t[1], t[2])) ? look(...centre(boss.c + 1, 0.5), 42, 28) : undefined;
}

export const checks = {
  async "steps every 8 ticks, and moves the ship in both directions at once, inside its rows"(g, newGame) {
    let t = await begin(g);
    const states = await g.trace(100);
    const at = states.flatMap((s, i) => (i && s.steps !== states[i - 1].steps ? [i] : []));
    assert(at.length >= 11 && at.slice(1).every((x, i) => Math.abs(x - at[i] - 8) <= 1), "there should be a step every 8 ticks");
    t = await begin(await newGame(1));
    await script(t, [2, "left+up"], [4, "up"], [2, "left+right+down"], [2, "up+down+right"], [6, "down+left"], [2, "left"], [17, "right"], [2, "right+up"]);
    must(t.model.lives === 3, "the ship was hit");
  },
  async "fires in every second step, and with more power more shots"(g, newGame) {
    const t = await begin(g);
    await script(t, [5, "a"], [2, "none"], [1, "a"], [1, "none"], [2, "a"]);
    await seeded(newGame, 1093, 30, "took W", "power 2", "squad 1 destroyed");
    await seeded(newGame, 18606, 24, "shot outside the field");
  },
  async "moves every kind of enemy along its path, and lets them shoot"(g) {
    const t = await begin(g);
    await play(t, (m) => m.seen.has("flew away at the top"), (m) => m.lives * 100 - Math.abs(m.ship[0] - 7), "");
    reached(t, "flew away at the top", "flew away at the bottom");
  },
  async "leaves something behind only when a whole squad was destroyed"(g, newGame) {
    const t = await begin(g);
    await random(t, 2916, 24);
    reached(t, "last of a squad with a gap destroyed");
    await seeded(newGame, 149, 20, "appeared on the ship");
    await seeded(newGame, 500, 20, "rammed the last of a squad");
    await seeded(newGame, 11291, 24, "fell out of the field");
  },
  async "loses a life, power and all bullets when hit, and is safe for a while"(g, newGame) {
    const t = await begin(g);
    await random(t, 120, 30);
    reached(t, "touched while safe");
    await seeded(newGame, 4610, 40, "lost power");
    await seeded(newGame, 416, 44, "hit by two things at once");
  },
  async "loses only the shield when it has one"(g) {
    const t = await begin(g);
    await random(t, 1464, 45);
    reached(t, "took S", "shield used, with other bullets");
  },
  async "uses one bomb for each press of b"(g, newGame) {
    const t = await begin(g);
    await script(t, [6, "b"], [1, "none"], [2, "b"]);
    await seeded(newGame, 86, 36, "bomb clears bullets");
    await seeded(newGame, 14368, 48, "b still held");
    // Both buttons are down in the last step of a game and in the first step of the next one.
    const last = await begin(await newGame(1));
    await random(last, 1315, 45);
    const ends = () => {
      const m = last.model.copy();
      m.step("a+b");
      return m.over;
    };
    for (let i = 0; i < 100 && !ends(); i++) await last.run(1, last.model.bombs && !last.model.bWas ? "b" : "none");
    await last.run(1, "a+b");
    must(last.model.over && last.model.fired && last.model.bWas, "the game did not end while firing");
    await again(last);
    await last.run(3, "a+b");
  },
  async "gives one more life for 300 points, even when none is left"(g) {
    const t = await begin(g);
    await random(t, 18715, 108);
    reached(t, "saved by one more life");
  },
  async "is won when the boss is destroyed after three phases, and a starts again"(g) {
    const t = await begin(g);
    await play(t);
    must(t.model.won, `the bot did not win: step ${t.model.steps}`);
    reached(t, "phase 2", "phase 3", "guarded", "stopped at the edge of a phase", "bullets gone with a phase", "boss destroyed with helpers left", "power 3");
    const s = await g.step(30, "right+b");
    same([s.steps, s.ship, s.bombs, s.won, s.over], [t.model.steps, t.model.ship, t.model.bombs, true, false], "steps, ship, bombs, won and over after the end");
    await again(t);
    t.model.seen.clear();
    await random(t, 3710, 76);
    reached(t, "one more life");
  },
  async "is over when the boss and the last life go together, and leaves nothing for the next game"(g) {
    const t = await begin(g);
    const everything = [160, 90, 320, 180];
    const start = (await g.look())(...everything);
    for (const digit of TOGETHER) await t.run(1, both(WAYS[digit], "a"));
    must(t.model.over && t.model.bossGone, "the boss and the last life did not go together");
    reached(t, "a bullet of the same step gone with a phase");
    await again(t);
    assert((await g.look())(...everything) === start, "a new game should look like the first one at its start");
    await t.run(3, "a");
  },
  async "shows the score, the lives and the number of bombs"(g) {
    const t = await begin(g);
    const text = [280, 90, 80, 180];
    const values = () => [t.model.score, t.model.lives, t.model.bombs];
    let before = values(), look = await g.picture(...text);
    const changed = async (i, name) => {
      const now = values();
      must(now.every((v, k) => (v !== before[k]) === (k === i)), `not only ${name} changed: ${before} and ${now}`);
      const seen = await g.picture(...text);
      assert(seen !== look, `${name} should be shown from x = 240 on, and look different after it changed`);
      [before, look] = [now, seen];
    };
    await t.run(1, "b");
    await changed(2, "the number of bombs");
    await t.run(2, "left");
    for (let i = 0; i < 20 && !t.model.score; i++) await t.run(1, "a");
    await changed(0, "the score");
    await t.run(2, "right");
    for (let i = 0; i < 80 && t.model.lives === 3; i++) {
      const next = t.model.copy();
      next.step();
      if (next.lives < 3) [before, look] = [values(), await g.picture(...text)];
      await t.run(1);
    }
    await changed(1, "the number of lives");
  },
  async "stays over if a was already down when the game ended"(g) {
    const t = await begin(g);
    await random(t, 2040, 30); // two lives are gone soon
    await endsWhileHeld(t, "a", 8);
    must(t.model.over, "the game was not lost");
    await again(t);
    await t.run(5, "b");
  },
  async "follows every rule in long random games"(g) {
    const t = await begin(g);
    await random(t, 4, 250);
  },
  async "draws everything, and removes what is gone"(g) {
    const t = await begin(g);
    const start = await g.look();
    const seen = new Set(), bosses = {};
    for (let pictures = 0; !t.model.over && !t.model.won && !(bosses.true && bosses.false);) {
      const m = t.model;
      // A picture whenever there are things that were not looked at yet, or when the last ones of a kind are gone.
      const now = [...m.enemies.map((e) => (e.kind === "X" ? `boss ${m.guard > 0}` : e.kind)), m.shots.length && "shot", m.bullets.length && "bullet", ...m.drops.map((d) => `left ${d.kind}`), `ship ${m.shield}`].filter(Boolean);
      const fresh = now.filter((k) => !seen.has(k));
      if (fresh.length && m.steps > 8 && pictures < 12) {
        pictures++;
        fresh.forEach((k) => seen.add(k));
        const boss = await drawing(g, m, start);
        if (boss) bosses[m.guard > 0] = boss;
      }
      const digit = COLLECT[Math.floor(m.steps / 2)];
      if (digit) await t.run(1, both(WAYS[digit], "a"));
      else await play(t, undefined, undefined, undefined, 1);
    }
    must(["D", "W", "G", "shot", "bullet", "left W", "left S", "left B", "ship true", "ship false"].every((k) => seen.has(k)), `not everything was drawn: ${[...seen]}`);
    must(!t.model.won && bosses.true && bosses.false, "the boss was not seen in both ways");
    assert(bosses.true !== bosses.false, "the boss should look different while guard is above 0");
    reached(t, "took W for points", "took S for points", "took B for points");
  },
};
