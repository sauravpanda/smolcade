-- What each unit does in a tick: gather, build, fight or take cover.

local Rules = require("rules")
local Map = require("map")
local Looks = require("looks")
local Land = require("land")
local Colony = require("colony")
local Orders = require("orders")
local floor, min = math.floor, math.min
local BUILDINGS, BUILD_POINTS, COVER, EARLY_SHARE, NODES, SECOND =
  Rules.BUILDINGS, Rules.BUILD_POINTS, Rules.COVER, Rules.EARLY_SHARE, Rules.NODES, Rules.SECOND
local REPAIR = Rules.REPAIR
local SIEGE_GROWTH, SIEGE_TIME, UNITS = Rules.SIEGE_GROWTH, Rules.SIEGE_TIME, Rules.UNITS
local open_cell_near, thing_by_id = Map.open_cell_near, Map.thing_by_id
local hide_bar, poses, show_bar, show_sign, show_shot =
  Looks.hide_bar, Looks.poses, Looks.show_bar, Looks.show_sign, Looks.show_shot
local turn_to = Looks.turn_to
local add_points, bonus, distance_between, earn, hurt, nearest =
  Colony.add_points, Colony.bonus, Colony.distance_between, Colony.earn, Colony.hurt, Colony.nearest
local has_builder = Colony.has_builder
local reach_to, remove_node, tell, town_of, worth =
  Colony.reach_to, Colony.remove_node, Colony.tell, Colony.town_of, Colony.worth
local give, head_for, send, takes_worker, walk_to_place =
  Orders.give, Orders.head_for, Orders.send, Orders.takes_worker, Orders.walk_to_place

-- Walks a unit until it is within `reach` of a thing. True once it is.
local function approach(unit, thing, reach, speed)
  local distance, x, y = reach_to(unit, thing)
  if distance <= reach then return true end
  local goal = thing.columns and -thing.id or open_cell_near(x, y)
  if not head_for(unit, goal, x, y, speed) then unit.order, unit.foe = "idle", nil end
  return false
end

-- The nearest place to a position where this settler can get some kind of goods.
local function find_source(unit, kind, x, y)
  local node = nearest(state.nodes, x, y, function(other) return other.kind == kind end, Map.way)
  local farm = nearest(state.buildings, x, y, function(building)
    return BUILDINGS[building.kind].gives == kind and takes_worker(building, unit)
  end)
  if not node or not farm then return node or farm end
  return Map.way(x, y, farm.x, farm.y) < Map.way(x, y, node.x, node.y) and farm or node
end

-- Says once that the berries near home run out, and what to do.
local function watch_food(team)
  local side, town, left = state.sides[team], town_of(team), 0
  if side.food_is_low or not town then return end
  for _, node in ipairs(state.nodes) do
    if node.kind == "food" and distance_between(node, town) < Rules.HOME_FOOD.near then left = left + node.amount end
  end
  if left >= Rules.HOME_FOOD.low then return end
  side.food_is_low = true
  tell(team, "The berries near your town run out. " .. (side.charter and "Tap BUILD, then FARM." or "Farms need a Township: tap BUILD, then CHARTER."))
end

local function gather(unit)
  local node = thing_by_id[unit.target]
  if not node then
    node = find_source(unit, unit.job, unit.x, unit.y)
    if not node then unit.order = "idle" return end
    unit.target = node.id
  end
  if not approach(unit, node, 13, UNITS.settler.speed) then return end
  local rule = node.team and BUILDINGS[node.kind] or NODES[node.kind]
  unit.work = unit.work + bonus(unit.team, "gathering") * (unit.job ~= "food" and bonus(unit.team, "tools") or 1)
  if unit.work < rule.pace then return end
  unit.work = unit.work - rule.pace
  earn(state.sides[unit.team], unit.job, 1)
  add_points(unit.team, 1)
  if node.team then node.made = (node.made or 0) + 1 return end
  node.amount = node.amount - 1
  if node.kind == "food" and node.amount % 20 == 0 then watch_food(unit.team) end
  if node.amount == 0 then
    remove_node(node)
    emit("used up")
  elseif node.amount % 20 == 0 then
    Land.left(node, node.amount / node.full) -- shows how much is left
  end
end

local function finish_building(building)
  building.done = true
  hide_bar(building, "work")
  if not building.from_ship then add_points(building.team, floor(worth(BUILDINGS[building.kind].cost) * BUILD_POINTS)) end
  tell(building.team, "The " .. BUILDINGS[building.kind].name .. " is ready." .. (BUILDINGS[building.kind].upgrades and " Tap it to choose an upgrade." or ""))
  Colony.count_made(building.team, building.kind)
  emit("built " .. building.kind)
end

-- What a settler does after a building is built or repaired. First comes a building that nobody
-- builds. After that, those who are at a farm work there, and others go back to what they
-- gathered before.
local function go_on(unit, building)
  local next_one = nearest(state.buildings, unit.x, unit.y, function(other)
    return other.team == unit.team and not other.done and other.health > 0 and not has_builder(other)
  end)
  if next_one then
    give({ unit }, "build", next_one)
  elseif building and takes_worker(building, unit) then
    give({ unit }, "gather", building)
  else
    unit.order, unit.target = unit.job and "gather" or "idle", nil
  end
end

local function repair(unit)
  local building = thing_by_id[unit.target]
  if not building or not Colony.is_damaged(building) then return go_on(unit, building) end
  if not approach(unit, building, 13, UNITS.settler.speed) then return end
  if state.tick - (building.struck or -REPAIR.quiet) < REPAIR.quiet then return end
  unit.work = unit.work + 1
  if unit.work < REPAIR.pace then return end
  unit.work = 0
  if not Colony.repair(building) then
    tell(unit.team, "Not enough wood to repair the " .. BUILDINGS[building.kind].name .. ".")
    go_on(unit, building)
  end
end

local function build(unit)
  local building = thing_by_id[unit.target]
  if not building or building.done or building.health <= 0 then
    go_on(unit, building)
    return
  end
  if not approach(unit, building, 13, UNITS.settler.speed) then return end
  local rule = BUILDINGS[building.kind]
  local step = building.from_ship and 2 or 1 -- what came by ship takes half the time
  building.work = building.work + step
  building.health = min(rule.health, building.health + step * rule.health * 0.9 / rule.time)
  if building.work % 15 < step then
    show_bar(building, "work", building.work / rule.time)
  end
  if building.work >= rule.time then finish_building(building) end
end

-- What damage to buildings is multiplied by now.
local function siege()
  if state.tick < SIEGE_TIME then return EARLY_SHARE end
  return 1 + SIEGE_GROWTH * ((state.tick - SIEGE_TIME) / (60 * SECOND)) ^ 2
end

local function strike(unit, foe, x, y)
  local rule = UNITS[unit.kind]
  unit.reload = rule.reload
  poses[unit.id].struck = state.tick
  turn_to(unit, x - unit.x, y - unit.y)
  if rule.range > 20 then show_shot(unit, { x = x, y = y }) end
  local damage = rule.damage * (rule.strong[foe.columns and "building" or foe.kind] or 1)
  if rule.arms then damage = damage * bonus(unit.team, rule.arms) end
  if foe.columns then damage = damage * siege() end
  if foe.kind == "town" and not rule.siege then damage = damage * Rules.WALLS.damage end
  hurt(foe, damage, unit)
end

local LEASH = 170        -- how far an idle soldier chases from its post

-- A siege gun shoots at blockhouses within its range first, then at what it was told to attack,
-- then at any building, and only then at people.
local function find_mark(unit)
  local range, best, best_distance = UNITS[unit.kind].range, nil, nil
  for _, building in ipairs(state.buildings) do
    if building.team ~= unit.team and (unit.order ~= "attack" or building.kind == "blockhouse") then
      local distance = reach_to(unit, building) + (building.kind == "blockhouse" and 0 or 1000)
      if distance % 1000 <= range and (not best or distance < best_distance) then best, best_distance = building, distance end
    end
  end
  if best or unit.order == "attack" then return best end
  best = nearest(state.units, unit.x, unit.y, function(other) return other.team ~= unit.team and not other.covered end)
  return best and distance_between(unit, best) <= range and best or nil
end

-- The nearest enemy that a soldier would turn on by itself.
local function find_foe(unit)
  if UNITS[unit.kind].siege then return find_mark(unit) end
  local sight, range = UNITS[unit.kind].sight, UNITS[unit.kind].range
  local best, best_distance = nil, sight * sight
  for _, other in ipairs(state.units) do
    if other.team ~= unit.team and not other.covered then
      local distance = (other.x - unit.x) ^ 2 + (other.y - unit.y) ^ 2
      -- Settlers are no threat, so soldiers come first.
      local near = distance <= range * range
      if other.kind == "settler" then distance = distance * 3 end
      -- Whoever is on the other side of the river counts only if a shot reaches him.
      if distance < best_distance and (near or not Map.is_across(unit.x, unit.y, other.x, other.y)) then best, best_distance = other, distance end
    end
  end
  if best or unit.order == "attack" then return best end
  best_distance = sight * 0.8
  for _, building in ipairs(state.buildings) do
    if building.team ~= unit.team then
      local distance = reach_to(unit, building)
      if distance < best_distance then best, best_distance = building, distance end
    end
  end
  return best
end

-- Whoever stands idle within GUARDS of the town center answers an attack on settlers or
-- buildings, as long as the attacker is within DEFENDED of it.
local GUARDS, DEFENDED, REMEMBERED = 300, 380, 5 * SECOND
local function find_raider(unit)
  local side = state.sides[unit.team]
  if not side.raided or state.tick - side.raided > REMEMBERED then return end
  local town, raider = town_of(unit.team), thing_by_id[side.raider]
  if not town or not raider or raider.covered then return end
  if (unit.post_x - town.x) ^ 2 + (unit.post_y - town.y) ^ 2 > GUARDS * GUARDS
    or distance_between(raider, town) > DEFENDED then return end
  return raider
end

-- Who took cover cannot be attacked.
local function in_the_open(id)
  local thing = id and thing_by_id[id]
  return thing and not thing.covered and thing or nil
end

local function fight(unit)
  local rule = UNITS[unit.kind]
  local ordered = unit.order == "attack" and in_the_open(unit.target)
  if unit.order == "attack" and not ordered then
    unit.order, unit.post_x, unit.post_y = "idle", unit.x, unit.y
  end
  local foe = in_the_open(unit.foe)
  if (state.tick + unit.id) % 15 == 0 then
    if ordered and not ordered.columns then
      foe = nil -- told to attack one unit, so nothing else matters
    elseif not foe or foe.columns or distance_between(unit, foe) > rule.range then
      foe = find_foe(unit)
    end
    if unit.order == "idle" then
      if foe and (foe.x - unit.post_x) ^ 2 + (foe.y - unit.post_y) ^ 2 > LEASH * LEASH then foe = nil end
      foe = foe or not rule.siege and find_raider(unit) or nil
    end
    unit.foe = foe and foe.id
  end
  foe = foe or ordered
  if foe then
    local pace = foe == ordered and unit.pace or rule.speed
    if approach(unit, foe, rule.range, pace) and unit.reload == 0 then
      local _, x, y = reach_to(unit, foe)
      strike(unit, foe, x, y)
    end
  elseif unit.order == "march" then
    if walk_to_place(unit, unit.pace) then
      unit.order, unit.post_x, unit.post_y = "idle", unit.x, unit.y
    end
  elseif unit.order == "idle"
    and (unit.x - unit.post_x) ^ 2 + (unit.y - unit.post_y) ^ 2 > 42 * 42 then
    send({ unit }, "march", unit.post_x, unit.post_y)
  end
end

-- Settlers who are told to attack stay out.
local function look_for_cover(unit)
  if unit.kind ~= "settler" or (state.tick + unit.id) % 10 ~= 0 then return end
  local covered = false
  if state.tick < COVER.ends and unit.order ~= "attack"
    and distance_between(unit, town_of(unit.team)) <= COVER.home then
    local foe = nearest(state.units, unit.x, unit.y, function(other)
      return other.team ~= unit.team and other.kind ~= "settler"
    end)
    covered = foe ~= nil and distance_between(unit, foe) <= (unit.covered and COVER.clear or COVER.danger)
  end
  if covered ~= (unit.covered or false) then
    unit.covered = covered or nil
    show_sign(unit)
    local side = state.sides[unit.team]
    if covered and state.tick >= side.next_alarm then
      side.next_alarm = state.tick + 10 * SECOND
      tell(unit.team, "Enemy soldiers! Your settlers take cover. Tap here to look.", unit)
    end
    if covered then emit("cover") end
  end
end

local function act(unit)
  unit.vx, unit.vy = 0, 0
  look_for_cover(unit)
  if unit.covered then return end
  if unit.reload > 0 then unit.reload = unit.reload - 1 end
  local order = unit.order
  if order == "move" or order == "retreat" then
    if walk_to_place(unit, UNITS[unit.kind].speed) then
      unit.order, unit.post_x, unit.post_y = "idle", unit.x, unit.y
    end
  elseif order == "gather" then
    gather(unit)
  elseif order == "build" then
    build(unit)
  elseif order == "repair" then
    repair(unit)
  elseif unit.kind ~= "settler" or order == "attack" then
    fight(unit)
  end
end

return {
  act = act, find_source = find_source, siege = siege,
}
