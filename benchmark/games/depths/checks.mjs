import { tools } from "../../lib/score.mjs";
import { Twin, apart, chooser, must } from "../../lib/twin.mjs";
const { assert, same } = tools;

export const shape = {
  turns: "number", floor: "number", player: ["number", "number"], health: "number", strength: "number", poison: "number", ice: "number", keys: "number",
  bag: "string", gem: "boolean", destroyed: "number", monsters: "string", items: "string", doors: "string", seen: Array(14).fill("string"),
  view: ["number", "number"], over: "boolean", won: "boolean",
};

const MAPS = [[
  "########################",
  "#......#.......#.......#",
  "#......#.......#.......#",
  "#..............#.......#",
  "#......#.......#.......#",
  "###.####.......##D######",
  "#......###.#####.......#",
  "#......#.......#.......#",
  "#..............D.......#",
  "#......#.......#......S#",
  "#......#.......#.......#",
  "###.####...N...#.......#",
  "#E.............#.......#",
  "########################",
], [
  "########################",
  "#......#.......#.......#",
  "#......#.......#.......#",
  "#......D...............#",
  "#......#.......#.......#",
  "########.......####.####",
  "#......##.######.......#",
  "#......#.......#.......#",
  "#..............#.......#",
  "#......#..N....D......S#",
  "#......#.......#.......#",
  "#..............#.......#",
  "#......#.......#.......#",
  "########################",
]];
const MONSTERS = ["r5,8 s9,3 o11,2 s9,12 r12,9 r19,7", "r18,10 s17,2 r11,3 o4,8 s2,11 o4,2"];
const ITEMS = ["p2,1 k5,2 i3,7 f12,7 p20,11 w21,2", "k21,1 p13,1 f9,7 i13,11 g1,1 p2,4"];
const HEALTH = { r: 3, s: 4, o: 8 };
const WAYS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const parse = (text) => text.split(" ").map((t) => [t[0], ...t.slice(1).split(",").map(Number)]);

class Model {
  constructor() {
    this.events = new Set();
    this.restart();
  }
  restart() {
    Object.assign(this, {
      turns: 0, floor: 1, col: 1, row: 12, health: 20, strength: 2, poison: 0, ice: 0, keys: 0, bag: "", gem: false, destroyed: 0, over: false, won: false,
      floors: MAPS.map((map, i) => ({
        map: map.map((row) => [...row]),
        monsters: parse(MONSTERS[i]).map(([kind, c, r]) => ({ kind, c, r, health: HEALTH[kind], way: 1, awake: false })),
        items: parse(ITEMS[i]).map(([kind, c, r]) => ({ kind, c, r })),
        seen: map.map((row) => [...row].map(() => false)),
      })),
    });
    this.see();
  }
  copy() {
    return Object.assign(Object.create(Model.prototype), structuredClone({ ...this }));
  }
  get here() {
    return this.floors[this.floor - 1];
  }
  see() {
    this.here.seen.forEach((row, r) => row.forEach((_, c) => {
      if (Math.abs(c - this.col) <= 3 && Math.abs(r - this.row) <= 2) row[c] = true;
    }));
  }
  monsterAt(c, r) {
    return this.here.monsters.find((m) => m.c === c && m.r === r);
  }
  itemAt(c, r) {
    return this.here.items.find((i) => i.c === c && i.r === r);
  }
  damage(monster, n) {
    monster.health -= n;
    if (monster.kind === "o") {
      if (!monster.awake) this.events.add("ogre woken by a blow");
      monster.awake = true;
    }
    if (monster.health > 0) return;
    const { monsters, items } = this.here;
    monsters.splice(monsters.indexOf(monster), 1);
    this.destroyed++;
    const lies = { c: monster.c, r: monster.r };
    if (monster.kind === "o") {
      items.push({ kind: "k", ...lies });
      this.events.add("key dropped");
    } else if (this.destroyed % 3 === 0) {
      const room = items.length < 8;
      if (room) items.push({ kind: "p", ...lies });
      this.events.add(room ? "potion dropped" : "too many items for a potion");
    }
  }
  hurt(n) {
    this.health = Math.max(0, this.health - n);
    if (this.health === 0) this.over = true;
  }
  /** Returns false if the press does nothing. */
  act(input) {
    if (this.over || this.won) return false;
    let changedFloor = false;
    if (input === "b") {
      if (!this.bag) return false;
      const kind = this.bag[0];
      this.bag = this.bag.slice(1);
      this.events.add(`used ${kind}`);
      if (kind === "p") {
        if (this.poison) this.events.add("cured");
        this.health = Math.min(20, this.health + 8);
        this.poison = 0;
      }
      if (kind === "i") this.ice = 4;
      if (kind === "f") {
        const near = this.here.monsters.filter((m) => Math.abs(m.c - this.col) <= 2 && Math.abs(m.r - this.row) <= 2);
        if (near.length) this.events.add("burnt");
        for (const m of near) this.damage(m, 3);
      }
    } else if (input !== "a") {
      const [dc, dr] = WAYS[input];
      const [c, r] = [this.col + dc, this.row + dr];
      const square = this.here.map[r][c], monster = this.monsterAt(c, r);
      if (square === "#" || (square === "D" && !this.keys)) {
        this.events.add(square === "D" ? "door without a key" : "wall");
        return false;
      }
      if (square === "D") {
        this.keys--;
        this.here.map[r][c] = ".";
        this.events.add("door");
      } else if (monster) {
        this.damage(monster, this.strength);
        this.events.add("fight");
      } else {
        [this.col, this.row] = [c, r];
        const item = this.itemAt(c, r);
        if (item) this.pick(item);
        if (square === "E" && this.gem) {
          this.turns++;
          this.won = true;
          return true;
        }
        if (square === "E") this.events.add("exit without the gem");
        if (square === "S") {
          this.floor = 3 - this.floor;
          changedFloor = true;
          this.events.add("stairs");
          if (this.ice) this.events.add("stairs with ice");
        }
      }
    }
    this.turns++;
    if (this.poison > 0) {
      this.poison--;
      this.hurt(1);
      if (this.over) this.events.add("died of poison");
    } else if (this.turns % 10 === 0 && this.health < 20) {
      this.health++;
      this.events.add("healed");
    }
    if (this.over) return true;
    if (!changedFloor) this.others();
    if (this.over) return true;
    this.see();
    return true;
  }
  pick(item) {
    if ("pfi".includes(item.kind)) {
      if (this.bag.length === 3) return void this.events.add("bag full");
      this.bag += item.kind;
    }
    if (item.kind === "k") this.keys++;
    if (item.kind === "w") this.strength++;
    if (item.kind === "g") {
      this.gem = true;
      for (const { monsters } of this.floors) for (const m of monsters) if (m.kind === "o") m.awake = true;
    }
    this.here.items.splice(this.here.items.indexOf(item), 1);
  }
  others() {
    if (this.ice > 0) {
      this.ice--;
      const { map, monsters } = this.here;
      const free = map.every((row, r) => row.every((s, c) => s !== "N" || this.free(c, r)));
      if (this.turns % 12 === 0 && free && monsters.length < 8) this.events.add("frozen nest");
      return;
    }
    for (const m of this.here.monsters) {
      const [dc, dr] = [this.col - m.c, this.row - m.r];
      const distance = Math.abs(dc) + Math.abs(dr);
      if (m.kind === "o" && !m.awake) {
        if (distance > 4) continue;
        m.awake = true;
        this.events.add("ogre woke");
      }
      if (m.kind === "o" && this.turns % 2) continue;
      if (distance === 1) {
        this.hurt(m.kind === "o" ? 3 : 1);
        this.events.add(`hurt by ${m.kind}`);
        if (this.over) {
          const dark = this.here.seen.some((row, r) => row.some((s, c) => !s && Math.abs(c - this.col) <= 3 && Math.abs(r - this.row) <= 2));
          if (dark) this.events.add(`killed by ${m.kind} with new squares in sight`);
          return;
        }
        if (m.kind === "s") this.poison = 4;
      } else if (m.kind === "s") {
        if (this.free(m.c + m.way, m.r)) m.c += m.way;
        else m.way = -m.way;
      } else if (m.kind === "o" || distance <= 6) {
        const across = [Math.sign(dc), 0], along = [0, Math.sign(dr)];
        const tries = Math.abs(dc) >= Math.abs(dr) ? [across, along] : [along, across];
        if (Math.abs(dc) === Math.abs(dr) && tries.every(([x, y]) => this.free(m.c + x, m.r + y))) this.events.add("equal ways");
        const way = tries.find(([x, y]) => (x || y) && this.free(m.c + x, m.r + y));
        if (way) {
          if (m.kind === "o" && distance > 4 && !this.gem) this.events.add("ogre follows from afar");
          if (way === tries[1]) this.events.add("second way");
          m.c += way[0];
          m.r += way[1];
        }
      }
    }
    if (this.turns % 12 === 0) {
      const r = this.here.map.findIndex((row) => row.includes("N")), c = this.here.map[r].indexOf("N");
      if (this.here.monsters.length >= 8) this.events.add("too many for the nest");
      else if (this.monsterAt(c, r)) this.events.add("nest blocked by a monster");
      else if (this.itemAt(c, r)) this.events.add("nest blocked by an item");
      else if (this.col === c && this.row === r) this.events.add("nest blocked by the player");
      else {
        this.here.monsters.push({ kind: "r", c, r, health: 3, way: 1, awake: false });
        this.events.add("rat from the nest");
      }
    }
  }
  free(c, r) {
    return ".N".includes(this.here.map[r][c]) && !this.monsterAt(c, r) && !this.itemAt(c, r) && !(this.col === c && this.row === r);
  }
  get view() {
    return [Math.min(9, Math.max(0, this.col - 7)), Math.min(5, Math.max(0, this.row - 4))];
  }
}

const view = (m) => ({
  turns: m.turns, floor: m.floor, player: [m.col, m.row], health: m.health, strength: m.strength, poison: m.poison, ice: m.ice, keys: m.keys, bag: m.bag,
  gem: m.gem, destroyed: m.destroyed,
  monsters: m.here.monsters.map((x) => `${x.kind === "o" && !x.awake ? "z" : x.kind}${x.c},${x.r}:${x.health}`).join(" "),
  items: m.here.items.map((i) => `${i.kind}${i.c},${i.r}`).join(" "),
  doors: m.here.map.flatMap((row, r) => row.flatMap((s, c) => (s === "D" ? [`${c},${r}`] : []))).join(" "),
  seen: m.here.seen.map((row) => row.map((s) => (s ? "x" : ".")).join("")), view: m.view, over: m.over, won: m.won,
});
export { Model, view };

const twin = (g) => new Twin(g, new Model(), view);
const press = async (t, input) => {
  must(!t.model.over && !t.model.won, `a press after the end, ${t.done.slice(-3).join(", ")}`);
  await t.act({ input, change: (m) => m.act(input) }, 3, 2);
};
async function again(t) {
  must(t.model.over || t.model.won, "the game goes on");
  await t.act({ input: "a", name: "a for a new game", change: (m) => m.restart() }, 3, 2);
}
/** Presses that are written as letters: u, d, l, r, a and b. */
const BUTTONS = { u: "up", d: "down", l: "left", r: "right", a: "a", b: "b" };
async function play(t, text) {
  for (const letter of text.replaceAll(" ", "")) await press(t, BUTTONS[letter]);
}

/** The first press of a short way to a square on this floor. Goes around walls, and through monsters if it must. */
function towards(m, [col, row]) {
  const { map } = m.here;
  const cost = map.map((r) => r.map(() => Infinity));
  cost[row][col] = 0;
  const open = [[col, row]];
  while (open.length) {
    const [c, r] = open.shift();
    for (const [dc, dr] of Object.values(WAYS)) {
      const [x, y] = [c + dc, r + dr];
      const square = map[y]?.[x];
      if (!square || square === "#" || (square === "D" && !m.keys)) continue;
      const sum = cost[r][c] + 1 + (m.monsterAt(c, r) ? 6 : 0);
      if (sum < cost[y][x]) {
        cost[y][x] = sum;
        open.push([x, y]);
      }
    }
  }
  const price = ([dc, dr]) => cost[m.row + dr][m.col + dc] + (m.monsterAt(m.col + dc, m.row + dr) ? 6 : 0);
  return Object.keys(WAYS).reduce((a, b) => (price(WAYS[b]) < price(WAYS[a]) ? b : a));
}
/** Plays sensibly on the way to a square: fights what is beside the player, and uses items when they help. */
function wise(m, goal) {
  const beside = Object.keys(WAYS).filter((w) => m.monsterAt(m.col + WAYS[w][0], m.row + WAYS[w][1]));
  const first = m.bag[0];
  if (first === "p" && (m.health <= 11 || (m.health <= 13 && m.poison))) return "b";
  if (first === "f" && beside.length > 1) return "b";
  if (first === "i" && beside.length && m.health <= 14) return "b";
  if (beside.length) return beside.reduce((a, b) => {
    const health = (w) => m.monsterAt(m.col + WAYS[w][0], m.row + WAYS[w][1]).health;
    return health(b) < health(a) ? b : a;
  });
  return towards(m, goal);
}
/** Goes to a square of the floor the player is on. Stops when the player is there, on another floor, or at the end. */
async function go(t, goal, { most = 150, keep = false } = {}) {
  const { model: m } = t;
  const floor = m.floor;
  for (let i = 0; i < most; i++) {
    if (m.over || m.won || m.floor !== floor || (m.col === goal[0] && m.row === goal[1])) return;
    const input = wise(m, goal);
    await press(t, keep && input === "b" ? towards(m, goal) : input);
  }
  must(false, `never came to ${goal}`);
}
/** Walks to the nearest monster and lets it bite, until one more turn of waiting ends the game. */
async function seekDeath(t) {
  const far = (m) => Math.abs(m.c - t.model.col) + Math.abs(m.r - t.model.row);
  for (let i = 0; i < 250; i++) {
    const next = t.model.copy();
    next.act("a");
    if (next.over) return;
    const near = t.model.here.monsters.reduce((a, b) => (far(b) < far(a) ? b : a), { c: 99, r: 99 });
    await press(t, near.c === 99 || far(near) === 1 ? "a" : towards(t.model, [near.c, near.r]));
  }
  must(false, "the player does not die");
}

/** The way through both floors and back, with the gem. It keeps away from the ogre of the first floor. */
export const TOUR = [[3, 7], [5, 2], [2, 1], [6, 8], [21, 9], [22, 9], [21, 1], [13, 1], [1, 1], [22, 9], [1, 12]];
export { wise };

/** Looks for presses that make all these events happen, among random walks from here, and plays them. */
async function reach(t, events, { ok = () => true, seed = 1, tries = 3000, most = 90, items = 0.06 } = {}) {
  const { pick, chance } = chooser(seed);
  for (let i = 0; i < tries; i++) {
    const m = t.model.copy();
    m.events = new Set();
    const way = [];
    let direction = "right";
    while (way.length < most && !m.over && !m.won) {
      if (chance(0.35)) direction = pick(Object.keys(WAYS));
      way.push(chance(items) ? pick(["a", "b"]) : direction);
      m.act(way.at(-1));
      if (events.every((e) => m.events.has(e)) && ok(m)) {
        for (const input of way) await press(t, input);
        return;
      }
    }
  }
  must(false, `found no way to: ${events}`);
}

export const checks = {
  async "takes one turn for each press, and none for a press that does nothing"(g) {
    const t = twin(g);
    await t.start();
    await play(t, "l d b rr l");
    // Held for a long time, it is still one press.
    await t.act({ input: "right", change: (m) => m.act("right") }, 40, 2);
    t.compare(await g.step(60));
    await play(t, "aa u u");
    must(t.model.turns === 8 && t.model.events.has("wall"), `${t.model.turns} turns`);
  },
  async "rats come, bite and are fought"(g) {
    const t = twin(g);
    await t.start();
    await reach(t, ["fight", "hurt by r", "second way", "equal ways"], { ok: (m) => m.destroyed > 0 && !m.over });
    await play(t, "aaa");
  },
  async "snakes go to and fro and poison, and a potion helps"(g) {
    const t = twin(g);
    await t.start();
    await play(t, "aaaaaa");
    await reach(t, ["hurt by s", "cured"], { ok: (m) => !m.over });
    await reach(t, ["healed", "hurt by s"], { ok: (m) => !m.over });
    await play(t, "aa");
  },
  async "ogres sleep, wake up, act in every second turn and leave a key"(g) {
    const t = twin(g);
    await t.start();
    await reach(t, ["ogre woke", "ogre follows from afar", "hurt by o", "key dropped"], { ok: (m) => !m.over, tries: 6000 });
    await play(t, "aa");
  },
  async "a sleeping ogre wakes up when it loses health"(g) {
    const t = twin(g);
    await t.start();
    // Only possible with ice: without it, an ogre wakes up before fire or a blow can reach it.
    await go(t, [3, 7], { keep: true });
    await go(t, [12, 7], { keep: true });
    await go(t, [10, 6], { keep: true });
    await play(t, "b uu b");
    must(t.model.events.has("ogre woken by a blow"), `the ogre was not burnt asleep: ${JSON.stringify(view(t.model))}`);
    await play(t, "aaaa");
  },
  async "doors need a key, and a sword makes stronger"(g) {
    const t = twin(g);
    await t.start();
    await go(t, [2, 1]);
    await go(t, [14, 8]);
    await play(t, "r");
    must(t.model.events.has("door without a key") || t.model.monsterAt(15, 8), "the door was not tried");
    await go(t, [5, 2]);
    await go(t, [10, 4]); // here the ogre leaves another key
    must(t.model.events.has("key dropped") && t.model.keys, "no ogre was destroyed");
    if (t.model.keys < 2) for (const { kind, c, r } of [...t.model.here.items]) if (kind === "k") await go(t, [c, r]);
    await go(t, [21, 2]);
    must(t.model.strength === 3 && !t.model.over, "the sword was not taken");
    await reach(t, ["fight"], { ok: (m) => !m.over });
  },
  async "fire burns, and ice stops the others"(g) {
    const t = twin(g);
    await t.start();
    await go(t, [3, 7]);
    await reach(t, ["used i", "frozen nest"], { ok: (m) => !m.over && m.ice === 0, items: 0.3, tries: 6000 });
    await go(t, [12, 7]);
    await reach(t, ["used f", "burnt"], { ok: (m) => !m.over, items: 0.2, tries: 6000 });
    await play(t, "aa");
  },
  async "a full bag takes nothing more, and gives the oldest item first"(g) {
    const t = twin(g);
    await t.start();
    for (const goal of [[5, 2], [2, 1], [3, 7], [12, 7], [20, 11]]) await go(t, goal, { keep: true });
    must(t.model.events.has("bag full") && !t.model.over && t.model.bag.length === 3, `the bag was not full: ${t.model.bag}`);
    const look = async () => {
      const [left, top] = t.model.view;
      return g.picture(16 * (t.model.col - left) + 8, 16 * (t.model.row - top) + 8, 12, 12);
    };
    const onItem = await look();
    await press(t, "left");
    must(!t.model.itemAt(t.model.col, t.model.row), "the player still stands on an item");
    assert((await look()) === onItem, "the player should look the same on an item that stays there and on floor");
    await press(t, "b");
    await press(t, "b");
    await go(t, [20, 11], { keep: true });
    await press(t, "right");
  },
  async "the nest makes rats, and every third monster leaves a potion"(g, fresh) {
    const t = twin(g);
    await t.start();
    await play(t, "rruuuuurrrurrddddduurruuruuuuuluudd");
    must(["rat from the nest", "potion dropped", "key dropped", "too many items for a potion"].every((e) => t.model.events.has(e)), `missing: ${[...t.model.events]}`);
    const next = twin(await fresh(1));
    await next.start();
    await play(next, "rrrrrrrrrrlrrrrruuaaaaaa");
    must(next.model.events.has("nest blocked by an item"), "no item lies on the nest");
    await play(next, "aa");
  },
  async "is won by bringing the gem back through both floors"(g) {
    const t = twin(g);
    await t.start();
    await play(t, "rl");
    for (const [i, goal] of TOUR.entries()) {
      await go(t, goal, { keep: i < 5 });
      if (i === 4) await press(t, "b"); // ice, just before the stairs
      const ogre = t.model.floors[0].monsters.find((m) => m.kind === "o");
      must(ogre?.awake === t.model.gem || i === TOUR.length - 1, "only the gem should wake the ogre of the first floor");
    }
    must(t.model.won, "the tour did not win");
    must(["exit without the gem", "stairs", "stairs with ice"].every((e) => t.model.events.has(e)), `missing: ${[...t.model.events]}`);
    await g.step(4, "right");
    t.compare(await g.step(2));
    await g.step(4, "b");
    t.compare(await g.step(2));
    await again(t);
    await play(t, "rrub");
  },
  async "is over without health, and a new game starts from the beginning"(g) {
    const t = twin(g);
    await t.start();
    // The new game must forget taken things, open doors, keys, the sword and the seen squares.
    await go(t, [5, 2]);
    await go(t, [12, 7]);
    await go(t, [20, 11]);
    await go(t, [22, 9]);
    must(t.model.floor === 2 && !t.model.over, "did not reach the second floor");
    await seekDeath(t);
    // The last press stays down. It must not start the next game.
    await t.act({ input: "a", change: (m) => m.act("a") }, 20, 3);
    must(t.model.over, "the game goes on");
    await g.step(4, "left");
    t.compare(await g.step(2));
    await again(t);
    await play(t, "uurrb");
  },
  async "can end by poison or by a bite, and then nothing more happens"(g) {
    const t = twin(g);
    await t.start();
    await reach(t, ["died of poison"], { most: 160, tries: 6000 });
    await again(t);
    await play(t, "rdddddddddalllluuuarrrrrrraaauruurrrruuuauuu");
    must(t.model.events.has("killed by s with new squares in sight"), "no snake killed the player on a new square");
    t.compare(await g.step(10));
  },
  async "follows every rule in long random games"(g) {
    const t = twin(g);
    await t.start();
    for (const seed of [3, 4, 6]) {
      const { chance, pick } = chooser(seed);
      let goals = [...TOUR];
      for (let i = 0; i < 105 && !t.model.over && !t.model.won; i++) {
        const m = t.model;
        while (goals.length > 1 && (String(goals[0]) === String([m.col, m.row]) || (m.floor === 2) !== (goals.length <= 5 && goals.length > 1))) goals.shift();
        await press(t, chance(0.25) ? pick([...Object.keys(WAYS), "a", "b"]) : wise(m, goals[0]));
      }
      if (seed === 6) break;
      if (!t.model.over && !t.model.won) {
        await seekDeath(t);
        await press(t, "a");
      }
      await again(t);
    }
  },
  async "draws what was seen, and nothing else"(g) {
    const t = twin(g);
    await t.start();
    const seen = new Set();
    const NAMES = { r: "a rat", s: "a snake", o: "an ogre", p: "a potion", f: "fire", i: "ice", k: "a key", w: "the sword", g: "the gem" };
    const SQUARES = { "#": "a wall", ".": "floor", D: "a door", E: "the exit", S: "the stairs", N: "the nest" };
    /** What is drawn in each square of the view: [name, centre]. An unseen square has no name. */
    const shown = (m) => {
      const [left, top] = m.view;
      return Array.from({ length: 135 }, (_, i) => {
        const [c, r] = [left + (i % 15), top + Math.floor(i / 15)];
        const thing = m.monsterAt(c, r) ?? m.itemAt(c, r);
        const name = m.col === c && m.row === r ? "the player" : thing ? NAMES[thing.kind] : SQUARES[m.here.map[r][c]];
        const place = [16 * (c - left) + 8, 16 * (r - top) + 8];
        return m.here.seen[r][c] ? [name, place] : [undefined, place, thing];
      });
    };
    const check = async () => {
      const kinds = {}, hidden = [];
      for (const [name, place, thing] of shown(t.model)) {
        if (name) (kinds[name] ??= []).push(place);
        else hidden.push(place);
        seen.add(name ?? (thing ? "something hidden" : "an unseen square"));
      }
      if (hidden.length) kinds["an unseen square"] = hidden;
      const look = await g.look();
      await apart({ look: async () => look }, kinds, 12);
      const looks = hidden.map(([x, y]) => look(x, y, 12, 12));
      const odd = looks.findIndex((l) => l !== looks[0]);
      assert(odd < 0, `the unseen squares should all look the same, but the one at ${hidden[odd]} does not`);
    };
    await play(t, "rr"); // away from the exit
    await check();
    // Plays on, and looks whenever something is shown for the first time.
    let last = 0;
    for (let goal of [[2, 1], [5, 2], [12, 7], [10, 4], "the key", [20, 11], [21, 2], [22, 9], [21, 1], [13, 1], [13, 9], [2, 3]]) {
      const { floor } = t.model;
      if (goal === "the key") {
        const key = t.model.here.items.find((i) => i.kind === "k");
        if (!key) continue; // taken already
        goal = [key.c, key.r];
      }
      let presses = 0;
      while (t.model.floor === floor && String(goal) !== String([t.model.col, t.model.row])) {
        await press(t, wise(t.model, goal));
        must(!t.model.over && ++presses < 100, `the player did not come to ${goal}`);
        if (t.model.turns >= last + 14 && shown(t.model).some(([name]) => name && !seen.has(name))) {
          await check();
          last = t.model.turns;
        }
      }
    }
    const missing = ["the player", "something hidden", ...Object.values(NAMES), ...Object.values(SQUARES)].filter((k) => !seen.has(k));
    must(missing.length === 0, `not drawn: ${missing}`);
  },
};
