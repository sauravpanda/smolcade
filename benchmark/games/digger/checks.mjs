import { tools } from "../../lib/score.mjs";
import { Steps, apart, byKind, endsWhileHeld, must } from "../../lib/twin.mjs";
const { assert } = tools;

export const shape = {
  steps: "number", score: "number", lives: "number", gems: "number", time: "number", player: "string",
  view: ["number", "number"], cave: Array(16).fill("string"), over: "boolean", won: "boolean",
};

const MAP = [
  "##############################",
  "#P::o:::::%:::::o::::::::*:::#",
  "#:::*:o:::%::*::::%%%%%%%%:::#",
  "#::::::o::::::::::%s.....%:::#",
  "#:o::::::::%%:::::o......o:*:#",
  "#:%%%:o:*::::::o:::%%%%%%::::#",
  "#:::::::::o:::::::::*::o:::::#",
  "#::......::::::o::::::::....:#",
  "#::.::::.:::*::::::%%%::.::.:#",
  "#::.:*::.:::::::o::::%::m::.:#",
  "#::....f.::%%:::*:::::::....:#",
  "#::::::::::::o::::::o::::::::#",
  "#:o:::*:::......::::*::::o:::#",
  "#::::o::::.::::.:::%%%%::*:::#",
  "#::*::::::m.....::::::::::::c#",
  "##############################",
];
const W = 30, H = 16, WAYS = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // up, right, down, left
const NAMES = ["up", "right", "down", "left"];
const NEED = 12, TIME = 240, BIG = 30;
class Model {
  constructor() { this.seen = new Set(); this.restart(); }
  restart() {
    Object.assign(this, { steps: 0, score: 0, lives: 3, over: false, won: false });
    this.newTry();
  }
  newTry() {
    this.cave = MAP.map((row) => [...row].map((kind) => ({ kind, ...("fm".includes(kind) && { way: 3 }) })));
    Object.assign(this, { gems: 0, time: TIME, player: [1, 1], view: [0, 0], lean: null, lostAt: null });
  }
  at(c, r) { return this.cave[r][c]; }
  kind(c, r) { return this.cave[r][c].kind; }
  move(c, r, c2, r2) {
    const thing = this.cave[r][c];
    this.cave[r2][c2] = thing;
    this.cave[r][c] = { kind: "." };
    return thing;
  }
  collect() {
    this.gems++;
    this.score += this.gems > NEED ? 20 : 10;
    if (this.gems === NEED) this.cave.flat().find((t) => t.kind === "c").kind = "E";
  }
  explode(c, r) {
    const gems = this.kind(c, r) === "m";
    const others = [];
    if (this.kind(c, r) !== "P") this.cave[r][c] = { kind: ".", since: 0 };
    for (let y = r - 1; y <= r + 1; y++) for (let x = c - 1; x <= c + 1; x++) {
      const old = this.at(x, y);
      if ("#cE".includes(old.kind)) { if (old.kind !== "#") this.seen.add(old.kind === "E" ? "open exit beside fire" : "closed exit beside fire"); continue; }
      if ("fm".includes(old.kind)) others.push([x, y]);
      if (old.kind === "P") {
        this.player = null;
        this.lives--;
        this.lostAt = this.steps;
      }
      if (old.kind === "+") {
        if (old.gems !== gems) this.seen.add("fires of both kinds");
        if (old.gems && !gems) this.seen.add("other fire on fire of a moth");
        if (old.since < this.steps) this.seen.add("fire on older fire");
      }
      if (!"fm".includes(old.kind)) this.cave[y][x] = { kind: "+", gems: gems || !!old.gems, since: this.steps };
      if (old.kind === "s") this.seen.add("slime burns");
      if (old.kind === "%") this.seen.add("brick burns");
    }
    for (const [x, y] of others) if ("fm".includes(this.kind(x, y))) { this.seen.add("chain"); this.explode(x, y); }
  }
  dig(held) {
    const ways = [0, 1, 2, 3].filter((i) => held.includes(NAMES[i]));
    const lean = this.lean;
    this.lean = null;
    if (lean !== null && (ways.length !== 1 || ways[0] !== lean || held.includes("a"))) this.seen.add("broke off a push");
    if (!this.player || ways.length !== 1) return;
    const [way] = ways, [dx, dy] = WAYS[way], [c, r] = this.player, [x, y] = [c + dx, r + dy];
    const target = this.at(x, y), stay = held.includes("a");
    if (":.*".includes(target.kind)) {
      if (target.kind === "*") { this.collect(); if (target.falling) this.seen.add("took a falling gem"); if (stay) this.seen.add("took a gem from beside"); if (this.gems > NEED) this.seen.add("extra gem"); }
      if (stay && target.kind === ":") this.seen.add("dug from beside");
      if (stay) this.cave[y][x] = { kind: "." };
      else { this.move(c, r, x, y); this.player = [x, y]; }
    } else if (target.kind === "E" && !stay) {
      this.move(c, r, x, y);
      this.player = [x, y];
      this.won = true;
      this.score += this.time;
    } else if (target.kind === "o" && !stay && dx && !target.falling && this.kind(x + dx, y) === ".") {
      if (lean === way) {
        this.move(x, y, x + dx, y);
        this.move(c, r, x, y);
        this.player = [x, y];
        this.seen.add("pushed");
        this.pushed = [this.steps, way];
      } else {
        this.lean = way;
        if (this.pushed?.[0] === this.steps - 1 && this.pushed[1] === way) this.seen.add("pushed on");
        if (lean !== null) this.seen.add("turned a push around");
      }
    } else if (target.kind === "o" && target.falling && !stay && dx && this.kind(x + dx, y) === ".") this.seen.add("against a falling boulder with room behind");
  }
  stone(c, r, thing) {
    const below = this.at(c, r + 1);
    if (below.kind === ".") {
      this.move(c, r, c, r + 1).falling = true;
      return;
    }
    if (thing.falling && "Pfm".includes(below.kind)) {
      this.seen.add(`${thing.kind} crushes ${below.kind}`);
      this.explode(c, r + 1);
      return;
    }
    if (below.kind === "%" || ("o*".includes(below.kind) && !below.falling)) {
      for (const dx of [-1, 1]) {
        if (this.kind(c + dx, r) === "." && this.kind(c + dx, r + 1) === ".") {
          if (dx < 0 && this.kind(c + 1, r) === "." && this.kind(c + 1, r + 1) === ".") this.seen.add("could roll both ways");
          this.move(c, r, c + dx, r).falling = true;
          this.seen.add(dx < 0 ? "rolls left" : "rolls right");
          return;
        }
      }
    } else if ("o*".includes(below.kind)) this.seen.add("on a falling one");
    if (thing.falling) this.seen.add("lands");
    thing.falling = false;
  }
  monster(c, r, thing) {
    const near = WAYS.map(([dx, dy]) => this.kind(c + dx, r + dy));
    if (near.includes("P") || near.includes("s")) {
      this.seen.add(`${thing.kind} meets ${near.includes("P") ? "P" : "s"}`);
      this.explode(c, r);
      return;
    }
    const turn = (thing.way + (thing.kind === "f" ? 3 : 1)) % 4;
    for (const way of [turn, thing.way]) {
      const [dx, dy] = WAYS[way];
      if (this.kind(c + dx, r + dy) === ".") {
        thing.way = way;
        this.move(c, r, c + dx, r + dy);
        return;
      }
    }
    thing.way = (thing.way + (thing.kind === "f" ? 1 : 3)) % 4;
  }
  slime() {
    const all = [];
    this.cave.forEach((row, r) => row.forEach((t, c) => t.kind === "s" && all.push([c, r])));
    if (!all.length) return;
    const free = ([c, r]) => WAYS.map(([dx, dy]) => [c + dx, r + dy]).find(([x, y]) => ".:".includes(this.kind(x, y)));
    if (!all.some(free)) {
      for (const [c, r] of all) this.cave[r][c] = { kind: "*" };
      this.seen.add("slime to gems");
    } else if (this.steps % 4 === 0) {
      let i = (this.steps / 4) % all.length;
      while (!free(all[i])) { i = (i + 1) % all.length; this.seen.add("growth passed on"); }
      const [x, y] = free(all[i]);
      this.cave[y][x] = { kind: "s" };
      all.push([x, y]);
      if (all.length >= BIG) {
        for (const [c, r] of all) this.cave[r][c] = { kind: "o" };
        this.seen.add("slime to boulders");
      }
    }
  }
  step(hold) {
    if (this.over || this.won) return;
    this.steps++;
    this.cave.forEach((row, r) => row.forEach((t, c) => {
      if (t.kind === "+" && t.since === this.steps - 3) this.cave[r][c] = { kind: t.gems ? "*" : "." };
    }));
    this.dig(hold.split("+"));
    if (!this.won) {
      for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
        const thing = this.at(c, r);
        if (thing.done === this.steps) continue;
        if ("o*fm".includes(thing.kind)) {
          thing.done = this.steps;
          if ("o*".includes(thing.kind)) this.stone(c, r, thing);
          else this.monster(c, r, thing);
        }
      }
      this.slime();
      if (this.player) {
        this.time--;
        if (this.time === 0) { this.seen.add("time is up"); this.explode(...this.player); }
      }
      if (this.lives === 0) this.over = true;
      else if (this.lostAt !== null && this.steps === this.lostAt + 5) { this.newTry(); this.seen.add("new try"); }
    }
    if (this.player) {
      const [c, r] = this.player, [x, y] = this.view, fit = (v, low, high, max) => Math.min(max, Math.max(0, v < low ? low : v > high ? high : v));
      this.view = [fit(x, c - 10, c - 5, 14), fit(y, r - 5, r - 2, 8)];
    }
  }
}

const view = (m) => ({
  steps: m.steps, score: m.score, lives: m.lives, gems: m.gems, time: m.time, player: m.player ? m.player.join() : "", view: m.view,
  cave: m.cave.map((row) => row.map((t) => t.kind).join("")), over: m.over, won: m.won,
});

const every = 8;
const twin = async (g) => {
  const t = new Steps(g, new Model(), view, every);
  await t.start();
  return t;
};
const again = (t) => t.act({ input: "b", change: (m) => (m.over || m.won) && m.restart() }, 3, 2);

/** Scripts have one letter per step. A capital letter holds `a` too, and x holds two directions. */
const HOLD = { ".": "none", u: "up", r: "right", d: "down", l: "left", U: "up+a", R: "right+a", D: "down+a", L: "left+a", x: "left+up", b: "b", A: "a" };
async function play(t, script, pictures = {}) {
  let n = 0;
  for (const letter of script) {
    await t.step({ hold: HOLD[letter] });
    await pictures[++n]?.();
  }
}
const reached = (t, ...events) => events.forEach((e) => must(t.model.seen.has(e), `never seen: ${e}`));

const WIN = "rrdrrdrdrrdrrrrdddrrrddrrrrddrrrrrdrruuuuuuuuuruuulllllllllldllllrrdrrddrdrrdlllur.udrrrrdrrdrddrrrdddd";
const CRUSHED = "rrddu.....rrddu.....rrddu";

/** Everything in the view must look like its kind, and no two kinds the same. */
async function looksRight(t) {
  const { cave, view: [left, top] } = t.model;
  const squares = Array.from({ length: 128 }, (_, i) => [i % 16, Math.floor(i / 16)]);
  const names = { ".": "an empty square", ":": "earth", "#": "steel", "%": "brick", o: "a boulder", "*": "a gem", P: "the player", c: "the closed exit", E: "the open exit", f: "a fly", m: "a moth", s: "slime", "+": "fire" };
  await apart(t.g, byKind(squares, ([c, r]) => names[cave[top + r][left + c].kind], ([c, r]) => [20 * c + 10, 20 * r + 30]), 20);
}

export const checks = {
  async "starts with the whole cave, and steps every 8 ticks"(g) {
    const t = await twin(g);
    await t.run(6);
    const states = await g.trace(80);
    const at = states.flatMap((s, i) => (i && s.steps !== states[i - 1].steps ? [i] : []));
    assert(at.length >= 9 && at.slice(1).every((x, i) => Math.abs(x - at[i] - 8) <= 1), "there should be a step every 8 ticks");
  },
  async "digs, collects and pushes boulders in two steps"(g, fresh) {
    const t = await twin(g);
    await play(t, "xAddrrrrUuurrDlldr.rRrxrrrllDUL");
    reached(t, "pushed", "broke off a push", "dug from beside", "took a gem from beside");
    const again = await twin(await fresh(1));
    await play(again, "drrrr.lll");
    reached(again, "pushed on");
    const early = await twin(await fresh(1));
    await play(early, "rrdrrll");
    reached(early, "against a falling boulder with room behind");
  },
  async "lets stones fall, roll off to the left first, and crush a moth"(g) {
    const t = await twin(g);
    await play(t, "rrdrrdrdrrrrdrrrrdrrrrrrrrdrrururLdLLluul.LLLLrrRRRRlxuuudd.");
    reached(t, "could roll both ways", "* crushes m", "rolls right");
  },
  async "explodes a moth beside the player, and starts a new try"(g) {
    const t = await twin(g);
    await play(t, "rrdrrdrdrrrrdrrrrdrrrrrrrrdrrururLUUUUUUUULx...ddddrxxDDDrUU.RuuuUUUUUUUUUUUllrDddRLLLLLrrrDDDD.dddrluuurrrlurrrrrdl");
    reached(t, "m meets P", "brick burns", "new try", "o crushes f");
  },
  async "passes explosions on, and gives gems where a moth took part"(g, fresh) {
    const t = await twin(g);
    await play(t, "xUxdrrrrrrrRRRRurruuxxxrrrrrrr.ddddddxxxxLuURluxxdRRddrxxrr...dddxlllLLldddRrrRRL.lRRDDDLuLxDDDDDDDLLLLLLlllrr", { 108: () => looksRight(t) });
    reached(t, "f meets P", "chain", "fires of both kinds");
    await t.run(6);
    const other = await twin(await fresh(1));
    await play(other, "rrdrrdrdrrLrrDdDrrrdrrrrrrrrrUdrrururdDDuuDlLURlDrruuUddd.dLDrLd");
    reached(other, "fire on older fire", "other fire on fire of a moth");
  },
  async "lets slime out, which sets off a fly and turns into boulders"(g) {
    const t = await twin(g);
    await play(t, "rrdrrurrrrddrrrrrrrrddRrrrr.dlxxllllddddddlllRurruuuuuuuDDxrrrrrrr.....dxdddddluUUUUrrr...dddlllllllUUUUUDDDRRdd.rrrrdRRRRRR..RlxxxRr");
    reached(t, "f meets s", "slime burns", "slime to boulders", "growth passed on");
  },
  async "turns closed in slime into gems, and ends a try when the time is up"(g) {
    const t = await twin(g);
    // The player waits beside the open exit until the time is up.
    await play(t, WIN.slice(0, 102));
    await t.run(146);
    reached(t, "slime to gems", "time is up", "open exit beside fire", "new try");
  },
  async "is won at the exit, and b starts everything again"(g) {
    const t = await twin(g);
    await play(t, WIN);
    must(t.model.won, "the script does not win");
    t.compare(await g.step(20, "right"));
    await again(t);
    await play(t, "rrdd");
  },
  async "is over after three lost lives, and b starts everything again"(g) {
    const t = await twin(g);
    await play(t, CRUSHED);
    must(t.model.over, "the script does not lose");
    t.compare(await g.step(20, "right+a"));
    await again(t);
    await play(t, "ddr");
  },
  async "ignores b during a game, and when it was already down at the end"(g) {
    const t = await twin(g);
    await play(t, "bb" + CRUSHED.slice(0, -1));
    must(t.model.lives === 1 && !t.model.over, "not in the last try");
    await endsWhileHeld(t, "b", every);
    await again(t);
    await play(t, "r");
  },
  async "follows every rule in long games, part 1"(g) {
    const t = await twin(g);
    await play(t, "rrdrrdrdrrrrdrrrrdrrrrrrrrdrrururL.LddddRxllllxxxxxxxxdddd.....uuullRLLLLLLLuurrrrRdrrrrrdddddldd.UUuDuuuuuUUddLLLrddddddxxxRRddrR..dUdUrdDDDDD", { 61: () => looksRight(t) });
    reached(t, "m meets s", "on a falling one", "closed exit beside fire", "o crushes P", "took a falling gem");
  },
  async "follows every rule in long games, part 2"(g) {
    const t = await twin(g);
    await play(t, "rrdrrdrdrrrrdrrrrdrrrrrrrrdrrururLuudUUUrrrrrruuxllldUrrdddddrrlrddxxru..lDDrrrrrruuuuurrDDDDD..xxxxLLLLLLrlllllrrrrRRRDxddddxxx.rduuu");
    reached(t, "* crushes P", "slime to gems");
  },
  async "draws everything, in the part of the cave that the view shows"(g) {
    const t = await twin(g);
    const texts = [160, 10, 320, 20];
    const before = await g.picture(...texts);
    // The view stands at (14, 7) after steps 34 and 101, so the exit is in the same place, closed and then open.
    let closed;
    const exit = () => g.picture(290, 170, 20, 20);
    await play(t, WIN.slice(0, 101), {
      8: () => looksRight(t),
      34: async () => {
        await looksRight(t);
        closed = await exit();
      },
      44: () => looksRight(t),
      101: () => looksRight(t),
    });
    must(t.model.kind(28, 14) === "E" && t.model.view.join() === "14,7", "the open exit is not in the view");
    assert((await exit()) !== closed, "the open exit should look different from the closed one");
    assert((await g.picture(...texts)) !== before, "the text above y = 20 should show the new gems, time and score");
  },
};
