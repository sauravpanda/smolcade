// Plays whole matches of Smolony with a simulated player, natively.
//
//     cargo build --release
//     node experiments/smolony/matches.mjs [seeds] [player ...] [--from seed] [--minutes]
//
// Players: idle, beginner, average, quick. --minutes shows each match minute by minute.
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const PLAYERS = ["idle", "beginner", "average", "quick"]; // the skills in player.lua
const LONGEST = 30 * 60 * 60; // half an hour. A match that lasts longer is a stalemate.
const AT_ONCE = Number(process.env.AT_ONCE ?? 3);

const root = fileURLToPath(new URL("../..", import.meta.url));
const words = process.argv.slice(2);
const minutes = words.includes("--minutes");
const from = words.includes("--from") ? Number(words.splice(words.indexOf("--from"), 2)[1]) : 1;
const seeds = Number(words.find((word) => /^\d+$/.test(word)) ?? 12);
const chosen = words.filter((word) => PLAYERS.includes(word));
const run = promisify(execFile);

async function play(name, seed) {
  const player = ["--player", `${root}experiments/smolony/player.lua`, "--skill", name];
  const args = ["sim", `${root}games/smolony`, ...player, "--ticks", LONGEST, "--seed", seed, "--json"];
  try {
    const { stdout, stderr } = await run(`${root}target/release/smolcade`, args.map(String), {
      maxBuffer: 1 << 28,
    });
    const { state, events, entities } = JSON.parse(stdout);
    const record = { at_random: false, people: [], charter_at: [null, null], province_at: [null, null], farms: [0, 0] };
    for (const line of stderr.split("\n")) {
      const [, what, ...rest] = line.match(/player: (charter|province|minute) (\S+) (\S+) ?(\S*) ?(\S*) ?(\S*)/) ?? [];
      if (what === "charter") record.charter_at[rest[0] - 1] = Number(rest[1]);
      if (what === "province") record.province_at[rest[0] - 1] = Number(rest[1]);
      if (what === "minute") {
        record.people.push(rest.slice(0, 2).map(Number));
        record.farms = rest.slice(2, 4).map(Number);
        record.at_random = rest[4] === "random";
      }
    }
    const times = (event) => events.filter(([, name]) => name === event).length;
    return {
      name, seed, log: stderr, ticks: state.tick,
      result: state.phase !== "over" ? "STALEMATE" : state.winner === 1 ? "win" : "loss",
      kills: times("kill"), waves: times("wave"), entities: Object.keys(entities).length,
      gaveUp: times("give up") > 0, timeUp: times("time up") > 0, record, charters: state.sides.map((side) => side.charter), provinces: state.sides.map((side) => side.province), damage: state.sides.map((side) => side.town_damage ?? {}),
      upgrades: state.sides.map((side) => Object.entries(side.upgrades ?? {}).sort((a, b) => a[1] - b[1]).map(([kind]) => kind)), made: state.sides.map((side) => side.made),
      packs: state.sides.map((side) => side.pack), randomPack: /player: pack \w+ random/.test(stderr),
      ships: state.sides.map((side) => side.shipments).join("/"),
    };
  } catch (error) {
    return { name, seed, log: "", ticks: 0, result: `ERROR ${error.stderr?.trim().split("\n").at(-1) ?? error}` };
  }
}

const jobs = [];
for (const name of chosen.length ? chosen : PLAYERS) {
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
      (r.record ? `, ${r.packs.join("/")}${r.randomPack ? " (random)" : ""}, ${r.gaveUp ? "gave up" : r.timeUp ? "time up" : "town fell"}, ${r.charters.map((c) => c ?? "none").join("/")}` +
        ` at ${r.record.charter_at.map((t) => (t ? clock(t) : "-")).join("/")}, ` +
        `${r.provinces.map((c) => c ?? "none").join("/")} at ${r.record.province_at.map((t) => (t ? clock(t) : "-")).join("/")}, ` +
        `${r.upgrades.map((list) => list.join("+") || "none").join("/")}, guns ${r.made.map((m) => m.gun ?? 0).join("/")}` +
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

const middle = (list) => list.sort((a, b) => a - b)[list.length >> 1] ?? 0;
// Over all matches: which charter wins, and who comes back from few people.
const share = (some, all) => `${some} of ${all}` + (all ? ` (${Math.round((100 * some) / all)}%)` : "");
const played = results.filter((r) => r.record && r.name !== "idle" && ["win", "loss"].includes(r.result));
const winner = (r) => (r.result === "win" ? 0 : 1);
for (const [title, some] of [
  ["all", played],
  ["player chose at random", played.filter((r) => r.record.at_random)],
]) {
  for (const [what, names] of [["charters", ["militia", "growers"]], ["provinces", ["gunners", "harbour"]]]) {
    const differ = some.filter((r) => r[what][0] && r[what][1] && r[what][0] !== r[what][1]);
    console.log(`${what} differ, ${title}: ${names[0]} won ${share(differ.filter((r) => r[what][winner(r)] === names[0]).length, differ.length)}`);
    for (const name of names) {
      const own = some.filter((r) => r[what][0] === name);
      console.log(`  player with ${name} won ${share(own.filter((r) => r.result === "win").length, own.length)}`);
    }
  }
}
// Packs, and what the two sides got from them.
const PACKS = ["growth", "raid", "siege"];
for (const [title, some] of [["all", played], ["picked at random", played.filter((r) => r.randomPack)]]) {
  const differ = some.filter((r) => r.packs[0] !== r.packs[1]);
  const text = (list, name) => share(list.filter((r) => r.packs[winner(r)] === name).length, list.length);
  console.log(`packs differ, ${title}: ${PACKS.map((name) => `${name} won ${text(differ.filter((r) => r.packs.includes(name)), name)}`).join(", ")}`);
  console.log(`  ${PACKS.map((name, i) => [name, PACKS[(i + 1) % 3]]).map(([a, b]) => `${a} against ${b} ${text(differ.filter((r) => r.packs.includes(a) && r.packs.includes(b)), a)}`).join(", ")}`);
}
// Upgrades: what is taken by choice (the rival always chooses), and who wins with a random one.
const UPGRADES = ["powder", "points", "tools"];
const free = played.flatMap((r) => [...(r.record.at_random ? [] : [r.upgrades[0]]), r.upgrades[1]]);
for (const [title, lists] of [["all", free], ["the first", free.map((list) => list.slice(0, 1))]]) {
  const all = lists.flat();
  console.log(`upgrades chosen freely, ${title}: ${UPGRADES.map((kind) => `${kind} ${share(all.filter((one) => one === kind).length, all.length)}`).join(", ")}`);
}
for (const kind of UPGRADES) {
  const own = played.filter((r) => r.record.at_random && r.upgrades[0][0] === kind);
  console.log(`  player whose first, random upgrade was ${kind} won ${share(own.filter((r) => r.result === "win").length, own.length)}`);
}
const later = played.flatMap((r) => r.record.province_at).filter(Boolean).sort((a, b) => a - b);
console.log(`Province: ${share(later.length, played.length * 2)} colonies` + (later.length ? `, median ${clock(later[later.length >> 1])}` : "") +
  `; matches with a siege gun: ${share(played.filter((r) => r.made.some((made) => made.gun)).length, played.length)}`);
// Who did the damage to a town center that fell to an attack.
const taken = played.filter((r) => /player: attack /.test(r.log)).map((r) => {
  const damage = r.damage[1 - winner(r)];
  return (damage.gun ?? 0) / Object.values(damage).reduce((a, b) => a + b, 0);
});
if (taken.length) console.log(`siege guns did half or more of the damage to ${share(taken.filter((part) => part >= 0.5).length, taken.length)} town centers that fell, median ${Math.round(100 * middle([...taken]))}%`);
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
      if (!r.record.people.some((now, i) => i >= 4 && now[team] < now[1 - team] * limit)) continue;
      fell++;
      back += winner(r) === team;
    }
  }
  console.log(`under ${name} the other's people at a minute mark from 5:00 on: ${fell} colonies, still won ${share(back, fell)}`);
}
// What was trained and built, for the player and the rival.
const KINDS = ["musketeer", "pikeman", "cavalry", "ranger", "gun"];
for (const [title, teams] of [["both", [0, 1]], ["player", [0]], ["rival", [1]]]) {
  const sums = KINDS.map((kind) => played.reduce((sum, r) => sum + teams.reduce((n, team) => n + (r.made[team][kind] ?? 0), 0), 0));
  const all = sums.reduce((a, b) => a + b, 0);
  const guarded = played.filter((r) => teams.some((team) => r.made[team].blockhouse));
  console.log(`${title}: trained ${KINDS.map((kind, k) => `${Math.round((100 * sums[k]) / all)}% ${kind}`).join(", ")}; a blockhouse in ${share(guarded.length, played.length)}`);
}
const numbers = (pattern) => played.flatMap((r) => [...r.log.matchAll(pattern)].map((m) => m.slice(1)));
const falls = numbers(/player: fell \d (\d+)$/gm).map(([t]) => t / 60).sort((a, b) => a - b);
if (falls.length) {
  console.log(`a town center fell ${falls[0].toFixed(0)} to ${falls.at(-1).toFixed(0)} s after it last had 90% of its health, ` +
    `median ${middle(falls).toFixed(0)}, ${share(falls.filter((t) => t < 30).length, falls.length)} in less than 30`);
}
// The attack that took a town center: how long it was, by the health the town center had before.
const attacks = numbers(/player: attack (\d+) (\d+)$/gm).map(([t, health]) => [t / 60, Number(health)]);
for (const [title, some] of [["90% health or more", attacks.filter(([, health]) => health >= 90)], ["any health", attacks]]) {
  const times = some.map(([t]) => t).sort((a, b) => a - b);
  if (times.length) {
    console.log(`the last attack on a town center with ${title}: ${times[0].toFixed(0)} to ${times.at(-1).toFixed(0)} s, ` +
      `median ${middle(times).toFixed(0)}, ${share(times.filter((t) => t < 30).length, times.length)} in less than 30`);
  }
}
if (attacks.length) console.log(`health before that attack: median ${middle(attacks.map(([, health]) => health))}%; town centers that fell without an attack: ${falls.length - attacks.length}`);
// What lies unused: food, wood and gold of the player and the rival.
for (const minute of [8, 10]) {
  const lines = numbers(new RegExp(`player: ${minute} min: (.*)`, "g")).map(([line]) => [...line.matchAll(/stock (\d+) (\d+) (\d+)/g)].map((m) => m.slice(1).map(Number)));
  const text = (team) => [0, 1, 2].map((k) => middle(lines.map((line) => line[team][k]))).join(", ") + ` (together ${middle(lines.map((line) => line[team].reduce((a, b) => a + b)))})`;
  if (lines.length) console.log(`unused at ${minute}:00, medians of food, wood, gold: player ${text(0)}, rival ${text(1)}`);
}
for (const [word, title] of [["bush", "the first berry bush"], ["berries", "all berries near home"]]) {
  const times = numbers(new RegExp(`player: ${word} \\d (\\d+)`, "g")).map(([t]) => Number(t));
  const early = played.reduce((sum, r) => sum + [...r.log.matchAll(new RegExp(`player: ${word} (\\d) (\\d+)`, "g"))].filter(([, team, t]) => Number(t) < (r.record.charter_at[team - 1] ?? Infinity)).length, 0);
  console.log(`${title} used up: median ${clock(middle(times))}, before the charter in ${share(early, played.length * 2)} colonies`);
}
// Landing places: how often they were taken, and whether who held more of them for longer won.
const places = played.map((r) => [r, r.log.match(/player: landings (\d+) (\d+) (\d+) (\d+) (\d+) (\d+)/)?.slice(1).map(Number)]).filter(([, line]) => line);
if (places.length) {
  const uneven = places.filter(([, line]) => line[2] !== line[3]);
  const sum = (i) => places.reduce((all, [, line]) => all + line[i], 0);
  console.log(`landing places: taken ${middle(places.map(([, line]) => line[0]))} times in the median match, ${middle(places.map(([, line]) => line[1]))} of them from the other side; ` +
    `who held more won ${share(uneven.filter(([r, line]) => (line[2] > line[3] ? 0 : 1) === winner(r)).length, uneven.length)}; ` +
    `held by the player ${Math.round((100 * sum(2)) / (sum(2) + sum(3)))}% of the held time; soldiers shipped there: player ${sum(4)}, rival ${sum(5)} times`);
}
const ends = played.map((r) => r.ticks);
console.log(
  `length: ${share(ends.filter((t) => t >= 36000 && t <= 54000).length, ends.length)} in 10 to 15 min, ` +
    `${ends.filter((t) => t < 32400).length} before 9:00, longest ${clock(Math.max(0, ...ends))}; ` +
    `gave up: ${share(played.filter((r) => r.gaveUp).length, played.length)}, time up: ${share(played.filter((r) => r.timeUp).length, played.length)}`,
);
if (results.some((r) => !["win", "loss"].includes(r.result))) process.exitCode = 1;
