import { tools } from "../../lib/score.mjs";
import { Steps, chooser, must, endsWhileHeld } from "../../lib/twin.mjs";
const { assert } = tools;

export const shape = {
  steps: "number", lives: "number", score: "number", gems: "number", keys: "number", doors: "number", checkpoint: "number",
  column: "number", row: "number", speed: "number", view: "number",
  crates: "string", walkers: "string", flyers: "string", stones: "string", dropped: "string", gone: "string", over: "boolean", won: "boolean",
};

const EVERY = 8;
const MAP = [
  "################################################################",
  "................................................#......o.....#..",
  "........oC...........o..F..........oo........K..#......#..F..#..",
  ".......###...o............................o.###.#......#o...o#..",
  "...........................o....................#....C.#..o..#..",
  "..S.oo....W......C.......P....N..==..==.........D.P..C.#.K.W.DX.",
  "#############^^#####^^^#####=###^^^^^^^^########################",
  "################################################################",
].map((line, r) => (r > 0 && r < 6 ? `#${line.slice(1, 63)}#` : line));

const at = (letter) => {
  const found = [];
  for (let c = 0; c < 64; c++) for (let r = 0; r < 8; r++) if (MAP[r][c] === letter) found.push([c, r]);
  return found;
};
const [START] = at("S"), CHECKPOINTS = at("P"), FLOORS = at("="), NEST = at("N")[0], EXIT = at("X")[0];
const eq = (a, b) => a[0] === b[0] && a[1] === b[1];
const put = (list) => list.map(([c, r]) => `${c},${r}`).join(" ");

class Model {
  constructor() {
    this.seen = new Set();
    this.restart();
  }
  restart() {
    this.heldAtEnd = this.aBefore;
    Object.assign(this, {
      steps: 0, lives: 3, score: 0, gems: 0, keys: 0, checkpoint: 0, view: 0, over: false, won: false, aBefore: false, hurt: false,
      gemsLeft: at("o"), keysLeft: at("K"), doorsLeft: at("D"),
    });
    this.putBack();
  }
  /** What happens to the cave at the start and after a life is lost. */
  putBack() {
    const from = this.checkpoint ? CHECKPOINTS[this.checkpoint - 1] : START;
    Object.assign(this, {
      player: [...from], speed: 0, crates: at("C"), stones: [], dropped: [],
      floors: FLOORS.map((place) => ({ place, starts: 0, gone: false })), order: [],
      walkers: at("W").map((place) => ({ place, way: -1 })), flyers: at("F").map((place) => ({ place, way: -1, home: place[0] })),
    });
  }
  copy() {
    const { seen, ...rest } = this;
    return Object.assign(Object.create(Model.prototype), structuredClone(rest), { seen: new Set(seen) });
  }
  solid(place) {
    return MAP[place[1]][place[0]] === "#" || this.doorsLeft.some((d) => eq(d, place)) || this.crates.some((c) => eq(c, place))
      || this.floors.some((f) => !f.gone && eq(f.place, place));
  }
  inView([c]) {
    return c >= this.view && c < this.view + 16;
  }
  creatures() {
    return [...this.walkers, ...this.flyers];
  }
  hit(why) {
    this.hurt = true;
    this.seen.add(`hurt by ${why}`);
  }
  /** The player comes to a square. */
  come(place, down) {
    this.player = place;
    const stones = this.stones.length;
    this.stones = this.stones.filter((s) => !eq(s, place));
    if (this.stones.length < stones) return this.hit("a stone");
    if (MAP[place[1]][place[0]] === "^") return this.hit("spikes");
    const met = this.creatures().filter((c) => eq(c.place, place));
    const lies = [...this.gemsLeft, ...this.dropped.map((d) => d.place), ...this.keysLeft].some((p) => eq(p, place));
    if (met.length && lies) this.seen.add(down ? "a stomp takes what lies there" : "a hurt player takes nothing");
    if (met.length && !down) return this.hit("a creature");
    this.collect(place);
    if (met.length) {
      this.walkers = this.walkers.filter((c) => !met.includes(c));
      this.flyers = this.flyers.filter((c) => !met.includes(c));
      for (const c of met) {
        this.score += 20;
        this.dropped.push({ place: [...place], step: this.steps });
        this.seen.add(c.home === undefined ? "stomped a walker" : "stomped a flyer");
        if (c.nest) this.seen.add("stomped a walker of the nest");
      }
      this.speed = -3;
      return "stomped";
    }
  }
  collect(place) {
    const count = (list) => list.filter((x) => eq(x.place ?? x, place)).length;
    const without = (list) => list.filter((x) => !eq(x.place ?? x, place));
    if (count(this.dropped)) this.seen.add("collected a dropped gem");
    for (let n = count(this.gemsLeft) + count(this.dropped); n > 0; n--) {
      this.gems++;
      this.score += 10;
      if (this.gems % 8 === 0) {
        this.lives++;
        this.seen.add("extra life");
      }
    }
    this.gemsLeft = without(this.gemsLeft);
    this.dropped = without(this.dropped);
    this.keys += count(this.keysLeft);
    this.keysLeft = without(this.keysLeft);
    const checkpoint = CHECKPOINTS.findIndex((p) => eq(p, place)) + 1;
    if (checkpoint) {
      if (checkpoint < this.checkpoint) this.seen.add("went back to an earlier checkpoint");
      this.checkpoint = checkpoint;
    }
  }
  step(hold) {
    if (this.over || this.won) return;
    this.steps++;
    this.hurt = false;
    const held = hold.split("+");
    const below = ([c, r]) => [c, r + 1];

    // 1. Timers
    const kept = this.dropped.filter((d) => this.steps - d.step < 15);
    if (kept.length < this.dropped.length) this.seen.add("a dropped gem vanished");
    this.dropped = kept;
    for (const f of this.floors) {
      if (!f.starts) continue;
      const since = this.steps - f.starts;
      if (since === 4) {
        f.gone = true;
        this.order.push(f.place);
        if (eq(below(this.player), f.place)) this.seen.add("a floor vanished under the player");
      } else if (since >= 19) {
        const busy = [this.player, ...this.crates, ...this.creatures().map((c) => c.place)].some((p) => eq(p, f.place));
        if (busy) this.seen.add("a floor had to wait");
        else {
          Object.assign(f, { starts: 0, gone: false });
          this.order = this.order.filter((p) => !eq(p, f.place));
          this.seen.add("a floor came back");
        }
      }
    }

    // 2. Sideways
    const dx = held.includes("right") - held.includes("left");
    if (dx) {
      const next = [this.player[0] + dx, this.player[1]];
      const crate = this.crates.findIndex((c) => eq(c, next));
      const door = this.doorsLeft.findIndex((d) => eq(d, next));
      if (crate >= 0) {
        const behind = [next[0] + dx, next[1]];
        const standing = this.solid(below(this.player));
        const creature = this.creatures().some((c) => eq(c.place, behind));
        if (!standing) this.seen.add("no push in the air");
        if (standing && creature && !this.solid(behind)) this.seen.add("a creature stops a crate");
        if (standing && !creature && !this.solid(behind)) {
          this.crates[crate] = behind;
          this.come(next);
          this.seen.add("pushed");
        }
      } else if (door >= 0) {
        if (this.keys) {
          this.keys--;
          this.doorsLeft.splice(door, 1);
          this.come(next);
          this.seen.add("opened a door");
        } else this.seen.add("no key");
      } else if (!this.solid(next)) this.come(next);
    }

    // 3. Up and down
    const fresh = held.includes("a") && !this.aBefore;
    if (held.includes("a") && this.hurtWithA) this.seen.add("a held since a hurt from the side");
    this.hurtWithA = this.hurt && fresh;
    if (held.includes("a") && this.steps === 1 && this.heldAtEnd) this.seen.add("a new game forgets a");
    this.aBefore = held.includes("a");
    if (!this.hurt) {
      if (this.speed >= 0 && this.solid(below(this.player))) {
        this.speed = fresh ? -2 : 0;
        if (held.includes("a") && !fresh) this.seen.add("a held on the ground");
      } else {
        this.speed = Math.min(2, this.speed + 1);
        if (fresh) this.seen.add("a pressed in the air");
      }
      const dy = Math.sign(this.speed);
      for (let n = Math.abs(this.speed); n > 0; n--) {
        const next = [this.player[0], this.player[1] + dy];
        if (this.solid(next)) {
          if (dy < 0) this.seen.add("bumped the head");
          this.speed = 0;
          break;
        }
        if (this.come(next, dy > 0) === "stomped" || this.hurt) break;
      }
    }
    if (!this.hurt) {
      const floor = this.floors.find((f) => eq(f.place, below(this.player)));
      if (floor && !floor.starts) floor.starts = this.steps;
    }

    // 4. Crates, the lowest first
    for (const crate of [...this.crates].sort((a, b) => b[1] - a[1])) {
      if (this.solid(below(crate))) continue;
      crate[1]++;
      if (MAP[crate[1]][crate[0]] === "^") this.seen.add("a crate covers spikes");
      if (eq(crate, this.player)) this.hit("a crate");
      const crushed = this.creatures().filter((c) => eq(c.place, crate));
      this.walkers = this.walkers.filter((c) => !crushed.includes(c));
      this.flyers = this.flyers.filter((c) => !crushed.includes(c));
      this.score += 50 * crushed.length;
      if (crushed.length) this.seen.add("crushed");
    }

    // 5. Stones
    this.stones = this.stones.filter((stone) => {
      for (let i = 0; i < 2; i++) {
        stone[1]++;
        if (this.solid(stone)) return false;
        if (eq(stone, this.player)) {
          this.hit("a stone");
          return false;
        }
      }
      return true;
    });

    // 6. Creatures
    for (const w of this.walkers) {
      if (!this.inView(w.place)) {
        this.seen.add("a walker sleeps");
        continue;
      }
      if (!this.solid(below(w.place))) {
        w.place = below(w.place);
        this.seen.add("a walker falls");
      } else if (this.steps % 2 === 0) {
        const next = [w.place[0] + w.way, w.place[1]];
        if (this.solid(next) || !this.solid(below(next))) w.way *= -1;
        else w.place = next;
      }
      if (eq(w.place, this.player)) this.hit("a creature");
    }
    for (const f of this.flyers) {
      if (!this.inView(f.place)) continue;
      const next = [f.place[0] + f.way, f.place[1]];
      if (this.solid(next) || Math.abs(next[0] - f.home) > 4) f.way *= -1;
      else f.place = next;
      if (eq(f.place, this.player)) this.hit("a creature");
      if (this.steps % 8 === 0 && this.player[1] > f.place[1] && Math.abs(this.player[0] - f.place[0]) <= 3 && !this.solid(below(f.place))) {
        this.seen.add("a stone was dropped");
        if (eq(below(f.place), this.player)) this.hit("a stone");
        else this.stones.push(below(f.place));
      }
    }

    // 7. Nest
    if (this.steps % 20 === 0 && this.inView(NEST)) {
      if (this.walkers.filter((w) => w.nest).length < 2) {
        this.walkers.push({ place: [...NEST], way: -1, nest: true });
        this.seen.add("the nest lets out a walker");
        if (eq(NEST, this.player)) {
          this.hit("a creature");
          this.seen.add("the nest hurts the player");
        }
      } else this.seen.add("the nest waits");
    }

    // 8. End
    if (this.hurt) {
      this.lives--;
      if (this.lives === 0) this.over = true;
      else {
        if (this.checkpoint) this.seen.add("back to a checkpoint");
        if (this.doorsLeft.length < 2) this.seen.add("back with a door open");
        this.putBack();
      }
    } else if (eq(this.player, EXIT)) {
      if (this.gems >= 10) {
        this.won = true;
        this.score += 50 * this.lives;
      } else this.seen.add("too few gems");
    }

    // 9. View
    const c = this.player[0];
    if (c - this.view < 6) this.view = c - 6;
    if (c - this.view > 9) this.view = c - 9;
    this.view = Math.min(48, Math.max(0, this.view));
  }
}

const view = (m) => ({
  steps: m.steps, lives: m.lives, score: m.score, gems: m.gems, keys: m.keys, doors: m.doorsLeft.length, checkpoint: m.checkpoint,
  column: m.player[0], row: m.player[1], speed: m.speed, view: m.view,
  crates: put(m.crates), walkers: put(m.walkers.map((w) => w.place)), flyers: put(m.flyers.map((f) => f.place)),
  stones: put(m.stones), dropped: put(m.dropped.map((d) => d.place)), gone: put(m.order), over: m.over, won: m.won,
});
const twin = (g) => new Steps(g, new Model(), view, EVERY);
const restart = { input: "b", change: (m) => (m.over || m.won) && m.restart() };

const HOLDS = { n: "none", l: "left", r: "right", a: "a", L: "left+a", R: "right+a" };
/** Scripts are written like "r4Rl2": hold right for 4 steps, right and a for 1, left for 2. */
async function play(t, script) {
  for (const [, letter, n] of script.matchAll(/([a-zA-Z])(\d*)/g)) await t.run(Number(n || 1), HOLDS[letter]);
}
const saw = (t, ...events) => events.forEach((e) => must(t.model.seen.has(e), `never seen: ${e}`));

const TO_FIRST = "r4Rr4Rr5Rr7"; // checkpoint 1
const TO_SECOND = "r4Rr4Rr5Rr4Rr5Rr4Rr2nr5Rr9"; // checkpoint 2, through the first door

/** What is in each square of the view. Nothing for a square with several things. */
function things(m) {
  const names = { "#": "rock", "^": "spikes", N: "the nest", X: "the exit" };
  const lists = {
    "a crate": m.crates, "a gem": [...m.gemsLeft, ...m.dropped.map((d) => d.place)], "a key": m.keysLeft, "a door": m.doorsLeft, "a stone": m.stones,
    "a walker": m.walkers.map((w) => w.place), "a flyer": m.flyers.map((f) => f.place), "the player": [m.player],
    "a crumbling floor": m.floors.filter((f) => !f.gone).map((f) => f.place),
    "the active checkpoint": CHECKPOINTS.filter((_, i) => i + 1 === m.checkpoint), "another checkpoint": CHECKPOINTS.filter((_, i) => i + 1 !== m.checkpoint),
  };
  const found = [];
  for (let c = m.view; c < m.view + 16; c++) for (let r = 0; r < 8; r++) {
    const here = Object.keys(lists).filter((name) => lists[name].some((p) => eq(p, [c, r])));
    if (names[MAP[r][c]]) here.push(names[MAP[r][c]]);
    if (here.length < 2) found.push({ c, r, name: here[0] ?? "an empty square" });
  }
  return found;
}
/** Compares whole squares, also with those of earlier pictures: one look must never stand for two kinds. */
function painter(g) {
  const known = new Map(), kinds = new Set();
  return {
    kinds,
    async check(m) {
      const look = await g.look();
      for (const { c, r, name } of things(m)) {
        const seen = look((c - m.view) * 20 + 10, 30 + r * 20, 20, 20);
        const other = known.get(seen);
        assert(!other || other === name, `${name} at ${c},${r} in step ${m.steps} should look different from ${other}`);
        known.set(seen, name);
        kinds.add(name);
      }
    },
  };
}

export const checks = {
  async "starts as in the map, and steps every 8 ticks"(g) {
    const t = twin(g);
    await t.start();
    const states = await g.trace(80);
    const steps = states.flatMap((s, i) => (i && s.steps !== states[i - 1].steps ? [i] : []));
    assert(steps.length >= 9 && steps.slice(1).every((x, i) => Math.abs(x - steps[i] - EVERY) <= 1), "there should be a step every 8 ticks");
  },
  async "runs, jumps, falls and bumps the head"(g) {
    const t = twin(g);
    await t.start();
    await play(t, "r4Rr2n3l9Ll3n2a9n2an2an3R9l4anan5");
    saw(t, "a held on the ground", "a pressed in the air", "bumped the head");
  },
  async "pushes crates, which fall, crush walkers and cover spikes"(g) {
    const t = twin(g);
    await t.start();
    await play(t, "r2Rr2Rr2l5Lr2Rrn17lrnrl2r3l2L");
    saw(t, "no push in the air", "pushed", "crushed", "a crate covers spikes");
  },
  async "does not push a crate against a creature"(g) {
    const t = twin(g);
    await t.start();
    await play(t, "r2Rr6nl2Llr2n13l2n3");
    saw(t, "a creature stops a crate");
  },
  async "stomps a walker, takes the dropped gem, and is hurt by spikes"(g) {
    const t = twin(g);
    await t.start();
    await play(t, "r4Rr2lr5n4");
    saw(t, "stomped a walker", "collected a dropped gem", "hurt by spikes");
  },
  async "lets a dropped gem disappear, and a new walker of the nest hurt the player"(g) {
    const t = twin(g);
    await t.start();
    await play(t, "r4Rr4Rr5Rr8Rnr3Rr3l2Ln3ln2");
    saw(t, "a dropped gem vanished", "the nest hurts the player");
  },
  async "crumbles floors, which come back when nothing is in the way"(g) {
    const t = twin(g);
    await t.start();
    await play(t, `${TO_FIRST}nL2r5Rl3R2aRn3R2rn8R2lrLl3Rnal4RaR2L4rlrRn4`);
    saw(t, "a walker falls", "a floor had to wait", "a floor came back");
  },
  async "has a nest with two walkers at most, and flyers that drop stones"(g) {
    const t = twin(g);
    await t.start();
    await play(t, "r4Rr4Rr5Rr10n4r6Rn2r6l4rl4n3l3n3Rl3r2Rl3n16an8an10an9r");
    saw(t, "the nest lets out a walker", "stomped a walker of the nest", "the nest waits", "a stone was dropped", "hurt by a stone", "back to a checkpoint", "a walker sleeps");
  },
  async "puts the cave back after a crate has hurt the player, but not what was taken"(g) {
    const t = twin(g);
    await t.start();
    await play(t, `${TO_SECOND}r3n3`);
    saw(t, "hurt by a crate", "back with a door open", "extra life");
  },
  async "goes back to an earlier checkpoint, and does nothing at the exit with few gems"(g) {
    const t = twin(g);
    await t.start();
    await play(t, `${TO_SECOND}l7Ll4Ll4nl8`);
    saw(t, "went back to an earlier checkpoint");
    await t.run(300);
    must(t.model.over, "still alive");
    await t.act(restart);
    t.model.seen.clear();
    await play(t, `${TO_SECOND}Rr3Lr4nr5n2`);
    saw(t, "too few gems");
  },
  async "stomps a flyer"(g) {
    const t = twin(g);
    await t.start();
    await play(t, `${TO_SECOND}Rr3Lr2l2n3ar3n6arLnrn`);
    saw(t, "stomped a flyer", "a stomp takes what lies there");
  },
  async "is won at the exit, and starts again from the beginning"(g) {
    const t = twin(g);
    await t.start();
    await play(t, "r2Rr7ar5Rr10Rr4Rr2nr5Rr9Rr3Lr4nRl3r8");
    must(t.model.won, "the script did not win");
    t.compare(await g.step(30, "right+a"));
    t.compare(await g.step(5));
    await t.act(restart);
    await play(t, "r5R2n3");
    saw(t, "a held since a hurt from the side");
  },
  async "is over without lives, and stays over if b was already down"(g) {
    const t = twin(g);
    await t.start();
    await endsWhileHeld(t, "b", EVERY);
    must(t.model.over, "not over");
    t.compare(await g.step(20, "right"));
    await t.act(restart);
    await play(t, "rlLln3r4");
    saw(t, "a hurt player takes nothing");
    await t.run(300, "a");
    must(t.model.over, "still alive");
    await t.act(restart);
    await play(t, "a9");
    saw(t, "a new game forgets a");
  },
  async "follows every rule in long random games"(g) {
    const t = twin(g);
    await t.start();
    for (const seed of [3, 11, 28]) {
      const { pick, chance } = chooser(seed);
      let way = "r";
      for (let i = 0; i < 130; i++) {
        if (t.model.over || t.model.won) await t.act(restart);
        if (chance(0.3)) way = pick(["r", "r", "r", "r", "l", "n"]);
        await play(t, chance(0.3) ? { r: "R", l: "L", n: "a" }[way] : way);
      }
    }
  },
  async "draws everything, and nothing that is gone"(g) {
    const t = twin(g);
    await t.start();
    const paint = painter(g);
    const show = () => paint.check(t.model);
    await play(t, "r4");
    await show();
    await play(t, "Rr4Rr5R");
    await show();
    await play(t, "r4Rr4");
    must(t.model.stones.length || t.model.flyers.length, "nothing flies");
    await show();
    await play(t, "rRr4R");
    must(t.model.order.length, "no floor is gone");
    await show();
    await play(t, "r2nr4");
    await show();
    await play(t, "rRr9");
    await show();
    await play(t, "Rr3Lr4nr2");
    await show();
    // On another way: a stone in the air.
    while (!t.model.over) await t.run(1, "right");
    await t.act(restart);
    await play(t, TO_FIRST);
    for (let i = 0; i < 40 && !t.model.stones.length; i++) await t.run(1);
    await show();
    for (const kind of ["rock", "spikes", "the nest", "the exit", "a crate", "a gem", "a key", "a door", "a stone", "a walker", "a flyer", "the player",
      "a crumbling floor", "the active checkpoint", "another checkpoint", "an empty square"]) must(paint.kinds.has(kind), `never drew ${kind}`);
  },
};
