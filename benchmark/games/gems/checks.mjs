import { tools } from "../../lib/score.mjs";
import { Twin, apart, byKind, chooser, must } from "../../lib/twin.mjs";
const { assert } = tools;

export const shape = { board: Array(36).fill("number"), selected: "number", score: "number", moves_left: "number", rounds: "number", over: "boolean" };

const START = [1, 2, 3, 4, 5, 1, 3, 4, 1, 2, 2, 3, 5, 5, 2, 1, 3, 4, 2, 1, 4, 4, 1, 5, 4, 3, 5, 1, 2, 2, 1, 2, 2, 3, 4, 1];
const NEW = [3, 1, 4, 1, 5, 2, 2, 5, 3, 4, 4, 2, 1, 5, 3, 3, 2, 4, 5, 1, 2, 3, 5];
const SIX = [0, 1, 2, 3, 4, 5];
const ROWS = SIX.map((r) => SIX.map((c) => 6 * r + c));
const COLUMNS = SIX.map((c) => SIX.map((r) => 6 * r + c));
const centre = (i) => [113 + 26 * (i % 6), 29 + 26 * Math.floor(i / 6)];
const beside = (i, k) => Math.abs((i % 6) - (k % 6)) + Math.abs(Math.floor(i / 6) - Math.floor(k / 6)) === 1;

function linesOf(board) {
  const lines = [];
  for (const row of [...ROWS, ...COLUMNS]) {
    let line = [];
    for (const i of [...row, -1]) {
      if (line.length && board[i] === board[line[0]]) line.push(i);
      else {
        if (line.length >= 3) lines.push(line);
        line = [i];
      }
    }
  }
  return lines;
}
function swapped(board, i, k) {
  const next = [...board];
  [next[i], next[k]] = [next[k], next[i]];
  return next;
}

/** Squares are counted from 0 here. */
class Model {
  constructor() {
    this.seen = new Set();
    this.restart();
  }
  restart() {
    Object.assign(this, { board: [...START], selected: -1, score: 0, movesLeft: 12, rounds: 0, used: 0 });
  }
  touch(i) {
    if (this.movesLeft === 0 || i < 0) return;
    if (this.selected < 0) this.selected = i;
    else if (this.selected === i) this.selected = -1;
    else if (!beside(i, this.selected)) this.selected = i;
    else {
      this.swap(this.selected, i);
      this.selected = -1;
    }
  }
  swap(i, k) {
    const next = swapped(this.board, i, k);
    if (!linesOf(next).length) return this.seen.add("no line");
    this.board = next;
    this.movesLeft--;
    this.rounds = 0;
    for (let lines; (lines = linesOf(this.board)).length; ) {
      this.rounds++;
      must(this.rounds < 50, "endless rounds");
      const gone = new Set(lines.flat());
      if (gone.size < lines.flat().length) this.seen.add("crossing lines");
      const long = lines.filter((l) => l.length >= 4).length;
      if (long) this.seen.add(this.rounds > 1 ? "long line in a later round" : "long line");
      this.score += 10 * this.rounds * gone.size + 20 * long;
      for (const column of COLUMNS) {
        const kept = column.filter((s) => !gone.has(s)).map((s) => this.board[s]);
        while (kept.length < 6) kept.unshift(NEW[this.used++ % NEW.length]);
        column.forEach((s, r) => (this.board[s] = kept[r]));
      }
    }
    if (this.rounds >= 2) this.seen.add("second round");
    if (this.used > NEW.length) this.seen.add("list starts again");
  }
  /** Every swap that makes a line. */
  swaps() {
    return SIX.flatMap((r) => SIX.flatMap((c) => [c < 5 && 1, r < 5 && 6].filter(Boolean).map((d) => [6 * r + c, 6 * r + c + d])))
      .filter(([i, k]) => linesOf(swapped(this.board, i, k)).length);
  }
}

const view = (m) => ({
  board: m.board, selected: m.selected + 1, score: m.score, moves_left: m.movesLeft, rounds: m.rounds, over: m.movesLeft === 0,
});
const twin = (g) => new Twin(g, new Model(), view);
const touch = (i) => ({
  name: i < 0 ? "touching outside the board" : `touching square ${i + 1}`,
  input: `@${(i < 0 ? [290, 100] : centre(i)).join(",")}`, change: (m) => m.touch(i),
});
const restart = { input: "a", change: (m) => m.restart() };

function choose(m, { pick, chance }) {
  const swap = pick(m.swaps());
  return chance(0.5) ? swap : [...swap].reverse();
}
async function play(t, seed, moves = 12) {
  const choices = chooser(seed);
  for (let i = 0; i < moves; i++) for (const square of choose(t.model, choices)) await t.act(touch(square));
}
/** Finds games, in the model alone, in which something happens and a move is always left. */
function gameWith(...wanted) {
  for (let seed = 1; seed < 20000; seed++) {
    const choices = chooser(seed);
    const m = new Model();
    while (m.movesLeft && m.swaps().length) for (const square of choose(m, choices)) m.touch(square);
    if (!m.movesLeft && wanted.every((w) => m.seen.has(w))) return seed;
  }
  must(false, `no game with ${wanted}`);
}

export const checks = {
  async "starts with the given gems"(g) {
    must(linesOf(START).length === 0, "the start has a line");
    await twin(g).start();
  },
  async "selects, changes its mind and tries swaps"(g) {
    const t = twin(g);
    await t.start();
    for (const i of [0, 0, 0, 14, 35, -1, 34, 34, -1, 5, 6, 6, 12, 11, 11]) await t.act(touch(i));
    const bad = SIX.map((c) => [c, c + 6]).find(([i, k]) => !linesOf(swapped(START, i, k)).length);
    for (const i of bad) await t.act(touch(i));
    must(t.model.seen.has("no line"), "the swap made a line");
  },
  async "counts a long touch once"(g) {
    const t = twin(g);
    await t.start();
    await t.act(touch(7), 40);
    await t.act(touch(7), 40);
  },
  async "removes lines, scores, and fills up from the list"(g) {
    const t = twin(g);
    await t.start();
    await play(t, 1, 3);
  },
  async "goes on for several rounds, with crossing and long lines"(g) {
    const t = twin(g);
    await t.start();
    await play(t, gameWith("second round", "crossing lines", "long line", "list starts again"));
  },
  async "ends after 12 moves, and starts again"(g) {
    const t = twin(g);
    await t.start();
    await play(t, gameWith("second round"));
    must(t.model.movesLeft === 0, "not over");
    for (const i of [3, 4]) await t.act(touch(i));
    await t.act(restart);
    await play(t, 5, 2);
    await t.act(touch(20));
    await t.act(restart);
    await play(t, 6, 2);
  },
  async "scores 20 for a long line in any round"(g) {
    const t = twin(g);
    await t.start();
    await play(t, gameWith("long line in a later round"));
  },
  async "draws the gems, the mark, the score and the moves"(g) {
    const t = twin(g);
    await t.start();
    const check = () => apart(g, byKind(t.model.board, (v) => `a gem of colour ${v}`, (_, i) => centre(i)), 12);
    await check();
    for (const i of [0, 14, 21, 35]) {
      await g.redraws([...centre(i), 28, 28], () => t.act(touch(i)), `gem ${i + 1}, which is selected,`);
      await g.redraws([...centre(i), 28, 28], () => t.act(touch(i)), `gem ${i + 1}, which is not selected any more,`);
    }
    await t.act(touch(0));
    must(!linesOf(swapped(START, 0, 1)).length, "this swap makes a line");
    await g.redraws([...centre(0), 28, 28], () => t.act(touch(1)), "a gem that is not selected any more");
    assert((await g.drawn(48, 90, 96, 180)) > 0.001, "the score and the moves should be drawn left of the board");
    await g.redraws([48, 90, 96, 180], () => play(t, 1, 3), "the score or the moves left");
    await check();
  },
};
