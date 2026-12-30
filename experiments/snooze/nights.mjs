// Plays whole nights of Five More Minutes with the simulated player and shows how they ended.
//
//     cargo build --release
//     node experiments/snooze/nights.mjs 40 good average weak            # seeds, then skills
//     node experiments/snooze/nights.mjs 40 good:only=jar --from 101     # options: see player.lua
//
// AT_ONCE=3 sets how many run at the same time, LINES=1 shows each night. What was held is kept in
// target/snooze, for browser.mjs. The nights are played without pictures, which is several times as fast
// and changes nothing: `--full yes` plays them with pictures, and the table is the same.
import { execFile } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const root = fileURLToPath(new URL("../..", import.meta.url)), run = promisify(execFile);
const words = process.argv.slice(2);
const take = (flag, other) => (words.includes(flag) ? Number(words.splice(words.indexOf(flag), 2)[1]) : other);
const full = words.includes("--full") && words.splice(words.indexOf("--full"), 2);
const from = take("--from", 1), ticks = take("--ticks", 17 * 3600);
const seeds = Number(words.find((word) => /^\d+$/.test(word)) ?? 40), skills = words.filter((word) => !/^\d+$/.test(word));
mkdirSync(`${root}target/snooze`, { recursive: true });
// The game with empty files for the pictures and the bars.
let game = `${root}games/snooze`;
if (!full) {
  const bare = `${root}target/snooze-bare-${process.pid}`;
  cpSync(game, bare, { recursive: true, filter: (path) => !path.endsWith(".png") });
  process.on("exit", () => rmSync(bare, { recursive: true, force: true }));
  writeFileSync(`${bare}/looks.lua`, "local L = {}\nfor _, name in ipairs({ 'show', 'new_bed', 'clear', 'draw' }) do L[name] = function() end end\nreturn L\n");
  writeFileSync(`${bare}/screen.lua`, "return { draw = function() end }\n");
  game = bare;
  if (process.env.EDIT) { // file, what to replace, and with what, for trying a change of the rules
    const [file, from, to] = process.env.EDIT.split("=>").map((part) => part.trim()), text = readFileSync(`${bare}/${file}`, "utf8");
    if (!text.includes(from)) throw new Error(`${file} has no ${from}`);
    writeFileSync(`${bare}/${file}`, text.replace(from, to));
  }
}

async function play(skill, seed) {
  const args = ["sim", game, "--player", `${root}experiments/snooze/player.lua`, "--skill", skill, "--ticks", ticks, "--seed", seed, "--json"];
  const { stdout } = await run(`${root}target/release/smolcade`, args.map(String), { maxBuffer: 1 << 28 });
  const { state, input } = JSON.parse(stdout);
  writeFileSync(`${root}target/snooze/${skill.replace(/\W/g, "-")}-${seed}.txt`, input);
  const { now } = state;
  return { seed, won: state.over === "slept", over: state.over, wave: now.wave, sleep: now.sleep, tick: now.tick, dreams: state.dreams, popped: now.popped, hurt: state.hurt, paid: state.paid, coins: now.coins, woke: state.woke };
}

const jobs = (skills.length ? skills : ["good", "average", "weak"]).flatMap((skill) => Array.from({ length: seeds }, (_, i) => [skill, from + i]));
const results = new Map();
let next = 0;
await Promise.all(Array.from({ length: Number(process.env.AT_ONCE ?? 3) }, async () => {
  while (next < jobs.length) {
    const [skill, seed] = jobs[next++];
    try {
      const night = await play(skill, seed);
      results.set(skill, [...(results.get(skill) ?? []), night]);
    } catch (error) { console.log(skill, seed, "ERROR", String(error.stderr ?? error).slice(0, 600)); process.exitCode = 1; }
  }
}));
const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
const clock = (t) => `${Math.floor(t / 3600)}:${String(Math.floor(t / 60) % 60).padStart(2, "0")}`;
console.log("| Player | Won | Last wave, median (least) | Sleep left | Snoozes | Length | Damage by each toy | Who got through |\n|---|---|---|---|---|---|---|---|");
for (const skill of new Set(jobs.map(([skill]) => skill))) {
  const own = (results.get(skill) ?? []).sort((a, b) => a.seed - b.seed), won = own.filter((n) => n.won);
  if (!own.length) continue;
  const all = {}, woke = {};
  for (const n of own) {
    for (const [kind, v] of Object.entries(n.hurt)) all[kind] = (all[kind] ?? 0) + v;
    for (const [kind, v] of Object.entries(n.woke)) woke[kind] = (woke[kind] ?? 0) + v;
  }
  const sum = Object.values(all).reduce((a, b) => a + b, 0) || 1;
  const share = Object.entries(all).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${Math.round((100 * v) / sum)}%`).join(", ");
  console.log(`| ${skill} | ${won.length} of ${own.length} | ${middle(own.map((n) => n.wave))} (${Math.min(...own.map((n) => n.wave))}) | ${won.length ? middle(won.map((n) => n.sleep)) : "-"} | ${(own.reduce((s, n) => s + n.dreams, 0) / own.length).toFixed(1)} | ${clock(middle(own.map((n) => n.tick)))} | ${share} | ${Object.entries(woke).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => `${k} ${(v / own.length).toFixed(1)}`).join(", ")} |`);
  if (process.env.LINES) for (const n of own) console.log(`    seed ${n.seed}: ${n.over} wave ${n.wave} sleep ${n.sleep} ${clock(n.tick)} dreams ${n.dreams} popped ${n.popped} coins ${Math.floor(n.coins)}`);
}
