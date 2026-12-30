-- How the pudding flies, bounces and stops.
local Rules = require("rules")
local Course = require("course")
local Leftovers = require("leftovers")
local Flight = {}
local R = Rules.R

local function say(what, x, y, more)
  state.said[#state.said + 1] = { what = what, x = x, y = y, more = more }
end

function Flight.start(power)
  local speed = Rules.launch(state.has.spoon, power)
  if power >= 0.95 then speed = speed * 1.08 end
  say("fling", 0, 0, power)
  state.p = { x = Rules.START.x, y = Rules.START.y, vx = speed * 0.76, vy = -speed * 0.65 }
  state.time, state.combo, state.best_combo, state.got = 0, 0, 0, 0
  state.high, state.freeze, state.still = 0, 0, 0
  state.held, state.diving = 0, false
  state.cream, state.crust = state.has.cream, state.has.crust
  state.butter, state.ride = 0, nil
  state.slams, state.helpings, state.leaps = 0, 0, 0
  state.stack = {}          -- the leftovers that you carry, by their place in state.ghosts
  Course.start()
  Leftovers.start()
end

-- The nearest thing that a dive could land on, so that a dive bends a little towards it.
local function target(p)
  local best, off, found
  local function look(x, y, w, vx)
    local below = y - p.y
    if below < 6 then return end
    -- How long the dive takes from here, and where the thing is by then.
    local a, t = Rules.GRAVITY + Rules.DIVE, 0
    local vy = math.max(p.vy, 0)
    t = (-vy + math.sqrt(vy * vy + 2 * a * below)) / a
    local miss = x + (vx or 0) * t - (p.x + p.vx * t)
    if math.abs(miss) < 46 + w / 2 and (not off or math.abs(miss) < math.abs(off)) then best, off, found = t, miss, { x = x, y = y } end
  end
  for _, thing in ipairs(state.things) do
    if Course.KINDS[thing.kind].slam and not thing.used then look(thing.x, thing.y - thing.h / 2, thing.w, thing.vx) end
  end
  for _, ghost in ipairs(state.ghosts) do
    if not ghost.used then look(ghost.x, ghost.y - R, 2 * R, ghost.rests and 0 or ghost.vx) end
  end
  return best, off, found
end

local function bounce(p, up, on, freeze)
  p.vy = -up
  p.vx = math.min(Rules.MOST_SPEED, p.vx + on)
  state.freeze = freeze or 0
  state.held, state.diving = 0, false
  state.wait = true   -- let go before the next dive
end

local function slam(p, up, on, worth)
  state.combo = state.combo + 1
  state.best_combo = math.max(state.best_combo, state.combo)
  state.slams = state.slams + 1
  state.taught.slam = state.taught.slam + 1
  local more = math.min(state.combo - 1, 5)
  -- It costs some speed, so what gives none cannot carry you for ever. More wobble costs less.
  p.vx = p.vx * (0.84 + 0.02 * state.has.wobble)
  local firm = 0.3 + 0.7 * Rules.firm(state.time, state.has.wobble, state.throws)
  bounce(p, (up * (0.8 + 0.04 * state.has.wobble) + 0.1 * more + 0.12 * p.vy) * firm, (on + 0.05 * more) * firm, 4)
  state.got = state.got + worth * state.combo
end

local function hurt(p, keep, what, x, y)
  if state.crust > 0 then
    state.crust = state.crust - 1
    say("crust", x, y)
    emit("crust")
    return
  end
  p.vx = p.vx * keep
  state.combo = 0
  say("ouch", x, y, what)
  emit("ouch")
end

-- What each thing does to the pudding that touches it. `hard` is a dive.
local TOUCH = {
  coin = function(p, thing) thing.gone = true; state.got = state.got + 1; say("coin", thing.x, thing.y); emit("coin") end,
  star = function(p, thing) thing.gone = true; state.got = state.got + 5; say("star", thing.x, thing.y); emit("star") end,
  ant = function(p, thing, hard)
    if hard then slam(p, 6.0, 0.35, 2) else p.vx = p.vx * 0.9; p.vy = math.min(p.vy, -2.4) end
  end,
  gull = function(p, thing, hard)
    if hard then slam(p, 6.2, 0.5, 3) else hurt(p, 0.72, "gull", thing.x, thing.y) end
  end,
  jelly = function(p, thing, hard)
    if hard then slam(p, 7.4, 0.35, 2) else bounce(p, math.max(4, p.vy * 0.95), 0.1, 2) end
  end,
  cloud = function(p, thing, hard)
    if hard then slam(p, 5.8, 0.35, 2) else bounce(p, 3.6, 0.2, 0) end
    state.cream = math.max(state.cream, state.has.cream)
  end,
  toaster = function(p, thing, hard)
    if hard then slam(p, 10, 0.6, 3) else bounce(p, 8.4, 0.3, 4) end
  end,
  pepper = function(p, thing, hard)
    local up, on = math.random(40, 90) / 10, math.random(10, 45) / 10
    if hard then slam(p, up + 1, on, 3) else bounce(p, up, on * 0.7, 6) end
  end,
  cat = function(p, thing, hard)
    if hard then slam(p, 7.5, 5, 5) else bounce(p, 6, 3.2, 8) end
  end,
  trolley = function(p, thing, hard)
    state.ride = { id = thing.id, left = hard and 200 or 130 }
    p.vx, p.vy = math.max(p.vx, 7.5), 0
  end,
  jam = function(p, thing) p.vx = p.vx * 0.55; p.vy = -math.min(3, p.vy * 0.4); state.combo = 0 end,
  fork = function(p, thing) hurt(p, 0.5, "fork", thing.x, thing.y); p.vy = -3 end,
  butter = function(p, thing) thing.gone = true; state.butter = 360; say("butter", thing.x, thing.y) end,
}

local function touches(p, x, y, w, h)
  return math.abs(p.x - x) < w / 2 + R * 0.8 and math.abs(p.y - y) < h / 2 + R * 0.8
end

local function meet(p)
  local hard = state.diving and p.vy > 0
  for i, ghost in ipairs(state.ghosts) do
    local near = math.abs(p.x - ghost.x) < R * 2.6 and math.abs(p.y - ghost.y) < R * 2.6
    if not ghost.used and state.time > 20 and near then
      ghost.used = true
      state.helpings = state.helpings + 1
      emit("helping")
      if hard and p.y < ghost.y then
        slam(p, 7.6, 1.4, 3)
        say("helping", ghost.x, ghost.y)
        return
      end
      -- It comes along, under you.
      state.stack[#state.stack + 1] = i
      p.vy = math.min(p.vy, -2.5)
      state.still = 0
      say("catch", ghost.x, ghost.y)
    end
  end
  for _, thing in ipairs(state.things) do
    if thing.kind == "steam" then
      if math.abs(p.x - thing.x) < thing.w / 2 + 6 and p.y > -thing.h and not state.diving then
        p.vy = math.max(-7.5, p.vy - 0.75)
        if not thing.used then thing.used = true; emit("steam"); say("steam", thing.x, p.y) end
      end
    elseif not thing.used and touches(p, thing.x, thing.y, thing.w, thing.h)
      and (p.vy > 0 or Course.KINDS[thing.kind].air and thing.kind ~= "cloud") then
      thing.used = true
      thing.hit = state.time
      local x = thing.x
      TOUCH[thing.kind](p, thing, hard)
      if thing.kind ~= "coin" and thing.kind ~= "star" then
        emit(thing.kind)
        if thing.kind ~= "fork" and (hard or thing.kind ~= "gull") then say(hard and Course.KINDS[thing.kind].slam and "slam" or "touch", x, thing.y, thing.kind) end
        return
      end
    end
  end
end

local function ground(p)
  local land = Rules.LANDS[Rules.land(p.x)]
  local wobble = state.has.wobble
  local hard, fall = state.diving, p.vy
  local firm = Rules.firm(state.time, state.has.wobble, state.throws)
  local keep = land.ground + 0.014 * wobble - 0.12 * (1 - firm)
  if state.butter > 0 then keep = 0.99 end
  p.y = -R
  state.combo = 0
  if fall < 1.3 then
    p.vy = 0
    p.vx = p.vx * (state.butter > 0 and 0.997 or land.ground > 0.9 and firm > 0 and 0.985 or 0.965)
    if p.vx < 0.5 then state.still = state.still + 1 end
  else
    p.vy = -fall * (hard and 0.38 or 0.63 + 0.02 * wobble) * (0.4 + 0.6 * firm)
    p.vx = p.vx * (hard and keep - 0.06 or keep)
    state.held, state.diving = 0, false
    state.wait = true
    emit("bounce")
    say("ground", p.x, 0, fall)
  end
end

-- One tick. `down` is whether you hold.
function Flight.step(down)
  local p = state.p
  if state.freeze > 0 then
    state.freeze = state.freeze - 1
    return
  end
  if not down then
    if state.held > 0 and state.held <= Rules.TAP then
      if #state.stack > 0 then
        local which = table.remove(state.stack)
        state.taught.leap = state.taught.leap + 1
        state.leaps = state.leaps + 1
        state.still = 0
        p.vy, p.vx = -6.4, math.min(Rules.MOST_SPEED, p.vx + 1.5)
        emit("leap")
        say("leap", p.x, p.y, which)
      elseif state.cream > 0 then
        state.cream = state.cream - 1
        p.vy = math.min(p.vy, 0) * 0.4 - 4.4
        p.vx = math.min(Rules.MOST_SPEED, p.vx + 0.6)
        emit("squirt")
        say("squirt", p.x, p.y)
      end
    end
    state.held, state.diving, state.wait = 0, false, false
  elseif not state.wait then
    state.held = state.held + 1
    state.diving = true
  end
  state.butter = math.max(0, state.butter - 1)

  if state.ride then
    local on
    for _, thing in ipairs(state.things) do if thing.id == state.ride.id then on = thing end end
    state.ride.left = state.ride.left - 1
    p.x = p.x + p.vx
    on.x, p.y = p.x, -on.h - R + 2
    if state.ride.left <= 0 or state.held == 1 then
      state.taught.ride = state.taught.ride + 1
      state.ride = nil
      bounce(p, 6.6, 0.6, 0)
      emit("jump")
    end
  else
    p.vy = p.vy + Rules.GRAVITY + (state.diving and Rules.DIVE or 0)
    local most = state.diving and Rules.MOST_DIVE or Rules.MOST_FALL
    if state.has.napkin > 0 and not state.diving and p.vy > 0 then most = 3.4 - 0.65 * state.has.napkin end
    if p.vy > most then p.vy = math.max(most, p.vy - 0.5) end
    p.vx = p.vx * 0.9993
    if p.y < -650 and p.vx < 10 then p.vx = p.vx + 0.02 end   -- the wind up there
    p.x, p.y = p.x + p.vx, p.y + p.vy
    local time, miss, aim = target(p)
    state.aim = aim
    if state.diving then
      if time and time > 0 then p.x = p.x + math.max(-1.6, math.min(1.6, miss / math.max(time, 3))) end
    end
  end
  Course.follow(p.x)
  for _, thing in ipairs(state.things) do if thing.vx then thing.x = thing.x + thing.vx end end
  state.time = state.time + 1
  if state.time == Rules.soft(state.has.wobble, state.throws) then say("soft", p.x, p.y) end
  Leftovers.fly()
  if not state.ride then
    meet(p)
    if p.y >= -R then ground(p) end
  end
  Leftovers.record(p)
  state.high = math.max(state.high, -p.y)
end

function Flight.over() return state.still > 12 end

return Flight
