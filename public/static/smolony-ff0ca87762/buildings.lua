-- What buildings do: training, the charter, guns, and new buildings.

local Rules = require("rules")
local Map = require("map")
local Looks = require("looks")
local Colony = require("colony")
local Orders = require("orders")
local floor, min = math.floor, math.min
local BUILDINGS, CHARTERS, COVER, FORAGE_EVERY, LONGEST_QUEUE =
  Rules.BUILDINGS, Rules.CHARTERS, Rules.COVER, Rules.FORAGE_EVERY, Rules.LONGEST_QUEUE
local MOST_PEOPLE, PLAYER, SECOND, TOWNSHIP, UNITS =
  Rules.MOST_PEOPLE, Rules.PLAYER, Rules.SECOND, Rules.TOWNSHIP, Rules.UNITS
local CELL, box_is_open = Map.CELL, Map.box_is_open
local hide_bar, show_bar, show_shot = Looks.hide_bar, Looks.show_bar, Looks.show_shot
local add_building, add_unit, bonus, box_at, can_pay, distance_between =
  Colony.add_building, Colony.add_unit, Colony.bonus, Colony.box_at, Colony.can_pay, Colony.distance_between
local earn, hurt, most_people, nearest, pay, population =
  Colony.earn, Colony.hurt, Colony.most_people, Colony.nearest, Colony.pay, Colony.population
local say, tell, town_of = Colony.say, Colony.tell, Colony.town_of
local give, go_to = Orders.give, Orders.go_to

-- Queues a unit. Returns false and why not if the colony cannot have it now.
local function train(building, kind)
  local side = state.sides[building.team]
  if side.advancing and building.kind == "town" then return false, "No new settlers until you are a Township." end
  local ok, missing = can_pay(side, UNITS[kind].cost)
  if not ok then return false, "Not enough " .. missing .. "." end
  local people, room = population(building.team)
  if people >= most_people(building.team) then
    return false, "Your colony is full: " .. people .. " people."
      .. (side.charter and "" or " A Township has room for " .. MOST_PEOPLE .. ".")
  end
  if people >= room then return false, "Build a house first: no room for more people." end
  if #building.queue >= LONGEST_QUEUE then return false, "That building is busy. It trains " .. LONGEST_QUEUE .. " at most." end
  pay(side, UNITS[kind].cost)
  building.queue[#building.queue + 1] = kind
  emit("train " .. kind)
  return true
end

local function spawn(building, kind)
  -- Out of the side that faces the other colony.
  local side = building.x < Map.WIDTH / 2 and 1 or -1
  local unit = add_unit(building.team, kind, building.x + side * (building.columns * CELL / 2 + 5), building.y)
  local rally = building.rally
  if rally and rally.node and kind == "settler" then
    unit.job = rally.kind
    unit.order, unit.target = "gather", rally.node
  elseif rally then
    go_to({ unit }, rally.x, rally.y)
  end
  return unit
end

-- The charter.

local function can_advance(team)
  local side = state.sides[team]
  if side.charter or side.advancing then return false, "Your colony has its charter." end
  local ok, missing = can_pay(side, TOWNSHIP.cost)
  if not ok then return false, "Not enough " .. missing .. " for a charter." end
  if #town_of(team).queue > 0 then return false, "The town center must finish training its settlers first." end
  return true
end

-- Pays for the step to a Township. `charter` is the advantage it chooses.
local function advance(team, charter)
  local ok, why = can_advance(team)
  if not ok then return false, why end
  local side = state.sides[team]
  pay(side, TOWNSHIP.cost)
  side.advancing = { charter = charter, at = state.tick + TOWNSHIP.time }
  tell(team, "Your colony becomes a Township in " .. TOWNSHIP.time // SECOND .. " seconds.")
  emit("advance")
  return true
end

local function run_charter(team, town)
  local side = state.sides[team]
  if not side.advancing then return end
  local left = side.advancing.at - state.tick
  if left > 0 then
    if left % 10 == 0 then show_bar(town, "work", 1 - left / TOWNSHIP.time) end
    return
  end
  hide_bar(town, "work")
  side.charter, side.advancing = side.advancing.charter, nil
  -- Soldiers who are here already gain the same share.
  for _, unit in ipairs(state.units) do
    if unit.team == team and unit.kind ~= "settler" then unit.health = unit.health * bonus(team, "health") end
  end
  if team == PLAYER then
    say("You are a Township now: " .. CHARTERS[side.charter].text .. ". You can build farms, foundries and blockhouses.")
  else
    say("The rival is a Township now: its " .. CHARTERS[side.charter].text .. ".")
  end
  emit("charter " .. side.charter)
end

-- Shoots at the nearest enemy. Settlers in cover help in the town center only. Town centers are
-- out of powder from the last battle on.
local function run_gun(building, gun)
  if building.reload > 0 then building.reload = building.reload - 1 return end
  if state.tick % 10 ~= 0 then return end
  local foe = nearest(state.units, building.x, building.y, function(unit) return unit.team ~= building.team and not unit.covered end)
  if not foe or distance_between(building, foe) > gun.range then return end
  local covered = 0
  for _, unit in ipairs(building.kind == "town" and state.units or {}) do
    if unit.team == building.team and unit.covered then covered = covered + 1 end
  end
  building.reload = floor(gun.reload / (1 + COVER.gun * covered))
  show_shot(building, foe)
  hurt(foe, gun.damage, building)
end

local function run_building(building)
  if not building.done then return end
  local kind = building.queue[1]
  if kind then
    building.training = building.training + 1
    local time = UNITS[kind].time
    if building.training % 10 == 0 then
      show_bar(building, "work", min(1, building.training / time))
    end
    -- Losing a house can leave no room. Then the unit waits.
    local people, room = 0, 0
    if building.training >= time then people, room = population(building.team) end
    if building.training >= time and people <= room then
      table.remove(building.queue, 1)
      building.training = 0
      hide_bar(building, "work")
      spawn(building, kind)
      Colony.count_made(building.team, kind)
      emit("trained " .. kind)
    end
  end
  if building.kind == "town" then
    run_charter(building.team, building)
    if state.tick % FORAGE_EVERY == 0 then earn(state.sides[building.team], "food", 1) end
  end
  local gun = BUILDINGS[building.kind].gun
  if gun and (building.kind ~= "town" or state.tick < Rules.LAST_BATTLE) then run_gun(building, gun) end
end

-- Buildings keep one open cell around them, so they can never close off a way.
local function can_place(kind, column, row)
  return box_is_open(box_at(column, row, BUILDINGS[kind]), 1)
end

-- Can the colony pay for a building and have one more? If not, also why not.
local function can_build(team, kind)
  local side, rule = state.sides[team], BUILDINGS[kind]
  if rule.charter and not side.charter then return false, "A " .. rule.name .. " needs a Township. Tap CHARTER." end
  local count = 0
  for _, building in ipairs(state.buildings) do
    if building.team == team and building.kind == kind then count = count + 1 end
  end
  if count >= (rule.most or math.huge) then return false, "You have " .. count .. " " .. (rule.many or rule.name .. "s") .. ", the most there can be." end
  local ok, missing = can_pay(side, rule.cost)
  if not ok then return false, "Not enough " .. missing .. " for a " .. rule.name .. "." end
  return true
end

-- Pays for a building and sends settlers to build it.
local function start_building(team, kind, column, row, settlers)
  local side = state.sides[team]
  local ok, why = can_build(team, kind)
  if not ok then return false, why end
  if #settlers == 0 then return false, "You need a settler to build." end
  if not can_place(kind, column, row) then return false, "No room there. Buildings need a gap around them." end
  pay(side, BUILDINGS[kind].cost)
  local building = add_building(team, kind, column, row, false)
  give(settlers, "build", building)
  emit("place " .. kind)
  return building
end

return {
  train = train, spawn = spawn, can_advance = can_advance, advance = advance,
  run_building = run_building, can_place = can_place, can_build = can_build,
  start_building = start_building,
}
