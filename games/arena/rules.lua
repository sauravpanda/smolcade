-- A match: two kettles, their drops and the hot edge. No pictures and no entities here.
--
-- Each side keeps its places in coordinates of its own, as if it had started on the left. The
-- other kettle is at minus x, minus y. Both sides go through the same steps from the same
-- moment, so swapping them gives the same match, half a turn round.
local Maps = require("maps")
local Rules = {}

local HALF_W, HALF_H, RADIUS, SHOT = Maps.HALF_W, Maps.HALF_H, Maps.RADIUS, Maps.SHOT
local sqrt, abs, max, min, floor = math.sqrt, math.abs, math.max, math.min, math.floor

-- Times are in ticks, 60 a second. Distances are in pixels.
local R = {
  health = 120, steam = 100, refill = 0.15,
  speed = 1.5, turn = 0.09,                                         -- a tick, turn in radians
  spout = 18, shot_speed = 4.6, shot_cost = 13, shot_damage = 3, reload = 30,
  shield_cost = 0.42, shield_speed = 0.5, shield_gain = 5,          -- the gain is for each stopped drop
  dash_cost = 30, dash_wind = 14, dash_speed = 6, dash_ticks = 13, tired = 24, tired_speed = 0.35,
  ram_damage = 12, crack_damage = 8, stun = 48,
  turn_every = 6,
  hot_from = 55 * 60, hot_until = 82 * 60, cool_w = 44, cool_h = 40, burn = 0.15,
  length = 90 * 60,
}
Rules.R = R
local WIDE = 0.5 -- the lid covers this much: the cosine of 60 degrees
local TURN_COS, TURN_SIN = math.cos(R.turn), math.sin(R.turn)

---- Random numbers of our own, so that a match depends on its seed only

local function dice(...)
  local s = 7
  for _, v in ipairs({ ... }) do
    if type(v) == "string" then for i = 1, #v do s = (s * 131 + string.byte(v, i)) & 0xffffffffffff end
    else s = (s * 1000003 + v) & 0xffffffffffff end
  end
  local d = { s ~ 0x5deece66d }
  for _ = 1, 4 do Rules.random(d) end
  return d
end

-- From 0 to below 1.
function Rules.random(d)
  d[1] = (d[1] * 0x5deece66d + 11) & 0xffffffffffff
  return (d[1] >> 17) / 2147483648
end

---- A new match

local function side(bot, x, y)
  return {
    bot = bot, x = x, y = y, vx = 0.0, vy = 0.0, aim_x = 1.0, aim_y = 0.0,
    health = R.health + 0.0, steam = R.steam + 0.0,
    reload = 0, wind = 0, dash = 0, dash_x = 0.0, dash_y = 0.0, tired = 0, stun = 0, shield = false,
    shots = {}, plan = {}, lost_turns = 0,
    count = { shots = 0, hits = 0, blocks = 0, dashes = 0, rams = 0 },
  }
end

-- `left` and `right` are bots, or "you" for a person. `arena` counts from 1.
function Rules.new(left, right, arena, seed)
  local match = { arena = arena, seed = seed, time = 0, events = {}, sides = {} }
  for s, bot in ipairs({ left, right }) do
    -- All luck belongs to the bot, not to the side. Only a bot against itself has two.
    local own = left == right and dice(seed, bot, s) or dice(seed, bot)
    match.sides[s] = side(bot, -190.0, floor((Rules.random(own) * 2 - 1) * 95) + 0.0)
    match.sides[s].dice = own
  end
  Rules.see(match)
  return match
end

function Rules.note(match, what, s) match.events[#match.events + 1] = { what, s } end

-- How far the cool part reaches from the middle.
function Rules.cool(match)
  local t = max(0, min(1, (match.time - R.hot_from) / (R.hot_until - R.hot_from)))
  return HALF_W + (R.cool_w - HALF_W) * t, HALF_H + (R.cool_h - HALF_H) * t
end

---- What a bot sees

local function numbers(name, ...)
  for i = 1, 4 do
    if type((select(i, ...))) ~= "number" then error("view." .. name .. " needs numbers, got " .. type((select(i, ...))), 3) end
  end
end

local function box(left, top, right, bottom) return { left = left, top = top, right = right, bottom = bottom } end

local function state_of(k)
  return k.stun > 0 and "stunned" or k.dash > 0 and "dashing" or k.wind > 0 and "winding" or k.tired > 0 and "tired" or k.shield and "shielding" or "ready"
end

local function idle(k) return k.stun == 0 and k.wind == 0 and k.dash == 0 and k.tired == 0 end

-- Adding 0.0 turns -0.0 into 0.0, so that both sides see the same numbers.
local function view(match, s)
  local me, foe = match.sides[s], match.sides[3 - s]
  local map = Maps.list[match.arena]
  local walls, shots = {}, {}
  for i, w in ipairs(map.walls) do walls[i] = box(w.left, w.top, w.right, w.bottom) end
  for i, d in ipairs(foe.shots) do shots[i] = { x = -d.x + 0.0, y = -d.y + 0.0, vx = -d.vx + 0.0, vy = -d.vy + 0.0 } end
  local w, h = Rules.cool(match)
  local mx, my = me.x + 0.0, me.y + 0.0
  return {
    time = match.time / 60, time_left = (R.length - match.time) / 60,
    me = {
      x = mx, y = my, vx = me.vx + 0.0, vy = me.vy + 0.0, aim_x = me.aim_x + 0.0, aim_y = me.aim_y + 0.0,
      health = me.health, steam = me.steam, state = state_of(me),
      can_shoot = idle(me) and me.reload <= R.turn_every and me.steam >= R.shot_cost,
      can_dash = idle(me) and me.steam >= R.dash_cost,
    },
    foe = {
      x = -foe.x + 0.0, y = -foe.y + 0.0, vx = -foe.vx + 0.0, vy = -foe.vy + 0.0, aim_x = -foe.aim_x + 0.0, aim_y = -foe.aim_y + 0.0,
      health = foe.health, state = state_of(foe),
    },
    shots = shots, walls = walls, cool = box(-w, -h, w, h),
    clear = function(x1, y1, x2, y2)
      if x2 == nil then x1, y1, x2, y2 = mx, my, x1, y1 end
      numbers("clear", x1, y1, x2, y2)
      return Maps.clear(map, x1, y1, x2, y2)
    end,
    way = function(x, y)
      numbers("way", x, y, 0, 0)
      return Maps.way(map, mx, my, max(RADIUS - HALF_W, min(HALF_W - RADIUS, x)), max(RADIUS - HALF_H, min(HALF_H - RADIUS, y)))
    end,
  }
end

-- Takes the picture that both bots get. They answer in the ticks after it, one in each.
-- A person has no view. It is kept apart from `state`, which cannot hold functions.
local views = {}
function Rules.see(match)
  for s = 1, 2 do
    local own = match.sides[s]
    own.asked = own.bot ~= "you"
    views[s] = own.asked and { match, view(match, s) } or nil
  end
end
function Rules.view(match, s)
  local v = views[s]
  views[s] = nil
  if v and v[1] == match then return v[2] end
end
-- Which side thinks at the end of this tick, if any.
function Rules.turn(match)
  local s = match.time % R.turn_every
  if (s == 1 or s == 2) and match.sides[s].asked and not match.over then return s end
end

---- Moving

-- Puts a kettle where it touches no wall. Returns true if one was in the way.
local function push_out(map, k)
  local touched = false
  local x, y = k.x, k.y
  for _, w in ipairs(map.walls) do
    local nx, ny = max(w.left, min(w.right, x)), max(w.top, min(w.bottom, y))
    local dx, dy = x - nx, y - ny
    local d = dx * dx + dy * dy
    if d < RADIUS * RADIUS then
      touched = true
      if d > 0 then
        d = sqrt(d)
        x, y = nx + dx / d * RADIUS, ny + dy / d * RADIUS
      else -- the middle is in the wall: out on the nearest side
        local l, r, t, b = x - w.left, w.right - x, y - w.top, w.bottom - y
        local least = min(l, r, t, b)
        if least == l then x = w.left - RADIUS elseif least == r then x = w.right + RADIUS
        elseif least == t then y = w.top - RADIUS else y = w.bottom + RADIUS end
      end
    end
  end
  local cx, cy = max(RADIUS - HALF_W, min(HALF_W - RADIUS, x)), max(RADIUS - HALF_H, min(HALF_H - RADIUS, y))
  if cx ~= x or cy ~= y then touched = true end
  k.x, k.y = cx, cy
  return touched
end

local function turn_to(k, x, y)
  local dx, dy = x - k.x, y - k.y
  local d = sqrt(dx * dx + dy * dy)
  if d < 0.001 then return end
  dx, dy = dx / d, dy / d
  local ax, ay = k.aim_x, k.aim_y
  if ax * dx + ay * dy >= TURN_COS then
    k.aim_x, k.aim_y = dx, dy
    return
  end
  local sin = ax * dy - ay * dx >= 0 and TURN_SIN or -TURN_SIN
  ax, ay = ax * TURN_COS - ay * sin, ax * sin + ay * TURN_COS
  d = sqrt(ax * ax + ay * ay)
  k.aim_x, k.aim_y = ax / d, ay / d
end

-- Everything that a kettle does by itself.
local function act(match, s)
  local k = match.sides[s]
  local plan = k.plan
  local free = idle(k)
  if k.reload > 0 then k.reload = k.reload - 1 end
  local move = plan.move
  local mx, my = 0.0, 0.0
  if move then
    mx, my = move[1], move[2]
    -- First smaller, or the square of a huge number is no number any more.
    local most = max(abs(mx), abs(my), 1)
    mx, my = mx / most, my / most
    local d = sqrt(mx * mx + my * my)
    if d > 1 then mx, my = mx / d, my / d end
  end
  if plan.aim and k.stun == 0 and k.dash == 0 and k.wind == 0 then turn_to(k, plan.aim[1], plan.aim[2]) end

  k.shield = free and plan.act == "shield" and k.steam >= R.shield_cost * (k.shield and 1 or 12)
  if k.shield then k.steam = k.steam - R.shield_cost
  elseif free and plan.act == "shoot" and k.reload == 0 and k.steam >= R.shot_cost then
    k.steam, k.reload = k.steam - R.shot_cost, R.reload
    k.shots[#k.shots + 1] = {
      x = k.x + k.aim_x * R.spout, y = k.y + k.aim_y * R.spout, vx = k.aim_x * R.shot_speed, vy = k.aim_y * R.shot_speed,
    }
    k.count.shots = k.count.shots + 1
    Rules.note(match, "shot", s)
  elseif free and plan.act == "dash" and k.steam >= R.dash_cost then
    local d = sqrt(mx * mx + my * my)
    if d > 0.001 then k.dash_x, k.dash_y = mx / d, my / d else k.dash_x, k.dash_y = k.aim_x, k.aim_y end
    -- First it shakes on the spot and points where it will go, so that the other one can step aside.
    k.aim_x, k.aim_y = k.dash_x, k.dash_y
    k.steam, k.wind = k.steam - R.dash_cost, R.dash_wind
    k.count.dashes = k.count.dashes + 1
    plan.act = nil -- once, not again as soon as it can
    Rules.note(match, "wind", s)
  end
  if not k.shield then k.steam = min(R.steam, k.steam + R.refill) end

  if k.wind > 0 then
    k.wind = k.wind - 1
    k.vx, k.vy = 0.0, 0.0
    if k.wind == 0 then
      k.dash = R.dash_ticks
      Rules.note(match, "dash", s)
    end
  elseif k.dash > 0 then
    k.dash = k.dash - 1
    k.vx, k.vy = k.dash_x * R.dash_speed, k.dash_y * R.dash_speed
    if k.dash == 0 then k.tired = R.tired end
  else
    local speed = R.speed
    if k.stun > 0 then speed = 0 elseif k.tired > 0 then speed = speed * R.tired_speed elseif k.shield then speed = speed * R.shield_speed end
    k.vx, k.vy = mx * speed, my * speed
    if k.tired > 0 then k.tired = k.tired - 1 end
    if k.stun > 0 then k.stun = k.stun - 1 end
  end
  k.x, k.y = k.x + k.vx, k.y + k.vy
  if push_out(Maps.list[match.arena], k) and k.dash > 0 then k.dash, k.tired = 0, R.tired end
end

---- Meeting

-- Does the lid of k stop what comes from this direction?
local function covers(k, dx, dy)
  local d = sqrt(dx * dx + dy * dy)
  return k.shield and (d == 0 or (k.aim_x * dx + k.aim_y * dy) / d >= WIDE)
end

local function meet(match)
  local a, b = match.sides[1], match.sides[2]
  -- From a to b as a sees it. For b it is the same, because b counts the other way.
  local dx, dy = -b.x - a.x, -b.y - a.y
  local d = sqrt(dx * dx + dy * dy)
  if d >= RADIUS * 2 then return end
  local nx, ny = 1.0, 0.0
  if d > 0 then nx, ny = dx / d, dy / d end
  local gap = RADIUS * 2 - d
  -- Who rams is decided before either changes.
  local rams = { a.dash > 0, b.dash > 0 }
  local lids = { covers(a, dx, dy), covers(b, dx, dy) }
  for s = 1, 2 do
    local k = match.sides[s]
    if rams[s] then
      local foe = match.sides[3 - s]
      if lids[3 - s] then
        foe.hurt = foe.hurt + R.crack_damage
        foe.stunned = true
        Rules.note(match, "crack", s)
      else
        foe.hurt = foe.hurt + R.ram_damage
        Rules.note(match, "ram", s)
      end
      k.count.rams = k.count.rams + 1
      k.dash, k.tired = 0, R.tired // 3
    end
    local push = rams[3 - s] and gap / 2 + 14 or gap / 2
    k.x, k.y = k.x - nx * push, k.y - ny * push
  end
  push_out(Maps.list[match.arena], a)
  push_out(Maps.list[match.arena], b)
end

local function fly(match, s)
  local k, foe = match.sides[s], match.sides[3 - s]
  local left = {}
  for _, d in ipairs(k.shots) do
    d.x, d.y = d.x + d.vx, d.y + d.vy
    local gone = abs(d.x) > HALF_W or abs(d.y) > HALF_H
    for _, w in ipairs(Maps.list[match.arena].walls) do
      if d.x > w.left and d.x < w.right and d.y > w.top and d.y < w.bottom then gone = true end
    end
    if gone then Rules.note(match, "splash", s) end
    local dx, dy = -foe.x - d.x, -foe.y - d.y
    if not gone and dx * dx + dy * dy < (RADIUS + SHOT) ^ 2 then
      gone = true
      -- For the other one, minus this is where the drop comes from, and it counts the other way round.
      if covers(foe, dx, dy) then
        foe.steam = min(R.steam, foe.steam + R.shield_gain)
        foe.count.blocks = foe.count.blocks + 1
        Rules.note(match, "block", 3 - s)
      else
        foe.hurt = foe.hurt + R.shot_damage
        k.count.hits = k.count.hits + 1
        Rules.note(match, "hit", s)
      end
    end
    if not gone then left[#left + 1] = d end
  end
  k.shots = left
end

---- One tick

local function finish(match, winner, reason)
  match.over, match.winner, match.reason = true, winner, reason
  Rules.note(match, "end", winner)
end

function Rules.tick(match)
  match.events = {}
  if match.over then return end
  match.time = match.time + 1
  local a, b = match.sides[1], match.sides[2]
  -- What both bots decided starts in the same tick.
  if match.time % R.turn_every == 0 then
    for s = 1, 2 do
      local k = match.sides[s]
      if k.asked then k.plan, k.next = k.next or {}, nil end
    end
  end
  a.hurt, b.hurt, a.stunned, b.stunned = 0.0, 0.0, nil, nil
  act(match, 1)
  act(match, 2)
  meet(match)
  fly(match, 1)
  fly(match, 2)
  local w, h = Rules.cool(match)
  for s = 1, 2 do
    local k = match.sides[s]
    k.burning = abs(k.x) > w or abs(k.y) > h
    if k.burning then k.hurt = k.hurt + R.burn end
    k.health = max(0.0, k.health - k.hurt)
    if k.stunned then k.stun, k.wind, k.shield = R.stun, 0, false end
  end
  if a.failed and b.failed then finish(match, 0, "both")
  elseif a.failed or b.failed then finish(match, a.failed and 2 or 1, "failed")
  elseif a.health == 0 and b.health == 0 then finish(match, 0, "both")
  elseif a.health == 0 or b.health == 0 then finish(match, a.health == 0 and 2 or 1, "health")
  elseif match.time >= R.length then
    finish(match, a.health == b.health and 0 or a.health > b.health and 1 or 2, "time")
  elseif match.time % R.turn_every == 0 then Rules.see(match) end
end

return Rules
