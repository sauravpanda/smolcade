-- The pod: flying, falling, digging, air and what is in the hold.
local Rules = require("rules")
local Land = require("land")
local Fx = require("fx")
local Pod = {}
local T, W = Rules.T, Rules.W
local HW, HH = 10, 12 -- half of its body
Pod.HW, Pod.HH = HW, HH

function Pod.home_x() return (Rules.PAD - 0.5) * T end

-- A fresh pod on the winch.
function Pod.new()
  state.pod = {
    x = Pod.home_x(), y = -HH + 0.0, vx = 0.0, vy = 0.0, face = 1, aim = "down", grounded = true, thrust = false,
    air = Rules.value("tank") + 0.0, breath = Rules.BREATH, hurt = 0, load = {}, flown = false, balloon = state.has.balloon > 0, wet = false, gassed = false,
    down = 0, -- how fast it fell, for the bump
  }
end

function Pod.weight() return #state.pod.load / 20 end
-- How fast it climbs with what it carries, in pixels a tick.
function Pod.climb() return Rules.value("rotor") * (1 - 0.42 * Pod.weight()) end
-- Seconds of air to fly straight home from here.
function Pod.home_air()
  local pod = state.pod
  if pod.y < 0 then return 0 end
  return pod.y / Pod.climb() / 60 * Pod.heat() + 1.5
end
-- The deepest halls use up air faster.
function Pod.heat()
  if Rules.layer(state.pod.y // T + 1) < 5 then return 1 end
  return state.has.cool > 0 and 1.1 or 1.7
end

function Pod.hurt(seconds, why)
  local pod = state.pod
  if pod.hurt > 0 or state.phase ~= "dig" then return false end
  pod.air = math.max(0, pod.air - seconds)
  pod.hurt = 50
  state.shake = math.max(state.shake, 9)
  Fx.pop(pod.x, pod.y - 20, "-" .. math.floor(seconds) .. " air", "#ff7a6b")
  emit("hurt_" .. why)
  return true
end

local function worth(id) return Rules.FINDS[id].worth end
-- The place of what is worth least in the hold. Keepsakes stay.
local function cheapest()
  local load, best = state.pod.load, nil
  for i, id in ipairs(load) do
    if id < Rules.FIRST_KEEP and (not best or worth(id) < worth(load[best])) then best = i end
  end
  return best
end

-- Takes a find, or swaps it for something worth less. Returns false if it stays outside.
function Pod.take(id, x, y)
  local pod = state.pod
  if #pod.load >= Rules.value("hold") then
    local i = cheapest()
    if not i or id < Rules.FIRST_KEEP and worth(pod.load[i]) >= worth(id) then
      if state.told_full ~= state.trip.number then
        state.told_full = state.trip.number
        Fx.say("The hold is full.")
      end
      return false
    end
    Land.drop(table.remove(pod.load, i), pod.x, pod.y - 6, pod.face * -1.2)
  end
  pod.load[#pod.load + 1] = id
  local find = Rules.FINDS[id]
  Fx.pop(x, y - 10, find.name .. "  " .. find.worth, id >= Rules.FIRST_KEEP and "#ffd84d" or "#fff3d6")
  Fx.spark(x, y, 6)
  if find.keep then Fx.say(find.keep, 300) end
  emit("find")
  return true
end

-- Button B: the balloon takes everything home once a trip. After that, or without it, the cheapest
-- find goes overboard, which makes the pod lighter.
function Pod.unload()
  local pod = state.pod
  if #pod.load == 0 then return end
  if pod.balloon then
    pod.balloon = false
    state.parcel = { x = pod.x, y = pod.y - 16, load = pod.load, time = 0 }
    pod.load = {}
    emit("balloon")
    return
  end
  local i = cheapest() or #pod.load
  Land.drop(table.remove(pod.load, i), pod.x, pod.y - 8, pod.face * -1.6)
  state.loose[#state.loose].wait = 90
  emit("drop")
end

-- ---- Moving. The body is a box. It goes first sideways, then up or down.

local function blocked(x, y)
  local c1, r1 = Land.cell(x - HW, y - HH)
  local c2, r2 = Land.cell(x + HW - 0.01, y + HH - 0.01)
  for r = r1, r2 do
    for c = c1, c2 do
      if Land.solid(c, r) then return true end
    end
  end
  return x < HW or x > W * T - HW
end

local function slide(pod, dx, dy)
  -- In small steps, so that nothing is jumped over and it stops right at the edge.
  local hit_x, hit_y = false, false
  local steps = math.max(1, math.ceil(math.max(math.abs(dx), math.abs(dy)) / 4))
  for _ = 1, steps do
    local x = pod.x + dx / steps
    if not hit_x and dx ~= 0 then
      if blocked(x, pod.y) then
        hit_x = true
        local c = Land.cell(x + (dx > 0 and HW or -HW), pod.y)
        local edge = dx > 0 and (c - 1) * T - HW or c * T + HW
        if not blocked(edge, pod.y) and math.abs(edge - pod.x) < 8 then pod.x = edge end
      else pod.x = x end
    end
    local y = pod.y + dy / steps
    if not hit_y and dy ~= 0 then
      if blocked(pod.x, y) then
        hit_y = true
        local _, r = Land.cell(pod.x, y + (dy > 0 and HH or -HH))
        local edge = dy > 0 and (r - 1) * T - HH or r * T + HH
        if not blocked(pod.x, edge) and math.abs(edge - pod.y) < 8 then pod.y = edge end
      else pod.y = y end
    end
  end
  return hit_x, hit_y
end

local function start_dig(pod, c, r, aim)
  if not Land.can_dig(c, r) then return false end
  local layer = Rules.LAYERS[Rules.layer(r)]
  local need = layer.hard / Rules.value("drill")
  if r <= 2 then need = need * 0.7 end
  if pod.wet then need = need * 1.35 end
  local x, y = (c - 0.5) * T, r * T - HH
  if aim == "up" then y = (r - 1) * T + HH + 2 end
  state.dig = { c = c, r = r, x0 = pod.x, y0 = pod.y, x = x, y = y, time = 0, need = math.max(4, math.ceil(need)), aim = aim }
  pod.aim, pod.vx, pod.vy = aim, 0.0, 0.0
  return true
end

-- The drill slips on a stone, or on a ceiling without the crown drill.
local function slip(pod, c, r, why)
  local k = Land.kind(c, r)
  if why == "stone" and k ~= Rules.STONE and k ~= Rules.LOOSE then return end
  if why == "ceiling" and k == Rules.OPEN then return end
  pod.slip = why
  if state.time % 9 == 0 then
    Fx.spark(pod.x + (c * T - T / 2 - pod.x) * 0.5, pod.y + (r * T - T / 2 - pod.y) * 0.5, 2)
    state.shake = math.max(state.shake, 1.5)
  end
end

local function finish_dig(pod, dig)
  local ember = Land.kind(dig.c, dig.r) == Rules.EMBER
  local find = Land.open(dig.c, dig.r)
  local x, y = (dig.c - 0.5) * T, (dig.r - 0.5) * T
  Fx.crumble(x, y, Rules.layer(dig.r), 7)
  state.noise = { x = x, y = y, reach = 9, time = 30 }
  state.cells = state.cells + 1
  emit("dig")
  if find > 0 and not Pod.take(find, x, y) then Land.drop(find, x, y, 0) end
  if ember then
    Fx.flame(x, y, 10)
    Pod.hurt(state.has.cool > 0 and 2 or 7, "ember")
  end
  state.dig = nil
  if dig.aim == "down" then pod.vy = 1.2 end
end

-- `mx`, `my` say where to go, each from -1 to 1.
function Pod.fly(mx, my)
  local pod = state.pod
  if pod.hurt > 0 then pod.hurt = pod.hurt - 1 end
  pod.thrust, pod.slip = false, nil
  local dig = state.dig
  if dig then
    -- Steering another way stops the drill and backs out, unless the cell is nearly done.
    local to = { down = { 0, 1 }, up = { 0, -1 }, left = { -1, 0 }, right = { 1, 0 } }
    local aim = to[dig.aim]
    if (mx ~= 0 or my ~= 0) and mx * aim[1] + my * aim[2] <= 0 and dig.time < dig.need * 0.75 then dig.back = true end
    dig.time = dig.time + (dig.back and -math.max(2, dig.need // 12) or 1)
    if dig.back and dig.time <= 0 then
      pod.x, pod.y, state.dig = dig.x0, dig.y0, nil
      return
    end
    local k = dig.time / dig.need
    pod.x, pod.y = dig.x0 + (dig.x - dig.x0) * k, dig.y0 + (dig.y - dig.y0) * k
    if dig.time % 3 == 0 then Fx.crumble((dig.c - 0.5) * T, (dig.r - 0.5) * T, Rules.layer(dig.r), 1) end
    state.shake = math.max(state.shake, 1)
    if dig.time >= dig.need then finish_dig(pod, dig) end
    return
  end

  local c, r = Land.cell(pod.x, pod.y)
  local wet = Land.water(c, r) >= 3
  if wet ~= pod.wet then
    pod.wet = wet
    pod.vy = pod.vy * 0.5
    Fx.splash(pod.x, pod.y, 8)
    emit("splash")
  end
  local slow = wet and 0.55 or 1

  if mx ~= 0 then pod.face = mx < 0 and -1 or 1 end
  local side = 3.0 * slow
  local want = mx * side
  local grip = mx ~= 0 and 0.3 or pod.grounded and 0.32 or 0.1
  pod.vx = pod.vx + math.max(-grip, math.min(grip, want - pod.vx))

  local top = Pod.climb() * slow
  if my < 0 then
    pod.thrust = true
    pod.aim = "up"
    pod.vy = math.max(-top, pod.vy - 0.34)
  else
    -- Holding down dives.
    local fall = (my > 0 and 6.4 or 4.4) * slow
    if pod.vy > fall then pod.vy = pod.vy - 0.3
    else pod.vy = math.min(fall, pod.vy + (my > 0 and 0.3 or 0.19) * (0.85 + 0.3 * Pod.weight())) end
  end
  if my > 0 then pod.aim = "down" elseif my == 0 and mx ~= 0 then pod.aim = mx > 0 and "right" or "left" end

  local fell = pod.vy
  local hit_x, hit_y = slide(pod, pod.vx, pod.vy)
  if pod.y < -34 and pod.vy < 0 then pod.vy = 0.0 end
  pod.grounded = hit_y and fell > 0
  if hit_y then
    if fell > 3.6 then
      state.shake = math.max(state.shake, fell * 0.9)
      Fx.dust(pod.x, pod.y + HH, 8)
      emit("land")
    end
    pod.vy = 0.0
  end
  if hit_x then pod.vx = 0.0 end

  -- Digging starts by leaning against the earth.
  c, r = Land.cell(pod.x, pod.y)
  if my > 0 and pod.grounded then
    if not start_dig(pod, c, r + 1, "down") then
      slip(pod, c, r + 1, "stone")
      -- It stands on an edge: slide towards the cell that it can fall into or dig.
      local want_x = (c - 0.5) * T
      if not Land.solid(c, r + 1) then pod.vx = math.max(-1.6, math.min(1.6, (want_x - pod.x) * 0.4)) end
    end
  elseif hit_x and mx ~= 0 and math.abs(pod.vy) < 2.2 and r >= 1 and not (my < 0 and not hit_y and pod.vy < -0.5) then
    if not start_dig(pod, c + (mx > 0 and 1 or -1), r, mx > 0 and "right" or "left") then slip(pod, c + (mx > 0 and 1 or -1), r, "stone") end
  elseif my < 0 and hit_y and state.has.crown > 0 and r > 1 then
    start_dig(pod, c, r - 1, "up")
  elseif my < 0 and hit_y and r > 1 and not Land.solid(c, r - 1) then
    -- The same edge, seen from below.
    pod.vx = math.max(-1.6, math.min(1.6, ((c - 0.5) * T - pod.x) * 0.4))
  elseif my < 0 and hit_y and r > 1 then
    -- A shaft one cell to the side: slide below it.
    local side = pod.x < (c - 0.5) * T and -1 or 1
    for _, d in ipairs({ side, -side }) do
      if mx == 0 and not Land.solid(c + d, r) and not Land.solid(c + d, r - 1) then
        pod.vx = d * 1.8
        return
      end
    end
    if mx == 0 then slip(pod, c, r - 1, "ceiling") end
  end
end

-- Uses up air. Returns true when the last breath is gone.
function Pod.breathe(shared)
  local pod = state.pod
  if pod.y < 0 and not state.dig then
    pod.air = Rules.value("tank") + 0.0
    return false
  end
  local c, r = Land.cell(pod.x, pod.y)
  pod.gassed = Land.gas(c, r) >= 2
  local use = Pod.heat() / 60
  if pod.wet then use = use * 1.4 end
  if shared then use = use * Rules.ECHO_AIR end
  if pod.gassed then use = use + 5 / 60 end
  pod.air = pod.air - use
  if pod.air > 0 then
    pod.breath = Rules.BREATH
    return false
  end
  pod.air = 0.0
  if pod.breath == Rules.BREATH then emit("breath") end
  pod.breath = pod.breath - (shared and 0.4 or 1)
  return pod.breath <= 0
end

return Pod
