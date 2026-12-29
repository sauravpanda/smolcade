-- Mows the rows from left to right and back, and stops before the last ones.
local mower = entities.mower
local corners = { { 28, 60 }, { 284, 60 }, { 284, 92 }, { 28, 92 }, { 28, 124 }, { 220, 124 }, { 220, 40 }, { 60, 40 } }
local next_corner = 1

function play()
  local corner = corners[next_corner]
  if not corner then return "none", 60 end
  local dx, dy = corner[1] - mower.x, corner[2] - mower.y
  if dx == 0 and dy == 0 then
    next_corner = next_corner + 1
    return "none", 1
  end
  if dy ~= 0 then return dy > 0 and "down" or "up", 1 end
  return dx > 0 and "right" or "left", 1
end
