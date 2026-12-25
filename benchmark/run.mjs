// Runs the benchmark. Without --paid it only shows what it would do.
//
//     node run.mjs --runs 40
//     node run.mjs --runs 40 --paid --max-usd 30 --name full
//
// Running the same command again continues where it stopped.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { SETTINGS, attempt, connect } from "./lib/agent.mjs";
import { report } from "./lib/report.mjs";
import { GAMES } from "./lib/score.mjs";
import { generator } from "./lib/stats.mjs";

const { values: options } = parseArgs({
  options: {
    runs: { type: "string", default: "40" },
    games: { type: "string", default: GAMES.join() },
    name: { type: "string", default: "full" },
    parallel: { type: "string", default: "4" },
    paid: { type: "boolean", default: false },
    "max-usd": { type: "string" },
  },
});
const runs = Number(options.runs), games = options.games.split(","), limit = Number(options["max-usd"]);
for (const game of games) if (!GAMES.includes(game)) throw new Error(`Unknown game ${game}`);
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
if (!options.paid) {
  console.log("Nothing was run. This costs money: add --paid and --max-usd to start.");
  process.exit();
}
if (!(limit > 0)) throw new Error("--paid needs --max-usd, the most this run may spend.");

const base = join(import.meta.dirname, "runs", options.name);
mkdirSync(base, { recursive: true });
// The commit fixes the engine, the prompts and the checks.
const git = (...args) => execFileSync("git", args, { cwd: import.meta.dirname, encoding: "utf8" }).trim();
if (git("status", "--porcelain")) throw new Error("Commit all changes first, so that the results belong to one version.");
const settings = { ...SETTINGS, runs, games, commit: git("rev-parse", "HEAD") };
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
  if (spent >= limit) throw new OutOfMoney();
}

const client = connect();
const queue = plan.filter((item) => !existsSync(join(folderOf(item), "result.json")));
let stopped = spent >= limit ? "the money limit was reached" : "";
let errors = 0;
async function work() {
  while (queue.length && !stopped) {
    const item = queue.shift();
    const folder = folderOf(item);
    const name = `${item.game} ${item.engine} ${item.n}`;
    rmSync(folder, { recursive: true, force: true }); // an unfinished attempt starts afresh
    try {
      const r = await attempt({ client, ...item, folder, spend });
      console.log(`${name}: ${r.success ? "pass" : "fail"} ${r.passed}/${r.of}, ${r.tokens} tokens, ${r.ending}. Spent $${spent.toFixed(3)}`);
    } catch (error) {
      if (error instanceof OutOfMoney) {
        stopped ||= "the money limit was reached";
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
writeFileSync(join(base, "results.json"), JSON.stringify({ settings, spent, planned: plan.length, results }, null, 1));
if (new Set(results.map((r) => r.engine)).size === 2) {
  const table = report(results, plan.length);
  writeFileSync(join(base, "results.md"), table);
  console.log("\n" + table);
}
if (stopped) console.error(`Stopped early: ${stopped}. Run the same command again to continue.`);
process.exitCode = results.length === plan.length ? 0 : 1;
