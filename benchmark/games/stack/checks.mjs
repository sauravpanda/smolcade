import { tools } from "../../lib/score.mjs";
import { Twin, apart, byKind, chooser, must } from "../../lib/twin.mjs";
const { assert, near, same } = tools;

const square = ["number", "number"];
export const shape = { well: Array(12).fill("string"), kind: "string", piece: Array(4).fill(square), held: "string", rows: "number", score: "number", over: "boolean" };

const PIECES = {
  T: [[3, 0], [2, 0], [4, 0], [3, 1]], L: [[3, 0], [2, 0], [4, 0], [2, 1]], S: [[3, 0], [4, 0], [2, 1], [3, 1]],
  O: [[3, 0], [4, 0], [3, 1], [4, 1]], I: [[3, 0], [2, 0], [4, 0], [5, 0]], J: [[3, 0], [2, 0], [4, 0], [4, 1]],
  Z: [[3, 0], [2, 0], [3, 1], [4, 1]],
};
const ORDER = "TLSOIJZ";
const EMPTY = "........";
const centre = (c, r) => [111 + 14 * c, 13 + 14 * r];

class Model {
  constructor() {
    this.seen = new Set();
    this.restart();
  }
  restart() {
    Object.assign(this, { well: Array(12).fill(EMPTY), next: 0, held: "", rows: 0, score: 0, over: false, streak: false, canHold: true });
    this.appear(this.fromOrder());
  }
  copy() {
    return Object.assign(Object.create(Model.prototype), this, { seen: new Set() });
  }
  fromOrder() {
    return ORDER[this.next++ % 7];
  }
  appear(kind) {
    this.kind = kind;
    this.piece = PIECES[kind];
    if (!this.free(this.piece)) this.over = true;
  }
  free(piece) {
    return piece.every(([c, r]) => c >= 0 && c < 8 && r < 12 && (r < 0 || this.well[r][c] === "."));
  }
  try(dc, dr, piece = this.piece) {
    const moved = piece.map(([c, r]) => [c + dc, r + dr]);
    if (!this.free(moved)) return false;
    this.piece = moved;
    return true;
  }
  turn() {
    if (this.kind === "O") return;
    const [x, y] = this.piece[0];
    const turned = this.piece.map(([c, r]) => [x - (r - y), y + (c - x)]);
    if (this.try(0, 0, turned)) return;
    if ([-1, 1].every((d) => this.free(turned.map(([c, r]) => [c + d, r])))) this.seen.add("could turn on both sides");
    if (this.try(-1, 0, turned) || this.try(1, 0, turned)) this.seen.add("moved aside to turn");
    else this.seen.add("cannot turn");
  }
  down() {
    if (!this.try(0, 1)) this.fix();
  }
  fix() {
    const above = this.piece.some(([, r]) => r < 0);
    const well = this.well.map((row) => [...row]);
    for (const [c, r] of this.piece) if (r >= 0) well[r][c] = this.kind;
    const kept = well.map((row) => row.join("")).filter((row) => row.includes("."));
    const full = 12 - kept.length;
    this.well = [...Array(full).fill(EMPTY), ...kept];
    this.rows += full;
    if (full) this.score += [0, 1, 3, 5, 8][full] + (this.streak ? 2 : 0);
    if (full && this.streak) this.seen.add("twice in a row");
    if (full > 1) this.seen.add("several rows");
    this.streak = full > 0;
    this.canHold = true;
    if (above) {
      this.over = true;
      this.seen.add(full ? "fixed above the top with a full row" : "fixed above the top");
    } else this.appear(this.fromOrder());
  }
  press(button) {
    if (this.over) return button === "a" && this.restart();
    if (button === "left") this.try(-1, 0);
    else if (button === "right") this.try(1, 0);
    else if (button === "up") this.turn();
    else if (button === "down") this.down();
    else if (button === "a") {
      while (this.try(0, 1));
      this.fix();
    } else if (this.canHold) {
      const kind = this.held;
      this.held = this.kind;
      this.canHold = false;
      this.appear(kind || this.fromOrder());
    }
  }
}

const sorted = (piece) => [...piece].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
const view = (m) => ({
  ...(!m.over && { well: m.well, kind: m.kind, piece: sorted(m.piece) }), held: m.held, rows: m.rows, score: m.score, over: m.over,
});
const twin = (g) => new Twin(g, new Model(), view);

/** Presses take 5 ticks, so up to 10 of them fit before a new piece falls by itself. */
async function press(t, ...buttons) {
  for (const input of buttons) await t.act({ input, change: (m) => m.press(input) }, 3, 2);
}
/** The same, as letters. */
const keys = (t, text) => press(t, ...[...text].map((c) => ({ U: "up", D: "down", L: "left", R: "right", A: "a", B: "b" })[c]));
/** The presses that put the falling piece in the best place. */
function plan(model) {
  let best;
  for (let turns = 0; turns < 4; turns++) for (let shift = -4; shift <= 5; shift++) {
    const m = model.copy();
    const buttons = [...Array(turns).fill("up"), ...Array(Math.abs(shift)).fill(shift < 0 ? "left" : "right"), "a"];
    for (const b of buttons) m.press(b);
    let holes = 0, height = 0;
    for (let c = 0; c < 8; c++) {
      const top = m.well.findIndex((row) => row[c] !== ".");
      if (top < 0) continue;
      height += (12 - top) ** 1.5;
      for (let r = top; r < 12; r++) if (m.well[r][c] === ".") holes++;
    }
    const value = (m.over ? -1000 : 0) + 4 * (m.score - model.score) - 8 * holes - height;
    if (!best || value > best.value) best = { value, buttons };
  }
  return best.buttons;
}

export const checks = {
  async "starts with an empty well and a T"(g) {
    await twin(g).start();
  },
  async "moves and turns pieces, once per press"(g) {
    const t = twin(g);
    await t.start();
    await press(t, "right", "up", "up", "up", "left", "left", "a");
    await press(t, "left", "left", "left", "up", "right", "a");
    await press(t, "up", "down", "down", "up", "a");
    await press(t, "up", "right", "right", "right", "right", "a");
    await t.act({ input: "left", change: (m) => m.press("left") }, 30, 2);
  },
  async "moves a piece aside to turn it at the sides"(g) {
    const t = twin(g);
    await t.start();
    const { pick } = chooser(5);
    for (let i = 0; i < 60 && !["moved aside to turn", "cannot turn"].every((w) => t.model.seen.has(w)); i++) {
      if (t.model.over) await press(t, "a");
      const side = pick(["left", "right"]);
      await press(t, "down", "up", side, side, side, side, "up", "up", "a");
    }
    must(t.model.seen.has("moved aside to turn") && t.model.seen.has("cannot turn"), "never moved aside");
  },
  async "falls by itself every 60 ticks, and is fixed at the bottom"(g) {
    const t = twin(g);
    await t.start();
    let states = await g.trace(130);
    const top = (s) => s.piece[0][1];
    const falls = states.flatMap((s, i) => (i && top(s) !== top(states[i - 1]) ? [i] : []));
    same(falls.length, 2, "the number of falls in 131 ticks");
    near(falls[0], 59, 4, "the tick of the first fall");
    near(falls[1] - falls[0], 60, 1, "the ticks between falls");
    // `down` starts the 60 ticks again, moving sideways does not.
    await g.step(20);
    await g.step(4, "down");
    states = await g.trace(70, "left");
    const next = states.findIndex((s, i) => i && top(s) !== top(states[i - 1]));
    near(next, 56, 4, "the ticks from pressing down to the next fall");
  },
  async "is fixed by down only when it cannot go lower"(g) {
    const t = twin(g);
    await t.start();
    for (let i = 0; i < 14; i++) await press(t, "down");
    must(t.model.kind === "L", "the T is still falling");
  },
  async "removes full rows and scores them"(g) {
    const t = twin(g);
    await t.start();
    for (let i = 0; i < 60 && t.model.rows < 14; i++) await press(t, ...plan(t.model));
    must(t.model.rows >= 8 && t.model.seen.has("twice in a row") && t.model.seen.has("several rows"), `only ${t.model.rows} rows, ${[...t.model.seen]}`);
  },
  async "holds one piece at a time"(g) {
    const t = twin(g);
    await t.start();
    await press(t, "up", "b", "b", "left", "a");
    await press(t, "b", "b", "right", "right", "a");
    await press(t, "b", "a");
    await press(t, "a", "b", "up", "b", "a");
  },
  async "ends at the top, and starts again with a"(g) {
    const t = twin(g);
    await t.start();
    while (!t.model.over) await press(t, "a");
    await press(t, "left", "b", "down", "a", "left", "b");
    // This time with pieces that are turned at the top.
    while (!t.model.over) await press(t, "up", "a");
    await press(t, "a", "right", "a");
  },
  async "ends when b brings a piece that has no room"(g) {
    const t = twin(g);
    await t.start();
    await keys(t, "AABAAALAB");
    must(t.model.over, "the piece had room");
    await keys(t, "ABA");
  },
  async "tries the left before the right when a turn is blocked"(g) {
    const t = twin(g);
    await t.start();
    await keys(t, "AAAALADUUAU");
    must(t.model.seen.has("could turn on both sides"), "only one side was free");
  },
  async "starts the 60 ticks again for a piece that appears"(g) {
    const t = twin(g);
    await t.start();
    await g.step(29);
    await press(t, "b");
    const states = await g.trace(70);
    const top = (s) => s.piece[0][1];
    near(states.findIndex((s) => top(s) !== top(t.s)), 55, 4, "the ticks from b to the first fall of the next piece");
  },
  async "ends when a piece is fixed above the top, even if it fills a row"(g) {
    const t = twin(g);
    await t.start();
    await keys(t, "UUURRAUURRAUUAUULLARARRRRRAUULLLAAUUURRRRAUUURRRRAUUULLLAUURRALLAURRAUUULLLLA");
    must(t.model.over && t.model.seen.has("fixed above the top with a full row"), "no such end");
  },
  async "draws the well, the pieces and the score"(g) {
    const t = twin(g);
    await t.start();
    const squares = Array.from({ length: 96 }, (_, i) => [i % 8, Math.floor(i / 8)]);
    const check = () => {
      const falling = t.model.piece.map(String);
      return apart(g, byKind(squares, ([c, r]) => (falling.includes(`${c},${r}`) || t.model.well[r][c] !== "." ? "a filled square" : "an empty square"), ([c, r]) => centre(c, r)), 8);
    };
    // The piece is at the top. Below it only the well is there: its squares, or a line around it.
    assert((await g.drawn(160, 109, 120, 134)) > 0.002, "the well should be drawn");
    const left = [50, 90, 100, 180];
    await press(t, "a");
    await check();
    assert((await g.drawn(...left)) > 0.0005, "the score should be drawn left of the well");
    await g.redraws(left, () => press(t, "b"), "the letter of the held piece");
    await g.redraws(left, async () => {
      while (!t.model.score) await press(t, ...plan(t.model));
    }, "the score");
    await check();
    // The new game holds nothing, so the letter must be gone until b holds the same piece again.
    while (!t.model.over) await press(t, "a");
    await press(t, "a", "b");
    const { held } = t.model;
    while (!t.model.over) await press(t, "a");
    must(held && t.model.held === held, "the old game did not hold its first piece");
    await press(t, "a");
    await g.redraws(left, () => press(t, "b"), "the letter of the held piece in a new game");
  },
};
