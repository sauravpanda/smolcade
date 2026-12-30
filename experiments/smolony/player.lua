-- A simulated player for matches.mjs. By hand:
--
--     smolcade sim games/smolony --player experiments/smolony/player.lua --skill quick --seed 5 --ticks 60000
--
-- It plays by touch only, through the same buttons as a person, and does one thing every
-- `gap` ticks. In half the matches it picks its charters and upgrades at random, else as the rival does.
-- What matches.mjs counts is printed once a minute.
local Rules = require("rules")
local Map = require("map")
local Colony = require("colony")
local Work = require("work")
local Rival = require("rival")
local floor, max, random = math.floor, math.max, math.random
local PLAYER, RIVAL, GOODS, UNITS, BUILDINGS =
  Rules.PLAYER, Rules.RIVAL, Rules.GOODS, Rules.UNITS, Rules.BUILDINGS
local Buildings = require("buildings")
local Landings = require("landings")
local UPGRADE_ORDER, UNIT_ORDER, SOLDIERS, SECOND, SIEGE_TIME =
  Rules.UPGRADE_ORDER, Rules.UNIT_ORDER, Rules.SOLDIERS, Rules.SECOND, Rules.SIEGE_TIME
local town_of, population, most_people, can_pay, nearest, distance_between =
  Colony.town_of, Colony.population, Colony.most_people, Colony.can_pay, Colony.nearest, Colony.distance_between
local CELL, find_source, thing_by_id = Map.CELL, Work.find_source, Map.thing_by_id

-- `gap` is the ticks between two actions, `wave` the soldiers before an attack, `looks`
-- whether it compares the armies before it attacks or retreats and trains from what is left
-- over while it saves, `balance` the seconds between moving settlers to other goods,
-- `waits` whether it attacks nobody before the siege, and `barracks` how many
-- it builds when it has wood to spare. `pack` is what fits this plan. It is taken in half the matches,
-- and a random one in the others.
local SKILLS = {
  idle = { pack = "growth", gap = 60, wave = 99, looks = false, barracks = 2 },
  beginner = { pack = "raid", gap = 240, wave = 8, looks = false, barracks = 2 },
  average = { pack = "growth", gap = 90, wave = 11, looks = true, barracks = 2, balance = 10 },
  quick = { pack = "siege", gap = 30, wave = 12, looks = true, barracks = 3, balance = 4, waits = true },
}
local how = SKILLS[skill == "" and "average" or skill] or error("Unknown skill " .. skill)

local gestures, rest = {}, how.gap -- what to hold next, and how long to wait after it
local attacking, through = false, nil -- `through` is the landing place an attack takes first
local party, party_place, party_until, next_party = {}, nil, 0, 0 -- a few soldiers on their way to a landing place
local next_balance = 0
local looked, acted = 0, 0 -- how often it looked for something to do, and found it
local at_random, pack_at_random = random(2) == 1, random(2) == 1
local ended = false
local charter_at, province_at, farms_seen, next_minute = {}, {}, { 0, 0 }, 1

local function hold(what, ticks) gestures[#gestures + 1] = { what, ticks } end
local function tap(x, y)
  hold(string.format("@%.2f,%.2f", x, y), 3)
  hold("none", 2)
end
local function press_button(i) tap((i - 1) * Rules.BUTTON_W + Rules.BUTTON_W / 2, Rules.BUTTON_Y + 18) end
-- Taps a place on the map. Where that is on the screen is only known when its turn comes. If it
-- is not well in view, a tap on the small map goes there first. For a unit, it finds out then
-- where the unit is by now.
local function tap_map(place, up) gestures[#gestures + 1] = { place = place, up = up or 0 } end
local function tap_unit(unit) tap_map(unit, 8) end
local function find_on_map(gesture)
  local x, y = (gesture.place.x - camera.x) * camera.zoom, (gesture.place.y - gesture.up - camera.y) * camera.zoom
  local small = Rules.SMALL_MAP
  local seen = x > 20 and x < screen.w - 20 and y > Rules.BAR_TOP + 12 and y < Rules.BAR - 10
    and not (x < small.x + small.w + 12 and y > small.y - 12) and not (x > 580 and y > Rules.BAR - 70)
  local first = {}
  if seen or gesture.looked then
    first = { { string.format("@%.2f,%.2f", x, y), 3 }, { "none", 2 } }
  else
    gesture.looked = true
    local scale = small.w / Map.WIDTH
    first = { { string.format("@%.2f,%.2f", small.x + gesture.place.x * scale, small.y + gesture.place.y * scale), 3 }, { "none", 8 }, gesture }
  end
  for i = #first, 1, -1 do table.insert(gestures, 1, first[i]) end
end
local HOUSE, BARRACKS, FARM, FOUNDRY, BLOCKHOUSE, CHARTER = 1, 2, 3, 4, 5, 6 -- on the page for building
local ARMY, RETREAT, PAGE, SHIP = 7, 8, 9, 10
local LAND = 8 -- on the page for shipments

local function turn_to_page(page)
  -- While the foundry is selected, the buttons are its upgrades, and PAGE leads back to the people.
  local selected = thing_by_id[state.building]
  if selected and BUILDINGS[selected.kind].upgrades then
    press_button(PAGE)
    if page == "train" then return end
    press_button(PAGE)
  elseif state.page ~= page then
    press_button(PAGE)
  end
end

local function put_up(button, kind, town)
  local column, row
  if kind == "blockhouse" then column, row = Rival.find_guard_place(PLAYER, town) else column, row = Rival.find_place(kind, town) end
  if not column then return false end
  local size = BUILDINGS[kind]
  turn_to_page("build")
  press_button(button)
  tap_map({ x = (column - 1 + size.columns / 2) * CELL, y = (row - 1 + size.rows / 2) * CELL })
  return true
end

-- Sends soldiers to a landing place. True if it did something. Whoever compares sends the whole army
-- while the rival has no more soldiers, and else only a few. A beginner always sends everyone, since
-- that takes two taps.
local function send_party(town, soldiers, count, threat)
  local place, alive = state.landings[party_place], {}
  for _, id in ipairs(party) do if thing_by_id[id] then alive[#alive + 1] = thing_by_id[id] end end
  -- A whole army goes on once the place is taken. A few stay to hold it.
  if place and place.owner == PLAYER and #party > Rival.PLAN.party.size then party, party_place, place = {}, nil, nil end
  if place then
    local more = place.here[RIVAL] > #alive
    if attacking or threat or #alive == 0 or more or state.tick > party_until and place.owner ~= PLAYER then
      party, party_place, next_party = {}, nil, state.tick + Rival.PLAN.party.rest
      if more and how.looks and #alive > 0 and not attacking then
        for _, unit in ipairs(alive) do
          tap_unit(unit)
          tap_map({ x = town.x + 100, y = town.y })
        end
        return true
      end
    end
    return false
  end
  if attacking or threat or state.tick < max(Rival.PLAN.party.from, next_party) or state.tick >= Rules.LAST_BATTLE or #soldiers - count.gun <= Rival.PLAN.party.size then return false end
  local i = Rival.find_landing(PLAYER, town, #soldiers)
  if not i then return false end
  place = state.landings[i]
  local _, _, enemies = Rival.count_people(RIVAL)
  if not how.looks or #soldiers >= #enemies then
    for k, unit in ipairs(soldiers) do party[k] = unit.id end
    press_button(ARMY)
    tap_map(place)
    party_place, party_until = i, state.tick + 60 * SECOND
    return true
  end
  local free = {}
  for _, unit in ipairs(soldiers) do if unit.kind ~= "gun" then free[#free + 1] = unit end end
  table.sort(free, function(a, b)
    local far_a, far_b = Map.way(a.x, a.y, place.x, place.y), Map.way(b.x, b.y, place.x, place.y)
    return far_a < far_b or far_a == far_b and a.id < b.id
  end)
  for k = 1, Rival.PLAN.party.size do
    party[k] = free[k].id
    tap_unit(free[k])
    tap_map(place)
  end
  party_place, party_until = i, state.tick + 60 * SECOND
  return true
end

-- Takes a card. With a harbour the page stays open for the second one, and it goes on there.
local function choose_shipment(side, count, soldiers)
  if state.choosing ~= "shipment" then press_button(SHIP) end
  -- Soldiers join an attack at a landing place, and come home at other times.
  local shore = attacking and Landings.next_choice(PLAYER) or nil
  if (side.land_at ~= nil) ~= (shore ~= nil) and (side.land_at or Landings.next_choice(PLAYER)) then
    press_button(LAND)
    if side.land_at and Landings.next_choice(PLAYER) then press_button(LAND) end
  end
  local step = Rival.saves_for_charter(side, count, soldiers) and Buildings.next_step(side)
  press_button(Rival.choose_card(PLAYER, step and step.cost) * 2)
end

local function decide()
  local side, town = state.sides[PLAYER], town_of(PLAYER)
  local count, settlers, soldiers = Rival.count_people(PLAYER)
  local people, room = population(PLAYER)
  if side.offer and state.choosing == "shipment" then return choose_shipment(side, count, soldiers) end

  local threat
  for _, unit in ipairs(state.units) do
    if unit.team == RIVAL and not threat then
      for _, building in ipairs(state.buildings) do
        if building.team == PLAYER and Rival.threatens(unit, building) then threat = unit end
      end
    end
  end
  local fighting = false
  for _, unit in ipairs(soldiers) do
    -- The few at a landing place do not defend the town.
    local posted = false
    for _, id in ipairs(party) do posted = posted or id == unit.id end
    fighting = fighting or unit.foe ~= nil and (attacking or not posted)
  end
  local last = state.tick >= Rules.LAST_BATTLE -- then it attacks like the rival
  if threat and #soldiers > 0 and not fighting and not attacking and not (last and #soldiers >= Rival.PLAN.last_wave) then
    press_button(ARMY)
    tap_unit(threat)
    return
  end
  if side.offer then return choose_shipment(side, count, soldiers) end
  local saving = Rival.saves_for_charter(side, count, soldiers)
  local barracks, trainers, can, unfinished = {}, {}, {}, nil
  for _, building in ipairs(state.buildings) do
    if building.team == PLAYER then
      if building.kind == "barracks" then barracks[#barracks + 1] = building end
      if not building.done then unfinished = building
      elseif building.kind ~= "town" then
        for _, kind in ipairs(BUILDINGS[building.kind].trains) do can[kind] = kind ~= "gun" or nil end
        if #BUILDINGS[building.kind].trains > 0 then trainers[#trainers + 1] = building end
      end
    end
  end
  for _, settler in ipairs(settlers) do
    if settler.order == "idle" then
      local want = Rival.find_wants(side, #barracks > 0, saving and Buildings.next_step(side).cost)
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
      if best then
        tap_unit(settler)
        tap_map(best)
        return
      end
    end
  end
  -- The game says so when nobody builds a building.
  if unfinished then
    local builder = false
    for _, settler in ipairs(settlers) do builder = builder or settler.target == unfinished.id end
    local free = nearest(settlers, unfinished.x, unfinished.y, function() return true end)
    if not builder and free then
      tap_unit(free)
      tap_map(unfinished)
      return
    end
  end
  local damaged = Rival.find_damaged(PLAYER, settlers)
  local mender = damaged and nearest(settlers, damaged.x, damaged.y, function(s) return s.order ~= "build" end)
  if mender then
    tap_unit(mender)
    tap_map(damaged)
    return
  end
  local picker, farm = Rival.far_picker(settlers, town)
  if picker then
    tap_unit(picker)
    tap_map(farm)
    return
  end
  if saving and #town.queue == 0 and can_pay(side, Buildings.next_step(side).cost) then
    local charter = Rival.choose_charter(PLAYER, soldiers)
    local order = side.charter and Rules.PROVINCE_ORDER or Rules.CHARTER_ORDER
    if at_random then charter = order[random(2)] end
    turn_to_page("build")
    press_button(CHARTER)
    press_button(charter == order[1] and 2 or 4)
    return
  end
  -- Moves a settler from what there is plenty of to what is short.
  if count.settler > 5 and state.tick >= next_balance then
    -- What counts is what is there beyond the price it saves for.
    local stock, rich, poor = {}, nil, nil
    for _, good in ipairs(GOODS) do stock[good] = side.stock[good] - (saving and Buildings.next_step(side).cost[good] or 0) end
    for _, good in ipairs(GOODS) do
      local worked = nearest(settlers, town.x, town.y, function(u) return u.job == good and u.order == "gather" end)
      if worked and (not rich or stock[good] > stock[rich]) then rich = good end
      if not poor or stock[good] < stock[poor] then poor = good end
    end
    local node = nearest(state.nodes, town.x, town.y, function(n) return n.kind == poor end, Map.way)
    local settler = nearest(settlers, town.x, town.y, function(u) return u.job == rich and u.order == "gather" end)
    if #barracks > 0 and rich and node and settler and stock[poor] < 100 and stock[rich] > stock[poor] + 150 then
      next_balance = state.tick + (how.balance or 10) * SECOND
      tap_unit(settler)
      tap_map(node)
      return
    end
  end
  if not unfinished then
    if (#barracks == 0 and count.settler >= 7 or #barracks == 1 and state.tick > 6 * 60 * SECOND
      or #barracks < how.barracks and side.stock.wood > 300)
      and can_pay(side, BUILDINGS.barracks.cost) and put_up(BARRACKS, "barracks", town) then return end
    if room - people <= 2 and room < most_people(PLAYER) and can_pay(side, BUILDINGS.house.cost)
      and put_up(HOUSE, "house", town) then return end
    if Rival.needs_blockhouse(PLAYER) and can_pay(side, Buildings.cost_of(PLAYER, "blockhouse")) and put_up(BLOCKHOUSE, "blockhouse", town) then return end
    if side.charter and Rival.count_buildings(PLAYER, "foundry") == 0 and can_pay(side, BUILDINGS.foundry.cost)
      and put_up(FOUNDRY, "foundry", town) then return end
    if Rival.needs_farm(PLAYER, town) and can_pay(side, Buildings.cost_of(PLAYER, "farm")) and put_up(FARM, "farm", town) then return end
  end
  if people < room and #town.queue < 2 and count.settler < 13 and not saving and not side.advancing
    and can_pay(side, UNITS.settler.cost) then
    turn_to_page("train")
    press_button(1)
    return
  end
  local reserve = saving and Buildings.next_step(side) and Buildings.next_step(side).cost
  for _, foundry in ipairs(trainers) do
    if foundry.kind == "foundry" and #foundry.queue < 2 and not saving then
      local guns = 0
      for _, kind in ipairs(foundry.queue) do if kind == "gun" then guns = guns + 1 end end
      if Rival.wants_gun(PLAYER, count, soldiers, guns) then
        if can_pay(side, (Colony.price_of(PLAYER, "gun"))) then
          turn_to_page("train")
          press_button(6)
          return
        end
        saving, reserve = true, Colony.price_of(PLAYER, "gun")
      end
      local upgrade = Rival.choose_upgrade(PLAYER)
      if upgrade and at_random then
        local list = {}
        for _, kind in ipairs(UPGRADE_ORDER) do if Buildings.can_upgrade(PLAYER, kind) then list[#list + 1] = kind end end
        upgrade = list[random(#list)]
      end
      if upgrade then
        if #settlers > 0 and state.page == "build" then press_button(PAGE) end
        press_button(ARMY) -- so that no settler is selected, who would repair the foundry
        tap_map(foundry)
        for i, kind in ipairs(UPGRADE_ORDER) do if kind == upgrade then press_button(i * 2) end end
        return
      end
    end
  end
  local guns_waiting = 0
  for _, building in ipairs(trainers) do
    for _, kind in ipairs(building.queue) do if kind == "gun" then guns_waiting = guns_waiting + 1 end end
  end
  local places = how.looks and not threat and Rival.gun_places(PLAYER, count, guns_waiting) or 0
  for _, building in ipairs(trainers) do
    if #building.queue < 2 and people + places < room and (not saving or threat or how.looks) then
      local own = BUILDINGS[building.kind].trains
      local kind = Rival.find_answer(PLAYER, can) or "pikeman"
      -- Rather another kind than nothing, once there is plenty.
      for _, other in ipairs({ kind, table.unpack(own) }) do
        local here = false
        for _, one in ipairs(own) do here = here or one == other end
        if here and Rival.can_spare(side, UNITS[other].cost, not threat and saving and reserve) and (other == kind or side.stock.food > 200) then
          for i, one in ipairs(UNIT_ORDER) do if one == other and other ~= "gun" then turn_to_page("train") press_button(i) return end end
        end
      end
    end
  end
  if send_party(town, soldiers, count, threat) then return end
  local _, _, enemies = Rival.count_people(RIVAL)
  local rivals = how.looks and #enemies or 0
  local was_attacking = attacking
  if attacking then
    if #soldiers <= (last and 1 or max(how.wave * 0.35, rivals * 0.6)) then
      attacking = false
      press_button(ARMY)
      press_button(RETREAT)
    elseif not fighting then
      local target = town_of(RIVAL)
      press_button(ARMY)
      -- Whoever compares takes the landing place on the way first, and gathers there.
      if through and (last or state.landings[through].owner == PLAYER) then through = nil end
      if through then target = state.landings[through] end
      tap_map(target)
    end
  elseif last then
    attacking = #soldiers >= Rival.PLAN.last_wave
  elseif how.looks and not threat and state.tick > SIEGE_TIME and count.gun >= Rival.PLAN.guns_ready
    and #soldiers - count.gun >= Rival.PLAN.escort and #soldiers > rivals then
    attacking = true -- siege guns are of no use at home
  elseif #soldiers >= how.wave and not threat and (not how.waits or state.tick > SIEGE_TIME - 30 * SECOND) then
    -- Who compares also knows that a town center is hard to take before 9:00.
    local late = state.tick > SIEGE_TIME - 30 * SECOND
    attacking = not how.looks or #soldiers >= rivals * 1.5 + 2
      or late and (#soldiers > rivals + 1 or people >= most_people(PLAYER))
  end
  if attacking and not was_attacking and how.looks then through = Rival.find_landing(PLAYER, town, 99) end
end

-- When each town center last had 90% of its health, and when the berries near it ran out.
local last_full, first_bush, bush_gone, berries_gone = { 0, 0 }, {}, {}, {}
local HOME = 240
-- When the attack on each town center began that is still going on, or was the last, and the
-- health it had then. An attack is over after 15 seconds without a hit.
local attacked = { {}, {} }
local function note_hit(team)
  local last, hit = attacked[team], state.sides[team].town_hit
  if not hit or hit == last.struck then return end
  if not last.struck or hit - last.struck > 15 * SECOND then last.from, last.health = hit, last.seen end
  last.struck = hit
end
local function watch()
  for team = PLAYER, RIVAL do
    local town = town_of(team)
    if town.health >= BUILDINGS.town.health * 0.9 then last_full[team] = state.tick end
    local last = attacked[team]
    note_hit(team)
    last.seen = floor(100 * town.health / BUILDINGS.town.health)
    if not berries_gone[team] then
      local near, left = nil, 0
      for _, node in ipairs(state.nodes) do
        if node.kind == "food" and distance_between(node, town) < HOME then
          left = left + node.amount
          if node.id == first_bush[team] then near = true end
        end
      end
      if not first_bush[team] then first_bush[team], near = town.rally.node, true end
      if not near and not bush_gone[team] then
        bush_gone[team] = state.tick
        print("bush " .. team .. " " .. state.tick)
      end
      if left == 0 then
        berries_gone[team] = state.tick
        print("berries " .. team .. " " .. state.tick)
      end
    end
  end
end

-- Writes down what matches.mjs counts.
local function record()
  watch()
  for team, side in ipairs(state.sides) do
    if side.charter and not charter_at[team] then
      charter_at[team] = state.tick
      print("charter " .. team .. " " .. state.tick)
    end
    if side.province and not province_at[team] then
      province_at[team] = state.tick
      print("province " .. team .. " " .. state.tick)
    end
  end
  if state.tick < next_minute * 60 * SECOND then return end
  local line, counts = {}, {}
  for team = PLAYER, RIVAL do
    local count, settlers, soldiers = Rival.count_people(team)
    local idle, side = 0, state.sides[team]
    for _, settler in ipairs(settlers) do if settler.order == "idle" then idle = idle + 1 end end
    local people, room = population(team)
    local farms = 0
    for _, building in ipairs(state.buildings) do
      if building.team == team and building.kind == "farm" then farms = farms + 1 end
    end
    farms_seen[team] = max(farms_seen[team], farms)
    counts[#counts + 1] = #settlers + #soldiers
    line[#line + 1] = string.format("%dS (%d idle) %dM %dP %dC %dR %dG %d/%d town %d stock %d %d %d earned %d %s %d farms", count.settler, idle, count.musketeer,
      count.pikeman, count.cavalry, count.ranger, count.gun, people, room, floor(town_of(team).health), side.stock.food, side.stock.wood, side.stock.gold,
      Colony.worth(side.earned), side.charter or side.advancing and "advancing" or "landing", farms)
  end
  line[#line + 1] = "acted " .. acted .. " of " .. looked
  print("minute " .. counts[1] .. " " .. counts[2] .. " " .. farms_seen[1] .. " " .. farms_seen[2] .. (at_random and " random" or " chosen"))
  print(next_minute .. " min: " .. table.concat(line, "  |  "))
  next_minute = next_minute + 1
end

function play()
  if state.phase == "over" then
    if not ended then
      ended = true
      local taken, changed = 0, 0
      for _, place in ipairs(state.landings) do taken, changed = taken + place.taken, changed + place.changed end
      print("landings " .. taken .. " " .. changed .. " " .. state.sides[1].held .. " " .. state.sides[2].held .. " " .. state.sides[1].landed .. " " .. state.sides[2].landed)
      local loser = 3 - state.winner
      print("fell " .. loser .. " " .. state.tick - last_full[loser] .. (town_of(loser) and (state.tick >= Rules.TIME_UP.time and " time up" or " gave up") or ""))
      local last = attacked[loser]
      if not town_of(loser) then
        note_hit(loser)
        if last.struck == state.tick then print("attack " .. state.tick - last.from .. " " .. last.health) end
      end
    end
    return "none", 600
  end
  if state.phase == "playing" then record() end
  local gesture = table.remove(gestures, 1)
  if gesture and gesture.place then
    find_on_map(gesture)
    gesture = table.remove(gestures, 1)
  end
  if gesture then return gesture[1], gesture[2] end
  if rest > 0 then
    -- Not longer than a second, so that it sees what it has to write down.
    local wait = math.min(rest, SECOND)
    rest = rest - wait
    return "none", wait
  end
  rest = how.gap
  if state.phase == "title" then
    local pack, spot = pack_at_random and random(#Rules.PACK_ORDER) or nil, Rules.PACK_BUTTON
    for i, name in ipairs(Rules.PACK_ORDER) do if not pack and name == how.pack then pack = i end end
    print("pack " .. Rules.PACK_ORDER[pack] .. (pack_at_random and " random" or " chosen"))
    tap(spot.x + (pack - 1) * spot.step + spot.w / 2, spot.y + spot.h / 2)
  elseif skill ~= "idle" then
    Map.read_state()
    decide()
    looked, acted = looked + 1, acted + (#gestures > 0 and 1 or 0)
  end
  return play()
end
