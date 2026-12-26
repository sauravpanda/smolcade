-- Tests play by touch wherever a person would. `smolony` is what main.lua lends them.
local PLAYER, RIVAL = 1, 2
local SETTLER, MUSKETEER, PIKEMAN, CAVALRY, HOUSE, BARRACKS, ARMY, IDLE, RETREAT, SHIPMENT = 1, 2, 3, 4, 5, 6, 7, 8, 9, 10

local function press(x, y)
  step(2, string.format("@%.2f,%.2f", x, y))
  step(1)
end
local function button(i) press((i - 1) * 64 + 32, 340) end
local function drag(x1, y1, x2, y2)
  step(1, "@" .. x1 .. "," .. y1)
  step(2, "@" .. x2 .. "," .. y2)
  step(1)
end

-- Starts a match. The rival does nothing unless asked for.
local function start(with_rival)
  press(320, 150)
  assert(state.phase == "playing")
  state.rival_awake = with_rival or false
end

local function own(kind, team)
  local found = {}
  for _, unit in ipairs(state.units) do
    if unit.team == (team or PLAYER) and unit.kind == kind then found[#found + 1] = unit end
  end
  return found
end

local function node(kind)
  local town, best = smolony.town_of(PLAYER), nil
  for _, other in ipairs(state.nodes) do
    if other.kind == kind and (not best or math.abs(other.x - town.x) + math.abs(other.y - town.y)
      < math.abs(best.x - town.x) + math.abs(best.y - town.y)) then best = other end
  end
  return best
end

local function open_place(kind, from_column)
  for column = from_column or 14, 60 do
    for row = 2, 27 do
      if smolony.can_place(kind, column, row) then
        local size = smolony.BUILDINGS[kind].size * 5
        return (column - 1) * 10 + size, 16 + (row - 1) * 10 + size
      end
    end
  end
end

local function give_goods(food, wood, gold)
  local stock = state.sides[PLAYER].stock
  stock.food, stock.wood, stock.gold = food, wood, gold
end

local function clear_soldiers()
  for _, unit in ipairs(state.units) do
    if unit.kind ~= "settler" then unit.health = 0 end
  end
  state.anyone_died = true
  step(1)
end

test("nothing happens before the first tap", function()
  step(300)
  assert(state.phase == "title" and state.tick == 0)
  assert(entities.z_big.visible and entities.z_big.text == "SMOLONY")
  start()
  assert(not entities.z_big.visible)
end)

test("the moment of the first tap changes the map, but both sides are the same", function()
  start()
  local first = state.nodes[1].x .. "," .. state.nodes[3].y .. "," .. state.rocks[1].x .. "," .. state.rocks[5].y
  for i = 1, #state.nodes, 2 do
    local a, b = state.nodes[i], state.nodes[i + 1]
    assert(a.kind == b.kind and a.amount == b.amount and a.x + b.x == 640 and a.y + b.y == 322)
  end
  state.phase = "title"
  step(7)
  press(320, 150)
  assert(first ~= state.nodes[1].x .. "," .. state.nodes[3].y .. "," .. state.rocks[1].x .. "," .. state.rocks[5].y)
end)

test("tapping a settler and then each resource gathers it", function()
  start()
  for i, kind in ipairs({ "food", "wood", "gold" }) do
    local settler, target = own("settler")[i], node(kind)
    press(settler.x, settler.y)
    assert(#state.selected == 1 and state.selected[1] == settler.id)
    press(target.x, target.y)
    assert(settler.order == "gather" and settler.target == target.id)
  end
  local side = state.sides[PLAYER]
  step(2400)
  assert(side.stock.wood > 150 and side.stock.gold > 50)
  assert(side.stock.wood - 150 == node("wood").full - node("wood").amount, "wood comes from the trees")
  -- One settler has worked about 30 seconds on each.
  assert(side.stock.gold - 50 > 8 and side.stock.gold - 50 < 19, side.stock.gold)
end)

test("a settler goes on to the next trees when these are used up", function()
  start()
  local settler, trees = own("settler")[1], node("wood")
  press(settler.x, settler.y)
  press(trees.x, trees.y)
  trees.amount = 1
  step(1500)
  assert(event_count("used up") == 1 and smolony.thing(trees.id) == nil)
  assert(settler.order == "gather" and smolony.thing(settler.target).kind == "wood")
end)

test("a house costs wood, takes a settler's time and makes room", function()
  start()
  local side = state.sides[PLAYER]
  local x, y = open_place("house")
  button(HOUSE)
  assert(state.placing == "house" and side.stock.wood == 150, "aiming is free")
  press(x, y)
  assert(side.stock.wood == 90 and side.spent.wood == 60 and state.placing == nil)
  local _, room = smolony.population(PLAYER)
  assert(room == 10, "no room before it is ready")
  step(2400)
  _, room = smolony.population(PLAYER)
  assert(event_count("built house") == 1 and room == 15, room)
end)

test("a building that everybody left asks for a settler", function()
  start()
  local x, y = open_place("house")
  button(HOUSE)
  press(x, y)
  local house = state.buildings[3]
  for _, settler in ipairs(own("settler")) do settler.order = "idle" end
  state.message_until, state.selected = 0, {}
  step(10)
  assert(entities.u_message.text:find("Nobody is building"), entities.u_message.text)
  local settler = own("settler")[1]
  press(settler.x, settler.y)
  press(x, y)
  assert(settler.order == "build" and settler.target == house.id)
  button(BARRACKS)
  button(ARMY)
  assert(state.placing == nil)
end)

test("a building needs enough wood and an open place", function()
  start()
  local side = state.sides[PLAYER]
  button(HOUSE)
  local town = smolony.town_of(PLAYER)
  press(town.x, town.y)
  assert(state.placing == "house" and side.stock.wood == 150 and #state.buildings == 2)
  button(HOUSE)
  assert(state.placing == nil, "the same button cancels")
  side.stock.wood = 119
  button(BARRACKS)
  assert(state.placing == nil and state.message:find("wood"), state.message)
end)

test("training costs what the button says and takes time", function()
  start()
  local side = state.sides[PLAYER]
  button(SETTLER)
  assert(side.stock.food == 150 and #own("settler") == 5)
  step(16 * 60 - 60)
  assert(#own("settler") == 5)
  step(120)
  assert(#own("settler") == 6)
  assert(own("settler")[6].order == "gather", "new settlers go to work")
  button(MUSKETEER)
  assert(state.message:find("barracks"), "soldiers need a barracks")
  smolony.add_building(PLAYER, "barracks", 20, 14, true)
  for i, kind in ipairs({ "musketeer", "pikeman", "cavalry" }) do
    give_goods(100, 100, 100)
    button(i + 1)
    for _, good in ipairs({ "food", "wood", "gold" }) do
      assert(side.stock[good] == 100 - (smolony.UNITS[kind].cost[good] or 0), kind .. " " .. good)
    end
  end
  give_goods(49, 0, 0)
  button(MUSKETEER)
  assert(side.stock.food == 49 and state.message:find("Not enough"))
end)

test("the population cap counts units in training, and houses raise it to 30 at most", function()
  start()
  local side = state.sides[PLAYER]
  give_goods(9000, 9000, 9000)
  for _ = 1, 9 do button(SETTLER) end
  local people, room = smolony.population(PLAYER)
  assert(people == 10 and room == 10 and side.spent.food == 250, people .. "/" .. room)
  assert(state.message:find("house"), state.message)
  for i = 1, 6 do smolony.add_building(PLAYER, "house", 20 + i * 3, 2, true) end
  people, room = smolony.population(PLAYER)
  assert(room == 30, room)
  for _ = people + 1, 30 do smolony.add_unit(PLAYER, "pikeman", 200, 150) end
  local food = side.stock.food
  button(SETTLER)
  assert(side.stock.food == food and state.message:find("full"), state.message)
end)

-- Six of each at the same distance, in open land. The side that starts left changes.
local function battle(strong, weak)
  start()
  for i = #state.nodes, 1, -1 do state.nodes[i].amount = 1 end
  for left = 1, 2 do
    local teams = { left, 3 - left }
    for side = 1, 2 do
      local kind = side == 1 and strong or weak
      for i = 1, 6 do
        smolony.add_unit(teams[side], kind, (teams[side] == 1 and 285 or 355), 125 + i * 10)
      end
    end
    for _, unit in ipairs(state.units) do
      if unit.kind ~= "settler" then
        unit.order = "attack"
        unit.target = smolony.town_of(3 - unit.team).id
        unit.pace = smolony.UNITS[unit.kind].speed
      end
    end
    for _ = 1, 60 do
      step(30)
      if #own(strong, teams[1]) == 0 or #own(weak, teams[2]) == 0 then break end
    end
    assert(#own(weak, teams[2]) == 0, weak .. " left: " .. #own(weak, teams[2]))
    assert(#own(strong, teams[1]) >= 2, strong .. " left: " .. #own(strong, teams[1]))
    clear_soldiers()
  end
end

test("pikemen beat cavalry", function() battle("pikeman", "cavalry") end)
test("cavalry beat musketeers", function() battle("cavalry", "musketeer") end)
test("musketeers beat pikemen", function() battle("musketeer", "pikeman") end)

test("a full bar offers three cards, and goods arrive by ship", function()
  start()
  local side = state.sides[PLAYER]
  button(SHIPMENT)
  assert(not state.choosing, "nothing to choose yet")
  smolony.add_points(PLAYER, 500)
  step(1)
  assert(#side.offer == 3 and side.points < 10)
  assert(smolony.CARDS[side.offer[1]].goods and smolony.CARDS[side.offer[2]].units)
  local goods = smolony.CARDS[side.offer[1]].goods
  local before = { food = side.stock.food, wood = side.stock.wood, gold = side.stock.gold }
  button(SHIPMENT)
  assert(state.choosing)
  button(2)
  assert(side.offer == nil and side.shipments == 1 and event_count("arrive") == 0)
  step(8 * 60 + 5)
  assert(event_count("arrive") == 1)
  for good, amount in pairs(goods) do assert(side.stock[good] >= before[good] + amount) end
  smolony.add_points(PLAYER, 500)
  step(1)
  assert(side.offer == nil, "the next one takes more points")
end)

test("units come by ship only if there is room", function()
  start()
  local side = state.sides[PLAYER]
  smolony.add_points(PLAYER, 500)
  step(1)
  side.offer[2] = 6 -- three pikemen
  for _ = 1, 3 do smolony.add_unit(PLAYER, "musketeer", 150, 160) end
  button(SHIPMENT)
  button(4)
  assert(side.offer and state.message:find("No room"), state.message)
  clear_soldiers()
  button(4)
  assert(side.offer == nil)
  step(8 * 60 + 5)
  assert(#own("pikeman") == 3)
end)

test("gathering, building and fighting fill the bar", function()
  start()
  local side = state.sides[PLAYER]
  local settler, trees = own("settler")[1], node("wood")
  press(settler.x, settler.y)
  press(trees.x, trees.y)
  step(1500)
  local gathered = side.points
  assert(gathered > 0 and gathered == trees.full - trees.amount)
  button(HOUSE)
  press(open_place("house"))
  step(2400)
  assert(side.points >= gathered + 60, "a house is worth its wood")
  local before = side.points
  smolony.add_unit(RIVAL, "settler", 300, 160).health = 1
  smolony.add_unit(PLAYER, "musketeer", 330, 160)
  step(200)
  assert(event_count("kill") == 1 and side.points >= before + 100)
end)

test("a drag selects soldiers before settlers, and buttons select everyone", function()
  start()
  local settler = own("settler")[1]
  smolony.add_unit(PLAYER, "pikeman", settler.x + 12, settler.y)
  smolony.add_unit(PLAYER, "cavalry", 300, 100)
  drag(settler.x - 20, settler.y - 20, settler.x + 40, settler.y + 80)
  assert(#state.selected == 1 and smolony.thing(state.selected[1]).kind == "pikeman")
  button(ARMY)
  assert(#state.selected == 2)
  button(IDLE)
  assert(#state.selected == 5)
end)

test("soldiers fight on the march, but not on a retreat", function()
  start()
  local pikeman = smolony.add_unit(PLAYER, "pikeman", 300, 160)
  smolony.add_unit(RIVAL, "settler", 340, 160)
  button(ARMY)
  button(RETREAT)
  assert(pikeman.order == "retreat")
  step(60)
  assert(pikeman.x < 295 and event_count("kill") == 0)
  local place = own("settler", RIVAL)[6]
  press(place.x + 30, place.y)
  assert(pikeman.order == "march")
  step(1500)
  assert(event_count("kill") == 1)
end)

test("nobody gets stuck where a building goes up", function()
  start()
  local units = {}
  for column = 0, 5 do
    for row = 0, 5 do
      units[#units + 1] = smolony.add_unit(PLAYER, "pikeman", 300 + column * 6, 150 + row * 6)
    end
  end
  smolony.add_building(PLAYER, "barracks", 31, 14, true)
  button(ARMY)
  press(200, 160)
  step(1500)
  for _, unit in ipairs(units) do
    assert(unit.x < 260, "still at " .. unit.x .. "," .. unit.y)
  end
end)

test("60 units cross the map without a jam", function()
  start()
  local left, right = {}, {} -- all out of reach of the town centers
  for i = 0, 29 do
    left[#left + 1] = smolony.add_unit(PLAYER, "pikeman", 180 + i % 5 * 10, 130 + i // 5 * 10)
    right[#right + 1] = smolony.add_unit(PLAYER, "musketeer", 360 + i % 5 * 10, 130 + i // 5 * 10)
  end
  for _, group in ipairs({ { left, 420 }, { right, 160 } }) do
    state.selected = {}
    for i, unit in ipairs(group[1]) do state.selected[i] = unit.id end
    press(group[2], 160)
  end
  step(1100)
  for _, unit in ipairs(left) do assert(unit.x > 365, "left at " .. unit.x .. "," .. unit.y) end
  for _, unit in ipairs(right) do assert(unit.x < 215, "right at " .. unit.x .. "," .. unit.y) end
end)

test("destroying the rival town center wins, and a tap starts again", function()
  start()
  local town = smolony.town_of(RIVAL)
  town.health = 1
  smolony.add_unit(PLAYER, "musketeer", 480, 170)
  button(ARMY)
  press(town.x, town.y)
  step(400)
  assert(state.phase == "over" and state.winner == PLAYER and event_count("win") == 1)
  assert(entities.z_big.visible and entities.z_big.text == "VICTORY")
  step(60)
  press(320, 150)
  assert(state.phase == "playing" and state.tick < 5 and #state.units == 10)
end)

test("losing your town center loses", function()
  start()
  local town = smolony.town_of(PLAYER)
  town.health = 1
  -- Several, because they fight the settlers on their way.
  for i = 1, 5 do
    local foe = smolony.add_unit(RIVAL, "cavalry", town.x + 60, town.y + i * 10)
    foe.order, foe.target, foe.pace = "attack", town.id, 1
  end
  step(900)
  assert(state.phase == "over" and state.winner == RIVAL and event_count("lose") == 1)
  assert(entities.z_big.text == "DEFEAT")
end)

test("the rival attacks somebody who does nothing, and wins", function()
  start(true)
  for _ = 1, 80 do
    if state.phase == "over" then break end
    step(600)
  end
  assert(event_count("wave") >= 1 and state.winner == RIVAL)
end)

-- Counts what the rival has from the outside: units and buildings as they appear, and
-- goods as they leave the resources. `earned` and `spent` must say the same.
test("the rival pays the same prices and obeys the same limits", function()
  start(true)
  local side, seen, paid = state.sides[RIVAL], {}, { food = 0, wood = 0, gold = 0 }
  local shipped = { food = 0, wood = 0, gold = 0 }
  local free, cards = { settler = 5, musketeer = 0, pikeman = 0, cavalry = 0 }, 0
  local queued
  local function pay_for(cost, sign)
    for good, amount in pairs(cost or {}) do paid[good] = paid[good] + sign * amount end
  end
  local last_arrivals = {}
  for _ = 1, 2400 do
    step(10)
    if state.phase == "over" then break end
    local people, room = smolony.population(RIVAL)
    assert(room <= 30 and people <= 30, "people " .. people)
    if people > room then assert(event_count("destroy") > 0, people .. "/" .. room) end
    for _, arrival in ipairs(side.arrivals) do
      if not last_arrivals[arrival.at] then
        last_arrivals[arrival.at] = arrival.card
        cards = cards + 1
      end
    end
    for at, card in pairs(last_arrivals) do
      if card ~= 0 and state.tick >= at then
        last_arrivals[at] = 0
        for good, amount in pairs(smolony.CARDS[card].goods or {}) do shipped[good] = shipped[good] + amount end
        for _, kind in ipairs(smolony.CARDS[card].units or {}) do free[kind] = free[kind] + 1 end
      end
    end
    for _, unit in ipairs(state.units) do
      if unit.team == RIVAL and not seen[unit.id] then
        seen[unit.id] = true
        if free[unit.kind] > 0 then free[unit.kind] = free[unit.kind] - 1
        else pay_for(smolony.UNITS[unit.kind].cost, 1) end
      end
    end
    queued = {}
    for _, building in ipairs(state.buildings) do
      if building.team == RIVAL then
        if not seen[building.id] then
          seen[building.id] = true
          pay_for(smolony.BUILDINGS[building.kind].cost, 1)
        end
        for _, kind in ipairs(building.queue) do queued[#queued + 1] = kind end
      end
    end
  end
  for _, kind in ipairs(queued) do pay_for(smolony.UNITS[kind].cost, 1) end
  assert(cards >= 2, "it took " .. cards .. " cards")
  local gathered = { food = 0, wood = 0, gold = 0 }
  for _, other in ipairs(state.nodes) do gathered[other.kind] = gathered[other.kind] + other.full - other.amount end
  -- Resources that were used up are gone from the list. Those at home hold 700.
  local count = { food = 0, wood = 0, gold = 0 }
  for _, other in ipairs(state.nodes) do if other.full == 700 then count[other.kind] = count[other.kind] + 1 end end
  gathered.food = gathered.food + (6 - count.food) * 700 + state.tick // 120
  gathered.wood = gathered.wood + (6 - count.wood) * 700
  gathered.gold = gathered.gold + (4 - count.gold) * 700
  -- The player's settlers did nothing, so all that is missing went to the rival.
  local begin = { food = 200, wood = 150, gold = 50 }
  for good, amount in pairs(paid) do
    assert(side.spent[good] == amount, good .. ": spent " .. side.spent[good] .. ", has things for " .. amount)
    assert(side.earned[good] == begin[good] + gathered[good] + shipped[good],
      good .. ": earned " .. side.earned[good] .. ", gathered " .. gathered[good] .. ", shipped " .. shipped[good])
    assert(side.stock[good] == side.earned[good] - side.spent[good] and side.stock[good] >= 0)
  end
end)

test("a town center may fall on the tick that a shipment arrives", function()
  for team = PLAYER, RIVAL do
    start()
    for other = PLAYER, RIVAL do
      state.sides[other].arrivals[1] = { card = 5, at = state.tick + 1 } -- three musketeers
    end
    smolony.town_of(team).health = 0
    state.anyone_died = true
    step(2)
    assert(state.phase == "over" and state.winner == 3 - team)
    step(120) -- the end screen takes a tap after a second
  end
end)

test("the rival leaves a guard at home, and calls its raiders back to a larger attack", function()
  start(true)
  step(1)
  state.tick = 4 * 3600 -- it keeps the peace until then
  local town = smolony.town_of(RIVAL)
  for i = 1, 12 do smolony.add_unit(RIVAL, "pikeman", town.x - 60, town.y + (i - 6) * 9) end
  local function count_raiders()
    local raiders, guards = {}, 0
    for _, unit in ipairs(state.units) do
      if unit.team == RIVAL and unit.kind ~= "settler" then
        if unit.raiding then raiders[#raiders + 1] = unit else guards = guards + 1 end
      end
    end
    return raiders, guards
  end
  step(45)
  local raiders, guards = count_raiders()
  assert(event_count("wave") == 1 and #raiders == 9 and guards == 3, #raiders .. " raiders, " .. guards .. " guards")
  step(500)
  assert(event_count("recall") == 0 and town.x - raiders[1].x > 150)
  local x = raiders[1].x
  -- More soldiers than it has at home. They hold still, so that only the rival moves.
  for i = 1, 8 do smolony.add_unit(PLAYER, "musketeer", town.x + 40, town.y + (i - 4) * 9) end
  step(45)
  assert(event_count("recall") == 1 and #count_raiders() == 0)
  step(120)
  assert(raiders[1].x > x + 20, "went from " .. x .. " to " .. raiders[1].x)
end)

test("a settler cannot save a building that was destroyed on the same tick", function()
  start()
  local x, y = open_place("house")
  button(HOUSE)
  press(x, y)
  local house
  for _, building in ipairs(state.buildings) do if building.kind == "house" then house = building end end
  for _ = 1, 60 do if house.work == 0 then step(20) end end
  assert(house.work > 0 and not house.done)
  house.health = 0
  state.anyone_died = true
  step(1)
  assert(not smolony.thing(house.id) and #state.buildings == 2)
  step(60)
end)

test("no shot stays on the end screen", function()
  start()
  local town = smolony.town_of(RIVAL)
  for i = 1, 5 do smolony.add_unit(PLAYER, "musketeer", town.x - 60, town.y + (i - 3) * 10) end
  button(ARMY)
  press(town.x, town.y)
  for _ = 1, 600 do if #state.shots == 0 then step(1) end end
  assert(#state.shots > 0)
  town.health = 0
  state.anyone_died = true
  step(1)
  assert(state.phase == "over" and #state.shots == 0)
  for name in pairs(entities) do assert(not name:match("^g%d"), name .. " is still there") end
end)
