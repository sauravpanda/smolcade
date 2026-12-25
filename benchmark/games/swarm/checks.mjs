import { tools } from "../../lib/score.mjs";
import { Steps, apart, byKind, chooser, must, endsWhileHeld } from "../../lib/twin.mjs";
const { assert, same } = tools;

export const shape = {
  steps: "number", health: "number", level: "number", points: "number", bombs: "number", destroyed: "number",
  player: ["number", "number"], monsters: "string", shots: "string", magnets: "string", gems: "string", over: "boolean", won: "boolean",
};

const EVERY = 6, LAST = 200;
const KINDS = { c: { health: 1, walks: 2, bite: 1, worth: 1 }, b: { health: 1, walks: 1, bite: 1, worth: 2 }, g: { health: 4, walks: 3, bite: 2, worth: 3 } };
const ORDER = "ccbcgbcb";
const distance = (a, b) => Math.max(Math.abs(a.c - b.c), Math.abs(a.r - b.r));
const toward = (a, b) => [Math.sign(b.c - a.c), Math.sign(b.r - a.r)];
const on = (a, b) => a.c === b.c && a.r === b.r;

export class Model {
  constructor() {
    this.seen = new Set();
    this.restart();
  }
  restart() {
    Object.assign(this, {
      steps: 0, health: 6, level: 1, points: 0, bombs: 1, destroyed: 0, player: { c: 20, r: 10 }, monsters: [], shots: [], magnets: [], gems: [],
      over: false, won: false, pace: 5, barrels: 1, reach: 2, shotAt: null, bittenAt: null, held: false, dry: false, came: 0, ids: 0,
    });
  }
  copy() {
    const next = Object.assign(Object.create(Model.prototype), structuredClone({ ...this, seen: null }));
    next.seen = new Set();
    return next;
  }
  add(kind, c, r) {
    this.monsters.push({ id: ++this.ids, kind, c, r, health: KINDS[kind].health });
  }
  hurt(monster, amount) {
    monster.health -= amount;
    if (monster.health > 0) return;
    const { c, r, kind } = monster;
    this.monsters.splice(this.monsters.indexOf(monster), 1);
    this.destroyed++;
    if (this.destroyed % 12 === 0) this.magnets.push({ c, r });
    else this.gems.push({ c, r, worth: KINDS[kind].worth, left: this.steps, flies: false });
    if (kind !== "g") return;
    for (const x of [c - 1, c + 1]) if (x >= 0 && x < 40) this.add("c", x, r);
    if (c === 0 || c === 39) this.seen.add("a giant destroyed at the side");
  }
  nearest(from) {
    return this.monsters.reduce((best, m) => (best && distance(best, from) <= distance(m, from) ? best : m), undefined);
  }
  levelUp() {
    this.level++;
    const upgrade = (this.level - 2) % 5;
    if (upgrade === 0) this.pace--;
    if (upgrade === 1) this.barrels++;
    if (upgrade === 2) this.reach++;
    if (upgrade === 3) this.health += 2;
    if (upgrade === 4) this.bombs++;
    this.seen.add(`level ${this.level}`);
  }
  step(hold) {
    if (this.over || this.won) return;
    const { player, seen } = this;
    const held = (name) => hold.split("+").includes(name);
    const n = ++this.steps;
    // 1. Player
    const from = { ...player };
    const [dc, dr] = [held("right") - held("left"), held("down") - held("up")];
    player.c = Math.min(39, Math.max(0, player.c + dc));
    player.r = Math.min(19, Math.max(0, player.r + dr));
    if (dc && dr && !on(from, player) && (from.c === player.c || from.r === player.r)) seen.add("slides along the edge");
    // 2. Bomb
    if (!held("a")) this.dry = false;
    else if (!this.held && !this.bombs) this.dry = true;
    else if (this.dry && this.bombs) seen.add("a bomb comes while a stays down");
    if (held("a") && !this.held && this.bombs) {
      this.bombs--;
      const near = this.monsters.filter((m) => distance(m, player) <= 4);
      if (this.monsters.some((m) => distance(m, player) === 4)) seen.add("bomb at distance 4");
      if (this.monsters.some((m) => distance(m, player) === 5)) seen.add("bomb spares distance 5");
      for (const m of near) {
        this.hurt(m, 3);
        seen.add(m.health > 0 ? "a giant survives a bomb" : `a bomb destroys ${m.kind}`);
      }
    } else if (held("a") && this.held && this.bombs) seen.add("a stays down");
    else if (held("a") && !this.held) seen.add("no bomb left");
    this.held = held("a");
    // 3. Magnets
    const magnets = this.magnets.filter((m) => !on(m, player));
    if (magnets.length < this.magnets.length) {
      if (this.gems.filter((g) => !g.flies && distance(g, player) > this.reach).length > 1) seen.add("a magnet pulls gems");
      for (const g of this.gems) g.flies = true;
    }
    this.magnets = magnets;
    // 4. Gems
    this.gems = this.gems.filter((gem) => {
      if (!gem.flies && distance(gem, player) <= this.reach) {
        gem.flies = true;
        if (n - gem.left === 30) seen.add("a gem saved in its last step");
      }
      if (!gem.flies) {
        if (n - gem.left >= 30) seen.add("a gem gets too old");
        return n - gem.left < 30;
      }
      if (n - gem.left > 30) seen.add("an old gem flies");
      for (let i = 0; i < 2 && !on(gem, player); i++) {
        const [c, r] = toward(gem, player);
        gem.c += c;
        gem.r += r;
      }
      if (!on(gem, player)) {
        if (distance(gem, player) > this.reach) seen.add("a gem follows from far away");
        return true;
      }
      this.points += gem.worth;
      const price = 3 + 2 * this.level;
      if (this.points >= price) {
        if (this.points > price) seen.add("points left over");
        this.points -= price;
        this.levelUp();
      }
      return false;
    });
    // 5. Shots fly
    this.shots = this.shots.filter((shot) => {
      for (let i = 0; i < 3; i++) {
        let target = this.monsters.find((m) => m.id === shot.target);
        if (!target) {
          target = this.nearest(shot);
          seen.add(target ? "a shot takes a new aim" : "a shot without any monster");
          if (!target) return false;
          shot.target = target.id;
        }
        const [c, r] = toward(shot, target);
        shot.c += c;
        shot.r += r;
        const hit = this.monsters.find((m) => on(m, shot));
        if (hit) {
          if (hit !== target) seen.add("a shot hits another monster");
          if (this.monsters.filter((m) => on(m, shot)).length > 1) seen.add("a shot hits the oldest of several");
          if (hit.kind === "g" && hit.health === 1) seen.add("a shot destroys a giant");
          this.hurt(hit, 1);
          return false;
        }
      }
      if (++shot.moves === 4) seen.add("a shot wears out");
      return shot.moves < 4;
    });
    // 6. Shooting
    const targets = this.monsters.filter((m) => distance(m, player) <= 12).sort((a, b) => distance(a, player) - distance(b, player) || a.id - b.id);
    if (targets.length && (this.shotAt === null || n - this.shotAt >= this.pace)) {
      if (this.shotAt !== null && n - this.shotAt > this.pace) seen.add("waits for a monster to shoot at");
      if (targets.length < this.barrels) seen.add("more barrels than monsters");
      if (targets.length > this.barrels && distance(targets[this.barrels], player) === distance(targets[this.barrels - 1], player)) seen.add("a tie for the last barrel");
      if (this.barrels > 1 && targets.length > 1) seen.add("several shots at once");
      for (const m of targets.slice(0, this.barrels)) this.shots.push({ ...player, target: m.id, moves: 0 });
      this.shotAt = n;
    }
    // 7. Monsters walk
    for (const m of this.monsters) {
      if (n % KINDS[m.kind].walks || on(m, player)) continue;
      const [c, r] = toward(m, player);
      const ways = m.kind === "b" ? [[c, r]] : [[c, r], [c, 0], [0, r]].filter(([x, y]) => x || y);
      const k = ways.findIndex(([x, y]) => m.kind === "b" || !this.monsters.some((o) => o !== m && on(o, { c: m.c + x, r: m.r + y })));
      if (k < 0) seen.add("a monster is stuck");
      else {
        if (k === 1 && c && r) seen.add("goes round by the column");
        if (k === 2) seen.add("goes round by the row");
        m.c += ways[k][0];
        m.r += ways[k][1];
      }
    }
    // 8. Bites
    const biting = this.monsters.filter((m) => on(m, player));
    if (biting.length && (this.bittenAt === null || n - this.bittenAt > 5)) {
      if (biting.length > 1) seen.add("several bites at once");
      if (n - this.bittenAt === 6) seen.add("bitten again after 6 steps");
      if (biting.some((m) => m.kind === "g")) seen.add("bitten by a giant");
      this.health = Math.max(0, this.health - biting.reduce((sum, m) => sum + KINDS[m.kind].bite, 0));
      this.monsters = this.monsters.filter((m) => m.kind !== "b" || !on(m, player));
      this.bittenAt = n;
    } else if (biting.length) seen.add("safe after a bite");
    // 9. New monsters
    if (n % 4 === 0) {
      for (let i = 0; i < Math.ceil(n / 40); i++) {
        const k = ++this.came;
        const [c, r] = [(k * 13 + 5) % 40, (k * 7 + 3) % 20];
        this.add(ORDER[(k - 1) % 8], ...[[0, r], [c, 0], [39, r], [c, 19]][k % 4]);
      }
    }
    // 10. End
    if (!this.health) this.over = true;
    else if (n === LAST) this.won = true;
    this.most = Math.max(this.most ?? 0, this.monsters.length + this.shots.length + this.gems.length + this.magnets.length);
  }
}

const list = (all, ...more) => all.map((x) => [x.c, x.r, ...more.map((key) => x[key])].join()).join(" ");
export const view = (m) => ({
  steps: m.steps, health: m.health, level: m.level, points: m.points, bombs: m.bombs, destroyed: m.destroyed, player: [m.player.c, m.player.r],
  monsters: m.monsters.map((x) => [x.kind, x.c, x.r, x.health].join()).join(" "), shots: list(m.shots), magnets: list(m.magnets), gems: list(m.gems, "worth"),
  over: m.over, won: m.won,
});

// Scripts were found by a bot that plays the model. Each digit is what is held in one step.
const HOLD = ["none", "left", "right", "up", "down", "left+up", "right+up", "left+down", "right+down", "a"];
const WIN = "00000000110000022880887771111151115585545553383881112212215572020077045333336622222228060044477755740755550553355400443333300000408973650000443400433300228895003001000011443430343400034000381498200533";
/** Dies in step 200. */
const LATE = "00000000110000022880887771111151115585545553383881112212215572020077045333336622222228060044477755740755550553355400443333300000408973650000443400433300228895003001000011443430343411114466666666000777";
const MAGNET = "00000000113333062880174047771111455444544556888222003966211121222";
const BOMB = "0000000000000000000000000440342122224005558844221775055301186666009";
const BITES = "0000000052000040000000000440002122008123108242211775725531569340004000007200621104415732";
const SAVED = "00000000000000000000000004403421222240051577777551";
const TWO_BOMBS = "5533355144444777777111121337444444002222222222222222686666626225422744614211110121622222777715555575505455401777";
const WORN = "0000000011200000222408747717155111547749222";

const start = async (g) => {
  const t = new Steps(g, new Model(), view, EVERY);
  await t.start();
  return t;
};
const play = async (t, script) => {
  for (const digit of script) await t.run(1, HOLD[digit]);
};
const proves = (t, ...events) => events.forEach((e) => must(t.model.seen.has(e), `never: ${e}`));
/** Starts a new game with b. The answer comes right after the start, so that the steps stay in time with the requests. */
const again = async (t) => {
  must(t.model.over || t.model.won, "the game goes on");
  t.model.restart();
  t.done.push("b");
  t.compare(await t.g.step(3, "b"));
};

export const checks = {
  async "starts empty, and steps every 6 ticks"(g) {
    await start(g);
    const states = await g.trace(60);
    const at = states.flatMap((s, i) => (i && s.steps !== states[i - 1].steps ? [i] : []));
    assert(at.length >= 8 && at.slice(1).every((x, i) => Math.abs(x - at[i] - EVERY) <= 1), `there should be a step every ${EVERY} ticks`);
  },
  async "moves in 8 directions, and slides along the edges"(g) {
    const t = await start(g);
    for (const [n, hold] of [[2, "left+up"], [2, "right+up"], [2, "right+down"], [2, "left+down"], [2, "left+right"], [2, "up+down+left"], [2, "left+right+up"], [1, "left+right+up+down"], [12, "right+up"], [9, "right+down"], [2, "up"]]) await t.run(n, hold);
    proves(t, "slides along the edge");
  },
  async "is lost by a player who does nothing, and b starts a new game"(g) {
    const t = await start(g);
    await t.run(LAST);
    must(t.model.over, "the game goes on");
    proves(t, "a monster is stuck", "goes round by the column", "goes round by the row", "safe after a bite", "bitten again after 6 steps", "a gem gets too old", "a shot destroys a giant");
    t.compare(await g.step(20, "left+a"));
    t.compare(await g.step(10));
    await again(t);
    await t.run(14, "right+a");
  },
  async "lets gems fly to the player, also in their last step"(g) {
    const t = await start(g);
    await play(t, SAVED);
    proves(t, "a gem saved in its last step", "level 2");
    await t.run(6);
  },
  async "leaves magnets, which pull all gems"(g) {
    const t = await start(g);
    await play(t, MAGNET);
    proves(t, "a magnet pulls gems", "a gem follows from far away");
    await t.run(6, "right");
  },
  async "uses a bomb for each new press of a"(g) {
    const t = await start(g);
    await play(t, BOMB);
    proves(t, "a bomb destroys g", "a bomb destroys b", "a giant survives a bomb", "bomb at distance 4", "bomb spares distance 5");
    while (!t.model.over) await t.run(1, "a");
    await again(t);
    // The last game ended with a held down. That does not count for this one.
    await t.run(1, "a");
    must(!t.model.bombs, "the first step used no bomb");
    await t.run(2, "a");
  },
  async "keeps the second bomb while a stays down"(g) {
    const t = await start(g);
    await play(t, TWO_BOMBS);
    await t.run(4, "a");
    proves(t, "a stays down");
    await t.run(1);
    await t.run(2, "left+a");
  },
  async "loses shots without a monster, and shots that fly too long"(g) {
    const t = await start(g);
    await t.run(5, "up");
    await t.run(1, "up+a");
    proves(t, "a shot without any monster");
    await t.run(8, "a");
    while (!t.model.over) await t.run(1);
    await again(t);
    await play(t, WORN);
    proves(t, "a shot wears out");
    await t.run(4);
  },
  async "adds up the bites of all monsters on the square"(g) {
    const t = await start(g);
    await play(t, BITES);
    proves(t, "several bites at once", "bitten by a giant");
    await t.run(4);
  },
  async "is won after step 200, with many upgrades"(g) {
    const t = await start(g);
    await play(t, WIN.slice(0, 189));
    // Presses a without a bomb, and holds it until a level gives one.
    for (const digit of WIN.slice(189, 192)) await t.run(1, digit === "0" ? "a" : `${HOLD[digit]}+a`);
    await play(t, WIN.slice(192));
    must(t.model.won, "the script does not win");
    proves(t, "a bomb comes while a stays down", "level 11", "several shots at once", "a shot takes a new aim", "a shot hits another monster", "a shot hits the oldest of several", "a tie for the last barrel", "an old gem flies", "a giant destroyed at the side", "points left over");
    t.compare(await g.step(20, "right+a"));
    await again(t);
    await play(t, SAVED);
  },
  async "can be lost in step 200, and follows every rule in random games"(g) {
    const t = await start(g);
    await play(t, LATE);
    must(t.model.over && t.model.steps === LAST, "the script does not die in step 200");
    proves(t, "level 11");
    await again(t);
    t.model.seen.clear();
    const { pick, chance } = chooser(2);
    let hold = "none";
    for (let i = 0; i < 90; i++) {
      if (t.model.over || t.model.won) await again(t);
      if (chance(0.3)) hold = pick([...HOLD, "left+a", "up+a", "down+right+a", "left+right", "up+down+right"]);
      await t.run(1, hold);
    }
    proves(t, "level 2", "no bomb left");
  },
  async "stays over if b was already down when the game ended"(g) {
    const t = await start(g);
    await endsWhileHeld(t, "b", EVERY);
    await again(t);
    await t.run(3);
  },
  async "draws everything, and nothing that is gone"(g) {
    const t = await start(g);
    const squares = Array.from({ length: 800 }, (_, i) => ({ c: i % 40, r: Math.floor(i / 40) }));
    const names = { c: "a crawler", b: "a bat", g: "a giant" };
    const check = async (...wanted) => {
      const m = t.model;
      const kindOf = (s) => {
        const here = new Set([
          ...m.monsters.filter((x) => on(x, s)).map((x) => names[x.kind]), on(m.player, s) && "the player", m.shots.some((x) => on(x, s)) && "a shot",
          m.gems.some((x) => on(x, s)) && "a gem", m.magnets.some((x) => on(x, s)) && "a magnet",
        ].filter(Boolean));
        return here.size > 1 ? undefined : [...here][0] ?? "an empty square";
      };
      const kinds = byKind(squares, kindOf, ({ c, r }) => [8 * c + 4, 8 * r + 24]);
      for (const name of wanted) must(kinds[name], `${name} is not in the field at step ${m.steps}`);
      await apart(g, kinds, 8);
    };
    const all = [...Object.values(names), "the player", "a shot", "a gem", "a magnet"];
    let pictures = 0;
    const texts = new Set(), tops = new Set();
    for (const digit of MAGNET) {
      await t.run(1, HOLD[digit]);
      if ([30, 59, 65].includes(t.model.steps)) {
        pictures++;
        await check(...(t.model.steps === 59 ? all : []));
        texts.add([t.model.health, t.model.level, t.model.bombs].join());
        tops.add(await g.picture(160, 10, 320, 20));
      }
    }
    must(pictures === 3 && texts.size > 1, "the game ended too early, or the texts never changed");
    assert(tops.size >= texts.size, "the health, the level and the bombs should be shown as text above y = 20");
    while (!t.model.over) await t.run(1);
    await again(t);
    await t.run(18);
    await check("a crawler", "a bat");
  },
};
