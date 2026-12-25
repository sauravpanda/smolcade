// Plays Phaser games in headless Chromium, and gives the agent the same three
// commands Smolcade has: check, test and sim.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { start } from "./sandbox.mjs";

const root = join(import.meta.dirname, "..");
const phaser = readFileSync(join(root, "node_modules/phaser/dist/phaser.min.js"), "utf8");
const page = readFileSync(join(import.meta.dirname, "page.js"), "utf8").replace(/^(\/\/.*\n)+/, "").trim();

function findBrowser() {
  if (process.env.BENCH_CHROMIUM) return process.env.BENCH_CHROMIUM;
  const cache = join(homedir(), "Library/Caches/ms-playwright");
  const newest = (existsSync(cache) ? readdirSync(cache) : [])
    .filter((name) => name.startsWith("chromium_headless_shell-"))
    .sort((a, b) => b.split("-")[1] - a.split("-")[1])[0];
  const found = newest && join(cache, newest, "chrome-headless-shell-mac-arm64/chrome-headless-shell");
  if (!found || !existsSync(found)) throw new Error("Set BENCH_CHROMIUM to a chrome-headless-shell program.");
  return found;
}

/** A browser reached through a pipe, since the sandbox forbids all networking. */
class Browser {
  constructor() {
    const program = findBrowser();
    this.waiting = new Map();
    this.nextId = 1;
    this.process = start(
      program,
      (scratch) => [
        "--remote-debugging-pipe", `--user-data-dir=${scratch}/profile`, "--no-first-run", "--no-sandbox",
        "--mute-audio", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--force-device-scale-factor=1",
        "--disable-background-networking", "--disable-component-update", "--window-size=1024,768",
      ],
      { readable: [join(program, "..")], stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] },
    );
    const [, , , input, output] = this.process.child.stdio;
    this.input = input;
    input.on("error", () => {});
    let rest = Buffer.alloc(0);
    output.on("data", (chunk) => {
      rest = Buffer.concat([rest, chunk]);
      for (let end; (end = rest.indexOf(0)) >= 0; rest = rest.subarray(end + 1)) {
        const message = JSON.parse(rest.subarray(0, end));
        this.waiting.get(message.id)?.(message);
        this.waiting.delete(message.id);
      }
    });
    this.process.ended.then(() => {
      this.dead = true;
      for (const answer of this.waiting.values()) answer({ gone: true });
      this.waiting.clear();
    });
  }

  send(method, params = {}, sessionId, seconds = this.patience) {
    if (this.dead) return Promise.reject(new Error("The browser stopped."));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiting.delete(id);
        reject(Object.assign(new Error("The game took too long. Is there an infinite loop?"), { stuck: true }));
      }, seconds * 1000);
      this.waiting.set(id, (message) => {
        clearTimeout(timer);
        if (message.gone) reject(new Error("The browser stopped."));
        else if (message.error) reject(new Error(message.error.message));
        else resolve(message.result);
      });
      this.input.write(JSON.stringify({ id, method, params, sessionId }) + "\0");
    });
  }
}

/**
 * prove.mjs plays hundreds of our own games, so there a browser is used again for the
 * next folder. Real attempts never do this: each one gets a browser of its own.
 */
export const reuse = {
  on: false,
  spare: [],
  stop: () => Promise.all(reuse.spare.splice(0).map((browser) => browser.process.stop())),
};

/** Opens games from one folder. Each game gets a page of its own. After `patience` seconds without an answer a game counts as stuck. */
export function open(folder, { patience = 30 } = {}) {
  let browser;
  let timedOut = false; // a game was stopped for taking too long
  const source = (file) => readFileSync(join(folder, file), "utf8");

  async function newGame(seed = 1, { tests = false } = {}) {
    const main = source("main.js");
    if (!browser || browser.dead) browser = reuse.spare.pop() ?? new Browser();
    const mine = browser;
    mine.patience = patience;
    const { browserContextId } = await mine.send("Target.createBrowserContext");
    const { targetId } = await mine.send("Target.createTarget", { url: "about:blank", browserContextId });
    const { sessionId } = await mine.send("Target.attachToTarget", { targetId, flatten: true });
    await mine.send("Runtime.enable", {}, sessionId);

    // Agent files are compiled under their own name first, so that mistakes
    // are reported with the right file and line.
    let stuck = null;
    async function evaluate(expression, { file, seconds } = {}) {
      if (stuck) return { error: stuck };
      let answer;
      try {
        if (file) {
          answer = await mine.send("Runtime.compileScript",
            { expression, sourceURL: file, persistScript: true }, sessionId);
          if (!answer.exceptionDetails) {
            answer = await mine.send("Runtime.runScript",
              { scriptId: answer.scriptId, silent: true }, sessionId);
          }
        } else {
          answer = await mine.send("Runtime.evaluate",
            { expression, awaitPromise: true, returnByValue: true }, sessionId, seconds);
        }
      } catch (error) {
        if (!error.stuck) throw error; // a fault in the rig, not in the game
        timedOut = true;
        await mine.process.stop();
        return { error: (stuck = error.message) };
      }
      const { result, exceptionDetails: thrown } = answer;
      if (!thrown) return { value: result.value };
      const text = thrown.exception?.description?.split("\n")[0] ?? thrown.text;
      const url = file ?? thrown.url ?? "";
      const place = /^(main|tests)\.js$/.test(url) && !text.includes(".js:") ? `${url}:${thrown.lineNumber + 1}: ` : "";
      return { error: place + text.replace(/^Error: /, "") };
    }

    let failed = null;
    const setup = [
      [`(${page})(${Number(seed)})`],
      [`${phaser}\n;0`],
      ["__bench.watch()"],
      [main, "main.js"],
      ["__bench.boot()"],
      ...(tests ? [[`(({ test, assert, step }) => { ${source("tests.js")}\n})(__bench.helpers)`, "tests.js"]] : []),
    ];
    for (const [script, file] of setup) {
      const { error } = await evaluate(script, { file });
      if (error) { failed = error; break; }
    }
    return {
      source,
      evaluate,
      failed,
      async play(request) {
        if (failed) return { error: failed };
        const { value, error } = await evaluate(`__bench.play(${JSON.stringify(request)})`);
        if (value?.screen) value.screen = unpack(value.screen);
        if (error) failed = error;
        return error ? { error } : value;
      },
      async log() {
        return (await evaluate("__bench.log")).value ?? [];
      },
      close: () => mine.dead || mine.send("Target.disposeBrowserContext", { browserContextId }).catch(() => {}),
    };
  }
  const close = () => {
    if (reuse.on && browser && !browser.dead) reuse.spare.push(browser);
    else return browser?.process.stop();
  };
  return { newGame, close, timedOut: () => timedOut };
}

const COMMANDS = {
  async check({ newGame }) {
    const game = await newGame();
    const { error, screen } = await game.play({ n: 60, screen: true });
    const log = await game.log();
    return error ? fail(error, log)
      : [...log, "ok: the game loads and runs", "The screen after 60 ticks without input:", drawAscii(screen)].join("\n");
  },

  async test({ newGame }) {
    const lines = [];
    let failed = 0;
    for (let i = 0, count = 1; i < count; i++) {
      const game = await newGame(1, { tests: true });
      if (game.failed) return fail(game.failed, await game.log());
      count = (await game.evaluate("__bench.tests.length")).value;
      if (!count) return fail('tests.js defines no tests. Add test("name", () => { ... }).');
      const name = (await game.evaluate(`__bench.tests[${i}].name`)).value;
      const { error } = await game.evaluate(
        `(async () => { try { await __bench.tests[${i}].body(); } catch (e) { throw new Error(__bench.describe(e)); } })()`,
        { seconds: 60 });
      if (error) failed++;
      lines.push(error ? `FAIL  ${name}\n      ${error}${await where(game, error)}` : `pass  ${name}`);
      await game.close();
    }
    lines.push(failed ? `error: ${failed} of ${lines.length} tests failed` : `${lines.length} passed`);
    return lines.join("\n");
  },

  async sim({ newGame }, args) {
    const options = { ticks: 600, seed: 1, every: 0, input: "" };
    let ascii = false;
    for (let i = 0; i < args.length; i++) {
      const name = args[i].replace(/^--/, "");
      if (name === "ascii") ascii = true;
      else if (name in options && args[i + 1] !== undefined) options[name] = args[++i];
      else return fail(`Unknown option ${args[i]}. Options: --ticks N --seed N --every N --input SCRIPT --ascii`);
    }
    const ticks = Number(options.ticks), every = Number(options.every);
    const script = [...String(options.input).matchAll(/([^:]+):(\d+)(?:,|$)/g)].map(([, input, n]) => [input, Number(n)]);
    if (options.input && script.map(([a, n]) => `${a}:${n}`).join(",") !== options.input) {
      return fail(`--input should look like up:60,none:30,@160,90:60, got ${options.input}`);
    }
    if (!(ticks > 0 && ticks <= 100_000)) return fail("--ticks must be from 1 to 100000");
    const game = await newGame(Number(options.seed));
    const lines = [];
    const report = async (tick, state) => {
      lines.push(`tick ${tick} state ${JSON.stringify(state)}`);
      lines.push(...((await game.evaluate("__bench.objects()")).value ?? []));
    };
    let tick = 0, last;
    script.push(["none", Infinity]);
    for (const [input, n] of script) {
      for (let left = Math.min(n, ticks - tick); left > 0;) {
        // In parts, so that a long simulation is not mistaken for an endless loop.
        const run = Math.min(left, 2000, every > 0 ? every - (tick % every) : left);
        last = await game.play({ n: run, input });
        if (last.error) return fail(last.error, [...lines, ...(await game.log())]);
        tick += run;
        left -= run;
        if (every > 0 && tick % every === 0 && tick !== ticks) await report(tick, last.states[0]);
      }
    }
    await report(tick, last.states[0]);
    if (ascii) lines.push(drawAscii((await game.play({ screen: true })).screen));
    return [...(await game.log()), ...lines].join("\n");
  },
};

/** The picture as the page packed it, see pack() there. */
function unpack({ size, runs }) {
  const numbers = runs.split(" ").map(Number), pixels = [];
  for (let i = 0; i < numbers.length; i += 2) for (let n = numbers[i + 1]; n > 0; n--) pixels.push(numbers[i]);
  return { size, pixels };
}

/** The line of a failed test, and the state it failed in. */
async function where(game, error) {
  const line = game.source("tests.js").split("\n")[/tests\.js:(\d+)/.exec(error)?.[1] - 1]?.trim();
  const { value } = await game.evaluate("__bench.now()");
  return (line ? `\n      line: ${line}` : "") + (value ? `\n      at tick ${value.tick}, state: ${JSON.stringify(value.state)}` : "");
}

const fail = (message, log = []) => [...log, `error: ${message}`].join("\n");

function drawAscii({ size: [width, height], pixels }) {
  const columns = 64, cell = width / columns, rows = Math.round(height / cell / 2);
  const background = commonest(pixels);
  // A letter for each colour, the most used first. Colours of a few pixels, as in text, are only "#".
  const counts = new Map();
  for (const p of pixels) if (p !== background) counts.set(p, (counts.get(p) ?? 0) + 1);
  const letters = new Map([...counts].filter(([, n]) => n >= 30).sort((a, b) => b[1] - a[1]).slice(0, 26)
    .map(([p], i) => [p, String.fromCharCode(65 + i)]));
  const lines = [];
  for (let r = 0; r < rows; r++) {
    let line = "";
    for (let c = 0; c < columns; c++) {
      const here = new Map();
      for (let y = Math.floor((r * height) / rows); y < ((r + 1) * height) / rows; y++) {
        for (let x = Math.floor(c * cell); x < (c + 1) * cell; x++) {
          const p = pixels[y * width + x];
          if (p !== background) here.set(p, (here.get(p) ?? 0) + 1);
        }
      }
      const [most] = [...here].reduce((best, entry) => (entry[1] > best[1] ? entry : best), [null, 0]);
      line += most === null ? "." : letters.get(most) ?? "#";
    }
    lines.push(line);
  }
  if (letters.size) lines.push([...letters].map(([p, letter]) => `${letter} is #${p.toString(16).padStart(6, "0")}`).join(", "));
  return lines.join("\n");
}

export function commonest(pixels) {
  const counts = new Map();
  for (const p of pixels) counts.set(p, (counts.get(p) ?? 0) + 1);
  return [...counts].reduce((best, entry) => (entry[1] > best[1] ? entry : best))[0];
}

/** Runs one of the agent's commands. Failures are part of the output. */
export async function command(folder, name, args) {
  const session = open(folder);
  try {
    for (const file of name === "test" ? ["main.js", "tests.js"] : ["main.js"]) {
      if (!existsSync(join(folder, file))) return { ok: false, output: `error: ${file} does not exist yet` };
    }
    const output = await COMMANDS[name](session, args);
    return { ok: !/^error: /m.test(output), output, timedOut: session.timedOut() };
  } finally {
    await session.close();
  }
}
