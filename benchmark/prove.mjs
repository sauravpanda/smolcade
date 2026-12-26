// Proves that the rig works, without calling a model. Takes about four minutes.
//
//     node prove.mjs             everything
//     node prove.mjs scoring     one part: fairness, statistics, isolation, runners, api or scoring
//     node prove.mjs swarm       one game: its solutions and its planted mistakes
import { AsyncLocalStorage } from "node:async_hooks";
import { once } from "node:events";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { availableParallelism, homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { format } from "node:util";
import { Worker } from "node:worker_threads";
import { FILES, prompt } from "./lib/agent.mjs";
import { SMOLCADE, changed, pinned } from "./lib/engine.mjs";
import { plain } from "./lib/twin.mjs";
import * as phaser from "./lib/phaser.mjs";
import * as smolcade from "./lib/smolcade.mjs";
import * as sandbox from "./lib/sandbox.mjs";
import { Attempt, BusyComputer } from "./lib/agent.mjs";
import { look, RULE, TooBusy, gate } from "./lib/ready.mjs";
import { CANDIDATES, GAMES, V2, checkNames, engines, score } from "./lib/score.mjs";
import { attemptsNeeded, differenceRange, generator, judge, rateRange } from "./lib/stats.mjs";
import { apiRunner, runners } from "./prove-runners.mjs";
import { select } from "./select.mjs";
import { BROKEN, VARIANTS } from "./solutions/broken.mjs";

const ENGINES = ["smolcade", "phaser"];
const ALL = [...GAMES, ...CANDIDATES, ...V2];
/** The engines a game has a solution for. Some games of version 2 wait for Smolcade to create objects. */
const solved = (game) => ENGINES.filter((engine) => existsSync(join(solution(game, engine), MAIN[engine])));
const MAIN = { smolcade: "main.lua", phaser: "main.js" };
const solution = (game, engine) => join(import.meta.dirname, "solutions", game, engine);
const temp = mkdtempSync(join(tmpdir(), "bench-prove-"));
let failures = 0;
function expect(ok, what, detail = "") {
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"}  ${what}${detail && !ok ? `\n      ${detail}` : ""}`);
}

// Parts run at the same time. Each one's lines are kept and shown together.
const lines = new AsyncLocalStorage();
const print = console.log;
console.log = (...values) => (lines.getStore() ? lines.getStore().push(format(...values)) : print(...values));

/** Scores games in several threads. Each has its own browser, so that starting one costs little. */
class Scorers {
  constructor() {
    this.idle = Array.from({ length: Math.max(4, availableParallelism()) }, () => new Worker(new URL("./lib/score-worker.mjs", import.meta.url)));
    this.waiting = [];
  }
  /** All checks of a game, each on whatever thread is free. The result is the same as from score(). */
  async score(game, engine, folder, only) {
    if (only) return this.play(game, engine, folder, only);
    const names = await checkNames(game);
    const checks = (await Promise.all(names.map((name) => this.play(game, engine, folder, name)))).flatMap((r) => r.checks);
    return { success: checks.every((c) => c.passed), passed: checks.filter((c) => c.passed).length, checks };
  }
  async play(...job) {
    const worker = this.idle.pop() ?? await new Promise((ready) => this.waiting.push(ready));
    worker.postMessage(job);
    const [{ result, error }] = await once(worker, "message");
    const next = this.waiting.shift();
    if (next) next(worker);
    else this.idle.push(worker);
    if (error) throw error;
    return result;
  }
  stop() {
    return Promise.all(this.idle.map((worker) => {
      worker.postMessage(null);
      return once(worker, "exit");
    }));
  }
}
const failed = (result) => result.checks.filter((c) => !c.passed);
const explain = (result) => failed(result).map((c) => `${c.name}: ${c.why}`).join("\n      ");

async function scoring(games = ALL) {
  const scorers = new Scorers();
  const score = (...job) => scorers.score(...job);
  const planted = [...BROKEN];
  for (const game of V2) {
    const path = join(import.meta.dirname, "solutions", game, "broken.mjs");
    if (existsSync(path)) planted.push(...(await import(path)).default.map((entry) => ({ game, ...entry })));
  }
  const mine = (list) => list.filter((entry) => games.includes(entry.game));
  const right = games.flatMap((game) => solved(game).map((engine) => async () => ({
    game, engine, result: await score(game, engine, solution(game, engine)),
  })));
  const changed = (entry, engine) => async () => {
    const folder = mkdtempSync(join(temp, "changed-"));
    cpSync(solution(entry.game, engine), folder, { recursive: true });
    const path = join(folder, MAIN[engine]);
    let code = readFileSync(path, "utf8");
    for (const [find, replacement] of entry[engine]) {
      if (code.split(find).length !== 2) throw new Error(`"${find}" should occur once in ${entry.game} ${engine}`);
      code = code.replace(find, () => replacement);
    }
    writeFileSync(path, code);
    // A planted mistake meets the check that must notice it. A harmless change meets them all.
    return { ...entry, engine, result: await score(entry.game, engine, folder, entry.caughtBy) };
  };
  const wrong = mine(planted).flatMap((entry) => ENGINES.filter((e) => entry[e]).map((engine) => changed(entry, engine)));
  const variants = mine(VARIANTS).flatMap((entry) => ENGINES.map((engine) => changed(entry, engine)));
  // The same games built the way each engine moves things by itself.
  const other = ["smolcade", "phaser"].flatMap((engine) => ["catch", "dodge"].filter((game) => games.includes(game)).map((game) => async () => ({
    game, engine, result: await score(game, engine, `${solution(game, engine)}-velocity`),
  })));
  const empty = ENGINES.map((engine) => () => score("catch", engine, temp));
  const results = await Promise.all([...right, ...other, ...variants, ...wrong, ...empty].map((job) => job()));
  await scorers.stop();

  console.log("\nCorrect games pass every hidden check");
  for (const { game, engine, result } of results.splice(0, right.length)) {
    expect(result.success, `${game}, ${engine}: ${result.passed} of ${result.checks.length}`, explain(result));
  }
  console.log("\nSo do correct games written another way, with the engine's own movement");
  for (const { game, engine, result } of results.splice(0, other.length)) {
    expect(result.success, `${game}, ${engine}: ${result.passed} of ${result.checks.length}`, explain(result));
  }
  console.log("\nAnd correct games with other habits, found in the pilot");
  for (const { game, engine, change, result } of results.splice(0, variants.length)) {
    expect(result.success, `${game}, ${engine}: ${change}`, explain(result));
  }
  console.log("\nBroken games fail, on the check that should notice");
  for (const { game, engine, mistake, caughtBy, result } of results.splice(0, wrong.length)) {
    const why = failed(result).find((c) => c.name === caughtBy)?.why;
    // A game that merely crashes would prove nothing.
    expect(why && !why.startsWith("the game stopped with"), `${game}, ${engine}: ${mistake}`, why ?? `not caught by "${caughtBy}"`);
  }
  expect(results.every((r) => !r.success && r.passed === 0), "an empty folder passes nothing, in both engines");
}

/** A busy computer must not decide who wins. */
async function quiet() {
  console.log("\nA busy computer delays a run, and never fails a game");
  const waits = async (...ready) => {
    const minutes = [];
    const open = gate(join(temp, "ready.jsonl"), {
      looking: async () => ({ ready: ready.length > 1 ? ready.shift() : ready[0] }), minutes: async (n) => minutes.push(n), say: () => {},
    });
    const error = await open().then(() => undefined, (e) => e);
    return { error, minutes: minutes.reduce((a, b) => a + b, 0), left: ready.length };
  };
  const start = await waits(true, true, false, true, true, true, true);
  expect(!start.error && start.minutes === RULE.everyMinutes && start.left === 1, "a run starts only after three good looks in a row");
  const never = await waits(false);
  expect(never.error instanceof TooBusy && never.minutes === RULE.giveUpMinutes, "and gives up after three hours");

  const stuck = await look({ seconds: 0.1, run: async () => { throw Object.assign(new Error("too long"), { stuck: true }); } }).catch((e) => e);
  expect(stuck.ready === false && stuck.wrong?.length === 24, "a browser that cannot start in time means too busy, and does not stop the run", String(stuck));
  const fault = await look({ seconds: 0.1, run: async () => { throw new Error("no browser"); } }).catch((e) => e);
  expect(fault instanceof Error, "any other fault in the rig still stops it");

  const attempt = (name, files) => {
    const a = new Attempt({ game: "catch", engine: "phaser", folder: join(temp, name) });
    for (const [file, content] of Object.entries(files)) writeFileSync(join(a.work, file), content);
    return a;
  };
  const good = readFileSync(join(solution("catch", "phaser"), "main.js"), "utf8");
  const slow = attempt("slow", { "main.js": good });
  slow.timeouts.push({ reply: 1, input: { command: "check" }, files: { "main.js": good } });
  const error = await slow.finish("finished").then(() => undefined, (e) => e);
  expect(error instanceof BusyComputer && !existsSync(join(temp, "slow/result.json")),
    "an attempt does not count if a command hit a time limit, but finishes when it is repeated", String(error));
  const endless = attempt("endless", { "main.js": "while (true) {}" });
  const { output } = await endless.tool("run", { command: "check" });
  const judged = await endless.judgeTimeouts().then(() => undefined, (e) => e);
  expect(endless.timeouts.length === 1 && /too long/.test(output) && !judged, "an endless loop in the game itself counts", `${output} ${judged}`);
}

/** Agent code tries to get out. A control shows that each way out is real. */
async function isolation() {
  console.log("\nAgent code cannot reach the network or other files");
  let reached = 0;
  const server = createServer((_, response) => {
    reached++;
    response.setHeader("access-control-allow-origin", "*");
    response.end("reached");
  });
  await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
  const url = `http://127.0.0.1:${server.address().port}/`;
  await fetch(url);
  expect(reached === 1, "control: the test server can be reached from outside the sandbox");

  const run = (command, args) => sandbox.run(command, args, { readable: [] });
  await run("/usr/bin/curl", ["-m", "3", url]);
  expect(reached === 1, "a sandboxed program cannot reach the network");
  expect((await run("/bin/echo", ["hello"])).output === "hello\n", "control: sandboxed programs do run");
  expect(!(await run("/bin/cat", [join(import.meta.dirname, "README.md")])).ok, "a sandboxed program cannot read the repository");
  expect(!(await run("/bin/ls", [homedir()])).ok, "a sandboxed program cannot list the home folder");
  const outside = join(temp, "escape");
  expect(!(await run("/usr/bin/touch", [outside])).ok && !existsSync(outside), "a sandboxed program cannot write elsewhere");
  process.env.BENCH_FAKE_SECRET = "secret";
  expect(!(await run("/usr/bin/env", [])).output.includes("secret"), "a sandboxed program does not see environment variables such as API keys");

  const folder = mkdtempSync(join(temp, "page-"));
  writeFileSync(join(folder, "main.js"), `
    const tries = [["network", "${url}"], ["file", "file://${join(folder, "main.js")}"]];
    window.tried = Promise.all(tries.map(([name, url]) =>
      fetch(url).then((r) => r.text()).then(() => name + " reached", () => name + " blocked")));
    new Phaser.Game({ type: Phaser.AUTO, width: 320, height: 180, scene: { create() { state.webgl = this.renderer.type === Phaser.WEBGL; } } });`);
  const session = phaser.open(folder);
  const game = await session.newGame();
  const tried = await game.evaluate("tried");
  const { states } = await game.play({ n: 1 });
  await session.close();
  expect(reached === 1 && String(tried.value) === "network blocked,file blocked", "a Phaser game cannot fetch from the network or a file", JSON.stringify(tried));
  expect(states[0].webgl === true, "Phaser runs with WebGL, as it does for players");

  const lua = mkdtempSync(join(temp, "lua-"));
  writeFileSync(join(lua, "game.json"), '{"name":"x","size":[320,180],"entities":{}}');
  writeFileSync(join(lua, "main.lua"), 'function update() io.open("/etc/passwd") end');
  expect(/Unknown global `io`/.test((await score("catch", "smolcade", lua)).checks[0].why), "a Smolcade game has no file access at all");
  writeFileSync(join(lua, "main.lua"), "function update() while true do end end");
  writeFileSync(join(folder, "main.js"), "new Phaser.Game({ scene: { update() { for (;;); } } });");
  const [a, b] = await Promise.all([smolcade.command(lua, "check", []), phaser.command(folder, "check", [])]);
  expect([a, b].every((r) => !r.ok && r.output.includes("infinite loop")), "an endless loop is stopped and reported, in both engines", a.output + b.output);
  server.close();
}

async function fairness() {
  console.log("\nBoth engines get the same task, and no hints about the checks");
  expect(ALL.every((g) => prompt(g, "smolcade").user === prompt(g, "phaser").user), `the task text is identical for all ${ALL.length} games`);
  const leaks = ALL.flatMap((g) => ENGINES.map((e) => prompt(g, e))).filter((p) => /checks\.mjs|solutions\//.test(p.system + p.user));
  expect(leaks.length === 0, "no prompt mentions the checks or the solutions");

  expect(plain({ list: "43.0,-2.0 1.05 10.50 7" }).list === "43,-2 1.05 10.50 7", "43.0 in a text counts as 43, and no other number changes");

  console.log("\nThe engine is the pinned one, and both guides show the same working game");
  expect(changed().length === 0, `the engine and its guide are those of commit ${SMOLCADE.slice(0, 7)}`, changed().join(", "));
  const used = pinned();
  expect(/^[0-9a-f]{64}$/.test(used.programs.cli) && /^[0-9a-f]{64}$/.test(used.programs.driver) && prompt("catch", "phaser").system.includes(`# Phaser ${used.phaser}`),
    "both programs were built from it, and a run records their fingerprints");
  const blocks = (engine, language) => [...prompt("catch", engine).system.matchAll(new RegExp(`\`\`\`${language}\\n([\\s\\S]*?)\`\`\``, "g"))].map((m) => m[1]);
  const [luaMain, luaWalls, luaTests] = blocks("smolcade", "lua"), [jsMain, jsWalls, jsTests] = blocks("phaser", "js");
  const lawns = { smolcade: [blocks("smolcade", "json")[0], luaMain, luaTests], phaser: [jsMain, jsTests] };
  const walls = {
    smolcade: [
      '{"name":"Walls","size":[320,180],"background":"#101820","entities":{"player":{"pos":[20,100],"size":[10,10]},"wall1":{"pos":[0,150],"size":[320,30]},"wall2":{"pos":[100,130],"size":[20,20]}}}',
      `local player, dx = entities.player, 2\nstate.vy = 0\nfunction update()\nstate.vy = state.vy + 0.2\n${luaWalls}\nstate.x, state.y = player.x, player.y\nend`,
      'test("walls", function() step(90) assert(state.grounded and state.x == 90 and state.y == 140) end)',
    ],
    phaser: [
      `class Walls extends Phaser.Scene {\ncreate() {\nconst box = (x, y, w, h) => this.add.rectangle(x, y, w, h, 0xffffff).setOrigin(0);\n` +
      `this.player = box(20, 100, 10, 10); this.floor = box(0, 150, 320, 30); this.block = box(100, 130, 20, 20);\n` +
      `${jsWalls.split("// In update():")[0]}}\nupdate() {\n${jsWalls.split("// In update():")[1]}Object.assign(state, { x: this.player.x, y: this.player.y });\n}\n}\n` +
      `new Phaser.Game({ width: 320, height: 180, scene: Walls, ${/In the config: (.*)/.exec(jsWalls)[1]} });`,
      'test("walls", () => { step(90); assert(state.grounded && Math.abs(state.x - 90) < 0.5 && Math.abs(state.y - 140) < 0.5, JSON.stringify(state)); });',
    ],
  };
  for (const engine of ENGINES) {
    const folder = mkdtempSync(join(temp, "lawn-"));
    FILES[engine].forEach((file, i) => writeFileSync(join(folder, file), lawns[engine][i]));
    const [checked, tested] = await Promise.all(["check", "test"].map((name) => engines[engine].command(folder, name, [])));
    expect(checked.ok && tested.ok && tested.output.includes("2 passed") && checked.output.includes("The screen after 60 ticks"),
      `${engine}: the game in the guide loads, is drawn and passes its two tests`, checked.output + tested.output);
    writeFileSync(join(folder, FILES[engine].at(-1)), engine === "phaser" ? 'test("x", () => { step(5); assert(false); });' : 'test("x", function() step(5) assert(false) end)');
    const wrong = await engines[engine].command(folder, "test", []);
    expect(!wrong.ok && /line: test\("x"/.test(wrong.output) && /at tick 5, state: \{.*"mowed":4/.test(wrong.output), `${engine}: a failed test shows its line and the state`, wrong.output);
    FILES[engine].forEach((file, i) => writeFileSync(join(folder, file), walls[engine][i]));
    const stopped = await engines[engine].command(folder, "test", []);
    expect(stopped.ok, `${engine}: the guide's example for walls and floors stops a player at both`, stopped.output);
    // A game may well call its own function step, without breaking the tools.
    const [main, tests] = FILES[engine].slice(-2);
    if (engine === "smolcade") writeFileSync(join(folder, "game.json"), lawns.smolcade[0]);
    writeFileSync(join(folder, tests), lawns[engine].at(-1));
    writeFileSync(join(folder, main), lawns[engine].at(-2) + ["step", "test", "assert"].map((name) => (engine === "phaser" ? `\nfunction ${name}() {}` : `\nfunction ${name}() end`)).join(""));
    const own = await engines[engine].command(folder, "test", []);
    expect(own.ok && own.output.includes("2 passed"), `${engine}: a game may have its own functions step, test and assert`, own.output);
  }
}

/** Makes up many benchmarks with a known truth and sees what the rules say. */
function statistics() {
  console.log("\nThe statistics say what they should");
  const [low, high] = rateRange(75, 300);
  expect(Math.abs(low - 0.204) < 0.002 && Math.abs(high - 0.302) < 0.002, "the range for 75 of 300 is 20.4% to 30.2%");
  const [dl, dh] = differenceRange(56, 70, 48, 80); // Newcombe 1998, method 10, example (a)
  expect(Math.abs(dl - 0.0524) < 0.0005 && Math.abs(dh - 0.3339) < 0.0005, "the range for 56/70 against 48/80 matches the published example");

  const random = generator(99);
  const draw = (n, p) => { let k = 0; for (let i = 0; i < n; i++) k += random() < p; return k; };
  const share = (n, ps, pp, test) => {
    let hits = 0;
    for (let i = 0; i < 4000; i++) hits += test(draw(n, ps), draw(n, pp), n);
    return hits / 4000;
  };
  const notices = (a, b, n) => differenceRange(a, n, b, n)[0] > 0;
  const passes = (a, b, n) => notices(a, b, n) && (a - b) / n >= 0.2 - 1e-9;
  const equal = (a, b, n) => differenceRange(a, n, b, n)[0] > -0.1;
  const show = (v) => `${Math.round(v * 100)}%`;
  const found = share(100, 0.6, 0.4, notices);
  expect(found > 0.75 && found < 0.87, `60% against 40% is noticed in ${show(found)} of benchmarks with 10 runs per game`);
  expect(attemptsNeeded(0.6, 0.4) === 95, "the formula asks for 95 attempts per engine to notice 20 points");
  expect(attemptsNeeded(0.5, 0.5, 0.1) === 393, "and for 393 to call two equal engines equal within 10 points");
  for (const n of [10, 20, 40]) {
    const k = n * 10;
    console.log(`      ${n} runs per game: a true gap of 20 points is noticed in ${show(share(k, 0.6, 0.4, notices))}, ` +
      `passes the 20-point rule in ${show(share(k, 0.6, 0.4, passes))}; a true gap of 30 passes in ${show(share(k, 0.65, 0.35, passes))}; ` +
      `equal engines are called equal in ${show(share(k, 0.5, 0.5, equal))}; no gap passes by luck in ${show(share(k, 0.5, 0.5, passes))}`);
  }
  const made = (engine, wins, tokens) => Array.from({ length: 100 }, (_, i) => ({ game: GAMES[i % 10], engine, success: i < wins, tokens }));
  expect(judge([...made("smolcade", 70, 100), ...made("phaser", 45, 100)]).better, "25 points more success counts as a win");
  expect(!judge([...made("smolcade", 60, 100), ...made("phaser", 45, 100)]).success, "15 points more success does not");
  expect(judge([...made("smolcade", 90, 45), ...made("phaser", 88, 100)]).cheaper, "equal success with 45% of the tokens counts as a win");
  expect(!judge([...made("smolcade", 70, 45), ...made("phaser", 88, 100)]).success, "fewer tokens with less success does not");

  // Games a to l pass 0, 1, 2 ... 6 of 6 and some more; which engine passes must not matter.
  const passes6 = { a: 0, b: 1, c: 2, d: 3, e: 4, f: 5, g: 6, h: 3, i: 3, j: 3, k: 3, l: 5, m: 5, n: 5 };
  const pilot = (first) => Object.entries(passes6).flatMap(([game, n]) =>
    Array.from({ length: 6 }, (_, i) => ({ game, engine: (i < 3) === first ? "smolcade" : "phaser", success: i < n, tokens: i })));
  const picked = select(pilot(true)).chosen;
  expect(picked.join("") === "dhijkceflm", "the pilot keeps the 10 games closest to half, by name when equal, and none outside 2 to 5 of 6", picked.join(""));
  expect(select(pilot(false)).chosen.join() === picked.join(), "and it makes no difference which engine succeeded");
  // 14 games with these numbers of successes, so few fit the first rule.
  const fallback = (...counts) => select(counts.flatMap((n, g) => Array.from({ length: 6 }, (_, i) => ({ game: `g${g + 10}`, success: i < n }))));
  const all = (n, ...rest) => [...rest, ...Array(14 - rest.length).fill(n)];
  const middle = fallback(...all(6, 3, 3, 0, 0, 0)); // 60 of 84
  expect(middle.rule === "all" && middle.chosen.length === 14, "with too few such games, all 14 are used if 25% to 85% of all attempts succeed");
  // 21, 20, 71 and 72 of 84 attempts
  const edges = [all(0, 6, 6, 6, 3), all(0, 6, 6, 6, 2), all(6, 0, 0, 5), all(6, 0, 0)].map((counts) => fallback(...counts).rule);
  expect(edges.join() === "all,none,all,none", "and outside that range none are", edges.join());
}

try {
  const parts = { quiet, fairness, statistics, isolation, runners: () => runners({ expect, temp }), api: () => apiRunner({ expect, temp }), scoring };
  const chosen = process.argv.slice(2);
  for (const name of chosen) if (ALL.includes(name)) parts[name] = () => scoring([name]);
  for (const name of chosen) if (!(name in parts)) throw new Error(`There is no part called ${name}`);
  await Promise.all(Object.entries(parts).filter(([name]) => !chosen.length || chosen.includes(name)).map(async ([, part]) => {
    const kept = [];
    try {
      await lines.run(kept, part);
    } finally {
      print(kept.join("\n"));
    }
  }));
} finally {
  rmSync(temp, { recursive: true, force: true });
}
console.log(failures ? `\n${failures} proofs failed` : "\nEverything holds.");
process.exitCode = failures ? 1 : 0;
