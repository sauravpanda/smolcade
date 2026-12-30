-- What moves by itself below: falling stones, water, bad air, worms and vents.
local Rules = require("rules")
local Land = require("land")
local Pod = require("pod")
local Fx = require("fx")
local Dangers = {}
local T, W = Rules.T, Rules.W
local OPEN = Rules.OPEN

local function near_pod(x, y, dx, dy)
  local pod = state.pod
  return math.abs(pod.x - x) < Pod.HW + dx and math.abs(pod.y - y) < Pod.HH + dy
end

local function stones()
  for i = #state.falling, 1, -1 do
    local s = state.falling[i]
    if s.time > 0 then s.time = s.time - 1
    else
      s.vy = math.min(6, s.vy + 0.22)
      s.y = s.y + s.vy
      local c, r = Land.cell(s.x, s.y + 13)
      local hit = near_pod(s.x, s.y, 12, 12) and Pod.hurt(9, "stone")
      if hit or Land.solid(c, r) then
        Fx.crumble(s.x, s.y + 6, Rules.layer(math.max(1, r)), 12)
        Fx.dust(s.x, s.y + 10, 6)
        local far = math.abs(s.x - state.pod.x) + math.abs(s.y - state.pod.y)
        state.shake = math.max(state.shake, far < 260 and 6 or 0)
        emit("shatter")
        table.remove(state.falling, i)
      end
    end
  end
end

-- Is there room next to a cell full of bad air? If not, it is still shut in.
local function airy(c, r)
  for d = 1, 4 do
    local x, y = c + (d == 1 and 1 or d == 2 and -1 or 0), r + (d == 3 and 1 or d == 4 and -1 or 0)
    if Land.kind(x, y) == OPEN and Land.gas(x, y) < 8 then return true end
  end
  return false
end

-- Water runs down and sideways, bad air up and sideways, ten times a second and only around the pod.
-- `ahead` is 1 for down and -1 for up. Rows without any are skipped, which is nearly all of them.
local function flow(rows, top, bottom, ahead, thins)
  local cells, changed = {}, {}
  local function row(r)
    if not cells[r] then cells[r] = { string.byte(rows[r], 1, W) } end
    return cells[r]
  end
  for k = 0, bottom - top do
    local r = ahead == 1 and bottom - k or top + k
    if cells[r] or rows[r] ~= Land.NONE then
      local here, kinds = row(r), state.kind[r]
      local to = r + ahead
      local next_row = to >= 1 and to <= Rules.DEPTH and row(to)
      for q = 1, W do
        local c = (state.time // 6 + r) % 2 == 0 and q or W + 1 - q
        local n = here[c] - 48
        if n > 0 then
          if next_row and next_row[c] < 56 and Land.kind(c, to) == OPEN then
            local m = math.min(n, 56 - next_row[c])
            next_row[c], n = next_row[c] + m, n - m
            changed[r], changed[to] = true, true
          end
          for side = -1, 1, 2 do
            local x = c + side
            if n > 1 and x >= 1 and x <= W and here[x] - 48 < n - 1 and string.byte(kinds, x) == 48 then
              local m = (n - here[x] + 48) // 2
              here[x], n = here[x] + m, n - m
              changed[r] = true
            end
          end
          if thins and n > 0 and (n < 8 or airy(c, r)) then
            n = n - 1
            changed[r] = true
          end
          here[c] = n + 48
        end
      end
    end
  end
  for r in pairs(changed) do rows[r] = string.char(table.unpack(cells[r])) end
end

local function fluids()
  if state.time % 6 ~= 0 then return end
  local _, r = Land.cell(state.pod.x, state.pod.y)
  local top, bottom = math.max(1, r - 14), math.min(Rules.DEPTH, r + 14)
  if bottom >= Rules.LAYERS[3].top then flow(state.water, math.max(top, Rules.LAYERS[3].top), bottom, 1) end
  -- Bad air that got out thins.
  if top <= 70 and bottom >= 26 then flow(state.gas, top, math.min(70, bottom), -1, state.time % 48 == 0) end
end

local function loose_finds()
  local list, pod = state.loose, state.pod
  for i = #list, 1, -1 do
    local l = list[i]
    if math.abs(l.y - pod.y) < 420 then
      if l.wait and l.wait > 0 then l.wait = l.wait - 1 end
      local c, r = Land.cell(l.x, l.y + 6)
      if not Land.solid(c, r) then
        l.vy = math.min(3.5, l.vy + 0.16)
        l.y = l.y + l.vy
        if l.vx and l.vx ~= 0 then
          local x = l.x + l.vx
          if not Land.solid(Land.cell(x + (l.vx > 0 and 7 or -7), l.y)) then l.x = x end
          l.vx = math.abs(l.vx) > 0.1 and l.vx * 0.95 or 0
        end
      elseif l.vy ~= 0 then
        l.y, l.vy = (r - 1) * T - 6, 0
      end
      if state.phase == "dig" and (l.wait or 0) <= 0 and near_pod(l.x, l.y, 9, 9) then
        if Pod.take(l.find, l.x, l.y) then table.remove(list, i) else l.wait = 60 end
      end
    end
  end
end

-- ---- Worms. They are blind. They go where they last heard something, and dig on the way.

local function worms()
  local pod, noise = state.pod, state.noise
  local top, bottom = Rules.LAYERS[4].top * T, Rules.LAYERS[4].bottom * T - 30
  if pod.y < top - 400 or pod.y > bottom + 400 then return end
  for _, w in ipairs(state.worms) do
    w.time, w.shy = w.time + 1, math.max(0, w.shy - 1)
    if noise and noise.time > 0 and w.shy == 0 then
      local far = math.max(math.abs(noise.x - w.x), math.abs(noise.y - w.y))
      if far < noise.reach * T then
        if w.mode ~= "hunt" then emit("heard") end
        w.mode, w.tx, w.ty, w.time = "hunt", noise.x, noise.y, 0
      end
    end
    local dx, dy = w.tx - w.x, w.ty - w.y
    local far = math.sqrt(dx * dx + dy * dy)
    if far < 14 or w.time > 600 then
      w.mode, w.time = "roam", 0
      w.tx = math.max(40, math.min(W * T - 40, w.x + math.random(-200, 200)))
      w.ty = math.max(top + 30, math.min(bottom - 30, w.y + math.random(-120, 120)))
    else
      -- It turns slowly, which is how to get away from it.
      local speed = w.mode == "hunt" and 1.9 or 0.8
      w.vx = (w.vx or 0) + ((dx / far) * speed - (w.vx or 0)) * 0.06
      w.vy = (w.vy or 0) + ((dy / far) * speed - (w.vy or 0)) * 0.06
      w.x, w.y = w.x + w.vx, math.max(top, math.min(bottom, w.y + w.vy))
    end
    if w.time % 5 == 0 then
      table.insert(w.trail, 1, { x = w.x, y = w.y })
      if #w.trail > 16 then table.remove(w.trail) end
    end
    if w.mode == "hunt" then
      local c, r = Land.cell(w.x, w.y)
      if Land.can_dig(c, r) then
        local find = Land.open(c, r)
        Fx.crumble(w.x, w.y, 4, 5)
        if find > 0 then Land.drop(find, (c - 0.5) * T, (r - 0.5) * T, 0) end
      end
    end
    if w.shy == 0 and near_pod(w.x, w.y, 9, 9) and Pod.hurt(16, "worm") then
      -- It swallows one find and is content for a while.
      if #pod.load > 0 then table.remove(pod.load, math.random(#pod.load)) end
      w.shy, w.mode, w.time = 420, "roam", 0
      w.tx = pod.x < W * T / 2 and W * T - 60 or 60
      w.ty = w.y
    end
  end
  if noise and noise.time > 0 then noise.time = noise.time - 1 end
end

-- ---- Vents breathe all together: 150 ticks of rest, 50 of glowing, 70 of fire.

Dangers.REST, Dangers.WARN, Dangers.FIRE = 150, 50, 70
function Dangers.vent(v) -- "rest", "warn" or "fire", and for how long
  local t = (state.time + v.time) % 270
  if t < 150 then return "rest", t elseif t < 200 then return "warn", t - 150 end
  return "fire", t - 200
end
-- How many cells high its fire is.
function Dangers.flame(v)
  local n = 0
  while n < 5 and Land.kind(v.c, v.r - n - 1) == OPEN do n = n + 1 end
  return n
end
local function vents()
  if state.pod.y < Rules.LAYERS[5].top * T - 300 then return end
  for _, v in ipairs(state.vents) do
    if math.abs(v.r * T - state.pod.y) < 330 and Dangers.vent(v) == "fire" then
      local x, high = (v.c - 0.5) * T, Dangers.flame(v) * T
      if state.time % 4 == 0 then Fx.flame(x, (v.r - 1) * T - state.time * 7 % math.max(1, high), 1) end
      if near_pod(x, (v.r - 1) * T - high / 2, 8, high / 2) then Pod.hurt(state.has.cool > 0 and 4 or 12, "fire") end
    end
  end
end

function Dangers.tick()
  stones()
  fluids()
  loose_finds()
  worms()
  vents()
end

return Dangers
