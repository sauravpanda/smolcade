import { tools } from "../../lib/score.mjs";
import { Steps, apart, byKind, chooser, must, endsWhileHeld } from "../../lib/twin.mjs";
const { assert } = tools;

export const shape = {
  steps: "number", wave: "number", next: "number", energy: "number", chosen: "number", rests: Array(4).fill("number"), guards: Array(5).fill("number"),
  defenders: "string", pieces: "string", shots: "string", attackers: "string", destroyed: "number", over: "boolean", won: "boolean",
};

const EVERY = 10;
const KINDS = [
  { letter: "p", cost: 10, health: 8, rest: 10, timer: 15 },
  { letter: "s", cost: 20, health: 8, rest: 15, timer: 3 },
  { letter: "b", cost: 10, health: 40, rest: 30, timer: 0 },
  { letter: "m", cost: 5, health: 8, rest: 25, timer: 20 },
];
const [PRODUCER, SHOOTER, BLOCK, MINE, REMOVE] = [0, 1, 2, 3, 4];
const FOES = {
  w: { health: 5, speed: 4, bite: 1 }, r: { health: 3, speed: 6, bite: 1 }, j: { health: 4, speed: 5, bite: 1 }, g: { health: 14, speed: 3, bite: 3 },
};
const WAVES = [
  { gap: 15, list: "w2 w0 r3 w4 j1 w2" },
  { gap: 10, list: "w1 j3 g2 r0 r2 w4 j1 r3 w0 g4" },
  { gap: 6, list: "g1 w3 j0 r2 g4 w1 j2 r4 w0 g3 r1 w2" },
];
const left = (c) => 50 + 30 * c;
const middle = (c) => left(c) + 15;
const laneY = (l) => 50 + 28 * l;
const colOf = (x) => (x >= 50 && x < 290 ? Math.floor((x - 50) / 30) : -1);

export class Model {
  constructor() {
    this.seen = new Set();
    this.restart();
  }
  restart() {
    Object.assign(this, {
      steps: 0, wave: 1, came: 0, next: 24, energy: 20, chosen: 0, rests: [0, 0, 0, 0], guards: [1, 1, 1, 1, 1],
      // One place for every square, lane by lane.
      squares: Array(40).fill(null), pieces: Array(40).fill(0), shots: [], attackers: [], destroyed: 0, sky: 7, over: false, won: false,
    });
  }
  choose(i) {
    if (!this.over && !this.won) this.chosen = i;
  }
  touch(col, lane) {
    if (this.over || this.won) return;
    const at = lane * 8 + col, d = this.squares[at];
    if (this.pieces[at]) {
      if (this.chosen === REMOVE ? d : !d && !this.rests[this.chosen] && this.energy >= KINDS[this.chosen].cost) this.seen.add("only picks up");
      this.pieces[at] = 0;
      this.energy += 5;
    } else if (this.chosen === REMOVE) {
      if (d) this.seen.add("removed");
      this.squares[at] = null;
    } else {
      const { letter, cost, health, rest, timer } = KINDS[this.chosen];
      if (d) return this.seen.add("square is taken");
      if (this.rests[this.chosen]) return this.seen.add("kind is resting");
      if (this.energy < cost) return this.seen.add("not enough energy");
      if (this.attackers.some((a) => a.lane === lane && colOf(a.x) === col)) this.seen.add("built onto an attacker");
      this.energy -= cost;
      this.rests[this.chosen] = rest;
      this.squares[at] = { letter, health, timer };
    }
  }
  destroy(gone) {
    this.destroyed += gone.length;
    this.attackers = this.attackers.filter((a) => !gone.includes(a));
  }
  piece(at) {
    if (this.pieces[at]) return this.seen.add("a piece is there already");
    this.pieces[at] = 40;
  }
  step() {
    if (this.over || this.won) return;
    this.steps++;
    this.rests = this.rests.map((r) => Math.max(0, r - 1));
    this.pieces = this.pieces.map((p) => {
      if (p === 1) this.seen.add("a piece vanished");
      return Math.max(0, p - 1);
    });
    for (const d of this.squares) if (d?.letter === "m" && !--d.timer) d.letter = "a";
    this.shots = this.shots.filter((shot) => {
      const from = shot.x;
      shot.x += 12;
      const near = this.attackers.filter((a) => a.lane === shot.lane && a.x >= from && a.x <= shot.x + 6);
      if (near.length) {
        const first = Math.min(...near.map((a) => a.x));
        const choice = near.filter((a) => a.x === first);
        if (choice.length > 1) this.seen.add("two at one place");
        if (first === shot.x + 6) this.seen.add("shot just reaches");
        if (near[0].x > first) this.seen.add("shot hits a later one that is nearer");
        if (--choice[0].health === 0) this.destroy([choice[0]]);
        return false;
      }
      return shot.x <= 300;
    });
    let through = false;
    for (const a of [...this.attackers]) {
      if (!this.attackers.includes(a)) continue;
      const col = colOf(a.x), at = a.lane * 8 + col, d = col < 0 ? null : this.squares[at];
      if (!d) {
        a.x -= FOES[a.kind].speed;
        if (a.x < 40) {
          if (this.guards[a.lane]) {
            this.guards[a.lane] = 0;
            const gone = this.attackers.filter((o) => o.lane === a.lane);
            if (gone.length > 1) this.seen.add("guard destroys several");
            this.destroy(gone);
          } else through = true;
        }
      } else if (d.letter === "a") {
        const gone = this.attackers.filter((o) => o.lane === a.lane && Math.abs(o.x - middle(col)) <= 30);
        if (gone.length > 1) this.seen.add("mine destroys several");
        if (a.kind === "j") this.seen.add("jumper meets an armed mine");
        if (gone.some((o) => Math.abs(o.x - middle(col)) === 30)) this.seen.add("mine reaches exactly 30");
        this.seen.add("mine");
        this.destroy(gone);
        this.squares[at] = null;
      } else if (a.kind === "j") {
        a.x = left(col) - 1;
        a.kind = "w";
        this.seen.add(`jumped over ${d.letter}`);
      } else {
        d.health -= FOES[a.kind].bite;
        if (d.health <= 0) {
          this.squares[at] = null;
          this.seen.add(`eaten ${d.letter}`);
        }
      }
    }
    this.squares.forEach((d, at) => {
      if (d?.letter !== "s") return;
      if (d.timer) d.timer--;
      const col = at % 8, lane = (at - col) / 8;
      if (d.timer || !this.attackers.some((a) => a.lane === lane && a.x >= middle(col))) return;
      if (this.shots.length === 12) return this.seen.add("too many shots");
      this.shots.push({ x: middle(col), lane });
      d.timer = 6;
    });
    this.squares.forEach((d, at) => {
      if (d?.letter !== "p") return;
      if (this.pieces[at]) return this.seen.add("producer waits");
      if (--d.timer) return;
      this.piece(at);
      d.timer = 20;
    });
    if (this.steps % 15 === 0) {
      this.sky = (this.sky * 21 + 7) % 40;
      this.piece(this.sky);
    }
    const { gap, list } = WAVES[this.wave - 1];
    const all = list.split(" ");
    if (this.came < all.length && --this.next === 0) {
      const [kind, lane] = all[this.came++];
      this.attackers.push({ kind, lane: +lane, x: 300, health: FOES[kind].health });
      this.next = this.came < all.length ? gap : 0;
    }
    if (through) this.over = true;
    else if (this.came === all.length && !this.attackers.length) {
      if (this.wave === 3) this.won = true;
      else Object.assign(this, { wave: this.wave + 1, came: 0, next: 20 });
    }
  }
}

const list = (all) => all.map((o) => o.join(",")).join(" ");
const inSquares = (all, values) => list(all.flatMap((o, at) => (o ? [values(o, at % 8, Math.floor(at / 8))] : [])));
export const view = (m) => ({
  steps: m.steps, wave: m.wave, next: m.next, energy: m.energy, chosen: m.chosen, rests: m.rests, guards: m.guards,
  defenders: inSquares(m.squares, (d, c, l) => [d.letter, c, l, d.health]), pieces: inSquares(m.pieces, (p, c, l) => [c, l, p]),
  shots: list(m.shots.map((s) => [s.x, s.lane])), attackers: list(m.attackers.map((a) => [a.kind, a.x, a.lane, a.health])),
  destroyed: m.destroyed, over: m.over, won: m.won,
});

const twin = (g) => new Steps(g, new Model(), view, EVERY);
const ended = (m) => m.over || m.won;
const NAMES = ["producer", "shooter", "block", "mine", "remover"];
const choose = (i) => ({ name: `choosing the ${NAMES[i]}`, input: `@${26 + 40 * i},14`, change: (m) => m.choose(i) });
const touch = (c, l, dx = 15, dy = 14) => ({ name: `touching square ${c},${l}`, input: `@${left(c) + dx},${36 + 28 * l + dy}`, change: (m) => m.touch(c, l) });
const beside = (x, y) => ({ name: `touching ${x},${y}`, input: `@${x},${y}`, change: () => {} });
const newGame = { input: "a", change: (m) => ended(m) && m.restart() };
/** One step, with one touch right after the step before. */
const tap = (t, press) => (press ? t.step({ presses: [press], gap: 1 }) : t.run(1));
const begin = async (g) => {
  const t = twin(g);
  await t.start();
  await t.run(1);
  return t;
};
const again = async (t) => {
  await t.act(newGame, 3, 1);
  await t.run(1);
};
/** Chooses a kind if it is not chosen yet, and then touches the square. */
async function place(t, kind, c, l) {
  if (t.model.chosen !== kind) await tap(t, choose(kind));
  await tap(t, touch(c, l));
}
const waiting = (t) => t.model.pieces.findIndex((p) => p > 0);
/** Plays until step `n`, and picks up energy if wanted. */
async function until(t, n, pick = true) {
  while (t.model.steps < n && !ended(t.model)) {
    const at = pick ? waiting(t) : -1;
    await tap(t, at < 0 ? null : touch(at % 8, Math.floor(at / 8)));
  }
}
const saw = (t, ...events) => {
  const missing = events.filter((e) => !t.model.seen.has(e));
  must(!missing.length, `never happened: ${missing.join(", ")}`);
};

/** What a careful player touches next, or nothing. */
function advice(m, lanes = [0, 1, 2, 3, 4]) {
  const piece = m.pieces.findIndex((p) => p > 0);
  if (piece >= 0) return touch(piece % 8, Math.floor(piece / 8));
  const count = (l, letters) => m.squares.slice(8 * l, 8 * l + 8).filter((d) => d && letters.includes(d.letter)).length;
  const foes = (l) => m.attackers.filter((a) => a.lane === l);
  const danger = (l) => foes(l).reduce((sum, a) => sum + (a.health * (400 - a.x)) / 100, 0) - 6 * count(l, "s");
  const free = (l, from) => {
    for (let c = from; c < 8; c++) if (!m.squares[8 * l + c] && !foes(l).some((a) => a.x < left(c) + 45)) return c;
    return -1;
  };
  const want = (kind, c, l) => (c < 0 || m.rests[kind] || m.energy < KINDS[kind].cost ? null : m.chosen === kind ? touch(c, l) : choose(kind));
  const worst = lanes.reduce((a, b) => (danger(b) > danger(a) ? b : a));
  if (danger(worst) > 6) {
    const near = Math.min(...foes(worst).map((a) => a.x)) < 200;
    const move = (near && !count(worst, "ma") && want(MINE, free(worst, 1), worst)) || want(SHOOTER, free(worst, 1), worst);
    if (move) return move;
  }
  const poor = lanes.find((l) => !m.squares[8 * l] && !foes(l).some((a) => a.x < 120));
  if (lanes.reduce((sum, l) => sum + count(l, "p"), 0) < 3 && poor !== undefined) {
    const move = want(PRODUCER, 0, poor);
    if (move) return move;
  }
  if (m.energy < 30) return null;
  const weak = lanes.reduce((a, b) => (count(b, "s") < count(a, "s") ? b : a));
  const open = lanes.find((l) => !count(l, "b"));
  return want(SHOOTER, free(weak, 1), weak) || (m.energy >= 40 && open !== undefined ? want(BLOCK, free(open, 5), open) : null);
}

/**
 * Leaves lane 1 to a trap: blocks hold a walker beside an armed mine, until the next jumper is as far
 * away that it is exactly 30 from the middle of the mine when the walker sets it off.
 */
function trap(m, column = 4) {
  if (m.seen.has("mine reaches exactly 30") || m.wave === 3) return advice(m);
  const [mine, block, front] = [-1, 0, 1].map((d) => m.squares[8 + column + d]);
  const want = (kind, c) => (m.rests[kind] || m.energy < KINDS[kind].cost || m.pieces[8 + c] ? null : m.chosen === kind ? touch(c, 1) : choose(kind));
  if (block && mine?.letter === "a") {
    const next = Object.assign(Object.create(Model.prototype), structuredClone({ ...m }));
    if (next.chosen !== REMOVE) {
      next.choose(REMOVE);
      next.step();
    }
    next.touch(column, 1);
    for (let i = 0; i < 12; i++) next.step();
    if (next.seen.has("mine reaches exactly 30")) return m.chosen === REMOVE ? touch(column, 1) : choose(REMOVE);
  }
  const clear = !m.guards[1] && !m.attackers.some((a) => a.lane === 1 && a.x < left(column) + 40);
  const move = clear && (!block ? want(BLOCK, column) : !mine ? want(MINE, column - 1) : !front && !m.seen.has("eaten b") ? want(BLOCK, column + 1) : null);
  return move || advice(m, [0, 2, 3, 4]);
}

const COLOURS = { p: "a producer", s: "a shooter", b: "a block", m: "a mine", a: "an armed mine", w: "a walker", r: "a runner", j: "a jumper", g: "a giant" };
/** Name, x, y, half the width and half the height of everything in the field. */
const things = (m) => [
  ...m.squares.flatMap((d, at) => (d ? [[COLOURS[d.letter], middle(at % 8), laneY(Math.floor(at / 8)), 7, 7]] : [])),
  ...m.pieces.flatMap((p, at) => (p ? [["an energy piece", left(at % 8) + 4, laneY(Math.floor(at / 8)) - 9, 3, 3]] : [])),
  ...m.attackers.map((a) => [COLOURS[a.kind], a.x, laneY(a.lane), 5, 8]), ...m.shots.map((s) => ["a shot", s.x, laneY(s.lane), 3, 3]),
  ...m.guards.flatMap((on, l) => (on ? [["a guard", 30, laneY(l), 5, 8]] : [])),
];
/** Is this rectangle on the screen below y = 36, with nothing else in it? */
const free = (m, x, y, w, h, except) => x - w >= 0 && x + w <= 320 && y - h >= 37 && y + h <= 180
  && things(m).every(([, tx, ty, tw, th], i) => i === except || Math.abs(tx - x) >= tw + w + 1 || Math.abs(ty - y) >= th + h + 1);

/** Compares colours, sizes and empty places in one picture. Gives the names of what it saw. */
async function compare(g, m) {
  const look = await g.look();
  const all = things(m).map((thing, i) => [...thing, i]).filter(([, x, y, w, h, i]) => free(m, x, y, w, h, i));
  const empty = Array.from({ length: 39 * 17 }, (_, i) => [8 + 8 * (i % 39), 42 + 8 * Math.floor(i / 39)]).filter(([x, y]) => free(m, x, y, 4, 4));
  const nothing = look(...empty[0], 4, 4);
  for (const [x, y] of empty) assert([-2, 2].every((dx) => [-2, 2].every((dy) => look(x + dx, y + dy, 4, 4) === nothing)), `nothing should be drawn at ${x},${y} in step ${m.steps}, but it looks different from ${empty[0]}`);
  const kinds = byKind([...all, ...empty.map((p) => ["an empty place", ...p])], ([name]) => name, ([, x, y]) => [x, y]);
  await apart({ look: () => look }, kinds, 4);
  for (const [name, x, y, w, h, i] of all) {
    const colour = look(x, y, 2, 2);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      assert(look(x + sx * (w - 2), y + sy * (h - 2), 2, 2) === colour, `${name} at ${x},${y} should have one colour and be ${2 * w} by ${2 * h} pixels, in step ${m.steps}`);
    }
    for (const [dx, dy] of [[w + 3, 0], [-w - 3, 0], [0, h + 3], [0, -h - 3]]) {
      if (free(m, x + dx, y + dy, 1, 1, i)) assert(look(x + dx, y + dy, 2, 2) === look(...empty[0], 2, 2), `${name} at ${x},${y} should be only ${2 * w} by ${2 * h} pixels, in step ${m.steps}`);
    }
  }
  return all.map(([name]) => name);
}

export const checks = {
  async "steps every 10 ticks"(g) {
    const t = twin(g);
    await t.start();
    const states = await g.trace(100);
    const at = states.flatMap((s, i) => (i && s.steps !== states[i - 1].steps ? [i] : []));
    assert(at.length >= 9 && at.slice(1).every((x, i) => Math.abs(x - at[i] - 10) <= 1), "there should be a step every 10 ticks");
  },
  async "is over when an attacker gets through a lane without a guard, also while a is held"(g) {
    const t = await begin(g);
    await endsWhileHeld(t, "a", EVERY);
    must(t.model.over && t.model.guards[2] === 0, "nobody got through");
    await t.act(touch(3, 3), 3, 2);
    await t.act(choose(2), 3, 2);
    await again(t);
    await tap(t, touch(3, 3));
    await until(t, 30);
  },
  async "chooses, places, pays, rests and removes"(g) {
    const t = twin(g);
    await t.start();
    await tap(t, touch(0, 0, 1, 1));
    await tap(t, touch(0, 1));
    saw(t, "kind is resting");
    await tap(t, choose(SHOOTER));
    await tap(t, touch(0, 1));
    saw(t, "not enough energy");
    await tap(t, beside(20, 100));
    await tap(t, beside(300, 60));
    await tap(t, beside(240, 14));
    await tap(t, beside(46, 14)); // between two buttons
    await tap(t, beside(100, 28)); // below a button
    await tap(t, choose(MINE));
    await tap(t, touch(0, 0));
    await tap(t, touch(7, 4, 28, 26));
    await tap(t, choose(REMOVE));
    await tap(t, touch(0, 0));
    await tap(t, touch(5, 2));
    await place(t, PRODUCER, 1, 1);
    await until(t, 24, false);
    await until(t, 26);
    await tap(t, touch(7, 4));
    await until(t, 50);
    await tap(t, choose(REMOVE));
    await tap(t, touch(7, 4));
    saw(t, "square is taken", "removed");
  },
  async "lets a producer wait while any piece lies in its square, and first picks that up"(g) {
    const t = await begin(g);
    await tap(t, touch(1, 0));
    await until(t, 12, false);
    await tap(t, touch(2, 4));
    await until(t, 20, false);
    await tap(t, touch(2, 4)); // a piece that fell, not one of this producer
    await until(t, 46, false);
    saw(t, "producer waits", "a piece is there already");
    await tap(t, choose(REMOVE));
    await tap(t, touch(2, 4, 27, 25));
    saw(t, "only picks up");
    await tap(t, touch(2, 4));
    await until(t, 58, false);
    saw(t, "removed", "a piece vanished");
  },
  async "shoots at attackers in its lane, and destroys them"(g) {
    const t = await begin(g);
    await place(t, SHOOTER, 1, 2);
    await until(t, 64);
    must(t.model.destroyed > 0, "nothing was destroyed");
  },
  async "eats defenders, and a guard destroys everything in its lane"(g) {
    const t = await begin(g);
    await place(t, BLOCK, 0, 2);
    await until(t, 40);
    await place(t, MINE, 4, 1);
    await until(t, 135);
    saw(t, "eaten b", "guard destroys several", "jumper meets an armed mine");
  },
  async "lets jumpers jump once, and arms mines that destroy everything near them"(g) {
    const t = await begin(g);
    await place(t, BLOCK, 5, 2);
    await until(t, 35);
    await place(t, BLOCK, 5, 1);
    await until(t, 70);
    await place(t, BLOCK, 3, 2);
    await until(t, 88);
    await place(t, MINE, 2, 2);
    await until(t, 95);
    await place(t, PRODUCER, 3, 1);
    await until(t, 99);
    const jumper = async () => {
      const [a] = t.model.attackers.filter((o) => o.lane === 1);
      return [a.kind, (await g.look())(a.x, laneY(1), 4, 4)];
    };
    const [before, after] = [await jumper(), (await t.run(1), await jumper())];
    must(before[0] === "j" && after[0] === "w", "the jumper did not jump in step 100");
    assert(before[1] !== after[1], "a jumper should look different after its jump, when it is a walker");
    await until(t, 143);
    saw(t, "jumped over b", "eaten p", "mine destroys several");
  },
  async "holds out for three waves, and is won"(g) {
    const t = await begin(g);
    while (!ended(t.model)) await tap(t, trap(t.model));
    must(t.model.won, `the bot did not win: wave ${t.model.wave}`);
    saw(t, "too many shots", "mine reaches exactly 30");
    await t.act(touch(0, 4), 3, 2);
    await g.step(20);
    await again(t);
    await t.run(5);
  },
  async "follows every rule in long games with random touches"(g) {
    const t = await begin(g);
    const { below, chance, pick } = chooser(577);
    for (let i = 0; i < 260; i++) {
      if (ended(t.model)) await again(t);
      const near = t.model.attackers.filter((a) => colOf(a.x) >= 0);
      const square = near.length && chance(0.5) ? pick(near.map((a) => [colOf(a.x), a.lane])) : [below(8), below(5)];
      const random = chance(0.3) ? choose(below(5)) : touch(...square, 1 + below(28), 1 + below(26));
      await tap(t, chance(0.35) ? random : chance(0.6) ? advice(t.model) : null);
    }
    saw(t, "built onto an attacker", "removed", "two at one place", "shot hits a later one that is nearer", "shot just reaches");
  },
  async "draws everything in its own colour, place and size, and removes what is gone"(g) {
    const t = await begin(g);
    const drawn = new Set();
    let pictures = 0;
    await place(t, BLOCK, 7, 2);
    await place(t, MINE, 6, 4);
    while (pictures < 8 && !ended(t.model) && drawn.size < 12) {
      const m = t.model;
      const fresh = new Set(things(m).filter(([name, x, y, w, h], i) => !drawn.has(name) && free(m, x, y, w, h, i)).map(([name]) => name));
      if (fresh.size > (m.steps < 120 ? 2 : 0)) {
        (await compare(g, m)).forEach((name) => drawn.add(name));
        pictures++;
      }
      await tap(t, advice(m));
    }
    const missing = [...Object.values(COLOURS), "an energy piece", "a shot", "a guard"].filter((name) => !drawn.has(name));
    must(!missing.length, `never drawn: ${missing}`);
  },
  async "draws the buttons, the energy and the wave"(g) {
    const t = await begin(g);
    const button = (i) => [26 + 40 * i, 14, 36, 20];
    const looks = async () => {
      const look = await g.look();
      return [...[0, 1, 2, 3, 4].map((i) => look(...button(i))), look(264, 18, 112, 36)];
    };
    const before = await looks();
    await tap(t, choose(BLOCK));
    const after = await looks();
    assert(before[0] !== after[0], "the producer's button should look different when it is not chosen any more");
    assert(before[2] !== after[2], "the block's button should look different when it is chosen");
    await tap(t, touch(4, 4));
    assert((await looks())[5] !== after[5], "the energy should look different after it changed");
  },
};
