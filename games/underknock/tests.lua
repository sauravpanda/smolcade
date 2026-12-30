local Rules = require("rules")
local Land = require("land")
local T, W = Rules.T, Rules.W

-- ---- Help: a tidy underground, so that a test says all that matters to it.

local function put(rows, c, r, n)
  local row = state[rows][r]
  state[rows][r] = string.sub(row, 1, c - 1) .. string.char(48 + n) .. string.sub(row, c + 1)
end
local function fill(from, to, n)
  for r = from, to do
    state.kind[r] = string.rep(tostring(n), W)
    state.find[r], state.water[r], state.gas[r] = Land.NONE, Land.NONE, Land.NONE
  end
end
-- Starts a trip, with plain earth down to `rows` and nothing else around.
local function begin(rows)
  step(3, "down")
  step(1)
  fill(1, rows or 60, Rules.EARTH)
  state.loose, state.falling, state.vents, state.worms, state.dig = {}, {}, {}, {}, nil
  state.pod.x, state.pod.y, state.pod.vx, state.pod.vy = (Rules.PAD - 0.5) * T, -12, 0, 0
end
-- Digs a shaft at the winch by hand and sets the pod at its bottom.
local function shaft(rows)
  for r = 1, rows do put("kind", Rules.PAD, r, Rules.OPEN) end
  state.pod.y, state.pod.vy, state.pod.flown = rows * T - 12, 0, true
end
local function row() return math.floor(state.pod.y / T) + 1 end
local function until_phase(phase, most, held)
  for _ = 1, most do
    if state.phase == phase then return true end
    step(1, held)
  end
  return state.phase == phase
end
local function level(id, n) state.has[id] = n end
-- Loses this digger here and lets the next one start.
local function lose()
  state.pod.air, state.pod.breath = 0, 1
  assert(until_phase("lost", 5), "still " .. state.phase)
  assert(until_phase("dig", 300))
end

-- ---- The first seconds

test("holding down digs within a second, and nothing has to be read first", function()
  step(60, "down")
  assert(state.phase == "dig" and event_count("dig") >= 2, "dug " .. event_count("dig"))
end)

test("a thumb that rests below the pod digs too", function()
  step(60, "@180,440")
  assert(event_count("dig") >= 2, "dug " .. event_count("dig"))
end)

test("a thumb that slides steers from where it went down", function()
  begin()
  shaft(6)
  -- It goes down above the pod, but slides to the right.
  step(1, "@100,60")
  step(1, "@112,60")
  step(60, "@130,60")
  assert(state.pod.x > Rules.PAD * T, "x is " .. state.pod.x)
  assert(row() == 6)
end)

test("the moment of the first press chooses the underground", function()
  step(1, "down")
  local one = table.concat(state.kind)
  assert(#one == W * Rules.DEPTH)
  assert(state.seed ~= 0)
end)

-- ---- Digging and flying

test("deeper earth takes longer, and a better drill is faster", function()
  begin(150)
  local function time_at(r)
    fill(1, 150, Rules.EARTH)
    shaft(r)
    local before = event_count("dig")
    for n = 1, 400 do
      step(1, "down")
      if event_count("dig") > before then return n end
    end
  end
  local soft, hard = time_at(10), time_at(40)
  assert(hard > soft * 1.8, soft .. " and " .. hard)
  level("drill", 3)
  assert(time_at(40) < hard / 2)
end)

test("it digs sideways, and up only with the crown drill", function()
  begin()
  shaft(10)
  step(80, "right")
  assert(Land.kind(Rules.PAD + 1, 10) == Rules.OPEN and row() == 10)
  step(60, "up")
  assert(Land.kind(Land.cell(state.pod.x, state.pod.y - T)) == Rules.EARTH, "dug up without the drill")
  level("crown", 1)
  step(120, "up")
  assert(row() < 10, "row " .. row())
end)

test("stones and paving cannot be dug", function()
  begin()
  shaft(5)
  put("kind", Rules.PAD, 6, Rules.STONE)
  step(120, "down")
  assert(Land.kind(Rules.PAD, 6) == Rules.STONE and row() == 5)
  put("kind", Rules.PAD, 6, Rules.WALL)
  step(120, "down")
  assert(row() == 5)
end)

test("a full hold climbs more slowly", function()
  local function climb(load)
    begin()
    shaft(50)
    level("hold", 4)
    state.pod.load = load
    step(90, "up")
    return 50 * T - state.pod.y
  end
  local light = climb({})
  step(1)
  local heavy = climb({ 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1 })
  assert(heavy < light * 0.75, heavy .. " and " .. light)
end)

test("the mark on the air bar is enough to get home straight up", function()
  for _, r in ipairs({ 20, 55 }) do
    begin(90)
    shaft(r)
    local need = require("pod").home_air()
    state.pod.air = need
    assert(until_phase("reel", 2000, "up"), "not home from row " .. r)
    assert(state.pod.breath == Rules.BREATH, "it was out of air")
    until_phase("shop", 60)
    step(20)
    step(2, "down")
    step(1)
  end
end)

-- ---- Finds, the hold and the shop

test("finds go into the hold and are sold at home", function()
  begin()
  put("find", Rules.PAD, 2, 3)
  step(70, "down")
  assert(#state.pod.load == 1, "has " .. #state.pod.load)
  state.pod.flown = true
  assert(until_phase("shop", 400, "up"))
  assert(state.money == Rules.FINDS[3].worth and #state.pod.load == 0)
end)

test("a full hold swaps for what is worth more, and leaves what is worth less", function()
  begin()
  shaft(5)
  state.pod.load = { 2, 2, 1, 2, 2, 2 }
  put("find", Rules.PAD, 6, 3)
  step(30, "down")
  assert(#state.pod.load == 6 and state.pod.load[6] == 3)
  assert(#state.loose == 1 and state.loose[1].find == 1)
  state.pod.load = { 9, 9, 9, 9, 9, 9 }
  put("find", Rules.PAD, row() + 1, 1)
  step(40, "down")
  for _, id in ipairs(state.pod.load) do assert(id == 9) end
end)

test("dropping makes the pod lighter, and the balloon sends everything once", function()
  begin()
  shaft(20)
  state.pod.load = { 1, 3, 2 }
  step(1, "b")
  assert(#state.pod.load == 2 and event_count("drop") == 1)
  step(1)
  level("balloon", 1)
  state.pod.balloon = true
  step(1, "b")
  assert(#state.pod.load == 0 and state.parcel)
  step(300)
  assert(event_count("parcel") == 1 and state.money == 13 + 8, "money " .. state.money)
end)

test("buying needs the money, by key and by touch", function()
  begin()
  shaft(3)
  assert(until_phase("shop", 300, "up"))
  step(20)
  state.pick, state.money = 1, 10
  step(1, "a")
  assert(state.has.tank == 0 and event_count("cannot") == 1)
  step(1)
  state.money = 100
  step(1, "a")
  assert(state.has.tank == 1 and state.money == 70)
  step(1)
  step(1, "@250,200")
  assert(state.has.drill == 1, "the second card")
  step(1)
  step(1, "@180,450")
  assert(state.phase == "dig")
end)

test("holding up on the way home buys nothing and does not leave again", function()
  begin()
  shaft(3)
  state.money = 500
  assert(until_phase("shop", 300, "up"))
  step(120, "up")
  assert(state.phase == "shop" and state.money == 500)
end)

-- ---- Staying below, and echoes

test("no air is not the end at once, and then the digger stays below", function()
  begin()
  shaft(30)
  state.pod.air, state.pod.load = 0.1, { 4, 5 }
  local name = state.digger.name
  step(120)
  assert(state.phase == "dig", "there is time to hold one's breath")
  assert(until_phase("lost", 400))
  assert(#state.wrecks == 1 and state.wrecks[1].name == name and #state.wrecks[1].load == 2)
  assert(until_phase("dig", 300))
  assert(state.digger.name ~= name and #state.pod.load == 0 and state.pod.air > 40)
end)

test("the echo goes the same way and ends where the digger is", function()
  begin()
  step(200, "down")
  step(150, "right")
  local x, y = state.pod.x, state.pod.y
  lose()
  local echo = state.echoes[1]
  assert(echo.kind == "lost" and #echo.path > 10)
  -- The next one flies down the same tunnel. The echo leads, and never gets far away.
  local most = 0
  for _ = 1, 400 do
    step(1, state.pod.y < y - 20 and "down" or "right")
    most = math.max(most, math.abs(echo.x - state.pod.x) + math.abs(echo.y - state.pod.y))
    if #state.wrecks == 0 then break end
  end
  assert(#state.wrecks == 0, "did not get there: " .. state.pod.x .. "," .. state.pod.y .. " of " .. x .. "," .. y .. " " .. state.phase)
  assert(most < 130, "the echo was " .. most .. " away")
  assert(math.abs(state.pod.x - x) < 40)
end)

test("an echo waits for whoever leaves it", function()
  begin()
  step(400, "down")
  lose()
  step(120)
  local before = state.echoes[1].at
  shaft(2)
  state.pod.x = 40
  step(200)
  assert(state.echoes[1].at < before + 12)
  assert(not state.shared)
end)

test("air lasts longer next to an echo", function()
  begin()
  step(400, "down")
  lose()
  step(40, "down")
  assert(state.shared)
  state.wrecks = {}
  local air = state.pod.air
  step(30)
  local near = air - state.pod.air
  state.echoes = {}
  step(1)
  air = state.pod.air
  step(30)
  local alone = air - state.pod.air
  assert(near < alone * 0.5, near .. " and " .. alone)
end)

test("bringing somebody home brings the load, air, thanks and the crew member", function()
  begin()
  shaft(20)
  local name = state.digger.name
  state.pod.load = { 3, 3 }
  lose()
  state.pod.x, state.pod.y = state.wrecks[1].x, state.wrecks[1].y
  state.pod.air, state.pod.flown = 10, true
  step(1)
  assert(event_count("rescue") == 1 and #state.pod.load == 2 and #state.echoes == 0)
  assert(state.pod.air > 29)
  assert(until_phase("shop", 900, "up"))
  assert(state.money == 26 + Rules.THANKS[1], "money " .. state.money)
  assert(state.crew[#state.crew].name == name and state.saved == 1)
end)

test("whoever is aboard when a trip ends badly is not forgotten", function()
  begin()
  shaft(20)
  state.aboard = { { name = "Pim", color = "#ffffff", layer = 1 } }
  lose()
  assert(#state.wrecks == 2 and #state.aboard == 0)
end)

test("at most three lost trips are walked, but everybody still waits", function()
  begin()
  for n = 1, 5 do
    shaft(10 + n * 5)
    step(5)
    lose()
  end
  assert(#state.wrecks == 5 and #state.echoes == 3, #state.wrecks .. " and " .. #state.echoes)
end)

-- ---- Doors

local function at_door(n)
  local d = state.doors[n]
  state.pod.x, state.pod.y, state.pod.vy = (d.c - 0.5) * T, (d.row - 1) * T - 12, 0
  state.pod.air, state.pod.flown, state.dig = 40, true, nil
end

test("one knock is not enough for the first door, but the echo knocks along next time", function()
  step(3, "down")
  step(1)
  at_door(1)
  step(1)
  step(1, "a")
  step(200)
  assert(state.doors[1].shut and event_count("wants_more") == 1)
  assert(#state.echoes == 1 and state.echoes[1].kind == "knock")
  step(1)
  step(1, "a")
  step(200)
  assert(#state.echoes == 1 and state.doors[1].shut, "the same trip counts once")
  state.pod.y, state.pod.vy = -10, 0
  assert(until_phase("shop", 100))
  step(20)
  step(2, "down")
  step(1)
  at_door(1)
  step(60)
  assert(math.abs(state.echoes[1].x - state.pod.x) < 60, "the echo is at the door")
  step(1, "a")
  step(240)
  assert(not state.doors[1].shut and event_count("door1") == 1 and #state.echoes == 0)
  step(60, "down")
  assert(row() > state.doors[1].row + 1)
end)

test("a knock counts even if the digger does not come home", function()
  step(3, "down")
  step(1)
  at_door(2)
  step(1, "a")
  step(120)
  lose()
  local kinds = {}
  for _, e in ipairs(state.echoes) do kinds[e.kind] = (kinds[e.kind] or 0) + 1 end
  assert(kinds.knock == 1 and kinds.lost == 1)
end)

test("behind the last door the game ends, and then begins again", function()
  step(3, "down")
  step(1)
  state.echoes = {}
  for i = 1, 2 do state.echoes[i] = { kind = "knock", door = 2, name = "A", color = "#ffffff", path = { 1001000, 1001010 }, at = 1, x = 0, y = 0, there = false } end
  at_door(2)
  step(1, "a")
  step(400)
  assert(event_count("opened") == 1)
  assert(until_phase("end", 400))
  step(905)
  step(1, "a")
  assert(state.phase == "wait" and state.trips == 0 and state.money == 0)
end)

-- ---- Dangers

test("a stone falls once it is undermined, and hurts", function()
  begin()
  shaft(12)
  put("kind", Rules.PAD, 4, Rules.LOOSE)
  put("kind", Rules.PAD, 5, Rules.EARTH)
  Land.open(Rules.PAD, 5)
  local air = state.pod.air
  step(30)
  assert(event_count("loosen") == 1 and event_count("shatter") == 0, "it shakes first")
  step(120)
  assert(event_count("hurt_stone") == 1 and event_count("shatter") == 1)
  assert(state.pod.air < air - 9)
  assert(Land.kind(Rules.PAD, 5) == Rules.OPEN, "it never blocks the way home")
end)

test("bad air rises, thins out and uses up air", function()
  begin(70)
  shaft(40)
  for c = 3, 10 do
    for r = 40, 41 do
      put("kind", c, r, Rules.OPEN)
      put("gas", c, r, 8)
    end
  end
  step(30)
  assert(Land.gas(9, 40) == 8, "shut in, it stays")
  Land.open(11, 40)
  local air = state.pod.air
  step(60)
  assert(state.pod.air < air - 2, "lost " .. air - state.pod.air)
  state.pod.air = 900
  step(1200)
  local left = 0
  for r = 26, 41 do for c = 1, W do left = left + Land.gas(c, r) end end
  assert(left == 0, "left " .. left)
end)

test("water runs down into what is dug, and none gets lost", function()
  begin(96)
  shaft(80)
  for c = 13, 16 do
    put("kind", c, 78, Rules.OPEN)
    put("water", c, 78, 8)
  end
  local function sum()
    local n = 0
    for r = 63, 96 do for c = 1, W do n = n + Land.water(c, r) end end
    return n
  end
  assert(sum() == 32)
  Land.open(12, 78)
  Land.open(13, 79)
  step(200)
  assert(sum() == 32, "there is " .. sum())
  assert(Land.water(12, 80) > 0 and state.pod.wet)
end)

test("a worm goes to the noise and not to the pod", function()
  begin(150)
  shaft(110)
  step(1)
  state.worms = { { x = 60.0, y = 110.0 * T, dir = 0, mode = "roam", tx = 60.0, ty = 110.0 * T, time = 0, shy = 0, trail = {} } }
  state.noise = { x = 200.0, y = 104.0 * T, reach = 15, time = 5 }
  step(200)
  local w = state.worms[1]
  assert(event_count("heard") == 1)
  assert(event_count("hurt_worm") == 0)
  assert(w.x > 90, "it is at " .. w.x)
  assert(state.changed > 0, "it digs on its way")
end)

test("a worm takes air and a find", function()
  begin(150)
  shaft(110)
  state.pod.load = { 10, 10 }
  state.worms = { { x = state.pod.x, y = state.pod.y, dir = 0, mode = "roam", tx = 60.0, ty = 110.0 * T, time = 0, shy = 0, trail = {} } }
  step(2)
  assert(event_count("hurt_worm") == 1 and #state.pod.load == 1)
end)

test("vents burn in a steady beat, and the frost coat helps", function()
  local function burn(cool)
    begin(168)
    shaft(150)
    level("cool", cool)
    put("kind", Rules.PAD, 151, Rules.VENT)
    state.vents = { { c = Rules.PAD, r = 151, time = 0 } }
    state.time = 0
    state.pod.air = 40
    local before = event_count("hurt_fire")
    step(190)
    assert(event_count("hurt_fire") == before, "it glows before it burns")
    local air = state.pod.air
    step(60)
    return air - state.pod.air
  end
  local hot = burn(0)
  state.phase = "wait"
  local cool = burn(1)
  assert(hot > 20 and cool < 10, hot .. " and " .. cool)
end)

test("the hard knock breaks stones and frees what is in them", function()
  begin()
  shaft(10)
  put("kind", Rules.PAD + 1, 10, Rules.STONE)
  put("find", Rules.PAD + 1, 10, 3)
  step(1, "a")
  assert(Land.kind(Rules.PAD + 1, 10) == Rules.STONE)
  step(60)
  level("hard", 1)
  step(1, "a")
  assert(Land.kind(Rules.PAD + 1, 10) == Rules.OPEN and event_count("break") == 1)
end)

-- ---- Every underground can be finished

test("40 undergrounds have a way to each door, a keepsake in each layer and enough to earn", function()
  for seed = 1, 40 do
    step(1) -- each has the work of one tick
    Land.make(seed * 7919)
    local ok, door = Land.passable()
    assert(ok, "seed " .. seed .. ": no way to door " .. tostring(door))
    local worth, keep = 0, 0
    for r = 1, Rules.DEPTH do
      for c = 1, W do
        local id = Land.find(c, r)
        if id >= Rules.FIRST_KEEP then keep = keep + 1 end
        if id > 0 and Land.can_dig(c, r) then worth = worth + Rules.FINDS[id].worth end
      end
    end
    assert(keep == 5, "seed " .. seed .. " has " .. keep .. " keepsakes")
    assert(worth > 25000, "seed " .. seed .. " is worth " .. worth)
  end
end)

test("the first shaft has no stones and two finds, and stones and ceilings say why nothing happens", function()
  for seed = 1, 20 do
    Land.make(seed * 7919)
    for r = 1, 14 do assert(Land.kind(Rules.PAD, r) ~= Rules.STONE and Land.kind(Rules.PAD, r) ~= Rules.LOOSE) end
    step(1)
  end
  begin()
  shaft(3)
  Land.set(state.kind, Rules.PAD, 4, Rules.STONE)
  step(40, "down")
  assert(state.hints.stone, "the stone")
  Land.set(state.kind, Rules.PAD, 1, Rules.EARTH)
  step(90, "up")
  assert(state.hints.ceiling, "the ceiling")
end)

test("steering away stops the drill, and up finds a shaft one cell away", function()
  begin()
  shaft(4)
  state.kind[4] = string.rep("1", W)
  for c = Rules.PAD, Rules.PAD + 2 do put("kind", c, 4, Rules.OPEN) end
  step(4, "down")
  assert(state.dig and state.dig.aim == "down")
  step(12, "up")
  assert(not state.dig and Land.kind(Rules.PAD, 5) == Rules.EARTH, "it backed out")
  state.pod.x, state.pod.y, state.pod.vx, state.pod.vy = (Rules.PAD + 0.5) * T, 4 * T - 12, 0, 0
  assert(until_phase("reel", 200, "up"), "up into the shaft beside it")

  -- Up and to the side at once goes along the ceiling and into the shaft, without digging.
  begin()
  shaft(4)
  for c = Rules.PAD, Rules.PAD + 4 do put("kind", c, 4, Rules.OPEN) end
  state.pod.x = (Rules.PAD + 3.5) * T
  assert(until_phase("reel", 300, "up+left"), "home with one hold")
  assert(Land.kind(Rules.PAD - 1, 3) == Rules.EARTH and Land.kind(Rules.PAD - 1, 2) == Rules.EARTH)
end)

test("the same seed makes the same underground", function()
  Land.make(5)
  local one = table.concat(state.kind) .. table.concat(state.find)
  step(1)
  Land.make(6)
  assert(one ~= table.concat(state.kind) .. table.concat(state.find))
  step(1)
  Land.make(5)
  assert(one == table.concat(state.kind) .. table.concat(state.find))
end)
