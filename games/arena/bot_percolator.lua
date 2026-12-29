-- Percolator: never stands still. Circles around the foe, steps out of the way of drops and dashes.
local function think(view)
  local me, foe, memory = view.me, view.foe, view.memory
  local dx, dy, far = view.way(foe.x, foe.y)
  local clear = view.clear(foe.x, foe.y)
  memory.way = memory.way or (math.random(2) == 1 and 1 or -1)
  if math.random(18) == 1 then memory.way = -memory.way end

  local ticks = far / 4.6
  local answer = { aim = { foe.x + foe.vx * ticks * 0.5, foe.y + foe.vy * ticks * 0.5 } }

  -- Around the foe, and a little closer or further away.
  local closer = clear and math.max(-1, math.min(1, (far - 105) / 40)) or 1
  local side = clear and memory.way or 0
  local mx, my = dx * closer - dy * side, dy * closer + dx * side

  for _, d in ipairs(view.shots) do
    local x, y = me.x - d.x, me.y - d.y
    local along = (x * d.vx + y * d.vy) / 4.6
    local beside = (y * d.vx - x * d.vy) / 4.6 -- above 0: we are on the right of its path
    if along > 0 and along < 120 and math.abs(beside) < 20 then
      local s = beside >= 0 and 1 or -1
      mx, my = -d.vy * s, d.vx * s
      break
    end
  end
  -- A foe that winds up points where it will go. Leave that line on the nearer side.
  if (foe.state == "winding" or foe.state == "dashing") and far < 130 then
    local s = (me.x - foe.x) * -foe.aim_y + (me.y - foe.y) * foe.aim_x >= 0 and 1 or -1
    mx, my = -foe.aim_y * s, foe.aim_x * s
  end

  -- Not into the hot edge.
  local cool = view.cool
  if me.x < cool.left + 30 or me.x > cool.right - 30 or me.y < cool.top + 30 or me.y > cool.bottom - 30 then
    local hx, hy = view.way(0, 0)
    mx, my = mx * 0.4 + hx, my * 0.4 + hy
  end
  answer.move = { mx, my }
  if clear and me.can_shoot then answer.act = "shoot" end
  return answer
end

return { name = "Percolator", about = "Never stands still, and is hard to hit.", think = think }
