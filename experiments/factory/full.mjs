// Makes target/factory-full: Wickwork with the fullest map there can be, to measure its speed.
// Every tile of the land is a crossing with four goods, and all of them move on every tick.
//
//     node experiments/factory/full.mjs
//     target/release/smolcade sim target/factory-full --ticks 6000
//
// In a browser: /experiments/smolony/ticktime.html?game=/target/factory-full&ticks=4000
import { cpSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../..", import.meta.url)), out = `${root}target/factory-full`;
cpSync(`${root}games/factory`, out, { recursive: true });
writeFileSync(`${out}/tests.lua`, "");
writeFileSync(`${out}/main.lua`, readFileSync(`${out}/main.lua`, "utf8") + `
local play_on = update
Screen.words()
state.phase = "playing"
for tile = 1, R.COLUMNS * R.ROWS do
  if (tile - 1) % R.COLUMNS + 1 <= Works.SHORE then
    local function lane(dir)
      local items = {}
      for i = 1, 2 do
        state.last_item = state.last_item + 1
        items[i] = { id = state.last_item, kind = R.GOODS[state.last_item % 10 + 1], p = 0, from = Flow.back(dir) }
      end
      return { dir = dir, items = items }
    end
    state.things[tile] = { kind = "crossing", tile = tile, lanes = { lane(2), lane(1) } }
  end
end
-- Nothing leaves its tile, but each good goes from edge to edge.
function update()
  for _, thing in pairs(state.things) do
    if thing.lanes then
      for _, lane in ipairs(thing.lanes) do
        local p = state.tick * 2 % 30
        lane.items[1].p, lane.items[2].p = 32 + p, p
      end
    end
  end
  play_on()
end
`);
