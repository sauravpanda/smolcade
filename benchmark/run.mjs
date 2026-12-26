// Runs the benchmark. Without --start it only shows what it would do.
//
//     node run.mjs --runs 3 --games v2                             the 14 games of version 2
//     node run.mjs --runs 40 --start --name full                  uses a claude.ai plan
//     node run.mjs --runs 40 --paid --max-usd 30 --name full-api  pays for the API
//
// Running the same command again continues where it stopped.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { BusyComputer, SETTINGS } from "./lib/agent.mjs";
import * as api from "./lib/api.mjs";
import * as claudeCode from "./lib/claude-code.mjs";
import { pinned } from "./lib/engine.mjs";
import { RULE, TooBusy, gate } from "./lib/ready.mjs";
import { report } from "./lib/report.mjs";
import { CANDIDATES, GAMES, V2 } from "./lib/score.mjs";
import { generator } from "./lib/stats.mjs";

const { values: options } = parseArgs({
  options: {
    runs: { type: "string", default: "40" },
    games: { type: "string", default: GAMES.join() },
    name: { type: "string", default: "full" },
    parallel: { type: "string", default: "2" },
    start: { type: "boolean", default: false },
    paid: { type: "boolean", default: false },
    "max-usd": { type: "string" },
  },
});
const runs = Number(options.runs), games = options.games === "v2" ? V2 : options.games.split(","), limit = Number(options["max-usd"]);
for (const game of games) if (![...GAMES, ...CANDIDATES, ...V2].includes(game)) throw new Error(`Unknown game ${game}`);
if (!/^[\w-]+$/.test(options.name)) throw new Error("--name may only have letters, digits, - and _");

const plan = [];
for (let n = 1; n <= runs; n++) {
  for (const game of games) for (const engine of ["smolcade", "phaser"]) plan.push({ game, engine, n });
}
// A fixed random order, so a slow or bad hour hits both engines alike.
const random = generator(7);
for (let i = plan.length - 1; i > 0; i--) {
  const j = Math.floor(random() * (i + 1));
  [plan[i], plan[j]] = [plan[j], plan[i]];
}

console.log(`${plan.length} attempts: ${games.length} games, 2 engines, ${runs} runs each, with`, SETTINGS);
if (!options.paid && !options.start) {
  console.log("Nothing was run. Add --start to run it on your claude.ai plan, through Claude Code.");
  process.exit();
}
if (options.paid && options.start) throw new Error("Choose --start (your plan) or --paid (the API), not both.");
if (options.paid && !(limit > 0)) throw new Error("--paid needs --max-usd, the most this run may spend.");

const runner = options.paid ? api : claudeCode;
const client = await runner.connect();
if (options.start) console.log(`Using ${client.version} with a claude.ai plan. Nothing is billed to the API.`);

const base = join(import.meta.dirname, "runs", options.name);
mkdirSync(base, { recursive: true });
// The commit fixes the engine, the prompts and the checks.
const git = (...args) => execFileSync("git", args, { cwd: import.meta.dirname, encoding: "utf8" }).trim();
if (git("status", "--porcelain")) throw new Error("Commit all changes first, so that the results belong to one version.");
const settings = { ...SETTINGS, runner: client.version ?? "API", runs, games, commit: git("rev-parse", "HEAD"), engines: pinned(), quiet: RULE };
const settingsFile = join(base, "settings.json");
if (existsSync(settingsFile) && readFileSync(settingsFile, "utf8") !== JSON.stringify(settings)) {
  throw new Error(`${base} was made with other settings. Use another --name.`);
}
writeFileSync(settingsFile, JSON.stringify(settings));

const folderOf = ({ game, engine, n }) => join(base, `${game}-${engine}-${String(n).padStart(2, "0")}`);
const spentFile = join(base, "spent.json");
let spent = existsSync(spentFile) ? JSON.parse(readFileSync(spentFile, "utf8")) : 0;
class OutOfMoney extends Error {}
function spend(dollars) {
  spent += dollars;
  writeFileSync(spentFile, JSON.stringify(spent));
  if (options.paid && spent >= limit) throw new OutOfMoney();
}

// How full the plan's limits were at the start and at the end of each sitting.
const planFile = join(base, "plan.json");
const planUse = existsSync(planFile) ? JSON.parse(readFileSync(planFile, "utf8")) : [];
let sitting;
function onPlan(info) {
  if (!sitting) planUse.push((sitting = { first: { at: new Date(), ...info } }));
  sitting.last = { at: new Date(), ...info };
  writeFileSync(planFile, JSON.stringify(planUse, null, 1));
}

const pause = new AbortController();
const queue = plan.filter((item) => !existsSync(join(folderOf(item), "result.json")));
let stopped = options.paid && spent >= limit ? "the money limit was reached" : "";
let errors = 0;
const quiet = gate(join(base, "ready.jsonl"));
const busy = join(base, "not-counted"); // attempts that the computer spoiled
mkdirSync(busy, { recursive: true });
async function work() {
  while (queue.length && !stopped) {
    try {
      await quiet();
    } catch (error) {
      if (!(error instanceof TooBusy)) throw error;
      stopped ||= error.message;
      continue;
    }
    if (!queue.length || stopped) continue;
    const item = queue.shift();
    const folder = folderOf(item);
    const name = `${item.game} ${item.engine} ${item.n}`;
    rmSync(folder, { recursive: true, force: true }); // an unfinished attempt starts afresh
    try {
      const r = await runner.attempt({ client, ...item, folder, spend, onPlan, quiet, signal: pause.signal });
      console.log(`${name}: ${r.success ? "pass" : "fail"} ${r.passed}/${r.of}, ${r.tokens} tokens, ${r.ending}`);
    } catch (error) {
      if (error instanceof OutOfMoney) {
        stopped ||= "the money limit was reached";
        continue;
      }
      if (error instanceof claudeCode.PlanLimit) {
        stopped ||= error.message;
        pause.abort(); // the other running attempts would hit the same limit
        continue;
      }
      if (error instanceof TooBusy) {
        stopped ||= error.message;
        continue;
      }
      if (error instanceof BusyComputer) {
        // Decided by the time limit alone, before the game is scored.
        console.error(`${name}: not counted, ${error.message}`);
        writeFileSync(join(folder, "why.txt"), error.message);
        renameSync(folder, join(busy, `${item.game}-${item.engine}-${item.n}-${Date.now()}`));
        queue.push(item);
        continue;
      }
      console.error(`${name}: not counted, ${error.stack}`);
      if (++errors >= 5) stopped ||= "5 attempts had errors";
    }
  }
}
await Promise.all(Array.from({ length: Number(options.parallel) }, work));

const results = plan
  .map((item) => join(folderOf(item), "result.json"))
  .filter(existsSync)
  .map((path) => JSON.parse(readFileSync(path, "utf8")));
writeFileSync(join(base, "results.json"), JSON.stringify({ settings, atApiPrices: spent, planUse, planned: plan.length, results }, null, 1));
if (new Set(results.map((r) => r.engine)).size === 2) {
  const table = report(results, plan.length);
  writeFileSync(join(base, "results.md"), table);
  console.log("\n" + table);
}
if (stopped) console.error(`Stopped early: ${stopped}. Run the same command again to continue.`);
process.exitCode = results.length === plan.length ? 0 : 1;
