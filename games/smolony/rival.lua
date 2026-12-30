-- The computer opponent.

local Rules = require("rules")
local Map = require("map")
local Colony = require("colony")
local Orders = require("orders")
local Work = require("work")
local Buildings = require("buildings")
local Landings = require("landings")
local Shipments = require("shipments")
local abs, floor, max, min, random = math.abs, math.floor, math.max, math.min, math.random
local BUILDINGS, CARDS, GOODS, SECOND, SOLDIERS, UNITS, UNIT_ORDER =
  Rules.BUILDINGS, Rules.CARDS, Rules.GOODS, Rules.SECOND, Rules.SOLDIERS, Rules.UNITS, Rules.UNIT_ORDER
local CELL, box_is_open, thing_by_id = Map.CELL, Map.box_is_open, Map.thing_by_id
local box_at, can_pay, distance_between, most_people, nearest, population, town_of =
  Colony.box_at, Colony.can_pay, Colony.distance_between, Colony.most_people, Colony.nearest, Colony.population, Colony.town_of
local give, go_to, retreat, send, takes_worker, workers_of =
  Orders.give, Orders.go_to, Orders.retreat, Orders.send, Orders.takes_worker, Orders.workers_of
local find_source = Work.find_source
local advance, start_building, train = Buildings.advance, Buildings.start_building, Buildings.train
local take_card = Shipments.take_card

-- The opponent looks at the map every THINK_EVERY ticks and uses the functions above,
-- so it pays the same prices and obeys the same limits. Like the player, it sees
-- everything on the map. `brain` holds what it remembers.

local THINK_EVERY = 40
-- What beats each kind. Rangers beat musketeers too, but need somebody in front of them.
local COUNTER = { musketeer = "cavalry", pikeman = "musketeer", cavalry = "pikeman", ranger = "cavalry" }
local FRONT = 2                -- soldiers who fight hand to hand, before it trains rangers
local MOST_RANGERS = 0.4       -- of all its soldiers
local FIRST_WAVE, LARGEST_WAVE = 6, 9 -- with the guard, no more than a full colony has
-- It keeps at most this many soldiers, and one more for each time in ONE_MORE. These two
-- set how hard it is: they hold it back, and never give it anything.
local ARMY_AT_START, ONE_MORE = 5, 100 * SECOND
local RESERVE = 5              -- this many more while enemy soldiers stand at its door
-- It leaves this share of its soldiers at home, and calls its raiders back when more
-- soldiers than that stand at its door.
local GUARD = 0.25
local PEACE = 4 * 60 * SECOND  -- it does not attack before this
local CHARTER_AT = { settlers = 10, soldiers = 5 }  -- it saves for a Township with this many
local GROWTH_AT = { settlers = 10, soldiers = 3 }   -- with the pack for growth, which is weak at first
local PROVINCE_AT = { settlers = 10, soldiers = 6 } -- and for a Province
local MOST_GUNS, ESCORT = 3, 6 -- siege guns, and the soldiers without whom they stay at home
local GUNS_READY = 2           -- in the siege it attacks with this many siege guns and an escort, and waits for no more
local MANY = 4                 -- with this many soldiers of one sort it makes their upgrade first
local ENOUGH = 0.7             -- it does not attack with fewer than this many times the enemy's soldiers
local LAST_WAVE = 5            -- in the last battle it attacks with this many or more, whatever the enemy has
local OVERWHELMING = 1.5       -- with this many times the enemy's soldiers it attacks at once
local NEAR_HOME = Rules.HOME_FOOD.near -- resources within this are at home

-- It builds a blockhouse after this many alarms, or after it lost a building, and another
-- after twice as much. There is one alarm in 10 seconds while its settlers or buildings are
-- hit. It goes this far from the town center, towards the last attack.
local ALARMS, GUARD_AT = 2, 130

-- It trains settlers up to this many at first, this many more each minute, and `most` at last.
local SETTLERS = { first = 8, more = 1, most = 10 }

-- It sends this many soldiers to a landing place, from this time on, if so many more stay at home.
local PARTY, PARTY_FROM, PARTY_LEAVES = 3, 150 * SECOND, 1
local PARTY_REST = 40 * SECOND -- how long it waits after a party was lost or came home
local GATHER = 15 * SECOND     -- an attack waits at a ford for its last ones no longer than this

local THREAT = 155             -- an enemy this near to one of its buildings is an attack,
local GUN_THREAT = 215         -- and a siege gun from farther away

local function new_brain()
  return { wave = FIRST_WAVE, favourite = SOLDIERS[random(#SOLDIERS - 1)], attacking = false, sent = 0 }
end

local function count_people(team)
  local count = {}
  for _, kind in ipairs(UNIT_ORDER) do count[kind] = 0 end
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

-- A place for a building: near the town center, or closer to `x, y` if that is given.
local function find_place(kind, town, x, y)
  local size = BUILDINGS[kind]
  local middle_column, middle_row = town.column, town.row
  if x then middle_column, middle_row = floor(x / CELL - size.columns / 2) + 1, floor(y / CELL - size.rows / 2) + 1 end
  for reach = x and 2 or 8, x and 14 or 20, 3 do
    for _ = 1, 6 do
      local column = middle_column + random(-reach, reach)
      local row = middle_row + random(-reach, reach)
      -- A wider gap than the rules ask for keeps its own paths open.
      local on_square = column < town.column + town.columns + 1 and column + size.columns > town.column - 1
        and row >= town.row and row < town.row + town.rows + 6 -- the paved place before the town center
      if not on_square and box_is_open(box_at(column, row, size), 2) then return column, row end
    end
  end
end

-- How many buildings of a kind a colony has.
local function count_buildings(team, kind)
  local count = 0
  for _, building in ipairs(state.buildings) do
    if building.team == team and building.kind == kind then count = count + 1 end
  end
  return count
end

-- Is it time for a blockhouse?
local function needs_blockhouse(team)
  local side, built = state.sides[team], count_buildings(team, "blockhouse")
  return side.charter ~= nil and built < BUILDINGS.blockhouse.most
    and ((side.shipped.blockhouse or 0) > 0 or side.buildings_lost + side.alarms / ALARMS >= built + 1)
end

-- A place for a blockhouse on the side of the last attack.
local function find_guard_place(team, town)
  local side = state.sides[team]
  local x, y = side.struck_x or Map.WIDTH / 2, side.struck_y or Map.HEIGHT / 2
  local dx, dy = x - town.x, y - town.y
  local distance = math.sqrt(dx * dx + dy * dy)
  local share = distance > GUARD_AT and GUARD_AT / distance or 1
  return find_place("blockhouse", town, town.x + dx * share, town.y + dy * share)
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
  local side = state.sides[team]
  return side.charter ~= nil and farms < BUILDINGS.farm.most and ((side.shipped.farm or 0) > 0 or berries < 500 and full)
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
  local at = side.charter and PROVINCE_AT or side.pack == "growth" and GROWTH_AT or CHARTER_AT
  return Buildings.next_step(side) ~= nil and not side.advancing and count.settler >= at.settlers and #soldiers >= at.soldiers
end

-- What the colony needs of each good, compared with the others. `saving` is what it saves for,
-- if it does. Of what there is plenty of it needs less.
local function find_wants(side, barracks, saving)
  local want = not barracks and { food = 5, wood = 4, gold = 1 } or { food = 5, wood = 3, gold = 3.5 }
  for _, good in ipairs(GOODS) do
    if saving then
      want[good] = max(0.4, ((saving[good] or 0) - side.stock[good]) / 60)
    else
      want[good] = want[good] / (1 + max(0, side.stock[good] - 100) / 100)
    end
  end
  return want
end

-- What a careful player chooses: whoever is not behind can afford to think of later, and then to
-- attack a town center. The rival itself picks at random, so that no two matches are alike.
local function choose_charter(team, soldiers)
  local _, _, enemies = count_people(3 - team)
  if state.sides[team].charter then return #soldiers >= #enemies and "gunners" or "harbour" end
  return #soldiers >= #enemies and "growers" or "militia"
end

-- The upgrade for the sort of soldiers it has many of, else the tools. Nil if there is none to make.
local function choose_upgrade(team)
  local count, best, most = count_people(team), nil, nil
  for _, kind in ipairs(Rules.UPGRADE_ORDER) do
    local use = kind == "tools" and MANY - 0.5 or 0
    for _, soldier in ipairs(SOLDIERS) do if UNITS[soldier].arms == kind then use = use + count[soldier] end end
    if Buildings.can_upgrade(team, kind) and (not best or use > most) then best, most = kind, use end
  end
  return best
end

-- Does it want one more siege gun, and has it room for one? `waiting` are those in work.
local function wants_gun(team, count, soldiers, waiting)
  local people, room = population(team)
  return people + Colony.heads("gun") <= room and state.sides[team].province ~= nil and count.gun + waiting < MOST_GUNS and #soldiers - count.gun >= ESCORT
end

-- The places that soldiers and settlers leave free, so that there is room for the next siege gun.
local function gun_places(team, count, waiting)
  return state.sides[team].province and count.gun + waiting < MOST_GUNS and Colony.heads("gun") or 0
end

-- Is this enemy near enough to a building to attack it?
local function threatens(unit, building)
  return distance_between(unit, building) < (UNITS[unit.kind].siege and GUN_THREAT or THREAT)
end

-- A building that needs repair, nobody attacks and nobody repairs yet.
local REPAIR_BELOW, WOOD_TO_SPARE = 0.7, 150
local function find_damaged(team, settlers)
  if state.sides[team].stock.wood < WOOD_TO_SPARE then return end
  for _, settler in ipairs(settlers) do if settler.order == "repair" then return end end
  for _, building in ipairs(state.buildings) do
    if building.team == team and Colony.is_damaged(building) and building.health < BUILDINGS[building.kind].health * REPAIR_BELOW
      and state.tick - (building.struck or 0) > Rules.REPAIR.quiet then return building end
  end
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
  local want = find_wants(side, #barracks > 0, saving and Buildings.next_step(side).cost)
  for _, settler in ipairs(settlers) do
    if settler.order == "idle" then find_work(settler, settlers, town, want) end
  end
  if #settlers > 0 and state.tick % (THINK_EVERY * 6) == 0 then
    local settler = settlers[random(#settlers)]
    if settler.order == "gather" then find_work(settler, settlers, town, want) end
  end
  local damaged = find_damaged(team, settlers)
  local free = damaged and nearest(settlers, damaged.x, damaged.y, function(s) return s.order ~= "build" end)
  if free then give({ free }, "repair", damaged) end
  local picker, farm = far_picker(settlers, town)
  if picker then give({ picker }, "gather", farm) end

  local people, room = population(team)
  local function put_up(kind)
    local column, row
    if kind == "blockhouse" then column, row = find_guard_place(team, town) else column, row = find_place(kind, town) end
    local builder = nearest(settlers, town.x, town.y, function(s) return s.order ~= "build" end)
    if column and builder then start_building(team, kind, column, row, { builder }) end
  end
  if not unfinished then
    if #barracks == 0 and count.settler >= 7 or #barracks == 1 and minutes > 6 then
      put_up("barracks")
    elseif room - people <= 2 and room < most_people(team) then
      put_up("house")
    elseif needs_blockhouse(team) and can_pay(side, Buildings.cost_of(team, "blockhouse")) then
      put_up("blockhouse")
    elseif side.charter and count_buildings(team, "foundry") == 0 then
      put_up("foundry")
    elseif needs_farm(team, town) then
      put_up("farm")
    end
  end
  if #town.queue == 0 and not saving and count.settler < min(SETTLERS.most, SETTLERS.first + SETTLERS.more * minutes) then train(town, "settler") end
end

-- The kind that beats what the enemy has most of. `can` says which kinds it can train now.
local function find_answer(team, can)
  local own, _, soldiers = count_people(team)
  local enemy = count_people(3 - team)
  local most, kind = 1, nil
  for _, other in ipairs(SOLDIERS) do
    if enemy[other] > most then most, kind = enemy[other], other end
  end
  if kind == "musketeer" and can.ranger and own.pikeman + own.cavalry >= FRONT
    and own.ranger < #soldiers * MOST_RANGERS then return "ranger" end
  if kind == "ranger" and own.cavalry > own.pikeman then return "pikeman" end
  return COUNTER[kind]
end

-- Mostly that kind, sometimes any other.
local function choose_soldier(team, brain, can)
  local kinds = {}
  for _, kind in ipairs(SOLDIERS) do if can[kind] then kinds[#kinds + 1] = kind end end
  local kind = find_answer(team, can) or brain.favourite
  return random(10) <= 6 and can[kind] and kind or kinds[random(#kinds)]
end

-- Can it pay for this and still have what it saves for? `reserve` is that price, or nil.
local function can_spare(side, cost, reserve)
  for good, amount in pairs(cost) do
    if side.stock[good] < amount + (reserve and reserve[good] or 0) then return false end
  end
  return true
end

-- While it saves for something at the price `reserve`, it trains only from what is left over.
local function run_training(team, brain, soldiers, reserve)
  local can, free, idle, waiting, guns = {}, {}, false, 0, 0
  local count = count_people(team)
  for _, building in ipairs(state.buildings) do
    if building.team == team and building.done and building.kind ~= "town" then
      for _, kind in ipairs(building.queue) do
        if kind == "gun" then guns = guns + 1 elseif UNITS[kind] then waiting = waiting + 1 end
      end
      for _, kind in ipairs(BUILDINGS[building.kind].trains) do
        can[kind] = kind ~= "gun" or nil
        if #building.queue == 0 then free[kind], idle = building, true end
      end
    end
  end
  -- The foundry makes siege guns first, then upgrades, and rangers in the rest of its time.
  local foundry = free.gun
  if foundry and (not reserve or brain.alarmed) then
    local upgrade = choose_upgrade(team)
    if wants_gun(team, count, soldiers, guns) then
      if train(foundry, "gun") then return end
      reserve = Colony.price_of(team, "gun")
    elseif upgrade and Buildings.upgrade(foundry, upgrade) then
      return
    end
  end
  local people, room = population(team)
  if people + gun_places(team, count, guns) >= room and not brain.alarmed then return end
  local most = ARMY_AT_START + state.tick // ONE_MORE + (brain.alarmed and RESERVE or 0)
  if not idle or #soldiers - count.gun + waiting >= most then return end
  -- It saves up for one kind, and does not take whatever is cheap.
  brain.next = brain.next or choose_soldier(team, brain, can)
  local building = free[brain.next]
  if building and reserve and not brain.alarmed and not can_spare(state.sides[team], UNITS[brain.next].cost, reserve) then
    brain.next = nil -- perhaps another kind next time
    return
  end
  if not building or train(building, brain.next) or state.tick % (THINK_EVERY * 15) == 0 then brain.next = nil end
end

-- Which landing place to send a few soldiers to: the nearest that it does not hold and where fewer
-- than `count` enemy soldiers stand. Nil if there is none.
local function find_landing(team, town, count)
  local best, best_far
  for i, place in ipairs(state.landings) do
    local far = Map.way(town.x, town.y, place.x, place.y)
    if place.owner ~= team and place.here[3 - team] < count and (not best or far < best_far) then best, best_far = i, far end
  end
  return best
end

-- The few who are out for a landing place. They take it and stay to hold it, until more enemies
-- are there or the town is attacked. After that it takes a while before others go. Returns those
-- who are out now.
local function run_party(team, brain, threat)
  local members = {}
  for _, unit in ipairs(state.units) do
    if unit.posted and unit.team == team then members[#members + 1] = unit end
  end
  local place = state.landings[brain.place]
  if #members == 0 and place then brain.place, brain.next_party = nil, max(brain.next_party or 0, state.tick + PARTY_REST) end
  if #members > 0 then
    local enemies = place.here[3 - team]
    if enemies > #members or threat or state.tick >= Rules.LAST_BATTLE then
      if enemies > #members then retreat(members) emit("party gives up") end
      for _, unit in ipairs(members) do unit.posted = nil end
      brain.next_party = state.tick + PARTY_REST
    else
      local idle = {}
      for _, unit in ipairs(members) do
        if unit.order == "idle" and not unit.foe and distance_between(unit, place) > 40 then idle[#idle + 1] = unit end
      end
      if #idle > 0 then go_to(idle, place.x, place.y) end
      return members
    end
  end
  return {}
end

-- Sends a few to a landing place, if enough stay at home.
local function start_party(team, brain, home)
  if state.tick < max(PARTY_FROM, brain.next_party or 0) or state.tick >= Rules.LAST_BATTLE or #home < PARTY + PARTY_LEAVES then return end
  local i = find_landing(team, town_of(team), PARTY)
  if not i then return end
  local place = state.landings[i]
  table.sort(home, function(a, b)
    local far_a, far_b = Map.way(a.x, a.y, place.x, place.y), Map.way(b.x, b.y, place.x, place.y)
    return far_a < far_b or far_a == far_b and a.id < b.id
  end)
  local party = {}
  for k = 1, PARTY do
    party[k] = table.remove(home, 1)
    party[k].posted = true
  end
  brain.place = i
  go_to(party, place.x, place.y)
  emit("party")
end

-- Shipped soldiers join an attack at a landing place, and come home at other times.
local function choose_shore(team, brain)
  local best, best_far
  for i, place in ipairs(brain.attacking and state.landings or {}) do
    local town = town_of(3 - team)
    local far = Map.way(place.x, place.y, town.x, town.y)
    if place.owner == team and (not best or far < best_far) then best, best_far = i, far end
  end
  Landings.choose(team, best)
end

local function run_army(team, brain, town, soldiers)
  local threat, attackers = nil, 0
  for _, unit in ipairs(state.units) do
    if unit.team ~= team then
      local near = false
      for _, building in ipairs(state.buildings) do
        near = near or building.team == team and threatens(unit, building)
      end
      if near then
        threat = threat or unit
        if unit.kind ~= "settler" then attackers = attackers + 1 end
      end
    end
  end
  brain.alarmed = attackers >= 3 or nil
  local _, _, enemies = count_people(3 - team)
  local defenders = #enemies
  local home, away, guns = {}, {}, {}
  for _, unit in ipairs(soldiers) do
    local list = unit.raiding and away or unit.kind == "gun" and guns or not unit.posted and home
    if list then list[#list + 1] = unit end
  end
  local party = run_party(team, brain, threat)
  -- Those who came ashore in front of an attack join it.
  if brain.attacking then
    for _, list in ipairs({ home, guns }) do
      for i = #list, 1, -1 do
        local unit = list[i]
        if unit.order == "idle" and not unit.foe and distance_between(unit, town) > 300 then
          unit.raiding, away[#away + 1] = true, table.remove(list, i)
          brain.sent = brain.sent + 1
        end
      end
    end
  end
  choose_shore(team, brain)
  -- In the last battle nobody stays at home, and nobody waits for more.
  local last = state.tick >= Rules.LAST_BATTLE
  local guards = last and 0 or floor(#home * GUARD + 0.5)
  local ready = #home - guards + #party -- for an attack, which the party joins
  if threat then
    local free = {}
    for _, unit in ipairs(home) do
      if not unit.foe and (unit.order == "idle" or unit.order == "march") then free[#free + 1] = unit end
    end
    if #free > 0 then go_to(free, threat.x, threat.y) end
  end
  if brain.attacking and not last and attackers > #home and distance_between(away[1] or town, town) > 210 then
    send(away, "march", town.x, town.y)
    for _, unit in ipairs(away) do unit.raiding = nil end
    brain.attacking = false
    emit("recall")
  elseif brain.attacking then
    if #away <= brain.sent * 0.3 then
      if not last then retreat(away) end
      for _, unit in ipairs(away) do unit.raiding = nil end
      brain.attacking, brain.wave = false, min(LARGEST_WAVE, brain.wave + 2)
      return
    end
    local idle = {}
    for _, unit in ipairs(away) do
      if unit.order == "idle" and not unit.foe then idle[#idle + 1] = unit end
    end
    if #idle == 0 then return end
    -- An attack gathers at a ford first, and takes its landing place on the way.
    local through = state.landings[brain.through]
    if through and not last then
      brain.waits_from = brain.waits_from or state.tick
      if state.tick - brain.waits_from < GATHER and (through.owner ~= team or #idle < #away) then return end
    end
    brain.through = nil
    local target = nearest(state.buildings, idle[1].x, idle[1].y, function(b) return b.team ~= team end)
    if #away >= LARGEST_WAVE then target = nearest(state.buildings, idle[1].x, idle[1].y, function(b) return b.team ~= team and b.kind == "blockhouse" end) or town_of(3 - team) end
    if target then give(idle, "attack", target) end
  elseif last and #home >= LAST_WAVE or not threat and state.tick > PEACE and ready >= ENOUGH * defenders and (ready >= min(brain.wave, FIRST_WAVE + 2 + defenders)
    or #guns >= GUNS_READY and state.tick > Rules.SIEGE_TIME and ready >= ESCORT
    or ready >= 4 and #soldiers >= OVERWHELMING * defenders) then
    -- Small waves raid the nearest building. Large ones go for the town center.
    local target = town_of(3 - team)
    local raiders = {}
    for _, unit in ipairs(home) do
      if #raiders < #home - guards then raiders[#raiders + 1] = unit end
    end
    for _, unit in ipairs(party) do
      unit.posted, raiders[#raiders + 1] = nil, unit
    end
    if #raiders < LARGEST_WAVE and not last then
      target = nearest(state.buildings, town.x, town.y, function(b) return b.team ~= team and b.kind ~= "blockhouse" end)
    end
    -- Siege guns go along if enough soldiers walk with them, to a blockhouse first.
    if #guns > 0 and (#raiders >= ESCORT or last) then
      for _, gun in ipairs(guns) do raiders[#raiders + 1] = gun end
      target = nearest(state.buildings, town.x, town.y, function(b) return b.team ~= team and b.kind == "blockhouse" end) or town_of(3 - team)
    end
    for _, unit in ipairs(raiders) do unit.raiding = true end
    -- It goes by way of a ford: where its party is, or either.
    brain.through, brain.waits_from = not last and (#party > 0 and brain.place or #state.landings > 0 and random(#state.landings)) or nil, nil
    brain.place = nil
    if brain.through then
      send(raiders, "march", state.landings[brain.through].x, state.landings[brain.through].y)
    else
      give(raiders, "attack", target)
    end
    brain.attacking, brain.sent = true, #raiders
    emit("wave")
  else
    if not threat then start_party(team, brain, home) end
    -- Wait together in front of the town.
    local x = town.x + (town.x < Map.WIDTH / 2 and 100 or -100)
    for _, gun in ipairs(guns) do home[#home + 1] = gun end
    for _, unit in ipairs(home) do
      if unit.order == "idle" and not unit.foe and abs(unit.x - x) + abs(unit.y - town.y) > 125 then
        send({ unit }, "march", x, town.y)
      end
    end
  end
end

-- Which card of the offer to take: what it saves for first, then settlers while it has few, then
-- soldiers if there is room, then a building, and last the goods of which it has least.
local function choose_card(team, saving)
  local side, count = state.sides[team], count_people(team)
  local best, most
  for choice, number in ipairs(side.offer) do
    local card, use = CARDS[number], 0
    local goods = Shipments.goods_instead(team, card) or card.goods
    if goods then
      for good, amount in pairs(goods) do
        local short = max(0, (saving and saving[good] or 0) - side.stock[good])
        use = use + min(short, amount) * 5 + amount * 100 / (100 + side.stock[good])
      end
    elseif card.builds then
      use = 420
    elseif card.units[1] == "settler" then
      use = count.settler < SETTLERS.first and 800 or 350
    else
      use = 300 * Colony.heads_of(card)
    end
    if not best or use > most then best, most = choice, use end
  end
  return best
end

local function think(team)
  local side, town = state.sides[team], town_of(team)
  local brain = side.brain
  local count, settlers, soldiers = count_people(team)
  local saving = saves_for_charter(side, count, soldiers)
  if saving and Buildings.can_advance(team) then
    advance(team, (side.charter and Rules.PROVINCE_ORDER or Rules.CHARTER_ORDER)[random(2)])
  end
  run_economy(team, side, town, settlers, count, saving)
  run_training(team, brain, soldiers, saving and Buildings.next_step(side) and Buildings.next_step(side).cost)
  run_army(team, brain, town, soldiers)
  if side.offer then take_card(team, choose_card(team, saving and Buildings.next_step(side) and Buildings.next_step(side).cost)) end
end

return {
  gun_places = gun_places, find_wants = find_wants, can_spare = can_spare, choose_upgrade = choose_upgrade, wants_gun = wants_gun, threatens = threatens, PARTY = PARTY, PARTY_FROM = PARTY_FROM, PARTY_REST = PARTY_REST, find_landing = find_landing, MOST_GUNS = MOST_GUNS, GUNS_READY = GUNS_READY, ESCORT = ESCORT,
  THINK_EVERY = THINK_EVERY, LAST_WAVE = LAST_WAVE, COUNTER = COUNTER, new_brain = new_brain,
  count_people = count_people, find_place = find_place, needs_farm = needs_farm, far_picker = far_picker,
  find_guard_place = find_guard_place, find_damaged = find_damaged, needs_blockhouse = needs_blockhouse, count_buildings = count_buildings,
  find_answer = find_answer, saves_for_charter = saves_for_charter, choose_charter = choose_charter, choose_card = choose_card, think = think,
}
