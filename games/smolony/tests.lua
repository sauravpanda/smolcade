-- Tests play by touch wherever a person would. `smolony` is what main.lua lends them.
local Rules = require("rules")
local Shipments, Buildings = require("shipments"), require("buildings")
local PLAYER, RIVAL = 1, 2
-- Numbers of buttons. Those from 1 to 6 are on two pages, and IDLE is RETREAT while
-- soldiers are selected.
local SETTLER, MUSKETEER, RANGER, GUN = 1, 2, 5, 6
local HOUSE, BARRACKS, FARM, FOUNDRY, BLOCKHOUSE, CHARTER = 1, 2, 3, 4, 5, 6
local ARMY, IDLE, RETREAT, PAGE, SHIPMENT = 7, 8, 8, 9, 10
local GROWERS, MILITIA = 2, 4 -- the wide buttons
local GUNNERS, HARBOUR, POWDER, POINTS, TOOLS = 2, 4, 2, 4, 6
local PIKEMEN = 9 -- the card with three pikemen

-- On the screen.
local function tap(x, y)
  step(2, string.format("@%.2f,%.2f", x, y))
  step(1)
end
local function button(i) tap((i - 1) * 64 + 32, 340) end
local BOX, ZOOM = 1, 2
local function side_button(i) tap(614, 306 - (3 - i) * 28 + 11) end

-- Turns the view to a place on the map, without the controls, which have tests of their own.
-- Returns where on the screen the place is then.
local function look_at(x, y)
  state.view.x, state.view.y = x, y
  local w, h = 320 / camera.zoom, 145 / camera.zoom
  x, y = math.max(w, math.min(1200 - w, x)), math.max(h, math.min(1000 - h + 87 / camera.zoom, y))
  state.view.x, state.view.y = x, y
  camera.x, camera.y = x - w, y - 161 / camera.zoom
end
local function on_screen(x, y) return (x - camera.x) * camera.zoom, (y - camera.y) * camera.zoom end
-- Taps a place on the map.
local function press(x, y)
  look_at(x, y)
  tap(on_screen(x, y))
end
local function press_unit(unit) press(unit.x, unit.y - 8) end
local function build_button(i)
  if state.page == "train" then button(PAGE) end
  button(i)
end
local function train_button(i)
  if state.page == "build" then button(PAGE) end
  button(i)
end
-- Draws a box around a part of the map.
local function drag(x1, y1, x2, y2)
  look_at((x1 + x2) / 2, (y1 + y2) / 2)
  side_button(BOX)
  local ax, ay = on_screen(x1, y1)
  local bx, by = on_screen(x2, y2)
  step(1, "@" .. ax .. "," .. ay)
  step(2, "@" .. bx .. "," .. by)
  step(1)
end

-- Starts a match with a pack, or RAID. The rival does nothing unless asked for.
local function tap_pack(pack)
  for i, name in ipairs(Rules.PACK_ORDER) do
    if name == pack then tap(Rules.PACK_BUTTON.x + (i - 1) * Rules.PACK_BUTTON.step + 20, Rules.PACK_BUTTON.y + 20) end
  end
end
local function start(with_rival, pack)
  tap_pack(pack or "raid")
  assert(state.phase == "playing" and state.sides[PLAYER].pack == (pack or "raid"))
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

local function open_place(kind)
  local town, size = smolony.town_of(PLAYER), smolony.BUILDINGS[kind]
  for column = town.column + 9, 60 do
    for row = town.row - 12, town.row + 14 do
      if smolony.can_place(kind, column, row) then
        return (column - 1) * 10 + size.columns * 5, (row - 1) * 10 + size.rows * 5
      end
    end
  end
end

-- An open field in the middle, 400 by 200, with nothing on it and no river. Its middle is 600, 500.
local function clear_field()
  smolony.open_land()
  for _, list in ipairs({ state.nodes, state.rocks }) do
    for i = #list, 1, -1 do
      local thing = list[i]
      if math.abs(thing.x - 600) < 230 and math.abs(thing.y - 500) < 130 then smolony.remove_node(thing) end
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
    assert(a.kind == b.kind and a.amount == b.amount and a.x + b.x == 1200 and a.y + b.y == 1000)
  end
  state.phase = "title"
  step(7)
  tap(320, 150)
  assert(first ~= state.nodes[1].x .. "," .. state.nodes[3].y .. "," .. state.rocks[1].x .. "," .. state.rocks[5].y)
end)

test("tapping a settler and then each resource gathers it", function()
  start()
  for i, kind in ipairs({ "food", "wood", "gold" }) do
    local settler, target = own("settler")[i], node(kind)
    press_unit(settler)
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
  press_unit(settler)
  press(trees.x, trees.y)
  trees.amount = 1
  step(1500)
  assert(event_count("used up") == 1 and smolony.thing(trees.id) == nil)
  assert(settler.order == "gather" and smolony.thing(settler.target).kind == "wood")
end)

test("every tree can be cut, also one that stands alone, before berries behind it", function()
  start()
  clear_field()
  for _, rock in ipairs(state.rocks) do assert(rock.kind == "rock") end
  local trees = {}
  for _, other in ipairs(state.nodes) do if other.single then trees[#trees + 1] = other end end
  assert(#trees >= 10, #trees)
  local tree = trees[1]
  -- Berries right behind it: a tap on the crown means the tree.
  for _, other in ipairs(state.nodes) do
    if other.kind == "food" then other.x, other.y = tree.x, tree.y - 20 break end
  end
  local settler = own("settler")[1]
  settler.x, settler.y = tree.x, tree.y + 25
  for _, up in ipairs({ 0, 14, 22 }) do
    press_unit(settler)
    settler.order = "idle"
    press(tree.x, tree.y - up)
    assert(settler.order == "gather" and settler.target == tree.id, "tap " .. up .. " above its foot: " .. settler.order)
  end
  tree.amount = 1
  step(1200)
  assert(smolony.thing(tree.id) == nil and event_count("used up") >= 1)
end)

test("a tap on rocks says that they give nothing, and changes no order", function()
  start()
  local settler, rock = own("settler")[1], state.rocks[1]
  press_unit(settler)
  local order = settler.order
  press(rock.x, rock.y)
  assert(settler.order == order and settler.target == nil)
  assert(state.message:find("Rocks give nothing"), state.message)
end)

test("a house costs wood, takes a settler's time and makes room", function()
  start()
  local side = state.sides[PLAYER]
  local x, y = open_place("house")
  build_button(HOUSE)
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
  build_button(HOUSE)
  press(x, y)
  local house = state.buildings[3]
  for _, settler in ipairs(own("settler")) do settler.order = "idle" end
  state.message_until, state.selected = 0, {}
  step(10)
  assert(entities.u_message.text:find("Nobody is building"), entities.u_message.text)
  local settler = own("settler")[1]
  press_unit(settler)
  press(x, y)
  assert(settler.order == "build" and settler.target == house.id)
  build_button(BARRACKS)
  button(ARMY)
  assert(state.placing == nil)
end)

test("a builder with two sites finishes both, and an unfinished building says that it needs a settler", function()
  start()
  give_goods(0, 500, 0)
  local settler = own("settler")[1]
  press_unit(settler)
  for _, kind in ipairs({ BARRACKS, HOUSE }) do -- the same settler leaves the first for the second
    local x, y = open_place(kind == HOUSE and "house" or "barracks")
    build_button(kind)
    press(x, y)
    step(120)
  end
  local barracks, house = state.buildings[3], state.buildings[4]
  assert(settler.target == house.id and not barracks.done)
  button(ARMY) -- there is none, so nothing is selected
  press(barracks.x, barracks.y)
  state.message_until = 0
  step(10)
  assert(entities.u_message.text:find("Nobody builds it: select a settler"), entities.u_message.text)
  press(600, 500)
  assert(barracks.rally == nil and state.building == nil)
  for _ = 1, 60 do if barracks.done then break end step(60) end
  assert(house.done and barracks.done, "the first building was forgotten")
end)

test("a building needs enough wood and an open place", function()
  start()
  local side = state.sides[PLAYER]
  build_button(HOUSE)
  local town = smolony.town_of(PLAYER)
  press(town.x, town.y)
  assert(state.placing == "house" and side.stock.wood == 150 and #state.buildings == 2)
  build_button(HOUSE)
  assert(state.placing == nil, "the same button cancels")
  side.stock.wood = 119
  build_button(BARRACKS)
  assert(state.placing == nil and state.message:find("wood"), state.message)
end)

test("training costs what the button says and takes time", function()
  start()
  local side = state.sides[PLAYER]
  train_button(SETTLER)
  assert(side.stock.food == 150 and #own("settler") == 5)
  step(16 * 60 - 60)
  assert(#own("settler") == 5)
  step(120)
  assert(#own("settler") == 6)
  assert(own("settler")[6].order == "gather", "new settlers go to work")
  train_button(MUSKETEER)
  assert(state.message:find("barracks"), "soldiers need a barracks")
  clear_field()
  smolony.add_building(PLAYER, "barracks", 45, 45, true)
  for i, kind in ipairs({ "musketeer", "pikeman", "cavalry" }) do
    give_goods(100, 100, 100)
    train_button(i + 1)
    for _, good in ipairs({ "food", "wood", "gold" }) do
      assert(side.stock[good] == 100 - (smolony.UNITS[kind].cost[good] or 0), kind .. " " .. good)
    end
  end
  give_goods(49, 0, 0)
  train_button(MUSKETEER)
  assert(side.stock.food == 49 and state.message:find("Not enough"))
end)

test("the population cap counts units in training, and houses raise it to 22, or 30 for a Township", function()
  start()
  local side = state.sides[PLAYER]
  give_goods(9000, 9000, 9000)
  for _ = 1, 9 do train_button(SETTLER) end
  local people, room = smolony.population(PLAYER)
  assert(people == 10 and room == 10 and side.spent.food == 250, people .. "/" .. room)
  assert(state.message:find("house"), state.message)
  clear_field()
  for i = 1, 6 do smolony.add_building(PLAYER, "house", 38 + i * 6, 40, true) end
  people, room = smolony.population(PLAYER)
  assert(room == 22, room)
  local food = side.stock.food
  for _ = people + 1, 22 do smolony.add_unit(PLAYER, "pikeman", 600, 520) end
  train_button(SETTLER)
  assert(side.stock.food == food and state.message:find("Township"), state.message)
  side.charter = "growers"
  people, room = smolony.population(PLAYER)
  assert(people == 22 and room == 30, room)
  for _ = people + 1, 30 do smolony.add_unit(PLAYER, "pikeman", 600, 520) end
  train_button(SETTLER)
  assert(side.stock.food == food and state.message:find("full"), state.message)
end)

-- Two armies of 900 goods each at the same distance, in open land. They march at each other.
-- The side that starts left changes. An army is a list of kinds, which share the goods.
local function price_of(kind)
  local sum = 0
  for _, amount in pairs(smolony.UNITS[kind].cost) do sum = sum + amount end
  return sum
end
local function worth_of(team)
  local sum = 0
  for _, unit in ipairs(state.units) do
    if unit.team == team and unit.kind ~= "settler" then sum = sum + price_of(unit.kind) end
  end
  return sum
end
local function battle(strong, weak)
  start()
  clear_field()
  for left = 1, 2 do
    for side, army in ipairs({ strong, weak }) do
      local team, i = side == 1 and left or 3 - left, 0
      local ahead = team == PLAYER and 1 or -1
      for _, kind in ipairs(army) do
        for _ = 1, math.floor(900 / #army / price_of(kind) + 0.5) do
          i = i + 1
          -- Those who shoot stand behind the others.
          local x = 600 - ahead * ((smolony.UNITS[kind].range > 20 and 106 or 80) + i % 2 * 13)
          local unit = smolony.add_unit(team, kind, x, 440 + i // 2 * 14)
          unit.order, unit.target, unit.pace = "attack", smolony.town_of(3 - team).id, smolony.UNITS[kind].speed
        end
      end
    end
    for _ = 1, 120 do
      step(30)
      if worth_of(PLAYER) == 0 or worth_of(RIVAL) == 0 then break end
    end
    local kept, others = worth_of(left), worth_of(3 - left)
    assert(others == 0 and kept > 0, table.concat(weak, " and ") .. " kept goods for " .. others .. ", " .. table.concat(strong, " and ") .. " for " .. kept)
    clear_soldiers()
  end
end

for _, pair in ipairs({
  { "pikeman", "cavalry" }, { "cavalry", "musketeer" }, { "musketeer", "pikeman" },
  { "ranger", "musketeer" }, { "cavalry", "ranger" }, { "pikeman", "ranger" },
}) do
  test(pair[1] .. " beats " .. pair[2] .. ", for the same goods", function() battle({ pair[1] }, { pair[2] }) end)
end
test("rangers behind pikemen beat musketeers with cavalry, but not musketeers with pikemen", function()
  -- A close fight: on 16 maps they won 15 times. So two of three count.
  local won = 0
  for map = 1, 3 do
    if pcall(battle, { "ranger", "pikeman" }, { "musketeer", "cavalry" }) then won = won + 1 end
    clear_soldiers()
    state.phase = "title"
    step(map)
  end
  assert(won >= 2, won)
  battle({ "musketeer", "pikeman" }, { "ranger", "pikeman" })
end)

test("a full bar offers three cards, and goods arrive by ship", function()
  start()
  local side = state.sides[PLAYER]
  side.used = { 8 } -- so that an offer has goods
  button(SHIPMENT)
  assert(not state.choosing, "nothing to choose yet")
  smolony.add_points(PLAYER, 500)
  step(1)
  assert(#side.offer == 3 and side.points < 10)
  side.offer[1] = 1
  local goods = smolony.CARDS[1].goods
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

test("gathering, building and fighting fill the bar", function()
  start()
  local side = state.sides[PLAYER]
  local settler, trees = own("settler")[1], node("wood")
  press_unit(settler)
  press(trees.x, trees.y)
  step(1500)
  local gathered = side.points
  assert(gathered > 0 and gathered == trees.full - trees.amount)
  build_button(HOUSE)
  press(open_place("house"))
  step(2400)
  assert(side.points >= gathered + 60, "a house is worth its wood")
  local before = side.points
  clear_field()
  smolony.add_unit(RIVAL, "settler", 580, 500).health = 1
  smolony.add_unit(PLAYER, "musketeer", 630, 500)
  step(200)
  assert(event_count("kill") == 1 and side.points >= before + 50, "a settler is worth its price")
  assert(state.sides[RIVAL].points == 50, "and its colony learns as much from losing it")
end)

test("a drag selects soldiers before settlers, and buttons select everyone", function()
  start()
  local settler = own("settler")[1]
  smolony.add_unit(PLAYER, "pikeman", settler.x + 14, settler.y)
  smolony.add_unit(PLAYER, "cavalry", 600, 500)
  drag(settler.x - 20, settler.y - 20, settler.x + 40, settler.y + 80)
  assert(#state.selected == 1 and smolony.thing(state.selected[1]).kind == "pikeman")
  button(ARMY)
  assert(#state.selected == 2)
  local town = smolony.town_of(PLAYER)
  press(town.x, town.y) -- with soldiers selected the button says RETREAT
  button(IDLE)
  assert(#state.selected == 5)
end)

test("soldiers fight on the march, but not on a retreat", function()
  start()
  clear_field()
  local pikeman = smolony.add_unit(PLAYER, "pikeman", 600, 500)
  smolony.add_unit(RIVAL, "settler", 650, 500)
  button(ARMY)
  button(RETREAT)
  assert(pikeman.order == "retreat")
  step(60)
  assert(pikeman.x < 590 and event_count("kill") == 0)
  local place = own("settler", RIVAL)[6]
  press(place.x + 30, place.y)
  assert(pikeman.order == "march")
  step(1500)
  assert(event_count("kill") == 1)
end)

-- How far the first of some units is ahead of the last, on the way to x.
local function spread(units, x)
  local first, last = math.huge, 0
  for _, unit in ipairs(units) do
    local left = math.abs(x - unit.x)
    first, last = math.min(first, left), math.max(last, left)
  end
  return last - first
end

test("a group sent together arrives together, also when the cavalry starts far ahead", function()
  for _, team in ipairs({ PLAYER, RIVAL }) do -- the same rule for both
    for _, order in ipairs({ "march", "attack" }) do
      start()
      clear_field()
      for _, settler in ipairs(state.units) do settler.health = 0 end
      state.anyone_died = true
      step(1)
      local goal, back = smolony.town_of(3 - team), team == PLAYER and -1 or 1
      local all = {}
      for i = 1, 9 do
        local kind = ({ "cavalry", "musketeer", "pikeman" })[i % 3 + 1]
        all[i] = smolony.add_unit(team, kind, 600 + back * (kind == "cavalry" and 20 or 200), 440 + i * 13)
      end
      local before = spread(all, goal.x)
      local orders = require("orders")
      if order == "march" then orders.go_to(all, 600 - back * 210, 500) else orders.give(all, "attack", goal) end
      for _ = 1, 40 do
        if (600 - all[2].x) * back > 60 then break end
        step(15)
      end
      assert(before > 150 and spread(all, goal.x) < 75, team .. " " .. order .. ": " .. before .. " and then " .. spread(all, goal.x))
      state.phase = "title"
    end
  end
end)

test("nobody gets stuck where a building goes up", function()
  start()
  clear_field()
  local units = {}
  for column = 0, 5 do
    for row = 0, 5 do
      units[#units + 1] = smolony.add_unit(PLAYER, "pikeman", 600 + column * 8, 480 + row * 8)
    end
  end
  smolony.add_building(PLAYER, "barracks", 62, 49, true)
  button(ARMY)
  press(450, 500)
  step(1500)
  for _, unit in ipairs(units) do
    assert(unit.x < 530, "still at " .. unit.x .. "," .. unit.y)
  end
end)

test("60 units cross the map without a jam", function()
  start()
  clear_field()
  local left, right = {}, {} -- all out of reach of the town centers
  for i = 0, 29 do
    left[#left + 1] = smolony.add_unit(PLAYER, "pikeman", 420 + i % 5 * 14, 460 + i // 5 * 14)
    right[#right + 1] = smolony.add_unit(PLAYER, "musketeer", 720 + i % 5 * 14, 460 + i // 5 * 14)
  end
  for _, group in ipairs({ { left, 760 }, { right, 440 } }) do
    state.selected = {}
    for i, unit in ipairs(group[1]) do state.selected[i] = unit.id end
    press(group[2], 590)
  end
  step(1100)
  for _, unit in ipairs(left) do assert(unit.x > 660, "left at " .. unit.x .. "," .. unit.y) end
  for _, unit in ipairs(right) do assert(unit.x < 540, "right at " .. unit.x .. "," .. unit.y) end
end)

test("destroying the rival town center wins, and a tap starts again", function()
  start()
  local town = smolony.town_of(RIVAL)
  town.health = 1
  smolony.add_unit(PLAYER, "musketeer", town.x - 120, town.y).health = 100000 -- the town center shoots
  button(ARMY)
  press(town.x, town.y)
  for _ = 1, 80 do if state.phase == "playing" then step(60) end end
  assert(state.phase == "over" and state.winner == PLAYER and event_count("win") == 1)
  assert(entities.z_big.visible and entities.z_big.text == "VICTORY")
  step(60)
  tap(320, 150)
  assert(state.phase == "playing" and state.tick < 5 and #state.units == 10)
end)

test("losing your town center loses", function()
  start()
  local town = smolony.town_of(PLAYER)
  town.health = 1
  -- Several, because they fight the settlers on their way.
  for i = 1, 5 do
    local foe = smolony.add_unit(RIVAL, "cavalry", town.x + 90, town.y + i * 14)
    foe.order, foe.target, foe.pace = "attack", town.id, 1
    foe.health = 100000 -- the town center shoots for a minute
  end
  for _ = 1, 90 do if state.phase == "playing" then step(60) end end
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
  step(1) -- another map, where it soon has the wood for a farm
  start(true)
  local side, seen, paid = state.sides[RIVAL], {}, { food = 0, wood = 0, gold = 0 }
  -- Few berries at home, so that it needs farms before the match ends.
  local sources, made, chartered = {}, {}, false
  for _, other in ipairs(state.nodes) do
    if other.kind == "food" and other.full < 1000 then other.amount, other.full = 120, 120 end
    sources[other.id] = { kind = other.kind, full = other.full }
  end
  local shipped = { food = 0, wood = 0, gold = 0 }
  local free, cards = { settler = 5, musketeer = 0, pikeman = 0, cavalry = 0, ranger = 0, gun = 0 }, 0
  local queued, province
  local function pay_for(cost, sign)
    for good, amount in pairs(cost or {}) do paid[good] = paid[good] + sign * amount end
  end
  local last_arrivals = {}
  for _ = 1, 3900 do
    step(10)
    if not chartered and (side.advancing or side.charter) then
      chartered = true
      pay_for(smolony.TOWNSHIP.cost, 1)
    end
    if not province and side.charter and (side.advancing or side.province) then
      province = true
      pay_for(Rules.PROVINCE.cost, 1)
    end
    local people, room = smolony.population(RIVAL)
    assert(room <= (side.charter and 30 or 22) and people <= (side.charter and 30 or 22), "people " .. people)
    if people > room then assert(event_count("destroy") > 0, people .. "/" .. room) end
    for _, arrival in ipairs(side.arrivals) do
      local name = arrival.at .. " " .. arrival.card
      if not last_arrivals[name] then
        last_arrivals[name] = { card = arrival.card, at = arrival.at, instead = arrival.instead }
        cards = cards + 1
      end
    end
    for _, arrival in pairs(last_arrivals) do
      local card = arrival.card
      if not arrival.here and state.tick >= arrival.at then
        arrival.here = true
        for good, amount in pairs(arrival.instead or smolony.CARDS[card].goods or {}) do shipped[good] = shipped[good] + amount end
        for _, kind in ipairs(not arrival.instead and smolony.CARDS[card].units or {}) do free[kind] = free[kind] + 1 end
      end
    end
    for _, unit in ipairs(state.units) do
      if unit.team == RIVAL and not seen[unit.id] then
        seen[unit.id] = true
        if free[unit.kind] > 0 then free[unit.kind] = free[unit.kind] - 1
        else pay_for(smolony.price_of(RIVAL, unit.kind), 1) end
      end
    end
    queued = {}
    for _, building in ipairs(state.buildings) do
      if building.team == RIVAL then
        if not seen[building.id] then
          seen[building.id] = true
          if not building.from_ship then pay_for(smolony.BUILDINGS[building.kind].cost, 1) end
        end
        for _, kind in ipairs(building.queue) do queued[#queued + 1] = kind end
        if building.kind == "farm" then
          made[building.id] = building.made or 0
          assert(side.charter and smolony.workers_of(building) <= 3)
        end
      end
    end
    if state.phase == "over" then break end
  end
  for _, kind in ipairs(queued) do pay_for(Rules.UPGRADES[kind] and Rules.UPGRADES[kind].cost or smolony.price_of(RIVAL, kind), 1) end
  for kind in pairs(side.upgrades) do pay_for(Rules.UPGRADES[kind].cost, 1) end
  assert(cards >= 2, "it took " .. cards .. " cards")
  local gathered = { food = 0, wood = 0, gold = 0 }
  for id, source in pairs(sources) do
    local left = smolony.thing(id)
    gathered[source.kind] = gathered[source.kind] + source.full - (left and left.amount or 0)
  end
  local farmed = 0
  for _, amount in pairs(made) do farmed = farmed + amount end
  assert(chartered and farmed > 20, "it farmed " .. farmed)
  gathered.food = gathered.food + farmed + state.tick // 120
  -- The player's settlers did nothing, so all that is missing went to the rival.
  local begin = { food = 200, wood = 150, gold = 50 + side.landing_gold }
  paid.wood = paid.wood + side.repaired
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
  for i = 1, 12 do smolony.add_unit(RIVAL, "pikeman", town.x - 90, town.y + (i - 6) * 14) end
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
  assert(event_count("recall") == 0 and town.x - raiders[1].x > 210)
  local x = raiders[1].x
  -- More soldiers than it has at home. They hold still, so that only the rival moves.
  for i = 1, 8 do smolony.add_unit(PLAYER, "musketeer", town.x + 60, town.y + (i - 4) * 14) end
  step(45)
  assert(event_count("recall") == 1 and #count_raiders() == 0)
  step(120)
  assert(raiders[1].x > x + 20, "went from " .. x .. " to " .. raiders[1].x)
end)

test("a settler cannot save a building that was destroyed on the same tick", function()
  start()
  local x, y = open_place("house")
  build_button(HOUSE)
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
  for i = 1, 5 do smolony.add_unit(PLAYER, "musketeer", town.x - 90, town.y + (i - 3) * 14) end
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

-- An enemy that cannot be killed. It stands still, but shoots at what it sees.
local function add_threat(kind, x, y)
  local foe = smolony.add_unit(RIVAL, kind, x, y)
  foe.health = 1000000
  return foe
end

test("settlers near their town center take cover: they are not hurt and do not work", function()
  start()
  local side, settlers = state.sides[PLAYER], own("settler")
  for _, settler in ipairs(settlers) do press_unit(settler); press(node("wood").x, node("wood").y) end
  step(600)
  assert(side.stock.wood > 150)
  add_threat("musketeer", settlers[1].x + 30, settlers[1].y)
  step(12)
  for _, settler in ipairs(settlers) do assert(settler.covered, "at " .. settler.x .. "," .. settler.y) end
  local wood, x, health = side.stock.wood, settlers[1].x, {}
  for i, settler in ipairs(settlers) do health[i] = settler.health end
  step(300)
  assert(side.stock.wood == wood and math.abs(settlers[1].x - x) < 12)
  for i, settler in ipairs(settlers) do assert(settler.health == health[i]) end
  -- Those who are told to fight come out.
  local foe = own("musketeer", RIVAL)[1]
  press_unit(settlers[1])
  press_unit(foe)
  step(200)
  assert(not settlers[1].covered and settlers[1].health < 60)
  clear_soldiers()
  step(12)
  for _, settler in ipairs(settlers) do assert(not settler.covered) end
  step(300)
  assert(side.stock.wood > wood, "and back to work")
end)

test("no settler takes cover far from town or after 9:00", function()
  start()
  clear_field()
  local near, far = own("settler")[1], smolony.add_unit(PLAYER, "settler", 600, 500)
  add_threat("musketeer", 600, 540)
  step(200)
  assert(not far.covered and far.health < 60)
  clear_soldiers()
  add_threat("pikeman", near.x + 30, near.y)
  step(12)
  assert(near.covered)
  state.tick = 9 * 3600 - 5
  step(4)
  assert(near.covered)
  step(12)
  for _, settler in ipairs(own("settler")) do assert(not settler.covered) end
  step(300)
  assert(event_count("kill") > 0)
end)

test("each settler in cover makes the town center shoot 15% faster", function()
  local lost = {}
  for run = 1, 2 do
    start()
    local town = smolony.town_of(PLAYER)
    for _, settler in ipairs(own("settler")) do
      if run == 1 then settler.health = 0 end
    end
    state.anyone_died = true
    local foe = add_threat("pikeman", town.x + 80, town.y)
    step(1800)
    lost[run] = 1000000 - foe.health
    state.phase = "title"
  end
  assert(lost[2] / lost[1] > 1.6 and lost[2] / lost[1] < 1.85, lost[1] .. " and " .. lost[2])
end)

test("buildings are tough until 9:00, and fall faster and faster after it", function()
  start()
  local town = smolony.town_of(RIVAL)
  local pikeman = smolony.add_unit(PLAYER, "pikeman", town.x - 50, town.y)
  local function one_strike(at)
    state.tick, pikeman.reload, pikeman.health = at, 0, 1000000
    pikeman.order, pikeman.target, pikeman.pace = "attack", town.id, 1
    local before = town.health
    for _ = 1, 60 do if town.health == before then step(1) end end
    return before - town.health
  end
  local early, siege, later = one_strike(3600), one_strike(9 * 3600), one_strike(10 * 3600)
  assert(math.abs(early - 12 * 1.6 / 2 * Rules.WALLS.damage) < 0.01, early)
  assert(math.abs(siege - 12 * 1.6 * Rules.WALLS.damage) < 1, siege)
  assert(math.abs(later - 12 * 1.6 * Rules.WALLS.damage * 4) < 1, later)
end)

test("a full town center stands for at least 40 seconds after its first alarm, whoever attacks and however late", function()
  start()
  local town = smolony.town_of(PLAYER)
  state.tick = 13 * 3600
  for i = 1, 15 do smolony.add_unit(PLAYER, "settler", 600, 300 + i * 14) end -- so that it does not give up
  state.sides[PLAYER].next_alarm = state.tick + 600 -- another alarm does not hold this one back
  for i = 1, 20 do
    local foe = smolony.add_unit(RIVAL, "pikeman", town.x + 60 + i % 4 * 14, town.y - 30 + i // 4 * 14)
    foe.order, foe.target, foe.pace, foe.health = "attack", town.id, 1, 1000000
  end
  for i = 1, 6 do -- soldiers alone would need longer
    local gun = smolony.add_unit(RIVAL, "gun", town.x + 150, town.y - 60 + i * 20)
    gun.order, gun.target, gun.pace = "attack", town.id, 1
  end
  for _ = 1, 300 do if event_count("town alarm") == 0 then step(1) end end
  local first = state.tick
  assert(event_count("town alarm") == 1 and state.message:find("TOWN CENTER"), state.message)
  step(6)
  assert(entities.h_countdown.visible and entities.u_countdown.text:find("% left"), entities.u_countdown.text)
  step(40 * 60 - 6)
  assert(state.phase == "playing" and town.health > 0, "it fell too soon")
  step(30 * 60)
  assert(state.phase == "over" and state.winner == RIVAL)
  assert(state.tick - first < 60 * 60)
end)

test("the siege is announced a minute before, and the bar on top shows how it grows", function()
  start()
  state.tick = 8 * 3600 - 2
  step(12)
  assert(state.message:find("SIEGE") and entities.u_countdown.text:find("begins in 60 s"), entities.u_countdown.text)
  assert(entities.u_siege.text == " ")
  state.tick = 9 * 3600 - 2
  step(12)
  assert(state.message:find("SIEGE has begun") and entities.u_countdown.text:find("Yours: 100%%, the rival's: 100%%"), entities.u_countdown.text)
  assert(entities.u_siege.text == "SIEGE x1.0", entities.u_siege.text)
  state.tick = 11 * 3600
  step(12)
  assert(entities.u_siege.text == "SIEGE x13.0", entities.u_siege.text)
end)

-- Twenty settlers each, so that nobody gives up.
local function start_with_people()
  start()
  state.rival_awake = false
  for i = 1, 20 do
    smolony.add_unit(PLAYER, "settler", 600, 300 + i * 14)
    smolony.add_unit(RIVAL, "settler", 640, 300 + i * 14)
  end
  return smolony.town_of(PLAYER), smolony.town_of(RIVAL)
end

test("town centers wear down to half in the siege and never fall by it, and nobody can repair them", function()
  local own_town, rivals = start_with_people()
  local full = own_town.health
  state.tick = 8 * 3600
  step(600)
  assert(own_town.health == full, "it wears before the siege")
  state.tick, rivals.health = 9 * 3600, full * 0.3
  step(3600)
  assert(math.abs(own_town.health - full * 7 / 8) < full / 100, own_town.health)
  press_unit(own("settler")[1])
  press(own_town.x, own_town.y)
  assert(own("settler")[1].order ~= "repair" and state.message:find("Nobody can repair"), state.message)
  own_town.health = full * 0.51
  for _, minute in ipairs({ 12, 15, 18 }) do
    state.tick = minute * 3600
    step(3000)
    assert(own_town.health == full * 0.5, minute .. ":00, own " .. own_town.health)
    assert(rivals.health == full * 0.3, minute .. ":00, the rival's " .. rivals.health)
  end
  assert(state.phase == "playing")
end)

test("a final attack takes 20 seconds or more, whatever health the town center has left", function()
  for _, share in ipairs({ 1, 0.5, 0.05 }) do
    local _, town = start_with_people()
    town.health = town.health * share
    state.tick = 15 * 3600
    for i = 1, 25 do
      local soldier = smolony.add_unit(PLAYER, "musketeer", town.x - 100, town.y - 120 + i * 9)
      soldier.order, soldier.target = "attack", town.id
    end
    local first
    for _ = 1, 4000 do
      step(1)
      first = first or town.struck
      if state.phase == "over" then break end
    end
    local seconds = (state.tick - (first or 0)) / 60
    assert(state.winner == PLAYER and event_count("time up") == 0, "it did not fall at " .. share)
    assert(seconds >= 20 and seconds <= 60, share .. ": " .. seconds .. " s")
    step(120)
  end
end)

test("in the last battle town centers stop shooting, and the rival attacks a stronger enemy", function()
  start_with_people()
  local town = smolony.town_of(RIVAL)
  local target = smolony.add_unit(PLAYER, "pikeman", town.x - 70, town.y)
  target.health = 100000
  local function hurt_in(minute)
    state.tick = minute * 3600
    local before = target.health
    step(300)
    return before - target.health
  end
  -- Its settlers would fight too, so they are sent away.
  for _, unit in ipairs(state.units) do
    if unit.team == RIVAL then unit.x, unit.y = 1200, 100 end
  end
  assert(hurt_in(8) > 0, "it does not shoot before")
  state.tick = Rules.LAST_BATTLE - 1
  step(300)
  assert(event_count("last battle") == 1 and state.message:find("LAST BATTLE"), state.message)
  assert(hurt_in(16) == 0, "it shoots in the last battle")
  for _, minute in ipairs({ 11, 16 }) do
    state.phase = "title"
    start_with_people()
    for i = 1, 10 do smolony.add_unit(RIVAL, "musketeer", town.x - 60, town.y - 60 + i * 12) end
    for i = 1, 20 do smolony.add_unit(PLAYER, "musketeer", 200, 300 + i * 12) end
    state.rival_awake, state.tick = true, minute * 3600
    step(240)
    assert((event_count("wave") > 0) == (minute == 16), minute .. ":00, waves " .. event_count("wave")) -- 11:00 is tried first
  end
end)

test("at 20:00 the stronger town center wins, then the larger colony, after a countdown", function()
  for number, case in ipairs({
    { own = 0.4, rivals = 0.3, more = RIVAL, winner = PLAYER }, { own = 0.3, rivals = 0.4, more = PLAYER, winner = RIVAL },
    { own = 0.4, rivals = 0.4, more = PLAYER, winner = PLAYER }, { own = 0.4, rivals = 0.4, more = RIVAL, winner = RIVAL },
  }) do
    local own_town, rivals = start_with_people()
    own_town.health, rivals.health = own_town.health * case.own, rivals.health * case.rivals
    smolony.add_unit(case.more, "settler", case.more == PLAYER and 600 or 640, 620)
    local ends = Rules.TIME_UP.time
    state.tick = ends - Rules.TIME_UP.warning - 30
    step(12)
    assert(not entities.u_countdown.text:find("wins"), entities.u_countdown.text)
    step(30)
    assert(entities.u_countdown.text:find("In 90 s the stronger town center wins"), entities.u_countdown.text)
    assert(state.message:find("The match ends at 20:00"), state.message)
    own_town.struck = state.tick
    step(1)
    assert(entities.u_countdown.text:find("In %d+ s the stronger"), "the alarm hides the countdown")
    state.tick = ends - 5
    step(3)
    assert(state.phase == "playing")
    step(10)
    assert(state.phase == "over" and state.winner == case.winner and event_count("time up") == number, "winner " .. tostring(state.winner))
    local why = case.own == case.rivals and "colony has more people" or "town center has more health left"
    assert(entities.z_line1.text:find("Time is up") and entities.z_line1.text:find(why), entities.z_line1.text)
    step(120)
  end
end)

test("a colony becomes a Township for its price, and trains no settlers meanwhile", function()
  start()
  local side = state.sides[PLAYER]
  build_button(CHARTER)
  assert(state.choosing == "charter")
  button(GROWERS)
  assert(not side.advancing and state.message:find("Not enough"), state.message)
  give_goods(1000, 1000, 1000)
  button(10) -- later
  assert(not state.choosing)
  train_button(SETTLER)
  build_button(CHARTER)
  button(GROWERS)
  assert(not side.advancing and state.message:find("finish training"), state.message)
  step(16 * 60)
  local food, gold = side.stock.food, side.stock.gold
  button(GROWERS)
  assert(side.advancing and not state.choosing and state.page == "train")
  assert(side.stock.food >= food - 350 and side.stock.food <= food - 349 and side.stock.gold == gold - 150)
  button(SETTLER)
  assert(#smolony.town_of(PLAYER).queue == 0 and state.message:find("Township"), state.message)
  build_button(FARM)
  assert(not state.placing and state.message:find("Township"), state.message)
  step(45 * 60)
  assert(side.charter == "growers" and not side.advancing and event_count("charter growers") == 1)
  train_button(SETTLER)
  assert(#smolony.town_of(PLAYER).queue == 1)
  build_button(CHARTER)
  assert(state.choosing and entities.u_title2.text == "GUNNERS", "the next charter is that of a Province")
end)

test("growers gather 20% faster, and militia have 10% more health", function()
  local gathered = {}
  for run = 1, 2 do
    start()
    if run == 2 then state.sides[PLAYER].charter = "growers" end
    local trees = node("wood")
    local settler = smolony.add_unit(PLAYER, "settler", trees.x, trees.y + 18)
    press_unit(settler)
    press(trees.x, trees.y)
    step(200)
    local before = trees.amount
    step(5500)
    gathered[run] = before - trees.amount
    state.phase = "title"
  end
  assert(gathered[1] == 50 and gathered[2] == 60, gathered[1] .. " and " .. gathered[2])
  start()
  give_goods(1000, 1000, 1000)
  local old = smolony.add_unit(PLAYER, "pikeman", 600, 500)
  old.health = 60
  build_button(CHARTER)
  button(MILITIA)
  step(45 * 60)
  assert(math.abs(old.health - 66) < 0.01, old.health)
  assert(math.abs(smolony.add_unit(PLAYER, "pikeman", 600, 500).health - 132) < 0.01)
  assert(smolony.add_unit(PLAYER, "settler", 600, 500).health == 60)
  assert(smolony.add_unit(RIVAL, "pikeman", 700, 500).health == 120)
end)

test("idle soldiers at home answer an attack on the other side of their town, and go back after it", function()
  for _, team in ipairs({ PLAYER, RIVAL }) do -- the same rule for both
    start()
    local town, front = smolony.town_of(team), team == PLAYER and 1 or -1
    for _, settler in ipairs(own("settler", team)) do settler.health = 0 end
    state.anyone_died = true
    step(1)
    local house
    for row = town.row - 12, town.row + 14 do
      for column = town.column + front * 12, town.column + front * 20, front do
        if not house and smolony.can_place("house", column, row) then house = smolony.add_building(team, "house", column, row, true) end
      end
    end
    local guards = {}
    for i = 1, 5 do guards[i] = smolony.add_unit(team, "pikeman", town.x - front * 80, town.y - 40 + i * 14) end
    local far = smolony.add_unit(team, "pikeman", 600, team == PLAYER and 40 or 960)
    step(60)
    local raider = smolony.add_unit(3 - team, "musketeer", house.x + front * 70, house.y)
    raider.order, raider.target, raider.pace = "attack", house.id, 1
    for _ = 1, 60 do if raider.health <= 0 then break end step(30) end
    assert(raider.health <= 0, "nobody helped")
    assert(house.health > 0 and far.foe == nil, "one who stands far away was called")
    step(900)
    for _, guard in ipairs(guards) do
      if guard.health > 0 then
        assert((guard.x - guard.post_x) ^ 2 + (guard.y - guard.post_y) ^ 2 < 50 ^ 2, "a guard did not go back")
      end
    end
    state.phase = "title"
  end
end)

test("a message says once that the berries near home run out, and what to do", function()
  start()
  local town, home = smolony.town_of(PLAYER), {}
  for _, other in ipairs(state.nodes) do
    if other.kind == "food" and math.sqrt((other.x - town.x) ^ 2 + (other.y - town.y) ^ 2) < 240 then home[#home + 1] = other end
  end
  assert(#home >= 3 and home[1].amount == 600)
  for i, bush in ipairs(home) do bush.amount = i == 1 and 401 or 1 end
  local settler = own("settler")[1]
  settler.order, settler.job, settler.target = "gather", "food", home[1].id
  for i = 2, #home do smolony.remove_node(home[i]) end
  for _ = 1, 100 do if state.sides[PLAYER].food_is_low then break end step(60) end
  assert(home[1].amount == 380 and state.message:find("berries near your town run out. Farms need a Township"), state.message)
end)

test("a farm feeds three settlers for ever, and there are three farms at most", function()
  start()
  local side = state.sides[PLAYER]
  side.charter = "militia"
  give_goods(0, 1000, 0)
  build_button(FARM)
  local x, y = open_place("farm")
  press(x, y)
  assert(side.stock.wood == 920 and state.page == "train", "the bar goes back to people")
  local farm, town = state.buildings[3], smolony.town_of(PLAYER)
  step(2400)
  assert(farm.done and smolony.workers_of(farm) == 1, "its builder stays")
  drag(town.x - 180, town.y - 90, town.x + 180, town.y + 90)
  assert(#state.selected == 5, #state.selected)
  press(x, y)
  assert(smolony.workers_of(farm) == 3 and state.message:find("takes 3"), state.message)
  step(600)
  local made = farm.made
  step(1400)
  assert(farm.made - made >= 29 and farm.made - made <= 31, farm.made - made)
  -- A fourth finds the bar, the farm and its settlers unchanged.
  local extra = smolony.add_unit(PLAYER, "settler", 600, 500)
  press_unit(extra)
  press(x, y)
  assert(extra.order == "idle" and smolony.workers_of(farm) == 3)
  smolony.add_building(PLAYER, "farm", 45, 43, true)
  smolony.add_building(PLAYER, "farm", 60, 43, true)
  build_button(FARM)
  assert(not state.placing and state.message:find("most"), state.message)
end)

test("a settler whose farm is destroyed looks for other food", function()
  start()
  state.sides[PLAYER].charter = "growers"
  local farm = smolony.add_building(PLAYER, "farm", smolony.town_of(PLAYER).column + 10, smolony.town_of(PLAYER).row, true)
  local settler = own("settler")[1]
  press_unit(settler)
  press(farm.x, farm.y)
  step(300)
  assert(settler.target == farm.id and farm.made >= 1)
  farm.health = 0
  state.anyone_died = true
  step(2)
  assert(settler.order == "gather" and smolony.thing(settler.target).kind == "food")
end)

test("settlers repair a building for wood, once nobody attacks it, and then go on as before", function()
  start()
  local x, y = open_place("house")
  build_button(HOUSE)
  press(x, y)
  step(1800)
  local house, settler, side = state.buildings[3], own("settler")[1], state.sides[PLAYER]
  assert(house.done)
  press_unit(settler)
  local trees = node("wood")
  press(trees.x, trees.y)
  house.health, house.struck, side.stock.wood = 300, state.tick, 100
  press(house.x, house.y)
  assert(settler.order == "repair" and state.message:find("1 wood for 10 health"), state.message)
  local spent = side.spent.wood
  step(540)
  assert(house.health == 300, "it was repaired while under attack")
  step(900)
  assert(house.health == 600 and side.spent.wood == spent + 30, house.health .. " for " .. side.spent.wood - spent)
  assert(settler.order == "gather" and settler.job == "wood" and event_count("repaired") == 1)
  -- Without wood it stops and says so.
  house.health, house.struck = 300, 0
  press_unit(settler)
  press(house.x, house.y)
  side.stock.wood = 0
  step(300)
  assert(house.health == 300 and settler.order == "gather" and state.message:find("Not enough wood"), state.message)
end)

test("the rival repairs its buildings, for the same wood", function()
  start(true)
  local town = smolony.town_of(RIVAL)
  local house
  for row = town.row - 14, town.row + 14 do
    for column = 70, 100 do
      if not house and smolony.can_place("house", column, row) then house = smolony.add_building(RIVAL, "house", column, row, true) end
    end
  end
  local side = state.sides[RIVAL]
  house.health, house.struck, side.stock.wood = 200, state.tick - 3600, 400
  for _ = 1, 60 do if house.health == 600 then break end step(60) end
  assert(house.health == 600 and side.repaired == 40, house.health .. " for " .. side.repaired)
end)

test("a colony with too few people gives up after 45 seconds in a row", function()
  for team = PLAYER, RIVAL do
    start()
    local other = 3 - team
    local function add(count, side)
      for i = 1, count do smolony.add_unit(side, "settler", side == PLAYER and 400 or 800, 400 + i * 14) end
    end
    add(11, other) -- 16 against 5
    step(100)
    assert(not state.hopeless, "not before 9:15")
    state.tick = 9 * 3600 + 15 * 60 - 1
    step(6)
    assert(state.hopeless.team == team and entities.u_countdown.visible, "it is on the screen")
    assert(entities.u_countdown.text:find("45 s") and entities.u_countdown.text:find("6 people"), entities.u_countdown.text)
    step(40 * 60)
    add(1, team)
    step(6)
    assert(not state.hopeless and not entities.u_countdown.text:find("gives up"), entities.u_countdown.text)
    add(3, other) -- 19 against 6
    step(44 * 60)
    assert(state.phase == "playing" and state.hopeless, "the count began again")
    step(70)
    assert(state.phase == "over" and state.winner == other and event_count("give up") == team)
    assert(not entities.u_countdown.visible, "the end screen needs no countdown")
    step(60)
  end
end)

test("from 12:00 a colony gives up with fewer than half the people", function()
  start()
  for i = 1, 6 do smolony.add_unit(RIVAL, "settler", 800, 400 + i * 14) end -- 11 against 5
  state.tick = 12 * 3600 - 10
  step(9)
  assert(not state.hopeless)
  step(2)
  assert(state.hopeless and state.hopeless.needs == 6)
end)

-- ---- The view

local function near(a, b) return math.abs(a - b) < 1 end

test("the view starts at the player's town center, and a drag moves it and nothing else", function()
  start()
  local town, view = smolony.town_of(PLAYER), state.view
  assert(near(view.y, town.y) and math.abs(view.x - town.x) < 60, view.x .. "," .. view.y)
  button(IDLE)
  look_at(600, 500)
  step(1, "@300,200")
  step(1, "@240,170")
  step(3, "@150,140")
  step(1)
  assert(near(view.x, 600 + 150 / camera.zoom) and near(view.y, 500 + 60 / camera.zoom), view.x .. "," .. view.y)
  assert(#state.selected == 5 and own("settler")[1].order == "idle", "a drag gives no orders")
  -- The land stops at its edges.
  for _ = 1, 9 do
    step(1, "@100,60")
    step(1, "@600,300")
    step(1)
  end
  assert(near(camera.x, 0) and near(camera.y + 16 / camera.zoom, 0), camera.x .. "," .. camera.y)
end)

test("arrow keys move the view, and ZOOM keeps its middle", function()
  start()
  local view = state.view
  look_at(600, 500)
  step(30, "right+down")
  assert(view.x > 700 and view.y > 600)
  step(60, "left")
  assert(view.x < 600)
  look_at(600, 500)
  local before, seen = camera.zoom, {}
  for i = 1, 3 do
    side_button(ZOOM)
    step(60)
    seen[i] = camera.zoom
    assert(near(view.x, 600) and near(view.y, 500))
  end
  assert(seen[1] > before and seen[2] < before and seen[3] == before)
end)

test("the small map shows both colonies, and the view goes where it is touched", function()
  start()
  step(12)
  local colors = {}
  for name, e in pairs(entities) do
    if name:find("^m%d") and e.visible then colors[e.color] = (colors[e.color] or 0) + 1 end
  end
  assert(colors["#3b79f8"] == 1 and colors["#f04026"] == 1 and colors["#cfe0ff"] == 5 and colors["#ffc4b8"] == 5)
  button(IDLE)
  local town = smolony.town_of(RIVAL)
  tap(5 + town.x * 90 / 1200, 226 + town.y * 75 / 1000)
  assert(math.abs(state.view.x - town.x) < 60 and near(state.view.y, town.y))
  assert(own("settler")[1].order == "idle", "it gives no orders")
  step(2, "@50,263")
  step(2, "@20,240")
  assert(state.view.x < 250 and state.view.y < 250, "it follows the finger")
  step(1)
end)

test("BOX is for one box, and can be put away", function()
  start()
  side_button(BOX)
  assert(state.boxing)
  side_button(BOX)
  assert(not state.boxing)
  local first, last = own("settler")[1], own("settler")[5]
  drag(first.x - 15, first.y - 20, last.x + 15, last.y + 10)
  assert(#state.selected == 5 and not state.boxing, #state.selected)
end)

test("a message about an attack leads there", function()
  start()
  clear_field()
  local house = smolony.add_building(PLAYER, "house", 60, 50, true)
  add_threat("musketeer", house.x + 60, house.y)
  step(200)
  assert(state.message:find("under attack"), state.message)
  step(6)
  tap(320, 312)
  assert(near(state.view.x, house.x) and near(state.view.y, house.y), state.view.x .. "," .. state.view.y)
end)

test("ARMY a second time goes to the army, and aiming near an edge moves the view", function()
  start()
  clear_field()
  local pikeman = smolony.add_unit(PLAYER, "pikeman", 600, 500)
  button(ARMY)
  assert(state.view.x < 400)
  button(ARMY)
  assert(near(state.view.x, pikeman.x) and near(state.view.y, pikeman.y))
  build_button(HOUSE)
  step(30, "@635,160")
  assert(state.view.x > 660 and state.placing == "house", state.view.x)
  step(1)
end)

test("a tap on a settler who stands in front of berries selects the settler", function()
  start()
  local berries, settlers = node("food"), own("settler")
  local worker = smolony.add_unit(PLAYER, "settler", berries.x + 2, berries.y + 13)
  press_unit(settlers[1])
  press_unit(worker)
  assert(#state.selected == 1 and state.selected[1] == worker.id and settlers[1].order == "idle")
  press(berries.x, berries.y)
  assert(worker.order == "gather" and worker.target == berries.id)
end)

test("a colony may have 6 barracks, and says so when it wants more", function()
  start()
  for i = 0, 5 do smolony.add_building(PLAYER, "barracks", 40 + i % 3 * 7, 40 + i // 3 * 7, true) end
  state.sides[PLAYER].wood = 5000
  build_button(BARRACKS)
  assert(not state.placing and state.message == "You have 6 barracks, the most there can be.", state.message)
end)

test("everything in the lower corners of the map can be brought out from below the small map and the buttons", function()
  start()
  local units = { smolony.add_unit(PLAYER, "settler", 6, 994), smolony.add_unit(PLAYER, "settler", 1194, 994) }
  for _ = 1, 3 do
    side_button(ZOOM)
    step(60)
    for i, unit in ipairs(units) do
      for _ = 1, 12 do -- with a finger, as far as it goes
        step(1, i == 1 and "@110,200" or "@560,200")
        step(1, i == 1 and "@540,40" or "@110,40")
        step(1)
      end
      local x, y = on_screen(unit.x, unit.y)
      assert(x > 0 and x < 640 and y > 16 and y < 223, "zoom " .. camera.zoom .. ": " .. x .. "," .. y)
      tap(on_screen(unit.x, unit.y - 8))
      assert(#state.selected == 1 and state.selected[1] == unit.id, "zoom " .. camera.zoom .. ", corner " .. i)
      -- Beyond the fence is only grass. Whoever is sent there stays on the map.
      tap(on_screen(600, 1030))
      step(30)
      assert(unit.x > 0 and unit.x < 1200 and unit.y < 1000, unit.x .. "," .. unit.y)
      unit.x, unit.y = i == 1 and 6 or 1194, 994
    end
  end
end)

test("a tap on the small map, BOX or ZOOM never reaches the land behind", function()
  start()
  clear_field()
  local chosen = smolony.add_unit(PLAYER, "pikeman", 600, 500)
  local function try(x, y)
    look_at(600, 500)
    -- Somebody of ours stands right there, whom a tap on the land would select.
    local wx, wy = camera.x + x / camera.zoom, camera.y + y / camera.zoom
    local other = smolony.add_unit(PLAYER, "settler", wx, wy + 8)
    button(ARMY)
    assert(#state.selected == 1 and state.selected[1] == chosen.id)
    look_at(600, 500)
    tap(x, y)
    assert(#state.selected == 1 and state.selected[1] == chosen.id and chosen.order == "idle", x .. "," .. y .. " " .. chosen.order)
    other.x, other.y = 100, 100
    state.boxing, state.view.zoom = false, 1
    step(60)
  end
  for _, x in ipairs({ 3, 30, 60, 96 }) do
    for _, y in ipairs({ 224, 260, 303 }) do try(x, y) end
  end
  for _, x in ipairs({ 589, 614, 639 }) do
    for _, y in ipairs({ 249, 261, 275, 289, 303, 305 }) do try(x, y) end
  end
end)

local function has_sign(unit)
  for name in pairs(entities) do if name == "j" .. unit.id then return true end end
  return false
end

test("units behind any building are shown in front of it, and a tap there selects them", function()
  start()
  clear_field()
  for i, kind in ipairs({ "house", "barracks", "farm", "foundry", "blockhouse", "town" }) do
    local building = kind == "town" and smolony.town_of(PLAYER) or smolony.add_building(PLAYER, kind, 32 + i * 9, 50, true)
    local signs = 0
    for dx = -30, 30, 15 do
      local unit = smolony.add_unit(PLAYER, "pikeman", building.x + dx, building.y - building.rows * 5 - 6)
      step(9)
      if has_sign(unit) then signs = signs + 1 end
      assert(unit.y < building.y, kind)
      press(building.x, building.y)
      press_unit(unit)
      assert(#state.selected == 1 and state.selected[1] == unit.id, kind .. " " .. dx)
      unit.health, state.anyone_died = 0, true
      step(2)
      assert(not has_sign(unit), "its sign goes with it")
    end
    -- A foundry is so low that whoever stands behind it can be seen.
    assert(signs > 0 or kind == "foundry", "nobody was hidden by a " .. kind)
  end
end)

test("only the newest of the fallen stay, and not for long", function()
  start()
  for i = 1, 20 do smolony.add_unit(PLAYER, "pikeman", 500 + i * 13, 500).health = 0 end
  state.anyone_died = true
  step(5)
  assert(#state.remains == 10, #state.remains)
  step(240)
  assert(#state.remains == 0, #state.remains)
end)

-- ---- The foundry, the ranger and the blockhouse

local function title(i) return entities["u_title" .. i].text end
local function note(i) return entities["u_note" .. i].text .. " " .. entities["u_more" .. i].text end
local function is_dark(i) return entities["h_button" .. i].frame == 2 end

test("what needs a Township is dark, says so and costs nothing before", function()
  start()
  local side = state.sides[PLAYER]
  give_goods(1000, 1000, 1000)
  step(6)
  assert(title(RANGER) == "RANGER" and note(RANGER) == "needs a Township" and is_dark(RANGER), note(RANGER))
  assert(note(MUSKETEER) == "needs a barracks" and is_dark(MUSKETEER), note(MUSKETEER))
  train_button(RANGER)
  assert(state.message:find("foundry") and state.message:find("Township"), state.message)
  for i, name in pairs({ [FARM] = "farm", [FOUNDRY] = "foundry", [BLOCKHOUSE] = "blockhouse" }) do
    build_button(i)
    assert(title(i) == name:upper() and note(i) == "needs a Township" and is_dark(i), title(i) .. note(i))
    assert(not state.placing and state.message:find(name) and state.message:find("Township"), state.message)
  end
  assert(side.stock.wood == 1000 and side.stock.gold == 1000 and #state.buildings == 2)
  side.charter = "growers"
  step(6)
  assert(note(FOUNDRY) == "150 wood  " and not is_dark(FOUNDRY), note(FOUNDRY))
  assert(note(BLOCKHOUSE) == "100 wood 50 gold" and not is_dark(BLOCKHOUSE), note(BLOCKHOUSE))
  button(PAGE)
  assert(note(RANGER) == "needs a foundry" and is_dark(RANGER), note(RANGER))
end)

test("a foundry built by touch trains rangers for their price", function()
  start()
  clear_field()
  local side = state.sides[PLAYER]
  side.charter = "growers"
  give_goods(0, 150, 0)
  build_button(FOUNDRY)
  press(open_place("foundry"))
  assert(side.stock.wood == 0 and state.page == "train")
  step(3000)
  assert(event_count("built foundry") == 1)
  local food, wood = side.stock.food, side.stock.wood
  give_goods(40, 50, 0)
  train_button(RANGER)
  assert(side.stock.food == 0 and side.stock.wood == 0 and title(RANGER) == "RANGER +1", title(RANGER))
  step(22 * 60 - 30)
  assert(#own("ranger") == 0)
  step(60)
  assert(#own("ranger") == 1 and side.made.ranger == 1 and side.made.foundry == 1)
  button(ARMY)
  assert(#state.selected == 1 and entities.u_message.text:find("1 ranger"), entities.u_message.text)
end)

test("a colony may have 2 blockhouses, and one more when it loses one", function()
  start()
  clear_field()
  local side = state.sides[PLAYER]
  side.charter = "growers"
  give_goods(0, 1000, 1000)
  for i = 1, 2 do
    build_button(BLOCKHOUSE)
    press(open_place("blockhouse"))
    assert(side.stock.wood == 1000 - i * 100 and side.stock.gold == 1000 - i * 50, "built " .. i)
  end
  build_button(BLOCKHOUSE)
  assert(not state.placing and state.message == "You have 2 blockhouses, the most there can be.", state.message)
  state.buildings[#state.buildings].health = 0
  state.anyone_died = true
  step(1)
  button(BLOCKHOUSE)
  assert(state.placing == "blockhouse")
end)

-- Sends soldiers against a blockhouse of the rival. Returns how many fell, and if it stands.
local function storm(kind, count)
  start()
  clear_field()
  local tower = smolony.add_building(RIVAL, "blockhouse", 60, 50, true)
  for i = 1, count do
    local unit = smolony.add_unit(PLAYER, kind, 430, 440 + i * 14)
    unit.order, unit.target, unit.pace = "attack", tower.id, 1
  end
  for _ = 1, 200 do
    if not smolony.thing(tower.id) or #own(kind) == 0 then break end
    step(30)
  end
  local result = count - #own(kind)
  local stands = smolony.thing(tower.id) ~= nil
  state.phase = "title"
  return result, stands
end

test("before 9:00 one blockhouse takes 2 to 4 of 8 musketeers with it, but at most 1 of 8 pikemen", function()
  local lost, stands = storm("musketeer", 8)
  assert(not stands and lost >= 2 and lost <= 4, lost .. " musketeers fell")
  lost, stands = storm("pikeman", 8)
  assert(not stands and lost <= 1, lost .. " pikemen fell")
  lost, stands = storm("musketeer", 2)
  assert(stands and lost == 2, "two are too few")
end)

test("a blockhouse shoots 10 a second as far as 132, only once it is ready", function()
  start()
  clear_field()
  local tower = smolony.add_building(PLAYER, "blockhouse", 60, 50, false)
  local foe = add_threat("settler", tower.x + 130, tower.y)
  foe.x, foe.y = tower.x + 130, tower.y
  step(300)
  assert(foe.health == 1000000)
  tower.done = true
  step(600)
  local lost = 1000000 - foe.health
  assert(lost >= 80 and lost <= 100, lost)
  foe.x = tower.x + 134
  local before = foe.health
  step(120)
  assert(foe.health == before)
end)

test("only a siege gun reaches a blockhouse or a town center from out of its range", function()
  for _, building in ipairs({ "blockhouse", "town" }) do
    local rule = smolony.BUILDINGS[building]
    for kind, unit in pairs(smolony.UNITS) do
      if unit.siege then
        assert(unit.range > rule.gun.range, building)
      elseif building == "blockhouse" then
        assert(unit.range + rule.columns * 5 < rule.gun.range, kind)
      end
    end
  end
end)

test("after an attack the rival builds a blockhouse on that side, at its price", function()
  start(true)
  local side, town = state.sides[RIVAL], smolony.town_of(RIVAL)
  side.charter = "growers"
  for good in pairs(side.stock) do side.stock[good] = 1000 end
  step(1200)
  assert(not side.made.blockhouse)
  -- Attacked from below.
  side.alarms, side.struck_x, side.struck_y = 2, town.x, town.y + 200
  local tower
  for _ = 1, 300 do
    if not tower then step(20) end
    for _, building in ipairs(state.buildings) do if building.kind == "blockhouse" then tower = building end end
  end
  assert(tower and tower.team == RIVAL and tower.y > town.y + 20, tower and tower.y - town.y)
  for _, unit in ipairs(own("settler", RIVAL)) do assert(unit.health > 0) end
  step(3000)
  assert(side.made.blockhouse == 1)
end)

-- ---- The Province, siege guns and upgrades

-- Puts a finished building of the player on open ground.
local function own_building(kind)
  local x, y = open_place(kind)
  local size = smolony.BUILDINGS[kind]
  return smolony.add_building(PLAYER, kind, math.floor((x - size.columns * 5) / 10 + 0.5) + 1, math.floor((y - size.rows * 5) / 10 + 0.5) + 1, true)
end
local function select_building(building)
  look_at(building.x, building.y)
  state.selected = {}
  press(building.x, building.y)
  assert(state.building == building.id, "the building is not selected")
  step(6)
end

test("a Province needs a Township, costs three goods, and trains no settlers meanwhile", function()
  start()
  local side = state.sides[PLAYER]
  give_goods(1000, 1000, 1000)
  local ok, why = smolony.advance(PLAYER, "gunners")
  assert(not ok and why:find("Township") and side.stock.food == 1000, why)
  side.charter = "growers"
  assert(not smolony.advance(PLAYER, "militia"), "a second charter for a Township")
  give_goods(300, 199, 300)
  build_button(CHARTER)
  step(6)
  assert(title(GUNNERS) == "GUNNERS" and title(HARBOUR) == "HARBOUR", title(2) .. title(4))
  button(HARBOUR)
  assert(not side.advancing and state.message:find("Not enough wood"), state.message)
  give_goods(1000, 1000, 1000)
  button(HARBOUR)
  assert(side.advancing and side.stock.wood == 800 and side.stock.gold == 700 and side.stock.food <= 701, side.stock.wood)
  train_button(SETTLER)
  assert(#smolony.town_of(PLAYER).queue == 0 and state.message:find("Province"), state.message)
  step(45 * 60 - 60)
  assert(not side.province)
  step(120)
  assert(side.province == "harbour" and side.charter == "growers" and event_count("province harbour") == 1)
  train_button(SETTLER)
  assert(#smolony.town_of(PLAYER).queue == 1)
  give_goods(1000, 1000, 1000)
  assert(not smolony.advance(PLAYER, "gunners") and side.stock.gold == 1000, "a third charter")
end)

test("the button for a siege gun is dark without a Province, and says so", function()
  start()
  local side = state.sides[PLAYER]
  give_goods(1000, 1000, 1000)
  step(6)
  assert(title(GUN) == "SIEGE GUN" and note(GUN) == "needs a Province" and is_dark(GUN), note(GUN))
  side.charter = "militia"
  local foundry = own_building("foundry")
  step(6)
  assert(note(GUN) == "needs a Province" and is_dark(GUN), note(GUN))
  train_button(GUN)
  assert(#foundry.queue == 0 and state.message:find("needs a Province"), state.message)
  assert(not smolony.train(foundry, "gun") and side.stock.wood == 1000)
  side.province = "harbour"
  step(6)
  assert(note(GUN) == "120 wood 100 gold" and not is_dark(GUN), note(GUN))
  button(GUN)
  assert(foundry.queue[1] == "gun" and side.stock.wood == 880 and side.stock.gold == 900)
  step(32 * 60 - 30)
  assert(#own("gun") == 0)
  step(60)
  assert(#own("gun") == 1 and side.made.gun == 1)
end)

test("a siege gun counts as two people, in work and on the map", function()
  start()
  local side = state.sides[PLAYER]
  side.charter, side.province = "militia", "harbour"
  give_goods(1000, 1000, 1000)
  local foundry = own_building("foundry")
  local before, room = smolony.population(PLAYER)
  assert(before == 5 and room == 10)
  smolony.add_unit(PLAYER, "gun", 600, 500)
  assert(smolony.population(PLAYER) == 7)
  for _ = 1, 2 do smolony.add_unit(PLAYER, "pikeman", 600, 500) end
  assert(not smolony.train(foundry, "gun") and side.stock.wood == 1000, "a gun for one free place")
  state.units[#state.units].health, state.anyone_died = 0, true
  step(1)
  assert(smolony.train(foundry, "gun") and smolony.population(PLAYER) == 10)
  smolony.upgrade(foundry, "tools")
  assert(smolony.population(PLAYER) == 10, "an upgrade is nobody")
end)

test("a siege gun shoots a blockhouse and a town center and is not hit by them, and is weak against soldiers", function()
  start()
  clear_field()
  for _, unit in ipairs(own("settler", RIVAL)) do unit.health = 0 end
  state.anyone_died = true
  step(1)
  local tower = smolony.add_building(RIVAL, "blockhouse", 65, 49, true)
  local gun = smolony.add_unit(PLAYER, "gun", tower.x - 220, tower.y)
  gun.order, gun.target, gun.pace = "attack", tower.id, 1
  step(1200)
  assert(tower.health < smolony.BUILDINGS.blockhouse.health and gun.health == 120, gun.health)
  assert(event_count("lose") == 0)
  local town = smolony.town_of(RIVAL)
  tower.health, state.anyone_died = 0, true
  gun.x, gun.y = town.x - 60, town.y - 230
  gun.order, gun.target, gun.pace = "attack", town.id, 1
  step(1500)
  assert(town.health < 6500 and gun.health == 120, gun.health .. " " .. town.health)
  assert(state.sides[RIVAL].town_damage.gun > 0)
  -- A single musketeer who comes near takes it.
  local foe = smolony.add_unit(RIVAL, "musketeer", gun.x - 40, gun.y)
  for _ = 1, 60 do if gun.health > 0 then step(30) end end
  assert(gun.health <= 0 and foe.health > 0, "the gun won")
end)

test("a siege gun shoots at a blockhouse in its range before the town center it was sent to", function()
  start()
  clear_field()
  local town = smolony.town_of(RIVAL)
  local gun = smolony.add_unit(PLAYER, "gun", 540, 500)
  local tower = smolony.add_building(RIVAL, "blockhouse", 65, 49, true)
  gun.order, gun.target, gun.pace = "attack", town.id, 1
  step(400)
  assert(tower.health < smolony.BUILDINGS.blockhouse.health and gun.target == town.id and gun.x < 560, gun.x)
end)

test("gunners pay and wait 25% less for siege guns only, and harbour does not", function()
  start()
  local side = state.sides[PLAYER]
  side.charter = "militia"
  local before = smolony.points_needed(side)
  side.province = "gunners"
  local cost, time = smolony.price_of(PLAYER, "gun")
  assert(cost.wood == 90 and cost.gold == 75 and time == 24 * 60)
  cost, time = smolony.price_of(PLAYER, "ranger")
  assert(cost.food == 40 and cost.wood == 50 and time == 22 * 60 and smolony.points_needed(side) == before)
  give_goods(0, 90, 75)
  local foundry = own_building("foundry")
  step(6)
  assert(note(GUN) == "90 wood 75 gold", note(GUN))
  assert(smolony.train(foundry, "gun") and side.stock.wood == 0 and side.stock.gold == 0)
  step(24 * 60 + 5)
  assert(#own("gun") == 1)
  side.province = "harbour"
  assert(smolony.points_needed(side) == before and smolony.price_of(PLAYER, "gun").wood == 120)
end)

test("one upgrade as a Township, a second as a Province, and the third is refused", function()
  start()
  local side = state.sides[PLAYER]
  give_goods(1000, 1000, 1000)
  local foundry = own_building("foundry")
  assert(not smolony.upgrade(foundry, "tools"), "without a charter")
  side.charter = "growers"
  select_building(foundry)
  assert(title(POWDER) == "FINE POWDER" and title(POINTS) == "STEEL POINTS" and title(TOOLS) == "IRON TOOLS", title(TOOLS))
  button(TOOLS)
  assert(foundry.queue[1] == "tools" and side.stock.wood == 900 and side.stock.gold == 900 and not state.building)
  select_building(foundry)
  assert(note(TOOLS):find("in work") and note(POWDER):find("needs a Province") and is_dark(POWDER), note(POWDER))
  button(POWDER)
  assert(#foundry.queue == 1 and state.message:find("second upgrade needs a Province"), state.message)
  step(40 * 60 + 5)
  assert(side.upgrades.tools and event_count("upgraded tools") == 1)
  button(POWDER)
  assert(#foundry.queue == 0 and side.stock.wood == 900)
  side.province = "gunners"
  step(6)
  button(POWDER)
  assert(foundry.queue[1] == "powder" and side.stock.wood == 800)
  select_building(foundry)
  assert(note(POINTS):find("you have two") and is_dark(POINTS), note(POINTS))
  button(POINTS)
  assert(#foundry.queue == 1 and side.stock.wood == 800 and state.message:find("two upgrades"), state.message)
  -- A lost foundry takes the upgrade in work with it, and another may be made instead.
  foundry.health, state.anyone_died = 0, true
  step(1)
  local other = own_building("foundry")
  assert(smolony.upgrade(other, "points") and not smolony.upgrade(other, "powder"))
end)

test("each upgrade makes its own things 15% better", function()
  start()
  clear_field()
  local side = state.sides[PLAYER]
  local function hit(kind)
    local soldier, foe = smolony.add_unit(PLAYER, kind, 600, 500), smolony.add_unit(RIVAL, "settler", 612, 500)
    foe.health, soldier.health = 100000, 100000
    for _ = 1, 300 do if foe.health == 100000 then step(1) end end
    local lost = 100000 - foe.health
    foe.health, soldier.health, state.anyone_died = 0, 0, true
    step(1)
    return lost
  end
  local before = {}
  for _, kind in ipairs(Rules.SOLDIERS) do before[kind] = hit(kind) end
  for upgrade, kinds in pairs({ powder = { musketeer = true, ranger = true }, points = { pikeman = true, cavalry = true } }) do
    side.upgrades = { [upgrade] = 1 }
    for _, kind in ipairs(Rules.SOLDIERS) do
      local now = hit(kind) / before[kind]
      assert(math.abs(now - (kinds[kind] and 1.15 or 1)) < 0.001, upgrade .. " " .. kind .. " " .. now)
    end
  end
  side.upgrades = { tools = 1 }
  for _, good in ipairs({ "food", "wood", "gold" }) do
    local source = node(good)
    local settler = smolony.add_unit(PLAYER, "settler", source.x, source.y + 18)
    settler.order, settler.job, settler.target = "gather", good, source.id
    for _ = 1, 300 do if source.amount == source.full then step(1) end end
    local work = settler.work
    step(1)
    assert(math.abs(settler.work - work - (good == "food" and 1 or 1.15)) < 0.001, good .. " " .. settler.work - work)
  end
end)

test("the books of the player balance through a Province, upgrades and siege guns", function()
  start()
  local side = state.sides[PLAYER]
  side.charter = "growers"
  for good in pairs(side.stock) do
    side.earned[good] = side.earned[good] + 2000 - side.stock[good] + side.spent[good]
    side.stock[good], side.spent[good] = 2000, 0
    side.earned[good] = 2000
  end
  local foundry = own_building("foundry")
  own_building("house")
  build_button(CHARTER)
  button(GUNNERS)
  step(46 * 60)
  train_button(GUN)
  select_building(foundry)
  button(POWDER)
  select_building(foundry)
  button(POINTS)
  step(110 * 60)
  assert(#own("gun") == 1 and side.upgrades.powder and side.upgrades.points)
  assert(side.spent.food == 300 and side.spent.wood == 200 + 90 + 200 and side.spent.gold == 300 + 75 + 200, side.spent.wood)
  for good in pairs(side.stock) do assert(side.stock[good] == side.earned[good] - side.spent[good], good) end
end)

test("the rival becomes a Province and makes siege guns and upgrades, at the same prices", function()
  start(true)
  local side, town = state.sides[RIVAL], smolony.town_of(RIVAL)
  side.charter = "growers"
  for i = 1, 6 do smolony.add_unit(RIVAL, "settler", town.x, town.y + 60) end
  for i = 1, 7 do smolony.add_unit(RIVAL, "pikeman", town.x - 60, town.y - 40 + i * 12) end
  for good in pairs(side.stock) do side.stock[good] = 700 side.earned[good] = side.spent[good] + 700 end
  step(41)
  assert(side.advancing and Rules.CHARTERS[side.advancing.charter].province)
  for _ = 1, 30 do if not (side.made.gun and side.upgrades.points) then step(600) end end
  assert(side.made.gun and side.upgrades.points, "no gun or upgrade")
  for good in pairs(side.stock) do assert(math.abs(side.stock[good] - (side.earned[good] - side.spent[good])) < 0.001, good) end
end)

test("the town center of a Province has a picture of its own", function()
  start()
  local town, side = smolony.town_of(PLAYER), state.sides[PLAYER]
  local function shown(sprite)
    for _, entity in pairs(entities) do if entity.sprite == sprite and entity.visible ~= false then return true end end
  end
  step(1)
  assert(shown("town") and not shown("province"))
  side.charter, side.province = "growers", "harbour"
  step(1)
  assert(shown("province"))
  local foe = smolony.add_unit(RIVAL, "pikeman", town.x + 60, town.y)
  town.health, state.anyone_died = 0, true
  step(5)
  assert(state.phase == "over" and foe)
end)

test("soldiers alone need more than twice as long for a town center as siege guns", function()
  local took = {}
  for run, kind in ipairs({ "pikeman", "gun" }) do
    start()
    local town = smolony.town_of(RIVAL)
    for i = 1, 15 do smolony.add_unit(RIVAL, "settler", 600, 300 + i * 14) end
    state.tick = 10 * 3600 + 1800
    for i = 1, kind == "gun" and 8 or 20 do
      local unit = smolony.add_unit(PLAYER, kind, town.x - (kind == "gun" and 150 or 60), town.y - 90 + i * 12)
      unit.order, unit.target, unit.pace, unit.health = "attack", town.id, 1, 100000
    end
    for _ = 1, 9000 do
      step(1)
      took[run] = took[run] or town.struck and state.tick
      if state.phase == "over" then break end
    end
    assert(state.phase == "over" and state.winner == PLAYER, kind)
    took[run] = (state.tick - took[run]) / 60
    step(120)
  end
  assert(took[2] >= 40 and took[2] <= 60 and took[1] > took[2] * 2 and took[1] < 130, took[1] .. " and " .. took[2])
end)

-- The engine draws a text without letters as a filled box.
test("the line of text is never empty when a message makes way for prices", function()
  start()
  local side = state.sides[PLAYER]
  side.charter = "growers"
  give_goods(1000, 1000, 1000)
  local foundry = own_building("foundry")
  state.message, state.message_until = "Something happened.", state.tick + 600
  step(6)
  assert(entities.u_message.text == "Something happened.")
  select_building(foundry)
  assert(entities.u_message.text ~= "" and entities.u_message.text ~= "Something happened.", entities.u_message.text)
  state.building = nil
  step(6)
  state.selected, state.message, state.message_until = {}, "Something happened.", state.tick + 600
  build_button(CHARTER)
  step(6)
  assert(state.choosing == "charter")
  assert(entities.u_message.text ~= "", "the page of charters")
end)

-- ---- The river, the fords and the landing places

local Map = smolony.Map
-- Soldiers in a column at x, y, `gap` apart.
local function soldiers_at(team, kind, count, x, y, gap)
  local units = {}
  for i = 1, count do units[i] = smolony.add_unit(team, kind, x, y + (i - (count + 1) / 2) * (gap or 14)) end
  return units
end

test("every town, resource and landing place can be reached on 200 maps, which are the same for both sides", function()
  for map = 1, 200 do
    start()
    local seen, list = {}, { Map.cell_at(state.landings[1].x, state.landings[1].y) // 1 }
    seen[list[1]] = true
    local i = 1
    while list[i] do
      for _, by in ipairs({ -1, 1, -Map.STRIDE, Map.STRIDE }) do
        local cell = list[i] + by
        if not seen[cell] and Map.ground[cell] == Map.OPEN then
          seen[cell] = true
          list[#list + 1] = cell
        end
      end
      i = i + 1
    end
    assert(seen[Map.cell_at(state.landings[2].x, state.landings[2].y) // 1], "map " .. map .. ": the fords are apart")
    for _, things in ipairs({ state.buildings, state.nodes }) do
      for _, thing in ipairs(things) do
        local touched = false
        for row = thing.row - 1, thing.row + thing.rows do
          for column = thing.column - 1, thing.column + thing.columns do
            touched = touched or seen[row * Map.STRIDE + column + 1] == true
          end
        end
        assert(touched, "map " .. map .. ": nobody gets to the " .. thing.kind .. " at " .. thing.x .. "," .. thing.y)
      end
    end
    local a, b = state.landings[1], state.landings[2]
    assert(math.abs(a.x + b.x - 1200) < 0.001 and a.y + b.y == 1000 and a.y <= 310)
    for row = 1, 100 do assert(math.abs(state.river[row] + state.river[101 - row] - 1200) < 0.001) end
    state.phase = "title"
  end
end)

test("60 units cross a ford both ways without a jam, and nobody walks in the water", function()
  start()
  for _, ford in ipairs(state.landings) do
    clear_soldiers()
    local left, right = {}, {}
    for i = 0, 29 do
      left[#left + 1] = smolony.add_unit(PLAYER, "pikeman", ford.x - 100 - i % 5 * 14, ford.y - 35 + i // 5 * 14)
      right[#right + 1] = smolony.add_unit(PLAYER, "musketeer", ford.x + 100 + i % 5 * 14, ford.y - 35 + i // 5 * 14)
    end
    for _, group in ipairs({ { left, 130 }, { right, -130 } }) do
      require("orders").go_to(group[1], ford.x + group[2], ford.y)
    end
    for _ = 1, 45 do
      step(20)
      for _, unit in ipairs(state.units) do
        local off, away = math.abs(unit.x - state.river[unit.y // 10 + 1]), math.min(math.abs(unit.y - state.landings[1].y), math.abs(unit.y - state.landings[2].y))
        assert(off > 20 or away < 55, "in the water at " .. unit.x .. "," .. unit.y)
      end
    end
    for _, unit in ipairs(left) do assert(unit.x > ford.x + 50, "left at " .. unit.x .. "," .. unit.y) end
    for _, unit in ipairs(right) do assert(unit.x < ford.x - 50, "right at " .. unit.x .. "," .. unit.y) end
  end
end)

test("no building can stand in the river or close a ford", function()
  for _ = 1, 10 do
    start()
    for _, kind in ipairs({ "house", "blockhouse", "farm" }) do
      local size = smolony.BUILDINGS[kind]
      for _, ford in ipairs(state.landings) do
        for row = math.max(1, ford.y // 10 - 7), ford.y // 10 + 7 do
          for column = ford.x // 10 - 9, ford.x // 10 + 9 do assert(not smolony.can_place(kind, column // 1, row // 1), kind .. " at the ford") end
        end
      end
      for row = 1, 98 do assert(not smolony.can_place(kind, (state.river[row] / 10 - size.columns / 2) // 1 + 1, row), kind .. " in the river") end
    end
    state.phase = "title"
  end
end)

test("shots cross the river, and pikemen on the other bank do not run around for them", function()
  start()
  local y = 500
  local x = state.river[50]
  for _, list in ipairs({ state.nodes, state.rocks }) do
    for i = #list, 1, -1 do if math.abs(list[i].x - x) < 120 and math.abs(list[i].y - y) < 90 then smolony.remove_node(list[i]) end end
  end
  local own_ones, pikes = soldiers_at(PLAYER, "musketeer", 2, x - 40, y), soldiers_at(RIVAL, "pikeman", 1, x + 40, y)
  step(300)
  assert(pikes[1].health < 120, "nobody shot over the water")
  assert(math.abs(pikes[1].x - (x + 40)) < 25 and math.abs(pikes[1].y - y) < 25, "he went to " .. pikes[1].x .. "," .. pikes[1].y)
  assert(own_ones[1].health == 100)
end)

test("a landing place is taken in 8 seconds, held when the soldiers leave, and lost to the other side", function()
  start()
  local place = state.landings[1]
  local own_ones = soldiers_at(PLAYER, "pikeman", 3, place.x, place.y)
  step(7 * 60)
  assert(place.owner == nil and place.by == PLAYER and place.progress > 6 * 60 and entities.w_bar1.visible)
  step(90)
  assert(place.owner == PLAYER and event_count("landing 1") == 1 and not entities.w_bar1.visible)
  assert(state.message:find("north landing is yours"), state.message)
  assert(entities.w_flag1.color == Rules.TEAM_COLORS[PLAYER])
  for _, unit in ipairs(own_ones) do unit.health = 0 end
  state.anyone_died = true
  step(600)
  assert(place.owner == PLAYER, "it stays theirs")
  -- With soldiers of both sides there, nobody takes it.
  soldiers_at(RIVAL, "pikeman", 1, place.x, place.y)[1].health = 100000
  local guard = soldiers_at(PLAYER, "pikeman", 1, place.x, place.y + 20)[1]
  guard.health = 100000
  step(600)
  assert(place.owner == PLAYER and place.progress == 0)
  guard.health = 0
  state.anyone_died = true
  step(9 * 60)
  assert(place.owner == RIVAL and event_count("landing 2") == 1 and place.changed == 1)
  assert(state.message:find("rival has taken the north landing"), state.message)
  -- Settlers take nothing.
  smolony.add_unit(PLAYER, "settler", state.landings[2].x, state.landings[2].y)
  step(600)
  assert(state.landings[2].owner == nil)
end)

test("each landing place gives 30 gold and 30 points a minute, and the books balance", function()
  start()
  for _, unit in ipairs(state.units) do unit.order = "idle" end
  for _, team in ipairs({ PLAYER, RIVAL }) do
    local side = state.sides[team]
    state.landings[1].owner, state.landings[2].owner = team, nil
    step(1)
    local gold, points = side.stock.gold, side.points
    step(3600)
    assert(side.stock.gold - gold == 30 and side.points - points == 30, side.stock.gold - gold .. " and " .. side.points - points)
    state.landings[2].owner = team
    step(3600)
    assert(side.stock.gold - gold == 90, side.stock.gold - gold)
    assert(side.earned.gold == 50 + side.landing_gold and side.stock.gold == side.earned.gold - side.spent.gold)
  end
end)

test("a tap on a landing place sends soldiers there, and with nothing selected chooses where shipments land", function()
  start()
  local place, side = state.landings[1], state.sides[PLAYER]
  local own_ones = soldiers_at(PLAYER, "musketeer", 3, place.x - 160, place.y)
  button(ARMY)
  press(place.x + 5, place.y - 10)
  assert(own_ones[1].order == "march")
  for _ = 1, 20 do if place.owner then break end step(60) end
  assert(place.owner == PLAYER, "they did not take it")
  for _, unit in ipairs(own_ones) do unit.health = 0 end
  state.anyone_died = true
  step(1)
  press(place.x, place.y)
  assert(side.land_at == 1 and state.message:find("now land at the north"), state.message)
  step(1)
  assert(entities.w_boat1.visible and not entities.w_boat2.visible)
  -- A place of nobody says what to do.
  press(state.landings[2].x, state.landings[2].y)
  assert(side.land_at == 1 and state.message:find("not yours"), state.message)
  press(place.x, place.y)
  assert(side.land_at == nil and state.message:find("at home again"), state.message)
end)

test("shipped soldiers land at the chosen place while it is held, and settlers always at home", function()
  start()
  local place, side, town = state.landings[2], state.sides[PLAYER], smolony.town_of(PLAYER)
  place.owner = PLAYER
  smolony.add_points(PLAYER, 500)
  step(1)
  side.offer[2] = PIKEMEN
  button(SHIPMENT)
  assert(entities.u_title8.text == "LAND AT HOME", entities.u_title8.text)
  button(8) -- home goes on to the only place that is held
  assert(side.land_at == 2 and entities.u_title8.text == "LAND SOUTH", entities.u_title8.text)
  button(4)
  step(8 * 60 + 5)
  assert(#own("pikeman") == 3 and state.message:find("south landing"), state.message)
  for _, unit in ipairs(own("pikeman")) do assert(math.abs(unit.x - place.x) < 40 and math.abs(unit.y - place.y) < 40) end
  side.arrivals[1] = { card = 4, at = state.tick + 1 } -- settlers
  step(3)
  assert(#own("settler") == 8)
  for _, unit in ipairs(own("settler")) do assert(math.abs(unit.x - town.x) < 250) end
  -- The other side takes it while a ship is on its way.
  clear_soldiers()
  side.arrivals[1] = { card = 6, at = state.tick + 700 } -- musketeers
  soldiers_at(RIVAL, "pikeman", 1, place.x, place.y)
  step(705)
  assert(place.owner == RIVAL and side.land_at == nil)
  for _, unit in ipairs(own("musketeer")) do assert(math.abs(unit.x - town.x) < 120, "landed at " .. unit.x) end
  assert(#own("musketeer") == 3)
end)

test("the page for shipments says that a landing place is needed to land elsewhere", function()
  start()
  smolony.add_points(PLAYER, 500)
  step(1)
  button(SHIPMENT)
  button(8)
  assert(state.choosing and state.sides[PLAYER].land_at == nil and state.message:find("Keep soldiers at a ford"), state.message)
  button(10)
  assert(not state.choosing)
end)

test("the rival sends 3 soldiers to a free landing place, holds it, and gives it up to more", function()
  start(true)
  step(1)
  state.tick = 150 * 60
  local town = smolony.town_of(RIVAL)
  soldiers_at(RIVAL, "pikeman", 5, town.x - 90, town.y)
  local function party()
    local list = {}
    for _, unit in ipairs(state.units) do if unit.posted then list[#list + 1] = unit end end
    return list
  end
  step(45)
  assert(#party() == 3 and event_count("party") == 1, #party())
  local place
  for _ = 1, 30 do
    step(60)
    for _, one in ipairs(state.landings) do if one.owner == RIVAL then place = one end end
    if place then break end
  end
  assert(place, "it took no landing place")
  step(600)
  assert(#party() == 3, "they stay")
  local gold = state.sides[RIVAL].landing_gold
  assert(gold >= 5)
  for _, unit in ipairs(soldiers_at(PLAYER, "musketeer", 5, place.x - 60, place.y)) do unit.health = 100000 end
  step(60)
  assert(#party() == 0 and event_count("party gives up") == 1)
end)

test("the small map shows the river, the fords and who holds the landing places", function()
  start()
  local function dots(color)
    local count = 0
    for name, e in pairs(entities) do if name:match("^m%d+$") and e.visible and e.color == color then count = count + 1 end end
    return count
  end
  step(12)
  local own_before = dots(Rules.TEAM_COLORS[PLAYER])
  assert(dots("#2f7f9e") == 16 or dots("#2f7f9e") == 17 or dots("#2f7f9e") == 18, dots("#2f7f9e"))
  assert(dots("#efe6cf") == 2)
  state.landings[1].owner = PLAYER
  step(12)
  assert(dots("#efe6cf") == 1 and dots(Rules.TEAM_COLORS[PLAYER]) == own_before + 1)
end)

-- Packs of shipments.

-- Gives a side enough points and returns its offer.
local function next_offer(team)
  local side = state.sides[team]
  side.points = smolony.points_needed(side)
  step(1)
  return side.offer
end

local function has(list, value)
  for _, other in ipairs(list) do if other == value then return true end end
  return false
end

test("a card brings its price in goods when there is no room for its people", function()
  start()
  local side = state.sides[PLAYER]
  next_offer(PLAYER)
  side.offer = { PIKEMEN }
  for _ = 1, 3 do smolony.add_unit(PLAYER, "musketeer", 600, 500) end
  button(SHIPMENT)
  assert(note(2) == "no room, so you get 135 food, 90 wood", note(2))
  local food, wood = side.stock.food, side.stock.wood
  button(2)
  clear_soldiers() -- room that comes later changes nothing
  step(8 * 60 + 5)
  assert(#own("pikeman") == 0 and side.stock.wood == wood + 90 and side.stock.food >= food + 135 and state.message:find("no room"), state.message)
  next_offer(PLAYER)
  side.offer = { PIKEMEN }
  button(SHIPMENT)
  assert(note(2) == "arrives in 8 s needs room for 3", note(2))
  button(2)
  local people = smolony.population(PLAYER)
  assert(people == 8, "those on the ship count: " .. people)
  step(8 * 60 + 5)
  assert(#own("pikeman") == 3)
end)

test("each card comes once until all six are used, and offers get smaller, for both sides", function()
  for team = PLAYER, RIVAL do
    for _, pack in ipairs(Rules.PACK_ORDER) do
      state.phase = "title"
      step(1)
      start(false, pack)
      local side = state.sides[team]
      -- Everything is open from the start.
      side.pack, side.charter, side.province, side.shipments = pack, "growers", "gunners", 10
      for _ = 1, 2 do
        local seen = {}
        for i = 1, 6 do
          local offer = next_offer(team)
          assert(#offer == math.min(3, 7 - i), "offer " .. i .. " has " .. #offer)
          for _, number in ipairs(offer) do assert(has(Rules.PACKS[pack].cards, number) and not has(seen, number)) end
          local choice = i % #offer + 1
          seen[i] = offer[choice]
          assert(Shipments.take_card(team, choice) and not side.offer)
        end
        assert(#seen == 6 and #side.used == 6)
      end
    end
  end
end)

test("a locked card is not offered, and no offer is ever empty", function()
  for _, pack in ipairs(Rules.PACK_ORDER) do
    state.phase = "title"
    step(1)
    start(false, pack)
    local side, cards = state.sides[PLAYER], Rules.PACKS[pack].cards
    side.shipments = 0
    local open = Shipments.cards_left(side)
    for _, number in ipairs(open) do
      local card = smolony.CARDS[number]
      assert(not card.charter and not card.province and (card.first or 1) <= 1, card.name)
    end
    assert(#open >= 3 and #open < 6, pack .. " begins with " .. #open)
    -- Only locked cards are left in this round: the used ones return.
    side.used = { table.unpack(open) }
    assert(#Shipments.cards_left(side) == 0)
    assert(#next_offer(PLAYER) == 3 and #side.used == 0, "a new round")
    -- Long play without a charter never gets stuck.
    for _ = 1, 30 do
      side.offer = side.offer or next_offer(PLAYER)
      assert(#side.offer >= 1)
      for _, number in ipairs(side.offer) do
        local card = smolony.CARDS[number]
        assert(not card.charter and not card.province and side.shipments + 1 >= (card.first or 1), card.name)
      end
      assert(Shipments.take_card(PLAYER, 1))
      side.arrivals = {}
    end
    side.charter, side.province, side.used, side.shipments = "growers", "harbour", {}, 5
    assert(#Shipments.cards_left(side) == #cards, "all are open now")
  end
end)

test("a farm or a blockhouse from a ship costs nothing and is built in half the time", function()
  for card, kind in pairs({ [5] = "farm", [12] = "blockhouse" }) do
    state.phase = "title"
    step(1)
    start(false, kind == "farm" and "growth" or "siege")
    local side = state.sides[PLAYER]
    side.charter = "growers"
    give_goods(0, 0, 0)
    side.arrivals[1] = { card = card, at = state.tick + 1 }
    step(3)
    assert(side.shipped[kind] == 1 and state.message:find("place it"), state.message)
    local x, y = open_place(kind)
    local settler = own("settler")[1]
    settler.x, settler.y = x, y + 30
    press_unit(settler)
    local spent, points = side.spent.wood, side.points
    local number = kind == "farm" and FARM or BLOCKHOUSE
    if state.page == "train" then button(PAGE) end
    assert(note(number) == "free, from the ship", note(number))
    button(number)
    press(x, y)
    assert(side.shipped[kind] == 0 and side.spent.wood == spent, state.message)
    local building = state.buildings[#state.buildings]
    assert(building.kind == kind and not building.done)
    for _ = 1, 600 do if building.work > 0 then break end step(1) end
    local from = state.tick
    for _ = 1, 3000 do if building.done then break end step(1) end
    local time = smolony.BUILDINGS[kind].time
    assert(building.done and math.abs(state.tick - from - time / 2) <= 3, "it took " .. state.tick - from .. " of " .. time)
    assert(building.health == smolony.BUILDINGS[kind].health and side.points == points, "a gift gives no points")
    -- The next one costs what it always does.
    assert(Buildings.cost_of(PLAYER, kind).wood == smolony.BUILDINGS[kind].cost.wood)
    -- With the most there can be, the card brings the price.
    for i = 2, smolony.BUILDINGS[kind].most do smolony.add_building(PLAYER, kind, 50 + i * 9, 5, true) end
    assert(Shipments.goods_instead(PLAYER, smolony.CARDS[card]).wood == smolony.BUILDINGS[kind].cost.wood)
  end
end)

test("a harbour takes two cards from every second shipment, for either side", function()
  for team = PLAYER, RIVAL do
    state.phase = "title"
    step(1)
    start()
    local side = state.sides[team]
    side.charter, side.province, side.pack = "growers", "harbour", "raid"
    next_offer(team)
    Shipments.take_card(team, 1)
    assert(not side.offer and side.shipments == 1, "one of the first")
    side.used, side.arrivals = {}, {}
    next_offer(team)
    side.offer = { 1, 3, PIKEMEN }
    if team == PLAYER then
      button(SHIPMENT)
      button(2)
      assert(state.choosing and entities.u_title2.text == "200 GOLD" and entities.u_title6.text == " ", "it stays open for the second")
      assert(state.message:find("one more card"), state.message)
      button(2)
      assert(not state.choosing)
    else
      Shipments.take_card(team, 1)
      assert(#side.offer == 2)
      Shipments.take_card(team, 1)
    end
    assert(not side.offer and side.shipments == 2 and #side.arrivals == 2 and #side.used == 2)
    local gold = side.stock.gold
    step(8 * 60 + 5)
    assert(#side.arrivals == 0 and side.stock.gold == gold + 200)
    -- The second card comes from a new round if the first was the last one left.
    assert(#next_offer(team) == 3)
    Shipments.take_card(team, 1)
    assert(not side.offer and side.shipments == 3, "one of the next")
    side.used = { table.unpack(Rules.PACKS.raid.cards, 1, 5) }
    side.shipments = 5
    assert(#next_offer(team) == 1)
    Shipments.take_card(team, 1)
    assert(#side.offer == 3 and #side.used == 0)
    Shipments.take_card(team, 1)
    assert(not side.offer and side.shipments == 6)
  end
end)

test("a pack is picked by one tap on its button, and by nothing else", function()
  local shown = entities.z_packname1
  assert(shown.visible and shown.text == "GROWTH" and entities.z_packname3.text == "SIEGE")
  tap(320, 60)
  tap(320, 340)
  assert(state.phase == "title", "not beside the buttons")
  -- Down on one and up on another.
  step(2, "@100,180")
  step(2, "@320,180")
  step(1)
  assert(state.phase == "title", "not by a drag")
  step(1, "a")
  assert(state.phase == "playing" and state.sides[PLAYER].pack == "growth", "Z or Space begins too")
  for _, pack in ipairs(Rules.PACK_ORDER) do
    state.phase = "title"
    step(1)
    tap_pack(pack)
    assert(state.phase == "playing" and state.sides[PLAYER].pack == pack and not shown.visible)
    local rival = Rules.PACKS[state.sides[RIVAL].pack].name
    assert(state.message:find("The rival has the " .. rival .. " pack") and entities.u_message.text == state.message, state.message)
  end
end)

test("after a match one tap picks another pack, but not a finger that was down before", function()
  start(false, "siege")
  smolony.town_of(RIVAL).health = 0
  state.anyone_died = true
  step(20, "@320,180")
  assert(state.phase == "over" and entities.z_packname2.visible and entities.z_line3.text:find("You had the SIEGE pack"), entities.z_line3.text)
  step(80, "@320,180")
  step(2)
  assert(state.phase == "over", "it was down since the match")
  tap_pack("growth")
  assert(state.phase == "playing" and state.sides[PLAYER].pack == "growth")
end)

test("the rival gets a random pack", function()
  local seen = {}
  for _ = 1, 25 do
    state.phase = "title"
    step(7)
    start()
    seen[state.sides[RIVAL].pack] = true
  end
  assert(seen.growth and seen.raid and seen.siege)
end)

test("a plan changes only what it names, for one side", function()
  start()
  smolony.set_plan(RIVAL, { pack = "siege", first_wave = 4, party = { size = 2 }, favourite = "cavalry" })
  local own, plan = state.sides[PLAYER].brain.plan, state.sides[RIVAL].brain.plan
  assert(plan.first_wave == 4 and plan.party.size == 2 and state.sides[RIVAL].pack == "siege")
  assert(state.sides[RIVAL].brain.wave == 4 and state.sides[RIVAL].brain.favourite == "cavalry")
  assert(plan.party.from == smolony.PLAN.party.from and plan.largest_wave == smolony.PLAN.largest_wave)
  assert(own.first_wave == smolony.PLAN.first_wave and own.party.size == smolony.PLAN.party.size and smolony.PLAN.first_wave ~= 4)
end)

test("a plan with a wrong name or kind is refused", function()
  start()
  for text, changes in pairs({
    ["first_wav is a number, and should be a nil"] = { first_wav = 4 },
    ["guns is a string, and should be a number"] = { guns = "many" },
    ["party has no many"] = { party = { many = 4 } },
  }) do
    local fine, why = pcall(smolony.set_plan, RIVAL, changes)
    assert(not fine and tostring(why):find(text, 1, true), tostring(why))
  end
end)

test("both sides can be played by the rival's code, with different plans", function()
  start(true)
  smolony.set_plan(PLAYER, { settlers = { first = 6, most = 6 }, army = 0, one_more = 1000000 }, true)
  smolony.set_plan(RIVAL, { charter = "militia", peace = 1000000 })
  step(60 * 60 * 5)
  local count = { settler = { 0, 0 }, soldier = { 0, 0 } }
  for _, unit in ipairs(state.units) do
    local kind = unit.kind == "settler" and "settler" or "soldier"
    count[kind][unit.team] = count[kind][unit.team] + 1
  end
  assert(count.settler[PLAYER] == 6 and count.settler[RIVAL] > 6, "settlers as planned")
  assert(count.soldier[RIVAL] > count.soldier[PLAYER], "soldiers as planned")
  assert((state.sides[RIVAL].charter or "militia") == "militia")
end)

test("a plan chooses charters and upgrades", function()
  start(true)
  local side = state.sides[RIVAL]
  smolony.set_plan(RIVAL, { charter = "growers", province = "harbour", upgrades = { "points", "powder" }, peace = 1000000 })
  for _ = 1, 40 do
    for _, good in ipairs({ "food", "wood", "gold" }) do side.stock[good] = 2000 end
    step(60 * 15)
    if side.province and side.upgrades.points and side.upgrades.powder then break end
  end
  assert(side.charter == "growers" and side.province == "harbour", tostring(side.charter) .. " " .. tostring(side.province))
  assert(side.upgrades.points and side.upgrades.powder and side.upgrades.points < side.upgrades.powder and not side.upgrades.tools)
end)
