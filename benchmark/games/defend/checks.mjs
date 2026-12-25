import { tools } from "../../lib/score.mjs";
import { Twin, apart, byKind, chooser, must, endsWhileHeld } from "../../lib/twin.mjs";
const { assert, same } = tools;

export const shape = {
  steps: "number", money: "number", lives: "number", towers: Array(6).fill("number"), selling: "boolean", enemies: "string", destroyed: "number", over: "boolean", won: "boolean",
};

const run = (from, to, make) => Array.from({ length: Math.abs(to - from) + 1 }, (_, i) => make(from + i * Math.sign(to - from)));
const PATH = [
  ...run(0, 9, (c) => [c, 1]), ...run(2, 4, (r) => [9, r]), ...run(8, 3, (c) => [c, 4]), [3, 5], [3, 6], ...run(4, 6, (c) => [c, 6]),
];
const PLACES = [[3, 2], [6, 2], [8, 2], [10, 3], [6, 5], [2, 5]];
const KINDS = { w: { health: 4, money: 2 }, r: { health: 2, money: 1 }, g: { health: 12, money: 5 } };
const ORDER = "wwrwrrgwwrgrwrgg";
const LEVELS = [null, { cost: 5, back: 2, damage: 1, reach: 2 }, { cost: 8, back: 6, damage: 3, reach: 3 }];
const centre = ([c, r]) => [30 + 20 * c, 40 + 20 * r];

class Model {
  constructor() {
    this.seen = new Set();
    this.restart();
  }
  restart() {
    Object.assign(this, {
      steps: 0, money: 12, lives: 5, towers: PLACES.map(() => ({ level: 0, shot: -9 })), selling: false, enemies: [], came: 0, destroyed: 0, over: false, won: false,
    });
  }
  touch(i) {
    if (this.over || this.won || i < 0) return;
    const { level } = this.towers[i];
    if (this.selling) {
      if (level) this.money += LEVELS[level].back;
      this.towers[i] = { level: 0, shot: -9 };
    } else if (level < 2 && this.money >= LEVELS[level + 1].cost) {
      this.money -= LEVELS[level + 1].cost;
      this.towers[i].level++;
    } else this.seen.add(level === 2 ? "level 2 already" : "not enough money");
  }
  mode() {
    if (!this.over && !this.won) this.selling = !this.selling;
  }
  step() {
    if (this.over || this.won) return;
    this.steps++;
    for (const e of this.enemies) e.square += e.kind === "r" ? 2 : e.kind === "w" || this.steps % 2 === 0 ? 1 : 0;
    this.lives -= this.enemies.filter((e) => e.square > 24).length;
    this.enemies = this.enemies.filter((e) => e.square <= 24);
    if (this.came < 16 && this.steps === 5 + 3 * this.came) {
      const kind = ORDER[this.came++];
      this.enemies.push({ kind, square: 1, health: KINDS[kind].health });
    }
    this.towers.forEach((tower, i) => {
      if (!tower.level) return;
      const { damage, reach } = LEVELS[tower.level];
      const near = this.enemies.filter((e) => PATH[e.square - 1].reduce((sum, v, k) => sum + (v - PLACES[i][k]) ** 2, 0) <= reach ** 2);
      if (!near.length || tower.shot === this.steps - 1) return;
      const first = Math.max(...near.map((e) => e.square));
      const choice = near.filter((e) => e.square === first);
      if (choice.length > 1) this.seen.add("two on one square");
      if (near[0].square !== first) this.seen.add("overtaken");
      choice[0].health -= damage;
      tower.shot = this.steps;
      if (choice[0].health > 0) return;
      this.enemies = this.enemies.filter((e) => e !== choice[0]);
      this.money += KINDS[choice[0].kind].money;
      this.destroyed++;
    });
    this.over = this.lives <= 0;
    this.won = !this.over && this.came === 16 && !this.enemies.length;
  }
}

const view = (m) => ({
  steps: m.steps, money: m.money, lives: Math.max(0, m.lives), towers: m.towers.map((t) => t.level), selling: m.selling,
  enemies: m.enemies.map((e) => `${e.square}:${e.health}`).join(" "), destroyed: m.destroyed, over: m.over, won: m.won,
});
const twin = (g) => new Twin(g, new Model(), view);
const touch = (place) => ({
  name: place ? `touching place ${place}` : "touching beside the places",
  input: `@${centre(place ? PLACES[place - 1] : [12, 0]).join(",")}`, change: (m) => m.touch(place - 1),
});
const mode = { input: "b", change: (m) => m.mode() };
const newGame = { input: "a", change: (m) => (m.over || m.won) && m.restart() };

async function steps(t, n, ...presses) {
  for (let i = 0; i < n && !t.model.over && !t.model.won; i++) await t.step({ presses: i ? [] : presses });
}
/** Builds and upgrades in this order, as soon as there is money. */
async function build(t, ...places) {
  while (!t.model.over && !t.model.won) {
    const m = t.model;
    const next = places[0];
    const ready = next && m.money >= LEVELS[m.towers[next - 1].level + 1].cost;
    await t.step({ presses: ready ? [touch(places.shift())] : [] });
  }
}

export const checks = {
  async "starts with 12 money, and steps every 15 ticks"(g) {
    const t = twin(g);
    await t.start();
    const states = await g.trace(100);
    const at = states.flatMap((s, i) => (i && s.steps !== states[i - 1].steps ? [i] : []));
    assert(at.length >= 6 && at.slice(1).every((x, i) => Math.abs(x - at[i] - 15) <= 1), "there should be a step every 15 ticks");
  },
  async "builds, improves and sells towers"(g) {
    const t = twin(g);
    await t.start();
    await steps(t, 1, touch(1), touch(0));
    await steps(t, 1, touch(1), touch(2));
    await steps(t, 1, touch(3));
    must(t.model.seen.has("not enough money"), "there was enough money");
    await steps(t, 1, mode, touch(4));
    await steps(t, 1, touch(1), mode);
    await steps(t, 1, touch(6));
    await steps(t, 1, mode, touch(2));
    await steps(t, 1, mode, touch(6));
  },
  async "lets enemies walk the path, and is over without lives"(g) {
    const t = twin(g);
    await t.start();
    await steps(t, 1, mode); // so that the game ends in sell mode
    while (!t.model.over) await steps(t, 1);
    const s = await g.step(40);
    same([s.steps, s.over], [t.model.steps, true], "steps and over after the end");
    await t.act(touch(1), 3, 2);
    await t.act(newGame, 3, 2);
    await steps(t, 7, touch(1));
  },
  async "shoots at the enemy that is furthest along, and earns money"(g) {
    const t = twin(g);
    await t.start();
    await build(t, 1, 3, 1, 3, 2);
    must(t.model.seen.has("overtaken") && t.model.destroyed > 5, "no enemy was overtaken");
  },
  async "improves a tower between two shots"(g) {
    const t = twin(g);
    await t.start();
    await steps(t, 7, touch(1));
    for (let i = 0; i < 40 && t.model.money < 8; i++) await steps(t, 1);
    await steps(t, 1, touch(1));
    await steps(t, 3);
    must(t.model.towers[0].level === 2, "the tower was not improved");
    await steps(t, 1, touch(1), mode);
    await steps(t, 1, touch(1), mode);
    must(t.model.seen.has("level 2 already"), "the tower was not at level 2");
    await steps(t, 1, touch(1));
    await steps(t, 10);
  },
  async "is won when all enemies are gone"(g) {
    const t = twin(g);
    await t.start();
    await build(t, 1, 1, 4, 6, 6, 2, 4, 3, 2, 5);
    must(t.model.won, "not won");
    await t.act(mode, 3, 2);
    await t.act(newGame, 3, 2);
    await steps(t, 6, touch(4), touch(2));
  },
  async "follows every rule with random touches"(g) {
    const t = twin(g);
    await t.start();
    const { below, chance } = chooser(3);
    for (let i = 0; i < 200; i++) {
      if (t.model.over || t.model.won) await t.act(newGame, 3, 2);
      const presses = [];
      if (chance(t.model.selling ? 0.6 : 0.08)) presses.push(mode);
      if (chance(0.5)) presses.push(touch(below(7)));
      await steps(t, 1, ...presses);
    }
  },
  async "lets a tower that was sold and built again shoot at once"(g) {
    const t = twin(g);
    await t.start();
    await steps(t, 6, touch(1));
    await steps(t, 1, mode);
    must(t.model.towers[0].shot === 7, "the tower did not shoot in step 7");
    await t.step({ presses: [touch(1), mode, touch(1)], gap: 1 });
    must(t.model.towers[0].shot === 8, "the new tower did not shoot in step 8");
    await steps(t, 4);
  },
  async "stays over if a was already down when the game ended"(g) {
    const t = twin(g);
    await t.start();
    await endsWhileHeld(t, "a", 15);
    await t.act(newGame, 3, 2);
    await steps(t, 2);
  },
  async "draws the path, the places, the towers, the enemies and the numbers"(g, restart) {
    let t = twin(g);
    await t.start();
    const top = [160, 15, 320, 30];
    const check = async () => {
      const enemies = t.model.enemies.map((e) => centre(PATH[e.square - 1]));
      const taken = enemies.map(String);
      const { "an empty place": empty = [], ...towers } = byKind(t.model.towers, ({ level }) => (level ? `a tower of level ${level}` : "an empty place"), (_, i) => centre(PLACES[i]));
      const path = PATH.map(centre).filter((p) => !taken.includes(String(p)));
      const beside = [centre([12, 0]), centre([12, 6])];
      // Places may be drawn as a line around the square, so here the whole square counts.
      await apart(g, { "beside the path": beside, "an empty place": empty }, 20);
      await apart(g, { "an enemy": enemies, "the path": path, "beside the path": beside, ...towers }, 16);
      await apart(g, { "an enemy": enemies, "the path": path, "an empty place": empty, ...towers }, 16);
    };
    await check();
    await steps(t, 1, touch(1), touch(2));
    await steps(t, 1, mode, touch(1));
    await check();
    g = await restart(1);
    t = twin(g);
    await t.start();
    assert((await g.drawn(...top)) > 0.001, "the money and the lives should be drawn above the field");
    await g.redraws(top, () => steps(t, 1, touch(1)), "the money");
    await steps(t, 7);
    await check();
    for (let i = 0; i < 40 && t.model.money < 8; i++) await steps(t, 1);
    await steps(t, 1, touch(1));
    must(t.model.towers[0].level === 2 && t.model.enemies.length, "the tower was not improved, or there are no enemies");
    await check();
  },
};
