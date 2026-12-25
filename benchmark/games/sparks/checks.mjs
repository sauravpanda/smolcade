import { tools } from "../../lib/score.mjs";
import { Steps, apart, byKind, chooser, must, endsWhileHeld } from "../../lib/twin.mjs";
const { assert, same } = tools;

export const shape = {
  steps: "number", level: "number", score: "number", touches: "number", count: "number", chain: "number", clock: "number",
  dots: "string", bursts: "string", sparks: "string", over: "boolean", won: "boolean",
};

const EVERY = 10;
const LEVELS = [
  { kinds: "pbpsphpdpbpspphpspbd", first: 14, goal: 10, touches: 3 },
  { kinds: "psdpbhpsdpbphspdphbpspdp", first: 17, goal: 15, touches: 3 },
  { kinds: "hpsbdphspdbphsdpbshpdpsbhpdp", first: 20, goal: 21, touches: 4 },
];
const SPEEDS = [[3, 2], [-2, 3], [4, -1], [-3, -2], [2, -4]];
const SMALL = [7, 14, 21, 21, 14, 7], BIG = [12, 24, 36, 36, 24, 12], TOUCH = [9, 18, 27, 27, 18, 9];
const SPARKS = [[-5, -8], [0, -11], [5, -8]];

export class Model {
  constructor() {
    this.seen = new Set();
    this.restart();
  }
  restart() {
    Object.assign(this, { steps: 0, score: 0, chain: 0, over: false, won: false });
    this.begin(1);
  }
  begin(level) {
    const { first, touches } = LEVELS[level - 1];
    Object.assign(this, { level, touches, count: 0, clock: 40, time: 0, extra: false, dots: [], bursts: [], sparks: [] });
    for (let i = 1; i <= first; i++) this.dots.push(this.dot(i));
  }
  dot(i) {
    const { kinds, first } = LEVELS[this.level - 1];
    const [vx, vy] = SPEEDS[i % 5];
    return { kind: kinds[i - 1], x: i > first ? 4 : 20 + ((i * 67 + this.level * 31) % 280), y: 30 + ((i * 43 + this.level * 17) % 140), vx, vy, timer: 0, number: 0 };
  }
  copy() {
    const each = (list) => list.map((o) => ({ ...o }));
    return Object.assign(Object.create(Model.prototype), this, { seen: new Set(), dots: each(this.dots), bursts: each(this.bursts), sparks: each(this.sparks) });
  }
  touch(x, y) {
    if (this.over || this.won || y < 20) return;
    if (!this.touches) return this.seen.add("no touches left");
    if (this.bursts.length) this.seen.add("touch while something bursts");
    this.touches--;
    this.bursts.push({ x, y, sizes: TOUCH, age: 0, number: 0 });
  }
  setOff(dot, number) {
    this.dots = this.dots.filter((d) => d !== dot);
    this.count++;
    this.score += 10 * number;
    this.chain = Math.max(this.chain, number);
    if (number >= 5 && !this.extra) {
      this.extra = true;
      this.touches++;
      this.seen.add("extra touch");
    } else if (number >= 5) this.seen.add("no second extra touch");
    const { x, y } = dot;
    if (dot.kind === "s") for (const [vx, vy] of SPARKS) this.sparks.push({ x, y, vx, vy, number });
    else this.bursts.push({ x, y, sizes: dot.kind === "b" ? BIG : SMALL, age: 0, number });
  }
  quiet() {
    return !this.bursts.length && !this.sparks.length && !this.dots.some((d) => d.kind === "l");
  }
  step() {
    if (this.over || this.won) return;
    this.steps++;
    this.time++;
    for (const d of this.dots) {
      if (d.kind === "l") continue;
      d.x += d.vx;
      d.y += d.vy;
      if (d.x < 4 || d.x > 316) [d.x, d.vx] = [d.x < 4 ? 4 : 316, -d.vx];
      if (d.y < 24 || d.y > 176) [d.y, d.vy] = [d.y < 24 ? 24 : 176, -d.vy];
    }
    for (const s of this.sparks) {
      s.x += s.vx;
      s.y += s.vy;
      s.vy += 2;
    }
    if (this.sparks.some((s) => s.y < 20)) this.seen.add("spark out at the top");
    this.sparks = this.sparks.filter((s) => s.x >= 0 && s.x <= 320 && s.y >= 20 && s.y <= 180);
    for (const b of this.bursts) b.age++;
    this.bursts = this.bursts.filter((b) => b.age < 6);
    for (const d of [...this.dots]) {
      if (d.timer) d.timer--;
      if (d.kind === "l" && !d.timer) this.setOff(d, d.number);
    }
    const bursts = [...this.bursts], sparks = [...this.sparks];
    const fresh = bursts.filter((b) => !b.age);
    for (const d of [...this.dots]) {
      const over = (o, reach) => Math.abs(o.x - d.x) < reach + 4 && Math.abs(o.y - d.y) < reach + 4;
      const hitting = bursts.filter((b) => over(b, b.sizes[b.age]));
      const used = sparks.some((s) => !this.sparks.includes(s) && over(s, 3));
      const flying = sparks.filter((s) => this.sparks.includes(s) && over(s, 3));
      if (bursts.some((b) => Math.max(Math.abs(b.x - d.x), Math.abs(b.y - d.y)) === b.sizes[b.age] + 4)) this.seen.add("just beside a burst");
      if (used && !d.timer && !hitting.length && !flying.length) this.seen.add("spark touches a second dot");
      if (!d.timer && !hitting.length && flying.length > 1) this.seen.add("oldest of several sparks");
      if (!hitting.length && !flying.length) {
        if (!d.timer && this.bursts.some((b) => !bursts.includes(b) && over(b, b.sizes[0]))) this.seen.add("new burst waits a step");
        continue;
      }
      if (!d.timer && hitting.length && hitting.every((b) => fresh.includes(b))) this.seen.add("hit by a burst of part 4");
      if (!d.timer && d.kind === "c") this.seen.add("second hit");
      if (d.kind === "l" || d.timer) {
        this.seen.add(d.kind === "l" ? "lit dot is not hit" : "cracked dot is safe");
        if (!hitting.length) this.seen.add("spark passes");
        continue;
      }
      if (new Set(hitting.map((b) => b.number)).size > 1) this.seen.add(hitting[0].number > Math.min(...hitting.map((b) => b.number)) ? "oldest is not the lowest" : "oldest is the lowest");
      if (hitting.length && flying.length) this.seen.add("burst before spark");
      if (!hitting.length) {
        this.sparks = this.sparks.filter((s) => s !== flying[0]);
        this.seen.add(`spark hits ${d.kind}`);
      }
      const number = (hitting[0] ?? flying[0]).number + 1;
      if (d.kind === "d") Object.assign(d, { kind: "l", timer: 7, number });
      else if (d.kind === "h") Object.assign(d, { kind: "c", timer: 8, vx: -d.vx, vy: -d.vy });
      else this.setOff(d, number);
    }
    const { kinds, first, goal } = LEVELS[this.level - 1];
    const next = first + this.time / 8;
    if (this.time % 8 === 0 && next <= kinds.length) this.dots.push(this.dot(next));
    if (!this.quiet()) {
      if (this.count >= goal) this.seen.add("goes on after the goal");
      return;
    }
    if (this.count >= goal) {
      this.score += 50 * this.touches;
      if (this.touches) this.seen.add("bonus");
      if (this.level === 3) this.won = true;
      else this.begin(this.level + 1);
    } else if (!this.touches) {
      this.over = true;
      this.seen.add("out of touches");
    } else if (--this.clock === 0) {
      this.over = true;
      this.seen.add("out of time");
    }
  }
}

const list = (all) => all.map((o) => o.join(",")).join(" ");
export const view = (m) => ({
  steps: m.steps, level: m.level, score: m.score, touches: m.touches, count: m.count, chain: m.chain, clock: m.clock,
  dots: list(m.dots.map((d) => [d.kind, d.x, d.y, d.timer])), bursts: list(m.bursts.map((b) => [b.x, b.y, b.sizes[b.age]])), sparks: list(m.sparks.map((s) => [s.x, s.y])),
  over: m.over, won: m.won,
});

const FREE = 1000;
const twin = (g) => new Steps(g, new Model(), view, EVERY);
const newGame = { input: "a", change: (m) => (m.over || m.won) && m.restart() };
const touch = (x, y) => ({ name: `touching ${x},${y}`, input: `@${x},${y}`, change: (m) => m.touch(x, y) });
const tap = (t, x, y) => t.step({ presses: [touch(x, y)], gap: 1 });
const again = async (t) => {
  await t.act(newGame, 3, 1);
  await t.run(1);
};
const ended = (m) => m.over || m.won;

/** All places worth touching. */
const PLACES = Array.from({ length: 15 * 8 }, (_, i) => [20 + 20 * (i % 15), 30 + 20 * Math.floor(i / 15)]);
/** The place whose touch is worth the most, by looking ahead in the model. `value` gets the model afterwards. */
function best(model, value, steps = 150) {
  let top;
  for (const [x, y] of PLACES) {
    const m = model.copy();
    m.touch(x, y);
    for (let i = 0; i < steps && !ended(m) && m.level === model.level; i++) {
      m.step();
      if (m.quiet()) break;
    }
    const worth = value(m);
    if (!top || worth > top.worth) top = { worth, x, y };
  }
  return top;
}
const progress = (level) => (m) => (m.won || m.level > level ? FREE : 0) + 10 * m.count + 15 * m.touches - (m.over ? FREE : 0);

/** Waits for the moment when a touch leads to all of these, touches, and plays until they have happened and `more` steps. */
async function reach(t, events, more = 8) {
  const missing = () => events.filter((e) => !t.model.seen.has(e));
  const wanted = missing();
  if (!t.model.steps) await t.run(1);
  for (let i = 0; missing().length; i++) {
    must(i < 60 && !ended(t.model), `never reached: ${missing()}`);
    const { worth, x, y } = best(t.model, (m) => wanted.filter((e) => m.seen.has(e)).length, 60);
    if (t.model.touches && worth === wanted.length) {
      await tap(t, x, y);
      for (let k = 0; k < 60 && missing().length; k++) await t.run(1);
      must(!missing().length, `not reached after the touch: ${missing()}`);
    } else await t.run(1);
  }
  await t.run(more);
}
/** Plays well until the end, or until `stop`. */
async function play(t, stop = () => false) {
  if (!t.model.steps) await t.run(1);
  while (!ended(t.model) && !stop(t.model)) {
    const m = t.model;
    if (m.quiet() && m.touches) {
      const { x, y } = best(m, progress(m.level));
      await tap(t, x, y);
    } else await t.run(1);
  }
}

const NAMES = { p: "a plain dot", b: "a big dot", s: "a splitter", d: "a delayed dot", l: "a lit dot", h: "a hard dot", c: "a cracked dot" };
/** Name, x, y and half the size of everything in the field. */
const things = (m) => [
  ...m.dots.map((d) => [NAMES[d.kind], d.x, d.y, 4]), ...m.sparks.map((s) => ["a spark", s.x, s.y, 3]), ...m.bursts.map((b) => ["a burst", b.x, b.y, b.sizes[b.age]]),
];
/** Is a square with nothing else in it, and inside the field? */
const free = (m, x, y, half, except) => x - half >= 0 && x + half <= 320 && y - half >= 21 && y + half <= 180
  && things(m).every(([, tx, ty, h], i) => i === except || Math.max(Math.abs(tx - x), Math.abs(ty - y)) >= h + half + 1);
/** Where every kind can be seen on its own, for `apart`. Empty places too. */
function drawing(m) {
  const all = things(m).map((thing, i) => [...thing, i]).filter(([, x, y, , i]) => free(m, x, y, 4, i));
  const empty = Array.from({ length: 39 * 19 }, (_, i) => [8 + 8 * (i % 39), 28 + 8 * Math.floor(i / 39)]).filter(([x, y]) => free(m, x, y, 4));
  return byKind([...all, ...empty.map((p) => ["an empty place", ...p])], ([name]) => name, ([, x, y]) => [x, y]);
}
const sizes = (m) => things(m).filter(([, x, y, half], i) => free(m, x, y, half + 5, i));

export const checks = {
  async "starts with 14 dots that move and bounce, and steps every 10 ticks"(g) {
    const t = twin(g);
    await t.start();
    const states = await g.trace(100);
    const at = states.flatMap((s, i) => (i && s.steps !== states[i - 1].steps ? [i] : []));
    assert(at.length >= 9 && at.slice(1).every((x, i) => Math.abs(x - at[i] - 10) <= 1), "there should be a step every 10 ticks");
  },
  async "lets the other dots come in, and is over when the clock runs out"(g) {
    const t = twin(g);
    await t.start();
    await t.run(40);
    must(t.model.seen.has("out of time") && t.model.dots.length === 19, "the clock did not run out");
    await g.step(30);
    await t.act(touch(100, 100), 3, 2);
    await again(t);
    await t.run(9);
  },
  async "makes a burst where the field is touched, which grows, shrinks and sets off dots"(g) {
    const t = twin(g);
    await t.start();
    await t.run(1);
    await tap(t, 160, 10);
    await tap(t, 161, 20);
    await reach(t, ["just beside a burst", "touch while something bursts"], 14);
    must(t.model.score > 0, "nothing was set off");
  },
  async "holds a touch without making a second burst"(g) {
    const t = twin(g);
    await t.start();
    await t.run(2);
    t.model.touch(150, 90);
    t.done.push("touching 150,90 for a long time");
    await t.run(12, "@150,90");
    await t.run(2);
  },
  async "splits a splitter into sparks that fly, fall and hit"(g, restart) {
    let t = twin(g);
    await t.start();
    await t.run(17);
    await tap(t, 260, 150);
    await t.run(5);
    must(t.model.seen.has("oldest of several sparks"), "no dot was touched by several sparks");
    t = twin(await restart(1));
    await t.start();
    await t.run(36);
    await tap(t, 120, 30);
    await t.run(23);
    must(["spark touches a second dot", "spark out at the top"].every((e) => t.model.seen.has(e)), "every spark touched one dot at most");
  },
  async "lights a delayed dot, which bursts later and hits at once"(g) {
    const t = twin(g);
    await t.start();
    await reach(t, ["lit dot is not hit"], 12);
    await play(t, (m) => m.level === 2);
    await reach(t, ["hit by a burst of part 4"]);
  },
  async "cracks a hard dot, which is safe at first and then can be hit"(g) {
    const t = twin(g);
    await t.start();
    await reach(t, ["cracked dot is safe"], 4);
    await reach(t, ["second hit"], 4);
  },
  async "lets the oldest burst hit first, and bursts before sparks"(g) {
    const t = twin(g);
    await t.start();
    await t.run(1);
    await tap(t, 80, 90);
    await t.run(3);
    await tap(t, 80, 110);
    await t.run(6);
    must(t.model.seen.has("oldest is not the lowest"), "the oldest burst has the lowest number");
    await reach(t, ["burst before spark"], 2);
  },
  async "lets nothing be hit by a burst in the step in which a hit made it"(g) {
    const t = twin(g);
    await t.start();
    await reach(t, ["new burst waits a step"], 6);
  },
  async "gives one more touch in a level for a chain of 5"(g) {
    const t = twin(g);
    await t.start();
    await reach(t, ["no second extra touch"], 1);
    must(t.model.seen.has("extra touch") && t.model.chain >= 5, "there was no long chain");
  },
  async "is over when no touches are left, and starts again from the beginning"(g) {
    const t = twin(g);
    await t.start();
    await t.run(1);
    for (const [x, y] of [[40, 60], [300, 24], [160, 170]]) {
      await tap(t, x, y);
      await t.run(3);
    }
    await tap(t, 100, 100);
    while (!ended(t.model)) await t.run(1);
    must(t.model.seen.has("out of touches") && t.model.seen.has("no touches left") && t.model.score > 0, "the touches did not run out");
    await t.act(touch(150, 90), 3, 2);
    await g.step(20);
    await again(t);
    await tap(t, 200, 90);
    await t.run(4);
    while (!ended(t.model)) await t.run(1);
    await t.act(newGame, 3, 1);
    await tap(t, 100, 100); // before step 1
    await t.run(6);
  },
  async "goes through three levels, and is won"(g) {
    const t = twin(g);
    await t.start();
    await play(t);
    must(t.model.won, `the bot did not win: level ${t.model.level}`);
    must(["goes on after the goal", "bonus", "extra touch"].every((e) => t.model.seen.has(e)), "the win was too simple");
    await t.act(touch(150, 90), 3, 2);
    await g.step(20);
    await again(t);
    await t.run(8);
  },
  async "follows every rule in long games with random touches"(g) {
    const t = twin(g);
    await t.start();
    await t.run(1);
    const { below, chance } = chooser(5);
    for (let i = 0; i < 400; i++) {
      if (ended(t.model)) await again(t);
      const m = t.model;
      if (!chance(m.quiet() ? 0.2 : 0.05)) await t.run(1);
      else if (chance(0.3) || !m.touches) await tap(t, 10 + below(300), 15 + below(160));
      else {
        const { x, y } = best(m, progress(m.level));
        await tap(t, x, y);
      }
    }
    must(["cracked dot is safe", "lit dot is not hit", "second hit", "spark hits p"].every((e) => t.model.seen.has(e)), `too little happened: ${[...t.model.seen]}`);
  },
  async "stays over if a was already down when the game ended"(g) {
    const t = twin(g);
    await t.start();
    await endsWhileHeld(t, "a", EVERY);
    await again(t);
    await t.run(1);
  },
  async "draws every kind in its own colour and size, and removes what is gone"(g) {
    const t = twin(g);
    await t.start();
    await t.run(1);
    assert((await g.drawn(160, 10, 320, 20)) > 0.001, "the numbers should be drawn above the field");
    const drawn = new Set(), colours = {};
    const check = async () => {
      const look = await g.look();
      const kinds = drawing(t.model);
      Object.keys(kinds).forEach((k) => drawn.add(k));
      const empty = kinds["an empty place"].map(([x, y]) => [x, y, look(x, y, 8, 8)]);
      for (const [x, y, seen] of empty) assert(seen === empty[0][2], `nothing should be drawn at ${x},${y} after step ${t.model.steps}, but it looks different from ${empty[0].slice(0, 2)}`);
      await apart({ look: () => look }, kinds, 8);
      // Every kind has one colour, so a dot that changes its kind must change its colour.
      for (const [name, places] of Object.entries(kinds)) for (const [x, y] of places) {
        const colour = look(x, y, 4, 4);
        same(colour === (colours[name] ??= colour), true, `the colour of ${name} at ${x},${y} in step ${t.model.steps} as in the steps before`);
        for (const other in colours) if (other !== name) assert(colours[other] !== colour, `${name} at ${x},${y} should look different from ${other}, in step ${t.model.steps}`);
      }
      for (const [name, x, y, half] of sizes(t.model)) {
        const middle = look(x, y, 2, 2), nothing = look(...empty[0].slice(0, 2), 2, 2);
        for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          same(look(x + dx * (half - 2), y + dy * (half - 2), 2, 2) === middle, true, `${name} at ${x},${y} reaching ${half} pixels to each side, all in one colour,`);
          same(look(x + dx * (half + 3), y + dy * (half + 3), 2, 2) === nothing, true, `the empty place just outside ${name} at ${x},${y} that reaches ${half} pixels to each side`);
        }
      }
    };
    await check();
    const wanted = ["a spark", "a burst", ...Object.values(NAMES)];
    for (let pictures = 0; pictures < 7 && !ended(t.model); ) {
      const kinds = drawing(t.model);
      if (Object.keys(kinds).some((k) => !drawn.has(k)) || t.model.steps % 12 === 0) {
        await check();
        pictures++;
      }
      if (t.model.quiet() && t.model.touches) {
        const next = best(t.model, progress(t.model.level));
        await tap(t, next.x, next.y);
      } else await t.run(1);
    }
    must(wanted.every((k) => drawn.has(k)), `never drawn: ${wanted.filter((k) => !drawn.has(k))}`);
  },
  async "shows the touches that are left"(g) {
    const t = twin(g);
    await t.start();
    await t.run(1);
    await g.redraws([160, 10, 320, 20], () => tap(t, 300, 170), "the number of touches");
    must(t.model.touches === 2 && t.model.score === 0, "more than the touches has changed");
  },
};
