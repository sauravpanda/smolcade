// Plays whole games of Second Helping with the simulated player, natively, until the cherry is reached.
//
//     cargo build --release
//     node experiments/pudding/games.mjs 40                     # 40 seeds of each player
//     node experiments/pudding/games.mjs 40 good --from 101     # one player, other seeds
//     node experiments/pudding/games.mjs 40 good --without      # no leftovers, to see what they are worth
//     node experiments/pudding/games.mjs 40 --same 3            # all upgrades at level 3 from the start, for 5 minutes
//     node experiments/pudding/games.mjs 40 --same 0 --minutes 8
//     node experiments/pudding/games.mjs 40 --fast              # the same rules and player without drawing, for tuning
//
// A won game with the real rules is recorded in target/pudding, for replay.mjs.
// AT_ONCE=3 sets how many games run at the same time.
import { execFile } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { makeFast } from "./fast.mjs";

const SKILLS = ["idle", "wild", "beginner", "good"], root = fileURLToPath(new URL("../..", import.meta.url)), run = promisify(execFile);
const words = process.argv.slice(2);
const take = (name) => { const at = words.indexOf(name); return at < 0 ? undefined : words.splice(at, 2)[1]; };
const take2 = take("--minutes"), from = Number(take("--from") ?? 1), same = take("--same"), without = words.includes("--without"), log = words.includes("--log"), fast = words.includes("--fast");
const seeds = Number(words.find((word) => /^\d+$/.test(word)) ?? 40);
const chosen = words.filter((word) => SKILLS.includes(word)), out = `${root}target/pudding`;
mkdirSync(out, { recursive: true });

// Changes of the rules are made in a copy of the game.
let game = `${root}games/pudding`;
let change;
if (fast || without || same !== undefined) {
  const copy = `${out}/copy-${process.pid}`;
  cpSync(game, copy, { recursive: true });
  process.on("exit", () => rmSync(copy, { recursive: true, force: true }));
  change = (file, from, to) => {
    const text = readFileSync(`${copy}/${file}`, "utf8");
    if (!text.includes(from)) throw new Error(`${file} has no ${from}`);
    writeFileSync(`${copy}/${file}`, text.replace(from, to));
  };
  if (without) change("leftovers.lua", "1 + state.has.fridge", "0");
  if (same !== undefined) change("main.lua", "state.has[item.key] = 0", `state.has[item.key] = math.min(${Number(same)}, #item.cost)`);
  game = copy;
}
const fastGames = {};
if (fast) for (const skill of chosen.length ? chosen : SKILLS) {
  const copy = `${out}/fast-${skill}-${process.pid}`;
  cpSync(game, copy, { recursive: true });
  process.on("exit", () => rmSync(copy, { recursive: true, force: true }));
  makeFast(copy, `${root}experiments/pudding/player.lua`, skill);
  fastGames[skill] = copy;
}

async function play(skill, seed) {
  for (const minutes of same !== undefined ? [Number(take2 ?? 5)] : [60]) {
    const args = fast
      ? ["sim", fastGames[skill], "--ticks", minutes * 60, "--seed", seed, "--json"]
      : ["sim", game, "--player", `${root}experiments/pudding/player.lua`, "--skill", skill, "--ticks", minutes * 3600, "--seed", seed, "--json"];
    try {
      const { stdout, stderr } = await run(`${root}target/release/smolcade`, args.map(String), { maxBuffer: 1 << 28, env: { ...process.env, NO_COLOR: "1" } });
      const { state, input } = JSON.parse(stdout);
      const throws = Object.values(state.log);
      if (state.won && !without && same === undefined) writeFileSync(`${out}/${skill}${seed}.txt`, fast ? state.input : input);
      return { skill, seed, won: state.won, throws, has: state.has, coins: state.coins, log: stderr.trim() };
    } catch (error) {
      return { skill, seed, throws: [], log: `ERROR ${String(error.stderr ?? error).trim().slice(-400)}` };
    }
  }
}

const jobs = (chosen.length ? chosen : SKILLS).flatMap((skill) => Array.from({ length: seeds }, (_, i) => [skill, from + i]));
const results = [];
let next = 0;
await Promise.all(Array.from({ length: Number(process.env.AT_ONCE ?? 3) }, async () => {
  while (next < jobs.length) { const i = next++; results[i] = await play(...jobs[i]); }
}));

const clock = (ticks) => `${Math.floor(ticks / 3600)}:${String(Math.floor(ticks / 60) % 60).padStart(2, "0")}`;
const part = (list, share) => [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * share))] ?? 0;
const spread = (list, show = (v) => Math.round(v)) => `${show(part(list, 0.5))} (${show(part(list, 0.1))} to ${show(part(list, 0.9))})`;
for (const skill of new Set(results.map((r) => r.skill))) {
  const own = results.filter((r) => r.skill === skill), won = own.filter((r) => r.won), all = own.flatMap((r) => r.throws);
  console.log(`${skill}: cherry in ${won.length} of ${own.length}` + (won.length ? `, after ${spread(won.map((r) => r.won), clock)}, longest ${clock(Math.max(...won.map((r) => r.won)))}, ${spread(won.map((r) => r.throws.length))} throws` : ""));
  console.log(`  a throw, median (10% to 90%): ${spread(all.map((t) => t.meters))} m, ${spread(all.map((t) => t.ticks / 60))} s, longest ${Math.round(Math.max(...all.map((t) => t.ticks)) / 60)} s, ${spread(all.map((t) => t.pay))} coins, ${spread(all.map((t) => t.slams))} slams, ${(all.reduce((s, t) => s + t.helpings, 0) / all.length).toFixed(2)} leftovers caught, ${(all.reduce((s, t) => s + t.leaps, 0) / all.length).toFixed(2)} leaps`);
  console.log(`  first throw: ${spread(own.filter((r) => r.throws[0]).map((r) => r.throws[0].meters))} m, ${spread(own.filter((r) => r.throws[0]).map((r) => r.throws[0].ticks / 60))} s`);
  if (words.includes("--table")) writeFileSync(`${out}/${skill}.json`, JSON.stringify(own));
  if (log) for (const r of own) console.log(`  ${r.seed}: ${r.throws.map((t) => `${t.meters}m/${Math.round(t.ticks / 60)}s/${t.pay}c/${t.slams}s/${t.helpings}h`).join(" ")} ${JSON.stringify(r.has)}`);
  for (const r of own) if (r.log) console.log(`  seed ${r.seed}: ${r.log.split("\n").slice(0, 5).join(" | ")}`);
}
