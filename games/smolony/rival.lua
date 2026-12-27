-- The computer opponent.

local Rules = require("rules")
local Map = require("map")
local Colony = require("colony")
local Orders = require("orders")
local Work = require("work")
local Buildings = require("buildings")
local Shipments = require("shipments")
local abs, floor, min, random = math.abs, math.floor, math.min, math.random
local BUILDINGS, CARDS, GOODS, SECOND, SOLDIERS =
  Rules.BUILDINGS, Rules.CARDS, Rules.GOODS, Rules.SECOND, Rules.SOLDIERS
local box_is_open, thing_by_id = Map.box_is_open, Map.thing_by_id
local box_at, distance_between, most_people, nearest, population, town_of =
  Colony.box_at, Colony.distance_between, Colony.most_people, Colony.nearest, Colony.population, Colony.town_of
local give, go_to, retreat, send, takes_worker, workers_of =
  Orders.give, Orders.go_to, Orders.retreat, Orders.send, Orders.takes_worker, Orders.workers_of
local find_source = Work.find_source
local advance, start_building, train = Buildings.advance, Buildings.start_building, Buildings.train
local take_card = Shipments.take_card

-- The opponent looks at the map every THINK_EVERY ticks and uses the functions above,
-- so it pays the same prices and obeys the same limits. Like the player, it sees
-- everything on the map. `brain` holds what it remembers.

local THINK_EVERY = 40
local COUNTER = { musketeer = "cavalry", pikeman = "musketeer", cavalry = "pikeman" }
local FIRST_WAVE, LARGEST_WAVE = 6, 9 -- with the guard, no more than a full colony has
-- It keeps at most this many soldiers, and one more for each time in ONE_MORE. These two
-- set how hard it is: they hold it back, and never give it anything.
local ARMY_AT_START, ONE_MORE = 5, 135 * SECOND
-- It leaves this share of its soldiers at home, and calls its raiders back when more
-- soldiers than that stand at its door.
local GUARD = 0.25
local PEACE = 4 * 60 * SECOND  -- it does not attack before this
local CHARTER_AT = { settlers = 10, soldiers = 5 }
local OVERWHELMING = 1.5       -- with this many times the enemy's soldiers it attacks at once
local NEAR_HOME = 240          -- resources within this are at home

local THREAT = 155             -- an enemy this near to one of its buildings is an attack

local function new_brain()
  return { wave = FIRST_WAVE, favourite = SOLDIERS[random(3)], attacking = false, sent = 0 }
end

local function count_people(team)
  local count = { settler = 0, musketeer = 0, pikeman = 0, cavalry = 0 }
  local settlers, soldiers = {}, {}
  for _, unit in ipairs(state.units) do
    if unit.team == team then
      count[unit.kind] = count[unit.kind] + 1
      local list = unit.kind == "settler" and settlers or soldiers
      list[#list + 1] = unit
    end
  end
  return count, settlers, soldiers
end

-- Sends a settler to what the colony has too few settlers on.
local function find_work(settler, settlers, town, want)
  local working = { food = 0, wood = 0, gold = 0 }
  for _, other in ipairs(settlers) do
    if other ~= settler and other.job then working[other.job] = working[other.job] + 1 end
  end
  local best, best_need
  for _, good in ipairs(GOODS) do
    local node = find_source(settler, good, town.x, town.y)
    local need = want[good] / (working[good] + 1)
    if node and (not best or need > best_need) then best, best_need = node, need end
  end
  if best then give({ settler }, "gather", best) end
end

local function find_place(kind, town)
  local size = BUILDINGS[kind]
  for reach = 8, 20, 3 do
    for _ = 1, 6 do
      local column = town.column + random(-reach, reach)
      local row = town.row + random(-reach, reach)
      -- A wider gap than the rules ask for keeps its own paths open.
      local on_square = column < town.column + town.columns + 1 and column + size.columns > town.column - 1
        and row >= town.row and row < town.row + town.rows + 6 -- the paved place before the town center
      if not on_square and box_is_open(box_at(column, row, size), 2) then return column, row end
    end
  end
end

-- Is it time to put a new farm up? When the berries near home run out and the farms are full.
local function needs_farm(team, town)
  local berries, farms, full = 0, 0, true
  for _, node in ipairs(state.nodes) do
    if node.kind == "food" and distance_between(node, town) < NEAR_HOME then berries = berries + node.amount end
  end
  for _, building in ipairs(state.buildings) do
    if building.team == team and building.kind == "farm" then
      farms = farms + 1
      full = full and building.done and workers_of(building) >= BUILDINGS.farm.workers
    end
  end
  return state.sides[team].charter ~= nil and berries < 500 and full and farms < BUILDINGS.farm.most
end

-- A settler who picks berries far away, and a farm at home that has room for it.
local function far_picker(settlers, town)
  for _, settler in ipairs(settlers) do
    local node = settler.order == "gather" and settler.job == "food" and thing_by_id[settler.target]
    if node and not node.team and distance_between(node, town) > NEAR_HOME then
      local farm = nearest(state.buildings, town.x, town.y, function(b) return takes_worker(b, settler) end)
      if farm then return settler, farm end
    end
  end
end

-- Is it large enough to stop training and save for the charter?
local function saves_for_charter(side, count, soldiers)
  return not side.charter and not side.advancing and count.settler >= CHARTER_AT.settlers and #soldiers >= CHARTER_AT.soldiers
end

-- Whoever is not behind can afford to think of later.
local function choose_charter(team, soldiers)
  local enemy = count_people(3 - team)
  return #soldiers >= enemy.musketeer + enemy.pikeman + enemy.cavalry and "growers" or "militia"
end

local function run_economy(team, side, town, settlers, count, saving)
  local minutes = state.tick / (60 * SECOND)
  local barracks, unfinished = {}, false
  for _, building in ipairs(state.buildings) do
    if building.team == team then
      if building.kind == "barracks" then barracks[#barracks + 1] = building end
      if not building.done then
        unfinished = true
        local builder = false
        for _, settler in ipairs(settlers) do builder = builder or settler.target == building.id end
        local free = nearest(settlers, building.x, building.y, function() return true end)
        if not builder and free then give({ free }, "build", building) end
      end
    end
  end
  local want = #barracks == 0 and { food = 5, wood = 4, gold = 1 } or saving and { food = 5, wood = 1, gold = 4 }
    or { food = 5, wood = 2.5, gold = 3.5 }
  for _, good in ipairs(GOODS) do
    if side.stock[good] > 400 then want[good] = want[good] / 4 end
  end
  for _, settler in ipairs(settlers) do
    if settler.order == "idle" then find_work(settler, settlers, town, want) end
  end
  if #settlers > 0 and state.tick % (THINK_EVERY * 12) == 0 then
    local settler = settlers[random(#settlers)]
    if settler.order == "gather" then find_work(settler, settlers, town, want) end
  end
  local picker, farm = far_picker(settlers, town)
  if picker then give({ picker }, "gather", farm) end

  local people, room = population(team)
  local function put_up(kind)
    local column, row = find_place(kind, town)
    local builder = nearest(settlers, town.x, town.y, function(s) return s.order ~= "build" end)
    if column and builder then start_building(team, kind, column, row, { builder }) end
  end
  if not unfinished then
    if #barracks == 0 and count.settler >= 7 or #barracks == 1 and minutes > 6 then
      put_up("barracks")
    elseif room - people <= 2 and room < most_people(team) then
      put_up("house")
    elseif needs_farm(team, town) then
      put_up("farm")
    end
  end
  if #town.queue == 0 and not saving and count.settler < min(13, 7 + minutes) then train(town, "settler") end
  return barracks
end

-- Mostly the unit that beats what the enemy has most of.
local function choose_soldier(team, brain)
  local enemy = count_people(3 - team)
  local most, kind = 1, brain.favourite
  for _, other in ipairs(SOLDIERS) do
    if enemy[other] > most then most, kind = enemy[other], COUNTER[other] end
  end
  return random(10) <= 6 and kind or SOLDIERS[random(3)]
end

local function run_army(team, brain, town, soldiers)
  local threat, attackers = nil, 0
  for _, unit in ipairs(state.units) do
    if unit.team ~= team then
      local near = false
      for _, building in ipairs(state.buildings) do
        near = near or building.team == team and distance_between(unit, building) < THREAT
      end
      if near then
        threat = threat or unit
        if unit.kind ~= "settler" then attackers = attackers + 1 end
      end
    end
  end
  local enemy = count_people(3 - team)
  local defenders = enemy.musketeer + enemy.pikeman + enemy.cavalry
  local home, away = {}, {}
  for _, unit in ipairs(soldiers) do
    local list = unit.raiding and away or home
    list[#list + 1] = unit
  end
  local guards = floor(#home * GUARD + 0.5)
  if threat then
    local free = {}
    for _, unit in ipairs(home) do
      if not unit.foe and (unit.order == "idle" or unit.order == "march") then free[#free + 1] = unit end
    end
    if #free > 0 then go_to(free, threat.x, threat.y) end
  end
  if brain.attacking and attackers > #home and distance_between(away[1] or town, town) > 210 then
    send(away, "march", town.x, town.y)
    for _, unit in ipairs(away) do unit.raiding = nil end
    brain.attacking = false
    emit("recall")
  elseif brain.attacking then
    if #away <= brain.sent * 0.3 then
      retreat(away)
      for _, unit in ipairs(away) do unit.raiding = nil end
      brain.attacking, brain.wave = false, min(LARGEST_WAVE, brain.wave + 2)
      return
    end
    local idle = {}
    for _, unit in ipairs(away) do
      if unit.order == "idle" and not unit.foe then idle[#idle + 1] = unit end
    end
    if #idle == 0 then return end
    local target = nearest(state.buildings, idle[1].x, idle[1].y, function(b) return b.team ~= team end)
    if target then give(idle, "attack", target) end
  elseif not threat and state.tick > PEACE and (#home - guards >= min(brain.wave, FIRST_WAVE + 2 + defenders)
    or #home - guards >= 4 and #soldiers >= OVERWHELMING * defenders) then
    -- Small waves raid the nearest building. Large ones go for the town center.
    local target = town_of(3 - team)
    local raiders = {}
    for _, unit in ipairs(home) do
      if #raiders < #home - guards then raiders[#raiders + 1] = unit end
    end
    if #raiders < LARGEST_WAVE then
      target = nearest(state.buildings, town.x, town.y, function(b) return b.team ~= team end)
    end
    for _, unit in ipairs(raiders) do unit.raiding = true end
    give(raiders, "attack", target)
    brain.attacking, brain.sent = true, #raiders
    emit("wave")
  else
    -- Wait together in front of the town.
    local x = town.x + (town.x < Map.WIDTH / 2 and 100 or -100)
    for _, unit in ipairs(home) do
      if unit.order == "idle" and not unit.foe and abs(unit.x - x) + abs(unit.y - town.y) > 125 then
        send({ unit }, "march", x, town.y)
      end
    end
  end
end

local function choose_shipment(team, side)
  if not side.offer then return end
  local people, room = population(team)
  for choice = 3, 1, -1 do
    local card = CARDS[side.offer[choice]]
    if card.units and people + #card.units <= room then take_card(team, choice) return end
  end
  take_card(team, 1) -- the first card always holds goods
end

local function think(team)
  local side, town = state.sides[team], town_of(team)
  local brain = side.brain
  local count, settlers, soldiers = count_people(team)
  local saving = saves_for_charter(side, count, soldiers)
  if saving then advance(team, choose_charter(team, soldiers)) end
  local barracks = run_economy(team, side, town, settlers, count, saving)
  local most = ARMY_AT_START + state.tick // ONE_MORE
  for _, building in ipairs(barracks) do
    if building.done and #building.queue == 0 and #soldiers < most and not saving then
      -- Saving up for one kind, not taking whatever is cheap.
      brain.next = brain.next or choose_soldier(team, brain)
      if train(building, brain.next) then brain.next = nil end
      if state.tick % (THINK_EVERY * 15) == 0 then brain.next = nil end
    end
  end
  run_army(team, brain, town, soldiers)
  choose_shipment(team, side)
end

return {
  THINK_EVERY = THINK_EVERY, THREAT = THREAT, COUNTER = COUNTER, new_brain = new_brain,
  count_people = count_people, find_place = find_place, needs_farm = needs_farm, far_picker = far_picker,
  saves_for_charter = saves_for_charter, choose_charter = choose_charter, think = think,
}
