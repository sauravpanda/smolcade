// Makes many undergrounds and walks each one from the winch to both doors and the last room, the way a
// pod can go: down and sideways through earth, up only through what is open. No crown drill, no hard
// knock. Prints how many cannot be finished, and how many finds are out of reach.
//
//     node experiments/underknock/lands.mjs [how many]
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url)), many = Number(process.argv[2] ?? 1000), folder = `target/underknock/lands${process.pid}`;
mkdirSync(root + folder, { recursive: true });
process.on("exit", () => rmSync(root + folder, { recursive: true, force: true }));
for (const name of ["land.lua", "rules.lua"]) cpSync(`${root}games/underknock/${name}`, `${root}${folder}/${name}`);
writeFileSync(`${root}${folder}/game.json`, '{ "name": "Lands", "size": [360, 480], "entities": {} }');
writeFileSync(`${root}${folder}/main.lua`, `
local Rules, Land = require("rules"), require("land")
local W, H = Rules.W, Rules.DEPTH
state.has = {}
state.bad, state.finds, state.missed, state.keeps = 0, 0, 0, 0
local function walk()
  local been, list = { [Rules.PAD] = true }, { Rules.PAD }
  while #list > 0 do
    local i = table.remove(list)
    local c, r = (i - 1) % W + 1, (i - 1) // W + 1
    for d = 1, 4 do
      local x, y = c + (d == 1 and 1 or d == 2 and -1 or 0), r + (d == 3 and 1 or d == 4 and -1 or 0)
      if x >= 1 and x <= W and y >= 1 and y <= H then
        local k, j = Land.kind(x, y), (y - 1) * W + x
        if not been[j] and (k == Rules.OPEN or d ~= 4 and (k == Rules.EARTH or k == Rules.EMBER)) then been[j] = true list[#list + 1] = j end
      end
    end
  end
  return been
end
function update()
  state.time = (state.time or 0) + 1
  Land.make(state.time * 7919 + 31)
  local good = true
  for n, door in ipairs(state.doors) do
    local been = walk()
    if not been[(door.row - 2) * W + door.c] then good = false end
    for r = door.row, door.row + 1 do for c = door.c - 1, door.c + 1 do Land.open(c, r) end end
  end
  local been = walk()
  if not been[(H - 3) * W + state.doors[2].c] then good = false end
  if not good then state.bad = state.bad + 1 emit("bad") end
  for r = 1, H do for c = 1, W do
    local f = Land.find(c, r)
    if f > 0 then
      state.finds = state.finds + 1
      if not been[(r - 1) * W + c] then state.missed = state.missed + 1 if f >= Rules.FIRST_KEEP then state.keeps = state.keeps + 1 emit("keep_missed") end end
    end
  end end
end
`);
const { state } = JSON.parse(execFileSync("target/release/smolcade", ["sim", folder, "--ticks", many, "--json"].map(String), { cwd: root, maxBuffer: 1 << 30 }));
console.log(`${state.time} undergrounds: ${state.bad} cannot be finished, ${state.keeps} keepsakes out of reach, ${(state.finds / state.time).toFixed(0)} finds in each, of which ${((state.missed / state.finds) * 100).toFixed(1)}% need the crown drill or the hard knock`);
process.exitCode = state.bad ? 1 : 0;
