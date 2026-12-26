// Says whether this computer is quiet enough for a run. The rule is in README.md,
// "When the computer is quiet enough". It never touches other programs.
//
//     node lib/ready.mjs      one round, shown in full
import { appendFileSync, cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { cpus, loadavg, tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { engines } from "./score.mjs";

// Fixed before the run.
export const RULE = {
  games: ["depths", "kitchen", "garden", "siege"], // the slowest correct games of version 2
  seconds: 10, // for a whole command. The strictest limit of an agent's command is 30 seconds
  idle: 0.5, // the part of the processor that nobody uses, before the commands start
  rounds: 3, // in a row, to start or to go on after a pause
  everyMinutes: 10, // between looks while waiting
  giveUpMinutes: 180,
};

/** The computer did not become quiet in time. */
export class TooBusy extends Error {}

const TESTS = {
  smolcade: ["tests.lua", 'test("plays for long", function()\n  for i = 1, 40 do step(25, "right") step(25, "a") step(25, "@160,90") step(25) end\n  assert(state)\nend)\n'],
  phaser: ["tests.js", 'test("plays for long", () => {\n  for (let i = 0; i < 40; i++) { step(25, "right"); step(25, "a"); step(25, "@160,90"); step(25); }\n  assert(state);\n});\n'],
};
const COMMANDS = [["check", []], ["test", []], ["sim", ["--ticks", "4000", "--input", "right:1000,a:1000,@160,90:1000", "--ascii"]]];

/** The unused part of the processor over some seconds, from 0 to 1. */
async function idlePart(seconds) {
  const sum = () => cpus().reduce(([idle, all], { times }) => [idle + times.idle, all + Object.values(times).reduce((a, b) => a + b)], [0, 0]);
  const [idle, all] = sum();
  await sleep(seconds * 1000);
  const [idle2, all2] = sum();
  return (idle2 - idle) / (all2 - all);
}

/** One round: how idle the processor is, and how long the commands take, two at a time as in a run. */
export async function look({ seconds: watch = 10, run = (engine, ...args) => engines[engine].command(...args) } = {}) {
  const temp = mkdtempSync(join(tmpdir(), "bench-ready-"));
  const at = new Date().toISOString();
  const idle = await idlePart(watch);
  const slowest = { smolcade: 0, phaser: 0 };
  const wrong = [];
  try {
    const jobs = RULE.games.flatMap((game) => Object.keys(TESTS).map((engine) => ({ game, engine })));
    const work = async () => {
      for (let job; (job = jobs.shift());) {
        const { game, engine } = job;
        const folder = join(temp, `${game}-${engine}`);
        cpSync(join(import.meta.dirname, "../solutions", game, engine), folder, { recursive: true });
        writeFileSync(join(folder, TESTS[engine][0]), TESTS[engine][1]);
        for (const [name, args] of COMMANDS) {
          const start = performance.now();
          const { ok, output } = await run(engine, folder, name, args).catch((error) => {
            if (!error.stuck) throw error;
            return { ok: false, output: "the browser did not start in time" }; // too busy, not a fault in the rig
          });
          const seconds = (performance.now() - start) / 1000;
          slowest[engine] = Math.max(slowest[engine], Math.round(seconds * 100) / 100);
          if (!ok) wrong.push(`${game} ${engine} ${name}: ${output.slice(-200)}`);
        }
      }
    };
    await Promise.all([work(), work()]);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
  const ready = !wrong.length && idle >= RULE.idle && Math.max(...Object.values(slowest)) <= RULE.seconds;
  return { at, ready, idle: Math.round(idle * 100) / 100, slowest, load: Math.round(loadavg()[0]), ...(wrong.length && { wrong }) };
}

/**
 * Returns a function that waits until the computer is quiet. At the start it takes
 * `rounds` good looks in a row; later one is enough, unless it fails.
 */
export function gate(file, { looking = look, minutes = (n) => sleep(n * 60_000), say = console.log } = {}) {
  let warm = false, waiting;
  const wait = async () => {
    for (let waited = 0; ;) {
      let good = true;
      for (let i = 0; good && i < (warm ? 1 : RULE.rounds); i++) {
        const seen = await looking();
        appendFileSync(file, JSON.stringify(seen) + "\n");
        good = seen.ready;
        if (!good) say(`Too busy at ${seen.at}: ${JSON.stringify(seen)}`);
      }
      if (good) return void (warm = true);
      warm = false;
      if (waited >= RULE.giveUpMinutes) throw new TooBusy(`the computer stayed busy for ${RULE.giveUpMinutes} minutes`);
      await minutes(RULE.everyMinutes);
      waited += RULE.everyMinutes;
    }
  };
  // Several attempts that ask at the same time share one answer.
  return () => (waiting ??= wait().finally(() => (waiting = undefined)));
}

if (process.argv[1] === import.meta.filename) console.log(await look());
