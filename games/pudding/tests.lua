local Rules = require("rules")
local Screen = require("screen")
local Leftovers = require("leftovers")
local Course = require("course")

-- Holds the spoon until its power is about `power`, and lets go.
local function fling(power)
  if state.mode == "ready" then step(1); step(1, "a") end
  while state.power < (power or 0.95) do step(1, "a") end
  step(1)
  assert(state.mode == "fly", state.mode)
end
local function land()
  for i = 1, 8000 do
    if state.mode ~= "fly" then return end
    step(1)
  end
  error("it never lands")
end
local function middle(x, y, w, h) return ("@%d,%d"):format(x + w // 2, y + h // 2) end
local function again()
  step(30)
  step(2, middle(Screen.again()))
  step(1)
  assert(state.mode == "ready", state.mode)
end
-- An empty world with one thing in it, and the pudding above it.
local function alone(kind, high)
  fling()
  step(30)
  state.next_ground, state.next_air = 100000, 100000000
  state.ghosts, state.things = {}, {}
  local size = Course.KINDS[kind]
  local p = state.p
  p.vx, p.vy = 4, 0
  p.x, p.y = 1000, -(high or 150)
  if kind then
    -- Far enough ahead for a dive from here.
    local y = size.air and -60 or -size.h / 2
    state.things[1] = { kind = kind, x = 1000, y = y, w = size.w, h = size.h, id = 1 }
  end
  return p, state.things[1]
end

test("the first throw needs one press, and flies at once", function()
  step(1, "@240,200")
  step(30, "@240,200")
  step(1)
  assert(state.mode == "fly" and state.throws == 1)
  step(20)
  assert(state.p.x > 40 and event_count("fling") == 1)
end)

test("letting go at the top flings further than a short tap", function()
  fling(0.95)
  local strong = state.p.vx
  land()
  again()
  step(1, "a")
  step(1)
  assert(state.mode == "fly" and state.p.vx < strong * 0.7, state.p.vx .. " and " .. strong)
end)

test("every throw ends, pays, and AGAIN starts the next with one tap", function()
  fling()
  land()
  assert(state.mode == "shop" and state.coins > 0 and state.meters > 20)
  assert(state.coins == state.pay.far + state.pay.high + state.pay.got)
  assert(state.best == state.meters and #state.paths == 1)
  again()
  fling()
  assert(state.throws == 2)
end)

test("who holds the finger down after AGAIN pulls the spoon at once", function()
  fling()
  land()
  step(30)
  step(40, middle(Screen.again()))
  assert(state.mode == "charge" and state.power > 0.2, state.mode)
end)

test("a press at the end of a flight buys and starts nothing", function()
  fling()
  while state.mode == "fly" do step(1, middle(Screen.again())) end
  step(60, middle(Screen.again()))
  assert(state.mode == "shop", state.mode)
end)

test("holding dives: it falls faster", function()
  local p = alone("coin", 400)
  state.things = {}
  step(20)
  local slow = p.vy
  step(20, "a")
  assert(p.vy > slow + 6, p.vy .. " and " .. slow)
end)

test("a dive onto an ant bounces and pays, a fall onto it stumbles", function()
  local p, ant = alone("ant")
  p.vx = 0.1
  for i = 1, 60 do if not ant.used then step(1, "a") end end
  assert(ant.used and state.slams == 1 and state.combo == 1 and state.p.vy < -4, state.p.vy)
  assert(state.got >= 2)
  p, ant = alone_again("ant")
  for i = 1, 100 do if not ant.used then step(1) end end
  assert(ant.used and state.slams == 0 and state.p.vy > -3)
end)

function alone_again(kind)
  state.slams, state.combo, state.freeze = 0, 0, 0
  local size, p = Course.KINDS[kind], state.p
  p.x, p.y, p.vx, p.vy = 1000, -120, 0.1, 0
  state.things = { { kind = kind, x = 1000, y = size.air and -60 or -size.h / 2, w = size.w, h = size.h, id = 2 } }
  step(1)
  return p, state.things[1]
end

test("everything on the way does something, and no two things in the same place break it", function()
  for kind in pairs(Course.KINDS) do
    if kind ~= "steam" then
      if state.mode ~= "fly" then fling(); step(30) end
      state.next_ground, state.next_air, state.ghosts = 100000, 100000000, {}
      alone_again(kind)
      state.things[2] = { kind = "jelly", x = 1000, y = -13, w = 46, h = 26, id = 3 }
      local thing = state.things[1]
      for i = 1, 200 do if not thing.used and not thing.gone then step(1) end end
      assert(thing.used or thing.gone, kind)
      state.ride = nil
    end
  end
end)

test("steam lifts", function()
  local p = alone("steam", 60)
  step(25)
  assert(p.y < -100, p.y)
end)

test("a fork halves the speed, unless there is a crust", function()
  local p, fork = alone("fork")
  p.vx = 0.9
  state.things[1].x = p.x + 60
  for i = 1, 200 do if not fork.used then step(1) end end
  assert(fork.used and event_count("ouch") == 1 and state.p.vx < 0.5, state.p.vx)
  land()
  again()
  fling()
  step(30)
  state.next_ground, state.next_air, state.ghosts = 100000, 100000000, {}
  p, fork = alone_again("fork")
  p.vx, state.crust = 0.9, 1
  fork.x = p.x + 36
  for i = 1, 200 do if not fork.used then step(1) end end
  assert(state.crust == 0 and event_count("ouch") == 1, "crust " .. state.crust .. ", hurt " .. event_count("ouch"))
  assert(state.p.vx > 0.7, state.p.vx)
end)

test("a leftover flies exactly the way of the throw that it was", function()
  fling()
  local way = {}
  while state.mode == "fly" do
    step(1)
    if state.freeze == 0 then way[state.time] = { state.p.x, state.p.y } end
  end
  again()
  fling()
  local ghost, compared = state.ghosts[1], 0
  for i = 1, 40 do
    step(1)
    local was = way[state.time + ghost.lead]
    if was and (state.time + ghost.lead) % Rules.STEP == 0 and state.freeze == 0 then
      assert(math.abs(ghost.x - was[1]) < 0.06 and math.abs(ghost.y - was[2]) < 0.06, ghost.x .. " not " .. was[1])
      compared = compared + 1
    end
  end
  assert(compared >= 10, compared)
end)

-- Two throws, and the pudding right behind the resting leftover of the first.
local function meet_leftover()
  fling(0.3)
  land()
  again()
  fling()
  step(30)
  state.time = 1000
  state.next_ground, state.next_air, state.things = 100000, 100000000, {}
  step(1)
  local p, ghost = state.p, state.ghosts[1]
  assert(ghost.rests)
  p.x, p.y, p.vx, p.vy = ghost.x - 50, -Rules.R, 3, 0
  return p, ghost
end

test("a leftover that it touches comes along, and a tap hops off it", function()
  local p, ghost = meet_leftover()
  step(12)
  assert(ghost.used and #state.stack == 1 and event_count("helping") == 1)
  local before = p.vx
  step(3, "a")
  step(2)
  assert(#state.stack == 0 and event_count("leap") == 1 and state.p.vy < -5 and state.p.vx > before + 1)
  step(3, "a")
  step(1)
  assert(event_count("leap") == 1)
end)

test("a dive onto a leftover is the best bounce, and uses it up", function()
  local p, ghost = meet_leftover()
  p.x, p.y, p.vx = ghost.x, -130, 0.1
  for i = 1, 60 do if not ghost.used then step(1, "a") end end
  assert(ghost.used and #state.stack == 0 and state.slams == 1 and state.p.vy < -5 and state.p.vx > 1)
end)

test("the fridge keeps the newest throws, and more fly along with a bigger one", function()
  for i = 1, Rules.KEEP + 2 do
    fling(i % 3 == 0 and 0.3 or 0.9)
    land()
    again()
  end
  assert(#state.paths == Rules.KEEP)
  state.has.fridge = 2
  fling()
  assert(#state.ghosts == 3 and state.ghosts[1].path == Rules.KEEP and state.ghosts[3].path == Rules.KEEP - 2)
end)

test("a tap squirts cream only if there is some", function()
  local p = alone("coin", 300)
  state.things = {}
  step(3, "a")
  step(1)
  assert(event_count("squirt") == 0)
  state.cream = 1
  step(3, "a")
  step(1)
  assert(event_count("squirt") == 1 and state.cream == 0 and p.vy < -3)
end)

test("a napkin makes it fall slowly, but not when it dives", function()
  local p = alone("coin", 600)
  state.things, state.has.napkin = {}, 3
  step(60)
  assert(p.vy < 1.6, p.vy)
  step(20, "a")
  assert(p.vy > 6)
end)

test("the shop sells by touch and by keys, and never on credit", function()
  fling()
  land()
  step(30)
  state.coins = Rules.SHOP[1].cost[1] + Rules.SHOP[2].cost[1]
  step(2, middle(Screen.row(1)))
  step(1)
  assert(state.has.spoon == 1 and state.coins == Rules.SHOP[2].cost[1])
  step(1, "down"); step(1); step(1, "down"); step(1); step(1, "a"); step(1)
  assert(state.has.wobble == 1 and state.coins == 0)
  step(1, "a"); step(1)
  assert(state.has.wobble == 1 and state.mode == "shop")
  step(1, "right"); step(1); step(1, "a"); step(1)
  assert(state.mode == "ready")
end)

test("nothing costs less than the level before, and every level can be bought", function()
  fling()
  land()
  step(30)
  state.coins = 100000
  for i, item in ipairs(Rules.SHOP) do
    for k = 2, #item.cost do assert(item.cost[k] > item.cost[k - 1]) end
    for k = 1, #item.cost + 2 do Screen.buy(i) end
    assert(state.has[item.key] == #item.cost)
  end
end)

test("it goes soft in the end, so no flight lasts for ever", function()
  assert(Rules.firm(0, 0, 0) == 1 and Rules.firm(100000, 5, 1000) == 0)
  for _, item in ipairs(Rules.SHOP) do state.has[item.key] = #item.cost end
  fling()
  state.throws = 1000
  local ticks = 0
  while state.mode == "fly" do step(1); ticks = ticks + 1 end
  assert(ticks < 7000, ticks)
end)

test("at the cherry it hops up, and the way goes on after that", function()
  fling()
  step(10)
  state.p.x = Rules.GOAL * Rules.SCALE - 20
  step(20)
  assert(state.mode == "won" and state.won_throws == 1)
  step(100)
  assert(event_count("cherry") == 1 and state.look.worn)
  step(100)
  again()
  fling()
  assert(state.mode == "fly" and state.throws == 2)
end)

test("the lands follow each other up to the cherry", function()
  assert(Rules.land(0) == 1 and Rules.land(Rules.GOAL * Rules.SCALE) == #Rules.LANDS)
  for i = 2, #Rules.LANDS do assert(Rules.LANDS[i].from > Rules.LANDS[i - 1].from) end
end)

test("there is always room for more entities", function()
  for _, item in ipairs(Rules.SHOP) do state.has[item.key] = #item.cost end
  fling()
  local most = 0
  while state.mode == "fly" do
    step(20)
    local n = 0
    for _ in pairs(entities) do n = n + 1 end
    most = math.max(most, n)
  end
  assert(most < 400, most)
end)

test("how long you wait changes the way, but not its first thing", function()
  assert(state.course == Course.FIRST)
  step(7)
  fling()
  assert(#state.course > 500 and state.course:sub(1, #Course.FIRST) == Course.FIRST)
end)
