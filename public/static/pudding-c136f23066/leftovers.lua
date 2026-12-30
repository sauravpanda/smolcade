-- Earlier throws. Each is the path that it flew, point by point, so it flies just the same again.
-- `state` keeps a path as one text, because thousands of numbers would make it slow to look at.
local Rules = require("rules")
local Leftovers = {}
local STEP = Rules.STEP

-- The same paths as lists of numbers. They follow from the texts.
local read = {}
local function points(text)
  if not read[text] then
    local xs, ys = {}, {}
    for x, y in text:gmatch("(%-?%d+),(%-?%d+);") do xs[#xs + 1], ys[#ys + 1] = tonumber(x) / 10, tonumber(y) / 10 end
    read[text] = { x = xs, y = ys }
  end
  return read[text]
end

local path = {}   -- of this throw, so far

function Leftovers.start()
  path = {}
  state.ghosts = {}
  local n = #state.paths
  for i = 1, math.min(1 + state.has.fridge, n) do
    -- The newest is the last of them, just ahead of you.
    state.ghosts[i] = { path = n + 1 - i, lead = 10 + i * Rules.LEAD, x = 0, y = 0, vx = 0, vy = 0 }
  end
end

function Leftovers.record(p)
  if state.time % STEP == 0 then
    path[#path + 1] = ("%d,%d;"):format(math.floor(p.x * 10 + 0.5), math.floor(p.y * 10 + 0.5))
  end
end

function Leftovers.keep()
  local paths = state.paths
  if #path < 2 then return end
  paths[#paths + 1] = table.concat(path)
  if #paths > Rules.KEEP then read[table.remove(paths, 1)] = nil end
end

-- Where a leftover is, and whether it lies still.
function Leftovers.place(ghost, time)
  local way = points(state.paths[ghost.path])
  local at = math.max(0, (time + ghost.lead) / STEP - 1)   -- the first point is from tick STEP
  local i, n = math.floor(at), #way.x
  if i >= n - 1 then return way.x[n], way.y[n], true end
  local t = at - i
  return way.x[i + 1] + (way.x[i + 2] - way.x[i + 1]) * t, way.y[i + 1] + (way.y[i + 2] - way.y[i + 1]) * t, false
end

function Leftovers.fly()
  for _, ghost in ipairs(state.ghosts) do
    local x, y, rests = Leftovers.place(ghost, state.time)
    ghost.vx, ghost.vy, ghost.rests = x - ghost.x, y - ghost.y, rests
    ghost.x, ghost.y = x, y
  end
end

return Leftovers
