import { Twin, apart, byKind, chooser, must } from "../../lib/twin.mjs";

export const shape = { board: Array(36).fill("string"), turn: "string", selected: "number", quiet: "number", winner: "string" };

const row = (i) => Math.floor(i / 6);
const centre = (i) => [90 + 28 * (i % 6), 20 + 28 * row(i)];
const OUTSIDE = -1;

/** Squares are counted from 0 here, and from 1 in `state`. */
class Model {
  constructor() {
    this.seen = new Set();
    this.restart();
  }
  restart() {
    this.board = Array.from({ length: 36 }, (_, i) => ((row(i) + (i % 6)) % 2 === 0 ? "" : row(i) < 2 ? "b" : row(i) > 3 ? "w" : ""));
    Object.assign(this, { turn: "w", selected: -1, chain: false, quiet: 0, winner: "" });
  }
  owner(i) {
    return this.board[i].toLowerCase();
  }
  /** Where the piece on `i` could go, by steps (distance 1) or captures (distance 2). */
  reach(i, distance) {
    const piece = this.board[i];
    const forward = piece === "w" ? [-1] : piece === "b" ? [1] : [-1, 1];
    const found = [];
    for (const dr of forward) for (const dc of [-1, 1]) {
      const r = row(i) + dr * distance, c = (i % 6) + dc * distance;
      if (r < 0 || r > 5 || c < 0 || c > 5 || this.board[6 * r + c]) continue;
      const over = this.owner(6 * (row(i) + dr) + (i % 6) + dc);
      if (distance === 1 || (over && over !== piece.toLowerCase())) found.push(6 * r + c);
    }
    return found;
  }
  /** All allowed moves of the current player, as a map from square to targets. */
  allowed() {
    const own = this.chain ? [this.selected] : this.board.flatMap((_, i) => (this.owner(i) === this.turn ? [i] : []));
    for (const distance of [2, 1]) {
      const moves = new Map(own.map((i) => [i, this.reach(i, distance)]).filter(([, to]) => to.length));
      if (moves.size || this.chain) return moves;
    }
    return new Map();
  }
  touch(i) {
    if (this.winner) return this.restart();
    const moves = this.allowed();
    if (i >= 0 && !this.chain && moves.has(i)) this.selected = i;
    else if (this.selected >= 0 && moves.get(this.selected)?.includes(i)) this.move(this.selected, i);
    else if (!this.chain) this.selected = -1;
  }
  move(from, to) {
    const capture = Math.abs(row(from) - row(to)) === 2;
    const idle = this.board.some((_, i) => this.owner(i) === this.turn && !this.reach(i, 2).length && this.reach(i, 1).length);
    const piece = this.board[from];
    const crowned = (piece === "w" && row(to) === 0) || (piece === "b" && row(to) === 5);
    this.board[to] = crowned ? piece.toUpperCase() : piece;
    this.board[from] = "";
    if (capture) {
      this.board[(from + to) / 2] = "";
      this.quiet = 0;
    }
    if (piece !== piece.toLowerCase() && capture) this.seen.add("king captures");
    if (capture && this.reach(to, 2).length) {
      if (!crowned) {
        this.selected = to;
        this.chain = true;
        return this.seen.add("chain");
      }
      this.seen.add("crowned in the middle");
    }
    if (capture && idle) this.seen.add("another piece must capture");
    if (crowned) this.seen.add("king");
    if (!capture) this.quiet++;
    Object.assign(this, { selected: -1, chain: false, turn: this.turn === "w" ? "b" : "w" });
    if (!this.allowed().size) this.winner = this.turn === "w" ? "b" : "w";
    else if (this.quiet === 16) this.winner = "draw";
  }
}

const view = ({ board, turn, selected, quiet, winner }) => ({ board, ...(!winner && { turn }), selected: selected + 1, quiet, winner });
const twin = (g) => new Twin(g, new Model(), view);
const touch = (i) => ({
  name: i === OUTSIDE ? "touching outside the board" : `touching square ${i + 1}`,
  input: `@${(i === OUTSIDE ? [30, 90] : centre(i)).join(",")}`,
  change: (m) => m.touch(i),
});

/** One random allowed move. With `fuss`, also touches things that must do nothing. */
async function turn(t, { pick }, fuss) {
  const m = t.model;
  if (fuss && fuss.chance(0.4)) await t.act(touch(fuss.below(37) - 1));
  if (m.winner) return;
  const moves = m.allowed();
  const from = m.chain ? m.selected : pick([...moves.keys()]);
  if (!m.chain) await t.act(touch(from));
  if (fuss && m.chain) await t.act(touch(fuss.pick([OUTSIDE, m.board.findIndex((p) => p), 0])));
  if (fuss && !m.chain && fuss.chance(0.2)) await t.act(touch(from));
  await t.act(touch(pick(moves.get(from))));
}
async function play(t, seed, { fuss = false, turns = 300 } = {}) {
  const choices = chooser(seed), others = chooser(seed + 1);
  for (let i = 0; i < turns && !t.model.winner; i++) await turn(t, choices, fuss && others);
}
/** Finds random games in the model alone in which something happens. */
function gamesWith(wanted, from = 1) {
  for (let seed = from; seed < from + 5000; seed++) {
    const { pick } = chooser(seed);
    const m = new Model();
    while (!m.winner) {
      const moves = m.allowed();
      const square = m.chain ? m.selected : pick([...moves.keys()]);
      if (!m.chain) m.touch(square);
      m.touch(pick(moves.get(square)));
    }
    if (wanted(m)) return seed;
  }
  must(false, "no such game found");
}

export const checks = {
  async "starts with six men each and white to move"(g) {
    await twin(g).start();
  },
  async "selects and moves by touch"(g) {
    const t = twin(g);
    await t.start();
    for (const i of [0, 24, 25, OUTSIDE, 25, 27, 9, 30, 27, 27, 20, 20, 27, 8, 6, 13]) await t.act(touch(i));
    await play(t, 2, { fuss: true, turns: 14 });
  },
  async "counts a held or sliding touch once"(g) {
    const t = twin(g);
    await t.start();
    await t.act(touch(25), 30);
    await g.step(4, `@${centre(27).join(",")}`);
    t.model.touch(27);
    t.done.push("touching square 28 and sliding to square 21");
    t.compare(await g.step(6, `@${centre(20).join(",")}`));
  },
  async "makes captures come first, in chains"(g) {
    const t = twin(g);
    await t.start();
    await play(t, gamesWith((m) => m.seen.has("chain")), { fuss: true });
    must(t.model.seen.has("chain"), "no chain");
  },
  async "crowns kings, and ends the turn there"(g) {
    const t = twin(g);
    await t.start();
    for (const what of ["crowned in the middle", "king captures"]) {
      await play(t, gamesWith((m) => m.seen.has(what)));
      must(t.model.seen.has(what), `never saw: ${what}`);
      await t.act(touch(25));
    }
  },
  async "finds a winner and a draw, and starts again"(g) {
    const t = twin(g);
    await t.start();
    for (const result of ["w", "b", "draw"]) {
      await play(t, gamesWith((m) => m.winner === result, 100));
      must(t.model.winner === result, `not won by ${result}`);
      await t.act(touch(27));
      await t.act(touch(27));
      await t.act(touch(OUTSIDE));
    }
  },
  async "draws the board and the pieces"(g) {
    const t = twin(g);
    await t.start();
    const names = { w: "a white man", W: "a white king", b: "a black man", B: "a black king", "": "an empty dark square" };
    const check = () => apart(g, byKind(t.model.board, (p, i) => ((row(i) + (i % 6)) % 2 ? names[p] : "a light square"), (_, i) => centre(i)), 20);
    await check();
    const choices = chooser(gamesWith((m) => m.board.includes("W") && m.board.includes("b")));
    for (let i = 0; i < 300 && !t.model.board.includes("W"); i++) await turn(t, choices);
    must(!t.model.winner && t.model.selected < 0, "the game is over, or a piece is selected");
    await check();
  },
  async "selects only pieces with an allowed move"(g) {
    const t = twin(g);
    await t.start();
    const choices = chooser(gamesWith((m) => m.seen.has("another piece must capture")));
    let touched = 0;
    while (!t.model.winner) {
      const m = t.model;
      // Pieces that could step, if another piece did not have to capture.
      const idle = m.board.flatMap((_, i) => (m.owner(i) === m.turn && !m.allowed().has(i) && m.reach(i, 1).length ? [i] : []));
      for (const i of m.chain ? [] : idle) await t.act(touch(i));
      touched += idle.length;
      await turn(t, choices);
    }
    must(touched, "every piece had an allowed move");
  },
  async "is lost by a player whose pieces cannot move"(g) {
    const t = twin(g);
    await t.start();
    await play(t, gamesWith((m) => m.winner !== "draw" && m.board.some((_, i) => m.owner(i) === m.turn)));
    must(t.model.winner && t.model.board.some((_, i) => t.model.owner(i) === t.model.turn), "the loser has no pieces");
  },
  async "draws the K where the king is, not where it was"(g) {
    const t = twin(g);
    await t.start();
    /** A man stands where a king of its side stood before, and there is still such a king. */
    const ready = (m, were) => {
      m.board.forEach((p, i) => "WB".includes(p) && p && (were[i] = p));
      return m.selected < 0 && !m.winner && m.board.some((p, i) => p && were[i] === p.toUpperCase() && were[i] !== p && m.board.includes(were[i]));
    };
    let seed = 0;
    for (let found = false; !found; ) {
      must(++seed < 20000, "no such game found");
      const { pick } = chooser(seed), m = new Model(), were = {};
      while (!m.winner && !found) {
        const moves = m.allowed();
        const from = m.chain ? m.selected : pick([...moves.keys()]);
        if (!m.chain) m.touch(from);
        m.touch(pick(moves.get(from)));
        found = ready(m, were);
      }
    }
    const choices = chooser(seed), were = {};
    while (!ready(t.model, were)) await turn(t, choices);
    const names = { w: "a white man", W: "a white king", b: "a black man", B: "a black king" };
    await apart(g, byKind(t.model.board, (p) => names[p], (_, i) => centre(i)), 20);
  },
};
