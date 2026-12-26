// Plays whole matches of Smolony with a simulated player, natively.
//
//     cargo build --release
//     node experiments/smolony/matches.mjs [seeds] [player ...] [--from seed] [--minutes]
//
// Players: idle, beginner, average, quick. --minutes shows each match minute by minute.
import { execFile } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

// `gap` is the ticks between two actions, `wave` the soldiers before an attack, and
// `looks` whether it compares the armies before it attacks or retreats, and `barracks`
// how many it builds when it has wood to spare.
const PLAYERS = {
  idle: { gap: 1e9, wave: 99, looks: false, barracks: 2 },
  beginner: { gap: 240, wave: 8, looks: false, barracks: 2 },
  average: { gap: 90, wave: 9, looks: true, barracks: 2 },
  quick: { gap: 30, wave: 9, looks: true, barracks: 3 },
};
const LONGEST = 30 * 60 * 60; // half an hour. A match that lasts longer is a stalemate.
const AT_ONCE = 3;

const root = fileURLToPath(new URL("../..", import.meta.url));
const words = process.argv.slice(2);
const minutes = words.includes("--minutes");
const from = words.includes("--from") ? Number(words.splice(words.indexOf("--from"), 2)[1]) : 1;
const seeds = Number(words.find((word) => /^\d+$/.test(word)) ?? 12);
const chosen = words.filter((word) => word in PLAYERS);
const run = promisify(execFile);

const main = readFileSync(`${root}games/smolony/main.lua`, "utf8");
const player = readFileSync(`${root}experiments/smolony/player.lua`, "utf8");

async function play(name, seed) {
  const folder = `${root}target/smolony/${name}`;
  const args = ["sim", folder, "--ticks", LONGEST, "--seed", seed, "--json"];
  try {
    const { stdout, stderr } = await run(`${root}target/release/smolcade`, args.map(String), {
      maxBuffer: 1 << 28,
    });
    const { state, events, entities } = JSON.parse(stdout);
    const times = (event) => events.filter(([, name]) => name === event).length;
    return {
      name, seed, log: stderr, ticks: state.tick,
      result: state.phase !== "over" ? "STALEMATE" : state.winner === 1 ? "win" : "loss",
      kills: times("kill"), waves: times("wave"), entities: Object.keys(entities).length,
      ships: state.sides.map((side) => side.shipments).join("/"),
    };
  } catch (error) {
    return { name, seed, log: "", ticks: 0, result: `ERROR ${error.stderr?.trim().split("\n").at(-1) ?? error}` };
  }
}

const jobs = [];
for (const name of chosen.length ? chosen : Object.keys(PLAYERS)) {
  const folder = `${root}target/smolony/${name}`;
  mkdirSync(folder, { recursive: true });
  writeFileSync(`${folder}/game.json`, readFileSync(`${root}games/smolony/game.json`));
  const { gap, wave, looks, barracks } = PLAYERS[name];
  writeFileSync(`${folder}/main.lua`, `${main}\nlocal PLAYER_GAP, PLAYER_WAVE, PLAYER_LOOKS = ${gap}, ${wave}, ${looks}\nlocal PLAYER_BARRACKS = ${barracks}\n${player}`);
  for (let seed = from; seed < from + seeds; seed++) jobs.push([name, seed]);
}
const results = [];
let next = 0;
await Promise.all(
  Array.from({ length: AT_ONCE }, async () => {
    while (next < jobs.length) {
      const i = next++;
      results[i] = await play(...jobs[i]);
    }
  }),
);

const clock = (ticks) => `${Math.floor(ticks / 3600)}:${String(Math.floor(ticks / 60) % 60).padStart(2, "0")}`;
for (const r of results) {
  console.log(
    `${r.name.padEnd(9)} seed ${String(r.seed).padStart(2)}  ${r.result.padEnd(5)} ${clock(r.ticks).padStart(5)}` +
      `  kills ${r.kills}, enemy waves ${r.waves}, shipments ${r.ships}`,
  );
  if (minutes) console.log(r.log);
}
for (const name of new Set(results.map((r) => r.name))) {
  const own = results.filter((r) => r.name === name);
  const times = own.map((r) => r.ticks).sort((a, b) => a - b);
  const wins = own.filter((r) => r.result === "win").length;
  console.log(
    `${name}: won ${wins} of ${own.length}, length ${clock(times[0])} to ${clock(times.at(-1))}, ` +
      `median ${clock(times[Math.floor(times.length / 2)])}, ` +
      `${times.filter((t) => t < 36000).length} under 10 min, ${times.filter((t) => t >= 36000 && t <= 54000).length} in 10 to 15, ` +
      `${times.filter((t) => t > 54000).length} over 15`,
  );
}
if (results.some((r) => !["win", "loss"].includes(r.result))) process.exitCode = 1;
