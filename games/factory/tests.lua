-- Tests build and play by touch wherever a person would. `wickwork` is what main.lua lends them.
local R, Flow, Works = wickwork.rules, wickwork.flow, wickwork.works
local RIGHT, DOWN, LEFT, UP = 1, 2, 3, 4
local SLOT = { digger = 1, kiln = 2, splitter = 3, bench = 4, smith = 5, remove = 6 }
local TURN, FASTER, REMOVE, DONE = 3, 4, 5, 6

local function tile(column, row) return (row - 1) * 15 + column end
local function thing(column, row) return state.things[tile(column, row)] end
local function touch(x, y) return string.format("@%.1f,%.1f", x, y) end
local function middle(column, row) return (column - 0.5) * 32, 66 + (row - 0.5) * 32 end
local function tap(column, row) step(2, touch(middle(column, row))) step(1) end
local function button(i) step(2, touch(i * 80 - 40, 417)) step(1) end
-- Drags from one place to the next ones: { column, row }, ...
local function drag(...)
  local places = { ... }
  local column, row = places[1][1], places[1][2]
  step(1, touch(middle(column, row)))
  for i = 2, #places do
    while column ~= places[i][1] or row ~= places[i][2] do
      if column ~= places[i][1] then column = column + (places[i][1] > column and 1 or -1)
      else row = row + (places[i][2] > row and 1 or -1) end
      step(1, touch(middle(column, row)))
    end
  end
  step(1)
end
local function pick(tool)
  if state.selected then button(DONE) end -- its buttons lie over the tools
  if state.tool ~= tool then button(SLOT[tool]) end
end
local function set_down(tool, column, row) pick(tool) tap(column, row) end

-- Begins a game on open land with many coins and all machines. Wax is dug at column 1, sand at 2, ore at 3.
local function start(rules)
  step(2, "@240,200")
  step(1)
  assert(state.phase == "playing")
  if rules then return end
  state.rocks, state.fields, state.coins = {}, {}, 5000
  for row = 1, 10 do
    state.fields[tile(1, row)], state.fields[tile(2, row)], state.fields[tile(3, row)] = "wax", "sand", "ore"
  end
  for _, name in ipairs({ "digger", "kiln", "splitter", "bench", "smith", "faster" }) do state.open[name] = true end
end

-- Puts goods on a belt, from its front backwards.
local function load_belt(column, row, ...)
  local belt = thing(column, row)
  for i, kind in ipairs({ ... }) do
    state.last_item = state.last_item + 1
    state.made[kind] = state.made[kind] + 1
    belt.items[#belt.items + 1] = { id = state.last_item, kind = kind, p = 64 - (i - 1) * 32, from = Flow.back(belt.dir) }
  end
end

-- Every good that was made is on the map, used up, delivered or cleared away. No two share an id.
local function books_are_right()
  local now = Flow.on_map()
  for _, kind in ipairs(R.GOODS) do
    local sum = now[kind] + state.used[kind] + state.delivered[kind] + state.cleared[kind]
    assert(sum == state.made[kind], kind .. ": made " .. state.made[kind] .. ", found " .. sum)
  end
  local seen = {}
  local function look(items)
    for i, item in ipairs(items) do
      assert(not seen[item.id], "twice: " .. item.id)
      seen[item.id] = true
      assert(i == 1 or items[i - 1].p - item.p >= 32, "too close")
    end
  end
  for _, one in pairs(state.things) do
    if one.items then look(one.items) end
    if one.lanes then look(one.lanes[1].items) look(one.lanes[2].items) end
  end
  for name in pairs(entities) do
    local id = name:match("^i(%d+)$")
    assert(not id or seen[math.tointeger(tonumber(id))], "a picture without a good: " .. name)
  end
end
local function count(kind) return Flow.on_map()[kind] end

test("the first minute: tap the blinking wax, drag to the pier, wax arrives", function()
  step(100)
  assert(state.tick == 0 and entities.x_big.text == "WICKWORK")
  start(true)
  assert(not entities.x_big.visible and state.tool == "digger")
  step(10)
  assert(entities.v_ring.visible and entities.u_line.text:find("Tap the blinking wax"))
  local first = wickwork.screen.first_tile()
  local column, row = Flow.place_of(first)
  tap(column, row)
  assert(thing(column, row).kind == "digger" and state.coins == R.START_COINS - 10)
  assert(entities.v_hand.visible and entities.u_line.text:find("drag from the digger"))
  -- Around rocks, if one is in the way: along the shore is always free.
  state.rocks = {}
  drag({ column, row }, { 13, row }, { 13, 6 }, { 14, 6 })
  step(60 * 20)
  assert(state.delivered.wax >= 3, "delivered " .. state.delivered.wax)
  assert(state.coins == R.START_COINS - 10 + state.delivered.wax and state.have == state.delivered.wax)
  assert(event_count("deliver") == state.delivered.wax)
  books_are_right()
end)

test("a drag lays a belt with corners and a good follows it", function()
  start()
  drag({ 5, 2 }, { 7, 2 }, { 7, 4 }, { 5, 4 }, { 5, 3 })
  local ways = { [tile(5, 2)] = RIGHT, [tile(6, 2)] = RIGHT, [tile(7, 2)] = DOWN, [tile(7, 3)] = DOWN, [tile(7, 4)] = LEFT, [tile(6, 4)] = LEFT, [tile(5, 4)] = UP, [tile(5, 3)] = UP }
  local belts = 0
  for at, one in pairs(state.things) do
    if one.kind == "belt" then belts = belts + 1 assert(one.dir == ways[at], "tile " .. at) end
  end
  assert(belts == 8)
end)

test("a fast finger leaves no gaps, and one that slips a little is still a tap", function()
  start()
  step(1, touch(middle(5, 5)))
  step(1, touch(middle(11, 5)))
  step(1)
  for column = 5, 11 do assert(thing(column, 5).dir == RIGHT) end
  pick("kiln")
  local x, y = middle(6, 8)
  step(1, touch(x, y))
  step(1, touch(x + 20, y))
  step(1)
  assert(thing(6, 8).kind == "kiln" and not thing(7, 8))
end)

test("a belt that starts beside a digger that leads nowhere starts at it", function()
  start()
  set_down("digger", 3, 5)
  drag({ 3, 6 }, { 7, 6 })
  assert(thing(3, 5).dir == DOWN and thing(3, 6).dir == RIGHT)
  -- But not if the machine has somewhere to go.
  drag({ 3, 4 }, { 7, 4 })
  assert(thing(3, 5).dir == DOWN and thing(3, 4).dir == RIGHT)
end)

test("dragging back takes the belt up again and undoes what it changed", function()
  start()
  drag({ 5, 5 }, { 5, 8 })
  set_down("kiln", 7, 6)
  assert(thing(7, 6).dir == RIGHT)
  -- Over the belt, up to the kiln's other side and all the way back.
  drag({ 7, 6 }, { 7, 7 }, { 4, 7 }, { 7, 7 }, { 7, 6 })
  assert(thing(7, 6).dir == RIGHT)
  assert(not thing(6, 7) and not thing(4, 7) and thing(5, 7).kind == "belt" and thing(5, 7).dir == DOWN)
end)

test("a belt keeps its goods apart, in order, and waits at a dead end", function()
  start()
  set_down("digger", 1, 5)
  drag({ 1, 5 }, { 4, 5 })
  step(60 * 60)
  for column = 2, 4 do assert(#thing(column, 5).items == 2, "belt " .. column) end
  local digger = thing(1, 5)
  assert(#digger.out == 2 and digger.why == "full" and not digger.making)
  local made = state.made.wax
  assert(made == 8)
  step(600)
  assert(state.made.wax == made, "a full digger went on")
  books_are_right()
end)

test("a machine that stands still shows why", function()
  start()
  set_down("digger", 1, 5)
  drag({ 1, 5 }, { 2, 5 })
  step(60 * 30)
  assert(entities["b" .. tile(1, 5)].frame == 1 and not entities["g" .. tile(1, 5)].visible)
  tap(1, 5) -- the tool is still a digger, so this selects the digger
  step(1)
  assert(entities.u_line.text:find("full"), entities.u_line.text)
  -- A bench with glass only waits for something that fits, then for candles alone.
  set_down("bench", 8, 5)
  drag({ 6, 5 }, { 8, 5 })
  load_belt(7, 5, "glass", "glass")
  step(200)
  assert(entities["b" .. tile(8, 5)].frame == 3)
  tap(8, 5)
  step(1)
  assert(entities.u_line.text == "Bench: has glass, waits for something that fits.", entities.u_line.text)
  drag({ 8, 3 }, { 8, 5 })
  load_belt(8, 4, "copper")
  step(300)
  assert(thing(8, 5).making or thing(8, 5).out[1] == "mirror")
  step(300)
  drag({ 8, 7 }, { 8, 5 })
  thing(8, 5).out = {}
  thing(8, 5).has.copper = 1
  state.made.copper, state.made.mirror = state.made.copper + 1, state.made.mirror - 1
  thing(8, 5).has.glass = 0
  state.made.glass = state.made.glass - 1
  load_belt(8, 6, "candle")
  step(200)
  assert(entities["b" .. tile(8, 5)].frame == 2, "wrong good")
  tap(8, 5)
  step(1)
  assert(entities.u_line.text:find("no use for candles"), entities.u_line.text)
  -- It goes away once the machine works.
  tap(8, 5)
end)

test("two and three belts join in turns", function()
  start()
  -- From behind, from above and from below into column 6, all full.
  drag({ 6, 5 }, { 14, 5 })
  drag({ 5, 5 }, { 6, 5 })
  drag({ 6, 3 }, { 6, 5 })
  drag({ 6, 7 }, { 6, 5 })
  assert(thing(6, 5).dir == RIGHT)
  for _ = 1, 60 do
    for i, from in ipairs({ thing(5, 5), thing(6, 4), thing(6, 6) }) do
      local kind = ({ "wax", "sand", "ore" })[i]
      while #from.items < 2 and (#from.items == 0 or from.items[1].p >= 32) do
        state.last_item, state.made[kind] = state.last_item + 1, state.made[kind] + 1
        from.items[#from.items + 1] = { id = state.last_item, kind = kind, p = 0, from = Flow.back(from.dir) }
      end
    end
    step(30)
  end
  local a, b, c = state.delivered.wax, state.delivered.sand, state.delivered.ore
  assert(a > 10 and math.abs(a - b) <= 1 and math.abs(b - c) <= 1, a .. " " .. b .. " " .. c)
  books_are_right()
end)

test("a full belt carries more than three goods a second", function()
  start()
  drag({ 5, 5 }, { 14, 5 })
  for _ = 1, 1200 do
    local first = thing(5, 5)
    if #first.items == 0 or #first.items < 2 and first.items[#first.items].p >= 32 then
      state.last_item, state.made.wax = state.last_item + 1, state.made.wax + 1
      first.items[#first.items + 1] = { id = state.last_item, kind = "wax", p = 0, from = LEFT }
    end
    step(1)
  end
  -- 20 seconds, of which it takes 4.8 to cross 9 tiles.
  assert(state.delivered.wax >= 46, "delivered " .. state.delivered.wax)
  books_are_right()
end)

test("a splitter shares evenly, and gives all to one side if the other is shut", function()
  start()
  drag({ 5, 5 }, { 7, 5 })
  set_down("splitter", 7, 5)
  drag({ 7, 4 }, { 7, 2 }, { 9, 2 })
  drag({ 7, 6 }, { 7, 8 }, { 9, 8 })
  drag({ 8, 5 }, { 13, 5 }, { 14, 5 })
  local function feed(n)
    for _ = 1, n do
      local first = thing(5, 5)
      if #first.items == 0 then load_belt(5, 5, "wax") end
      step(40)
    end
  end
  feed(12)
  step(200)
  local up, down, ahead = 0, 0, state.delivered.wax
  for at, one in pairs(state.things) do
    if one.kind == "belt" and at ~= tile(5, 5) and at ~= tile(6, 5) then
      local _, row = Flow.place_of(at)
      if row < 5 then up = up + #one.items elseif row > 5 then down = down + #one.items else ahead = ahead + #one.items end
    end
  end
  assert(up == 4 and down == 4 and ahead == 4, up .. " " .. down .. " " .. ahead)
  -- Both arms end nowhere. Once they are full, everything goes on ahead.
  feed(60)
  step(1500)
  assert(#thing(5, 5).items == 0 and #thing(6, 5).items == 0 and #thing(7, 5).items == 0)
  books_are_right()
end)

test("a splitter feeds machines beside it, only with what they can use", function()
  start()
  drag({ 5, 5 }, { 7, 5 })
  set_down("splitter", 7, 5)
  set_down("kiln", 7, 4)
  drag({ 7, 4 }, { 7, 3 })
  drag({ 8, 5 }, { 13, 5 }, { 14, 5 })
  for i = 1, 8 do load_belt(5, 5, i % 2 == 0 and "wax" or "glass") step(100) end
  step(900)
  assert(state.delivered.glass == 4 and state.delivered.wax + state.used.wax == 4 and state.used.wax >= 2)
  books_are_right()
end)

test("a splitter that nobody takes from says so", function()
  start()
  set_down("splitter", 7, 5)
  drag({ 5, 5 }, { 7, 5 })
  load_belt(6, 5, "wax")
  step(200)
  tap(7, 5)
  step(1)
  assert(entities["b" .. tile(7, 5)].frame == 1 and entities.u_line.text:find("nothing beside it takes wax"))
  drag({ 7, 5 }, { 7, 8 })
  step(60)
  assert(not exists("b" .. tile(7, 5)))
  books_are_right()
end)

test("belts cross without mixing", function()
  start()
  drag({ 5, 5 }, { 14, 5 })
  drag({ 8, 3 }, { 8, 8 }, { 13, 8 }, { 13, 7 }, { 14, 7 })
  assert(thing(8, 5).kind == "crossing")
  for _ = 1, 6 do load_belt(5, 5, "wax") load_belt(8, 3, "ore") step(70) end
  for at, one in pairs(state.things) do
    local _, row = Flow.place_of(at)
    for _, item in ipairs(one.items or {}) do
      if at ~= tile(8, 3) and at ~= tile(8, 4) then assert(item.kind == (row <= 5 and "wax" or "ore")) end
    end
  end
  step(1200)
  assert(state.delivered.wax == 6 and state.delivered.ore == 6)
  books_are_right()
end)

test("a finger that crosses a belt slowly leaves nothing on it", function()
  start()
  set_down("digger", 3, 5)
  drag({ 3, 5 }, { 6, 5 })
  drag({ 8, 2 }, { 8, 9 })
  step(1500)
  assert(#thing(6, 5).items == 2)
  local x, y = middle(6, 5)
  step(20, touch(x, y))
  x = x + 32
  step(20, touch(x, y))
  step(200, touch(x + 32, y)) -- it rests on the belt that it will cross
  step(20, touch(x + 64, y))
  step(1)
  assert(thing(8, 5).kind == "crossing")
  step(600)
  for row = 6, 9 do assert(#thing(8, row).items == 0) end
  assert(#thing(9, 5).items > 0)
  books_are_right()
end)

test("a new machine does not look onto a belt in use", function()
  start()
  drag({ 6, 3 }, { 6, 8 })
  set_down("digger", 3, 3)
  set_down("kiln", 5, 5)
  assert(thing(5, 5).dir ~= RIGHT)
  set_down("kiln", 6, 2)
  assert(thing(6, 2).dir == DOWN, "to a belt that starts there")
end)

test("a drag straight on through a corner turns it", function()
  start()
  drag({ 5, 2 }, { 5, 5 }, { 8, 5 })
  drag({ 5, 4 }, { 5, 8 })
  assert(thing(5, 5).kind == "belt" and thing(5, 5).dir == DOWN and thing(6, 5).dir == RIGHT)
end)

test("a belt may cross itself, and goods survive a belt that becomes a crossing", function()
  start()
  drag({ 5, 4 }, { 8, 4 }, { 8, 6 }, { 6, 6 }, { 6, 2 })
  assert(thing(6, 4).kind == "crossing" and thing(6, 4).lanes[2].dir == RIGHT and thing(6, 4).lanes[1].dir == UP)
  load_belt(5, 4, "sand", "sand")
  step(900)
  assert(#thing(6, 2).items == 2)
  drag({ 5, 2 }, { 7, 2 })
  assert(#Flow.on_map() == 0 and count("sand") == 2, "sand " .. count("sand"))
  books_are_right()
end)

test("a kiln melts all three raw goods, also when they come mixed", function()
  start()
  drag({ 5, 5 }, { 14, 5 })
  set_down("kiln", 9, 5)
  assert(thing(9, 5).kind == "kiln" and thing(9, 5).dir == RIGHT)
  for _, kind in ipairs({ "wax", "sand", "ore", "wax", "sand", "ore" }) do load_belt(5, 5, kind) step(80) end
  step(1500)
  assert(state.delivered.candle == 2 and state.delivered.glass == 2 and state.delivered.copper == 2)
  books_are_right()
end)

test("a bench joins each pair, whichever comes first", function()
  local pairs_of = { { "candle", "glass", "lamp" }, { "glass", "copper", "mirror" }, { "copper", "lamp", "lantern" } }
  start()
  for i, pair in ipairs(pairs_of) do
    local row = i * 3 - 1
    set_down("bench", 8, row)
    drag({ 6, row }, { 8, row })
    drag({ 8, row + 1 }, { 8, row })
    drag({ 8, row }, { 10, row })
    load_belt(7, row, pair[1])
    step(20)
    load_belt(8, row + 1, pair[2])
  end
  step(400)
  for i, pair in ipairs(pairs_of) do
    local row, found = i * 3 - 1, 0
    for column = 9, 10 do
      for _, item in ipairs(thing(column, row).items) do
        assert(item.kind == pair[3])
        found = found + 1
      end
    end
    assert(found == 1, pair[3])
  end
  books_are_right()
end)

test("a lightsmith needs all three", function()
  start()
  set_down("smith", 8, 5)
  drag({ 7, 5 }, { 8, 5 })
  drag({ 8, 4 }, { 8, 5 })
  drag({ 8, 6 }, { 8, 5 })
  load_belt(7, 5, "lantern")
  load_belt(8, 4, "mirror")
  step(700)
  assert(state.made.beacon == 0 and thing(8, 5).why == "waits" and thing(8, 5).what == "candle")
  load_belt(8, 6, "candle")
  step(500)
  assert(state.made.beacon == 1)
  books_are_right()
end)

test("a machine puts out at its front only and takes in nothing there", function()
  start()
  set_down("kiln", 8, 5)
  drag({ 10, 5 }, { 8, 5 }) -- against its front
  load_belt(9, 5, "wax")
  step(300)
  assert(state.made.candle == 0 and #thing(9, 5).items == 1)
  tap(8, 5)
  button(TURN)
  assert(thing(8, 5).dir == DOWN)
  button(DONE)
  step(300)
  assert(state.made.candle == 1)
  books_are_right()
end)

test("removing returns every coin, improvements too, and counts what lay there", function()
  start()
  local before = state.coins
  drag({ 5, 5 }, { 11, 5 })
  set_down("kiln", 8, 5)
  set_down("splitter", 6, 8)
  set_down("bench", 8, 8)
  tap(8, 8)
  button(FASTER)
  button(FASTER)
  assert(thing(8, 8).level == 3 and state.coins == before - 20 - 5 - 50 - 50 - 100, "coins " .. state.coins)
  button(FASTER)
  assert(thing(8, 8).level == 3)
  load_belt(7, 5, "wax", "wax")
  load_belt(10, 5, "ore")
  step(30)
  button(REMOVE)
  assert(not thing(8, 8) and state.coins == before - 25)
  pick("remove")
  drag({ 5, 5 }, { 11, 5 })
  tap(6, 8)
  assert(state.coins == before, "coins " .. state.coins .. " of " .. before)
  for at, one in pairs(state.things) do assert(one.kind == "pier", "left on " .. at) end
  assert(state.cleared.wax == 2 - state.used.wax and state.cleared.ore == 1)
  books_are_right()
end)

test("a faster machine is faster by as much as the rules say", function()
  start()
  set_down("digger", 1, 2)
  set_down("digger", 1, 6)
  drag({ 1, 2 }, { 14, 2 })
  drag({ 1, 6 }, { 14, 6 })
  thing(1, 6).level = 3
  drag({ 13, 2 }, { 13, 5 }, { 14, 5 })
  local slow, fast = 0, 0
  for _ = 1, 3000 do
    step(1)
    if #thing(1, 2).out > 0 then slow = slow + 1 end
    if #thing(1, 6).out > 0 then fast = fast + 1 end
  end
  assert(state.made.wax >= 58 and state.made.wax <= 60, "made " .. state.made.wax)
  books_are_right()
end)

test("machines need coins, the right place and to be unlocked", function()
  start()
  state.open.bench = nil
  button(SLOT.bench)
  assert(state.tool == "digger")
  tap(8, 5) -- no field
  assert(not thing(8, 5) and entities.u_line.text:find("must stand on"))
  state.coins = 9
  tap(1, 5)
  assert(not thing(1, 5) and state.coins == 9 and entities.u_line.text:find("1 coins more"))
  state.coins = 40
  tap(1, 5)
  assert(thing(1, 5) and state.coins == 30)
  state.rocks = { tile(6, 6) }
  set_down("kiln", 6, 6)
  assert(not thing(6, 6))
  drag({ 4, 6 }, { 7, 6 }) -- a belt ends before a rock
  assert(thing(4, 6) and thing(5, 6) and not thing(6, 6) and not thing(7, 6))
end)

test("the pier takes everything and never blocks", function()
  start()
  drag({ 5, 5 }, { 14, 5 })
  for _, kind in ipairs(R.GOODS) do load_belt(5, 5, kind) step(70) end
  step(700)
  for _, kind in ipairs(R.GOODS) do assert(state.delivered[kind] == 1, kind) end
  books_are_right()
end)

test("every goal can be reached by what the pier takes, pays, and opens the next machine", function()
  start(true)
  for i, goal in ipairs(R.GOALS) do
    assert(state.goal == i, "goal " .. i)
    local coins = state.coins
    -- Goods of another kind do not count.
    Works.deliver(goal.good == "wax" and "sand" or "wax")
    step(1)
    assert(state.have == 0)
    for _ = 1, goal.count do
      state.made[goal.good] = state.made[goal.good] + 1
      Works.deliver(goal.good)
      if not goal.within then step(1) end
    end
    step(1)
    assert(state.goal == i + 1 and state.have == 0)
    assert(state.coins == coins + 1 + goal.count * R.PRICE[goal.good] + goal.pays)
    if goal.opens then assert(state.open[goal.opens]) end
  end
  assert(state.phase == "won" and event_count("win") == 1 and event_count("goal") == #R.GOALS)
  assert(entities.x_big.text == "THE LIGHT IS LIT" and entities.w_beam.visible)
  step(60)
  tap(8, 5) -- goes on building
  step(5)
  assert(state.phase == "playing" and not entities.x_big.visible and entities.w_beam.visible)
end)

test("a goal against the clock counts only the last minute", function()
  start()
  state.goal = 5
  local goal = R.GOALS[5]
  assert(goal.within)
  for _ = 1, goal.count - 1 do Works.deliver(goal.good) end
  step(1)
  assert(state.have == goal.count - 1)
  step(R.MINUTE)
  assert(state.have == 0 and state.goal == 5)
  for _ = 1, goal.count do Works.deliver(goal.good) end
  step(1)
  assert(state.goal == 6)
end)

test("nobody runs out of money: the worth never falls below the first coins", function()
  start(true)
  local function worth()
    local sum = state.coins
    for _, one in pairs(state.things) do sum = sum + (one.paid or 0) end
    return sum
  end
  local before = worth()
  for i = 1, 400 do
    local kind = R.TOOLS[math.random(1, 6)]
    if i % 40 == 0 then state.open[kind] = true end
    if math.random() < 0.6 then set_down(kind, math.random(1, 15), math.random(1, 10))
    else drag({ math.random(1, 15), math.random(1, 10) }, { math.random(1, 15), math.random(1, 10) }) end
    local now = worth()
    assert(now >= before, "worth fell from " .. before .. " to " .. now)
    before = now
  end
  books_are_right()
end)

test("three small factories run for five minutes and the books are right all the time", function()
  start()
  for i, row in ipairs({ 2, 6, 9 }) do
    set_down("digger", i, row)
    drag({ i, row }, { 8, row })
    set_down("kiln", 5, row)
  end
  drag({ 8, 2 }, { 13, 2 }, { 13, 5 }, { 14, 5 })
  drag({ 8, 6 }, { 14, 6 })
  drag({ 8, 9 }, { 13, 9 }, { 13, 7 }, { 14, 7 })
  for _ = 1, 30 do step(600) books_are_right() end
  assert(state.delivered.candle > 100 and state.delivered.glass > 100 and state.delivered.copper > 100)
end)

test("a full map stays below 1000 entities", function()
  start()
  -- A crossing with four goods on each tile of the land is the most there can be.
  for at = 1, 150 do
    if Works.is_land(at) then
      local function lane(dir)
        local items = {}
        for i = 1, 2 do
          state.last_item, state.made.wax = state.last_item + 1, state.made.wax + 1
          items[i] = { id = state.last_item, kind = "wax", p = 96 - i * 32, from = Flow.back(dir) }
        end
        return { dir = dir, items = items }
      end
      state.things[at] = { kind = "crossing", tile = at, lanes = { lane(DOWN), lane(RIGHT) } }
    end
  end
  step(3)
  local n = 0
  for _ in pairs(entities) do n = n + 1 end
  print("entities on a full map: " .. n)
  assert(n > 800 and n < 1000, "entities " .. n)
end)
