// How much is each toy worth? The same maze, plus the same number of buttons spent on one path of one
// toy. For each kind of late wave it looks for how much life the noises may have before 10 sleep are lost.
// Also shows what pairs are worth together.
//
//     node experiments/snooze/bench.mjs            # each path alone
//     node experiments/snooze/bench.mjs maze       # the same buttons with and without walls for a maze
//     node experiments/snooze/bench.mjs pairs      # two paths, half of the buttons each, side by side, next to each of them alone
import { execFile } from "node:child_process";
import { cpSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const root = fileURLToPath(new URL("../..", import.meta.url)), run = promisify(execFile);
const KINDS = ["jar", "sock", "globe", "jack", "fan", "box"], singles = [[], ...KINDS.flatMap((k) => [[k, 1], [k, 2]])].map((p) => (p.length ? [p] : []));
const pairs = [["sock", 1, "globe", 1], ["sock", 2, "globe", 2], ["jack", 1, "globe", 2], ["jack", 2, "box", 1], ["sock", 1, "box", 1], ["jack", 1, "fan", 1], ["jack", 1, "fan", 2], ["sock", 2, "fan", 2]].map(([a, p, b, q]) => [[a, p], [b, q]]);
// About 3,700 buttons: ten strong toys behind four walls of jars, or thirteen beside a straight way.
const STRONG = ["sock 1", "globe 1", "jack 1", "box 1", "sock 2", "jack 2", "jar 2", "sock 1", "jack 1", "fan 1"], MORE = ["jar 1", "jar 2", "jar 2"];
const mazes = [
  { name: "a maze of four walls", walls: [[9, 10], [7, 1], [5, 10], [3, 1]], toys: STRONG, at: [[5, 7], [6, 7], [4, 7], [5, 9], [4, 9], [6, 9], [5, 5], [6, 5], [4, 5], [7, 7]] },
  { name: "two walls", walls: [[9, 10], [6, 1]], toys: [...STRONG, "jar 2"], at: [[5, 9], [6, 9], [4, 9], [5, 6], [4, 6], [6, 6], [7, 9], [7, 6], [3, 6], [3, 9], [8, 6]] },
  { name: "a straight way", walls: [], toys: [...STRONG, ...MORE], at: [[4, 7], [6, 7], [4, 8], [6, 8], [4, 6], [6, 6], [4, 9], [6, 9], [4, 5], [6, 5], [4, 4], [6, 4], [4, 10]] },
];
const half = process.argv.includes("pairs"), alone = [["jar", 1], ["sock", 1], ["sock", 2], ["jack", 1], ["jack", 2]].map((p) => [p]);
const inMaze = process.argv.includes("maze");
const spends = inMaze ? mazes : half ? [...alone, ...pairs] : singles, BUTTONS = half ? 1600 : 1000;

const lua = (spend) => `
local R = require("rules")
local Play, Field = snooze.play, snooze.field
local SPEND = { ${inMaze ? "" : spend.map(([k, p]) => `{ "${k}", ${p} }`).join(", ")} }
local function lay_out()
  Play.start(1)
  local now = state.now
  local function set(column, row, kind, path, level)
    now.toys[Field.tile(column, row)] = { kind = kind, tile = Field.tile(column, row), path = path, level = level, paid = 0, ready = 0, busy = 0, off = 0 }
  end
  for _, wall in ipairs({ ${(inMaze ? spend.walls : [[9, 10], [7, 1], [5, 10], [3, 1]]).map((wall) => `{ ${wall} }`).join(", ")} }) do
    for column = 1, 10 do if column ~= wall[2] then set(column, wall[1], "jar", 1, 1) end end
  end
  ${inMaze ? spend.toys.map((toy, i) => `set(${spend.at[i]}, "${toy.split(" ")[0]}", ${toy.split(" ")[1]}, 3)`).join(" ") : ""}
  ${inMaze ? "--" : ""} set(3, 9, "jack", 1, 2) set(8, 7, "jack", 1, 2) set(3, 5, "sock", 1, 2) set(8, 5, "sock", 1, 2) set(8, 9, "globe", 1, 1) set(3, 7, "box", 1, 1)
  local places, at = ${half ? "{ { 4, 7 }, { 6, 7 }, { 5, 7 }, { 7, 7 }, { 4, 5 }, { 6, 5 }, { 5, 5 }, { 7, 5 }, { 5, 9 }, { 6, 9 }, { 4, 9 }, { 7, 9 } }, 1" : ""}
  ${half ? "--" : ""} { { 5, 7 }, { 6, 5 }, { 5, 9 }, { 5, 5 }, { 6, 7 }, { 6, 9 }, { 4, 7 }, { 7, 5 }, { 4, 9 }, { 4, 5 }, { 7, 7 }, { 7, 9 }, { 2, 7 }, { 2, 5 } }, 1
  for _, spend in ipairs(SPEND) do
    local toy = R.TOY[spend[1]]
    local left = ${BUTTONS} // #SPEND
    local whole = toy.cost + toy.paths[spend[2]][1].cost + toy.paths[spend[2]][2].cost
    while places[at] do
      local level = left >= whole and 3 or left >= whole - toy.paths[spend[2]][2].cost and 2 or 0
      if level == 0 then break end
      left = left - (level == 3 and whole or whole - toy.paths[spend[2]][2].cost)
      set(places[at][1], places[at][2], spend[1], spend[2], level)
      at = at + 1
    end
  end
  Play.find_ways()
end
local hp = R.hp
local function lost(number, times)
  R.hp = function(wave) return hp(wave) * times end
  lay_out()
  for i in ipairs(state.plan) do state.plan[i] = number == 5 and { set = "boss", number = 20, seed = 7 } or { set = "late", number = number, seed = 7 } end
  local now = state.now
  now.started, now.wave, now.sleep = true, 15, 1000
  Play.next_wave()
  now.wait = 1e9
  state.speed = 12
  while #now.queue > 0 or #now.noises > 0 do
    step(1)
    now.wait = 1e9
    if now.tick > 9000 then return false end -- held for longer than any wave
    if now.sleep < 990 then return true end
  end
  return false
end
test("bench", function()
  local product, all = 1, {}
  for number = 1, ${inMaze ? 5 : 4} do
    local low, high = ${inMaze ? "0.5, 40" : "0.4, 8"}
    for _ = 1, ${inMaze ? 6 : 4} do
      local middle = (low * high) ^ 0.5
      if lost(number, middle) then high = middle else low = middle end
    end
    all[number], product = string.format("%.2f", low), product * low
  end
  error("RESULT " .. string.format("%.2f", product ^ (1 / #all)) .. " " .. table.concat(all, " "))
end)
`;
const results = [];
let next = 0;
await Promise.all(Array.from({ length: 3 }, async () => {
  while (next < spends.length) {
    const i = next++, bare = `${root}target/snooze-bench-${process.pid}-${i}`;
    cpSync(`${root}games/snooze`, bare, { recursive: true, filter: (path) => !path.endsWith(".png") });
    writeFileSync(`${bare}/looks.lua`, "local L = {}\nfor _, name in ipairs({ 'show', 'new_bed', 'clear', 'draw' }) do L[name] = function() end end\nreturn L\n");
    writeFileSync(`${bare}/screen.lua`, "return { draw = function() end }\n");
    writeFileSync(`${bare}/tests.lua`, lua(spends[i]));
    const out = await run(`${root}target/release/smolcade`, ["test", bare], { maxBuffer: 1 << 26 }).catch((error) => ({ stdout: error.stdout + error.stderr }));
    rmSync(bare, { recursive: true, force: true });
    results[i] = out.stdout.match(/RESULT (.*)/)?.[1] ?? out.stdout.slice(0, 500);
  }
}));
const base = Number(results[0].split(" ")[0]);
console.log(`| Bought | Life it holds | Against ringers, flocks, bins, a crowd${inMaze ? ", the big alarm" : ""} |\n|---|---|---|`);
spends.forEach((spend, i) => { const [all, ...each] = results[i].split(" "); console.log(`| ${inMaze ? spend.name : spend.map(([k, p]) => `${k} ${p}`).join(" + ") || "nothing"} | ${all}${half ? "" : ` (${Math.round((all / base - 1) * 100)}% more)`} | ${each.join(", ")} |`); });
