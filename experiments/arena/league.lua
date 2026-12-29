-- Plays matches without the screen: with the game's own rules and bots, but as many as fit.
-- `skill` lists them, as in "simmer,earl,1,7;earl,simmer,1,7": left, right, arena, seed.
-- Prints one line for each match. tournament.mjs reads them.
local Rules = require("rules")
local Bots = require("bots")

local jobs = {}
for left, right, arena, seed in skill:gmatch("([%w_]+),([%w_]+),(%d+),(%d+)") do
  jobs[#jobs + 1] = { left, right, tonumber(arena), tonumber(seed) }
end
Bots.load()

local at, match = 1, nil

function play()
  -- Few enough ticks to stay far below the work that one call may take.
  for _ = 1, 240 do
    if not match then
      if not jobs[at] then
        print("done")
        return "none", 1000000
      end
      match = Rules.new(table.unpack(jobs[at]))
    end
    Rules.tick(match)
    local s = Rules.turn(match)
    if s then Bots.think(match, s) end
    if match.over then
      local a, b = match.sides[1], match.sides[2]
      local c, d = a.count, b.count
      print("match " .. table.concat({ at, match.winner, match.reason, match.time,
        string.format("%.17g", a.health), string.format("%.17g", b.health), a.lost_turns, b.lost_turns,
        c.shots, c.hits, c.blocks, c.dashes, c.rams, d.shots, d.hits, d.blocks, d.dashes, d.rams }, " "))
      match, at = nil, at + 1
    end
  end
  return "none", 1
end
