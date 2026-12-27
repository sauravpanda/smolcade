-- What a colony has: goods, people and buildings.

local Rules = require("rules")
local Map = require("map")
local Looks = require("looks")
local cos, floor, max, min, sin, sqrt = math.cos, math.floor, math.max, math.min, math.sin, math.sqrt
local BUILDINGS, CARDS, CHARTERS, FIGHT_POINTS, GOODS, LANDING_PEOPLE =
  Rules.BUILDINGS, Rules.CARDS, Rules.CHARTERS, Rules.FIGHT_POINTS, Rules.GOODS, Rules.LANDING_PEOPLE
local MOST_PEOPLE, PLAYER, RIVAL, SECOND, TEAM_NAMES, UNITS =
  Rules.MOST_PEOPLE, Rules.PLAYER, Rules.RIVAL, Rules.SECOND, Rules.TEAM_NAMES, Rules.UNITS
local CELL, OPEN, SOLID, TOP, cell_center, open_cell_near =
  Map.CELL, Map.OPEN, Map.SOLID, Map.TOP, Map.cell_center, Map.open_cell_near
local set_ground, thing_by_id = Map.set_ground, Map.thing_by_id
local BODY, FEET, PATCHES, PICTURES, animate, forget_look =
  Looks.BODY, Looks.FEET, Looks.PATCHES, Looks.PICTURES, Looks.animate, Looks.forget_look
local looks, poses, show_health, show_smoke = Looks.looks, Looks.poses, Looks.show_health, Looks.show_smoke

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

-- What the charter multiplies: "gathering" or "health".
local function bonus(team, what)
  local charter = CHARTERS[state.sides[team].charter]
  return charter and charter[what] or 1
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
    if unit.team == team then people = people + 1 end
  end
  for _, building in ipairs(state.buildings) do
    if building.team == team then
      people = people + #building.queue
      if building.done then room = room + BUILDINGS[building.kind].houses end
    end
  end
  for _, arrival in ipairs(state.sides[team].arrivals) do
    people = people + #(CARDS[arrival.card].units or {})
  end
  return people, min(most_people(team), room)
end

local function town_of(team)
  for _, building in ipairs(state.buildings) do
    if building.team == team and building.kind == "town" then return building end
  end
end

local function say(text)
  state.message, state.message_until = text, state.tick + 4 * SECOND
end

local function tell(team, text)
  if team == PLAYER then say(text) end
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
  looks[id] = {
    body = create("e" .. id, {
      x = x - BODY / 2, y = y - FEET, w = BODY, h = BODY, sprite = kind .. "_" .. TEAM_NAMES[team], layer = y,
    }),
  }
  -- Turned to the other colony at first.
  poses[id] = { direction = x < screen.w / 2 and 0 or 2, walked = 0, moved = -100, turn_at = 0 }
  animate(unit)
  return unit
end

local function box_at(column, row, size)
  return { column = column, row = row, columns = size, rows = size }
end

-- Puts something with a box on the map.
local function add_box(thing, box)
  thing.id = new_id()
  thing.column, thing.row, thing.columns, thing.rows = box.column, box.row, box.columns, box.rows
  thing.x = (box.column - 1 + box.columns / 2) * CELL
  thing.y = TOP + (box.row - 1 + box.rows / 2) * CELL
  thing_by_id[thing.id] = thing
  set_ground(thing, SOLID)
  return thing
end

-- `left` and `up` are how far the picture reaches over the thing's place.
local function draw_box(thing, sprite, left, up, w, h)
  return create("c" .. thing.id, {
    x = (thing.column - 1) * CELL - left, y = TOP + (thing.row - 1) * CELL - up, w = w, h = h,
    sprite = sprite, layer = thing.y,
  })
end

local function add_node(kind, box, amount)
  local node = add_box({ kind = kind, amount = amount, full = amount, node = true }, box)
  state.nodes[#state.nodes + 1] = node
  local body
  if kind == "wood" then
    body = draw_box(node, "trees", 6, 12, 32, 32)
    body.frame = (node.column * 3 + node.row) % 4
  else
    body = draw_box(node, kind == "food" and "berries" or "gold", 4, 6, 28, 26)
  end
  looks[node.id] = { body = body }
  return node
end

local function add_building(team, kind, column, row, done)
  local rule = BUILDINGS[kind]
  local building = add_box({
    team = team, kind = kind, done = done, work = 0, queue = {}, training = 0, reload = 0,
    health = done and rule.health or rule.health // 10,
  }, box_at(column, row, rule.size))
  state.buildings[#state.buildings + 1] = building
  local picture = PICTURES[kind]
  looks[building.id] = {
    body = draw_box(building, kind .. "_" .. TEAM_NAMES[team], picture.left, picture.up, picture.w, picture.h),
    yard = create("b" .. building.id, {
      x = building.x - 40, y = building.y - 36, w = 80, h = 80,
      sprite = "dirt", frame = rule.size - 2, layer = PATCHES + 1,
    }),
  }
  if done and kind ~= "town" then looks[building.id].body.frame = 2 end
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

local function nearest(list, x, y, accept)
  local best, best_distance
  for _, thing in ipairs(list) do
    if accept(thing) then
      local distance = (thing.x - x) ^ 2 + (thing.y - y) ^ 2
      if not best or distance < best_distance then best, best_distance = thing, distance end
    end
  end
  return best
end

local function add_points(team, points)
  local side = state.sides[team]
  side.points = side.points + points
end

-- `sender` is a unit or a town center.
local function hurt(thing, damage, sender)
  if thing.health <= 0 or thing.covered then return end
  thing.health = max(0, thing.health - damage)
  local rule = thing.columns and BUILDINGS[thing.kind] or UNITS[thing.kind]
  show_health(thing, thing.columns and rule.health or full_health(thing.team, thing.kind))
  local side = state.sides[thing.team]
  if (thing.columns or thing.kind == "settler") and state.tick >= side.next_alarm then
    side.next_alarm = state.tick + 10 * SECOND
    tell(thing.team, "Your colony is under attack!")
  end
  if thing.health == 0 then
    state.anyone_died = true
    for team = PLAYER, RIVAL do add_points(team, floor(worth(rule.cost or {}) * FIGHT_POINTS)) end
    emit(thing.columns and "destroy" or "kill")
  elseif not thing.columns and not thing.foe and thing.kind ~= "settler" and thing.order ~= "retreat"
    and not sender.columns then
    thing.foe = sender.id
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
          for i = 1, thing.columns * 4 do
            local k = i * 2.4
            show_smoke(thing.x + cos(k) * thing.columns * i, thing.y + sin(k) * thing.columns * i, 70 + i * 4)
          end
        else
          show_smoke(thing.x, thing.y - 7, 30)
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
  forget_look(node.id)
  set_ground(node, OPEN)
  for i, other in ipairs(state.nodes) do
    if other == node then table.remove(state.nodes, i) break end
  end
end

return {
  can_pay = can_pay, pay = pay, earn = earn, worth = worth, bonus = bonus,
  most_people = most_people, population = population, town_of = town_of, say = say, tell = tell,
  add_unit = add_unit, box_at = box_at, add_box = add_box, draw_box = draw_box, add_node = add_node,
  add_building = add_building, distance_between = distance_between, reach_to = reach_to, nearest = nearest,
  add_points = add_points, hurt = hurt, bury_the_dead = bury_the_dead, remove_node = remove_node,
}
