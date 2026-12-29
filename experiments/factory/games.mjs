// Plays whole games of Wickwork with the simulated player, natively, and shows the time of each goal.
//
//     cargo build --release
//     node experiments/factory/games.mjs [seeds] [skill ...] [--from seed]
//
// Skills: beginner, average, quick, messy. AT_ONCE=4 sets how many games run at the same time.
import { execFile } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const SKILLS = ["beginner", "average", "quick", "messy"], LONGEST = 60 * 60 * 60, GOALS = 9;
const FIRST = { beginner: [28, 40], average: [22, 32], quick: [14, 24], messy: [25, 40] }; // minutes
const root = fileURLToPath(new URL("../..", import.meta.url)), run = promisify(execFile);
const words = process.argv.slice(2);
const from = words.includes("--from") ? Number(words.splice(words.indexOf("--from"), 2)[1]) : 1;
const seeds = Number(words.find((word) => /^\d+$/.test(word)) ?? 20);
const chosen = words.filter((word) => SKILLS.includes(word));
mkdirSync(`${root}target/factory`, { recursive: true });

// Goods that were made are on the map, used up, delivered or cleared away: none lost, none twice.
function lost(state) {
  const now = {};
  const add = (kind, n = 1) => { now[kind] = (now[kind] ?? 0) + n; };
  for (const thing of Object.values(state.things)) {
    for (const item of [...Object.values(thing?.items ?? {}), ...Object.values(thing?.lanes ?? {}).flatMap((lane) => Object.values(lane.items ?? {}))]) add(item.kind);
    for (const [kind, n] of Object.entries(thing?.has ?? {})) add(kind, n);
    for (const kind of Object.values(thing?.out ?? {})) add(kind);
  }
  return Object.keys(state.made).filter((kind) => state.made[kind] !== (now[kind] ?? 0) + state.used[kind] + state.delivered[kind] + state.cleared[kind]);
}

async function play(skill, seed) {
  // Nothing stops a game that is won, so it first tries the time that most need, then more.
  for (const ticks of [...FIRST[skill].map((minutes) => minutes * 3600), LONGEST]) {
    const args = ["sim", `${root}games/factory`, "--player", `${root}experiments/factory/player.lua`, "--skill", skill, "--ticks", ticks, "--seed", seed, "--json"];
    try {
      const { stdout, stderr } = await run(`${root}target/release/smolcade`, args.map(String), { maxBuffer: 1 << 28 });
      const { state, input } = JSON.parse(stdout), goals = Object.values(state.reached);
      if (goals.length < GOALS && ticks < LONGEST) continue;
      writeFileSync(`${root}target/factory/${skill}${seed}.txt`, typeof input === "string" ? input : JSON.stringify(input));
      return { skill, seed, goals, won: goals.length === GOALS, lost: lost(state), log: stderr.trim(), coins: state.coins };
    } catch (error) {
      return { skill, seed, goals: [], won: false, lost: [], log: `ERROR ${String(error.stderr ?? error).trim().slice(-300)}` };
    }
  }
}

const jobs = (chosen.length ? chosen : SKILLS).flatMap((skill) => Array.from({ length: seeds }, (_, i) => [skill, from + i]));
const results = [];
let next = 0;
await Promise.all(Array.from({ length: Number(process.env.AT_ONCE ?? 4) }, async () => {
  while (next < jobs.length) { const i = next++; results[i] = await play(...jobs[i]); }
}));

const clock = (ticks) => `${Math.floor(ticks / 3600)}:${String(Math.floor(ticks / 60) % 60).padStart(2, "0")}`;
const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
for (const skill of new Set(results.map((r) => r.skill))) {
  const own = results.filter((r) => r.skill === skill), won = own.filter((r) => r.won), ends = won.map((r) => r.goals.at(-1));
  console.log(`${skill}: won ${won.length} of ${own.length}` + (won.length ? `, ${clock(Math.min(...ends))} to ${clock(Math.max(...ends))}, median ${clock(middle(ends))}` : "") + `; goods lost or doubled in ${own.filter((r) => r.lost.length).length}`);
  const each = Array.from({ length: GOALS }, (_, g) => own.filter((r) => r.goals[g]).map((r) => r.goals[g] - (r.goals[g - 1] ?? 0)));
  console.log(`  each goal, median (longest): ${each.map((list, g) => (list.length ? `${g + 1}: ${clock(middle(list))} (${clock(Math.max(...list))})` : `${g + 1}: none`)).join(", ")}`);
  for (const r of own) if (!r.won || r.log) console.log(`  seed ${r.seed}: ${r.won ? "won" : `stopped at goal ${r.goals.length + 1}`}${r.lost.length ? `, lost ${r.lost}` : ""} ${r.log.split("\n").slice(0, 4).join(" | ")}`);
}
if (results.some((r) => !r.won || r.lost.length)) process.exitCode = 1;
