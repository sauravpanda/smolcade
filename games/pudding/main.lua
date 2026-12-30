-- Second Helping: fling a pudding, and bounce off the throws you made before.
local Rules = require("rules")
local Course = require("course")
local Leftovers = require("leftovers")
local Flight = require("flight")
local Looks = require("looks")
local Screen = require("screen")

state.mode = "ready"      -- ready, charge, fly, shop, won
state.clock = 0
state.coins, state.best, state.throws = 0, 0, 0
state.has = {}
for _, item in ipairs(Rules.SHOP) do state.has[item.key] = 0 end
state.paths, state.ghosts, state.things, state.said = {}, {}, {}, {}
state.course = Course.FIRST
state.p = { x = Rules.START.x, y = Rules.START.y, vx = 0, vy = 0 }
state.power, state.charge = 0, 0
state.log = {}
state.time, state.stack, state.crust, state.diving, state.freeze, state.combo, state.got, state.since = 0, {}, 0, false, 0, 0, 0, 0
state.taught = { slam = 0, leap = 0, ride = 0 }   -- how often you did what the hints say
state.fx, state.words = {}, {}
state.look = { zoom = 1, ahead = 0.34, y = 0, shake = 0, turn = 0, bend = 0, swing = 0, push = 0, ouch = 0, dice = 1, trail = {} }

local function finish()
  local meters = math.max(0, math.floor(state.p.x / Rules.SCALE))
  Leftovers.keep()
  state.meters = meters
  state.record = meters > state.best
  state.pay = { far = math.floor(meters / 10), high = math.floor(state.high / 60), got = state.got }
  state.coins = state.coins + state.pay.far + state.pay.high + state.pay.got
  state.best = math.max(state.best, meters)
  state.log[#state.log + 1] = { meters = meters, ticks = state.time, slams = state.slams, helpings = state.helpings, leaps = state.leaps, pay = state.pay.far + state.pay.high + state.pay.got }
  state.since = 0
  emit("land")
  if meters >= Rules.GOAL then
    if not state.won then state.won, state.won_throws = state.clock, state.throws end
    state.mode = "won"
  else state.mode = "shop" end
end

local function ready()
  state.mode, state.charge, state.power = "ready", 0, 0
  state.p = { x = Rules.START.x, y = Rules.START.y, vx = 0, vy = 0 }
  state.time, state.ghosts, state.stack, state.diving, state.crust = 0, {}, {}, false, 0
  state.look.turn, state.look.trail, state.look.worn = 0, {}, nil
  state.fx, state.words, state.held_on = {}, {}, 0
  Course.start()
  Course.follow(0)
  Looks.camera(true)
end

-- At the cherry the pudding hops to the top of the sundae, and the cherry sits down on it.
local function party()
  local p, goal = state.p, Rules.GOAL * Rules.SCALE + 90
  local t = math.min(1, state.since / 80)
  p.vx, p.vy, state.diving = 0, 0, false
  if state.since > 80 then Looks.party(goal, -300) end
  if state.since == 1 then state.from = { x = p.x, y = p.y } end
  if t < 1 then
    p.x = state.from.x + (goal - state.from.x) * t
    p.y = state.from.y + (-296 - state.from.y) * t - 200 * t * (1 - t)
    state.look.turn = t * 4 * math.pi
  elseif not state.look.worn then
    state.look.worn, state.look.turn, state.look.push = true, 0, 0.6
    emit("cherry")
  end
end

function update()
  state.clock = state.clock + 1
  state.said = {}
  local down = input.pointer() ~= nil or input.down("a") or input.down("right") or input.down("down") or input.down("up")
  local fresh = down and not state.down
  state.down = down
  -- A page may start every game with the same seed. How long you wait makes the difference.
  if state.mode == "ready" or state.mode == "charge" then math.random() end
  if state.mode == "ready" then
    -- Who keeps the finger down after AGAIN pulls the spoon at once.
    state.held_on = down and (state.held_on or 0) + 1 or 0
    if fresh or state.held_on > 14 then state.mode = "charge" end
  elseif state.mode == "charge" then
    state.charge = state.charge + 1
    -- Up in 40 ticks, and down again.
    local at = state.charge % 80
    state.power = at <= 40 and at / 40 or (80 - at) / 40
    if not down then
      state.throws = state.throws + 1
      if state.throws == 1 then state.course = Course.lay() end
      Flight.start(state.power)
      state.mode = "fly"
      emit("fling")
    else
      -- The pudding lies in the bowl, which goes down around the egg.
      local turn = 0.06 + 0.62 * state.power
      state.p.x, state.p.y = 6 - 44 * math.cos(turn), -49 + 44 * math.sin(turn) - 14
    end
  elseif state.mode == "fly" then
    Flight.step(down)
    if Flight.over() or state.p.x >= Rules.GOAL * Rules.SCALE then finish() end
  else
    state.since = state.since + 1
    if state.mode == "won" and state.since <= 170 then party()
    elseif Screen.shop(fresh) then ready() end
  end
  Looks.begin()
  Looks.react()
  Looks.move()
  Looks.camera()
  Looks.sky()
  Looks.land()
  Looks.world()
  Screen.draw()
  Looks.finish()
end

ready()
