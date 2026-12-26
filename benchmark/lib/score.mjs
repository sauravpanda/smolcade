// Plays a finished game against its hidden checks. The checks only see what
// every engine offers: input, `state` and the drawn picture.
import { join } from "node:path";
import * as phaser from "./phaser.mjs";
import * as smolcade from "./smolcade.mjs";

export const engines = { smolcade, phaser };
export const GAMES = [
  "catch", "dodge", "breakout", "crossing", "flappy", "sokoban", "tictactoe", "memory", "whack", "sorter",
];
/** Harder games. A pilot decides which of them are kept, see the README. */
export const CANDIDATES = [
  "merge", "draughts", "reversi", "mines", "gems", "kalah", "snake", "stack", "chase", "bombs", "lift", "defend", "invaders", "climber",
];

/** Version 2: a separate set, with things that come and go. Never mixed with the games above. */
export const V2 = [
  "swarm", "barrage", "runner", "rocks", "cavern", "sparks", "depths", "kitchen", "garden", "missiles", "bubbles", "siege", "digger", "rally",
];

/** A check failed because of the game, not because of the rig. */
class Fail extends Error {}

const matches = {
  number: (v) => typeof v === "number",
  boolean: (v) => typeof v === "boolean",
  string: (v) => typeof v === "string",
};
function matchesType(value, type) {
  if (type.listOf) return Array.isArray(value) && value.every((v) => matchesType(v, type.listOf)); // of any length
  if (Array.isArray(type)) return Array.isArray(value) && value.length === type.length && type.every((t, i) => matchesType(value[i], t));
  return matches[type](value);
}

class Player {
  constructor(game, shape) {
    this.game = game;
    this.shape = shape;
  }
  async request(request) {
    const answer = await this.game.play(request);
    if (answer.error) throw new Fail(`the game stopped with: ${answer.error}`);
    for (const state of answer.states) {
      for (const [key, type] of Object.entries(this.shape)) {
        if (!matchesType(state?.[key], type)) {
          throw new Fail(`state.${key} should be ${JSON.stringify(type)}, got ${JSON.stringify(state?.[key])}`);
        }
      }
    }
    return answer;
  }
  /** Holds `input` for `n` ticks and returns the state after them. */
  async step(n, input = "none") {
    return (await this.request({ n, input })).states[0];
  }
  /** Like step, but returns the state after every tick. */
  async trace(n, input = "none") {
    return (await this.request({ n, input, trace: true })).states;
  }
  /** Presses and lets go, like a quick finger. */
  async press(input) {
    await this.step(4, input);
    return this.step(4);
  }
  tap(x, y) {
    return this.press(`@${x},${y}`);
  }
  /** The share of a rectangle, given by its centre, that is not background. */
  async drawn(x, y, w = 4, h = 4) {
    const { screen } = await this.request({ n: 0, input: "none", screen: true });
    const background = phaser.commonest(screen.pixels);
    const [width, height] = screen.size;
    let filled = 0, total = 0;
    for (let py = Math.round(y - h / 2); py < y + h / 2; py++) {
      for (let px = Math.round(x - w / 2); px < x + w / 2; px++) {
        total++;
        if (px >= 0 && py >= 0 && px < width && py < height && screen.pixels[py * width + px] !== background) filled++;
      }
    }
    return filled / total;
  }
  /** The screen as it is now: look(x, y, w, h) gives a text that changes whenever anything in that rectangle looks different. */
  async look() {
    const { screen } = await this.request({ n: 0, screen: true });
    return (x, y, w, h) => {
      const rows = [];
      for (let py = Math.round(y - h / 2); py < y + h / 2; py++) {
        rows.push(screen.pixels.slice(py * screen.size[0] + Math.round(x - w / 2), py * screen.size[0] + Math.round(x + w / 2)));
      }
      return rows.join();
    };
  }
  async picture(x, y, w, h) {
    return (await this.look())(x, y, w, h);
  }
  /** Something in a rectangle, such as a number, must look different after `change`. */
  async redraws(area, change, what) {
    const before = await this.picture(...area);
    await change();
    if ((await this.picture(...area)) === before) throw new Fail(`${what} should look different after it changed`);
  }
  async size() {
    return (await this.request({ n: 0, screen: true })).screen.size;
  }
}

export const tools = {
  assert(value, message) {
    if (!value) throw new Fail(message);
  },
  near(actual, expected, tolerance, what) {
    if (!(Math.abs(actual - expected) <= tolerance)) {
      throw new Fail(`${what} should be about ${expected} (within ${tolerance}), got ${actual}`);
    }
  },
  same(actual, expected, what) {
    const [a, b] = [JSON.stringify(actual), JSON.stringify(expected)];
    if (a !== b) throw new Fail(`${what} should be ${b}, got ${a}`);
  },
};

const START = "starts, with a 320 by 180 screen";
const checksOf = async (game) => import(join(import.meta.dirname, `../games/${game}/checks.mjs`));
export const checkNames = async (game) => [START, ...Object.keys((await checksOf(game)).checks)];

/** Runs every hidden check. A game succeeds only if all of them pass. `only` names a single check, for prove.mjs. */
export async function score(game, engine, folder, only) {
  const { shape, checks } = await checksOf(game);
  // A busy computer must not fail a correct game, so scoring waits longer than the agent's own commands do.
  const session = engines[engine].open(folder, { patience: 120 });
  const results = [];
  const all = {
    async [START](g) {
      await g.step(1);
      tools.same(await g.size(), [320, 180], "the screen size");
    },
    ...checks,
  };
  if (only && !(only in all)) throw new Error(`${game} has no check called "${only}"`);
  try {
    for (const [name, body] of Object.entries(all)) {
      if (only && name !== only) continue;
      let playing;
      try {
        playing = await session.newGame(1);
        await body(new Player(playing, shape), async (seed) => {
          await playing.close();
          playing = await session.newGame(seed);
          return new Player(playing, shape);
        });
        results.push({ name, passed: true });
      } catch (error) {
        const missing = error.code === "ENOENT";
        if (!(error instanceof Fail) && !missing) throw error; // a fault in the rig
        results.push({ name, passed: false, why: missing ? `missing file: ${error.path}` : error.message });
      } finally {
        await playing?.close();
      }
    }
  } finally {
    await session.close();
  }
  const timedOut = session.timedOut();
  return { success: results.every((r) => r.passed), passed: results.filter((r) => r.passed).length, checks: results, ...(timedOut && { timedOut }) };
}
