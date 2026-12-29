// All bots against each other, on every arena, from both sides, natively.
//
//     cargo build --release
//     node experiments/arena/tournament.mjs [seeds] [--from seed] [--bots a,b,c] [--pairs]
//
// It also checks that swapping the sides gives the mirrored match, that some matches end the same in
// the real game, played by touch, and that the example in BOTS.md is the bot that the tests run. AT_ONCE=2 uses fewer processes.
import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const root = fileURLToPath(new URL("../..", import.meta.url));
const words = process.argv.slice(2);
const take = (name) => (words.includes(name) ? words.splice(words.indexOf(name), 2)[1] : undefined);
const from = Number(take("--from") ?? 1);
const SIX = "simmer,potlid,whistler,drizzle,percolator,earl";
const bots = (take("--bots") ?? SIX).split(",");
const pairsToo = words.includes("--pairs");
const seeds = Number(words.find((word) => /^\d+$/.test(word)) ?? 20);
const AT_ONCE = Number(process.env.AT_ONCE ?? 4);
const ARENAS = [...readFileSync(`${root}games/arena/maps.lua`, "utf8").matchAll(/^  arena\("(\w+)"/gm)].map((m) => m[1]);
const run = promisify(execFile);
const problems = [];

const smolcade = async (args) => {
  const { stdout, stderr } = await run(`${root}target/release/smolcade`, args.map(String), { maxBuffer: 1 << 28 });
  return { stdout, stderr };
};

async function league(jobs) {
  const skill = jobs.map((j) => [j.left, j.right, j.arena, j.seed].join(",")).join(";");
  const { stdout, stderr } = await smolcade([
    "sim", `${root}games/arena`, "--player", `${root}experiments/arena/league.lua`, "--skill", skill, "--ticks", jobs.length * 30 + 10,
  ]);
  const text = stdout + stderr;
  for (const [, line] of text.matchAll(/player: (\S+(?:\.lua does not work)?: .*)/g)) problems.push(line);
  for (const [, line] of text.matchAll(/player: match (.*)/g)) {
    const [at, winner, reason, time, health1, health2, lost1, lost2, ...count] = line.split(" ");
    Object.assign(jobs[at - 1], {
      winner: Number(winner), reason, time: Number(time), health: [health1, health2], lost: [Number(lost1), Number(lost2)],
      count: [count.slice(0, 5).map(Number), count.slice(5).map(Number)],
    });
  }
  const open = jobs.filter((j) => j.winner === undefined).length;
  if (open) throw new Error(`${open} matches did not end:\n${text.slice(-1000)}`);
}

const jobs = [];
for (let seed = from; seed < from + seeds; seed++) {
  for (let arena = 1; arena <= ARENAS.length; arena++) {
    for (const left of bots) for (const right of bots) if (left !== right) jobs.push({ left, right, arena, seed });
  }
}
const began = Date.now();
const PACK = 60;
const packs = Array.from({ length: Math.ceil(jobs.length / PACK) }, (_, i) => jobs.slice(i * PACK, (i + 1) * PACK));
await Promise.all(Array.from({ length: AT_ONCE }, async () => {
  while (packs.length) await league(packs.shift());
}));

// A share with its 95% range (Wilson).
const range = (k, n) => {
  if (!n) return "-";
  const z = 1.96, p = k / n, d = 1 + z * z / n, middle = (p + z * z / (2 * n)) / d;
  const half = (z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))) / d;
  return `${(100 * p).toFixed(0)}% (${(100 * Math.max(0, middle - half)).toFixed(0)} to ${(100 * (middle + half)).toFixed(0)})`;
};
const clock = (ticks) => `${Math.floor(ticks / 3600)}:${String(Math.floor(ticks / 60) % 60).padStart(2, "0")}`;
const winnerOf = (j) => [null, j.left, j.right][j.winner];

// Each match and its swapped twin are one result, not two, so the ranges count only one of them.
const once = jobs.filter((j) => bots.indexOf(j.left) < bots.indexOf(j.right));
const twins = new Map(jobs.map((j) => [[j.left, j.right, j.arena, j.seed].join(), j]));
let differ = 0;
for (const j of once) {
  const t = twins.get([j.right, j.left, j.arena, j.seed].join());
  const same = winnerOf(j) === winnerOf(t) && j.time === t.time && j.health[0] === t.health[1] && j.health[1] === t.health[0] &&
    `${j.count[0]}` === `${t.count[1]}` && `${j.count[1]}` === `${t.count[0]}`;
  if (!same) differ++;
}

console.log(`${jobs.length} matches: ${once.length} different ones, each from both sides. Seeds ${from} to ${from + seeds - 1}.`);
console.log(`\n| Bot | Won | Lost | Draw | Share won (95% range) | ${ARENAS.join(" | ")} | Shots that hit | Drops blocked | Dashes that hit |`);
console.log(`|---|---|---|---|---|${ARENAS.map(() => "---|").join("")}---|---|---|`);
const rows = bots.map((bot) => {
  const own = once.filter((j) => j.left === bot || j.right === bot);
  const won = own.filter((j) => winnerOf(j) === bot).length, draw = own.filter((j) => !j.winner).length;
  const byArena = ARENAS.map((_, a) => { const there = own.filter((j) => j.arena === a + 1); return `${((100 * there.filter((j) => winnerOf(j) === bot).length) / there.length).toFixed(0)}%`; });
  const sum = [0, 1, 2, 3, 4].map((i) => own.reduce((n, j) => n + j.count[j.left === bot ? 0 : 1][i], 0));
  const part = (a, b) => (b ? `${((100 * a) / b).toFixed(0)}% of ${(b / own.length).toFixed(0)}` : "none");
  return { bot, share: won / own.length, text: `| ${bot} | ${won} | ${own.length - won - draw} | ${draw} | ${range(won, own.length)} | ${byArena.join(" | ")} | ${part(sum[1], sum[0])} | ${(sum[2] / own.length).toFixed(1)} | ${part(sum[4], sum[3])} |` };
});
for (const r of rows.toSorted((a, b) => b.share - a.share)) console.log(r.text);

if (pairsToo) {
  console.log(`\nShare of matches that the bot on the left of the row won against the one on top:\n\n| | ${bots.join(" | ")} |\n|---|${bots.map(() => "---|").join("")}`);
  for (const a of bots) {
    console.log(`| ${a} | ${bots.map((b) => { if (a === b) return "-"; const own = once.filter((j) => [j.left, j.right].includes(a) && [j.left, j.right].includes(b)); return `${((100 * own.filter((j) => winnerOf(j) === a).length) / own.length).toFixed(0)}%`; }).join(" | ")} |`);
  }
}

const draws = once.filter((j) => !j.winner).length;
const decided = jobs.filter((j) => j.winner);
const left = decided.filter((j) => j.winner === 1).length;
const oneWay = once.filter((j, i) => i >= 0 && j.winner);
const leftOnce = oneWay.filter((j) => (j.seed % 2 ? j.winner : 3 - j.winner) === 1).length;
const times = once.map((j) => j.time).sort((a, b) => a - b);
const part = (test) => `${((100 * times.filter(test).length) / times.length).toFixed(0)}%`;
console.log(`\nSides: ${differ} of ${once.length} swapped matches differ from their mirror image. The left side won ${left} of ${decided.length} decided matches,`);
console.log(`and ${leftOnce} of ${oneWay.length}, ${range(leftOnce, oneWay.length)}, if only one of each two twins counts, by turns.`);
console.log(`Draws: ${draws} of ${once.length}, ${range(draws, once.length)}.`);
console.log(`Length: ${clock(times[0])} to ${clock(times.at(-1))}, median ${clock(times[times.length >> 1])}. ${part((t) => t < 2400)} under 40 s, ${part((t) => t >= 3600)} in 60 to 90 s, ${part((t) => t >= 5400)} ended by the clock.`);
console.log(`Lost turns: ${jobs.reduce((n, j) => n + j.lost[0] + j.lost[1], 0)}.`);

// The real game, with its screen and played by touch, must give the same results.
const sample = Array.from({ length: 6 }, (_, i) => ({ left: bots[i % bots.length], right: bots[(i * 2 + 1) % bots.length], arena: (i % ARENAS.length) + 1 }));
await Promise.all(sample.map(async (j, i) => {
  const { stdout } = await smolcade([
    "sim", `${root}games/arena`, "--player", `${root}experiments/arena/chooser.lua`, "--skill", [j.left, j.right, j.arena, i * 13].join(","), "--ticks", 5700, "--json",
  ]);
  j.match = JSON.parse(stdout).state.match;
  j.seed = j.match.seed;
}));
await league(sample);
const real = sample.map(({ left, right, arena, match, winner, time, health }) =>
  match.sides[0].bot === left && match.sides[1].bot === right && match.arena === arena &&
  match.winner === winner && match.time === time && match.sides.every((s, i) => s.health === Number(health[i])));
console.log(`Played in the real game: ${real.filter(Boolean).length} of ${sample.length} the same.`);

const page = readFileSync(`${root}games/arena/BOTS.md`, "utf8").match(/```lua\n(-- Teaspoon[^]*?)```/)?.[1];
const example = page === readFileSync(`${root}games/arena/bot_teaspoon.lua`, "utf8");
console.log(`The example in BOTS.md is ${example ? "" : "NOT "}bot_teaspoon.lua.`);
for (const line of new Set(problems)) console.log(`Problem: ${line}`);
console.log(`Took ${((Date.now() - began) / 1000).toFixed(0)} s.`);
if (differ || !example || problems.length || real.includes(false)) process.exitCode = 1;
