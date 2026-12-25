import { tools } from "../../lib/score.mjs";
import { Twin, apart, byKind, chooser, must } from "../../lib/twin.mjs";
const { assert } = tools;

export const shape = { board: Array(16).fill("number"), score: "number", moves: "number", undos: "number", over: "boolean" };

const DIRS = ["up", "down", "left", "right"];
/** The squares of each line, starting at the side the tiles move to. */
function lines(dir) {
  return [0, 1, 2, 3].map((i) => [0, 1, 2, 3].map((k) => {
    const far = dir === "down" || dir === "right" ? 3 - k : k;
    return dir === "left" || dir === "right" ? 4 * i + far : 4 * far + i;
  }));
}

class Model {
  constructor() {
    this.seen = new Set();
    this.restart();
  }
  restart() {
    this.board = Array(16).fill(0);
    this.board[5] = this.board[10] = 2;
    this.board[6] = -1;
    Object.assign(this, { score: 0, moves: 0, history: [], over: false });
  }
  /** The board after a slide, and what the merges are worth. */
  slid(dir) {
    const board = [...this.board];
    let gain = 0;
    for (const line of lines(dir)) {
      const stone = line.findIndex((i) => board[i] === -1);
      for (const part of stone < 0 ? [line] : [line.slice(0, stone), line.slice(stone + 1)]) {
        const values = part.map((i) => board[i]).filter(Boolean);
        const out = [];
        while (values.length) {
          const v = values.shift();
          if (values[0] !== v) out.push(v);
          else {
            values.shift();
            out.push(2 * v);
            gain += 2 * v;
            if (values[0] === v) this.seen.add("three equal");
            if (values[0] === 2 * v) this.seen.add("no second merge");
          }
        }
        part.forEach((i, k) => (board[i] = out[k] ?? 0));
      }
    }
    return { board, gain };
  }
  changes(dir) {
    return this.slid(dir).board.join() !== this.board.join();
  }
  slide(dir) {
    if (!this.changes(dir)) return this.seen.add("ignored");
    const { board, score, moves } = this;
    this.history = [...this.history, { board, score, moves }].slice(-3);
    const next = this.slid(dir);
    this.board = next.board;
    this.score += next.gain;
    this.moves++;
    const empty = this.board.flatMap((v, i) => (v === 0 ? [i] : []));
    this.board[empty[(this.moves * 7) % empty.length]] = this.moves % 5 === 0 ? 4 : 2;
    this.over = !DIRS.some((d) => this.changes(d));
  }
  undo() {
    const last = this.history.pop();
    if (last) Object.assign(this, last, { over: false });
  }
}

const view = ({ board, score, moves, history, over }) => ({ board, score, moves, undos: history.length, over });
const slide = (dir) => ({ input: dir, change: (m) => m.slide(dir) });
const undo = { input: "b", change: (m) => m.undo() };
const restart = { input: "a", change: (m) => m.restart() };
const twin = (g) => new Twin(g, new Model(), view);

/** Plays at random until the game is over, or for `n` presses. */
async function play(t, seed, n) {
  const { pick } = chooser(seed);
  for (let i = 0; i < n && !t.model.over; i++) await t.act(slide(pick(DIRS)));
}

export const checks = {
  async "starts with two tiles and the stone"(g) {
    await twin(g).start();
  },
  async "slides, merges and adds tiles"(g) {
    const t = twin(g);
    await t.start();
    await play(t, 3, 45);
    must(t.model.moves > 25, "too few slides");
  },
  async "slides once per press"(g) {
    const t = twin(g);
    await t.start();
    await t.act(slide("left"), 40);
    await t.act(slide("up"), 40);
  },
  async "merges a tile only once per press, and never across the stone"(g) {
    const t = twin(g);
    await t.start();
    for (const seed of [7, 8, 9]) {
      await play(t, seed, 60);
      await t.act(restart);
    }
    for (const what of ["three equal", "no second merge", "ignored"]) must(t.model.seen.has(what), `never saw: ${what}`);
  },
  async "takes back up to three slides"(g) {
    const t = twin(g);
    await t.start();
    await t.act(undo);
    await play(t, 5, 12);
    for (let i = 0; i < 4; i++) await t.act(undo);
    await play(t, 6, 2);
    for (let i = 0; i < 3; i++) await t.act(undo);
    await play(t, 4, 10);
    await t.act(restart);
    await t.act(undo);
  },
  async "ends when nothing can move, and goes on after taking back"(g) {
    const t = twin(g);
    await t.start();
    await play(t, 21, 400);
    must(t.model.over, "the game never ended");
    for (const dir of DIRS) await t.act(slide(dir));
    await t.act(undo);
    must(!t.model.over, "still over after taking back");
    await play(t, 22, 3);
    await t.act(restart);
    await play(t, 23, 5);
  },
  async "shows the old score again after taking back"(g) {
    const t = twin(g);
    await t.start();
    while (!t.model.score) await t.act(slide(t.model.moves % 2 ? "up" : "left"));
    must(t.model.history.at(-1).score !== t.model.score, "the last slide did not score");
    await g.redraws([38, 90, 76, 180], () => t.act(undo), "the score");
  },
  async "draws the tiles, the stone and the score"(g) {
    const t = twin(g);
    await t.start();
    const place = (_, i) => [100 + 40 * (i % 4), 36 + 40 * Math.floor(i / 4)];
    const check = () => apart(g, byKind(t.model.board, (v) => (v === 0 ? "an empty square" : v < 0 ? "the stone" : `a tile of ${v}`), place), 30);
    await check();
    assert((await g.drawn(38, 90, 76, 180)) > 0.001, "the score should be drawn left of the board");
    await g.redraws([38, 90, 76, 180], () => play(t, 3, 25), "the score");
    must(t.model.score > 0 && Math.max(...t.model.board) >= 16, "too few merges");
    await check();
  },
};
