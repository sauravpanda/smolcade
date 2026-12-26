-- One game in four files: main.lua, walk.lua, trail.lua and shared.lua.
local shared = require("shared")
local walk = require("walk")
local trail = require("trail")

function update()
  shared.ticks = shared.ticks + 1
  walk.update()
  trail.update()
  state.ticks = shared.ticks
end
