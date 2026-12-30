// Plays whole games of Underknock with the simulated player, natively, and sums them up.
//
//     cargo build --release
//     node experiments/underknock/games.mjs [seeds] [skill ...] [--from seed] [--game folder] [--minutes 60] [--echo off|timed|alone]
//     node experiments/underknock/games.mjs --check 3    # the copy without a screen plays the same as the game
//
// Skills: careful, average, greedy, poor. AT_ONCE=3 sets how many games run at the same time.
import { execFile } from "node:child_process";
import { copyFileSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const SKILLS = ["careful", "average", "greedy", "poor"];
const root = fileURLToPath(new URL("../..", import.meta.url)), run = promisify(execFile);
const words = process.argv.slice(2);
const option = (name, or) => (words.includes(name) ? words.splice(words.indexOf(name), 2)[1] : or);
const from = Number(option("--from", 1)), folder = option("--game", "games/underknock"), minutes = Number(option("--minutes", 75));
const echoes = option("--echo", "guide");
const check = words.includes("--check") ? Number(option("--check", 3)) : 0;
const seeds = Number(words.find((word) => /^\d+$/.test(word)) ?? 10);
const chosen = words.filter((word) => SKILLS.includes(word));
mkdirSync(`${root}target/underknock`, { recursive: true });
// The same rules without the screen, which takes most of the time.
const blind = `target/underknock/blind${process.pid}`;
rmSync(root + blind, { recursive: true, force: true });
cpSync(root + folder, root + blind, { recursive: true, filter: (file) => !file.endsWith(".png") });
copyFileSync(`${root}experiments/underknock/blind.lua`, `${root}${blind}/screen.lua`);
copyFileSync(`${root}experiments/underknock/blind_fx.lua`, `${root}${blind}/fx.lua`);
// Other kinds of echo, to compare: "off" has none to see or to breathe with, though doors still count
// them. "timed" walks a trip at the speed at which it was played, and waits for nobody. "alone": who stays below is gone, with the load.
if (echoes !== "guide") {
  const file = `${root}${blind}/echo.lua`;
  const swap = (text, from, to) => { if (!text.includes(from)) throw new Error(`Not in echo.lua: ${from}`); return text.replace(from, to); };
  let text = readFileSync(file, "utf8");
  if (echoes === "alone") text = swap(swap(text, "state.wrecks[#state.wrecks + 1] = wreck", ""), 'add("lost", { wreck = wreck.id })', "");
  else if (echoes === "off") text = swap(text, "local pod, shared = state.pod, false", "if true then state.shared = false return false end\n  local pod, shared = state.pod, false");
  else {
    text = swap(text, "if math.abs(pod.x - x) + math.abs(pod.y - y) >= STEP and #path < 6000", "if state.trip.time % 6 == 0");
    text = swap(text, "if e.goal > e.at then", "if not door then e.at = math.min(#path, 1 + state.trip.time / 6) elseif e.goal > e.at then");
  }
  writeFileSync(file, text);
}
const json = JSON.parse(readFileSync(`${root}${blind}/game.json`, "utf8"));
writeFileSync(`${root}${blind}/game.json`, JSON.stringify({ ...json, sprites: undefined, entities: {} }));
process.on("exit", () => rmSync(root + blind, { recursive: true, force: true }));

async function play(skill, seed, game = blind) {
  const ticks = minutes * 3600;
  const args = ["sim", game, "--player", "experiments/underknock/player.lua", "--skill", skill, "--seed", seed, "--ticks", ticks, "--every", 600, "--json"];
  try {
    const { stdout } = await run("target/release/smolcade", args.map(String), { cwd: root, maxBuffer: 1 << 30 });
    const report = JSON.parse(stdout);
    if (process.env.SAVE) writeFileSync(`${root}target/underknock/${skill}${seed}.json`, stdout);
    return { skill, seed, ...sum(report) };
  } catch (error) {
    return { skill, seed, error: String(error.stderr || error).trim().slice(-400) };
  }
}

// The events say when each trip began and how it ended.
function sum({ events, state, input }) {
  const trips = [];
  let trip = null, end = null;
  const layers = {}, opened = [], count = {};
  for (const e of events) {
    const [tick, name] = e;
    count[name] = (count[name] ?? 0) + 1;
    if (name === "go") trip = { start: tick };
    if ((name === "home" || name === "lost") && trip) { trips.push({ ticks: tick - trip.start, lost: name === "lost", at: tick }); trip = null; }
    if (name === "end" && end === null) end = tick;
    if (/^layer/.test(name)) layers[name.slice(5)] ??= tick;
    if (name === "opened") opened.push(tick);
  }
  return { trips, end, layers, opened, count, state: { earned: state.earned, lost: state.lost, saved: state.saved, deepest: state.deepest, has: state.has, record: state.record, ledger: state.ledger ?? [] }, input };
}

if (check) {
  await Promise.all(Array.from({ length: check }, async (_, i) => {
    const args = ["--player", "experiments/underknock/player.lua", "--skill", SKILLS[i % 4], "--seed", from + i, "--ticks", 20000, "--every", 20000, "--json"].map(String);
    const [a, b] = await Promise.all([folder, blind].map(async (game) => JSON.parse((await run("target/release/smolcade", ["sim", game, ...args], { cwd: root, maxBuffer: 1 << 30 })).stdout)));
    for (const part of ["events", "input"]) if (JSON.stringify(a[part]) !== JSON.stringify(b[part])) throw new Error(`Seed ${from + i}: ${part} differ`);
    console.log(`${SKILLS[i % 4]}, seed ${from + i}: ${a.events.length} events and all input are the same with and without the screen`);
  }));
  process.exit(0);
}

const jobs = (chosen.length ? chosen : SKILLS).flatMap((skill) => Array.from({ length: seeds }, (_, i) => [skill, from + i]));
const results = [];
let next = 0;
await Promise.all(Array.from({ length: Number(process.env.AT_ONCE ?? 3) }, async () => {
  while (next < jobs.length) { const i = next++; results[i] = await play(...jobs[i]); }
}));

const clock = (ticks) => (ticks === undefined || ticks === null ? "-" : `${Math.floor(ticks / 3600)}:${String(Math.floor(ticks / 60) % 60).padStart(2, "0")}`);
const at = (list, share) => [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * share))];
const three = (list) => (list.length ? `${clock(at(list, 0.5))} (${clock(at(list, 0.1))} to ${clock(at(list, 0.9))})` : "-");
for (const skill of new Set(results.map((r) => r.skill))) {
  const all = results.filter((r) => r.skill === skill), own = all.filter((r) => !r.error), won = own.filter((r) => r.end !== null);
  const trips = own.flatMap((r) => r.trips.filter((t) => r.end === null || t.at <= r.end)), before = (r) => r.trips.filter((t) => r.end === null || t.at <= r.end);
  console.log(`\n${skill}: finished ${won.length} of ${all.length}, time ${three(won.map((r) => r.end))}`);
  console.log(`  trips: ${at(own.map((r) => before(r).length), 0.5)} in a game, each ${three(trips.map((t) => t.ticks))}, lost ${Math.round((100 * trips.filter((t) => t.lost).length) / trips.length)}%`);
  console.log(`  diggers lost ${at(own.map((r) => r.state.lost), 0.5)}, brought home ${at(own.map((r) => r.state.saved), 0.5)}, money earned ${at(own.map((r) => r.state.earned), 0.5)}`);
  console.log(`  money earned after: ${[2, 5, 10, 15, 20, 30].map((n) => [n, own.map((r) => r.state.ledger[n - 1]).filter((v) => v !== undefined)]).filter(([, list]) => list.length > own.length / 2).map(([n, list]) => `${n} min ${at(list, 0.5)}`).join(", ")}`);
  console.log(`  layers reached: ${[2, 3, 4, 5].map((n) => `${n}: ${three(own.map((r) => r.layers[n]).filter(Boolean))}`).join(", ")}`);
  const events = ["share", "hurt_stone", "hurt_ember", "hurt_worm", "hurt_fire", "breath", "knock", "drop", "balloon"];
  console.log(`  a game: ${events.map((e) => `${e} ${at(own.map((r) => r.count[e] ?? 0), 0.5)}`).join(", ")}`);
  for (const r of all) if (r.error || r.end === null) console.log(`  seed ${r.seed}: ${r.error ?? `not finished, deepest ${Math.round(r.state.deepest / 30)}, has ${JSON.stringify(r.state.has)}, trips ${r.trips.length}, lost ${r.state.lost}`}`);
}
writeFileSync(`${root}target/underknock/last.json`, JSON.stringify(results.map(({ input, ...rest }) => rest)));
