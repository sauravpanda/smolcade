-- Earl: has an answer to everything. Rams lids and tired foes, dodges, and shields what it cannot dodge.
local SPEED = 4.6 -- of a drop

local function think(view)
  local me, foe, memory = view.me, view.foe, view.memory
  local dx, dy, far = view.way(foe.x, foe.y)
  local clear = view.clear(foe.x, foe.y)
  local away = math.sqrt((foe.x - me.x) ^ 2 + (foe.y - me.y) ^ 2)

  -- How the foe moves on average. One that jumps from side to side is hit in the middle.
  memory.vx = (memory.vx or 0) * 0.7 + foe.vx * 0.3
  memory.vy = (memory.vy or 0) * 0.7 + foe.vy * 0.3
  memory.way = memory.way or (math.random(2) == 1 and 1 or -1)
  if math.random(15) == 1 then memory.way = -memory.way end

  local ticks = away / SPEED
  local answer = { aim = { foe.x + memory.vx * ticks, foe.y + memory.vy * ticks } }

  -- Fresh steam is worth coming closer, an empty kettle is not.
  local wish = me.steam > 60 and 80 or 130
  if foe.state == "stunned" then wish = 40 end
  local closer = clear and math.max(-1, math.min(1, (away - wish) / 30)) or 1
  local side = clear and memory.way * 0.9 or 0
  local mx, my = dx * closer - dy * side, dy * closer + dx * side

  local danger
  for _, d in ipairs(view.shots) do
    local x, y = me.x - d.x, me.y - d.y
    local along = (x * d.vx + y * d.vy) / SPEED
    local beside = (y * d.vx - x * d.vy) / SPEED
    if along > -5 and along < 130 and math.abs(beside) < 19 then
      local s = beside >= 0 and 1 or -1
      -- Out of its way in time? We walk 1.5 a tick and need 19.
      local time, need = along / SPEED - 6, (19 - math.abs(beside)) / 1.5
      if time < need then danger = d end
      mx, my = -d.vy * s, d.vx * s
      break
    end
  end

  local cool = view.cool
  if me.x < cool.left + 30 or me.x > cool.right - 30 or me.y < cool.top + 30 or me.y > cool.bottom - 30 then
    local hx, hy = view.way(0, 0)
    mx, my = mx * 0.4 + hx, my * 0.4 + hy
  end

  local open = foe.state == "shielding" or foe.state == "tired" or foe.state == "stunned"
  if (foe.state == "winding" or foe.state == "dashing") and away < 130 then
    -- It points where it will go. Leave that line on the nearer side.
    local s = (me.x - foe.x) * -foe.aim_y + (me.y - foe.y) * foe.aim_x >= 0 and 1 or -1
    mx, my = -foe.aim_y * s, foe.aim_x * s
    if clear and me.can_shoot then answer.act = "shoot" end
  elseif me.can_dash and clear and away < 88 and open then
    local t = away / 7
    mx, my = foe.x + foe.vx * t - me.x, foe.y + foe.vy * t - me.y
    answer.act = "dash"
  elseif danger and me.steam > 8 then
    answer.act = "shield"
    answer.aim = { danger.x, danger.y }
  elseif clear and me.can_shoot and foe.state ~= "shielding" and (me.steam > 45 or away < 120) then
    answer.act = "shoot"
  end
  answer.move = { mx, my }
  return answer
end

return { name = "Earl", about = "Has an answer to everything. Mostly.", think = think }
