import { tools } from "../../lib/score.mjs";
import { Twin, apart, byKind, chooser, must, endsWhileHeld } from "../../lib/twin.mjs";
const { assert, same } = tools;

export const shape = {
  steps: "number", score: "number", lives: "number", wave: "number", ship: "number", position: ["number", "number"],
  invaders: Array(3).fill("string"), shields: Array(4).fill("number"), shots: "string", bombs: "string", over: "boolean", won: "boolean",
};

const SHIELDS = [3, 7, 12, 16];
const centre = (c, r) => [27 + 14 * c, 18 + 14 * r];

class Model {
  constructor() {
    this.seen = new Set();
    this.restart();
  }
  restart() {
    Object.assign(this, { steps: 0, score: 0, lives: 3, wave: 1, ship: 9, shields: [3, 3, 3, 3], fired: -9, over: false, won: false });
    this.formation(0);
  }
  formation(row) {
    Object.assign(this, { position: [1, row], way: 1, alive: [0, 1, 2].map(() => Array(5).fill(true)), shots: [], bombs: [] });
  }
  copy() {
    return Object.assign(Object.create(Model.prototype), this, {
      seen: new Set(), alive: this.alive.map((l) => [...l]), shields: [...this.shields], shots: this.shots.map((s) => [...s]), bombs: this.bombs.map((b) => [...b]),
    });
  }
  /** Column, row, line and place of every invader that is left. */
  left() {
    return this.alive.flatMap((line, l) => line.flatMap((a, p) => (a ? [[this.position[0] + 2 * p, this.position[1] + l, l, p]] : [])));
  }
  destroy([, , l, p]) {
    this.alive[l][p] = false;
    this.score += 30 - 10 * l;
  }
  invaderAt([c, r]) {
    return this.left().find((i) => i[0] === c && i[1] === r);
  }
  shieldAt([c, r]) {
    const i = r === 9 ? SHIELDS.indexOf(c) : -1;
    return i >= 0 && this.shields[i] > 0 ? i : -1;
  }
  step(hold) {
    if (this.over || this.won) return;
    this.steps++;
    const held = hold.split("+");
    const dx = held.includes("right") - held.includes("left");
    this.ship = Math.min(19, Math.max(0, this.ship + dx));
    this.shots = this.shots.filter((shot) => {
      for (let i = 0; i < 2; i++) {
        shot[1]--;
        if (shot[1] < 0) return false;
        const invader = this.invaderAt(shot), shield = this.shieldAt(shot);
        if (invader) this.destroy(invader);
        if (shield >= 0) this.shields[shield]--;
        if (invader || shield >= 0) return false;
      }
      return true;
    });
    if (held.includes("a") && this.shots.length < 2 && this.steps - this.fired > 1) {
      this.shots.push([this.ship, 10]);
      this.fired = this.steps;
    } else if (held.includes("a") && this.shots.length === 2 && this.steps - this.fired > 1) this.seen.add("two shots already");
    const n = this.left().length;
    if (n && this.steps % (n > 10 ? 4 : n > 5 ? 3 : 2) === 0) {
      if (this.left().some(([c]) => c + this.way < 0 || c + this.way > 19)) {
        this.position = [this.position[0], this.position[1] + 1];
        this.way *= -1;
        this.seen.add("turned");
        if (this.alive.some((l) => l[0]) === false || this.alive.some((l) => l[4]) === false) this.seen.add("turned with a gap at the side");
      } else this.position = [this.position[0] + this.way, this.position[1]];
      this.shots = this.shots.filter((shot) => {
        const invader = this.invaderAt(shot);
        if (invader) {
          this.destroy(invader);
          this.seen.add("marched into a shot");
        }
        return !invader;
      });
      for (const i of this.left()) {
        const shield = this.shieldAt(i);
        if (shield >= 0) this.shields[shield] = 0;
      }
    }
    let hit = false;
    this.bombs = this.bombs.filter((bomb) => {
      bomb[1]++;
      const shield = this.shieldAt(bomb);
      if (shield >= 0) {
        this.shields[shield]--;
        this.seen.add("bomb hits a shield");
      }
      if (bomb[0] === this.ship && bomb[1] === 11) hit = true;
      return shield < 0 && bomb[1] <= 11;
    });
    if (this.steps % 6 === 0 && this.left().length) {
      let p = (this.steps / 6) % 5;
      while (!this.alive.some((l) => l[p])) {
        p = (p + 1) % 5;
        this.seen.add("turn passed on");
      }
      const [c, r] = this.left().filter((i) => i[3] === p).at(-1);
      this.bombs.push([c, r + 1]);
    }
    if (hit) {
      if (this.steps % 6 === 0) this.seen.add("hit in the step of a drop");
      this.lives--;
      this.shots = [];
      this.bombs = [];
    }
    if (this.lives === 0 || this.left().some(([, r]) => r >= 10)) {
      this.over = true;
      if (this.lives) this.seen.add("landed");
    } else if (!this.left().length) {
      if (this.wave === 2) this.won = true;
      else {
        this.wave = 2;
        this.formation(2);
      }
    }
  }
}

const list = (all) => all.map(([c, r]) => `${c},${r}`).join(" ");
const view = (m) => ({
  steps: m.steps, score: m.score, lives: m.lives, wave: m.wave, ship: m.ship, ...(!m.won && { position: m.position }),
  invaders: m.alive.map((line) => line.map((a) => (a ? "x" : ".")).join("")), shields: m.shields, shots: list(m.shots), bombs: list(m.bombs), over: m.over, won: m.won,
});
const twin = (g) => new Twin(g, new Model(), view);
const restart = { input: "b", change: (m) => (m.over || m.won) && m.restart() };
const steps = async (t, n, hold = "none") => {
  for (let i = 0; i < n && !t.model.over && !t.model.won; i++) await t.step({ hold, every: 10 });
};

/** Looks ahead in the model for what to hold: stay alive, then score. */
function best(model) {
  const ways = ["a", "left+a", "right+a"];
  let top;
  for (const first of ways) for (const second of ways) for (const n of [1, 3, 6]) {
    const m = model.copy();
    m.step(first);
    for (let i = 0; i < n; i++) m.step(second);
    for (let i = 0; i < 8; i++) m.step("none");
    const near = Math.min(20, ...m.left().map(([c]) => Math.abs(c + m.way * 2 - m.ship)));
    const value = (m.won ? 10000 : 0) + (m.wave - model.wave) * 500 + m.score - model.score + (m.lives - model.lives) * 1000 - (m.over ? 5000 : 0) - near - n * 0.1;
    if (!top || value > top.value) top = { value, first };
  }
  return top.first;
}

export const checks = {
  async "starts with the full formation, and steps every 10 ticks"(g) {
    const t = twin(g);
    await t.start();
    const states = await g.trace(100);
    const at = states.flatMap((s, i) => (i && s.steps !== states[i - 1].steps ? [i] : []));
    assert(at.length >= 9 && at.slice(1).every((x, i) => Math.abs(x - at[i] - 10) <= 1), "there should be a step every 10 ticks");
  },
  async "moves the ship while a button is held, inside the field"(g) {
    const t = twin(g);
    await t.start();
    await steps(t, 11, "left");
    await steps(t, 3, "left+right");
    await steps(t, 21, "right");
  },
  async "fires up to two shots, and destroys invaders"(g) {
    const t = twin(g);
    await t.start();
    await steps(t, 5, "left");
    await steps(t, 30, "a");
    must(t.model.score > 0 && t.model.seen.has("two shots already"), "no invader was destroyed");
  },
  async "marches, turns and drops bombs, until it lands or no lives are left"(g) {
    const t = twin(g);
    await t.start();
    await steps(t, 12, "left");
    await steps(t, 400);
    must(t.model.over && t.model.seen.has("turned") && t.model.seen.has("bomb hits a shield"), "the game did not end");
    const s = await g.step(30, "a");
    same([s.steps, s.over, s.shots], [t.model.steps, true, view(t.model).shots], "steps, over and shots after the end");
    await t.act(restart, 3, 2);
    await steps(t, 8, "a");
  },
  async "is over when the invaders land"(g) {
    const t = twin(g);
    await t.start();
    // Stays out of the way of the bombs.
    while (!t.model.over) {
      const safe = ["none", "left", "right"].find((hold) => {
        const m = t.model.copy();
        for (let i = 0; i < 3; i++) m.step(i ? "none" : hold);
        return m.lives === t.model.lives;
      });
      await steps(t, 1, safe);
    }
    must(t.model.seen.has("landed"), "the invaders did not land");
  },
  async "is won after two waves"(g) {
    const t = twin(g);
    await t.start();
    for (let i = 0; i < 500 && !t.model.won && !t.model.over; i++) await steps(t, 1, best(t.model));
    must(t.model.won, `the bot did not win: wave ${t.model.wave}, ${t.model.left().length} left`);
    must(t.model.seen.has("turn passed on"), "every line always had an invader");
    must(t.model.seen.has("turned with a gap at the side"), "never turned with a gap at the side");
    await g.step(30);
    await t.act(restart, 3, 2);
    await steps(t, 5, "right+a");
  },
  async "follows every rule in long random games"(g) {
    const t = twin(g);
    await t.start();
    const { pick } = chooser(9);
    let hold = "none";
    for (let i = 0; i < 500; i++) {
      if (t.model.over || t.model.won) await t.act(restart, 3, 2);
      if (i % 3 === 0) hold = pick(["none", "left", "right", "a", "left+a", "right+a", "left+a", "right+a"]);
      await steps(t, 1, hold);
    }
    must(t.model.seen.has("marched into a shot"), "no invader marched into a shot");
  },
  async "removes the bomb that is dropped in the step of a hit"(g) {
    const t = twin(g);
    await t.start();
    for (const [n, hold] of [[6, "left+a"], [6, "right+a"], [6, "a"], [12, "right+a"], [6, "right"], [6, "left+a"], [12, "a"], [6, "left+a"], [6, "left"]]) await steps(t, n, hold);
    must(t.model.seen.has("hit in the step of a drop"), "no such hit");
    await steps(t, 3);
  },
  async "stays over if b was already down when the game ended"(g) {
    const t = twin(g);
    await t.start();
    await endsWhileHeld(t, "b", 10);
    await t.act(restart, 3, 2);
    await steps(t, 2);
  },
  async "draws everything"(g) {
    const t = twin(g);
    await t.start();
    const check = () => {
      const m = t.model;
      const flying = [...m.shots, ...m.bombs].map(String);
      const invaders = m.left().map(([c, r]) => `${c},${r}`);
      const named = (s) => {
        const here = [
          invaders.includes(String(s)) && "an invader", m.shots.some((x) => String(x) === String(s)) && "a shot", m.bombs.some((x) => String(x) === String(s)) && "a bomb",
          m.shieldAt(s) >= 0 && "a shield", s[0] === m.ship && s[1] === 11 && "the ship",
        ].filter(Boolean);
        if (here.length) return here.length === 1 ? here[0] : undefined;
        // The texts may be anywhere, so only squares inside the formation count as empty.
        const [c, r] = [s[0] - m.position[0], s[1] - m.position[1]];
        return c >= 0 && c < 9 && r >= 0 && r < 3 && !flying.includes(String(s)) ? "an empty square" : undefined;
      };
      const squares = Array.from({ length: 240 }, (_, i) => [i % 20, Math.floor(i / 20)]);
      return apart(g, byKind(squares, named, ([c, r]) => centre(c, r)), 12);
    };
    const shield = [...centre(SHIELDS[1], 9), 12, 12];
    const look = await g.picture(...shield);
    await steps(t, 7, "a");
    must(t.model.shots.length && t.model.bombs.length, "nothing is flying");
    await check();
    await steps(t, 5, "left+a");
    await steps(t, 40, "a");
    must(t.model.score > 0 && !t.model.over, "no invader was destroyed");
    await check();
    // Under the second shield, shooting until it has no strength left.
    while (t.model.ship !== SHIELDS[1] && !t.model.over) await steps(t, 1, t.model.ship < SHIELDS[1] ? "right" : "left");
    const busy = () => [...t.model.shots, ...t.model.bombs].some(([c, r]) => c === SHIELDS[1] && r === 9);
    for (let i = 0; i < 60 && (t.model.shields[1] || busy()); i++) await steps(t, 1, "a");
    must(!t.model.shields[1] && !busy() && !t.model.over, "the shield has strength left");
    assert((await g.picture(...shield)) !== look, "a shield without strength should disappear");
  },
};
