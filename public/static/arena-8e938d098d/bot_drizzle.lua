-- Drizzle: stays far away, shoots ahead of the foe, and goes behind a wall to get its steam back.
local function think(view)
  local me, foe, memory = view.me, view.foe, view.memory
  local clear = view.clear(foe.x, foe.y)
  local x, y = foe.x - me.x, foe.y - me.y
  local far = math.sqrt(x * x + y * y)
  local ticks = far / 4.6
  -- Where the foe goes on average. One that jumps from side to side stays about where it is.
  memory.vx = (memory.vx or 0) * 0.8 + foe.vx * 0.2
  memory.vy = (memory.vy or 0) * 0.8 + foe.vy * 0.2
  local answer = { aim = { foe.x + memory.vx * ticks, foe.y + memory.vy * ticks } }

  if me.steam < 20 then memory.rest = true elseif me.steam > 60 then memory.rest = false end

  -- Looks at places in 8 directions and goes to the best one.
  local best, best_x, best_y = -1e9, 0, 0
  for i = 0, 7 do
    local a = i * math.pi / 4
    local px, py = me.x + math.cos(a) * 45, me.y + math.sin(a) * 45
    local cool = view.cool
    if px > cool.left + 15 and px < cool.right - 15 and py > cool.top + 15 and py < cool.bottom - 15 and view.clear(me.x, me.y, px, py) then
      local d = math.sqrt((foe.x - px) ^ 2 + (foe.y - py) ^ 2)
      local seen = view.clear(px, py, foe.x, foe.y)
      local good = -math.abs(d - 190) + math.random() * 25
      if memory.rest == seen then good = good - 70 end -- seen while resting, or hidden while not
      if good > best then best, best_x, best_y = good, px, py end
    end
  end
  if best > -1e9 then answer.move = { best_x - me.x, best_y - me.y } else answer.move = { view.way(0, 0) } end

  -- A drop that comes near: one step aside, and back to the plan.
  for _, d in ipairs(view.shots) do
    local dx, dy = me.x - d.x, me.y - d.y
    local along, beside = (dx * d.vx + dy * d.vy) / 4.6, (dy * d.vx - dx * d.vy) / 4.6
    if along > 0 and along < 80 and math.abs(beside) < 18 then
      local s = beside >= 0 and 1 or -1
      answer.move = { -d.vy * s, d.vx * s }
    end
  end

  if far < 60 and me.can_dash and foe.state ~= "stunned" and foe.state ~= "tired" then
    answer.act = "dash" -- away
  elseif clear and me.can_shoot then
    answer.act = "shoot"
  end
  return answer
end

return { name = "Drizzle", about = "Keeps its distance and shoots ahead of you.", think = think }
