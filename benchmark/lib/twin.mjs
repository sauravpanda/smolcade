// Plays a game next to a small model of its description, and compares the two.
// The model knows only what the description says, so it serves both engines.
import { tools } from "./score.mjs";
import { generator } from "./stats.mjs";
const { same, assert } = tools;

/** For mistakes in a check itself. These stop the rig instead of failing the game. */
export function must(value, what) {
  if (!value) throw new Error(`The check itself is wrong: ${what}`);
}

/** A repeatable source of choices. */
export function chooser(seed) {
  const random = generator(seed);
  const below = (n) => Math.floor(random() * n);
  return { below, pick: (list) => list[below(list.length)], chance: (p) => random() < p };
}

/** `view(model)` gives the values that `state` must hold. */
export class Twin {
  constructor(g, model, view) {
    Object.assign(this, { g, model, view, done: [] });
  }
  compare(s) {
    const recent = this.done.slice(-6).join(", ");
    const when = this.done.length ? `after ${this.done.length > 6 ? `${this.done.length} actions, the last being ` : ""}${recent}` : "at the start";
    for (const [key, value] of Object.entries(this.view(this.model))) same(s[key], value, `${key} ${when}`);
    this.s = s;
    return s;
  }
  async start() {
    return this.compare(await this.g.step(1));
  }
  /** One press or touch: `change` does to the model what the input does to the game. */
  async act({ name, input, change }, down = 4, up = 4) {
    change(this.model);
    this.done.push(name ?? input);
    await this.g.step(down, input);
    return this.compare(await this.g.step(up));
  }
  /**
   * For games that move in steps and count them in `steps`. Presses come right
   * after a step, so they are over before the next one. `hold` stays down, and
   * `gap` is the number of ticks between presses.
   */
  async step({ presses = [], hold = "none", every = 15, gap = 2 } = {}) {
    const { g, model } = this;
    must(!model.over && !model.won, `a step after the game has ended, ${this.done.slice(-3).join(", ")}`);
    const before = model.steps;
    const mix = (input) => (hold === "none" ? input : `${hold}+${input}`);
    let ticks = 0;
    for (const { name, input, change } of presses) {
      change(model);
      this.done.push(name ?? input);
      await g.step(3, mix(input));
      this.s = await g.step(gap, hold);
      ticks += 3 + gap;
    }
    if (presses.length) this.compare(this.s);
    if (hold !== "none") this.done.push(`holding ${hold}`);
    model.step(hold);
    this.done.push(`step ${model.steps}`);
    while (this.s.steps === before && ticks < every + 5) {
      this.s = await g.step(1, hold);
      ticks++;
    }
    if (model.steps > 1) assert(ticks >= every - 3 && ticks <= every + 3, `a step should come every ${every} ticks, step ${model.steps} came after ${ticks}`);
    return this.compare(this.s);
  }
}

/**
 * For games in which the button that starts a new game "does nothing during a
 * game". From here on nothing is touched until the last step. The button goes down just before
 * that step and stays down. The game must still be over afterwards.
 */
export async function endsWhileHeld(t, button, every) {
  const isLast = () => {
    const next = Object.assign(Object.create(Object.getPrototypeOf(t.model)), structuredClone({ ...t.model }));
    next.step("none");
    return next.over || next.won;
  };
  for (let i = 0; !isLast(); i++) {
    must(i < 200, "the game never ends");
    await t.step({ every });
  }
  await t.step({ hold: button, every });
  must(t.model.over || t.model.won, "the game goes on");
  t.done.push(`still holding ${button}`);
  t.compare(await t.g.step(10, button));
  t.done.push(`letting go of ${button}`);
  t.compare(await t.g.step(5));
}

/** A direction that goes down after the end and is still down when `a` starts the next game must be forgotten. */
export async function restartWhileHeld(t, direction) {
  must(t.model.over || t.model.won, "the game goes on");
  await t.g.step(4, direction);
  t.model.restart();
  t.done.push(`${direction} and then also a`);
  await t.g.step(3, `${direction}+a`);
  t.compare(await t.g.step(2));
}

/**
 * For games in real time. Runs `script`, a list of [ticks, input], and compares
 * every tick. An engine may be a few ticks early or late, so a value counts as
 * wrong only if the model does not have it within 3 ticks either way.
 */
export async function follow(g, model, script, { exact, close = () => ({}), within = 2 }) {
  const wanted = [], states = [];
  for (const [n, input] of script) {
    for (let i = 0; i < n; i++) {
      model.tick(input);
      wanted.push({ exact: exact(model), close: close(model) });
    }
    states.push(...(await g.trace(n, input)));
  }
  states.forEach((s, t) => {
    const around = wanted.slice(Math.max(0, t - 3), t + 4);
    for (const key of Object.keys(wanted[t].exact)) {
      const fits = around.some((w) => JSON.stringify(w.exact[key]) === JSON.stringify(s[key]));
      if (!fits) same(s[key], wanted[t].exact[key], `${key} at tick ${t + 1}`);
    }
    for (const key of Object.keys(wanted[t].close)) {
      const values = around.map((w) => w.close[key]);
      const fits = s[key] >= Math.min(...values) - within && s[key] <= Math.max(...values) + within;
      assert(fits, `${key} at tick ${t + 1} should be about ${wanted[t].close[key]}, got ${s[key]}`);
    }
  });
  return states.at(-1);
}

/**
 * Things of different kinds must look different. `kinds` maps names to lists of
 * centres. Things of one kind may differ from each other: that is never checked.
 */
export async function apart(g, kinds, size) {
  const look = await g.look();
  const all = Object.entries(kinds).map(([name, places]) => ({ name, places, looks: places.map(([x, y]) => look(x, y, size, size)) }));
  all.forEach((a, n) => all.slice(n + 1).forEach((b) => a.looks.forEach((seen, i) => {
    const k = b.looks.indexOf(seen);
    assert(k < 0, `${a.name} at ${a.places[i]} should look different from ${b.name} at ${b.places[k]}`);
  })));
}

/** Sorts things into kinds: `kindOf` names the kind of each, or nothing to leave it out. */
export function byKind(things, kindOf, place) {
  const kinds = {};
  things.forEach((thing, i) => {
    const kind = kindOf(thing, i);
    if (kind) (kinds[kind] ??= []).push(place(thing, i));
  });
  return kinds;
}
