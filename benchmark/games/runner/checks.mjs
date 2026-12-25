import { tools } from "../../lib/score.mjs";
import { Steps, apart, chooser, must, endsWhileHeld } from "../../lib/twin.mjs";
const { assert } = tools;

export const shape = {
  steps: "number", distance: "number", height: "number", rise: "number", ducking: "boolean", lives: "number", coins: "number", streak: "number",
  score: "number", magnet: "number", shield: "boolean", safe: "number", things: "string", gaps: "string", over: "boolean", won: "boolean",
};

const EVERY = 6;
const GOAL = 300;
/** Length, gap columns and things of every piece. */
const PIECES = [
  [8, [], [["o", 2, 0], ["o", 3, 0], ["o", 4, 0], ["o", 5, 0]]],
  [11, [4, 5, 6], [["o", 4, 3], ["o", 5, 3], ["o", 6, 3]]],
  [11, [], [["c", 4, 0], ["c", 8, 0], ["o", 8, 1]]],
  [10, [], [["b", 4, 1], ["o", 4, 0], ["b", 5, 1], ["o", 5, 0]]],
  [12, [], [["c", 5, 0], ["c", 5, 1], ["o", 5, 2], ["o", 6, 2]]],
  [13, [], [["m", 3, 0], ["o", 6, 4], ["o", 7, 5], ["o", 8, 4], ["o", 9, 0]]],
  [13, [5, 6, 7, 8], [["s", 6, 4], ["o", 10, 0]]],
  [14, [], [["f", 9, 1], ["o", 4, 1], ["f", 13, 0], ["o", 11, 3]]],
];

class Model {
  constructor() {
    this.seen = new Set();
    this.restart();
  }
  restart() {
    Object.assign(this, {
      steps: 0, distance: 0, height: 0, rise: 0, second: true, ducking: false, wasUp: false, lives: 3, coins: 0, streak: 0, score: 0,
      magnet: 0, shield: false, safe: 0, things: [], gaps: [], number: 55, end: 10, givenBy: "", over: false, won: false,
    });
    this.build();
  }
  copy() {
    return Object.assign(Object.create(Model.prototype), this, { seen: new Set(this.seen), things: this.things.map((t) => [...t]), gaps: [...this.gaps] });
  }
  build() {
    while (this.end <= this.distance + 16) {
      this.number = (this.number * 13 + 7) % 64;
      const [length, gaps, things] = PIECES[Math.floor(this.number / 8)];
      this.gaps.push(...gaps.map((c) => this.end + c));
      this.things.push(...things.map(([kind, c, h]) => [kind, this.end + c, h]));
      this.end += length;
    }
  }
  get stands() {
    if (this.rise > 0) return false;
    if (this.height === 0) return !this.gaps.includes(this.distance);
    return this.things.some(([k, c, h]) => k === "c" && c === this.distance && h === this.height - 1);
  }
  touches([, c, h]) {
    return c === this.distance && (h === this.height || (!this.ducking && h === this.height + 1));
  }
  remove(thing) {
    this.things.splice(this.things.indexOf(thing), 1);
  }
  coin(thing) {
    this.remove(thing);
    this.coins++;
    this.streak++;
    this.score += this.streak > 10 ? 3 : this.streak > 5 ? 2 : 1;
    if (this.streak > 10) this.seen.add("long streak");
    if (this.coins % 15 === 0) {
      if (this.lives === 1 || this.lives === 2) {
        this.lives++;
        this.seen.add("extra life");
      } else this.seen.add(this.lives ? "no extra life" : "no life after the last one");
    }
  }
  hit(what) {
    if (this.safe > 0) return void this.seen.add(`safe from a ${what}`);
    if (this.shield) {
      this.shield = false;
      this.seen.add("shield used");
    } else {
      this.lives = Math.max(0, this.lives - 1);
      this.streak = 0;
      this.seen.add(`hit by a ${what}`);
    }
    this.safe = 6;
  }
  /** Returns true if a bird was jumped on. */
  meet(down = false) {
    let bounced = false;
    for (const thing of this.things.filter((t) => this.touches(t))) {
      const [kind] = thing;
      if (kind === "o") this.coin(thing);
      if (kind === "m") {
        this.remove(thing);
        this.magnet = 12;
        this.seen.add("magnet");
      }
      if (kind === "s") {
        this.remove(thing);
        this.shield = true;
        this.seen.add("shield");
      }
      if (kind === "c") {
        this.remove(thing);
        if (this.ducking) {
          this.score += 5;
          this.seen.add("crate broken");
          if (this.height > 0) this.seen.add("crate broken in the air");
        } else this.hit("crate");
      }
      if (kind === "b") this.hit("bar");
      if (kind === "f") {
        if (down) {
          this.remove(thing);
          this.score += 10;
          bounced = true;
          this.seen.add("bird jumped on");
        } else {
          if (this.safe === 0) this.remove(thing);
          this.hit("bird");
        }
      }
    }
    return bounced;
  }
  step(hold) {
    if (this.over || this.won) return;
    this.steps++;
    const held = hold.split("+");
    const up = held.includes("up"), fresh = up && !this.wasUp;
    this.wasUp = up;
    // 1. buttons
    this.ducking = held.includes("down");
    if (this.ducking) {
      if (fresh) this.seen.add("up lost while ducking");
      if (!this.stands) {
        this.rise = -2;
        this.seen.add("fast fall");
      }
    } else if (fresh) {
      if (this.stands) this.rise = 2;
      else if (this.second) {
        const before = this.rise;
        this.rise = 2;
        this.second = false;
        if (this.givenBy && before < 2) this.seen.add(`second jump after a ${this.givenBy}`);
        if (this.seen.has("second jump")) this.seen.add("second jump again");
        this.seen.add("second jump");
      } else this.seen.add("no third jump");
    }
    // 2. running
    const pace = this.distance < 80 ? 1 : this.distance < 180 ? (this.steps % 2 ? 1 : 2) : 2;
    for (let i = 0; i < pace; i++) {
      this.distance++;
      this.meet();
    }
    // 3. height
    let settled = false;
    if (this.rise > 0) {
      for (let i = 0; i < this.rise; i++) {
        if (this.height === 6) {
          this.seen.add("ceiling");
          break;
        }
        this.height++;
        this.meet();
      }
    } else {
      for (let i = 0; i > this.rise && !settled && !this.stands; i--) {
        this.height--;
        if (this.height < 0) {
          this.lives = Math.max(0, this.lives - 1);
          this.seen.add("fell");
          if (this.shield) this.seen.add("fell with a shield");
          if (this.safe) this.seen.add("fell while safe");
          if (!this.second) this.givenBy = "fall";
          Object.assign(this, { height: 4, rise: 0, second: true, streak: 0, safe: 6 });
          settled = true;
        } else if (this.meet(true)) {
          if (!this.second) this.givenBy = "bounce";
          this.rise = 2;
          this.second = true;
          settled = true;
        }
      }
    }
    if (!settled) {
      if (this.stands) {
        if (this.height > 0) this.seen.add("on a crate");
        this.rise = 0;
        this.second = true;
        this.givenBy = "";
      } else this.rise = Math.max(-2, this.rise - 1);
    }
    // 4. birds
    if (this.steps % 2 === 0) {
      for (const bird of this.things.filter(([k]) => k === "f")) {
        bird[1]--;
        if (this.touches(bird)) {
          if (this.safe === 0) {
            this.remove(bird);
            this.seen.add("bird flew in");
          }
          this.hit("bird");
        }
      }
    }
    // 5. magnet
    if (this.magnet > 0) {
      for (const thing of this.things.filter(([k, c]) => k === "o" && c >= this.distance && c <= this.distance + 3)) {
        this.coin(thing);
        this.seen.add("pulled");
      }
      this.magnet--;
    }
    // 6. safe time
    if (this.safe > 0) this.safe--;
    // 7. track
    if (this.things.some(([k, c]) => k === "o" && c < this.distance - 3)) {
      if (this.streak) this.seen.add("streak lost by a missed coin");
      this.streak = 0;
    }
    this.things = this.things.filter(([, c]) => c >= this.distance - 3);
    this.gaps = this.gaps.filter((c) => c >= this.distance - 3);
    this.build();
    // 8. the end
    if (this.lives === 0) this.over = true;
    else if (this.distance >= GOAL) {
      this.won = true;
      this.score += 50 * this.lives;
    }
  }
}

const view = (m) => ({
  steps: m.steps, distance: m.distance, height: m.height, rise: m.rise, ducking: m.ducking, lives: m.lives, coins: m.coins, streak: m.streak, score: m.score,
  magnet: m.magnet, shield: m.shield, safe: m.safe, things: m.things.map(([k, c, h]) => `${k}${c},${h}`).join(" "), gaps: m.gaps.join(" "), over: m.over, won: m.won,
});
const twin = (g) => new Steps(g, new Model(), view, EVERY);

/** Starts a new game with `a` and plays its first step. */
async function again(t, hold = "none") {
  must(t.model.over || t.model.won, "the game goes on");
  t.model.restart();
  t.done.push("a");
  await t.g.step(3, "a");
  t.compare(await t.g.step(1));
  t.model.step(hold);
  t.done.push("step 1");
  let s;
  for (let i = 0; i < EVERY && !s?.steps; i++) s = await t.g.step(1, hold);
  t.compare(s);
}

/** Looks for a way to play from here until `done(model)`, as a list of what to hold. */
export function plan(model, done, { seed = 1, tries = 4000, most = 100, holds = ["none", "none", "up", "up", "down"] } = {}) {
  const { pick, below } = chooser(seed);
  for (let i = 0; i < tries; i++) {
    const m = model.copy();
    m.seen = new Set();
    const way = [];
    while (way.length < most && !m.over && !m.won) {
      const hold = pick(holds);
      for (let n = 1 + below(3); n > 0 && !m.over && !m.won; n--) {
        m.step(hold);
        way.push(hold);
        if (done(m)) return way;
      }
    }
  }
  must(false, "found no way to play this");
}
async function reach(t, done, options) {
  for (const hold of plan(t.model, done, options)) await t.step({ hold });
}

/** Plays a stored way: n for nothing, u for `up`, d for `down`, one letter for each step. It must make `event` happen. */
const HOLDS = { n: "none", u: "up", d: "down" };
async function follow(t, way, event) {
  for (const letter of way) await t.step({ hold: HOLDS[letter] });
  must(t.model.seen.has(event), `the stored way does not show: ${event}`);
}

/** What to hold next: the best of some random futures. */
export function best(model, chance) {
  let top;
  for (let i = 0; i < 60; i++) {
    const m = model.copy();
    let first, hold;
    for (let n = 0; n < 14 && !m.over && !m.won; n++) {
      if (!hold || chance.below(2)) hold = chance.pick(["none", "none", "up", "down"]);
      first ??= hold;
      m.step(hold);
    }
    const value = m.lives * 100 + m.score + (m.shield ? 30 : 0) - (m.over ? 1000 : 0);
    if (!top || value > top.value) top = { value, first };
  }
  return top.first;
}
async function play(t, done = () => false) {
  const chance = chooser(3);
  while (!t.model.won && !t.model.over && !done(t.model)) await t.step({ hold: best(t.model, chance) });
}

export { Model, view };

export const checks = {
  async "starts with the first pieces, and steps every 6 ticks"(g) {
    const t = twin(g);
    await t.start();
    const states = await g.trace(60);
    const at = states.flatMap((s, i) => (i && s.steps !== states[i - 1].steps ? [i] : []));
    assert(at.length >= 9 && at.slice(1).every((x, i) => Math.abs(x - at[i] - EVERY) <= 1), "there should be a step every 6 ticks");
  },
  async "jumps, once more in the air, and never above the limit"(g) {
    const t = twin(g);
    await t.start();
    await t.run(3, "up");
    await t.run(4);
    await t.run(1, "up");
    await t.run(1);
    await reach(t, (m) => m.seen.has("ceiling"));
    await reach(t, (m) => m.seen.has("no third jump"));
    await reach(t, (m) => m.seen.has("second jump again") && !m.over);
    await t.run(2);
  },
  async "ducks, falls fast, and loses a jump while ducking"(g) {
    const t = twin(g);
    await t.start();
    await t.run(1, "down");
    await t.run(2, "down+up");
    await t.run(1, "up");
    await t.run(1);
    await t.run(2, "up");
    await t.run(1, "down");
    await t.run(3);
    must(["fast fall", "up lost while ducking"].every((s) => t.model.seen.has(s)), "not everything happened");
  },
  async "crates break, hurt and can be stood on"(g) {
    const t = twin(g);
    await t.start();
    await reach(t, (m) => m.seen.has("hit by a crate") && m.seen.has("safe from a crate"));
    await t.run(2);
    await reach(t, (m) => m.seen.has("crate broken") && m.seen.has("on a crate") && !m.over, { tries: 20000 });
    await t.run(2);
  },
  async "bars hurt, a shield helps once, and hits leave a safe time"(g) {
    const t = twin(g);
    await t.start();
    await reach(t, (m) => m.seen.has("shield used") && m.lives === 3);
    await t.run(4);
    await play(t, (m) => m.distance >= 80);
    await reach(t, (m) => m.seen.has("hit by a bar") && m.seen.has("safe from a bar") && !m.over);
    await t.run(4);
  },
  async "falls into gaps, with a shield and while safe"(g, fresh) {
    const t = twin(g);
    await t.start();
    await reach(t, (m) => m.seen.has("fell with a shield") && m.lives === 2);
    await t.run(4);
    const next = twin(await fresh(1));
    await next.start();
    await reach(next, (m) => m.seen.has("fell while safe") && !m.over);
    await next.run(3);
    const last = twin(await fresh(1));
    await last.start();
    await follow(last, "n".repeat(21) + "unudnnu", "second jump after a fall");
    await last.run(3);
  },
  async "birds fly, hurt and can be jumped on"(g) {
    const t = twin(g);
    await t.start();
    await follow(t, "n".repeat(38) + "unudnnu", "second jump after a bounce");
    await t.run(2);
    await reach(t, (m) => m.seen.has("bird flew in") && !m.over, { tries: 20000 });
    await t.run(1);
  },
  async "coins make a streak, and a magnet pulls them"(g) {
    const t = twin(g);
    await t.start();
    await reach(t, (m) => m.seen.has("streak lost by a missed coin") && !m.over);
    await reach(t, (m) => m.seen.has("long streak") && m.seen.has("pulled") && m.magnet === 0 && !m.over, { tries: 20000, most: 160 });
  },
  async "every 15th coin gives a life back"(g, fresh) {
    // Two bars with a coin below each. Ducking goes under both. Upright, the last life is lost before the 15th coin.
    const way = "n".repeat(42) + "dnudnnnnnnunnnnnnnnnnnnnndnnudnnnnnnd";
    const t = twin(g);
    await t.start();
    await follow(t, `${way}d`, "extra life");
    await t.run(2);
    const next = twin(await fresh(1));
    await next.start();
    await follow(next, `${way}n`, "no life after the last one");
    must(next.model.over, "the game goes on");
  },
  async "speeds up, and is won at the goal"(g) {
    const t = twin(g);
    await t.start();
    await play(t);
    must(t.model.won && t.model.lives > 0, "the bot did not win");
    await g.step(20, "up");
    t.compare(await g.step(5));
    await again(t, "up");
    await t.run(5, "up");
  },
  async "is over without lives, and a new game starts from the beginning"(g) {
    const t = twin(g);
    await t.start();
    // Over with something left in every value that a new game must reset.
    await reach(t, (m) => m.over && m.coins > 5 && m.score > 10 && m.seen.has("second jump"), { most: 200 });
    await g.step(20, "down");
    t.compare(await g.step(3));
    await again(t);
    await t.run(12, "down");
    must(t.model.steps === 13, "the new game ended too soon");
    await reach(t, (m) => m.over && (m.shield || m.magnet), { most: 200 });
    await again(t, "up");
    await t.run(8);
  },
  async "stays over if a was already down when the game ended"(g) {
    const t = twin(g);
    await t.start();
    await endsWhileHeld(t, "a", EVERY);
    await again(t);
    await t.run(3);
  },
  async "follows every rule in long random games"(g) {
    const t = twin(g);
    await t.start();
    for (const seed of [2, 5, 8]) {
      const chance = chooser(seed);
      let left = 55;
      while (left > 0 && !t.model.over && !t.model.won) {
        // Plays well most of the time, so that the games get far.
        const hold = chance.below(4) ? best(t.model, chance) : chance.pick(["none", "up", "up", "down", "down+up", "left+a"]);
        for (let n = 1 + chance.below(2); n > 0 && !t.model.over && !t.model.won; n--, left--) await t.step({ hold });
      }
      if (seed === 8) break;
      // The rest of this game is played badly, to start the next one.
      while (!t.model.over && !t.model.won) await t.step();
      await again(t);
    }
  },
  async "draws the runner, the ground and all things in their places"(g) {
    const t = twin(g);
    await t.start();
    const place = ([c, h]) => [16 * (c - t.model.distance + 3) + 8, 140 - 16 * h];
    const seen = new Set();
    const names = { c: "a crate", b: "a bar", f: "a bird", o: "a coin", m: "a magnet", s: "a shield" };
    /** Is there a single thing in a square of the first or last column that is shown? */
    const atEdge = (edge) => {
      const there = t.model.things.filter(([, c]) => c === t.model.distance + edge);
      return there.some(([, , h]) => there.filter((o) => o[2] === h).length === 1);
    };
    const check = async () => {
      const m = t.model, kinds = {};
      for (let c = m.distance - 3; c < m.distance + 17; c++) {
        for (let h = 0; h < 7; h++) {
          const here = m.things.filter((x) => x[1] === c && x[2] === h).map(([k]) => names[k]);
          if (m.touches(["", c, h])) here.push("the runner");
          const name = here.length ? here.length === 1 && here[0] : "an empty square";
          if (name) (kinds[name] ??= []).push(place([c, h]));
        }
      }
      const ground = { "a gap": [], "ground": [] };
      for (let c = m.distance - 3; c < m.distance + 17; c++) ground[m.gaps.includes(c) ? "a gap" : "ground"].push(place([c, -1]));
      Object.keys(kinds).forEach((k) => seen.add(k));
      for (const edge of [-3, 16]) if (atEdge(edge)) seen.add(`something at ${edge}`);
      if (ground["a gap"].length) seen.add("a gap");
      if (m.ducking) seen.add("ducking");
      const look = await g.look();
      const once = { look: async () => look };
      await apart(once, kinds, 12);
      await apart(once, ground, 12);
    };
    await check();
    await t.run(1, "down");
    await check();
    const chance = chooser(4);
    const wanted = ["a crate", "a bar", "a bird", "a coin", "a magnet", "a shield", "the runner", "an empty square", "a gap", "ducking", "something at -3", "something at 16"];
    // Plays on and looks whenever something is seen that was not seen before.
    for (let pictures = 2; pictures < 10 && !wanted.every((k) => seen.has(k)); ) {
      await t.step({ hold: best(t.model, chance) });
      const m = t.model;
      must(!m.over && !m.won, "the game ended before everything was drawn");
      const alone = m.things.filter(([, c, h]) => c < m.distance + 14 && c > m.distance && m.things.filter((o) => o[1] === c && o[2] === h).length === 1);
      if (alone.some(([k]) => !seen.has(names[k])) || (!seen.has("a gap") && m.gaps[1] < m.distance + 14)
        || [-3, 16].some((edge) => atEdge(edge) && !seen.has(`something at ${edge}`))) {
        await check();
        pictures++;
      }
    }
    must(wanted.every((k) => seen.has(k)), `not everything was drawn, only ${[...seen]}`);
  },
};
