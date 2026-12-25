import { tools } from "../../lib/score.mjs";
import { Twin, chooser, must, endsWhileHeld } from "../../lib/twin.mjs";
const { assert, same } = tools;

export const shape = {
  steps: "number", score: "number", lost: "number", floor: "number", direction: "number", doors: "number",
  requests: Array(5).fill("boolean"), waiting: Array(5).fill("string"), riders: "string", over: "boolean", won: "boolean",
};

const COMES = [2, 4, 10, 12, 12, 13, 20, 24, 30, 31, 40, 44];
const FROM = [3, 1, 5, 2, 2, 2, 4, 1, 3, 3, 5, 1];
const TO = [1, 4, 2, 5, 3, 1, 1, 5, 5, 2, 1, 2];
const FLOORS = [1, 2, 3, 4, 5];
const at = (floor) => [40, 192 - 32 * floor];

class Model {
  constructor() {
    this.seen = new Set();
    this.restart();
  }
  restart() {
    Object.assign(this, { steps: 0, score: 0, lost: 0, out: 0, floor: 1, direction: 0, doors: 0, requests: new Set(), waiting: [], riders: [], over: false, won: false });
  }
  touch(floor) {
    if (this.over || this.won) return;
    if (this.doors && this.floor === floor) {
      if (this.doors < 3) this.seen.add("kept open");
      this.doors = 3;
    } else if (this.requests.delete(floor)) this.seen.add("request taken back");
    else this.requests.add(floor);
  }
  move() {
    if (this.doors) return void this.doors--;
    if (this.requests.delete(this.floor)) return void (this.doors = 3);
    if (!this.requests.size) return void (this.direction = 0);
    const wanted = [...this.requests];
    if (this.direction === 0) {
      const near = Math.min(...wanted.map((f) => Math.abs(f - this.floor)));
      const up = wanted.includes(this.floor + near);
      if (up && wanted.includes(this.floor - near)) this.seen.add("two equally near");
      this.direction = up ? 1 : -1;
    } else if (!wanted.some((f) => (f - this.floor) * this.direction > 0)) {
      this.direction *= -1;
      this.seen.add("turns around");
    }
    this.floor += this.direction;
  }
  step() {
    if (this.over || this.won) return;
    this.steps++;
    COMES.forEach((step, i) => step === this.steps && this.waiting.push({ came: step, floor: FROM[i], to: TO[i] }));
    this.move();
    if (this.doors) {
      for (const p of this.riders.filter((p) => p.to === this.floor)) {
        this.score += this.steps - p.came <= 12 ? 5 : 3;
        this.out++;
      }
      this.riders = this.riders.filter((p) => p.to !== this.floor);
      for (const p of this.waiting.filter((p) => p.floor === this.floor)) {
        if (this.riders.length === 3) {
          this.seen.add("full");
          break;
        }
        this.riders.push(p);
        this.waiting = this.waiting.filter((w) => w !== p);
        this.requests.add(p.to);
      }
    }
    const patient = this.waiting.filter((p) => this.steps < p.came + 25);
    this.lost += this.waiting.length - patient.length;
    this.waiting = patient;
    if (this.lost >= 3) this.over = true;
    else if (this.out + this.lost === 12) this.won = true;
  }
}

const view = (m) => ({
  steps: m.steps, score: m.score, lost: m.lost, floor: m.floor, direction: m.direction, doors: m.doors,
  requests: FLOORS.map((f) => m.requests.has(f)), waiting: FLOORS.map((f) => m.waiting.filter((p) => p.floor === f).map((p) => p.to).join("")),
  riders: m.riders.map((p) => p.to).join(""), over: m.over, won: m.won,
});
const twin = (g) => new Twin(g, new Model(), view);
const touch = (floor) => ({ name: `touching floor ${floor}`, input: `@${at(floor).join(",")}`, change: (m) => m.touch(floor) });
const restart = { input: "a", change: (m) => (m.over || m.won) && m.restart() };

async function steps(t, n, ...floors) {
  for (let i = 0; i < n; i++) await t.step({ presses: i ? [] : floors.map(touch) });
}
/** Requests every floor where somebody waits. */
async function serve(t) {
  while (!t.model.won && !t.model.over) {
    const m = t.model;
    const missing = m.waiting.map((p) => p.floor).filter((f) => !m.requests.has(f) && !(m.floor === f && (m.doors || m.riders.length === 3)));
    await steps(t, 1, ...[...new Set(missing)].slice(0, 2));
  }
}

export const checks = {
  async "starts empty on floor 1, and steps every 15 ticks"(g) {
    const t = twin(g);
    await t.start();
    const states = await g.trace(100);
    const changes = states.flatMap((s, i) => (i && s.steps !== states[i - 1].steps ? [i] : []));
    assert(changes.length >= 6 && changes.slice(1).every((x, i) => Math.abs(x - changes[i] - 15) <= 1), "there should be a step every 15 ticks");
  },
  async "goes where it is called, and keeps its direction while it can"(g) {
    const t = twin(g);
    await t.start();
    await steps(t, 2, 3);
    await steps(t, 1, 5, 1);
    await steps(t, 16);
    await steps(t, 12, 2, 4);
    must(t.model.seen.has("turns around"), "never turned around");
  },
  async "takes requests back"(g) {
    const t = twin(g);
    await t.start();
    await steps(t, 1, 4);
    await steps(t, 3, 4);
    await steps(t, 3, 2);
    await steps(t, 5, 2);
    must(t.model.seen.has("request taken back") && t.model.seen.has("kept open"), "no request was taken back");
  },
  async "chooses the nearest floor, and up if two are equally near"(g) {
    const t = twin(g);
    await t.start();
    await steps(t, 2, 3);
    await steps(t, 1, 3);
    must(t.model.floor === 3 && t.model.direction === 0, "the lift does not stand still on floor 3");
    await steps(t, 1, 2, 4);
    must(t.model.seen.has("two equally near"), "the floors were not equally near");
    await steps(t, 1, 2, 4);
    await steps(t, 4, 1, 3);
  },
  async "lets passengers out and in, at most 3 at a time"(g) {
    const t = twin(g);
    await t.start();
    await steps(t, 11);
    await steps(t, 5, 1);
    await steps(t, 8, 2);
    await serve(t);
    must(t.model.seen.has("full"), "the lift was never full");
  },
  async "is won when everybody has been served, and starts again with a"(g) {
    const t = twin(g);
    await t.start();
    await serve(t);
    must(t.model.won, "not won");
    const s = await g.step(40);
    same([s.steps, s.won], [t.model.steps, true], "steps and won after the end");
    await t.act(restart, 3, 2);
    await steps(t, 6, 3);
  },
  async "loses passengers who wait too long, and is over at 3"(g) {
    const t = twin(g);
    await t.start();
    while (!t.model.over) await steps(t, 1);
    await t.act(touch(2), 3, 2);
    await t.act(restart, 3, 2);
    await steps(t, 4, 3);
  },
  async "follows every rule with random touches"(g) {
    const t = twin(g);
    await t.start();
    const { pick, chance } = chooser(6);
    for (let i = 0; i < 180; i++) {
      if (t.model.over || t.model.won) await t.act(restart, 3, 2);
      await steps(t, 1, ...FLOORS.filter(() => chance(0.12)).slice(0, 2).map((f) => (chance(0.5) ? f : pick(FLOORS))));
    }
  },
  async "shows score 0 again in a new game"(g) {
    const t = twin(g);
    await t.start();
    // At step 30 this looks the same as a game in which nothing is touched, except for the score.
    await steps(t, 19, 3);
    await steps(t, 3, 1);
    await steps(t, 8, 1);
    const seen = (m) => JSON.stringify([m.steps, m.floor, m.doors, [...m.requests], view(m).waiting, view(m).riders]);
    const [before, look] = [seen(t.model), await g.picture(160, 90, 320, 180)];
    must(t.model.score === 10, "the score is not 10");
    while (!t.model.over) await steps(t, 1);
    await t.act(restart, 3, 2);
    await steps(t, 30);
    must(seen(t.model) === before && t.model.score === 0, "the two games do not look the same");
    assert((await g.picture(160, 90, 320, 180)) !== look, "the score should look different when it is 0 again");
  },
  async "stays over if a was already down when the game ended"(g) {
    const t = twin(g);
    await t.start();
    await endsWhileHeld(t, "a", 15);
    await t.act(restart, 3, 2);
    await steps(t, 2);
  },
  async "draws the buttons, the requests and the lift"(g) {
    const t = twin(g);
    await t.start();
    for (const f of FLOORS) assert((await g.drawn(...at(f), 36, 20)) > 0.9, `the button of floor ${f} should be drawn`);
    await steps(t, 1);
    // In step 2 a passenger comes, and nothing else changes.
    await g.redraws([160, 90, 320, 180], () => steps(t, 1), "the number of passengers waiting");
    const button = await g.picture(...at(5), 36, 20);
    const right = await g.picture(195, 160, 240, 30);
    await steps(t, 1, 5);
    assert((await g.picture(...at(5), 36, 20)) !== button, "a requested floor should look different");
    await steps(t, 1);
    await steps(t, 1);
    must(t.model.floor > 1, "the lift has not moved");
    assert((await g.picture(195, 160, 240, 30)) !== right, "the lift should be drawn at the height of its floor");
  },
};
