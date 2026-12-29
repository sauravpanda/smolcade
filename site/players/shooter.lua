-- Shoots at the nearest enemy that no wall hides, and walks away from the nearest one.
local player = entities.player

local function hidden(enemy)
  for step = 1, 20 do
    local x = player.x + 5 + (enemy.x - player.x) * step / 20
    local y = player.y + 5 + (enemy.y - player.y) * step / 20
    for name, wall in pairs(entities) do
      if name:find("^wall") and x > wall.x - 2 and x < wall.x + wall.w + 2 and y > wall.y - 2 and y < wall.y + wall.h + 2 then
        return true
      end
    end
  end
  return false
end

function play()
  if state.over then return "none", 60 end
  local target, best = nil, 1e9
  for name, e in pairs(entities) do
    if name:find("^enemy") then
      local distance = (e.x - player.x) ^ 2 + (e.y - player.y) ^ 2
      if hidden(e) then distance = distance + 1e5 end
      if distance < best then target, best = e, distance end
    end
  end
  if not target then return "none", 6 end
  local x = math.max(0, math.min(320, target.x + 5))
  local y = math.max(0, math.min(180, target.y + 5))
  local held = ("@%.0f,%.0f"):format(x, y)
  if best > 60 * 60 then
    -- Back to the middle, where it is easiest to get away.
    if player.x < 145 then held = held .. "+right" elseif player.x > 165 then held = held .. "+left" end
    if player.y < 75 then held = held .. "+down" elseif player.y > 95 then held = held .. "+up" end
    return held, 4
  end
  held = held .. (target.x > player.x and "+left" or "+right")
  return held .. (target.y > player.y and "+up" or "+down"), 4
end
