import { tools } from "../../lib/score.mjs";
import { Twin, apart, byKind, chooser, must } from "../../lib/twin.mjs";
const { assert } = tools;

const square = ["number", "number"];
export const shape = {
  maze: Array(7).fill("string"), player: square, monsters: [square, square], turns: "number", score: "number", lives: "number", reach: "number", over: "boolean", won: "boolean",
};

const MAZE = ["###########", "#...x.....#", "#.#x#.#x#.#", "#..x..x...#", "#x#.#x#.#x#", "#....x..x.#", "###########"];
const WAYS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const POWER = ["3,2", "6,3"];
const GONE = [-1, -1];
const centre = ([c, r]) => [60 + 20 * c, 40 + 20 * r];
const equal = (a, b) => a[0] === b[0] && a[1] === b[1];

class Model {
  constructor() {
    this.seen = new Set();
    this.restart();
  }
  restart() {
    Object.assign(this, {
      maze: MAZE.map((row) => [...row]), bombs: [], player: [1, 1], monsters: [[9, 1], [1, 5]], ways: [-1, 1],
      turns: 0, score: 0, lives: 3, reach: 2, over: false, won: false,
    });
  }
  copy() {
    return Object.assign(Object.create(Model.prototype), this, {
      seen: new Set(), maze: this.maze.map((row) => [...row]), bombs: this.bombs.map((b) => ({ ...b })), monsters: [...this.monsters], ways: [...this.ways],
    });
  }
  bomb([c, r]) {
    return this.bombs.find((b) => equal(b.at, [c, r]));
  }
  blocked(at) {
    return "#x".includes(this.maze[at[1]][at[0]]) || !!this.bomb(at);
  }
  hit() {
    if (this.wasHit) return this.seen.add("hit twice");
    this.wasHit = true;
    this.lives--;
    this.player = [1, 1];
  }
  meet() {
    if (this.monsters.some((m) => equal(m, this.player))) {
      this.hit();
      this.seen.add("met a monster");
    }
  }
  press(button) {
    if (this.over || this.won) return button === "a" && this.restart();
    if (WAYS[button]) {
      const to = this.player.map((v, i) => v + WAYS[button][i]);
      if (this.blocked(to)) return this.seen.add("blocked");
      this.player = to;
      if (this.maze[to[1]][to[0]] === "+") {
        this.maze[to[1]][to[0]] = ".";
        this.reach++;
        for (const b of this.bombs) b.old = true;
        this.seen.add("power-up");
      }
    } else if (button === "a") {
      if (this.bombs.length === 2 || this.bomb(this.player)) return this.seen.add("no bomb");
      this.bombs.push({ at: this.player, left: 5 });
    }
    this.turns++;
    this.wasHit = false;
    this.meet();
    for (const b of this.bombs) b.left--;
    this.explode();
    this.monsters.forEach((m, i) => {
      if (equal(m, GONE)) return;
      const to = [m[0] + this.ways[i], m[1]];
      if (this.blocked(to)) this.ways[i] *= -1;
      else this.monsters[i] = to;
    });
    this.meet();
    this.over = this.lives === 0;
    this.won = !this.over && this.monsters.every((m) => equal(m, GONE));
  }
  explode() {
    const waiting = this.bombs.filter((b) => b.left === 0);
    const done = new Set(waiting);
    const covered = new Map();
    while (waiting.length) {
      const { at, old } = waiting.shift();
      covered.set(String(at), at);
      for (const way of Object.values(WAYS)) for (let n = 1; n <= this.reach; n++) {
        const to = at.map((v, i) => v + n * way[i]);
        const there = this.maze[to[1]][to[0]];
        if (there === "#") break;
        covered.set(String(to), to);
        if (old && n === this.reach && there === "x") this.seen.add("longer blast of an old bomb");
        const other = this.bomb(to);
        if (other && !done.has(other)) {
          done.add(other);
          waiting.push(other);
          if (other.left > 0) this.seen.add("chain");
        }
        if (there === "x") break;
      }
    }
    this.bombs = this.bombs.filter((b) => !done.has(b));
    for (const [key, [c, r]] of covered) if (this.maze[r][c] === "x") {
      this.maze[r][c] = POWER.includes(key) ? "+" : ".";
      this.score++;
    }
    this.monsters = this.monsters.map((m) => {
      if (!covered.has(String(m))) return m;
      this.score += 5;
      this.seen.add("monster destroyed");
      return GONE;
    });
    if (covered.has(String(this.player))) {
      this.hit();
      this.seen.add("own bomb");
    }
  }
}

const view = (m) => ({
  maze: m.maze.map((row, r) => row.map((x, c) => m.bomb([c, r])?.left ?? x).join("")),
  player: m.player, monsters: m.monsters, turns: m.turns, score: m.score, lives: m.lives, reach: m.reach, over: m.over, won: m.won,
});
const twin = (g) => new Twin(g, new Model(), view);
const press = (input) => ({ input, change: (m) => m.press(input) });
const BUTTONS = ["up", "down", "left", "right", "a", "b"];

async function presses(t, text) {
  const names = { U: "up", D: "down", L: "left", R: "right", A: "a", B: "b" };
  for (const letter of text) await t.act(press(names[letter]));
}
/** Finds random presses, in the model alone, after which something is true. */
function pressesFor(wanted, { length = 120, cautious = true } = {}) {
  for (let seed = 1; seed < 20000; seed++) {
    const { pick } = chooser(seed);
    let m = new Model();
    const list = [];
    while (list.length < length && !m.over && !m.won) {
      const button = pick(BUTTONS);
      const after = m.copy();
      after.seen = new Set(m.seen);
      after.press(button);
      if (cautious && after.lives < m.lives) {
        // Look for something safer, at random too.
        if (pick([0, 0, 0, 1])) continue;
      }
      list.push(button);
      m = after;
      if (wanted(m)) return list;
    }
  }
  must(false, "no such game found");
}
async function playFor(t, wanted, options) {
  for (const button of pressesFor(wanted, options)) await t.act(press(button));
  must(wanted(t.model), "the game went another way");
}

export const checks = {
  async "starts with everything in place"(g) {
    await twin(g).start();
  },
  async "moves in turns, once per press"(g) {
    const t = twin(g);
    await t.start();
    await presses(t, "ULRRRD");
    await t.act(press("left"), 40);
    await presses(t, "BB");
    must(t.model.seen.has("blocked"), "nothing was in the way");
    const s = await g.step(60);
    t.compare(s);
  },
  async "explodes bombs after 5 turns and destroys crates"(g) {
    const t = twin(g);
    await t.start();
    await presses(t, "RRAALLDDBBB");
    must(t.model.score > 0, "no crate was destroyed");
  },
  async "hurts the player with a bomb, but not twice"(g) {
    const t = twin(g);
    await t.start();
    await presses(t, "RABBBBLR");
    must(t.model.lives === 2 && t.model.seen.has("own bomb"), "the player was not hit once");
    await presses(t, "LABBBB");
  },
  async "sets off other bombs"(g) {
    const t = twin(g);
    await t.start();
    await playFor(t, (m) => m.seen.has("chain") && m.seen.has("no bomb"));
    await presses(t, "BB");
  },
  async "takes power-ups"(g) {
    const t = twin(g);
    await t.start();
    await playFor(t, (m) => m.seen.has("power-up"));
    await presses(t, "ABBBBB");
  },
  async "takes lives when a monster is met, until the game is over"(g) {
    const t = twin(g);
    await t.start();
    await playFor(t, (m) => m.over && m.seen.has("met a monster"), { cautious: false, length: 300 });
    await presses(t, "LRB");
    await presses(t, "ARRA");
  },
  async "is won when both monsters are destroyed"(g) {
    const t = twin(g);
    await t.start();
    await playFor(t, (m) => m.won, { length: 400 });
    await presses(t, "LRB");
    await presses(t, "ADDR");
  },
  async "stops every blast of a turn at a crate"(g) {
    const t = twin(g);
    await t.start();
    await presses(t, "RARBAB");
    must(t.model.monsters[0][0] === 6, "monster 1 is not where the second blast would reach it");
    await presses(t, "BBB");
  },
  async "hurts the player only once per turn"(g) {
    const t = twin(g);
    await t.start();
    await playFor(t, (m) => m.seen.has("hit twice"), { cautious: false });
    await presses(t, "BB");
  },
  async "lengthens the reach of bombs in the maze, and resets it in a new game"(g) {
    const t = twin(g);
    await t.start();
    await playFor(t, (m) => m.seen.has("longer blast of an old bomb"));
    for (let i = 0; i < 200 && !t.model.over; i++) await presses(t, i % 6 ? "B" : "A");
    must(t.model.over && t.model.reach > 2, "the game did not end");
    await presses(t, "ARABB");
  },
  async "draws the maze, the bombs, the monsters, the player and the numbers"(g, restart) {
    let t = twin(g);
    await t.start();
    const squares = Array.from({ length: 77 }, (_, i) => [i % 11, Math.floor(i / 11)]);
    const check = () => {
      const { maze, player, monsters } = view(t.model);
      const names = { "#": "a wall", x: "a crate", "+": "a power-up", ".": "an empty square" };
      const kind = (s) => {
        const letter = maze[s[1]][s[0]];
        // What is drawn on top of what is not described, so shared squares are left out.
        const here = [equal(s, player) && "the player", monsters.some((m) => equal(m, s)) && "a monster", letter !== "." && (names[letter] ?? `a bomb with ${letter}`)].filter(Boolean);
        return here.length > 1 ? undefined : here[0] ?? names["."];
      };
      return apart(g, byKind(squares, kind, centre), 14);
    };
    await check();
    assert((await g.drawn(160, 15, 320, 30)) > 0.001, "the score and the lives should be drawn above the maze");
    await presses(t, "RRALL");
    await check();
    await presses(t, "D");
    await check();
    const list = pressesFor((m) => m.maze.flat().includes("+") && m.score > 0);
    g = await restart(1);
    t = twin(g);
    await t.start();
    await g.redraws([160, 15, 320, 30], async () => {
      for (const button of list) await t.act(press(button));
    }, "the score");
    must(t.model.maze.flat().includes("+"), "no power-up was found");
    await check();
    // A power-up that was seen lying there must be gone once it is taken.
    const free = (m, at) => !equal(m.player, at) && !m.monsters.some((x) => equal(x, at)) && !m.bomb(at);
    const lying = (m) => POWER.map((p) => p.split(",").map(Number)).filter(([c, r]) => m.maze[r][c] === "+" && free(m, [c, r]));
    const taken = (m) => {
      m.lay = [...(m.lay ?? []), ...lying(m).map(String)];
      return m.lay.map((p) => p.split(",").map(Number)).find(([c, r]) => m.maze[r][c] === "." && free(m, [c, r]));
    };
    const buttons = pressesFor(taken);
    g = await restart(1);
    t = twin(g);
    await t.start();
    const looks = {};
    for (const button of buttons) {
      await t.act(press(button));
      for (const at of lying(t.model)) looks[at] ??= await g.picture(...centre(at), 14, 14);
      taken(t.model);
    }
    const place = taken(t.model);
    assert((await g.picture(...centre(place), 14, 14)) !== looks[place], `the power-up at ${place} should disappear when it is taken`);
  },
};
