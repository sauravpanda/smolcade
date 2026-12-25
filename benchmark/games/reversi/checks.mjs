import { tools } from "../../lib/score.mjs";
import { Twin, apart, byKind, chooser, must } from "../../lib/twin.mjs";
const { assert, near } = tools;

export const shape = { board: Array(36).fill("string"), turn: "string", black: "number", white: "number", passes: "number", winner: "string" };

const centre = (i) => [90 + 28 * (i % 6), 20 + 28 * Math.floor(i / 6)];
const other = { B: "W", W: "B" };
const CORNERS = [0, 5, 30, 35];

/** Squares are counted from 0 here. */
class Model {
  constructor() {
    this.seen = new Set();
    this.first = "W";
    this.restart();
  }
  restart() {
    this.board = Array(36).fill("");
    this.board[14] = this.board[21] = "W";
    this.board[15] = this.board[20] = "B";
    this.first = other[this.first];
    Object.assign(this, { turn: this.first, passes: 0, winner: "" });
  }
  caught(i, side) {
    if (this.board[i]) return [];
    const all = [];
    for (const dr of [-1, 0, 1]) for (const dc of [-1, 0, 1]) {
      const line = [];
      for (let r = Math.floor(i / 6) + dr, c = (i % 6) + dc; r >= 0 && r < 6 && c >= 0 && c < 6; r += dr, c += dc) {
        const disc = this.board[6 * r + c];
        if (disc === side) all.push(...line);
        if (disc !== other[side]) break;
        line.push(6 * r + c);
      }
    }
    return all;
  }
  moves(side) {
    return this.board.flatMap((_, i) => (this.caught(i, side).length ? [i] : []));
  }
  count(side) {
    return this.board.filter((d) => d === side).length;
  }
  move(i) {
    const side = this.turn;
    for (const k of [i, ...this.caught(i, side)]) this.board[k] = side;
    if (this.moves(other[side]).length) this.turn = other[side];
    else if (this.moves(side).length) {
      this.passes++;
      this.seen.add(`${other[side]} passes`);
    } else {
      const lead = this.count("B") - this.count("W");
      this.winner = lead > 0 ? "B" : lead < 0 ? "W" : "draw";
    }
  }
  touch(i) {
    if (!this.winner && this.turn === "B" && i >= 0 && this.caught(i, "B").length) this.move(i);
  }
  computer() {
    const moves = this.moves("W");
    const corner = CORNERS.find((i) => moves.includes(i));
    if (corner !== undefined) {
      const worth = (i) => this.caught(i, "W").length;
      if (CORNERS.some((i) => moves.includes(i) && worth(i) > worth(corner))) this.seen.add("a later corner catches more");
      return this.move(corner);
    }
    const most = Math.max(...moves.map((i) => this.caught(i, "W").length));
    this.move(moves.filter((i) => this.caught(i, "W").length === most).at(-1));
  }
}

const view = (m) => ({
  board: m.board, ...(!m.winner && { turn: m.turn }), black: m.count("B"), white: m.count("W"), passes: m.passes, winner: m.winner,
});
const twin = (g) => new Twin(g, new Model(), view);
const touch = (i) => ({
  name: `touching square ${i + 1}`, input: `@${centre(i).join(",")}`, change: (m) => m.touch(i),
});
const restart = { input: "a", change: (m) => m.restart() };

/** Waits for the computer, for as long as it is its turn. `passed` ticks are over already. */
async function wait(t, passed = 8) {
  while (!t.model.winner && t.model.turn === "W") {
    const discs = (s) => s.black + s.white;
    const before = discs(t.s);
    let ticks = passed;
    while (discs(t.s) === before && ticks < 40) {
      t.s = await t.g.step(1);
      ticks++;
    }
    near(ticks, 30, 5, "the ticks before the computer moves");
    t.model.computer();
    t.done.push("the computer's move");
    t.compare(t.s);
    passed = 0;
  }
}
async function play(t, seed) {
  const { pick } = chooser(seed);
  while (!t.model.winner) {
    await t.act(touch(pick(t.model.moves("B"))));
    await wait(t);
  }
}
/** Finds a random game, in the model alone, in which something happens. */
function gameWith(wanted, first) {
  for (let seed = 1; seed < 5000; seed++) {
    const { pick } = chooser(seed);
    const m = new Model();
    if (first === "W") m.restart();
    while (!m.winner) m.turn === "W" ? m.computer() : m.touch(pick(m.moves("B")));
    if (wanted(m)) return seed;
  }
  must(false, "no such game found");
}

export const checks = {
  async "starts with four discs and the player to move"(g) {
    await twin(g).start();
  },
  async "catches discs, and lets the computer answer"(g) {
    const t = twin(g);
    await t.start();
    await t.act(touch(8));
    await wait(t);
    for (let i = 0; i < 3; i++) {
      await t.act(touch(t.model.moves("B")[0]));
      await wait(t);
    }
  },
  async "ignores touches that are not allowed"(g) {
    const t = twin(g);
    await t.start();
    for (const i of [0, 14, 15, 35, 9]) await t.act(touch(i));
    must(t.model.count("B") === 2, "one of these is allowed");
    await t.act(touch(8));
    await t.act(touch(t.model.moves("B")[0] ?? 0));
    await wait(t, 16);
  },
  async "plays to the end, with passes on both sides"(g) {
    const t = twin(g);
    await t.start();
    await play(t, gameWith((m) => m.seen.has("B passes")));
    must(t.model.seen.has("B passes"), "the player never passed");
    await t.act(touch(0));
    await t.act(restart);
    await wait(t);
    await play(t, gameWith((m) => m.seen.has("W passes"), "W"));
    must(t.model.seen.has("W passes"), "the computer never passed");
  },
  async "finds every kind of winner"(g, restartGame) {
    for (const result of ["B", "W", "draw"]) {
      const t = twin(await restartGame(1));
      await t.start();
      await play(t, gameWith((m) => m.winner === result));
      must(t.model.winner === result, `not ended with ${result}`);
    }
  },
  async "starts again with a, taking turns to go first"(g) {
    const t = twin(g);
    await t.start();
    await t.act(touch(8));
    await t.act(restart);
    await wait(t);
    await t.act(touch(t.model.moves("B")[0]));
    await wait(t);
    await t.act(restart);
    must(t.model.turn === "B", "the third game");
    await t.act(touch(8));
    await wait(t);
  },
  async "takes the first corner, not the one that catches most"(g) {
    const t = twin(g);
    await t.start();
    await play(t, gameWith((m) => m.seen.has("a later corner catches more")));
    must(t.model.seen.has("a later corner catches more"), "no such corner");
  },
  async "draws the board, the discs and both numbers"(g) {
    const t = twin(g);
    await t.start();
    const check = () => apart(g, byKind(t.model.board, (d) => (d ? `a ${d} disc` : "an empty square"), (_, i) => centre(i)), 18);
    await check();
    assert((await g.drawn(36, 90, 72, 180)) > 0.0005, "the number of B discs should be drawn left of the board");
    assert((await g.drawn(284, 90, 72, 180)) > 0.0005, "the number of W discs should be drawn right of the board");
    await g.redraws([36, 90, 72, 180], () => t.act(touch(8)), "the number of B discs");
    await g.redraws([284, 90, 72, 180], () => wait(t), "the number of W discs");
    await check();
    await g.redraws([36, 90, 72, 180], () => t.act(restart), "the number of B discs");
  },
};
