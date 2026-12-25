import { tools } from "../../lib/score.mjs";
import { Steps, chooser, must, endsWhileHeld } from "../../lib/twin.mjs";
const { assert } = tools;

export const shape = {
  steps: "number", score: "number", wave: "number", clock: "number", frozen: "number", spare: "number", ammo: Array(3).fill("number"), cities: "string",
  shots: "string", blasts: "string", rockets: "string", planes: "string", boxes: "string", over: "boolean", won: "boolean",
};

const EVERY = 10;
const TARGETS = [20, 50, 80, 110, 160, 210, 240, 270, 300]; // targets 1 to 9
const BASES = [1, 5, 9], CITIES = [2, 3, 4, 6, 7, 8];
const SIZES = [4, 8, 12, 16, 12, 8, 4];
const WAVES = [
  { count: 8, every: 4, speed: 4, planes: [] },
  { count: 12, every: 4, speed: 5, planes: [20] },
  { count: 16, every: 3, speed: 8, planes: [12, 32] },
];
const PLAIN = 1, SPLITTER = 2, ARMOURED = 3, CRACKED = 4;
/** The place after `k` of `n` moves. */
const along = (o) => [o.from[0] + Math.floor(((o.to[0] - o.from[0]) * o.k) / o.n), o.from[1] + Math.floor(((o.to[1] - o.from[1]) * o.k) / o.n)];

class Model {
  constructor() {
    this.seen = new Set();
    this.restart();
  }
  restart() {
    Object.assign(this, { steps: 0, score: 0, wave: 1, clock: 0, frozen: 0, spare: 0, earned: 0, number: 1, ammo: [8, 8, 8], cities: Array(6).fill(true), over: false, won: false });
    Object.assign(this, { shots: [], blasts: [], rockets: [], planes: [], boxes: [], come: 0, ids: 0 });
  }
  copy() {
    const { seen, ...rest } = this;
    return Object.assign(Object.create(Model.prototype), structuredClone(rest), { seen: new Set(seen) });
  }
  next() {
    this.number = (this.number * 13 + 7) % 64;
    return this.number;
  }
  nearest(x, able) {
    let best = -1;
    BASES.forEach((b, i) => {
      if (able(i) && (best < 0 || Math.abs(TARGETS[b - 1] - x) < Math.abs(TARGETS[BASES[best] - 1] - x))) best = i;
    });
    return best;
  }
  touch(x, y) {
    if (this.over || this.won) return;
    if (y >= 150) return void this.seen.add("touched too low");
    const base = this.nearest(x, (i) => this.ammo[i] > 0);
    if (base < 0) return void this.seen.add("no ammunition at all");
    if (base !== this.nearest(x, () => true)) this.seen.add("another base fires");
    this.ammo[base]--;
    const from = [TARGETS[BASES[base] - 1], 160];
    this.shots.push({ from, to: [x, y], k: 0, n: Math.ceil(Math.max(Math.abs(x - from[0]), Math.abs(y - 160)) / 24), at: from });
  }
  blast(at, level) {
    this.blasts.push({ at, level, age: 0, id: ++this.ids });
  }
  rocket(kind, from, target) {
    const to = [TARGETS[target - 1], 160];
    this.rockets.push({ kind, from, to, target, k: 0, n: (160 - from[1]) / WAVES[this.wave - 1].speed, at: from, by: 0 });
  }
  gain(points) {
    this.score += points;
    while (Math.floor(this.score / 500) > this.earned) {
      this.earned++;
      this.spare++;
      this.seen.add("a spare city");
    }
  }
  step() {
    if (this.over || this.won) return;
    this.steps++;
    const wave = WAVES[this.wave - 1];
    const move = (o) => {
      o.k++;
      o.at = along(o);
      return o.k === o.n;
    };

    // 1. Blasts
    this.blasts = this.blasts.filter((b) => ++b.age < SIZES.length);
    // 2. Shots
    this.shots = this.shots.filter((s) => {
      if (!move(s)) return true;
      this.blast(s.at, 1);
      return false;
    });

    if (this.frozen > 0) {
      this.frozen--;
      this.seen.add("stood still");
    } else {
      this.clock++;
      // 3. Rockets
      const parts = [];
      this.rockets = this.rockets.filter((r) => {
        const arrived = move(r);
        if (arrived) {
          this.blast(r.at, 1);
          const city = CITIES.indexOf(r.target), base = BASES.indexOf(r.target);
          if (city >= 0) {
            this.seen.add(this.cities[city] ? "a city is destroyed" : "a destroyed city is hit");
            this.cities[city] = false;
          } else {
            if (this.ammo[base]) this.seen.add("a base loses its ammunition");
            this.ammo[base] = 0;
          }
          return false;
        }
        if (r.kind === SPLITTER && r.at[1] === 80) {
          for (const t of [r.target - 1, r.target, r.target + 1]) if (t >= 1 && t <= 9) parts.push([r.at, t]);
          this.seen.add(r.target === 1 || r.target === 9 ? "split into two" : "split into three");
          return false;
        }
        return true;
      });
      for (const [at, t] of parts) this.rocket(PLAIN, at, t);
      // 4. Planes
      this.planes = this.planes.filter((p) => {
        p.at = [p.at[0] + 8, 40];
        if (p.at[0] >= 320) return false;
        if (p.at[0] % 64 === 0) {
          this.rocket(PLAIN, p.at, 1 + (this.next() % 9));
          this.seen.add("a plane drops a rocket");
        }
        return true;
      });
      // 5. New ones
      if (wave.planes.includes(this.clock)) this.planes.push({ at: [0, 40] });
      if (this.clock % wave.every === 0 && this.come < wave.count) {
        this.come++;
        const x = this.next() * 5;
        this.rocket(this.come % 5 === 0 ? ARMOURED : this.come % 4 === 0 ? SPLITTER : PLAIN, [x, 0], 1 + (this.next() % 9));
      }
    }

    // 6. Boxes
    this.boxes = this.boxes.filter((b) => {
      b.at = [b.at[0], b.at[1] + 4];
      if (b.at[1] < 160) return true;
      const base = this.nearest(b.at[0], () => true);
      if (!this.ammo[base] && this.ammo.some((n) => n)) this.seen.add("a box supplies an empty base");
      this.ammo[base] += 3;
      if (this.ammo[base] > 8) this.seen.add("more than 8 ammunition");
      this.seen.add("a box lands");
      return false;
    });

    // 7. Catching. Blasts that appear on the way take part too.
    for (let i = 0; i < this.blasts.length; i++) {
      const b = this.blasts[i], size = SIZES[b.age];
      const inside = ({ at }) => Math.abs(at[0] - b.at[0]) <= size && Math.abs(at[1] - b.at[1]) <= size;
      this.rockets = this.rockets.filter((r) => {
        if (!inside(r) || r.by === b.id) return true;
        if (r.kind === ARMOURED) {
          r.kind = CRACKED;
          r.by = b.id;
          this.seen.add("cracked");
          return true;
        }
        if (r.kind === CRACKED) this.seen.add("a cracked one is destroyed");
        if (r.kind === SPLITTER) this.seen.add("a splitter is destroyed");
        if (b.level > 1) this.seen.add("a chain");
        if (b.level > 2) this.seen.add("a longer chain");
        if (b.age === 0 && b.level > 1) this.seen.add("a new blast catches at once");
        this.gain([10, 20, 0, 30][r.kind - 1] * b.level);
        this.blast(r.at, b.level + 1);
        return false;
      });
      this.planes = this.planes.filter((p) => {
        if (!inside(p)) return true;
        this.gain(50 * b.level);
        this.boxes.push({ at: p.at });
        this.seen.add("a plane is destroyed");
        return false;
      });
      this.boxes = this.boxes.filter((x) => {
        if (x.at[1] < 80 || !inside(x)) return true;
        if (x.at[1] === 80) this.seen.add("a box at y = 80 is caught");
        if (this.frozen) this.seen.add("frozen again");
        this.frozen = 8;
        this.seen.add("a box is caught");
        return false;
      });
    }

    // 8. End
    if (!this.cities.includes(true)) this.over = true;
    else if (this.come === wave.count && !this.rockets.length && !this.planes.length && !this.boxes.length && !this.shots.length && !this.blasts.length) {
      const spare = this.spare, destroyed = this.cities.filter((c) => !c).length;
      this.gain(5 * this.ammo.reduce((a, b) => a + b) + 20 * this.cities.filter(Boolean).length);
      if (this.spare > spare) this.seen.add("the bonus brings a spare city");
      if (this.wave === 3) this.won = true;
      else {
        if (this.spare > 1 && destroyed > 1) this.seen.add("two cities are rebuilt at once");
        if (this.frozen) this.seen.add("a wave ends while things stand still");
        while (this.spare && this.cities.includes(false)) {
          this.cities[this.cities.indexOf(false)] = true;
          this.spare--;
          this.seen.add("a city is rebuilt");
        }
        Object.assign(this, { wave: this.wave + 1, clock: 0, come: 0, frozen: 0, ammo: [8, 8, 8] });
        this.seen.add(`wave ${this.wave}`);
      }
    }
  }
}

const put = (list, more = () => []) => list.map((o) => [...o.at, ...more(o)].join(",")).join(" ");
const view = (m) => ({
  steps: m.steps, score: m.score, wave: m.wave, clock: m.clock, frozen: m.frozen, spare: m.spare, ammo: m.ammo, cities: m.cities.map((c) => (c ? "x" : ".")).join(""),
  shots: put(m.shots), blasts: put(m.blasts, (b) => [SIZES[b.age]]), rockets: put(m.rockets, (r) => [r.kind]), planes: put(m.planes), boxes: put(m.boxes),
  over: m.over, won: m.won,
});
const twin = (g) => new Steps(g, new Model(), view, EVERY);
const restart = { input: "a", change: (m) => (m.over || m.won) && m.restart() };
const touch = (x, y) => ({ input: `@${x},${y}`, change: (m) => m.touch(x, y) });
const saw = (t, ...events) => events.forEach((e) => must(t.model.seen.has(e), `never seen: ${e}`));

/** Plays a list like "3:100,40 8:20,60": after step 3 touch (100, 40). `each` is called after every step. */
async function play(t, script, { until = 1000, each = async () => false } = {}) {
  const touches = new Map(script.split(" ").map((part) => {
    const [step, place] = part.split(":");
    return [Number(step), place.split(",").map(Number)];
  }));
  while (!t.model.over && !t.model.won && t.model.steps < until) {
    const place = touches.get(t.model.steps);
    await t.step({ presses: place ? [touch(...place)] : [] });
    if (await each()) break;
  }
}

// Games of players who look ahead, but often do nothing. They were searched for the rare events that the checks name.
const WON = "5:102,30 10:203,23 11:45,13 18:286,11 25:102,20 29:261,23 70:150,30 71:204,24 79:2,35 81:148,29 106:132,77 111:262,83 114:249,138 115:214,39 "
  + "122:69,89 146:160,36 167:131,103 169:20,27 170:94,118 172:181,46 173:282,93 177:100,123 178:135,44 179:96,29 180:179,131 181:179,84 "
  + "188:209,14 193:7,124 206:255,32";
const BOXES = "4:102,24 7:209,6 10:48,13 17:271,14 19:271,19 22:92,12 26:258,12 46:147,33 48:204,28 49:270,18 51:145,17 52:6,39 66:149,60 71:175,82 77:264,31 79:100,60 81:46,21 85:207,17 "
  + "100:156,30 101:220,12 103:13,36 104:91,11 111:57,37 112:81,50 116:266,18 121:209,14 127:37,34 133:138,34 134:104,19 136:27,78";
const CHAIN = "5:96,45 14:45,21 18:212,56 20:251,32 23:239,46 25:102,25 29:253,20 45:152,32 46:209,15 49:263,14 54:144,18 55:5,35 61:86,20 63:108,33 "
  + "69:146,36 75:260,17 77:72,45 91:208,35 93:55,77 111:175,61 117:109,51 118:70,35 119:155,105 122:292,18";
const STILL = "3:102,20 13:50,12 17:214,42 32:255,27 40:144,98 41:144,105 58:201,11 62:131,50 63:266,21 65:149,19 76:111,34 87:198,90 90:203,54 91:149,105 "
  + "97:132,60 99:188,17 100:233,36 101:99,127 116:216,39";
const REPAIR = "6:89,42 17:213,41 33:234,106 40:30,111 42:137,97 45:108,118 50:279,85 55:75,149 62:273,114 70:295,149 71:299,149 87:203,19 92:86,86 "
  + "107:285,136 108:201,112 110:271,114 113:237,113 118:143,115 119:250,60 126:115,102 127:260,95 128:100,126 138:188,76";
const PICTURES = "1:101,12 7:202,15 14:44,18 21:264,27 26:253,6 33:113,44 67:161,17 78:229,63 87:107,34 88:187,64 93:151,60 97:172,31 99:128,94 100:143,64 "
  + "107:98,101 116:232,26 118:191,9";

/** Everything that is drawn, with its place and half of the greatest size it may have. */
function things(m) {
  const names = { [PLAIN]: "a plain rocket", [SPLITTER]: "a splitter", [ARMOURED]: "an armoured rocket", [CRACKED]: "a cracked rocket" };
  return [
    ...m.rockets.map((r) => ({ name: names[r.kind], at: r.at, half: [6, 6] })),
    ...m.shots.map((s) => ({ name: "a shot", at: s.at, half: [6, 6] })),
    ...m.planes.map((p) => ({ name: "a plane", at: p.at, half: [6, 6] })),
    ...m.boxes.map((b) => ({ name: "a box", at: b.at, half: [6, 6] })),
    ...m.blasts.map((b) => ({ name: "a blast", at: b.at, half: [Math.max(6, SIZES[b.age]), Math.max(6, SIZES[b.age])], size: SIZES[b.age] })),
    ...BASES.map((t) => ({ name: "a base", at: [TARGETS[t - 1], 165], half: [10, 5] })),
    ...CITIES.map((t, i) => ({ name: m.cities[i] ? "a city" : "a destroyed city", at: [TARGETS[t - 1], 165], half: [10, 5] })),
  ];
}
/** Those that are whole on the screen, and that nothing else overlaps. */
function alone(m) {
  const all = things(m);
  const apart = (a, b) => [0, 1].some((i) => Math.abs(a.at[i] - b.at[i]) > a.half[i] + b.half[i]);
  const whole = ({ at, half }) => at[0] >= half[0] && at[0] <= 320 - half[0] && at[1] >= half[1] && at[1] <= 170 - half[1];
  const empty = [];
  for (let x = 10; x < 320; x += 20) for (let y = 10; y < 150; y += 20) empty.push({ name: "nothing", at: [x, y], half: [6, 6] });
  return [...all, ...empty].filter((a) => whole(a) && all.every((b) => a === b || apart(a, b)));
}

export const checks = {
  async "starts with six cities, and steps every 10 ticks"(g) {
    const t = twin(g);
    await t.start();
    const states = await g.trace(100);
    const at = states.flatMap((s, i) => (i && s.steps !== states[i - 1].steps ? [i] : []));
    assert(at.length >= 9 && at.slice(1).every((x, i) => Math.abs(x - at[i] - EVERY) <= 1), "there should be a step every 10 ticks");
  },
  async "fires from the nearest base that has ammunition"(g) {
    const t = twin(g);
    await t.start();
    const places = [[90, 100], [230, 100], [231, 149], [0, 0], [160, 150], [20, 155], [161, 20]];
    while (places.length < 27) places.push([[30, 40], [140, 90], [60, 141], [33, 70]][places.length % 4]);
    for (const place of places) await t.step({ presses: [touch(...place)] });
    saw(t, "touched too low", "another base fires", "no ammunition at all");
    await t.run(8);
  },
  async "cracks armour, and gives more points in a chain"(g) {
    const t = twin(g);
    await t.start();
    await play(t, CHAIN, { until: 128 });
    saw(t, "cracked", "a chain", "a new blast catches at once");
  },
  async "drops boxes from planes: ammunition on the ground, a standstill if caught"(g) {
    const t = twin(g);
    await t.start();
    await play(t, BOXES, { until: 154 });
    saw(t, "a plane is destroyed", "a box lands", "a box supplies an empty base", "more than 8 ammunition", "a box at y = 80 is caught", "stood still");
  },
  async "starts the next wave at once, also if things stand still"(g) {
    const t = twin(g);
    await t.start();
    await play(t, STILL, { until: 118 });
    saw(t, "a wave ends while things stand still");
  },
  async "repairs as many cities as it can after a wave"(g) {
    const t = twin(g);
    await t.start();
    await play(t, REPAIR, { until: 164 });
    saw(t, "two cities are rebuilt at once", "the bonus brings a spare city", "a longer chain");
  },
  async "is won after three waves, with spare cities, and starts again from the beginning"(g) {
    const t = twin(g);
    await t.start();
    await play(t, WON);
    must(t.model.won, "the script did not win");
    saw(t, "a spare city", "a city is rebuilt", "a cracked one is destroyed", "a splitter is destroyed", "a destroyed city is hit", "frozen again");
    await t.act(touch(100, 60));
    t.compare(await g.step(25));
    await t.act(restart);
    await play(t, WON, { until: 24 });
  },
  async "flies and splits by the rules, is over when no city stands, and stays over if a was already down"(g) {
    const t = twin(g);
    await t.start();
    await endsWhileHeld(t, "a", EVERY);
    must(t.model.over, "not over");
    saw(t, "a city is destroyed", "a base loses its ammunition", "split into two", "split into three", "a plane drops a rocket");
    await t.act(touch(60, 60));
    await t.act(restart);
    await play(t, "1:100,80 3:200,30", { until: 12 });
  },
  async "does nothing when a is pressed during a game"(g) {
    const t = twin(g);
    await t.start();
    await t.run(9);
    for (let i = 0; i < 3; i++) await t.step({ presses: [restart] });
  },
  async "follows every rule in long random games"(g) {
    const t = twin(g);
    await t.start();
    for (const seed of [5, 17]) {
      const { below, chance, pick } = chooser(seed);
      for (let i = 0; i < 120; i++) {
        if (t.model.over || t.model.won) await t.act(restart);
        const seen = [...t.model.rockets, ...t.model.planes, ...t.model.boxes];
        const presses = [];
        if (chance(0.3) && seen.length) {
          const [x, y] = pick(seen).at;
          presses.push(touch(Math.min(319, Math.max(0, x + below(25) - 12)), Math.min(159, y + 10 + below(20))));
        }
        await t.step({ presses });
      }
    }
  },
  async "draws everything, and nothing that is gone"(g) {
    const t = twin(g);
    await t.start();
    const known = new Map(), kinds = new Set();
    const show = async () => {
      const m = t.model, visible = alone(m);
      if (![24, 60, 75, 92, 97, 102, 124].includes(m.steps)) return;
      const look = await g.look();
      const ground = look(...visible.find((v) => v.name === "nothing").at, 1, 1);
      for (const { name, at: [x, y], half: [w, h], size } of visible) {
        // A small thing is compared with its surroundings, up to the greatest size it may have.
        const seen = look(x, y, 2 * w, 2 * h);
        const where = `at ${x},${y} in step ${m.steps}`;
        const filled = seen.split(",").filter((pixel) => pixel !== ground).length;
        if (name === "nothing") assert(filled === 0, `nothing should be drawn ${where}`);
        else if (name !== "a destroyed city") assert(filled >= 30, `${name} should be drawn ${where}`);
        if (name === "a blast") assert(filled >= (2 * size - 2) ** 2, `the blast ${where} should be a filled square with sides of ${2 * size}`);
        const other = known.get(seen);
        if (name === "a destroyed city") assert(other !== "a city", `a destroyed city ${where} should look different from one that stands`);
        else {
          assert(!other || other === name, `${name} ${where} should look different from ${other}`);
          known.set(seen, name);
        }
        kinds.add(name);
      }
    };
    await play(t, PICTURES, { each: show, until: 125 });
    must(kinds.size === 12, `only drew ${[...kinds].join(", ")}`);
  },
};
