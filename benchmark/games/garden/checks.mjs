import { tools } from "../../lib/score.mjs";
import { Steps, byKind, chooser, must, endsWhileHeld, restartWhileHeld } from "../../lib/twin.mjs";
const { assert, same } = tools;

export const shape = {
  steps: "number", money: "number", day: "number", tool: "string", can: "number", filling: "number", prices: Array(3).fill("number"),
  beds: Array(6).fill("string"), water: Array(6).fill("string"), animals: "string", over: "boolean", won: "boolean",
};

const KINDS = {
  radish: { cost: 2, grows: 8, price: 5, falls: 1, rises: 3 },
  corn: { cost: 4, grows: 16, price: 12, falls: 2, rises: 6 },
  melon: { cost: 8, grows: 28, price: 26, falls: 4, rises: 12 },
};
const NAMES = Object.keys(KINDS);
const BUTTONS = [...NAMES, "can", "hand", "well"];
const PLACES = [[0, 1], [7, 4], [3, 0], [4, 5], [7, 0]];
const RENT = { 2: 20, 4: 80, 6: 200 };
const column = (n) => n % 8, row = (n) => Math.floor(n / 8);
const centre = (n) => [30 + 20 * column(n), 60 + 20 * row(n)];
/** The beds above, right, below and left of a bed. */
const around = (n) => [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([c, r]) => [column(n) + c, row(n) + r]).filter(([c, r]) => c >= 0 && c < 8 && r >= 0 && r < 6).map(([c, r]) => r * 8 + c);

class Model {
  constructor() {
    this.seen = new Set();
    this.restart();
  }
  restart() {
    Object.assign(this, {
      steps: 0, money: 20, tool: "hand", can: 10, filling: 0, prices: NAMES.map((k) => KINDS[k].price), beds: Array(48).fill(null), animals: [], came: 0, over: false, won: false,
    });
  }
  copy() {
    const each = (list) => list.map((o) => o && { ...o });
    return Object.assign(Object.create(Model.prototype), this, { seen: new Set(), prices: [...this.prices], beds: each(this.beds), animals: each(this.animals) });
  }
  get day() {
    return Math.floor(Math.max(0, this.steps - 1) / 24) + 1;
  }
  button(name) {
    if (this.over || this.won) return;
    if (name !== "well") this.tool = name;
    else if (this.filling) this.seen.add("filled already");
    else Object.assign(this, { can: 0, filling: 4 });
  }
  touch(n) {
    if (this.over || this.won) return;
    const animal = this.animals.find((a) => a.at === n);
    if (animal) {
      if (this.animals.filter((a) => a.at === n).length > 1) this.seen.add("two animals touched");
      this.seen.add(`touched a ${animal.kind}`);
      if (--animal.touches === 0) this.animals.splice(this.animals.indexOf(animal), 1);
      return;
    }
    const bed = this.beds[n];
    const kind = KINDS[this.tool];
    if (kind && !bed) {
      if (this.money < kind.cost) return void this.seen.add("not enough money");
      this.money -= kind.cost;
      this.beds[n] = { kind: this.tool, grown: 0, water: 0, ripe: false, age: 0, bites: 0 };
    }
    if (this.tool === "can" && bed && bed.kind !== "weed" && !bed.ripe) {
      if (!this.can) return void this.seen.add(this.filling ? "watered while filling" : "watered without water");
      if (bed.water) this.seen.add("watered again");
      bed.water = 9;
      this.can--;
    }
    if (this.tool === "hand" && bed && (bed.kind === "weed" || bed.ripe)) {
      this.beds[n] = null;
      if (bed.kind === "weed") return void this.seen.add("pulled a weed");
      const i = NAMES.indexOf(bed.kind), favourite = (this.day - 1) % 3 === i;
      this.money += this.prices[i] * (favourite ? 2 : 1);
      this.seen.add(favourite ? "sold the favourite" : "sold");
      if (this.steps % 24 === 0) this.seen.add("sold in the evening");
      if (this.prices[i] - KINDS[bed.kind].falls < 1) this.seen.add("lowest price");
      this.prices[i] = Math.max(1, this.prices[i] - KINDS[bed.kind].falls);
    }
  }
  weed(n) {
    this.beds[n] = { kind: "weed", age: 0, born: this.steps };
  }
  step() {
    const n = ++this.steps;
    if (this.filling && --this.filling === 0) this.can = 10;
    const growing = (bed) => bed && bed.kind !== "weed" && !bed.ripe;
    if (n === 49 || n === 97) for (const bed of this.beds.filter(growing)) {
      bed.water = 9;
      this.seen.add("rain");
    }
    this.beds.forEach((bed, i) => {
      if (!bed || bed.kind === "weed") return;
      if (bed.ripe) {
        if (++bed.age === 30) {
          this.weed(i);
          this.seen.add("turned into a weed");
        }
      } else if (bed.water) {
        const weeds = around(i).filter((k) => this.beds[k]?.kind === "weed" && this.beds[k].born !== n);
        const thirsty = weeds.length > 0;
        if (weeds.length > 1 && bed.water > 2 && bed.grown + 1 < KINDS[bed.kind].grows) this.seen.add("two weeds take water");
        if (thirsty) this.seen.add(bed.water === 1 ? "less water than the weed takes" : "a weed takes water");
        bed.water = Math.max(0, bed.water - (thirsty ? 2 : 1));
        if (++bed.grown === KINDS[bed.kind].grows) Object.assign(bed, { ripe: true, water: 0 });
      } else this.seen.add("waits for water");
    });
    this.beds.forEach((bed, i) => {
      if (bed?.kind !== "weed" || bed.born === n || ++bed.age % 10) return;
      const empty = around(i).find((k) => !this.beds[k]);
      if (empty === undefined) return void this.seen.add("no room to spread");
      if (empty !== around(i)[0]) this.seen.add("spread around something");
      this.weed(empty);
    });
    if (n % 16 === 0) {
      const at = ((n / 16) * 29 + 5) % 48;
      if (this.beds[at]) this.seen.add("no room for a seed");
      else this.weed(at);
    }
    for (const animal of [...this.animals]) this.act(animal);
    if (n % 10 === 0) {
      if (this.animals.length < 4) {
        const [c, r] = PLACES[this.came % 5];
        const boar = ++this.came % 3 === 0;
        this.animals.push({ kind: boar ? "boar" : "mouse", at: r * 8 + c, touches: boar ? 2 : 1 });
      } else this.seen.add("four animals already");
    }
    if (n % 24) return;
    this.prices = this.prices.map((p, i) => Math.min(KINDS[NAMES[i]].price, p + KINDS[NAMES[i]].rises));
    const rent = RENT[n / 24] ?? 0;
    if (this.money < rent) this.over = true;
    else {
      this.money -= rent;
      this.won = n === 144;
    }
  }
  act(animal) {
    if (this.steps % (animal.kind === "boar" ? 3 : 2)) return;
    const [c, r] = [column(animal.at), row(animal.at)];
    const far = (i) => Math.abs(column(i) - c) + Math.abs(row(i) - r);
    const ripe = this.beds.flatMap((bed, i) => (bed?.ripe ? [i] : []));
    if (!ripe.length) return;
    const least = Math.min(...ripe.map(far));
    const nearest = ripe.filter((i) => far(i) === least);
    if (nearest.length > 1) this.seen.add("two equally near");
    const [goal] = nearest;
    if (goal === animal.at) {
      if (animal.kind === "boar") {
        this.beds[goal] = null;
        this.seen.add("boar eats where it stands");
      } else if (++this.beds[goal].bites === 3) {
        this.beds[goal] = null;
        this.animals.splice(this.animals.indexOf(animal), 1);
        this.seen.add("third bite");
        if (animal.bit !== 2) this.seen.add("shared a vegetable");
      } else animal.bit = (animal.bit ?? 0) + 1;
      return;
    }
    animal.bit = 0;
    animal.at += column(goal) !== c ? Math.sign(column(goal) - c) : 8 * Math.sign(row(goal) - r);
    const bed = this.beds[animal.at];
    if (animal.kind === "boar" && bed?.kind === "weed") this.seen.add("boar walks over a weed");
    if (animal.kind === "boar" && bed && bed.kind !== "weed") {
      this.seen.add(bed.ripe ? "boar destroys something ripe" : "boar destroys something growing");
      this.beds[animal.at] = null;
    }
  }
}

const rows = (m, letter) => Array.from({ length: 6 }, (_, r) => m.beds.slice(8 * r, 8 * r + 8).map(letter).join(""));
const view = (m) => ({
  steps: m.steps, money: m.money, day: m.day, tool: m.tool, can: m.can, filling: m.filling, prices: m.prices,
  beds: rows(m, (b) => (!b ? "." : b.kind === "weed" ? "x" : b.ripe ? b.kind[0].toUpperCase() : b.kind[0])), water: rows(m, (b) => b?.water ?? 0),
  animals: m.animals.map((a) => `${a.kind[0]}${column(a.at)},${row(a.at)}:${a.touches}`).join(" "), over: m.over, won: m.won,
});
const middle = (name) => [35 + 34 * BUTTONS.indexOf(name), 36];
const button = (name) => ({ name: `touching ${name}`, input: `@${middle(name)}`, change: (m) => m.button(name) });
const bed = (n) => ({ name: `touching bed ${column(n)},${row(n)}`, input: `@${centre(n)}`, change: (m) => m.touch(n) });

/** What a good gardener touches next: a list of beds with the tool for each, the most urgent first. */
function wishes(m) {
  const all = [];
  const add = (value, tool, n) => all.push({ value, tool, n });
  const ripe = m.beds.some((b) => b?.ripe);
  m.animals.forEach((a) => ripe && add(60 - 5 * Math.min(...m.beds.flatMap((b, i) => (b?.ripe ? [Math.abs(column(i) - column(a.at)) + Math.abs(row(i) - row(a.at))] : []))), null, a.at));
  const evening = 24 - (m.steps % 24);
  m.beds.forEach((b, n) => {
    if (m.animals.some((a) => a.at === n)) return;
    if (b?.ripe) {
      const i = NAMES.indexOf(b.kind);
      const loved = (m.day - 1) % 3 === i;
      const wait = !loved && m.steps < 140 && b.age < 24 && m.prices[i] < KINDS[b.kind].price / 2 && evening > 3;
      if (!wait) add(50 + (loved ? 10 : 0), "hand", n);
    } else if (b?.kind === "weed") add(30 - b.age % 10 + 2 * (b.age % 10), "hand", n);
    else if (b && !b.water && !m.filling && m.can) add(40, "can", n);
  });
  const used = m.beds.filter((b) => b && b.kind !== "weed").length;
  if (used < 14) {
    const left = 144 - m.steps;
    const next = [48, 96, 144].find((s) => s > m.steps);
    const reserve = next - m.steps < 26 ? RENT[next / 24] : 0; // what grows now is not sold before the rent is due
    const kind = (m.steps < 12 ? ["radish", "corn"] : ["melon", "corn", "radish"]).find((k) => m.money - reserve >= KINDS[k].cost && KINDS[k].grows + 14 < left && m.beds.filter((b) => b?.kind === k).length < { melon: 5, corn: 5, radish: 4 }[k]);
    const n = [18, 19, 20, 21, 26, 27, 28, 29, 34, 35, 36, 37, 10, 11, 12, 13].find((i) => !m.beds[i] && !m.animals.some((a) => a.at === i));
    if (kind && n !== undefined) add(35, kind, n);
  }
  return all.sort((a, b) => b.value - a.value);
}
/** Two touches for the next step. The tool in the hand is used as long as it is of use. */
function garden(m) {
  const presses = [];
  const now = m.copy();
  while (presses.length < 2) {
    if (!now.can && !now.filling) presses.push(button("well"));
    else {
      const list = wishes(now);
      const best = list.find((w) => w.value >= 45 && w.tool === null) ?? list.find((w) => w.tool === now.tool) ?? list[0];
      if (!best) break;
      presses.push(best.tool && best.tool !== now.tool ? button(best.tool) : bed(best.n));
    }
    presses.at(-1).change(now);
  }
  return presses;
}

/** The touches of a gardener who often does something else. `care` is the share of good touches. The seeds were picked so that rare things happen. */
function clumsy(m, { pick, below, chance }, care) {
  const presses = [], now = m.copy();
  for (let i = below(3); i > 0; i--) {
    const good = chance(care) ? garden(now)[0] : undefined;
    const busy = now.beds.flatMap((b, n) => (b ? [n] : [])).concat(now.animals.map((a) => a.at));
    const press = good ?? (chance(0.35) ? button(pick(BUTTONS)) : bed(busy.length && chance(0.6) ? pick(busy) : below(48)));
    press.change(now);
    presses.push(press);
  }
  return presses;
}

async function begin(g) {
  const t = new Steps(g, new Model(), view, 12);
  await t.start();
  return t;
}
/** Presses `a`. The first step of the new game comes 12 ticks later, so there is no time to wait after the press. */
const again = (t) => t.act({ input: "a", change: (m) => (m.over || m.won) && m.restart() }, 3, 0);
const reached = (t, ...what) => what.forEach((w) => must(t.model.seen.has(w), `never saw: ${w}`));
/** Plays until step `last`. `plan` lists the touches after a step: a name of a button or [column, row]. */
async function script(t, last, plan = {}) {
  while (t.model.steps < last && !t.model.over && !t.model.won) {
    const presses = (plan[t.model.steps] ?? []).map((p) => (typeof p === "string" ? button(p) : bed(p[1] * 8 + p[0])));
    // At most two touches fit between two steps.
    must(presses.length <= 2, "too many touches");
    await t.step({ presses, gap: 1 });
  }
}
async function wander(t, care, seed, n) {
  const choices = chooser(seed);
  for (let i = 0; i < n; i++) {
    const ended = t.model.over || t.model.won;
    if (ended) await again(t);
    await t.step({ presses: ended ? [] : clumsy(t.model, choices, care), gap: 1 }); // there is no time for touches right after the press
  }
}
/** New games with a clumsy gardener: [care, seed, steps, what must happen]. */
async function games(newGame, ...list) {
  for (const [care, seed, n, ...what] of list) {
    const t = await begin(await newGame(1));
    await wander(t, care, seed, n);
    reached(t, ...what);
  }
}

export const checks = {
  async "steps every 12 ticks, and chooses tools with the buttons"(g, newGame) {
    let t = await begin(g);
    const states = await g.trace(120);
    const at = states.flatMap((s, i) => (i && s.steps !== states[i - 1].steps ? [i] : []));
    assert(at.length >= 9 && at.slice(1).every((x, i) => Math.abs(x - at[i] - 12) <= 1), "there should be a step every 12 ticks");
    t = await begin(await newGame(1));
    await script(t, 3, { 0: ["corn", "can"], 1: ["melon", "radish"], 2: ["hand", "corn"] });
    const beside = (x, y) => ({ name: `touching ${x},${y}`, input: `@${x},${y}`, change: () => {} });
    await t.step({ presses: [beside(270, 150), beside(100, 47)], gap: 1 });
    await t.step({ presses: [beside(10, 100), { ...button("can"), input: "@125,30" }], gap: 1 });
    await t.step({ presses: [{ ...button("radish"), input: "@47,42" }, { ...bed(47), input: "@177,167" }], gap: 1 });
    await t.step({ presses: [{ ...bed(0), input: "@22,52" }], gap: 1 });
    must(t.model.beds[0] && t.model.beds[47], "nothing was planted");
  },
  async "plants for money, waters and sells"(g) {
    const t = await begin(g);
    await script(t, 14, {
      0: ["melon", [2, 2]], 1: [[3, 2], [4, 2]], 2: ["radish", [4, 2]], 3: [[4, 2], [5, 2]], 4: ["can", [4, 2]], 5: ["hand", [4, 2]], 6: ["corn", [4, 2]], 7: ["can", [0, 0]], 9: [[5, 2]], 10: ["hand"], 12: [[4, 2], [5, 2]], 13: [[4, 2]],
    });
    reached(t, "not enough money", "waits for water", "sold the favourite");
  },
  async "fills the can at the well in 4 steps, and counts a long touch once"(g, newGame) {
    let t = await begin(g);
    await script(t, 12, { 0: ["radish", [1, 1]], 1: ["can", [1, 1]], 2: [[1, 1], "well"], 3: [[1, 1], "well"], 5: ["well"], 7: [[1, 1]], 8: ["hand", "well"] });
    reached(t, "watered again", "watered while filling", "filled already");
    t = await begin(await newGame(1));
    await script(t, 2, { 0: ["corn", [3, 3]], 1: ["can"] });
    t.model.touch(27);
    await t.run(3, `@${centre(27)}`);
    await t.run(1);
    must(t.model.can === 9 && t.model.beds[27].water === 5, "the bed was not watered once");
    await games(newGame, [0.8, 1046, 27, "watered without water"]);
  },
  async "lets prices fall with every sale and rise in the evening"(_, newGame) {
    await games(newGame, [0.8, 285, 26, "lowest price"], [0.8, 9, 28, "sold in the evening"]);
  },
  async "lets weeds spread and take water"(g, newGame) {
    const t = await begin(g);
    // A ripe radish turns into a weed beside a corn with water. The animals are chased away before.
    await script(t, 41, { 0: ["radish", [5, 2]], 1: ["can", [5, 2]], 10: [[0, 1]], 20: [[7, 4]], 30: [[3, 0], [3, 0]], 36: ["corn", [6, 2]], 37: ["can", [6, 2]] });
    reached(t, "turned into a weed", "a weed takes water");
    await games(newGame, [0.4, 53, 24, "less water than the weed takes"], [0.4, 255, 39, "two weeds take water"], [0.4, 90, 22, "a weed takes water"], [0.4, 9, 18, "no room for a seed"], [0.4, 104, 48, "no room to spread"], [0.4, 692, 46, "turned into a weed"]);
  },
  async "lets mice walk to the nearest ripe vegetable and eat it in three bites"(g, newGame) {
    let t = await begin(g);
    // The first mouse is chased away after two bites, and the second one takes the third.
    await script(t, 42, { 0: ["corn", [1, 1]], 1: ["can", [1, 1]], 6: [[1, 1]], 14: [[1, 1]], 20: [[1, 1]], 30: [[3, 0], [3, 0]] });
    reached(t, "shared a vegetable", "touched a mouse", "touched a boar");
    t = await begin(await newGame(1));
    await script(t, 18, { 0: ["radish", [1, 0]], 1: [[1, 2], "can"], 2: [[1, 0], [1, 2]] });
    reached(t, "two equally near");
  },
  async "lets boars destroy vegetables they walk over, but not weeds"(g, newGame) {
    const t = await begin(g);
    await script(t, 47, { 0: ["corn", [7, 3]], 1: ["can", [7, 3]], 10: [[7, 3], [0, 1]], 20: [[7, 4]], 40: [[4, 5]] });
    reached(t, "boar walks over a weed");
    await games(newGame, [0.4, 271, 36, "boar destroys something growing"], [0.4, 109, 36, "boar destroys something ripe"], [0.4, 196, 36, "boar eats where it stands"]);
  },
  async "chases the first of several animals, and never has more than four"(g, newGame) {
    const t = await begin(g);
    await script(t, 61, { 51: [[0, 1]] }); // one could not come in step 50, and the next one comes in step 60
    must(t.model.seen.has("four animals already") && t.model.animals.length === 4, "no animal came after one that could not");
    await games(newGame, [0.4, 522, 30, "two animals touched"]);
  },
  async "takes the rent, and is over when there is too little money"(g) {
    const t = await begin(g);
    await script(t, 200); // exactly enough money for the first rent, nothing for the second
    must(t.model.over && t.model.steps === 96, "the first rent was not paid");
    const s = await g.step(40);
    same([s.steps, s.over, s.won], [96, true, false], "steps, over and won after the end");
    await t.act(button("corn"), 3, 2);
    await t.act(bed(0), 3, 2);
    await restartWhileHeld(t, `@${middle("radish")}`); // a touch that began before the new game chooses nothing in it
    await script(t, 12, { 1: ["radish", [1, 1]] });
  },
  async "is won after the rent of day 6, and a starts again"(g) {
    const t = await begin(g);
    while (!t.model.over && !t.model.won) await t.step({ presses: garden(t.model), gap: 1 });
    must(t.model.won, "the bot did not win");
    reached(t, "rain", "sold", "sold the favourite", "touched a mouse", "touched a boar", "pulled a weed");
    await t.act(button("melon"), 3, 2);
    await t.act(bed(0), 3, 2);
    await again(t);
    await script(t, 32, { 1: [[1, 1]] });
  },
  async "stays over if a was already down when the game ended"(g) {
    const t = await begin(g);
    await script(t, 2, { 0: ["corn", [3, 3]], 1: ["can", "well"] });
    await endsWhileHeld(t, "a", 12);
    must(t.model.over && t.model.steps === 48 && t.model.money === 16, "the rent was paid");
    await again(t);
    await t.run(3);
  },
  async "follows every rule in long games of a clumsy gardener"(g) {
    const t = await begin(g);
    await wander(t, 0.7, 5, 260);
  },
  async "shows the money, the day, the water in the can and every price"(g) {
    const t = await begin(g);
    const picture = async () => {
      const look = await g.look();
      return look(160, 13, 320, 26) + look(273, 90, 94, 180);
    };
    const values = () => ({ "the money": t.model.money, "the day": t.model.day, "the water in the can": t.model.can, ...Object.fromEntries(NAMES.map((k, i) => [`the price of ${k}`, t.model.prices[i]])) });
    let before = values(), look = await picture();
    /** Compares with the picture before, when nothing but `name` has changed since. */
    const changed = async (name) => {
      const now = values();
      must(Object.keys(now).every((k) => (now[k] !== before[k]) === (k === name)), `not only ${name} changed: ${JSON.stringify([before, now])}`);
      const seen = await picture();
      assert(seen !== look, `${name} should be shown, and look different after it changed`);
      [before, look] = [now, seen];
    };
    const again = async () => ([before, look] = [values(), await picture()]);
    /** Sells a vegetable and spends exactly what it brought, so that only its price has changed. */
    const sell = async (name) => {
      const at = t.model.beds.findIndex((b) => b?.kind === name && b.ripe);
      must(at >= 0, `no ripe ${name}`);
      await t.step({ presses: [button("hand")], gap: 1 });
      await again();
      await t.step({ presses: [bed(at)], gap: 1 });
      while (t.model.money > before["the money"]) {
        const kind = ["melon", "corn", "radish"].find((k) => KINDS[k].cost <= t.model.money - before["the money"]);
        const free = t.model.beds.findIndex((b, n) => !b && !t.model.animals.some((a) => a.at === n));
        await t.step({ presses: t.model.tool === kind ? [bed(free)] : [button(kind), bed(free)], gap: 1 });
      }
      await changed(`the price of ${name}`);
    };
    await t.step({ presses: [button("melon"), bed(20)], gap: 1 });
    await changed("the money");
    await script(t, 5, { 1: ["corn", [5, 2]], 2: ["radish", [3, 2]], 3: ["can", [4, 2]], 4: [[5, 2], [3, 2]] });
    await script(t, 14, { 10: [[0, 1]], 12: [[4, 2], [5, 2]] });
    await sell("radish");
    await script(t, 22, { 20: ["can", [7, 4]], 21: [[4, 2]] });
    await script(t, 24);
    await again();
    await script(t, 25);
    await changed("the day");
    await t.step({ presses: [button("well")], gap: 1 });
    await changed("the water in the can");
    await script(t, 31, { 30: [[3, 0], [3, 0]] });
    await sell("corn");
    await script(t, 41, { 36: ["can", [4, 2]], 40: [[4, 5]] });
    await sell("melon");
  },
  async "draws the tools, what is in the beds, and the animals"(g) {
    const t = await begin(g);
    const first = await g.look();
    await script(t, 10, { 0: ["corn"] });
    const mouse = [...centre(8), 20, 20];
    let look = await g.look();
    assert(look(...middle("corn"), 30, 16) !== first(...middle("corn"), 30, 16), "the button corn should look different when it is chosen");
    assert(look(...middle("hand"), 30, 16) !== first(...middle("hand"), 30, 16), "the button hand should look different when it is no longer chosen");
    assert(look(...mouse) !== first(...mouse), "the mouse on 0,1 should be drawn");
    await t.step({ presses: [bed(8)], gap: 1 });
    assert((await g.look())(...mouse) === first(...mouse), "the bed 0,1 should be empty again after the mouse was chased away");

    // From here on a good gardener plays. A picture is taken when there is enough that is new.
    const names = { r: "a growing radish", c: "a growing corn", m: "a growing melon", R: "a ripe radish", C: "a ripe corn", M: "a ripe melon", x: "a weed", ".": "an empty bed" };
    const looks = {};
    for (let pictures = 0; !t.model.over && !t.model.won && pictures < 12;) {
      const v = view(t.model);
      const kinds = byKind([...v.beds.join("")], (letter, n) => {
        const animals = t.model.animals.filter((a) => a.at === n);
        if (animals.length) return new Set(animals.map((a) => a.kind)).size === 1 ? `a ${animals[0].kind}` : undefined;
        return names[letter] + ("rcm".includes(letter) ? (v.water.join("")[n] > 0 ? " with water" : " without water") : "");
      }, (_, n) => n);
      const fresh = Object.keys(kinds).filter((k) => !looks[k]).length;
      if (fresh > 2 || (fresh && t.model.steps > 50)) {
        pictures++;
        look = await g.look();
        for (const [kind, beds] of Object.entries(kinds)) for (const n of beds) (looks[kind] ??= new Map()).set(look(...centre(n), 20, 20), n);
      }
      if (Object.keys(looks).length === 13) break;
      await t.step({ presses: garden(t.model), gap: 1 });
    }
    must(Object.keys(looks).length === 13, `not everything was drawn: ${Object.keys(looks)}`);
    for (const [a, one] of Object.entries(looks)) for (const [b, other] of Object.entries(looks)) {
      if (a < b) for (const [seen, n] of one) assert(!other.has(seen), `${a} (bed ${column(n)},${row(n)}) should look different from ${b} (bed ${column(other.get(seen))},${row(other.get(seen))})`);
    }
  },
};
