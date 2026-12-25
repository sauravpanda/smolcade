import { tools } from "../../lib/score.mjs";
import { Twin, apart, byKind, chooser, must } from "../../lib/twin.mjs";
const { assert } = tools;

export const shape = { houses: Array(10).fill("number"), stores: ["number", "number"], turn: "number", extra: "number", can_undo: "boolean", winner: "number" };

const centre = (i) => (i < 5 ? [80 + 40 * i, 130] : [240 - 40 * (i - 5), 50]);
const STORE = [5, 11];
const OUTSIDE = -1;

/** Houses are counted from 0 here. The ring has 12 places: 0-4, store 5, 6-10, store 11. */
class Model {
  constructor() {
    this.seen = new Set();
    this.first = 1;
    this.restart();
  }
  restart() {
    this.first = 1 - this.first;
    Object.assign(this, { ring: [4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 0], turn: this.first, extra: 0, winner: 0, before: null });
  }
  own(player) {
    return [0, 1, 2, 3, 4].map((i) => i + 6 * player);
  }
  touch(house) {
    if (this.winner) return this.restart();
    const from = house < 0 ? -1 : house < 5 ? house : house + 1;
    if (!this.own(this.turn).includes(from) || !this.ring[from]) return;
    const { ring, turn, extra, winner } = this;
    this.before = { ring, turn, extra, winner };
    this.ring = [...ring];
    let seeds = this.ring[from], at = from;
    this.ring[from] = 0;
    if (extra) this.seen.add("extra move used");
    if (seeds >= 11) this.seen.add("all the way round");
    while (seeds) {
      at = (at + 1) % 12;
      if (at === from || at === STORE[1 - turn]) continue;
      this.ring[at]++;
      seeds--;
    }
    if (this.own(turn).includes(at) && this.ring[at] === 1) {
      const across = 10 - at;
      this.seen.add(this.ring[across] ? "capture" : "nothing to capture");
      if (this.ring[across]) {
        this.ring[STORE[turn]] += 1 + this.ring[across];
        this.ring[at] = this.ring[across] = 0;
      }
    }
    if (at === STORE[turn] && extra < 2) this.extra++;
    else {
      if (at === STORE[turn]) this.seen.add("too many extra moves");
      this.extra = 0;
      this.turn = 1 - turn;
    }
    if (![0, 1].some((p) => this.own(p).every((i) => !this.ring[i]))) return;
    for (const p of [0, 1]) for (const i of this.own(p)) {
      this.ring[STORE[p]] += this.ring[i];
      this.ring[i] = 0;
    }
    const lead = this.ring[5] - this.ring[11];
    this.winner = lead > 0 ? 1 : lead < 0 ? 2 : 3;
  }
  undo() {
    if (this.before) Object.assign(this, this.before, { before: null });
  }
  choices() {
    return this.own(this.turn).filter((i) => this.ring[i]).map((i) => (i < 5 ? i : i - 1));
  }
}

const view = ({ ring, turn, extra, before, winner }) => ({
  houses: [...ring.slice(0, 5), ...ring.slice(6, 11)], stores: [ring[5], ring[11]],
  ...(!winner && { turn: turn + 1, extra }), can_undo: before !== null, winner,
});
const twin = (g) => new Twin(g, new Model(), view);
const touch = (i) => ({
  name: i < 0 ? "touching beside the houses" : `touching house ${i + 1}`,
  input: `@${(i < 0 ? [160, 90] : centre(i)).join(",")}`, change: (m) => m.touch(i),
});
const undo = { input: "b", change: (m) => m.undo() };

async function play(t, seed) {
  const { pick } = chooser(seed);
  while (!t.model.winner) await t.act(touch(pick(t.model.choices())));
}
/** Finds a random game, in the model alone, in which something happens. */
function gameWith(wanted, second = false) {
  for (let seed = 1; seed < 20000; seed++) {
    const { pick } = chooser(seed);
    const m = new Model();
    if (second) m.restart();
    while (!m.winner) m.touch(pick(m.choices()));
    if (wanted(m)) return seed;
  }
  must(false, "no such game found");
}

export const checks = {
  async "starts with 4 seeds in every house"(g) {
    await twin(g).start();
  },
  async "sows from your own houses only"(g) {
    const t = twin(g);
    await t.start();
    for (const i of [7, OUTSIDE, 0, 0, 5, 9]) await t.act(touch(i));
    await t.act(touch(t.model.choices()[0]), 40);
  },
  async "gives extra moves, but no more than 2 in a row"(g) {
    const t = twin(g);
    await t.start();
    await play(t, gameWith((m) => m.seen.has("too many extra moves")));
  },
  async "captures only when there is something across"(g) {
    const t = twin(g);
    await t.start();
    await play(t, gameWith((m) => m.seen.has("capture") && m.seen.has("nothing to capture")));
  },
  async "skips the house the seeds came from"(g) {
    const t = twin(g);
    await t.start();
    await play(t, gameWith((m) => m.seen.has("all the way round")));
  },
  async "takes back one sowing"(g) {
    const t = twin(g);
    await t.start();
    await t.act(undo);
    const { pick } = chooser(4);
    for (let i = 0; i < 12; i++) {
      await t.act(touch(pick(t.model.choices())));
      if (i % 3) await t.act(undo);
      if (i % 3 === 2) await t.act(undo);
    }
  },
  async "finds every kind of winner, also after taking back the end"(g) {
    const t = twin(g);
    await t.start();
    let second = false;
    for (const winner of [1, 2, 3]) {
      await play(t, gameWith((m) => m.winner === winner, second));
      must(t.model.winner === winner, `not ended with ${winner}`);
      await t.act(undo);
      must(!t.model.winner, "taking back the end did not go on");
      await play(t, 1);
      await t.act(touch(winner === 2 ? 2 : OUTSIDE));
      await t.act(undo);
      second = !second;
    }
  },
  async "takes back a sowing that used up an extra move"(g) {
    const t = twin(g);
    await t.start();
    const { pick } = chooser(gameWith((m) => m.seen.has("extra move used")));
    let done = 0;
    while (!t.model.winner) {
      const { extra } = t.model;
      const house = pick(t.model.choices());
      await t.act(touch(house));
      if (!extra || t.model.winner) continue;
      done++;
      await t.act(undo);
      await t.act(touch(house));
    }
    must(done, "no extra move was used");
  },
  async "draws the houses and the stores"(g) {
    const t = twin(g);
    await t.start();
    await t.act(touch(1));
    must(t.model.ring[5] === 1, "nothing in the store");
    await g.redraws([290, 90, 28, 90], () => t.act(undo), "the number of seeds in the store of player 1");
    for (let i = 0; i < 10; i++) assert((await g.drawn(...centre(i), 28, 28)) > 0.9, `house ${i + 1} should be drawn`);
    for (const x of [30, 290]) assert((await g.drawn(x, 90, 28, 90)) > 0.9, `the store at x ${x} should be drawn`);
    const check = () => apart(g, byKind(view(t.model).houses, (n) => `a house with ${n} seeds`, (_, i) => centre(i)), 28);
    const { pick } = chooser(1);
    for (const [player, x] of [[0, 290], [1, 30]]) {
      await g.redraws([x, 90, 28, 90], async () => {
        while (!t.model.ring[STORE[player]]) await t.act(touch(pick(t.model.choices())));
      }, `the number of seeds in the store of player ${player + 1}`);
      await check();
    }
  },
};
