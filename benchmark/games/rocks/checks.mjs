import { tools } from "../../lib/score.mjs";
import { Steps, chooser, endsWhileHeld, must } from "../../lib/twin.mjs";
const { assert } = tools;

export const shape = {
  steps: "number", score: "number", lives: "number", jumps: "number", wave: "number", destroyed: "number", safe: "number", triple: "number", pause: "number",
  ship: Array(5).fill("number"), shield: "boolean", rocks: "string", shots: "string", bullets: "string", capsules: "string", visitor: "string",
  over: "boolean", won: "boolean",
};

const EVERY = 6;
const DIRS = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];
const SIZE = { B: 28, M: 18, S: 10, I: 18, ship: 12, shot: 6, visitor: 14, capsule: 10 };
const POINTS = { B: 20, M: 50, S: 100, I: 150 };
const WAVES = [
  [["B", 40, 30, 2, 1], ["B", 280, 130, -1, -2]],
  [["B", 30, 120, 2, -1], ["B", 290, 40, -2, 1], ["B", 160, 10, 1, 2], ["I", 60, 20, 1, 1]],
  [["B", 20, 20, 2, 2], ["B", 300, 20, -2, 1], ["B", 20, 140, 1, -2], ["B", 300, 140, -2, -2], ["I", 160, 5, 0, 2], ["I", 10, 80, 2, 0]],
];
const wrap = (v, n) => ((v % n) + n) % n;
const clamp = (v, n) => Math.min(n, Math.max(-n, v));
const gap = (a, b, n) => Math.min(wrap(a - b, n), wrap(b - a, n));
const touch = (a, b, sizes) => 2 * gap(a.x, b.x, 320) < sizes && 2 * gap(a.y, b.y, 160) < sizes;
const fly = (o) => Object.assign(o, { x: wrap(o.x + o.sx, 320), y: wrap(o.y + o.sy, 160) });

class Model {
  constructor() {
    this.seen = new Set();
    this.restart();
  }
  restart() {
    Object.assign(this, {
      steps: 0, score: 0, lives: 3, jumps: 3, wave: 0, destroyed: 0, safe: 20, triple: 0, pause: 0, shield: false, turned: false, fired: -9, bHeld: true, number: 5,
      ship: { x: 160, y: 80, sx: 0, sy: 0, d: 0 }, shots: [], bullets: [], capsules: [], dropped: 0, visitor: null, visitors: 0, quiet: 0, over: false, won: false,
    });
    this.nextWave();
  }
  nextWave() {
    this.rocks = WAVES[this.wave++].map(([kind, x, y, sx, sy]) => ({ kind, x, y, sx, sy, strength: 3 }));
  }
  /** For looking ahead. */
  copy() {
    const list = (l) => l.map((o) => ({ ...o }));
    return Object.assign(Object.create(Model.prototype), this, {
      seen: new Set(), ship: { ...this.ship }, rocks: list(this.rocks), shots: list(this.shots), bullets: list(this.bullets), capsules: list(this.capsules),
      visitor: this.visitor && { ...this.visitor },
    });
  }
  gain(points) {
    const more = Math.floor((this.score + points) / 2000) - Math.floor(this.score / 2000);
    if (more) this.seen.add("extra life");
    this.score += points;
    this.lives += more;
  }
  hit(rock, shot, own) {
    const { x, y, sx, sy, kind } = rock;
    if (kind === "I") {
      rock.strength--;
      this.seen.add(own ? "iron hit" : "iron hit by a bullet");
      if (rock.strength) {
        rock.sx = clamp(sx + Math.sign(shot.sx), 3);
        rock.sy = clamp(sy + Math.sign(shot.sy), 3);
        return;
      }
      this.seen.add("iron destroyed");
    }
    this.rocks.splice(this.rocks.indexOf(rock), 1);
    const piece = (k, a, b) => this.rocks.push({ kind: k, x, y, sx: a, sy: b, strength: 3, fresh: this.steps });
    if (kind === "B") {
      piece("M", -sy, sx);
      piece("M", sy, -sx);
    } else if (kind === "M") {
      piece("S", sx + sy, sy - sx);
      piece("S", sx - sy, sy + sx);
    }
    if (!own) return void this.seen.add("bullet destroys a rock");
    this.gain(POINTS[kind]);
    if (++this.destroyed % 4 === 0) {
      if (this.capsules.length === 2) {
        this.capsules.shift();
        this.seen.add("third capsule");
      }
      this.capsules.push({ kind: this.dropped++ % 2 ? "T" : "S", x, y, born: this.steps });
    }
  }
  volley(list, own) {
    return list.filter((shot) => {
      const near = this.rocks.filter((r) => touch(r, shot, SIZE[r.kind] + 6));
      const rock = near.find((r) => r.fresh !== this.steps);
      if (near.length && !rock) this.seen.add("spared a new piece");
      if (near.length > 1 && rock) this.seen.add("two rocks at one shot");
      if (rock) {
        if (Math.abs(rock.x - shot.x) > 160 || Math.abs(rock.y - shot.y) > 80) this.seen.add("hit across the edge");
        if (own && this.visitor && touch(this.visitor, shot, 20)) this.seen.add("a rock and the visitor at one shot");
        this.hit(rock, shot, own);
        return false;
      }
      if (own && this.visitor && touch(this.visitor, shot, 20)) {
        this.visitor = null;
        this.quiet = 0;
        this.gain(200);
        this.seen.add("visitor destroyed");
        return false;
      }
      return true;
    });
  }
  moveVisitor(paused) {
    const { visitor: v, ship } = this;
    if (!v) {
      if (paused) {
        this.seen.add("pause without a visitor");
        return;
      }
      if (++this.quiet < 90) return;
      this.visitor = this.visitors++ % 2 ? { x: 319, y: 100, sx: -4, moves: 0 } : { x: 0, y: 30, sx: 4, moves: 0 };
      this.seen.add(`visitor ${this.visitors}`);
      return;
    }
    if (v.x + v.sx < 0 || v.x + v.sx > 319) {
      this.visitor = null;
      this.quiet = 0;
      this.seen.add("visitor left");
      return;
    }
    v.x += v.sx;
    const part = Math.floor(v.moves++ / 10) % 4;
    v.y += part === 1 ? 3 : part === 3 ? -3 : 0;
    if (v.moves % 12) return;
    const dx = ship.x - v.x, dy = ship.y - v.y;
    let d = [Math.sign(dx), Math.sign(dy)];
    if (Math.abs(dx) > 2 * Math.abs(dy)) d = [d[0], 0];
    else if (Math.abs(dy) > 2 * Math.abs(dx)) d = [0, d[1]];
    else if (!dx && !dy) d = [0, 1];
    if (dx && dy && (Math.abs(dx) === 2 * Math.abs(dy) || Math.abs(dy) === 2 * Math.abs(dx))) this.seen.add("aim at exactly double");
    this.seen.add(d[0] && d[1] ? "slanting bullet" : "straight bullet");
    this.bullets.push({ x: v.x, y: v.y, sx: 5 * d[0], sy: 5 * d[1], moves: 0 });
  }
  step(hold) {
    if (this.over || this.won) return;
    this.steps++;
    const held = hold.split("+"), down = (b) => held.includes(b);
    const { ship } = this, paused = this.pause > 0;
    if (this.safe) this.safe--;
    if (this.triple) this.triple--;
    if (this.capsules.some((c) => this.steps - c.born >= 120)) this.seen.add("capsule too old");
    this.capsules = this.capsules.filter((c) => this.steps - c.born < 120);

    const turn = down("right") - down("left");
    this.turned = !this.turned && turn !== 0;
    if (this.turned) ship.d = wrap(ship.d + turn, 8);
    if (down("up")) {
      if (Math.abs(ship.sx + DIRS[ship.d][0]) > 5 || Math.abs(ship.sy + DIRS[ship.d][1]) > 5) this.seen.add("full speed");
      ship.sx = clamp(ship.sx + DIRS[ship.d][0], 5);
      ship.sy = clamp(ship.sy + DIRS[ship.d][1], 5);
    } else if (this.steps % 4 === 0) {
      if (ship.sx || ship.sy) this.seen.add("slowed down");
      ship.sx -= Math.sign(ship.sx);
      ship.sy -= Math.sign(ship.sy);
    }
    if (down("b") && !this.bHeld && this.jumps) {
      this.jumps--;
      this.number = (this.number * 13 + 7) % 64;
      Object.assign(ship, { x: this.number * 5, y: (this.number * 37) % 160, sx: 0, sy: 0 });
      this.seen.add(this.safe < 8 ? "jumped" : "jumped while safe");
      this.safe = Math.max(8, this.safe);
    } else {
      if (down("b") && !this.bHeld) this.seen.add("no jumps left");
      const { x, y } = ship;
      fly(ship);
      if (Math.abs(x - ship.x) > 9) this.seen.add("crossed in x");
      if (Math.abs(y - ship.y) > 9) this.seen.add("crossed in y");
    }
    this.bHeld = down("b");

    this.shots = this.shots.filter((s) => s.moves++ < 12).map(fly);
    this.bullets = this.bullets.filter((s) => s.moves++ < 20).map(fly);
    this.rocks.forEach(fly);
    this.moveVisitor(paused);
    if (down("a") && this.steps - this.fired > 2 && this.shots.length <= 3) {
      for (const d of this.triple ? [0, 7, 1] : [0]) {
        const [a, b] = DIRS[(ship.d + d) % 8];
        this.shots.push({ x: wrap(ship.x + 8 * a, 320), y: wrap(ship.y + 8 * b, 160), sx: ship.sx + 8 * a, sy: ship.sy + 8 * b, moves: 0 });
      }
      this.fired = this.steps;
      if (this.triple) this.seen.add("three shots");
    }
    this.shots = this.volley(this.shots, true);
    this.bullets = this.volley(this.bullets, false);

    this.capsules = this.capsules.filter((c) => {
      if (!touch(c, ship, 22)) return true;
      if (c.kind === "T") this.triple = 60;
      else if (this.shield) {
        const { lives } = this;
        this.gain(100);
        this.seen.add(this.lives > lives ? "a second S gives a life" : "a second S");
      }
      else this.shield = true;
      this.seen.add(`took ${c.kind}`);
      return false;
    });
    const harm = [
      this.rocks.some((r) => touch(r, ship, SIZE[r.kind] + 12)) && "a rock", this.bullets.some((b) => touch(b, ship, 18)) && "a bullet",
      this.visitor && touch(this.visitor, ship, 26) && "the visitor",
    ].filter(Boolean);
    if (harm.length && this.safe) this.seen.add("safe from harm");
    if (harm.length && !this.safe) {
      harm.forEach((h) => this.seen.add(`harmed by ${h}`));
      if (this.shield) {
        this.shield = false;
        this.safe = 15;
        this.seen.add("shield lost");
      } else {
        this.lives--;
        if (this.triple) this.seen.add("lost triple");
        if (this.bullets.length) this.seen.add("bullets cleared");
        if (this.shots.length) this.seen.add("shots stay");
        Object.assign(this, { triple: 0, safe: 30 });
        Object.assign(ship, { x: 160, y: 80, sx: 0, sy: 0, d: 0 });
      }
      this.bullets = [];
    }

    if (!this.lives && !this.rocks.length && this.wave === 3) this.seen.add("lost with the last rock");
    if (!this.lives) this.over = true;
    else if (!this.rocks.length && this.wave === 3) this.won = true;
    else if (!this.rocks.length && !this.pause) this.pause = 20;
    else if (this.pause && !--this.pause) {
      this.nextWave();
      this.jumps++;
      if (this.safe > 20) this.seen.add("wave while still safe for longer");
      this.safe = Math.max(20, this.safe);
      if (this.visitor) this.seen.add("wave with a visitor");
    }
  }
}

const list = (all, name = () => "") => all.map((o) => `${name(o)}${o.x},${o.y}`).join(" ");
const view = (m) => ({
  steps: m.steps, score: m.score, lives: m.lives, jumps: m.jumps, wave: m.wave, destroyed: m.destroyed, safe: m.safe, triple: m.triple, pause: m.pause,
  ship: [m.ship.x, m.ship.y, m.ship.sx, m.ship.sy, m.ship.d], shield: m.shield, rocks: list(m.rocks, (r) => `${r.kind === "I" ? r.strength : r.kind}:`),
  shots: list(m.shots), bullets: list(m.bullets), capsules: list(m.capsules, (c) => `${c.kind}:`), visitor: m.visitor ? list([m.visitor]) : "", over: m.over, won: m.won,
});
const twin = (g) => new Steps(g, new Model(), view, EVERY);

/** Presses `b` after the end. It may stay down, and must not count as a new press then. */
async function restart(t) {
  must(t.model.over || t.model.won, "the game goes on");
  t.model.restart();
  t.done.push("b");
  t.compare(await t.g.step(3, "b"));
}

/** Looks ahead in the model for what to hold: stay alive, then score. */
function best(model) {
  let top;
  for (const way of ["none", "left", "right", "up"]) for (const n of [1, 3, 5, 7]) {
    const m = model.copy();
    for (let i = 0; i < 16; i++) m.step(i < n && way !== "none" ? `${way}+a` : "a");
    const value = (m.lives - model.lives) * 3000 + (m.shield - model.shield) * 500 + m.score - model.score + m.triple + (m.won - m.over) * 9000 - n * 0.1;
    if (!top || value > top.value) top = { value, first: way === "none" ? "a" : `${way}+a` };
  }
  return top.first;
}
const HOLDS = ["a", "left+a", "right+a", "up+a", "up+left", "up+right+a", "none", "b", "a+b", "left+right+a"];
/** Random buttons, each held for some steps. */
function player(seed, holds = HOLDS) {
  const { below, pick } = chooser(seed);
  let hold = "none", n = 0;
  return () => {
    if (n-- <= 0) [hold, n] = [pick(holds), below(6)];
    return hold;
  };
}
async function randomly(t, seed, steps) {
  const next = player(seed);
  for (let i = 0; i < steps; i++) {
    if (t.model.over || t.model.won) await restart(t);
    await t.step({ hold: next() });
  }
}
/** Plays a game that was found by searching: what is held in each step, `left*3` for three steps. */
async function replay(t, lines) {
  for (const part of lines.join(" ").split(" ")) {
    const [hold, n = 1] = part.split("*");
    await t.run(Number(n), hold);
  }
}
const needs = (t, ...rules) => rules.forEach((rule) => must(t.model.seen.has(rule), `never happened: ${rule}`));

/** What is in space. The looks of things with the same name are never compared. */
function things(m) {
  const names = { B: "a big rock", M: "a middle rock", S: "a small rock", I: "an iron rock" };
  return [
    { name: `the ship in direction ${m.ship.d} ${m.shield ? "with" : "without"} a shield`, size: 12, ...m.ship },
    ...m.rocks.map((r) => ({ name: names[r.kind], size: SIZE[r.kind], x: r.x, y: r.y })),
    ...m.shots.map(({ x, y }) => ({ name: "a shot", size: 6, x, y })), ...m.bullets.map(({ x, y }) => ({ name: "a bullet", size: 6, x, y })),
    ...m.capsules.map(({ kind, x, y }) => ({ name: `a capsule ${kind}`, size: 10, x, y })),
    ...(m.visitor ? [{ name: "the visitor", size: 14, x: m.visitor.x, y: m.visitor.y }] : []),
  ];
}
/** The things that lie inside space and touch nothing else, not even nearly. */
function alone(m) {
  const all = things(m);
  return all.filter((o) => o.x >= o.size / 2 && o.x <= 320 - o.size / 2 && o.y >= o.size / 2 && o.y <= 160 - o.size / 2
    && all.every((p) => p === o || !touch(o, p, o.size + p.size + 4)));
}
/** Remembers looks in `album` by name, and compares each thing with an empty place. */
async function photograph(t, album) {
  const all = things(t.model), look = await t.g.look();
  const empty = (size) => {
    const places = [];
    for (let y = size / 2 + 1; y < 160 - size / 2; y += 9) for (let x = size / 2 + 1; x < 320 - size / 2; x += 9) {
      if (all.every((p) => !touch({ x, y }, p, size + p.size + 4))) places.push([x, y]);
    }
    return places;
  };
  const free = empty(10), looks = free.map(([x, y]) => look(x, y + 20, 10, 10));
  must(free.length > 20, "space is full");
  const odd = looks.findIndex((l) => l !== looks[0]);
  assert(odd < 0, `space should be empty and look the same at ${free[odd]} and ${free[0]} after step ${t.model.steps}`);
  for (const { name, x, y, size } of alone(t.model)) {
    const seen = look(x, y + 20, size, size), [a, b] = empty(size)[0];
    assert(seen !== look(a, b + 20, size, size), `${name} at ${x},${y} should be seen after step ${t.model.steps}`);
    (album[name] ??= []).push(seen);
  }
}
function differ(album, a, b) {
  must(album[a] && album[b], `no picture of ${a} or ${b}`);
  assert(!album[a].some((look) => album[b].includes(look)), `${a} should look different from ${b}`);
}

export const checks = {
  async "starts with two rocks, and steps every 6 ticks"(g) {
    const t = twin(g);
    await t.start();
    const states = await g.trace(66);
    const at = states.flatMap((s, i) => (i && s.steps !== states[i - 1].steps ? [i] : []));
    assert(at.length >= 9 && at.slice(1).every((x, i) => Math.abs(x - at[i] - 6) <= 1), "there should be a step every 6 ticks");
  },
  async "turns, speeds up, slows down and crosses the edges"(g) {
    const t = twin(g);
    await t.start();
    for (const [n, hold] of [[3, "left+right"], [4, "right"], [30, "up"], [6, "none"], [1, "left"], [1, "none"], [1, "left"], [3, "up+left"], [26, "up"], [9, "none"]]) await t.run(n, hold);
    needs(t, "full speed", "slowed down", "crossed in x", "crossed in y");
  },
  async "fires in the right steps, also while turning and moving"(g) {
    const t = twin(g);
    await t.start();
    await t.run(28, "a");
    await t.run(6, "right+a");
    await t.run(8, "up+a");
  },
  async "jumps with a fresh press of b, as long as jumps are left"(g) {
    const t = twin(g);
    await t.start();
    for (const [n, hold] of [[3, "b"], [1, "none"], [3, "b+up"], [2, "up"], [2, "b"], [12, "none"], [2, "b+a"], [1, "none"], [3, "b"]]) await t.run(n, hold);
    needs(t, "jumped", "jumped while safe", "no jumps left");
  },
  async "is lost without lives, stays over if b was already down, and starts again"(g) {
    const t = twin(g);
    await t.start();
    // Without jumps, b does nothing any more.
    for (let i = 0; i < 6; i++) await t.run(1, i % 2 ? "b" : "none");
    await t.run(60);
    await endsWhileHeld(t, "b", EVERY);
    must(t.model.over, "the game is not lost");
    needs(t, "harmed by a rock", "safe from harm", "bullet destroys a rock", "visitor left");
    t.compare(await g.step(20, "a+up"));
    await restart(t);
    await t.run(2, "b");
    await t.run(1);
    await t.run(5, "b+a");
    needs(t, "jumped while safe");
  },
  async "is won after three waves"(g) {
    const t = twin(g);
    await t.start();
    for (let i = 0; i < 500 && !t.model.won && !t.model.over; i++) await t.step({ hold: best(t.model) });
    must(t.model.won, `the bot did not win: wave ${t.model.wave}`);
    needs(t, "extra life", "iron destroyed", "third capsule", "capsule too old", "three shots", "took S", "visitor destroyed", "pause without a visitor");
    t.compare(await g.step(20, "a+right"));
    await restart(t);
    await t.run(12, "up+a");
  },
  async "lets shots pass the pieces that appeared in the same step"(g) {
    const t = twin(g);
    await t.start();
    await randomly(t, 13432, 24);
    needs(t, "spared a new piece");
  },
  async "hits iron with bullets, and gives a life for the points of a second shield"(g) {
    const t = twin(g);
    await t.start();
    await replay(t, [
      "a*3 right+a*2 a right+a a*4 up+a a*12 right+a a*14 up+a a up+a a*2 right+a*5 a right+a a*9 left+a a left+a a up+a a up+a*3 a*6 right+a a*5 b a*7",
      "right+a left+a b a*3 left+a a left+a a*15 right+a a right+a up+a b left+a*3 a up+a*3 a*3 up+a*3 a up+a*4 a*4 left+a up+a*2 a*3",
    ]);
    needs(t, "iron hit by a bullet", "a second S gives a life");
  },
  async "keeps a longer safe time when a wave starts"(g) {
    const t = twin(g);
    await t.start();
    await randomly(t, 24001, 150);
    needs(t, "wave while still safe for longer", "wave with a visitor");
  },
  async "follows every rule in random games"(g) {
    const t = twin(g);
    await t.start();
    await randomly(t, 3492, 250);
    needs(t, "visitor 2", "aim at exactly double", "slanting bullet", "straight bullet", "hit across the edge", "two rocks at one shot", "harmed by a bullet", "lost triple", "shield lost", "bullets cleared", "shots stay");
  },
  async "follows every rule in other random games"(g) {
    const t = twin(g);
    await t.start();
    await randomly(t, 33934, 250);
    needs(t, "a rock and the visitor at one shot", "spared a new piece", "three shots", "safe from harm");
  },
  async "draws the ship differently in each direction"(g) {
    const t = twin(g);
    await t.start();
    const album = {}, name = (d, shield = "without") => `the ship in direction ${d} ${shield} a shield`;
    for (let d = 0; d < 8; d++) {
      await photograph(t, album);
      if (d < 7) await t.run(d ? 2 : 1, "right");
    }
    // Then with a shield, as soon as it can be seen well in each direction.
    const next = player(13560);
    while (t.model.steps < 51) {
      await t.step({ hold: next() });
      const { shield, ship } = t.model;
      if (shield && !album[name(ship.d, "with")] && alone(t.model).some((o) => o.name === name(ship.d, "with"))) await photograph(t, album);
    }
    for (const shield of ["with", "without"]) {
      for (let a = 0; a < 8; a++) for (let b = 0; b < a; b++) differ(album, name(b, shield), name(a, shield));
    }
    for (let d = 0; d < 8; d++) differ(album, name(d, "with"), name(d));
  },
  async "draws everything, and only what is there"(g) {
    const t = twin(g);
    await t.start();
    const album = {}, next = player(11719);
    for (const until of [108, 195]) {
      while (t.model.steps < until) await t.step({ hold: next() });
      await photograph(t, album);
    }
    for (const name of ["a big rock", "a small rock", "the visitor"]) must(album[name], `no picture of ${name}`);
    differ(album, "a middle rock", "an iron rock");
    differ(album, "a shot", "a bullet");
    differ(album, "a capsule S", "a capsule T");
    differ(album, "the ship in direction 6 with a shield", "the ship in direction 6 without a shield");
  },
};
