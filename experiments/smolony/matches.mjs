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
  average: { gap: 90, wave: 11, looks: true, barracks: 2 },
  quick: { gap: 30, wave: 12, looks: true, barracks: 3 },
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
      gaveUp: times("give up") > 0, record: state.record, charters: state.sides.map((side) => side.charter),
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
      `  kills ${r.kills}, enemy waves ${r.waves}, shipments ${r.ships}` +
      (r.record ? `, ${r.gaveUp ? "gave up" : "town fell"}, ${r.charters.map((c) => c ?? "none").join("/")}` +
        ` at ${r.record.charter_at.map?.((t) => (t ? clock(t) : "-")).join("/") ?? "-"}` +
        `${r.record.at_random ? " (at random)" : ""}, farms ${r.record.farms.join("/")}` : ""),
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

// Over all matches: which charter wins, and who comes back from few people.
const share = (some, all) => `${some} of ${all}` + (all ? ` (${Math.round((100 * some) / all)}%)` : "");
const played = results.filter((r) => r.record && r.name !== "idle" && ["win", "loss"].includes(r.result));
const winner = (r) => (r.result === "win" ? 0 : 1);
for (const [title, some] of [
  ["all", played],
  ["player chose at random", played.filter((r) => r.record.at_random)],
]) {
  const differ = some.filter((r) => r.charters[0] && r.charters[1] && r.charters[0] !== r.charters[1]);
  const militia = differ.filter((r) => r.charters[winner(r)] === "militia").length;
  console.log(`charters differ, ${title}: militia won ${share(militia, differ.length)}`);
  for (const charter of ["growers", "militia"]) {
    const own = some.filter((r) => r.charters[0] === charter);
    console.log(`  player with ${charter} won ${share(own.filter((r) => r.result === "win").length, own.length)}`);
  }
}
const reached = played.flatMap((r) => [0, 1].map((team) => r.record.charter_at[team])).filter(Boolean).sort((a, b) => a - b);
console.log(
  `Township: ${share(reached.length, played.length * 2)} colonies` +
    (reached.length ? `, median ${clock(reached[reached.length >> 1])}` : "") +
    `; with a farm: ${share(played.flatMap((r) => r.record.farms).filter(Boolean).length, played.length * 2)}`,
);
for (const [limit, name] of [[1 / 2, "half"], [1 / 3, "a third of"]]) {
  let fell = 0, back = 0;
  for (const r of played) {
    for (const team of [0, 1]) {
      if (!r.record.people.some((now, i) => i >= 4 && now[team][0] < now[1 - team][0] * limit)) continue;
      fell++;
      back += winner(r) === team;
    }
  }
  console.log(`under ${name} the other's people at a minute mark from 5:00 on: ${fell} colonies, still won ${share(back, fell)}`);
}
const ends = played.map((r) => r.ticks);
console.log(
  `length: ${share(ends.filter((t) => t >= 36000 && t <= 54000).length, ends.length)} in 10 to 15 min, ` +
    `${ends.filter((t) => t < 32400).length} before 9:00, longest ${clock(Math.max(0, ...ends))}; ` +
    `gave up: ${share(played.filter((r) => r.gaveUp).length, played.length)}`,
);
if (results.some((r) => !["win", "loss"].includes(r.result))) process.exitCode = 1;
