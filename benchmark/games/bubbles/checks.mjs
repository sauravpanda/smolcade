import { tools } from "../../lib/score.mjs";
import { Steps, chooser, endsWhileHeld, must } from "../../lib/twin.mjs";
const { assert } = tools;

export const shape = {
  steps: "number", score: "number", misses: "number", caught: "number", prizes: "number", aim: "number", basket: "number", loaded: "string", next: "string",
  field: Array(12).fill("string"), flying: "string", falling: "string", over: "boolean", won: "boolean",
};

const EVERY = 8, GOAL = 1500;
const KINDS = "RGBYRGBYRGBYrbX#", COLOURS = "RGBY";
/** The moves of each direction: sideways in half places, and up or not. */
const UL = [-1, -1], UR = [1, -1], L = [-2, 0], R = [2, 0];
const AIMS = [[UL, L], [UL], [UL, UL, UR], [UL, UR], [UR, UR, UL], [UR], [UR, R]];
const key = (x, y) => `${x},${y}`;
const around = ([x, y]) => [[x - 1, y - 1], [x + 1, y - 1], [x - 2, y], [x + 2, y], [x - 1, y + 1], [x + 1, y + 1]];

class Model {
  constructor() {
    this.seen = new Set();
    this.restart();
  }
  restart() {
    Object.assign(this, {
      steps: 0, score: 0, misses: 0, caught: 0, prizes: 0, aim: 4, basket: 0, way: 1, wait: 0, held: ["a", "b"], shifted: 1, places: {}, rowNumber: 3, shotNumber: 5, drawn: 0,
      flying: null, falling: [], over: false, won: false,
    });
    for (let i = 0; i < 5; i++) this.newRow();
    this.loaded = this.draw();
    this.next = this.draw();
  }
  copy() {
    return Object.assign(Object.create(Model.prototype), this, {
      seen: new Set(), places: { ...this.places }, flying: this.flying && { ...this.flying }, falling: this.falling.map((f) => ({ ...f })),
    });
  }
  /** Row `y` is shifted by half a place if this is 1. */
  shift(y) {
    return (this.shifted + y) % 2;
  }
  inside(x) {
    return x >= 0 && x <= 18;
  }
  newRow() {
    this.places = Object.fromEntries(Object.entries(this.places).flatMap(([k, kind]) => {
      const [x, y] = k.split(",").map(Number);
      if (y === 11) this.seen.add("pushed out of the field");
      return y === 11 ? [] : [[key(x, y + 1), kind]];
    }));
    this.shifted = 1 - this.shifted;
    for (let x = this.shifted; this.inside(x); x += 2) {
      this.rowNumber = (this.rowNumber * 13 + 7) % 64;
      this.places[key(x, 0)] = KINDS[Math.floor(this.rowNumber / 4)];
    }
  }
  draw() {
    if (this.prizes) {
      this.prizes--;
      this.seen.add("bomb drawn");
      return "!";
    }
    if (++this.drawn % 6 === 0) return "*";
    const here = new Set(Object.values(this.places).map((k) => k.toUpperCase()));
    let colours = [...COLOURS].filter((c) => here.has(c));
    const normal = Object.values(this.places);
    if (colours.some((c) => !normal.includes(c))) this.seen.add("a colour is only there frozen");
    if (colours.length < 4) this.seen.add(colours.length ? "a colour is missing" : "no colour left");
    if (!colours.length) colours = [...COLOURS];
    this.shotNumber = (this.shotNumber * 21 + 17) % 100;
    return colours[Math.floor((this.shotNumber * colours.length) / 100)];
  }
  /** All places that hang together with `from`, over places for which `ok` is true. */
  connected(from, ok) {
    const found = new Set(from.map(String)), todo = [...from];
    while (todo.length) for (const place of around(todo.pop())) {
      if (!found.has(String(place)) && ok(this.places[place])) {
        found.add(String(place));
        todo.push(place);
      }
    }
    return found;
  }
  land({ kind, x, y }) {
    const at = [x, y];
    let popped = new Set();
    if (kind === "!") {
      popped = new Set([key(x, y), ...around(at).map(String).filter((p) => this.places[p])]);
      this.seen.add(popped.size > 1 ? "bomb landed" : "bomb alone");
    } else {
      if (kind === "*") {
        const sizes = [...COLOURS].map((c) => this.connected([at], (k) => k === c).size), most = Math.max(...sizes);
        if (most > 1 && sizes.filter((s) => s === most).length > 1) this.seen.add("joker with a tie");
        kind = COLOURS[sizes.indexOf(most)];
        this.seen.add(most > 2 ? "joker pops" : "joker stays");
      }
      const group = this.connected([at], (k) => k === kind);
      if (group.size >= 3) popped = group;
    }
    this.places[key(x, y)] = kind;
    if (!popped.size) {
      if (++this.misses === 4) {
        this.misses = 0;
        this.newRow();
        this.seen.add("new row");
        if (this.falling.length) this.seen.add("new row while falling");
      }
      return;
    }
    let blasts = 0;
    for (const place of popped) for (const near of around(place.split(",").map(Number))) {
      // A set that grows is gone through to its new end.
      if (this.places[near] !== "X" || popped.exploded?.has(String(near))) continue;
      (popped.exploded ??= new Set()).add(String(near));
      popped.add(String(near));
      for (const p of around(near)) if (this.places[p]) popped.add(String(p));
      blasts++;
    }
    if (blasts) this.seen.add(blasts > 1 ? "chain of blasters" : "blaster");
    for (const place of popped) {
      if (this.places[place] === "#") this.seen.add("stone popped");
      delete this.places[place];
    }
    this.score += 10 * popped.size;
    for (const place of popped) for (const near of around(place.split(",").map(Number))) {
      const k = this.places[near];
      if (k && k >= "a") {
        this.places[near] = k.toUpperCase();
        this.seen.add("thawed");
      }
    }
    const top = Object.keys(this.places).filter((p) => p.endsWith(",0")).map((p) => p.split(",").map(Number));
    const hanging = this.connected(top, (k) => k);
    const loose = Object.keys(this.places).filter((p) => !hanging.has(p)).map((p) => p.split(",").map(Number));
    loose.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
    for (const [px, py] of loose) {
      this.falling.push({ x: px, y: py, kind: this.places[key(px, py)] });
      delete this.places[key(px, py)];
    }
    if (loose.length) this.seen.add("dropped");
    if (loose.length > 4) this.seen.add("dropped many");
  }
  /** One move of the flying bubble. True if it sticks. */
  fly() {
    const f = this.flying, [dx, dy] = f.moves[f.made % f.moves.length];
    if (!this.inside(f.x + dx * f.side)) {
      f.side *= -1;
      this.seen.add("bounced");
    }
    const x = f.x + dx * f.side, y = f.y + dy;
    if (y < 0 || this.places[key(x, y)]) {
      if (y < 0) this.seen.add("stuck to the top");
      return true;
    }
    Object.assign(f, { x, y, made: f.made + 1 });
    return false;
  }
  step(hold) {
    if (this.over || this.won) return;
    this.steps++;
    const held = hold.split("+"), down = (b) => held.includes(b), fresh = (b) => down(b) && !this.held.includes(b);
    if (this.basket + this.way < 0 || this.basket + this.way > 14) this.way *= -1;
    this.basket += this.way;
    this.falling = this.falling.filter((f) => {
      if (++f.y < 12) return true;
      if (f.x >= this.basket && f.x <= this.basket + 4) {
        this.score += 50;
        if (++this.caught % 5 === 0 && ++this.prizes > 1) this.seen.add("two prizes");
        this.seen.add("caught");
      } else {
        this.score += 10;
        this.seen.add("not caught");
      }
      return false;
    });
    const turn = down("right") - down("left");
    this.aim = Math.min(7, Math.max(1, this.aim + turn));
    if (fresh("b")) {
      [this.loaded, this.next] = [this.next, this.loaded];
      this.seen.add(this.flying ? "swapped while flying" : "swapped");
    }
    if (this.flying) {
      if (fresh("a")) this.seen.add("a while flying");
      if (this.fly() || this.fly()) {
        const f = this.flying;
        this.flying = null;
        this.land(f);
      }
    } else {
      this.wait++;
      if (fresh("a") || this.wait === 40) {
        if (!fresh("a")) this.seen.add("fired by itself");
        const x = this.shift(11) ? 9 : this.aim <= 4 ? 8 : 10;
        this.flying = { x, y: 11, kind: this.loaded, moves: AIMS[this.aim - 1], made: 0, side: 1 };
        this.wait = 0;
        this.loaded = this.next;
        this.next = this.draw();
      }
    }
    this.held = held;
    if (!Object.keys(this.places).length) this.seen.add("empty field");
    if (Object.keys(this.places).some((p) => p.endsWith(",11"))) this.over = true;
    else if (this.score >= GOAL) this.won = true;
  }
}
const row = (m, y) => {
  let text = "";
  for (let x = m.shift(y); x <= 18; x += 2) text += m.places[key(x, y)] ?? ".";
  return text;
};
const named = (f) => `${f.kind}:${f.x},${f.y}`;
const view = (m) => ({
  steps: m.steps, score: m.score, misses: m.misses, caught: m.caught, prizes: m.prizes, aim: m.aim, basket: m.basket, loaded: m.loaded, next: m.next,
  field: Array.from({ length: 12 }, (_, y) => row(m, y)), flying: m.flying ? named(m.flying) : "", falling: m.falling.map(named).join(" "), over: m.over, won: m.won,
});

/** Tries every aim, with and without a swap first, and gives the holds of the best shot, up to its landing. */
function best(model) {
  let top;
  for (const swap of [false, true]) for (let aim = 1; aim <= 7; aim++) {
    const m = model.copy(), holds = [];
    const press = (hold) => {
      holds.push(hold);
      m.step(hold);
    };
    press(swap ? "b" : "none");
    while (m.aim !== aim && !m.over && !m.won) press(m.aim < aim ? "right" : "left");
    press("a");
    while (m.flying && !m.over && !m.won) press("none");
    const low = Math.max(0, ...Object.keys(m.places).map((p) => Number(p.split(",")[1])));
    const value = m.score - model.score + 25 * m.falling.length - 15 * low - (m.over ? 9999 : 0) + (m.won ? 9999 : 0) + 100 * (m.caught - model.caught);
    if (!top || value > top.value) top = { value, holds };
  }
  return top.holds;
}

/** Random shots: turns to some aim, sometimes swaps, fires, and presses other things while the bubble flies. */
function player(seed) {
  const { below, pick, chance } = chooser(seed);
  let aim = 0, swap = false;
  return (m) => {
    if (m.flying) return pick(["none", "none", "left", "right", "a", "b", "left+right"]);
    if (!aim) [aim, swap] = [1 + below(7), chance(0.4)];
    if (swap) {
      swap = false;
      if (!m.held.includes("b")) return "b";
    }
    if (m.aim !== aim) return m.aim < aim ? "right" : "left";
    if (m.held.includes("a")) return "none";
    aim = 0;
    return "a";
  };
}

const twin = (g) => new Steps(g, new Model(), view, EVERY);
/** Presses `b` after the end. It may stay down, and must not count as a new press then. */
async function restart(t) {
  must(t.model.over || t.model.won, "the game goes on");
  t.model.restart();
  t.done.push("b");
  t.compare(await t.g.step(3, "b"));
}
/** Plays a game that was found by searching: what is held in each step, `left*3` for three steps. */
async function replay(t, lines) {
  for (const part of lines.join(" ").split(" ")) {
    const [hold, n = 1] = part.split("*");
    await t.run(Number(n), hold);
  }
}
const needs = (t, ...rules) => rules.forEach((rule) => must(t.model.seen.has(rule), `never happened: ${rule}`));
const ended = (t) => t.model.over || t.model.won;

/** Turns to an aim and fires. Afterwards the bubble is in row 11. */
async function fire(t, aim) {
  while (t.model.aim !== aim) await t.run(1, t.model.aim < aim ? "right" : "left");
  if (t.model.held.includes("a")) await t.run(1);
  await t.run(1, "a");
  must(t.model.flying, "nothing was fired");
}
async function shoot(t, aim) {
  await fire(t, aim);
  while (t.model.flying && !ended(t)) await t.run(1);
}
async function randomly(t, seed, steps) {
  const next = player(seed);
  while (t.model.steps < steps && !ended(t)) await t.step({ hold: next(t.model) });
}

const px = (x) => 90 + 7 * x, py = (y) => 16 + 12 * y;
/** Everything that a picture shows now, by what it is. What overlaps something else is left out. */
function photograph(m, look, album) {
  const add = (name, x, y) => (album[name] ??= []).push(look(x, y, 10, 10));
  const loose = [...m.falling, ...(m.flying ? [m.flying] : [])];
  const free = (x, y, me) => loose.every((f) => f === me || f.y !== y || Math.abs(f.x - x) >= 2);
  for (let y = 0; y < 12; y++) for (let x = m.shift(y); x <= 18; x += 2) {
    if (free(x, y)) add(m.places[key(x, y)] ?? "an empty place", px(x), py(y));
  }
  for (const f of loose) {
    if (free(f.x, f.y, f) && [-1, 0, 1].every((d) => !m.places[key(f.x + d, f.y)])) add(f.kind, px(f.x), py(f.y));
  }
  add(m.loaded, 153, 172);
  add(m.next, 60, 172);
  const marks = [1, 2, 3, 4, 5, 6, 7].map((n) => look(230 + 10 * n, 172, 8, 8));
  assert(marks.every((mark, i) => i + 1 === m.aim || mark !== marks[m.aim - 1]), `the mark for aim ${m.aim} should look different from the 6 others`);
}
/** Things with different names must look different, over all pictures. */
function differ(album) {
  const names = Object.keys(album);
  names.forEach((a, i) => names.slice(i + 1).forEach((b) => {
    assert(!album[a].some((seen) => album[b].includes(seen)), `${a} should look different from ${b}`);
  }));
}

export const checks = {
  async "starts with 5 rows, and steps every 8 ticks"(g) {
    const t = twin(g);
    await t.start();
    const states = await g.trace(88);
    const at = states.flatMap((s, i) => (i && s.steps !== states[i - 1].steps ? [i] : []));
    assert(at.length >= 9 && at.slice(1).every((x, i) => Math.abs(x - at[i] - 8) <= 1), "there should be a step every 8 ticks");
  },
  async "aims between 1 and 7, swaps, and moves the basket"(g) {
    const t = twin(g);
    await t.start();
    for (const [n, hold] of [[2, "b"], [5, "left"], [2, "left+right"], [8, "right"], [2, "b"], [1, "none"], [1, "b"], [2, "left+b"], [10, "none"]]) await t.run(n, hold);
    needs(t, "swapped");
  },
  async "flies in every direction and bounces off the walls"(g) {
    const t = twin(g);
    await t.start();
    for (const aim of [1, 2, 3, 4, 5, 6, 7, 7, 1, 4]) await shoot(t, aim);
    needs(t, "bounced", "new row");
  },
  async "fires with a fresh press of a, or by itself after 40 steps of waiting"(g) {
    const t = twin(g);
    await t.start();
    // a is down before the first step, stays down, and is pressed again during the flight and held until after the landing.
    for (const [n, hold] of [[3, "a"], [1, "none"], [2, "a"], [1, "none"], [9, "a+b"], [45, "none"]]) await t.run(n, hold);
    needs(t, "a while flying", "swapped while flying", "fired by itself");
  },
  async "is lost in row 11, stays over if b was already down, and starts again"(g) {
    const t = twin(g);
    await t.start();
    for (let i = 0; ; i++) {
      await fire(t, [4, 4, 3, 5][i % 4]);
      const after = t.model.copy();
      while (after.flying) after.step("none");
      if (after.over) break;
      await t.run(1);
      while (t.model.flying) await t.run(1);
    }
    await endsWhileHeld(t, "b", EVERY);
    must(t.model.over, "the game is not lost");
    t.compare(await g.step(20, "a+left"));
    await restart(t);
    await t.run(2, "b+left");
    await t.run(1);
    await t.run(8, "a");
  },
  async "is won with 1500 points"(g) {
    const t = twin(g);
    await t.start();
    while (!ended(t)) for (const hold of best(t.model)) if (!ended(t)) await t.step({ hold });
    must(t.model.won, `the bot did not win: ${t.model.score} points`);
    needs(t, "caught", "not caught", "chain of blasters", "stuck to the top", "a colour is missing");
    t.compare(await g.step(20, "a+right"));
    await restart(t);
    await t.run(3, "right");
    await t.run(12, "a");
  },
  async "goes on with an empty field, and keeps two prizes"(g) {
    const t = twin(g);
    await t.start();
    await replay(t, [
      "b right*3 a none*7 b left*2 a none*4 b right*2 a none*6 b left*5 a none*4 b right*4 a none*4 a none*4 b right a none*7 b left*2 a none*6 right*2 a",
      "none*9 b left*5 a none*4 b right*5 a none*9 left*2 a none*6 a none*5 b right*2 a none*10 b left*5 a none*6 a none*6 right*5 a none*11 a none*11 left*4",
      "a none*6",
    ]);
    needs(t, "dropped many", "new row while falling", "empty field", "no colour left", "two prizes");
  },
  async "counts frozen bubbles when it draws the next colour"(g) {
    const t = twin(g);
    await t.start();
    await replay(t, [
      "b right*3 a none*7 b a none*7 left*5 a none*4 a none*4 b right*4 a none*4 a none*4 b a none*4 left*4 a none*4 right*3 a none*6 b a none*6 a none*5",
      "left*4 a none*11 right*3 a none*3 b left a none*3 a none*3 b a none*4 b a none*4 right a none*3",
    ]);
    needs(t, "a colour is only there frozen");
  },
  async "pops a bomb without neighbours, for 10 points"(g) {
    const t = twin(g);
    await t.start();
    await replay(t, [
      "b right*3 a none*7 b left*4 a none*4 left a none*4 a none*4 b right*4 a none*4 a none*4 b right a none*7 b left*4 a none*3 left a none*4 right a",
      "none*5 b right*2 a none*5 b left a none*5 a none*4 b right a none*6",
    ]);
    needs(t, "bomb alone");
  },
  async "follows every rule in a long random game"(g) {
    const t = twin(g);
    await t.start();
    await randomly(t, 744, 250);
    needs(t, "joker pops", "joker stays", "bomb drawn", "bomb landed", "chain of blasters", "stone popped", "thawed", "dropped many", "caught", "swapped while flying");
  },
  async "pushes a bubble out of the field if a new row comes when it sticks in row 11"(g) {
    const t = twin(g);
    await t.start();
    await randomly(t, 8522, 60);
    needs(t, "pushed out of the field");
    must(t.model.over, "the game is not lost");
    t.compare(await g.step(20));
  },
  async "gives a joker the first of several equal colours"(g) {
    const t = twin(g);
    await t.start();
    await randomly(t, 4986, 40);
    needs(t, "joker with a tie");
  },
  async "draws every kind of bubble and the aim"(g) {
    const t = twin(g);
    await t.start();
    const album = {};
    photograph(t.model, await g.look(), album);
    await randomly(t, 2596, 81);
    photograph(t.model, await g.look(), album);
    must(Object.keys(album).length === 11, `there are only ${Object.keys(album).join(" ")}`);
    differ(album);
  },
  async "draws the flying and falling bubbles, and the basket"(g) {
    const t = twin(g);
    await t.start();
    const album = {}, next = player(200);
    const basket = [];
    let falling = 0, flying = 0;
    while (basket.length < 4 && !ended(t)) {
      await t.step({ hold: next(t.model) });
      const m = t.model;
      const good = m.falling.length ? falling++ < 2 : m.flying && m.flying.y < 9 && flying++ < 2;
      if (!good) continue;
      const look = await g.look();
      photograph(m, look, album);
      basket.push([m.basket, look]);
    }
    must(falling && flying, "nothing was falling or flying");
    differ(album);
    // A place under the basket must look different when the basket is somewhere else.
    let compared = 0;
    const area = (at, look) => look(104 + 7 * at, 160, 38, 8);
    for (const [a, look] of basket) for (const [b, other] of basket) if (Math.abs(a - b) >= 6) {
      compared++;
      assert(area(a, look) !== area(a, other), `the basket should be seen at ${a}, and only there`);
    }
    must(compared, "the basket was always in the same place");
  },
};
