// Proves that the rig works, without calling a model. Takes about a minute.
//
//     node prove.mjs             everything
//     node prove.mjs scoring     one part: fairness, statistics, isolation, agentLoop or scoring
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { FILES, SETTINGS, attempt, connect, prompt } from "./lib/agent.mjs";
import * as phaser from "./lib/phaser.mjs";
import * as smolcade from "./lib/smolcade.mjs";
import * as sandbox from "./lib/sandbox.mjs";
import { GAMES, score } from "./lib/score.mjs";
import { attemptsNeeded, differenceRange, generator, judge, rateRange } from "./lib/stats.mjs";
import { BROKEN } from "./solutions/broken.mjs";

const ENGINES = ["smolcade", "phaser"];
const MAIN = { smolcade: "main.lua", phaser: "main.js" };
const solution = (game, engine) => join(import.meta.dirname, "solutions", game, engine);
const temp = mkdtempSync(join(tmpdir(), "bench-prove-"));
let failures = 0;
function expect(ok, what, detail = "") {
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"}  ${what}${detail && !ok ? `\n      ${detail}` : ""}`);
}

/** Runs jobs a few at a time and keeps their order. */
async function pool(jobs, size = 5) {
  const results = [];
  let next = 0;
  await Promise.all(Array.from({ length: size }, async () => {
    while (next < jobs.length) {
      const i = next++;
      results[i] = await jobs[i]();
    }
  }));
  return results;
}
const failed = (result) => result.checks.filter((c) => !c.passed);
const explain = (result) => failed(result).map((c) => `${c.name}: ${c.why}`).join("\n      ");

async function scoring() {
  const right = GAMES.flatMap((game) => ENGINES.map((engine) => async () => ({
    game, engine, result: await score(game, engine, solution(game, engine)),
  })));
  const wrong = BROKEN.flatMap((entry, i) => ENGINES.map((engine) => async () => {
    const folder = join(temp, `broken-${i}-${engine}`);
    cpSync(solution(entry.game, engine), folder, { recursive: true });
    const path = join(folder, MAIN[engine]);
    let code = readFileSync(path, "utf8");
    for (const [find, replacement] of entry[engine]) {
      if (code.split(find).length !== 2) throw new Error(`"${find}" should occur once in ${entry.game} ${engine}`);
      code = code.replace(find, () => replacement);
    }
    writeFileSync(path, code);
    return { ...entry, engine, result: await score(entry.game, engine, folder) };
  }));
  // The same games built the way each engine moves things by itself.
  const other = ["smolcade", "phaser"].flatMap((engine) => ["catch", "dodge"].map((game) => async () => ({
    game, engine, result: await score(game, engine, `${solution(game, engine)}-velocity`),
  })));
  const empty = ENGINES.map((engine) => () => score("catch", engine, temp));
  const results = await pool([...right, ...other, ...wrong, ...empty]);

  console.log("\nCorrect games pass every hidden check");
  for (const { game, engine, result } of results.splice(0, right.length)) {
    expect(result.success, `${game}, ${engine}: ${result.passed} of ${result.checks.length}`, explain(result));
  }
  console.log("\nSo do correct games written another way, with the engine's own movement");
  for (const { game, engine, result } of results.splice(0, other.length)) {
    expect(result.success, `${game}, ${engine}: ${result.passed} of ${result.checks.length}`, explain(result));
  }
  console.log("\nBroken games fail, on the check that should notice");
  for (const { game, engine, mistake, caughtBy, result } of results.splice(0, wrong.length)) {
    expect(!result.success && failed(result).some((c) => c.name === caughtBy),
      `${game}, ${engine}: ${mistake} (${result.passed} of ${result.checks.length} pass)`, `not caught by "${caughtBy}"`);
  }
  expect(results.every((r) => !r.success && r.passed === 0), "an empty folder passes nothing, in both engines");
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

/** Plays the model's part with fixed replies, through the real API client. */
async function agentLoop() {
  console.log("\nThe agent loop works, against a pretend model on this computer");
  const requests = [];
  let script;
  const server = createServer(async (request, response) => {
    let body = "";
    for await (const chunk of request) body += chunk;
    requests.push(JSON.parse(body));
    const step = script(requests.length - 1);
    const usage = { input_tokens: 100, cache_creation_input_tokens: 200, cache_read_input_tokens: 700, output_tokens: 50, ...step.usage };
    const content = step.tools.map(([name, input], i) => ({ type: "tool_use", id: `t${requests.length}_${i}`, name, input }));
    response.setHeader("content-type", "application/json");
    response.end(JSON.stringify({
      id: "msg", type: "message", role: "assistant", model: SETTINGS.model, usage, stop_sequence: null,
      stop_reason: step.stop ?? "tool_use", content: content.length ? content : [{ type: "text", text: "Done." }],
    }));
  });
  await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
  const client = connect({ apiKey: "not-a-real-key", baseURL: `http://127.0.0.1:${server.address().port}` });

  for (const engine of ENGINES) {
    const files = FILES[engine];
    const main = readFileSync(join(solution("catch", engine), MAIN[engine]), "utf8");
    const test = engine === "smolcade"
      ? 'test("falls", function() step(10) assert(state.ball_y > 10) end)'
      : 'test("falls", () => { step(10); assert(state.ball_y > 10); });';
    const writes = files.map((file) => ["write_file", {
      file, content: file === files.at(-1) ? test : file === MAIN[engine] ? "oops(" : readFileSync(join(solution("catch", engine), file), "utf8"),
    }]);
    const steps = [
      { tools: [["read_docs", { name: engine === "smolcade" ? "pong" : "input-keyboard-mouse-touch" }], ["write_file", { file: "../escape.txt", content: "x" }]] },
      { tools: writes },
      { tools: [["run", { command: "check" }]] },
      { tools: [["write_file", { file: MAIN[engine], content: main }]] },
      { tools: [["run", { command: "check" }], ["run", { command: "test" }], ["run", { command: "sim", args: "--ticks 60 --input right:30 --ascii" }]] },
      { tools: [], stop: "end_turn" },
    ];
    requests.length = 0;
    script = (n) => steps[n];
    const folder = join(temp, `attempt-${engine}`);
    const result = await attempt({ client, game: "catch", engine, folder });
    const answers = requests.at(-1).messages.filter((m) => m.role === "user" && Array.isArray(m.content)).flatMap((m) => m.content);
    expect(result.success && result.ending === "finished", `${engine}: a full attempt succeeds and is scored`, explain(result));
    expect(answers[1].is_error && !existsSync(join(folder, "escape.txt")), `${engine}: writing outside the folder is refused`);
    const crash = answers.find((a) => a.is_error && a.content.includes("error:"))?.content ?? "";
    expect(crash.includes(`${MAIN[engine]}:`), `${engine}: a mistake is reported with its file and line`, crash);
    const [check, tests, sim] = answers.slice(-3).map((a) => a.content);
    expect(check.includes("ok:") && tests.includes("1 passed") && /score/.test(sim) && /[#p]{4}/.test(sim), `${engine}: check, test and sim answer`, [check, tests, sim].join("\n"));
    expect(result.tokens === 6 * 1050 && result.turns === 6 && result.fixes === 1, `${engine}: tokens, replies and fixes are counted`, JSON.stringify(result));
    // 100 at $0.10, 200 at $0.125, 700 at $0.01 and 50 at $0.50, per million
    expect(Math.abs(result.dollars - 6 * 67e-6) < 1e-9, `${engine}: the cost is counted`, String(result.dollars));
  }

  requests.length = 0;
  script = () => ({ tools: [["read_docs", { name: "pong" }]], usage: { input_tokens: 90_000 } });
  const capped = await attempt({ client, game: "catch", engine: "smolcade", folder: join(temp, "capped") });
  expect(capped.ending === "token limit" && capped.turns === 7 && !capped.success, "an attempt stops at the token limit", JSON.stringify(capped));
  script = () => ({ tools: [["read_docs", { name: "pong" }]] });
  const turns = await attempt({ client, game: "catch", engine: "smolcade", folder: join(temp, "turns") });
  expect(turns.ending === "turn limit" && turns.turns === SETTINGS.maxTurns, "an attempt stops at the limit on replies");
  let budget = 0;
  const stopped = await attempt({
    client, game: "catch", engine: "smolcade", folder: join(temp, "budget"),
    spend: (d) => { budget += d; if (budget > 200e-6) throw new Error("budget"); },
  }).catch((e) => e.message);
  expect(stopped === "budget" && !existsSync(join(temp, "budget/result.json")), "the money limit stops an attempt, which then does not count");
  server.close();
}

function fairness() {
  console.log("\nBoth engines get the same task, and no hints about the checks");
  expect(GAMES.every((g) => prompt(g, "smolcade").user === prompt(g, "phaser").user), "the task text is identical for all 10 games");
  const leaks = GAMES.flatMap((g) => ENGINES.map((e) => prompt(g, e))).filter((p) => /checks\.mjs|solutions\//.test(p.system + p.user));
  expect(leaks.length === 0, "no prompt mentions the checks or the solutions");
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
}

try {
  const parts = { fairness, statistics, isolation, agentLoop, scoring };
  const chosen = process.argv.slice(2);
  for (const name of chosen) if (!(name in parts)) throw new Error(`There is no part called ${name}`);
  for (const [name, part] of Object.entries(parts)) if (!chosen.length || chosen.includes(name)) await part();
} finally {
  rmSync(temp, { recursive: true, force: true });
}
console.log(failures ? `\n${failures} proofs failed` : "\nEverything holds.");
process.exitCode = failures ? 1 : 0;
