import { tools } from "../../lib/score.mjs";
import { Twin, apart, byKind, chooser, must, endsWhileHeld, restartWhileHeld } from "../../lib/twin.mjs";
const { assert, same } = tools;

const square = ["number", "number"];
export const shape = {
  steps: "number", score: "number", lives: "number", scared: "number", player: square, ghosts: [square, square], dots_left: "number", over: "boolean", won: "boolean",
};

const MAZE = ["###########", "#o.......o#", "#.##.#.##.#", ".....G.....", "#.##.#.##.#", "#G...P....#", "###########"];
const WAYS = { up: [0, -1], left: [-1, 0], down: [0, 1], right: [1, 0] };
const BACK = { up: "down", down: "up", left: "right", right: "left" };
const HOMES = [[5, 3], [1, 5]];
const FACES = ["left", "right"];
const centre = ([c, r]) => [60 + 20 * c, 40 + 20 * r];
const wall = ([c, r]) => MAZE[r][c] === "#";
const next = ([c, r], way) => [(c + WAYS[way][0] + 11) % 11, r + WAYS[way][1]];
const equal = (a, b) => a[0] === b[0] && a[1] === b[1];
const distance = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;

class Model {
  constructor() {
    this.seen = new Set();
    this.restart();
  }
  restart() {
    const dots = new Map();
    MAZE.forEach((row, r) => [...row].forEach((x, c) => ".o".includes(x) && dots.set(`${c},${r}`, x)));
    Object.assign(this, { steps: 0, score: 0, lives: 3, scared: 0, dots, over: false, won: false });
    this.places();
  }
  places() {
    Object.assign(this, { player: [5, 5], faces: null, wish: null, ghosts: [...HOMES], ways: [...FACES] });
  }
  copy() {
    return Object.assign(Object.create(Model.prototype), this, { seen: new Set(), dots: new Map(this.dots), ghosts: [...this.ghosts], ways: [...this.ways] });
  }
  /** Returns true if the step ends here. */
  meet() {
    for (const i of [0, 1]) {
      if (!equal(this.ghosts[i], this.player)) continue;
      if (this.scared > 0) {
        this.score += 10;
        this.ghosts[i] = HOMES[i];
        this.kept = { [i]: this.ways[i] };
        this.ways[i] = FACES[i];
        this.seen.add("ghost caught");
        continue;
      }
      this.lives--;
      if (this.lives === 0) this.over = true;
      else this.places();
      return true;
    }
    return false;
  }
  moveGhost(i) {
    const from = this.ghosts[i];
    const open = Object.keys(WAYS).filter((way) => !wall(next(from, way)));
    const allowed = (faced) => (open.length > 1 ? open.filter((way) => way !== BACK[faced]) : open);
    let target = this.player;
    if (i === 1 && this.faces) target = target.map((v, k) => v + 2 * WAYS[this.faces][k]);
    const worth = this.scared > 0 ? (way) => -distance(next(from, way), this.player) : (way) => distance(next(from, way), target);
    const choose = (faced) => allowed(faced).reduce((a, b) => (worth(b) < worth(a) ? b : a));
    const best = choose(this.ways[i]);
    if (this.kept?.[i] && choose(this.kept[i]) !== best) this.seen.add("a caught ghost turns");
    if (this.kept?.[i]) this.kept = null;
    this.ways[i] = best;
    this.ghosts[i] = next(from, best);
  }
  step() {
    if (this.over || this.won) return;
    this.steps++;
    if (this.scared > 0) this.scared--;
    if (this.wish && !wall(next(this.player, this.wish))) this.faces = this.wish;
    if (this.faces && !wall(next(this.player, this.faces))) {
      const to = next(this.player, this.faces);
      if (Math.abs(to[0] - this.player[0]) > 1) this.seen.add("open end");
      this.player = to;
    }
    const dot = this.dots.get(String(this.player));
    if (dot) {
      this.dots.delete(String(this.player));
      this.score += dot === "o" ? 5 : 1;
      if (dot === "o") {
        this.scared = 15;
        this.ways = this.ways.map((way) => BACK[way]);
        this.seen.add("power dot");
      }
      if (!this.dots.size) return void (this.won = true);
    }
    if (this.meet()) return;
    if (this.scared === 0 || this.steps % 2 === 0) for (const i of [0, 1]) this.moveGhost(i);
    this.meet();
  }
}

const view = ({ steps, score, lives, scared, player, ghosts, dots, over, won }) => ({
  steps, score, lives, scared, player, ghosts, dots_left: dots.size, over, won,
});
const twin = (g) => new Twin(g, new Model(), view);
const press = (dir) => ({ input: dir, change: (m) => (m.wish = dir) });
const restart = { input: "a", change: (m) => (m.over || m.won) && m.restart() };

/** Looks ahead in the model for the press that keeps the player safe and eats the most. */
function best(model, depth = 9) {
  const look = (m, left) => {
    if (m.lives < model.lives) return -1000 + (depth - left);
    if (m.won) return 1000 + left;
    if (!left) {
      const near = Math.min(...[...m.dots.keys()].map((k) => distance(k.split(",").map(Number), m.player)));
      return m.score - near / 100;
    }
    const ways = Object.keys(WAYS).filter((way) => !wall(next(m.player, way)));
    return Math.max(...ways.map((way) => {
      const after = m.copy();
      after.wish = way;
      after.step();
      return look(after, left - 1) + (after.score - m.score) * left * 0.01;
    }));
  };
  const ways = Object.keys(WAYS).filter((way) => !wall(next(model.player, way)));
  const worth = ways.map((way) => {
    const m = model.copy();
    m.wish = way;
    m.step();
    return look(m, depth - 1);
  });
  return ways[worth.indexOf(Math.max(...worth))];
}
async function steps(t, ...turns) {
  for (const turn of turns) if (!t.model.over && !t.model.won) await t.step({ presses: turn.split(" ").filter(Boolean).map(press) });
}

export const checks = {
  async "starts in place, and steps every 15 ticks"(g) {
    const t = twin(g);
    await t.start();
    const states = await g.trace(100);
    const at = states.flatMap((s, i) => (i && s.steps !== states[i - 1].steps ? [i] : []));
    assert(at.length >= 6 && at.slice(1).every((x, i) => Math.abs(x - at[i] - 15) <= 1), "there should be a step every 15 ticks");
  },
  async "moves the ghosts while the player waits, and takes lives"(g) {
    const t = twin(g);
    await t.start();
    while (!t.model.over) await steps(t, "");
    must(t.model.lives === 0 && t.model.steps > 5, "over too soon");
    const s = await g.step(40, "left");
    same([s.steps, s.over], [t.model.steps, true], "steps and over while over");
    await t.act(restart, 3, 2);
    await steps(t, "", "left", "");
  },
  async "turns when it can, and goes on until a wall"(g) {
    const t = twin(g);
    await t.start();
    await steps(t, "up", "left", "up", "", "down left", "", "right up", "", "", "", "");
  },
  async "goes through the open ends"(g) {
    const t = twin(g);
    await t.start();
    const { pick } = chooser(2);
    for (let i = 0; i < 400 && !t.model.seen.has("open end"); i++) {
      if (t.model.over) await t.act(restart, 3, 2);
      const m = t.model;
      await steps(t, m.player[1] === 3 ? (m.player[0] < 5 ? "left" : "right") : pick(["up", "down", "left", "right"]));
    }
    must(t.model.seen.has("open end"), "never went through an open end");
    await steps(t, "", "up", "");
  },
  async "follows every rule in long random games"(g) {
    const t = twin(g);
    await t.start();
    const { pick, chance } = chooser(8);
    for (let i = 0; i < 200; i++) {
      if (t.model.over || t.model.won) await t.act(restart, 3, 2);
      await steps(t, chance(0.5) ? pick(["up", "down", "left", "right"]) : "");
    }
  },
  async "scares ghosts with a power dot, and catches them"(g) {
    const t = twin(g);
    await t.start();
    const { pick, chance } = chooser(2);
    for (let i = 0; i < 400 && !t.model.seen.has("a caught ghost turns"); i++) {
      if (t.model.over || t.model.won) await t.act(restart, 3, 2);
      await steps(t, chance(0.2) ? pick(["up", "down", "left", "right"]) : best(t.model, 7));
    }
    must(t.model.seen.has("power dot") && t.model.seen.has("a caught ghost turns"), "it never mattered which way a caught ghost faced");
    await steps(t, ..."          ".split(""));
  },
  async "is won when all dots are eaten"(g) {
    const t = twin(g);
    await t.start();
    for (let i = 0; i < 300 && !t.model.won && !t.model.over; i++) await steps(t, best(t.model));
    must(t.model.won, `the bot did not win, ${t.model.dots.size} dots left`);
    await g.step(40);
    await t.act(restart, 3, 2);
    await steps(t, "right", "");
  },
  async "starts a new game with ghosts that are not scared"(g) {
    const t = twin(g);
    await t.start();
    const names = { U: "up", D: "down", L: "left", R: "right" };
    for (const c of "DRUUUURLLRRRRRUURRRUDUURRRDDDDLLLURUDLLLLRUDUDUULLLDDRLLLLL") await steps(t, names[c]);
    must(t.model.won && t.model.scared > 0, "the game was not won with scared ghosts");
    await t.act(restart, 3, 2);
    await steps(t, "", "", "");
  },
  async "ignores buttons that were already down when a game ends or starts"(g) {
    const t = twin(g);
    await t.start();
    await endsWhileHeld(t, "a", 15);
    await restartWhileHeld(t, "up");
    await steps(t, "", "", "");
  },
  async "draws the maze, the dots, the player, the ghosts and the numbers"(g) {
    const t = twin(g);
    await t.start();
    const squares = Array.from({ length: 77 }, (_, i) => [i % 11, Math.floor(i / 11)]);
    const check = () => {
      const { dots, player, ghosts, scared } = t.model;
      const kind = (s) => {
        if (equal(s, player)) return "the player";
        if (ghosts.some((x) => equal(x, s))) return scared ? "a scared ghost" : "a ghost";
        return wall(s) ? "a wall" : { ".": "a dot", o: "a power dot" }[dots.get(String(s))] ?? "an empty square";
      };
      return apart(g, byKind(squares, kind, centre), 14);
    };
    await steps(t, "right", "");
    await check();
    assert((await g.drawn(160, 15, 320, 30)) > 0.001, "the score and the lives should be drawn above the maze");
    await g.redraws([160, 15, 320, 30], async () => {
      for (let i = 0; i < 60 && !t.model.scared; i++) await steps(t, best(t.model, 7));
    }, "the score");
    must(t.model.scared, "no power dot was eaten");
    await check();
    const look = await g.picture(...centre(t.model.ghosts[0]), 14, 14);
    const { lives } = t.model;
    await g.redraws([160, 15, 320, 30], async () => {
      while (t.model.lives === lives) await steps(t, "");
    }, "the score or the lives");
    assert((await g.picture(...centre(t.model.ghosts[0]), 14, 14)) !== look, "a scared ghost should have another colour");
  },
};
