-- Whistler: runs up and rams, again and again. Shoots only while it has steam to spare.
local function think(view)
  local me, foe, memory = view.me, view.foe, view.memory
  local dx, dy, far = view.way(foe.x, foe.y)
  local clear = view.clear(foe.x, foe.y)
  local answer = { aim = { foe.x, foe.y }, move = { dx, dy } }

  -- A dash goes 78 pixels, and touching is at 26. Aim where the foe will be when we get there.
  local reach = foe.state == "ready" and 60 or 90
  if me.can_dash and clear and far < reach then
    local ticks = 14 + far / 7
    answer.move = { foe.x + foe.vx * ticks - me.x, foe.y + foe.vy * ticks - me.y }
    answer.act = "dash"
  elseif not me.can_dash and far < 110 and me.steam < 34 then
    -- No steam: circle at a distance until there is.
    memory.way = memory.way or (math.random(2) == 1 and 1 or -1)
    if math.random(12) == 1 then memory.way = -memory.way end
    answer.move = { -dy * memory.way - dx * 0.6, dx * memory.way - dy * 0.6 }
  elseif clear and me.can_shoot and me.steam > 62 then
    answer.act = "shoot"
  end
  return answer
end

return { name = "Whistler", about = "Runs up at full steam and rams.", think = think }
