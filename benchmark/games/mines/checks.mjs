import { tools } from "../../lib/score.mjs";
import { Twin, apart, byKind, chooser, must } from "../../lib/twin.mjs";
const { assert } = tools;

export const shape = { cells: Array(63).fill("string"), flag_mode: "boolean", flags_left: "number", opens: "number", result: "string" };

const LAYOUTS = [
  ".........,.*....*..,.......*.,...*....*,*......*.,.....*...,..*....*.",
  "*...*....,........*,..*......,......*..,.*.......,....**...,*......*.",
].map((text) => [...text.replaceAll(",", "")].map((c) => c === "*"));
const centre = (i) => [80 + 20 * (i % 9), 40 + 20 * Math.floor(i / 9)];
const around = (i) => [-1, 0, 1].flatMap((dr) => [-1, 0, 1].map((dc) => [Math.floor(i / 9) + dr, (i % 9) + dc]))
  .filter(([r, c]) => r >= 0 && r < 7 && c >= 0 && c < 9).map(([r, c]) => 9 * r + c).filter((k) => k !== i);

/** Squares are counted from 0 here. */
class Model {
  constructor() {
    this.seen = new Set();
    this.game = -1;
    this.restart();
  }
  restart() {
    this.game++;
    this.mines = [...LAYOUTS[this.game % 2]];
    Object.assign(this, { cells: Array(63).fill(""), flagMode: false, opens: 0, result: "" });
  }
  number(i) {
    return around(i).filter((k) => this.mines[k]).length;
  }
  flags(i) {
    return around(i).filter((k) => this.cells[k] === "f").length;
  }
  open(i) {
    if (this.cells[i] !== "" || this.mines[i]) return;
    this.cells[i] = String(this.number(i));
    if (this.cells[i] !== "0") return;
    for (const k of around(i)) {
      if (this.cells[k] === "f") this.seen.add("flag in the way");
      this.open(k);
    }
  }
  flagsLeft() {
    return 10 - this.cells.filter((c) => c === "f").length;
  }
  touch(i) {
    if (this.result || i < 0) return;
    const cell = this.cells[i];
    if (this.flagMode) {
      if (cell === "f") this.cells[i] = "";
      else if (cell === "" && this.flagsLeft() > 0) this.cells[i] = "f";
      else if (cell === "") this.seen.add("no flags left");
      return;
    }
    if (cell === "f") return;
    let wanted = [i];
    if (cell !== "") {
      if (cell === "0" || Number(cell) !== this.flags(i)) return;
      wanted = around(i).filter((k) => this.cells[k] === "");
      if (!wanted.length) return;
      this.seen.add("opens around a number");
    } else if (this.mines[i] && this.opens === 0) {
      this.mines[this.mines.findIndex((m, k) => !m && k !== i)] = true;
      this.mines[i] = false;
    }
    this.opens++;
    const lost = wanted.some((k) => this.mines[k]);
    for (const k of wanted) this.open(k);
    if (lost) {
      this.result = "lost";
      this.mines.forEach((m, k) => m && this.cells[k] === "" && (this.cells[k] = "*"));
    } else if (this.cells.every((c, k) => this.mines[k] || (c !== "" && c !== "f"))) this.result = "won";
  }
  mode() {
    if (!this.result) this.flagMode = !this.flagMode;
  }
}

const view = (m) => ({ cells: m.cells, flag_mode: m.flagMode, flags_left: m.flagsLeft(), opens: m.opens, result: m.result });
const twin = (g) => new Twin(g, new Model(), view);
const touch = (i) => ({
  name: i < 0 ? "touching outside the field" : `touching square ${i + 1}`,
  input: `@${(i < 0 ? [30, 100] : centre(i)).join(",")}`, change: (m) => m.touch(i),
});
const mode = { input: "b", change: (m) => m.mode() };
const restart = { input: "a", change: (m) => m.restart() };
const all = Array.from({ length: 63 }, (_, i) => i);

async function touches(t, ...squares) {
  for (const i of squares) await t.act(touch(i));
}
/** Opens safe squares and flags mines, mostly by touching numbers, until the game is won. */
async function win(t, seed) {
  const { pick, chance } = chooser(seed);
  const m = t.model;
  while (!m.result) {
    const ready = all.filter((i) => Number(m.cells[i]) > 0 && m.flags(i) === m.number(i) && around(i).some((k) => m.cells[k] === ""));
    if (ready.length && !m.flagMode) await t.act(touch(pick(ready)));
    else if (chance(0.5) && m.opens) {
      const mine = pick(all.filter((i) => m.mines[i]));
      if (!m.flagMode) await t.act(mode);
      if (m.cells[mine] === "") await t.act(touch(mine));
      await t.act(mode);
    } else {
      if (m.flagMode) await t.act(mode);
      await t.act(touch(pick(all.filter((i) => !m.mines[i] && m.cells[i] === ""))));
    }
  }
  must(m.result === "won", "the game was lost");
}

export const checks = {
  async "starts closed, in open mode"(g) {
    await twin(g).start();
  },
  async "opens single squares and whole areas"(g) {
    const t = twin(g);
    await t.start();
    await touches(t, 1, 1, 4, 0, -1, 62, 36 + 3);
    must(t.model.cells.filter((c) => c !== "").length > 15, "too few squares open");
  },
  async "opens a square once, however long it is touched"(g) {
    const t = twin(g);
    await t.start();
    await t.act(mode);
    await t.act(touch(20), 40);
    await t.act(mode, 40);
    await t.act(touch(21), 40);
  },
  async "puts and takes flags, at most 10, and opens around them"(g) {
    const t = twin(g);
    await t.start();
    await t.act(mode);
    await touches(t, 3, 4, 3, 13, 40, 41, 42, 43, 44, 45, 46, 47, 48, 47, 48);
    must(t.model.seen.has("no flags left"), "flags never ran out");
    await t.act(mode);
    await touches(t, 3, 4, 5, 18, 62);
    must(t.model.seen.has("flag in the way"), "no area reached a flag");
    await t.act(mode);
    await touches(t, 5, 3, 4);
  },
  async "makes the first touch safe by moving the mine"(g) {
    const t = twin(g);
    await t.start();
    await touches(t, 10, 0, 1, 2, 9);
    must(t.model.mines[0] && !t.model.mines[10], "the mine did not move");
    await t.act(restart);
    await t.act(mode);
    await touches(t, 30);
    await t.act(mode);
    await touches(t, 0, 1, 2);
    must(t.model.mines[1] && !t.model.mines[0], "the second mine did not move");
  },
  async "is lost on a mine, and shows the others"(g) {
    const t = twin(g);
    await t.start();
    await touches(t, 1);
    await t.act(mode);
    await touches(t, 10, 40);
    await t.act(mode);
    await touches(t, 25);
    must(t.model.result === "lost", "not lost");
    await touches(t, 5, 10);
    await t.act(mode);
    await t.act(restart);
    await touches(t, 12, 20);
  },
  async "opens around a number, also when a flag is wrong"(g) {
    const t = twin(g);
    await t.start();
    await touches(t, 1);
    await touches(t, 1);
    await t.act(mode);
    await touches(t, 0);
    await t.act(mode);
    await touches(t, 1);
    must(t.model.result === "lost" && t.model.cells[2] !== "", "a wrong flag should lose and still open the rest");
  },
  async "is won in both layouts"(g) {
    const t = twin(g);
    await t.start();
    await win(t, 1);
    must(t.model.seen.has("opens around a number"), "never opened around a number");
    await touches(t, 10);
    await t.act(restart);
    await win(t, 2);
    await t.act(restart);
    await touches(t, 1, 4);
  },
  async "opens nothing around a number with too many flags"(g) {
    const t = twin(g);
    await t.start();
    await touches(t, 1);
    await t.act(mode);
    await touches(t, 0, 2);
    await t.act(mode);
    must(t.model.flags(1) === 2 && t.model.number(1) === 1, "there are not too many flags");
    await touches(t, 1);
  },
  async "starts in open mode, even if b is still down from before"(g) {
    const t = twin(g);
    await t.start();
    await t.act(mode);
    await t.act(mode);
    await touches(t, 1); // the first square opened never has a mine
    await touches(t, all.find((i) => t.model.mines[i]));
    must(t.model.result === "lost", "not lost");
    await g.step(4, "b");
    t.model.restart();
    t.done.push("b and then also a");
    await g.step(3, "b+a");
    t.compare(await g.step(4));
    await touches(t, 1);
  },
  async "draws the squares, the flags and the mines"(g) {
    const t = twin(g);
    await t.start();
    const names = { "": "a closed square", f: "a flag", "*": "a mine" };
    const check = () => apart(g, byKind(t.model.cells, (c) => names[c] ?? `an open square with number ${c}`, (_, i) => centre(i)), 14);
    await touches(t, 1, 4, 62);
    assert((await g.drawn(160, 15, 320, 30)) > 0.0005, "the flags left should be drawn above the field");
    await t.act(mode);
    await g.redraws([160, 15, 320, 30], () => touches(t, 10, 13), "the number of flags left");
    await check();
    await touches(t, 13);
    await t.act(mode);
    await touches(t, 25);
    must(t.model.result === "lost" && t.model.cells.includes("2"), "not lost, or no 2 is open");
    await check();
    const look = await g.look();
    const zeros = all.filter((i) => t.model.cells[i] === "0");
    must(zeros.length > 3, "too few squares with number 0");
    for (const i of zeros) assert(new Set(look(...centre(i), 10, 10).split(",")).size === 1, `nothing should be drawn on square ${i + 1}, which is open with number 0`);
  },
};
