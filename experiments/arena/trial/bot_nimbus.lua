-- Nimbus: plays the next half second forward for 13 ways to walk, and takes the driest one.
-- The lid opens only for a drop that no way avoids. Steam is kept for a dash at a helpless foe.
local LATE = 6 -- ticks before an answer starts

local function unit(x, y)
  local length = math.max(0.001, math.sqrt(x * x + y * y))
  return x / length, y / length, length
end

local function blocked(view, x, y)
  if math.abs(x) > 219 or math.abs(y) > 109 then return true end
  for _, w in ipairs(view.walls) do
    if x > w.left - 13 and x < w.right + 13 and y > w.top - 13 and y < w.bottom + 13 then return true end
  end
  return false
end

-- Walk one way for 32 ticks. Returns the damage, the end, and the first drop that hits and when.
local function forecast(view, drops, ram, dx, dy)
  local x, y, damage, first, when, gone = view.me.x, view.me.y, 0, nil, nil, {}
  for tick = 2, 32, 2 do
    local sx, sy = dx * 3, dy * 3
    if tick <= LATE then sx, sy = view.me.vx * 2, view.me.vy * 2 end
    if not blocked(view, x + sx, y) then x = x + sx end
    if not blocked(view, x, y + sy) then y = y + sy end
    for i, s in ipairs(drops) do
      local _, _, far = unit(s.x + s.vx * tick - x, s.y + s.vy * tick - y)
      if not gone[i] and far < 19 then
        gone[i], damage = true, damage + 3
        if not first then first, when = s, tick end
      end
    end
    if ram and not gone.ram and tick >= ram.from and tick <= ram.from + 14 then
      local way = (tick - ram.from) * 6
      local _, _, far = unit(view.foe.x + ram.x * way - x, view.foe.y + ram.y * way - y)
      if far < 29 then gone.ram, damage = true, damage + 12 end
    end
  end
  return damage, x, y, first, when
end

local function think(view)
  local me, foe, memory, cool = view.me, view.foe, view.memory, view.cool
  if memory.state ~= foe.state then memory.state, memory.since = foe.state, view.time end
  local age = (view.time - memory.since) * 60
  if not memory.side or math.random(9) == 1 then
    memory.side, memory.lead = math.random(2) * 2 - 3, 0.5 + math.random() * 0.6
  end
  local tx, ty, distance = unit(foe.x - me.x, foe.y - me.y)
  local sight = view.clear(foe.x, foe.y)
  local lid = foe.state == "shielding" and foe.aim_x * tx + foe.aim_y * ty < -0.4

  local drops, ram = {}, nil
  for _, s in ipairs(view.shots) do
    if #drops < 8 and view.clear(s.x, s.y, me.x, me.y) then drops[#drops + 1] = s end
  end
  if foe.state == "winding" then ram = { x = foe.aim_x, y = foe.aim_y, from = 14 - age } end
  if foe.state == "dashing" then ram = { x = foe.aim_x, y = foe.aim_y, from = 0 } end

  -- A dash reaches 104 pixels. Stay outside that, unless we want to ram.
  local want = lid and me.can_dash and 60 or 122
  local wx, wy = view.way(foe.x, foe.y)
  local best, mx, my, first, when
  for i = 0, 12 do
    local dx, dy = math.cos(i * math.pi / 6), math.sin(i * math.pi / 6)
    if i == 0 then dx, dy = 0, 0 end
    local damage, x, y, drop, at = forecast(view, drops, ram, dx, dy)
    local _, _, gap = unit(foe.x - x, foe.y - y)
    local burn = math.max(0, cool.left + 16 - x, x - cool.right + 16) + math.max(0, cool.top + 16 - y, y - cool.bottom + 16)
    local score = (dy * tx - dx * ty) * memory.side * 0.8 - damage * 2 - math.abs(gap - want) * 0.05 - burn * 0.25
    if not sight then score = score + (dx * wx + dy * wy) * 3 end
    if not best or score > best then best, mx, my, first, when = score, dx, dy, drop, at end
  end

  -- Aim where the foe will be when a drop from our next place arrives.
  local px, py, ax, ay = me.x + me.vx * LATE, me.y + me.vy * LATE, foe.x, foe.y
  for _ = 1, 3 do
    local _, _, far = unit(ax - px, ay - py)
    local ticks = foe.state == "dashing" and 0 or (LATE + far / 4.6) * memory.lead
    ax, ay = foe.x + foe.vx * ticks, foe.y + foe.vy * ticks
  end
  local answer = { aim = { ax, ay }, move = { mx, my } }

  local lands = age + LATE + 14 + math.max(0, distance - 26) / 6 -- how old the foe's state is when a dash arrives
  local helpless = foe.state == "stunned" and lands < 52 or foe.state == "tired" and lands < 34
  local gx, gy, far = unit(ax - px, ay - py)
  local sx, sy = 0, 0
  if first then sx, sy = unit(-first.vx, -first.vy) end
  if me.can_dash and sight and distance < 98 and (helpless or lid and distance < 80) then
    answer.move, answer.act = { tx, ty }, "dash"
  elseif first and when >= LATE and when <= 14 and not ram and me.steam > 8 and sx * me.aim_x + sy * me.aim_y > 0.25 then
    answer.aim, answer.act = { me.x + sx * 50, me.y + sy * 50 }, "shield" -- just in time, and never against a dash
  elseif not lid and (helpless or far < 80 or far < 175 and me.steam >= 43 or me.steam >= 88)
    and gx * me.aim_x + gy * me.aim_y > 0.97 and view.clear(px, py, ax, ay) then
    answer.act = "shoot"
  end
  return answer
end

return { name = "Nimbus", about = "Reads the weather and stays dry.", look = "drizzle", think = think }
