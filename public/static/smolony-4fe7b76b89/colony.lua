-- What a colony has: goods, people and buildings.

local Rules = require("rules")
local Map = require("map")
local Looks = require("looks")
local Land = require("land")
local floor, max, min, sqrt = math.floor, math.max, math.min, math.sqrt
local BUILDINGS, CARDS, CHARTERS, FIGHT_POINTS, GOODS, LANDING_PEOPLE =
  Rules.BUILDINGS, Rules.CARDS, Rules.CHARTERS, Rules.FIGHT_POINTS, Rules.GOODS, Rules.LANDING_PEOPLE
local MOST_PEOPLE, PLAYER, RIVAL, SECOND, TOWN_LASTS, UNITS =
  Rules.MOST_PEOPLE, Rules.PLAYER, Rules.RIVAL, Rules.SECOND, Rules.TOWN_LASTS, Rules.UNITS
local REPAIR, UPGRADES = Rules.REPAIR, Rules.UPGRADES
local CELL, OPEN, SOLID, cell_center, open_cell_near =
  Map.CELL, Map.OPEN, Map.SOLID, Map.cell_center, Map.open_cell_near
local set_ground, thing_by_id = Map.set_ground, Map.thing_by_id
local animate, forget_look, show_health = Looks.animate, Looks.forget_look, Looks.show_health

local function can_pay(side, cost)
  for good, amount in pairs(cost) do
    if side.stock[good] < amount then return false, good end
  end
  return true
end

-- `earned` and `spent` let the tests check that every piece is accounted for.
local function pay(side, cost)
  for good, amount in pairs(cost) do
    side.stock[good] = side.stock[good] - amount
    side.spent[good] = side.spent[good] + amount
  end
end

local function earn(side, good, amount)
  side.stock[good] = side.stock[good] + amount
  side.earned[good] = side.earned[good] + amount
end

local function worth(cost)
  local total = 0
  for _, good in ipairs(GOODS) do total = total + (cost[good] or 0) end
  return total
end

-- Counts what a colony trained and built, for whoever measures.
local function count_made(team, kind)
  local made = state.sides[team].made
  made[kind] = (made[kind] or 0) + 1
end

-- What the two charters and the upgrades of a colony multiply, such as "gathering", "health" or
-- the "powder" of its muskets.
local function bonus(team, what)
  local side = state.sides[team]
  local charter, province = CHARTERS[side.charter], CHARTERS[side.province]
  local share = (charter and charter[what] or 1) * (province and province[what] or 1)
  for kind in pairs(side.upgrades) do share = share * (UPGRADES[kind][what] or 1) end
  return share
end

-- What a unit costs this colony, and how long it takes. Gunners pay less for siege guns.
local function price_of(team, kind)
  local rule = UNITS[kind]
  local share = rule.siege and bonus(team, "guns") or 1
  if share == 1 then return rule.cost, rule.time end
  local cost = {}
  for good, amount in pairs(rule.cost) do cost[good] = floor(amount * share) end
  return cost, floor(rule.time * share)
end

-- A siege gun counts as two. An upgrade in the queue of a foundry is nobody.
local function heads(kind)
  return UNITS[kind] and (UNITS[kind].people or 1) or 0
end

-- How much room the people on a card need.
local function heads_of(card)
  local count = 0
  for _, kind in ipairs(card.units or {}) do count = count + heads(kind) end
  return count
end

local function full_health(team, kind)
  return UNITS[kind].health * (kind == "settler" and 1 or bonus(team, "health"))
end

local function most_people(team)
  return state.sides[team].charter and MOST_PEOPLE or LANDING_PEOPLE
end

-- People now, on their way or in training, and how many there is room for.
local function population(team)
  local people, room = 0, 0
  for _, unit in ipairs(state.units) do
    if unit.team == team then people = people + heads(unit.kind) end
  end
  for _, building in ipairs(state.buildings) do
    if building.team == team then
      for _, kind in ipairs(building.queue) do people = people + heads(kind) end
      if building.done then room = room + BUILDINGS[building.kind].houses end
    end
  end
  for _, arrival in ipairs(state.sides[team].arrivals) do
    if not arrival.instead then people = people + heads_of(CARDS[arrival.card]) end
  end
  return people, min(most_people(team), room)
end

local function town_of(team)
  for _, building in ipairs(state.buildings) do
    if building.team == team and building.kind == "town" then return building end
  end
end

-- `place` is where it happened, if a tap on the message should lead there.
local function say(text, place)
  state.message, state.message_until = text, state.tick + (place and 7 or 4) * SECOND
  state.message_place = place and { x = place.x, y = place.y } or nil
end

local function tell(team, text, place)
  if team == PLAYER then say(text, place) end
end

local function new_id()
  state.last_id = state.last_id + 1
  return state.last_id
end

local function add_unit(team, kind, x, y)
  x, y = cell_center(open_cell_near(x, y))
  local id = new_id()
  local unit = {
    id = id, team = team, kind = kind, x = x, y = y, health = full_health(team, kind),
    order = "idle", vx = 0, vy = 0, -- where it wants to go in this tick
    reload = 0, work = 0, post_x = x, post_y = y,
  }
  state.units[#state.units + 1] = unit
  thing_by_id[id] = unit
  Looks.add_unit_look(unit)
  animate(unit)
  return unit
end

-- `size` has columns and rows.
local function box_at(column, row, size)
  return { column = column, row = row, columns = size.columns, rows = size.rows }
end

-- Puts something with a box on the map.
local function add_box(thing, box)
  thing.id = new_id()
  thing.column, thing.row, thing.columns, thing.rows = box.column, box.row, box.columns, box.rows
  thing.x = (box.column - 1 + box.columns / 2) * CELL
  thing.y = (box.row - 1 + box.rows / 2) * CELL
  thing_by_id[thing.id] = thing
  set_ground(thing, SOLID)
  return thing
end

-- Land draws everything on the map but units and buildings.
local function add_node(kind, box, amount)
  local node = add_box({ kind = kind, amount = amount, full = amount, node = true }, box)
  state.nodes[#state.nodes + 1] = node
  return node
end

local function add_building(team, kind, column, row, done)
  local rule = BUILDINGS[kind]
  local building = add_box({
    team = team, kind = kind, done = done, work = 0, queue = {}, training = 0, reload = 0,
    health = done and rule.health or rule.health // 10,
  }, box_at(column, row, rule))
  state.buildings[#state.buildings + 1] = building
  Looks.add_building_look(building)
  Looks.show_building(building)
  if Land.ready then Land.build(building) end
  return building
end

local function distance_between(a, b)
  return sqrt((a.x - b.x) ^ 2 + (a.y - b.y) ^ 2)
end

-- The nearest point of a thing, from x, y. A unit is a point.
local function nearest_point(thing, x, y)
  if not thing.columns then return thing.x, thing.y end
  local half_w, half_h = thing.columns * CELL / 2, thing.rows * CELL / 2
  return max(thing.x - half_w, min(thing.x + half_w, x)), max(thing.y - half_h, min(thing.y + half_h, y))
end

local function reach_to(unit, thing)
  local x, y = nearest_point(thing, unit.x, unit.y)
  return sqrt((unit.x - x) ^ 2 + (unit.y - y) ^ 2), x, y
end

-- `measure` says how far it is, if not in a straight line.
local function nearest(list, x, y, accept, measure)
  local best, best_distance
  for _, thing in ipairs(list) do
    if accept(thing) then
      local distance = measure and measure(x, y, thing.x, thing.y) or (thing.x - x) ^ 2 + (thing.y - y) ^ 2
      if not best or distance < best_distance then best, best_distance = thing, distance end
    end
  end
  return best
end

local function is_damaged(building)
  if building.kind == "town" and state.tick >= Rules.SIEGE_TIME then return false end
  return building.done and building.health > 0 and building.health < BUILDINGS[building.kind].health
end

-- Repairs a finished building a little for one wood. False if there is none.
local function repair(building)
  local side, full = state.sides[building.team], BUILDINGS[building.kind].health
  if side.stock.wood < 1 then return false end
  pay(side, { wood = 1 })
  side.repaired = side.repaired + 1
  building.health = min(full, building.health + REPAIR.health)
  show_health(building, full)
  if building.health == full then
    Looks.hide_bar(building, "bar")
    tell(building.team, "The " .. BUILDINGS[building.kind].name .. " is as good as new.")
    emit("repaired")
  end
  return true
end

-- Does somebody build this building?
local function has_builder(building)
  for _, unit in ipairs(state.units) do
    if unit.order == "build" and unit.target == building.id then return true end
  end
  return false
end

local function add_points(team, points)
  local side = state.sides[team]
  side.points = side.points + points
end

-- A town center can lose no more than its health in TOWN_LASTS.full seconds, and what it has when
-- an attack begins no faster than in TOWN_LASTS.least. An attack is over after TOWN_LASTS.quiet
-- without a hit. No more than three seconds' worth is lost at once, and `strain` is how much of
-- these three is used up. `scratches` is the same for the part that soldiers can do.
local function spare_town(town, damage, soldier)
  local quiet = state.tick - (town.struck or -TOWN_LASTS.quiet)
  if quiet >= TOWN_LASTS.quiet then
    town.gives = min(BUILDINGS.town.health / TOWN_LASTS.full, town.health / TOWN_LASTS.least)
  end
  local most = town.gives * (state.tick < Rules.LAST_BATTLE and Rules.WALLS.most or Rules.WALLS.last)
  local strain = max(0, (town.strain or 0) - quiet * town.gives / SECOND)
  local scratches = max(0, (town.scratches or 0) - quiet * most / SECOND)
  damage = min(damage, 3 * town.gives - strain)
  if soldier then damage = min(damage, 3 * most - scratches) end
  town.strain, town.scratches, town.struck = strain + damage, scratches + (soldier and damage or 0), state.tick
  return damage
end

-- `sender` is a unit or a building with a gun. The colony remembers where the last attack
-- on its settlers and buildings came from, and how often there were some.
local function hurt(thing, damage, sender)
  if thing.health <= 0 or thing.covered then return end
  if thing.kind == "town" then
    damage = spare_town(thing, damage, not UNITS[sender.kind].siege)
    local side, by = state.sides[thing.team], sender.kind -- for whoever measures
    side.town_hit, side.town_damage[by] = state.tick, (side.town_damage[by] or 0) + damage
  end
  thing.health = max(0, thing.health - damage)
  local rule = thing.columns and BUILDINGS[thing.kind] or UNITS[thing.kind]
  show_health(thing, thing.columns and rule.health or full_health(thing.team, thing.kind))
  local side = state.sides[thing.team]
  local peaceful = thing.columns or thing.kind == "settler"
  if thing.columns then thing.struck = state.tick end
  if peaceful then
    side.struck_x, side.struck_y = sender.x, sender.y
    if not sender.columns then side.raider, side.raided = sender.id, state.tick end
  end
  -- The town center has an alarm of its own, which no other one holds back.
  if thing.kind == "town" and state.tick >= (side.next_town_alarm or 0) then
    side.next_town_alarm, side.next_alarm, side.alarms = state.tick + 10 * SECOND, state.tick + 10 * SECOND, side.alarms + 1
    tell(thing.team, "Your TOWN CENTER is under attack! If it falls, you lose. Tap here to look.", thing)
    emit("town alarm")
  elseif peaceful and state.tick >= side.next_alarm then
    side.next_alarm, side.alarms = state.tick + 10 * SECOND, side.alarms + 1
    tell(thing.team, "Your colony is under attack! Tap here to look.", thing)
  end
  if thing.health == 0 then
    state.anyone_died = true
    if thing.columns then side.buildings_lost = side.buildings_lost + 1 end
    for team = PLAYER, RIVAL do add_points(team, floor(worth(rule.cost or {}) * FIGHT_POINTS)) end
    emit(thing.columns and "destroy" or "kill")
  elseif not thing.columns and not thing.foe and thing.kind ~= "settler" and thing.order ~= "retreat"
    and not rule.siege
    and not sender.columns then
    thing.foe = sender.id
  end
end

-- Once a second in the siege, but not on top of an attack.
local function wear_towns()
  if state.tick < Rules.SIEGE_TIME or state.tick % SECOND ~= 0 then return end
  local full, wears = BUILDINGS.town.health, Rules.TOWN_WEARS
  local rest = full * wears.rest
  for _, town in ipairs({ town_of(PLAYER), town_of(RIVAL) }) do
    if state.tick - (town.struck or 0) > SECOND and town.health > rest then
      town.health = max(rest, town.health - full / wears.seconds)
      show_health(town, full)
    end
  end
end

local function bury_the_dead()
  if not state.anyone_died then return end
  state.anyone_died = false
  for _, list in ipairs({ "units", "buildings" }) do
    local alive = {}
    for _, thing in ipairs(state[list]) do
      if thing.health > 0 then
        alive[#alive + 1] = thing
      else
        if thing.columns then
          Looks.leave_ruin(thing)
          Land.unbuild(thing)
        else
          Looks.leave_body(thing)
        end
        thing_by_id[thing.id] = nil
        forget_look(thing.id)
        if thing.columns then set_ground(thing, OPEN) end
      end
    end
    state[list] = alive
  end
end

local function remove_node(node)
  thing_by_id[node.id] = nil
  Land.used_up(node)
  set_ground(node, OPEN)
  for _, list in ipairs({ state.nodes, state.rocks }) do
    for i, other in ipairs(list) do
      if other == node then table.remove(list, i) break end
    end
  end
end

return {
  price_of = price_of, heads = heads, heads_of = heads_of, can_pay = can_pay, pay = pay, earn = earn, worth = worth, bonus = bonus,
  most_people = most_people, population = population, town_of = town_of, say = say, tell = tell,
  add_unit = add_unit, box_at = box_at, add_box = add_box, add_node = add_node,
  add_building = add_building, distance_between = distance_between, reach_to = reach_to, nearest = nearest,
  has_builder = has_builder, is_damaged = is_damaged, repair = repair, add_points = add_points, count_made = count_made, hurt = hurt, bury_the_dead = bury_the_dead, wear_towns = wear_towns, remove_node = remove_node,
}
