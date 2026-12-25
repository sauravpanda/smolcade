import { tools } from "../../lib/score.mjs";
import { Steps, endsWhileHeld, must } from "../../lib/twin.mjs";
const { assert } = tools;

export const shape = {
  steps: "number", score: "number", lives: "number", speed: "number", fuel: "number", time: "number", air: "number", slide: "number", safe: "number",
  row: "number", column: "number", things: "string", police: "string", over: "boolean", won: "boolean",
};

const PIECES = [[24, 0], [16, -1], [12, 0], [32, 1], [20, 0], [24, -1], [8, 0], [16, -1], [16, 0], [24, 1]];
const LEFT = [12];
while (LEFT.length < 700) for (const [n, way] of PIECES) for (let i = 1; i <= n; i++) LEFT.push(LEFT.at(-1) + (i % 4 === 0 ? way : 0));
const KINDS = "ctofwrnc";
const FINISH = 600;
const isVehicle = (t) => "cwtn".includes(t.kind);
class Model {
  constructor() { this.seen = new Set(); this.restart(); }
  restart() {
    Object.assign(this, {
      steps: 0, score: 0, lives: 3, row: 0, column: 15, speed: 0, fuel: 100, time: 60, air: 0, slide: 0, slideWay: 0, safe: 0,
      things: [], police: null, fast: 0, number: 9, next: 15, over: false, won: false,
    });
  }
  columnOf(t) { return LEFT[t.row] + t.lane; }
  vehicleAt(row, column) { return this.things.find((t) => isVehicle(t) && t.row === row && this.columnOf(t) === column); }
  onCar(row, column) { return row === this.row && column === this.column; }
  remove(...gone) { this.things = this.things.filter((t) => !gone.includes(t)); }
  crash(t) {
    this.seen.add(`crash with ${t.kind}`);
    this.remove(t);
    this.lives--;
    this.speed = 0;
    if (this.slide) this.seen.add("crash while sliding");
    this.slide = 0;
    this.safe = 10;
  }
  traffic() {
    for (const t of [...this.things]) {
      if (!isVehicle(t) || !this.things.includes(t)) continue;
      const rows = { c: 1, w: 2, t: this.steps % 2 === 0 ? 1 : 0, n: 1 }[t.kind], way = t.kind === "n" ? -1 : 1;
      for (let i = 0; i < rows; i++) {
        const row = t.row + way, column = LEFT[row] + t.lane;
        if (this.vehicleAt(row, column)) { this.seen.add(`${t.kind} waits`); break; }
        if (this.onCar(row, column) && !this.air && !this.safe) {
          if (t.kind === "n") { this.crash(t); this.seen.add("driven into"); }
          else this.seen.add("waits behind the car");
          break;
        }
        t.row = row;
      }
      if (t.kind === "w" && this.steps % 3 === 0) {
        const lane = t.lane + t.way, column = LEFT[t.row] + lane;
        const blocked = this.vehicleAt(t.row, column) || (this.onCar(t.row, column) && !this.air && !this.safe);
        if (lane < 0 || lane > 7 || blocked) { t.way = -t.way; if (blocked) this.seen.add("weaver blocked"); }
        else t.lane = lane;
      }
    }
  }
  steer(held) {
    let way = held.includes("right") - held.includes("left");
    const sliding = this.slide > 0;
    if (sliding) { this.slide--; way = this.slideWay; }
    if (this.air) return;
    if (this.fuel === 0) this.speed = Math.max(0, this.speed - 1);
    else if (!sliding) {
      if (held.includes("down")) this.speed = Math.max(0, this.speed - 1);
      else if (held.includes("up") && this.steps % 3 === 0) this.speed = Math.min(5, this.speed + 1);
    }
    const column = this.column + way;
    if (!way || column < 0 || column > 31) return;
    const t = !this.safe && this.vehicleAt(this.row, column);
    if (!t) {
      this.column = column;
      const g = this.things.find((t) => !isVehicle(t) && t.row === this.row && this.columnOf(t) === column);
      if (g && (g.kind !== "r" || this.speed >= 3)) this.seen.add(`sideways onto ${g.kind}`);
      return;
    }
    if ("tn".includes(t.kind)) { this.seen.add("beside a truck"); return; }
    const lane = t.lane + way;
    if (lane < 0 || lane > 7) { this.remove(t); this.score += 20; this.seen.add("pushed off the road"); }
    else if (this.vehicleAt(t.row, column + way)) { this.seen.add("cannot push aside"); return; }
    else { t.lane = lane; this.seen.add("pushed aside"); }
    this.column = column;
  }
  drive() {
    for (let left = this.speed; left > 0; left--) {
      this.row++;
      if (this.air) {
        this.air--;
        if (this.air === 0) {
          const t = this.vehicleAt(this.row, this.column);
          if (t && !this.safe) { this.remove(t); this.score += 50; this.seen.add("lands on a vehicle"); }
          else this.seen.add("lands");
        } else if (this.vehicleAt(this.row, this.column)) this.seen.add("jumps over");
      }
      if (!this.air) {
        const t = !this.safe && this.vehicleAt(this.row, this.column);
        if (t) {
          left = 0;
          if ("tn".includes(t.kind)) this.crash(t);
          else if (this.speed >= 4) { this.remove(t); this.score += 20; this.speed -= 2; this.seen.add("smashes"); }
          else {
            this.speed = 1;
            const other = this.things.find((o) => isVehicle(o) && o.row === t.row + 1 && o.lane === t.lane);
            if (other) { this.remove(t, other); this.score += 40; this.seen.add("pushes two together"); }
            else { t.row++; this.seen.add("pushes ahead"); }
          }
        } else if (this.safe && this.vehicleAt(this.row, this.column)) this.seen.add("safe");
        const g = this.things.find((t) => !isVehicle(t) && t.row === this.row && this.columnOf(t) === this.column);
        if (g?.kind === "f") { this.remove(g); this.fuel = Math.min(100, this.fuel + 40); this.score += 10; this.seen.add("fuel"); }
        if (g?.kind === "o") { this.slide = 4; this.slideWay = g.lane < 4 ? -1 : 1; this.seen.add("oil"); }
        if (g?.kind === "r" && this.speed >= 3) { this.air = 9; this.seen.add("ramp"); }
        else if (g?.kind === "r") this.seen.add("slow on a ramp");
      }
      if (this.row === FINISH) { this.won = true; this.score += this.time; return; }
      if (this.row % 150 === 0) {
        this.time += 40;
        this.seen.add("checkpoint");
      }
    }
    if (!this.air && this.speed > 1 && (this.column < LEFT[this.row] || this.column > LEFT[this.row] + 7)) { this.speed--; this.seen.add("grass"); }
  }
  chase() {
    const p = this.police;
    if (!p) {
      this.fast = this.speed === 5 ? this.fast + 1 : 0;
      if (this.fast === 6) { this.police = { row: this.row - 4, column: this.column }; this.fast = 0; this.seen.add("police"); }
      return;
    }
    p.column += Math.sign(this.column - p.column);
    for (let i = 0; i < 4 && p.row < this.row; i++) {
      p.row++;
      const t = this.vehicleAt(p.row, p.column);
      const oil = this.things.some((t) => t.kind === "o" && t.row === p.row && this.columnOf(t) === p.column);
      if (t || oil) {
        if (t && oil) this.seen.add("police on a vehicle and oil");
        if (t) this.remove(t);
        this.police = null;
        this.score += 100;
        this.seen.add(t ? "police hits a vehicle" : "police on oil");
        return;
      }
    }
    if (this.onCar(p.row, p.column) && !this.air && !this.safe) {
      this.police = null;
      this.speed = 0;
      this.time = Math.max(0, this.time - 20);
      this.seen.add("caught");
    } else if (this.row - p.row > 8) { this.police = null; this.seen.add("police outrun"); }
    else if (p.row === this.row) this.seen.add("police beside");
  }
  step(hold) {
    if (this.over || this.won) return;
    this.steps++;
    if (this.safe) this.safe--;
    const held = hold.split("+");
    this.traffic();
    this.steer(held);
    this.drive();
    if (this.won) return;
    this.chase();
    this.fuel = Math.max(0, this.fuel - (this.speed === 0 ? 0 : this.speed < 4 ? 1 : 2));
    this.time = Math.max(0, this.time - 1);
    this.things = this.things.filter((t) => { const ok = t.row >= this.row - 6 && t.row <= this.row + 18; if (!ok && t.row > this.row) this.seen.add("gone ahead"); return ok; });
    while (this.next <= this.row + 12) {
      const kind = KINDS[this.number % 8], lane = Math.floor(this.number / 8), row = this.next;
      if (this.things.some((t) => t.row === row && t.lane === lane)) this.seen.add("no room");
      else this.things.push({ kind, row, lane, way: 1 });
      this.number = (this.number * 13 + 7) % 64;
      this.next += 4;
    }
    if (this.lives === 0 || this.time === 0 || (this.fuel === 0 && this.speed === 0)) { this.over = true; this.seen.add(this.lives === 0 ? "over: lives" : this.time === 0 ? "over: time" : "over: fuel"); }
  }
}

const view = (m) => ({
  steps: m.steps, score: m.score, lives: m.lives, row: m.row, column: m.column, speed: m.speed, fuel: m.fuel, time: m.time, air: m.air, slide: m.slide, safe: m.safe,
  things: m.things.map((t) => `${t.kind}:${t.row},${t.lane}`).join(" "), police: m.police ? `${m.police.row},${m.police.column}` : "", over: m.over, won: m.won,
});

const every = 8;
const twin = async (g) => {
  const t = new Steps(g, new Model(), view, every);
  await t.start();
  return t;
};
const again = (t) => t.act({ input: "b", change: (m) => (m.over || m.won) && m.restart() }, 3, 2);

/** Scripts have one letter per step. L and R hold `up` too, and x holds everything but `down`. */
const HOLD = { ".": "none", u: "up", d: "down", l: "left", r: "right", L: "left+up", R: "right+up", x: "left+right+up", D: "up+down", b: "b" };
async function play(t, script, pictures = {}) {
  let n = 0;
  for (const letter of script) {
    await t.step({ hold: HOLD[letter] });
    await pictures[++n]?.();
  }
}
const reached = (t, ...events) => events.forEach((e) => must(t.model.seen.has(e), `never seen: ${e}`));

const WIN = "uuuuuuuuuuuuuuLulllurrrrruuuuuuuuuuuuuruuuuuuuuuuuluuuuuuuuuuurruullluuuuuulluuuuuruuuuuuuuuluuuuuurrruuruuuuuullllluuluuruuuuuu";
const NAMES = { c: "a small car", t: "a truck", w: "a weaver", n: "an oncoming car", o: "oil", f: "a fuel can", r: "a ramp" };

/** Notes how every square of the screen looks that holds one thing or nothing. */
async function collect(t, album) {
  const m = t.model, look = await t.g.look(), here = {};
  const add = (name, row, column) => (here[`${row},${column}`] ??= []).push(name);
  for (const x of m.things) add(NAMES[x.kind], x.row, m.columnOf(x));
  add(m.air ? "the car in the air" : "the car", m.row, m.column);
  if (m.police) add("the police car", m.police.row, m.police.column);
  for (let row = Math.max(0, m.row - 3); row <= m.row + 12; row++) {
    for (let column = 0; column < 32; column++) {
      const names = here[`${row},${column}`] ?? [column >= LEFT[row] && column < LEFT[row] + 8 ? "the road" : "the ground beside the road"];
      if (names.length === 1) (album[names[0]] ??= new Map()).set(look(10 * column + 5, 145 - 10 * (row - m.row), 10, 10), `row ${row}, column ${column} after step ${m.steps}`);
    }
  }
}

export const checks = {
  async "speeds up and slows down, steers, and steps every 8 ticks"(g) {
    const t = await twin(g);
    await play(t, "ulDrxuuudduuuLLLLLLLLLLLLLLLLLLuuddddll");
    must(t.model.column === 0 && t.model.seen.has("grass") && t.model.speed === 0, "not at the left edge");
    const states = await g.trace(48);
    const at = states.flatMap((s, i) => (i && s.steps !== states[i - 1].steps ? [i] : []));
    assert(at.length >= 5 && at.slice(1).every((x, i) => Math.abs(x - at[i] - 8) <= 1), "there should be a step every 8 ticks");
  },
  async "moves the traffic, which waits and changes lanes"(g) {
    const t = await twin(g);
    await play(t, "uLxuRuruuu..rxlLlLRdLLuLRLr");
    reached(t, "t waits", "n waits", "w waits", "c waits", "weaver blocked", "waits behind the car");
  },
  async "pushes vehicles ahead and destroys them"(g) {
    const t = await twin(g);
    await play(t, "ruLuRuuuLlruLl.lLulrLRL");
    reached(t, "pushes ahead", "pushes two together", "smashes");
  },
  async "pushes vehicles aside, and off the road"(g) {
    const t = await twin(g);
    await play(t, "RuuuuLldxxldRdddduuuud.xRxlxRLLlddLLlLRR");
    reached(t, "pushed aside", "pushed off the road", "beside a truck");
  },
  async "pushes nobody aside if there is no room"(g) {
    const t = await twin(g);
    await play(t, "RRuulu.rluuurLluLuuLlLl");
    reached(t, "cannot push aside", "no room");
  },
  async "is safe for a while after a crash"(g, fresh) {
    const t = await twin(g);
    await play(t, "LRuuLuLxuluuuuuuddddddldurudddluuRLuRL");
    reached(t, "crash with t", "driven into", "safe");
    // A crash also ends a slide.
    const other = await twin(await fresh(1));
    await play(other, "LLruuuuuuRrrLlllRuddRuuLRRlLLulluuuRuRRRuRrRdldLLLul.LL.luRuRRrLuRRruuLLl.LRLuuRrRrdululLLlLLdl...");
    reached(other, "crash while sliding");
  },
  async "slides on oil, and jumps from ramps"(g, fresh) {
    const t = await twin(g);
    await play(t, "uuLxLxxRRrLRlrLuuLluuuuururxr...LLLurRuRrru...LlRduuLl.L");
    reached(t, "oil", "ramp", "slow on a ramp", "lands on a vehicle");
    // Moving onto a thing sideways does nothing.
    const other = await twin(await fresh(1));
    await play(other, "uuruRuLuuRdlxxxxuLuLuuuLrrxxRuu");
    reached(other, "sideways onto f", "sideways onto o", "sideways onto r");
  },
  async "is chased by the police, who catch the car"(g) {
    const t = await twin(g);
    await play(t, "uuuuuuuRuuuuLuLLdLuxRrlrRrR.r...lRLLxLLl");
    reached(t, "caught", "police outrun");
  },
  async "loses the police in traffic"(g) {
    const t = await twin(g);
    await play(t, "urLulxLuruuuuuuuuLrRlLLxuuuLRLu");
    reached(t, "police hits a vehicle", "police beside");
    await t.run(3, "up");
  },
  async "is won in row 600, and b starts everything again"(g) {
    const t = await twin(g);
    await play(t, WIN);
    must(t.model.won, "the script does not win");
    reached(t, "police on oil", "police hits a vehicle", "checkpoint");
    t.compare(await g.step(20, "up"));
    await again(t);
    await play(t, "uuuuuuu");
  },
  async "is over after three crashes, and b starts everything again"(g) {
    const t = await twin(g);
    await play(t, "lLuurulRLuuurruuuuLuuRulLuuuuLuuRuRRRru");
    reached(t, "over: lives", "crash with n");
    t.compare(await g.step(20, "up+right"));
    await again(t);
    await play(t, "uuuRuuuuuuuu");
  },
  async "is over without fuel"(g) {
    const t = await twin(g);
    await play(t, "uLRRuluuuRuLruLLrLlLuuuRRRRRRuLrLuluLLullululuLRrrRRLRRlxLxLruLL");
    reached(t, "over: fuel", "police on a vehicle and oil");
  },
  async "is over when the time is up, also if b was already down"(g) {
    const t = await twin(g);
    await play(t, "uuubb");
    await endsWhileHeld(t, "b", every);
    reached(t, "over: time");
    await again(t);
    await play(t, "uuuu");
  },
  async "follows every rule in a long game"(g) {
    const t = await twin(g);
    await play(t, "..rxLuuuRuxxLxuLrRRLluuLuuuuRuuRuuRRddLLuuR..lLLLRluuurluRuuldLLddRdRdu.uxuuuuuRRLRRxxuRxxRxuuuRuLRruuLuLullllLRLLLuuurRRuuuuRuuRL");
    reached(t, "jumps over", "lands on a vehicle", "police on oil", "checkpoint", "pushed aside");
  },
  async "draws everything where it is"(g) {
    const t = await twin(g), album = {};
    const texts = [160, 10, 320, 20];
    const before = await g.picture(...texts);
    await play(t, "uLRRuluuuRuLruLLrLlLuuuRRRRRRuLrLuluLLullululuLRrrRRLRRlxLxLruLL", Object.fromEntries([14, 32, 51, 63, 64].map((n) => [n, () => collect(t, album)])));
    must(!t.model.police, "the police car is not gone in the last picture");
    must(Object.keys(album).length === 12, `not everything was in the pictures: ${Object.keys(album)}`);
    const all = Object.entries(album);
    all.forEach(([name, looks], n) => all.slice(n + 1).forEach(([other, others]) => {
      for (const [seen, place] of looks) assert(!others.has(seen), `${name} (${place}) should look different from ${other} (${others.get(seen)})`);
    }));
    assert((await g.picture(...texts)) !== before, "the text above y = 20 should show the new values");
  },
};
