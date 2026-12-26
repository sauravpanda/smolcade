-- Smolony: a small real-time strategy game. One screen, two colonies.
--
-- Sections, in order: RULES (all numbers), MAP, PATHS, LOOKS, COLONIES (stock and
-- population), THINGS, ORDERS, MOVEMENT, WORK AND FIGHTING, SHIPMENTS, RIVAL (the
-- computer opponent), SCREEN (taps and buttons), and the match itself.
--
-- What changes during play is in `state`. Local tables only cache what follows from
-- it. Things refer to each other by id, because `state` cannot hold loops.
-- Both colonies use the same functions to spend, train, build and take shipments.

local floor, sqrt, abs, min, max, random = math.floor, math.sqrt, math.abs, math.min, math.max, math.random

----------------------------------------------------------------------- RULES
-- Times are in ticks, 60 per second. Speeds are in pixels per tick.

local PLAYER, RIVAL = 1, 2
local SECOND = 60
local GOODS = { "food", "wood", "gold" }
local START = { food = 200, wood = 150, gold = 50 }
local START_SETTLERS = 5
local MOST_PEOPLE = 30          -- however many houses there are

-- `strong` multiplies the damage against a kind of unit, or against any building.
local UNITS = {
  settler = {
    name = "settler", letter = "S", cost = { food = 50 }, time = 16 * SECOND,
    health = 60, speed = 0.6, damage = 4, reload = 90, range = 11, sight = 0, strong = {},
  },
  musketeer = {
    name = "musketeer", letter = "M", cost = { food = 50, gold = 30 }, time = 20 * SECOND,
    health = 100, speed = 0.6, damage = 12, reload = 90, range = 62, sight = 90,
    strong = { pikeman = 2, building = 0.8 },
  },
  pikeman = {
    name = "pikeman", letter = "P", cost = { food = 45, wood = 30 }, time = 18 * SECOND,
    health = 120, speed = 0.65, damage = 12, reload = 60, range = 13, sight = 80,
    strong = { cavalry = 2.5, building = 1.6 },
  },
  cavalry = {
    name = "cavalry", letter = "C", cost = { food = 70, gold = 50 }, time = 26 * SECOND,
    health = 170, speed = 1.1, damage = 16, reload = 60, range = 13, sight = 90,
    strong = { musketeer = 1.8, settler = 1.5, building = 0.8 },
  },
}
local UNIT_ORDER = { "settler", "musketeer", "pikeman", "cavalry" }
local SOLDIERS = { "musketeer", "pikeman", "cavalry" }

-- `houses` is how many people a building makes room for. `size` is in cells.
local BUILDINGS = {
  town = { name = "town center", label = "TOWN", size = 4, health = 6500, houses = 10, trains = { "settler" } },
  house = { name = "house", label = "HOUSE", size = 2, health = 600, houses = 5, cost = { wood = 60 }, time = 15 * SECOND, trains = {} },
  barracks = { name = "barracks", label = "BARR", size = 3, health = 1400, houses = 0, cost = { wood = 120 }, time = 25 * SECOND, trains = SOLDIERS },
}
local LONGEST_QUEUE = 5
-- From SIEGE_TIME on, buildings take more damage every minute, so no match lasts for ever.
local SIEGE_TIME, SIEGE_GROWTH = 10 * 60 * SECOND, 1
local GUN = { range = 105, damage = 20, reload = 45 } -- the town center shoots

-- `pace` is how long a settler takes for one piece.
local NODES = {
  food = { name = "berries", color = "#a64ca6", pace = 110, amount = 700 },
  wood = { name = "trees", color = "#1f5130", pace = 110, amount = 700 },
  gold = { name = "gold", color = "#f2c230", pace = 130, amount = 700 },
}
local FAR_FROM_TOWN = 2         -- resources away from the towns hold this many times more
local FORAGE_EVERY = 2 * SECOND -- each town center finds one food this often, so nobody is stuck for ever

-- Experience: one point for each piece gathered, plus this share of the cost of
-- what a colony builds or destroys, both in points per piece.
local BUILD_POINTS, FIGHT_POINTS = 1, 2
local FIRST_SHIPMENT, NEXT_SHIPMENT = 500, 250  -- points for the first, and more for each next one
local SHIP_TIME = 8 * SECOND
local CARDS = {
  { name = "300 FOOD", goods = { food = 300 } },
  { name = "300 WOOD", goods = { wood = 300 } },
  { name = "250 GOLD", goods = { gold = 250 } },
  { name = "3 SETTLERS", units = { "settler", "settler", "settler" }, last = 4 },
  { name = "3 MUSKETEERS", units = { "musketeer", "musketeer", "musketeer" } },
  { name = "3 PIKEMEN", units = { "pikeman", "pikeman", "pikeman" } },
  { name = "2 CAVALRY", units = { "cavalry", "cavalry" } },
  { name = "500 FOOD, 200 GOLD", goods = { food = 500, gold = 200 }, first = 4 },
  { name = "5 PIKEMEN", units = { "pikeman", "pikeman", "pikeman", "pikeman", "pikeman" }, first = 4 },
  { name = "4 CAVALRY", units = { "cavalry", "cavalry", "cavalry", "cavalry" }, first = 5 },
}

local TEAM_COLORS = { "#2f7de0", "#d9402b" }
local DARK_COLORS = { "#1b4a8a", "#8a2415" }

------------------------------------------------------------------------- MAP
-- The map is a grid of cells with a solid border. A cell is one number, so that
-- its neighbours are cell - 1, cell + 1, cell - STRIDE and cell + STRIDE.

local CELL, COLS, ROWS, TOP = 10, 64, 29, 16
local STRIDE = COLS + 2
local CELLS = STRIDE * (ROWS + 2)
local OPEN, SOLID = 1000000, 2000000
local LEFT_EDGE, RIGHT_EDGE = 4, COLS * CELL - 4
local TOP_EDGE, BOTTOM_EDGE = TOP + 4, TOP + ROWS * CELL - 4

local ground = {}        -- OPEN or SOLID for each cell
local map_version = 0    -- goes up when `ground` changes, so that old paths are redone

local function cell_of(column, row) return row * STRIDE + column + 1 end

local function cell_at(x, y)
  return ((y - TOP) // CELL + 1) * STRIDE + x // CELL + 2
end

local function cell_center(cell)
  cell = cell - 1
  return (cell % STRIDE - 1) * CELL + CELL / 2, TOP + (cell // STRIDE - 1) * CELL + CELL / 2
end

local function clear_ground()
  for cell = 1, CELLS do
    local column, row = (cell - 1) % STRIDE, (cell - 1) // STRIDE
    local inside = column >= 1 and column <= COLS and row >= 1 and row <= ROWS
    ground[cell] = inside and OPEN or SOLID
  end
  map_version = map_version + 1
end

-- `box` has column, row, columns, rows.
local function set_ground(box, value)
  for row = box.row, box.row + box.rows - 1 do
    for column = box.column, box.column + box.columns - 1 do
      ground[cell_of(column, row)] = value
    end
  end
  map_version = map_version + 1
end

-- Is the box, and `margin` cells around it, open? The map's edge does not count as margin.
local function box_is_open(box, margin)
  if box.column < 1 or box.row < 1 or box.column + box.columns - 1 > COLS
    or box.row + box.rows - 1 > ROWS then return false end
  for row = max(1, box.row - margin), min(ROWS, box.row + box.rows - 1 + margin) do
    for column = max(1, box.column - margin), min(COLS, box.column + box.columns - 1 + margin) do
      if ground[cell_of(column, row)] ~= OPEN then return false end
    end
  end
  return true
end

-- The open cells that touch a box.
local function cells_around(box)
  local cells = {}
  for row = box.row - 1, box.row + box.rows do
    for column = box.column - 1, box.column + box.columns do
      local cell = cell_of(column, row)
      if ground[cell] == OPEN then cells[#cells + 1] = cell end
    end
  end
  return cells
end

-- The open cell nearest to a position.
local function open_cell_near(x, y)
  x, y = max(LEFT_EDGE, min(RIGHT_EDGE, x)), max(TOP_EDGE, min(BOTTOM_EDGE, y))
  local cell = floor(cell_at(x, y))
  if ground[cell] == OPEN then return cell end
  local best, best_distance
  for reach = 1, 8 do
    for dy = -reach, reach do
      for dx = -reach, reach do
        local other = cell + dy * STRIDE + dx
        if max(abs(dx), abs(dy)) == reach and ground[other] == OPEN then
          local cx, cy = cell_center(other)
          local distance = (cx - x) ^ 2 + (cy - y) ^ 2
          if not best or distance < best_distance then best, best_distance = other, distance end
        end
      end
    end
    if best then return best end
  end
  return cell
end

----------------------------------------------------------------------- PATHS
-- A field holds the number of steps to a goal from every cell, so any number of
-- units can share it. Each unit walks to the neighbouring cell with the fewest.

local FIELDS_KEPT = 48
local FLOODS_PER_TICK = 1

local fields = {}        -- in no special order: { goal, version, used, steps }
local field_by_goal = {}
local floods_left = 0
local queue = {}

local function flood(cells, steps)
  table.move(ground, 1, CELLS, 1, steps)
  local last = #cells
  for i = 1, last do
    queue[i] = cells[i]
    steps[cells[i]] = 0
  end
  local first = 1
  while first <= last do
    local cell = queue[first]
    first = first + 1
    local count = steps[cell] + 1
    local other = cell - 1
    if steps[other] == OPEN then steps[other] = count; last = last + 1; queue[last] = other end
    other = cell + 1
    if steps[other] == OPEN then steps[other] = count; last = last + 1; queue[last] = other end
    other = cell - STRIDE
    if steps[other] == OPEN then steps[other] = count; last = last + 1; queue[last] = other end
    other = cell + STRIDE
    if steps[other] == OPEN then steps[other] = count; last = last + 1; queue[last] = other end
  end
  return steps
end

local thing_by_id = {}

-- A goal is a cell, or the negative id of a building or resource to stand next to.
-- Returns nil if there was no time for it in this tick.
local function field_to(goal)
  local field = field_by_goal[goal]
  if field and (field.version == map_version or floods_left == 0) then
    field.used = state.tick
    return field.steps
  end
  if floods_left == 0 then return nil end
  floods_left = floods_left - 1
  if not field then
    if #fields < FIELDS_KEPT then
      field = { steps = {} }
      fields[#fields + 1] = field
    else
      field = fields[1]
      for i = 2, #fields do
        if fields[i].used < field.used then field = fields[i] end
      end
      field_by_goal[field.goal] = nil
    end
    field.goal = goal
    field_by_goal[goal] = field
  end
  field.version, field.used = map_version, state.tick
  flood(goal > 0 and { goal } or cells_around(thing_by_id[-goal]), field.steps)
  return field.steps
end

local SIGHT_LINE = 160   -- longer straight lines are not looked for
local HALF = 3.5         -- half the width of a unit, for walls

-- Can a unit walk straight from one position to near another?
local function clear_line(x, y, to_x, to_y)
  local dx, dy = to_x - x, to_y - y
  local distance = sqrt(dx * dx + dy * dy)
  if distance > SIGHT_LINE then return false end
  if distance < 8 then return true end
  local sx, sy = dx / distance * 5, dy / distance * 5
  local ox, oy = -sy * 0.7, sx * 0.7
  for _ = 1, (distance - 7) // 5 do
    x, y = x + sx, y + sy
    if ground[cell_at(x + ox, y + oy)] ~= OPEN or ground[cell_at(x - ox, y - oy)] ~= OPEN then
      return false
    end
  end
  return true
end

----------------------------------------------------------------------- LOOKS
-- Entities are only pictures here. Their first letter sets what covers what.

local looks = {}         -- entities of each thing, by id

local function show_unit(unit)
  local look, x, y = looks[unit.id], unit.x, unit.y
  local body, letter = look.body, look.letter
  body.x, body.y, letter.x, letter.y = x - 4, y - 4, x - 4, y - 4
  if look.bar then look.bar.x, look.bar.y = x - 4, y + 4.5 end
  if look.ring then look.ring.x, look.ring.y = x - 6, y - 6 end
end

-- A bar below a thing, `share` full.
local function show_bar(thing, slot, share, color, below)
  local look = looks[thing.id]
  local width = thing.columns and thing.columns * CELL - 4 or 8
  if not look[slot] then
    look[slot] = create("f" .. slot .. thing.id, {
      x = thing.x - width / 2, y = thing.y + (thing.columns and thing.rows * CELL / 2 - below or 4.5),
      w = width, h = thing.columns and 3 or 2,
    })
  end
  look[slot].w, look[slot].color = max(0, width * share), color
end

local function hide_bar(thing, slot)
  local look = looks[thing.id]
  if look[slot] then remove(look[slot]); look[slot] = nil end
end

local function show_health(thing, full)
  local share = thing.health / full
  show_bar(thing, "bar", share, share > 0.5 and "#8be04e" or share > 0.25 and "#f2c230" or "#ff5a3c", 5)
end

local function forget_look(id)
  for _, entity in pairs(looks[id]) do remove(entity) end
  looks[id] = nil
end

local function show_shot(from, to)
  local id = state.last_shot + 1
  state.last_shot = id
  local dx, dy = to.x - from.x, to.y - from.y
  local ticks = 6
  create("g" .. id, {
    x = from.x - 1, y = from.y - 1, w = 2.5, h = 2.5, color = "#fff6c9", vx = dx / ticks, vy = dy / ticks,
  })
  state.shots[#state.shots + 1] = { id = id, stop = state.tick + ticks }
end

local function clear_old_shots(all)
  local kept = {}
  for _, shot in ipairs(state.shots) do
    if all or state.tick >= shot.stop then remove(entities["g" .. shot.id]) else kept[#kept + 1] = shot end
  end
  state.shots = kept
end

-------------------------------------------------------------------- COLONIES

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
  return people, min(MOST_PEOPLE, room)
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

---------------------------------------------------------------------- THINGS

local function new_id()
  state.last_id = state.last_id + 1
  return state.last_id
end

local function add_unit(team, kind, x, y)
  x, y = cell_center(open_cell_near(x, y))
  local id = new_id()
  local unit = {
    id = id, team = team, kind = kind, x = x, y = y, health = UNITS[kind].health,
    order = "idle", vx = 0, vy = 0, -- where it wants to go in this tick
    reload = 0, work = 0, post_x = x, post_y = y,
  }
  state.units[#state.units + 1] = unit
  thing_by_id[id] = unit
  looks[id] = {
    body = create("e" .. id, { x = x - 4, y = y - 4, w = 8, h = 8, color = TEAM_COLORS[team] }),
    letter = create("t" .. id, { x = x - 4, y = y - 4, w = 8, h = 8, text = UNITS[kind].letter }),
  }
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

local function draw_box(thing, layer, color, inset)
  return create(layer .. thing.id, {
    x = (thing.column - 1) * CELL + inset, y = TOP + (thing.row - 1) * CELL + inset,
    w = thing.columns * CELL - 2 * inset, h = thing.rows * CELL - 2 * inset, color = color,
  })
end

local function add_node(kind, box, amount)
  local node = add_box({ kind = kind, amount = amount, full = amount, node = true }, box)
  state.nodes[#state.nodes + 1] = node
  looks[node.id] = { body = draw_box(node, "b", NODES[kind].color, 1) }
  return node
end

local function add_building(team, kind, column, row, done)
  local rule = BUILDINGS[kind]
  local building = add_box({
    team = team, kind = kind, done = done, work = 0, queue = {}, training = 0, reload = 0,
    health = done and rule.health or rule.health // 10,
  }, box_at(column, row, rule.size))
  state.buildings[#state.buildings + 1] = building
  looks[building.id] = {
    body = draw_box(building, "c", done and TEAM_COLORS[team] or DARK_COLORS[team], 1),
    letter = create("s" .. building.id, {
      x = building.x - rule.size * CELL / 2 + 2, y = building.y - 5, w = rule.size * CELL - 4, h = 10, text = rule.label,
    }),
  }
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
  if thing.health <= 0 then return end
  thing.health = max(0, thing.health - damage)
  local rule = thing.columns and BUILDINGS[thing.kind] or UNITS[thing.kind]
  show_health(thing, rule.health)
  local side = state.sides[thing.team]
  if (thing.columns or thing.kind == "settler") and state.tick >= side.next_alarm then
    side.next_alarm = state.tick + 10 * SECOND
    tell(thing.team, "Your colony is under attack!")
  end
  if thing.health == 0 then
    state.anyone_died = true
    add_points(sender.team, floor(worth(rule.cost or {}) * FIGHT_POINTS))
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

---------------------------------------------------------------------- ORDERS

-- Cells for `count` units around a cell, nearest first, all connected to it.
local function places_around(cell, count)
  local places, seen = { cell }, { [cell] = true }
  local i = 1
  while i <= #places and #places < count do
    for _, step in ipairs({ -1, 1, -STRIDE, STRIDE }) do
      local other = places[i] + step
      if not seen[other] and ground[other] == OPEN and #places < count then
        seen[other] = true
        places[#places + 1] = other
      end
    end
    i = i + 1
  end
  return places
end

-- A group walks as fast as its slowest unit, so that it arrives together.
local function slowest(units)
  local pace = 100
  for _, unit in ipairs(units) do pace = min(pace, UNITS[unit.kind].speed) end
  return pace
end

-- Sends units to a position. They share one path and each gets its own place there.
local function send(units, order, x, y)
  local goal, pace = open_cell_near(x, y), slowest(units)
  local waiting = {}
  for i, unit in ipairs(units) do waiting[i] = unit end
  for _, place in ipairs(places_around(goal, #units)) do
    local px, py = cell_center(place)
    local best, best_distance = 1, math.huge
    for i, unit in ipairs(waiting) do
      local distance = (unit.x - px) ^ 2 + (unit.y - py) ^ 2
      if distance < best_distance then best, best_distance = i, distance end
    end
    local unit = table.remove(waiting, best)
    if not unit then return end
    unit.order, unit.goal, unit.place = order, goal, place
    unit.to_x, unit.to_y = px, py
    unit.nearest, unit.patience = 100000, 0
    unit.target, unit.foe, unit.pace = nil, nil, pace
  end
end

-- `order` is "gather", "build" or "attack".
local function give(units, order, target)
  local pace = slowest(units)
  for _, unit in ipairs(units) do
    unit.order, unit.target, unit.foe, unit.pace = order, target.id, nil, pace
    if order == "gather" then unit.job = target.kind end
  end
end

-- Everyone can be told to go somewhere. Soldiers fight what they meet on the way.
local function go_to(units, x, y)
  local settlers, soldiers = {}, {}
  for _, unit in ipairs(units) do
    local list = unit.kind == "settler" and settlers or soldiers
    list[#list + 1] = unit
  end
  send(settlers, "move", x, y)
  send(soldiers, "march", x, y)
end

local function retreat(units)
  if #units == 0 then return end
  local town = town_of(units[1].team)
  if town then send(units, "retreat", town.x + (town.x < screen.w / 2 and 40 or -40), town.y) end
end

-------------------------------------------------------------------- MOVEMENT

local SPACE = 9          -- units closer than this push each other apart
local LOOK_EVERY = 8     -- ticks between looks for a straight way

-- Points a unit towards x, y by way of `goal`. False if there is no way.
local function head_for(unit, goal, x, y, speed)
  if ground[floor(cell_at(unit.x, unit.y))] ~= OPEN then return true end -- move_units lets it out
  local dx, dy = x - unit.x, y - unit.y
  if unit.looked_for ~= goal or (state.tick + unit.id) % LOOK_EVERY == 0 then
    unit.looked_for = goal
    unit.straight = clear_line(unit.x, unit.y, x, y)
  end
  if not unit.straight then
    local steps = field_to(goal) or field_to(unit.path or goal)
    if steps then
      if field_by_goal[goal] then unit.path = goal end
      local cell = floor(cell_at(unit.x, unit.y))
      local left, right, up, down = steps[cell - 1], steps[cell + 1], steps[cell - STRIDE], steps[cell + STRIDE]
      local best, to = steps[cell], cell
      if best > 0 then
        if left < best then best, to = left, cell - 1 end
        if right < best then best, to = right, cell + 1 end
        if up < best then best, to = up, cell - STRIDE end
        if down < best then best, to = down, cell + STRIDE end
        -- Diagonals only where both sides are open, so that corners do not catch.
        if up < OPEN then
          if left < OPEN and steps[cell - STRIDE - 1] < best then best, to = steps[cell - STRIDE - 1], cell - STRIDE - 1 end
          if right < OPEN and steps[cell - STRIDE + 1] < best then best, to = steps[cell - STRIDE + 1], cell - STRIDE + 1 end
        end
        if down < OPEN then
          if left < OPEN and steps[cell + STRIDE - 1] < best then best, to = steps[cell + STRIDE - 1], cell + STRIDE - 1 end
          if right < OPEN and steps[cell + STRIDE + 1] < best then best, to = steps[cell + STRIDE + 1], cell + STRIDE + 1 end
        end
        if best >= OPEN then return false end
        local cx, cy = cell_center(to)
        dx, dy = cx - unit.x, cy - unit.y
      end
    end
  end
  local distance = sqrt(dx * dx + dy * dy)
  if distance > 0 then
    speed = min(speed, distance)
    unit.vx, unit.vy = dx / distance * speed, dy / distance * speed
  end
  return true
end

-- One tick of walking to `to_x`, `to_y`. True once the unit is there.
local function walk_to_place(unit, speed)
  local dx, dy = unit.to_x - unit.x, unit.to_y - unit.y
  local distance = sqrt(dx * dx + dy * dy)
  if distance < 1 then return true end
  -- In a crowd its place may be out of reach. Close by is good enough then.
  if distance < unit.nearest - 2 then
    unit.nearest, unit.patience = distance, 0
  else
    unit.patience = unit.patience + 1
    if unit.patience > (distance < 60 and 90 or 900) then return true end
  end
  if distance < 60 then unit.goal = unit.place end
  return not head_for(unit, unit.goal, unit.to_x, unit.to_y, speed)
end

local crowd, crowd_cells, next_in_cell = {}, {}, {}
for cell = 1, CELLS do crowd[cell] = 0 end

-- Which units stand in which cell, as linked lists of positions in state.units.
local function find_crowds(units)
  for i = 1, #crowd_cells do crowd[crowd_cells[i]] = 0; crowd_cells[i] = nil end
  for i = 1, #units do
    local unit = units[i]
    local cell = floor(cell_at(unit.x, unit.y))
    next_in_cell[i] = crowd[cell]
    crowd[cell] = i
    crowd_cells[#crowd_cells + 1] = cell
  end
end

local AROUND = {
  -STRIDE - 1, -STRIDE, -STRIDE + 1, -1, 0, 1, STRIDE - 1, STRIDE, STRIDE + 1,
}

local function fits(x, y)
  local left, right = (x - HALF) // CELL + 2, (x + HALF) // CELL + 2
  local up, down = ((y - HALF - TOP) // CELL + 1) * STRIDE, ((y + HALF - TOP) // CELL + 1) * STRIDE
  return ground[up + left] == OPEN and ground[up + right] == OPEN
    and ground[down + left] == OPEN and ground[down + right] == OPEN
end

local function move_units(units)
  find_crowds(units)
  for i = 1, #units do
    local unit = units[i]
    local x, y, vx, vy = unit.x, unit.y, unit.vx, unit.vy
    local walking = vx ~= 0 or vy ~= 0
    local cell = floor(cell_at(x, y))
    local push_x, push_y = 0, 0
    for k = 1, 9 do
      local j = crowd[cell + AROUND[k]]
      while j ~= 0 do
        if j ~= i then
          local other = units[j]
          local dx, dy = x - other.x, y - other.y
          local distance = dx * dx + dy * dy
          if distance < SPACE * SPACE then
            distance = sqrt(distance)
            if distance < 0.01 then dx, dy, distance = i < j and 1 or -1, 0.5, 1 end
            local push = (SPACE - distance) / SPACE / distance
            push_x, push_y = push_x + dx * push, push_y + dy * push
            -- Those who walk also step to their right, so they pass each other.
            if walking then push_x, push_y = push_x - dy * push * 0.5, push_y + dx * push * 0.5 end
          end
        end
        j = next_in_cell[j]
      end
    end
    if push_x ~= 0 or push_y ~= 0 then
      -- Weaker than a step, so a crowd slows a unit but never holds it.
      local limit = walking and sqrt(vx * vx + vy * vy) * 0.85 or 0.4
      local push = sqrt(push_x * push_x + push_y * push_y)
      local scale = min(limit, push) / push
      if walking or push > 0.12 then vx, vy = vx + push_x * scale, vy + push_y * scale end
    end
    local inside = not fits(x, y)
    if inside then -- a building went up here, over all or part of the unit: let it out
      local out_x, out_y = cell_center(open_cell_near(x, y))
      vx, vy = max(-1, min(1, out_x - x)), max(-1, min(1, out_y - y))
    end
    if vx ~= 0 or vy ~= 0 then
      if inside then
        x, y = x + vx, y + vy
      else
        local free_x, free_y = fits(x + vx, y), fits(x, y + vy)
        -- Slide along a wall at full speed.
        if not free_x and free_y and abs(vy) > 0.02 then
          local slide = vy > 0 and abs(vx) or -abs(vx)
          if fits(x, y + vy + slide) then vy = vy + slide end
        elseif not free_y and free_x and abs(vx) > 0.02 then
          local slide = vx > 0 and abs(vy) or -abs(vy)
          if fits(x + vx + slide, y) then vx = vx + slide end
        end
        if free_x then x = x + vx end
        if fits(x, y + vy) then y = y + vy end
      end
      x, y = max(LEFT_EDGE, min(RIGHT_EDGE, x)), max(TOP_EDGE, min(BOTTOM_EDGE, y))
      if x ~= unit.x or y ~= unit.y then
        unit.x, unit.y = x, y
        show_unit(unit)
      end
    end
  end
end

---------------------------------------------------------- WORK AND FIGHTING

-- Walks a unit until it is within `reach` of a thing. True once it is.
local function approach(unit, thing, reach, speed)
  local distance, x, y = reach_to(unit, thing)
  if distance <= reach then return true end
  local goal = thing.columns and -thing.id or open_cell_near(x, y)
  if not head_for(unit, goal, x, y, speed) then unit.order, unit.foe = "idle", nil end
  return false
end

local function next_node(unit, kind)
  return nearest(state.nodes, unit.x, unit.y, function(node) return node.kind == kind end)
end

local function gather(unit)
  local node = thing_by_id[unit.target]
  if not node then
    node = next_node(unit, unit.job)
    if not node then unit.order = "idle" return end
    unit.target = node.id
  end
  if not approach(unit, node, 13, UNITS.settler.speed) then return end
  unit.work = unit.work + 1
  if unit.work < NODES[node.kind].pace then return end
  unit.work = 0
  node.amount = node.amount - 1
  earn(state.sides[unit.team], node.kind, 1)
  add_points(unit.team, 1)
  if node.amount == 0 then
    remove_node(node)
    emit("used up")
  elseif node.amount % 20 == 0 then
    -- What is left shows as how much of its place it fills.
    local body, share = looks[node.id].body, 0.45 + 0.55 * node.amount / node.full
    body.w, body.h = (node.columns * CELL - 2) * share, (node.rows * CELL - 2) * share
    body.x, body.y = node.x - body.w / 2, node.y - body.h / 2
  end
end

local function finish_building(building)
  building.done = true
  hide_bar(building, "work")
  looks[building.id].body.color = TEAM_COLORS[building.team]
  add_points(building.team, floor(worth(BUILDINGS[building.kind].cost) * BUILD_POINTS))
  tell(building.team, "The " .. BUILDINGS[building.kind].name .. " is ready.")
  emit("built " .. building.kind)
end

local function build(unit)
  local building = thing_by_id[unit.target]
  if not building or building.done or building.health <= 0 then
    -- Back to what it gathered before.
    unit.order, unit.target = unit.job and "gather" or "idle", nil
    return
  end
  if not approach(unit, building, 11, UNITS.settler.speed) then return end
  local rule = BUILDINGS[building.kind]
  building.work = building.work + 1
  building.health = min(rule.health, building.health + rule.health * 0.9 / rule.time)
  if building.work % 15 == 0 then show_bar(building, "work", building.work / rule.time, "#ffffff", 9) end
  if building.work >= rule.time then finish_building(building) end
end

local function strike(unit, foe, x, y)
  local rule = UNITS[unit.kind]
  unit.reload = rule.reload
  if rule.range > 20 then show_shot(unit, { x = x, y = y }) end
  local damage = rule.damage * (rule.strong[foe.columns and "building" or foe.kind] or 1)
  if foe.columns and state.tick > SIEGE_TIME then
    damage = damage * (1 + SIEGE_GROWTH * (state.tick - SIEGE_TIME) / (60 * SECOND))
  end
  hurt(foe, damage, unit)
  if not foe.columns and looks[foe.id] then
    looks[foe.id].body.color = "#ffffff"
    foe.flash = state.tick + 4
  end
end

local LEASH = 120        -- how far an idle soldier chases from its post

-- The nearest enemy that a soldier would turn on by itself.
local function find_foe(unit)
  local sight = UNITS[unit.kind].sight
  local best, best_distance = nil, sight * sight
  for _, other in ipairs(state.units) do
    if other.team ~= unit.team then
      local distance = (other.x - unit.x) ^ 2 + (other.y - unit.y) ^ 2
      -- Settlers are no threat, so soldiers come first.
      if other.kind == "settler" then distance = distance * 3 end
      if distance < best_distance then best, best_distance = other, distance end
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

local function fight(unit)
  local rule = UNITS[unit.kind]
  local ordered = unit.order == "attack" and thing_by_id[unit.target]
  if unit.order == "attack" and not ordered then
    unit.order, unit.post_x, unit.post_y = "idle", unit.x, unit.y
  end
  local foe = unit.foe and thing_by_id[unit.foe]
  if (state.tick + unit.id) % 15 == 0 then
    if ordered and not ordered.columns then
      foe = nil -- told to attack one unit, so nothing else matters
    elseif not foe or foe.columns or distance_between(unit, foe) > rule.range then
      foe = find_foe(unit)
    end
    if foe and unit.order == "idle"
      and (foe.x - unit.post_x) ^ 2 + (foe.y - unit.post_y) ^ 2 > LEASH * LEASH then foe = nil end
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
    and (unit.x - unit.post_x) ^ 2 + (unit.y - unit.post_y) ^ 2 > 30 * 30 then
    send({ unit }, "march", unit.post_x, unit.post_y)
  end
end

local function act(unit)
  unit.vx, unit.vy = 0, 0
  if unit.reload > 0 then unit.reload = unit.reload - 1 end
  if unit.flash and state.tick >= unit.flash then
    unit.flash = nil
    looks[unit.id].body.color = TEAM_COLORS[unit.team]
  end
  local order = unit.order
  if order == "move" or order == "retreat" then
    if walk_to_place(unit, UNITS[unit.kind].speed) then
      unit.order, unit.post_x, unit.post_y = "idle", unit.x, unit.y
    end
  elseif order == "gather" then
    gather(unit)
  elseif order == "build" then
    build(unit)
  elseif unit.kind ~= "settler" or order == "attack" then
    fight(unit)
  end
end

-- Queues a unit. Returns false and why not if the colony cannot have it now.
local function train(building, kind)
  local side = state.sides[building.team]
  local ok, missing = can_pay(side, UNITS[kind].cost)
  if not ok then return false, "Not enough " .. missing .. "." end
  local people, room = population(building.team)
  if people >= MOST_PEOPLE then return false, "Your colony is full: " .. MOST_PEOPLE .. " people." end
  if people >= room then return false, "Build a house first: no room for more people." end
  if #building.queue >= LONGEST_QUEUE then return false, "That building is busy. It trains " .. LONGEST_QUEUE .. " at most." end
  pay(side, UNITS[kind].cost)
  building.queue[#building.queue + 1] = kind
  emit("train " .. kind)
  return true
end

local function spawn(building, kind)
  -- Out of the side that faces the other colony.
  local side = building.x < screen.w / 2 and 1 or -1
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

local function run_building(building)
  if not building.done then return end
  local kind = building.queue[1]
  if kind then
    building.training = building.training + 1
    local time = UNITS[kind].time
    if building.training % 10 == 0 then
      show_bar(building, "work", min(1, building.training / time), "#ffffff", 9)
    end
    -- Losing a house can leave no room. Then the unit waits.
    local people, room = 0, 0
    if building.training >= time then people, room = population(building.team) end
    if building.training >= time and people <= room then
      table.remove(building.queue, 1)
      building.training = 0
      hide_bar(building, "work")
      spawn(building, kind)
      emit("trained " .. kind)
    end
  end
  if building.kind ~= "town" then return end
  if state.tick % FORAGE_EVERY == 0 then earn(state.sides[building.team], "food", 1) end
  if building.reload > 0 then building.reload = building.reload - 1 return end
  if state.tick % 10 ~= 0 then return end
  local foe = nearest(state.units, building.x, building.y, function(unit) return unit.team ~= building.team end)
  if foe and distance_between(building, foe) <= GUN.range then
    building.reload = GUN.reload
    show_shot(building, foe)
    hurt(foe, GUN.damage, building)
  end
end

-- Buildings keep one open cell around them, so they can never close off a way.
local function can_place(kind, column, row)
  return box_is_open(box_at(column, row, BUILDINGS[kind].size), 1)
end

-- Pays for a building and sends settlers to build it.
local function place(team, kind, column, row, settlers)
  local side = state.sides[team]
  local ok, missing = can_pay(side, BUILDINGS[kind].cost)
  if not ok then return false, "Not enough " .. missing .. "." end
  if #settlers == 0 then return false, "You need a settler to build." end
  if not can_place(kind, column, row) then return false, "No room there. Buildings need a gap around them." end
  pay(side, BUILDINGS[kind].cost)
  local building = add_building(team, kind, column, row, false)
  give(settlers, "build", building)
  emit("place " .. kind)
  return building
end

------------------------------------------------------------------- SHIPMENTS

local function points_needed(side)
  return FIRST_SHIPMENT + NEXT_SHIPMENT * side.shipments
end

-- Three different cards: one with goods, one with units, and any other.
local function deal(side)
  local offer = {}
  local function draw(wanted)
    local choices = {}
    for i, card in ipairs(CARDS) do
      local number = side.shipments + 1
      local known = number >= (card.first or 1) and number <= (card.last or 1000)
      local taken = offer[1] == i or offer[2] == i
      if known and not taken and (not wanted or card[wanted]) then choices[#choices + 1] = i end
    end
    offer[#offer + 1] = choices[random(#choices)]
  end
  draw("goods")
  draw("units")
  draw()
  return offer
end

local function take_card(team, choice)
  local side = state.sides[team]
  if not side.offer then return false, "No shipment is ready." end
  local card = CARDS[side.offer[choice]]
  local people, room = population(team)
  if card.units and people + #card.units > room then
    return false, "No room for " .. #card.units .. " more people. Build a house or pick goods."
  end
  side.arrivals[#side.arrivals + 1] = { card = side.offer[choice], at = state.tick + SHIP_TIME }
  side.offer = nil
  side.shipments = side.shipments + 1
  tell(team, "Shipment on its way: " .. card.name)
  emit("ship")
  return true
end

local function run_shipments(team)
  local side = state.sides[team]
  if not side.offer and side.points >= points_needed(side) then
    side.points = side.points - points_needed(side)
    side.offer = deal(side)
    tell(team, "A shipment is ready. Tap SHIPMENT to choose.")
  end
  local arrival = side.arrivals[1]
  if not arrival or state.tick < arrival.at then return end
  table.remove(side.arrivals, 1)
  local card = CARDS[arrival.card]
  for good, amount in pairs(card.goods or {}) do earn(side, good, amount) end
  for _, kind in ipairs(card.units or {}) do spawn(town_of(team), kind) end
  tell(team, "Arrived from home: " .. card.name)
  emit("arrive")
end

----------------------------------------------------------------------- RIVAL
-- The opponent looks at the map every THINK_EVERY ticks and uses the functions above,
-- so it pays the same prices and obeys the same limits. Like the player, it sees
-- everything on the map. `brain` holds what it remembers.

local Rival = {}
do -- a file may have 200 local names, so each large section keeps its own

local THINK_EVERY = 40
local COUNTER = { musketeer = "cavalry", pikeman = "musketeer", cavalry = "pikeman" }
local FIRST_WAVE, LARGEST_WAVE = 6, 11 -- with the guard, no more than a full colony has
-- It keeps at most this many soldiers, and one more for each time in ONE_MORE. These two
-- set how hard it is: they hold it back, and never give it anything.
local ARMY_AT_START, ONE_MORE = 5, 100 * SECOND
-- It leaves this share of its soldiers at home, and calls its raiders back when more
-- soldiers than that stand at its door.
local GUARD = 0.25
local PEACE = 4 * 60 * SECOND  -- it does not attack before this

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
    local node = nearest(state.nodes, town.x, town.y, function(n) return n.kind == good end)
    local need = want[good] / (working[good] + 1)
    if node and (not best or need > best_need) then best, best_need = node, need end
  end
  if best then give({ settler }, "gather", best) end
end

local function find_place(kind, town)
  local size = BUILDINGS[kind].size
  for reach = 5, 13, 2 do
    for _ = 1, 6 do
      local column = town.column + random(-reach, reach)
      local row = town.row + random(-reach, reach)
      -- A wider gap than the rules ask for keeps its own paths open.
      if box_is_open(box_at(column, row, size), 2) then return column, row end
    end
  end
end

local function run_economy(team, side, town, settlers, count)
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
  local want = #barracks == 0 and { food = 5, wood = 4, gold = 1 } or { food = 5, wood = 2.5, gold = 3.5 }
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

  local people, room = population(team)
  local function put_up(kind)
    local column, row = find_place(kind, town)
    local builder = nearest(settlers, town.x, town.y, function(s) return s.order ~= "build" end)
    if column and builder then place(team, kind, column, row, { builder }) end
  end
  if not unfinished then
    if #barracks == 0 and count.settler >= 7 or #barracks == 1 and minutes > 6 then
      put_up("barracks")
    elseif room - people <= 2 and room < MOST_PEOPLE then
      put_up("house")
    end
  end
  if #town.queue == 0 and count.settler < min(13, 7 + minutes) then train(town, "settler") end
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
        near = near or building.team == team and distance_between(unit, building) < 110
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
  if brain.attacking and attackers > #home and distance_between(away[1] or town, town) > 150 then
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
  elseif #home - guards >= min(brain.wave, FIRST_WAVE + 2 + defenders) and not threat and state.tick > PEACE then
    -- Small waves raid the nearest building. Large ones go for the town center.
    local target = town_of(3 - team)
    local raiders = {}
    for _, unit in ipairs(home) do
      if #raiders < #home - guards then raiders[#raiders + 1] = unit end
    end
    if #raiders < 9 then
      target = nearest(state.buildings, town.x, town.y, function(b) return b.team ~= team end)
    end
    for _, unit in ipairs(raiders) do unit.raiding = true end
    give(raiders, "attack", target)
    brain.attacking, brain.sent = true, #raiders
    emit("wave")
  else
    -- Wait together in front of the town.
    local x = town.x + (town.x < screen.w / 2 and 65 or -65)
    for _, unit in ipairs(home) do
      if unit.order == "idle" and not unit.foe and abs(unit.x - x) + abs(unit.y - town.y) > 90 then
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
  local barracks = run_economy(team, side, town, settlers, count)
  local most = ARMY_AT_START + state.tick // ONE_MORE
  for _, building in ipairs(barracks) do
    if building.done and #building.queue == 0 and #soldiers < most then
      -- Saving up for one kind, not taking whatever is cheap.
      brain.next = brain.next or choose_soldier(team, brain)
      if train(building, brain.next) then brain.next = nil end
      if state.tick % (THINK_EVERY * 15) == 0 then brain.next = nil end
    end
  end
  run_army(team, brain, town, soldiers)
  choose_shipment(team, side)
end

Rival.THINK_EVERY = THINK_EVERY
Rival.think = think
Rival.new_brain = new_brain
Rival.count_people = count_people
Rival.find_place = find_place
Rival.COUNTER = COUNTER
end

---------------------------------------------------------------------- SCREEN
-- The bar on top shows the stock. Below the map are a line of text and ten buttons.
-- A press that starts on the map selects, orders or places, on release. There is no
-- hover and no right-click, so everything is a tap or a drag.

local Screen = {}
do -- a file may have 200 local names, so each large section keeps its own

local BAR = TOP + ROWS * CELL            -- where the lower bar starts
local BUTTON_Y, BUTTON_W, BUTTON_H = BAR + 16, 64, 36
local DRAG = 7                           -- a press that moves further is a drag
local TAP_REACH = 10                     -- how far off a unit a tap may be
local DOUBLE_TAP = 24

local INK, FAINT = "#f4f1e4", "#8f8f80"
local GOOD_COLORS = { food = "#e08be0", wood = "#7fce93", gold = "#f2c230" }

local function label(name, x, y, w, h, color, text)
  return create(name, { x = x, y = y, w = w, h = h, color = color, text = text or " " })
end

create("a_top", { x = 0, y = 0, w = screen.w, h = TOP, color = "#23251c" })
create("a_low", { x = 0, y = BAR, w = screen.w, h = screen.h - BAR, color = "#23251c" })
create("h_bar", { x = 510, y = 5, w = 0, h = 6, color = "#8fb8ff" })
create("h_barback", { x = 510, y = 13, w = 120, h = 1, color = "#5a6a88" })
local box_edges = {}
for i = 1, 4 do
  box_edges[i] = create("h_box" .. i, { x = 0, y = 0, w = 0, h = 0, color = "#ffffff", visible = false })
end
local ghost = create("h_ghost", { x = 0, y = 0, w = 0, h = 0, visible = false })
local mark = create("h_mark", { x = 0, y = 0, w = 8, h = 8, visible = false })
local top_labels = {
  food = label("u_food", 6, 3, 80, 10, GOOD_COLORS.food),
  wood = label("u_wood", 92, 3, 80, 10, GOOD_COLORS.wood),
  gold = label("u_gold", 178, 3, 80, 10, GOOD_COLORS.gold),
  people = label("u_people", 264, 3, 100, 10, INK),
  time = label("u_time", 370, 3, 40, 10, FAINT),
  points = label("u_points", 416, 3, 90, 10, "#8fb8ff"),
}
local message = label("u_message", 4, BAR + 3, screen.w - 8, 10, INK)
local big = label("z_big", 120, 90, 400, 50, INK)
local lines = {}
for i = 1, 4 do lines[i] = label("z_line" .. i, 80, 140 + i * 20, 480, 12, INK) end

local buttons = {}
for i = 1, 10 do
  local x = (i - 1) * BUTTON_W + 2
  buttons[i] = {
    back = create("h_button" .. i, { x = x, y = BUTTON_Y, w = BUTTON_W - 4, h = BUTTON_H, color = "#3a4a63" }),
    title = label("u_title" .. i, x + 2, BUTTON_Y + 6, BUTTON_W - 8, 10, INK),
    note = label("u_note" .. i, x + 2, BUTTON_Y + 21, BUTTON_W - 8, 9, FAINT),
  }
end

-- Only what differs is written, because most of it stays the same for long.
local function set(entity, key, value)
  if entity[key] ~= value then entity[key] = value end
end

local function price(cost)
  local parts = {}
  for _, good in ipairs(GOODS) do
    if cost[good] then parts[#parts + 1] = cost[good] .. good:sub(1, 1) end
  end
  return table.concat(parts, " ")
end

local function selected_units()
  local units = {}
  for _, id in ipairs(state.selected) do
    if thing_by_id[id] then units[#units + 1] = thing_by_id[id] end
  end
  return units
end

local function draw_selection()
  for _, unit in ipairs(state.units) do
    local look, wanted = looks[unit.id], false
    if unit.team == PLAYER then
      for _, id in ipairs(state.selected) do wanted = wanted or id == unit.id end
    end
    if wanted and not look.ring then
      look.ring = create("d" .. unit.id, { x = unit.x - 6, y = unit.y - 6, w = 12, h = 12, color = "#fff27a" })
    elseif look.ring and not wanted then
      remove(look.ring)
      look.ring = nil
    end
  end
  for _, building in ipairs(state.buildings) do
    set(looks[building.id].letter, "color", building.id == state.building and "#fff27a" or "#ffffff")
  end
end

local function select_units(units)
  state.selected, state.building = {}, nil
  for i, unit in ipairs(units) do state.selected[i] = unit.id end
  draw_selection()
end

local function select_kind(accept)
  local units = {}
  for _, unit in ipairs(state.units) do
    if unit.team == PLAYER and accept(unit) then units[#units + 1] = unit end
  end
  select_units(units)
  return #units
end

local function show_mark(x, y, color)
  mark.x, mark.y, mark.color, mark.visible = x - 4, y - 4, color, true
  state.mark_until = state.tick + 20
end

-- What is at x, y: things that contain it first, then units near it.
local function thing_at(x, y)
  local function inside(margin)
    for _, list in ipairs({ state.buildings, state.nodes }) do
      for _, thing in ipairs(list) do
        if abs(x - thing.x) <= thing.columns * CELL / 2 + margin
          and abs(y - thing.y) <= thing.rows * CELL / 2 + margin then return thing end
      end
    end
  end
  local thing = inside(0)
  if thing then return thing end
  local unit = nearest(state.units, x, y, function() return true end)
  if unit and abs(unit.x - x) <= TAP_REACH and abs(unit.y - y) <= TAP_REACH then return unit end
  return inside(4)
end

local function tap_map(x, y)
  local thing, units = thing_at(x, y), selected_units()
  local settlers = {}
  for _, unit in ipairs(units) do
    if unit.kind == "settler" then settlers[#settlers + 1] = unit end
  end
  local building = state.building and thing_by_id[state.building]
  if thing and thing.team == RIVAL then
    if #units > 0 then
      give(units, "attack", thing)
      show_mark(x, y, "#ff5a3c")
    end
  elseif thing and thing.team == PLAYER and not thing.columns then
    local again = state.last_tap == thing.id and state.tick - state.last_tap_at < DOUBLE_TAP
    state.last_tap, state.last_tap_at = thing.id, state.tick
    if again then
      select_kind(function(unit) return unit.kind == thing.kind end)
    else
      select_units({ thing })
    end
  elseif thing and thing.team == PLAYER then
    if not thing.done and #settlers > 0 then
      give(settlers, "build", thing)
      show_mark(x, y, "#ffffff")
    else
      select_units({})
      state.building = thing.id
      draw_selection()
    end
  elseif thing and #settlers > 0 then
    give(settlers, "gather", thing)
    show_mark(x, y, "#ffffff")
  elseif #units > 0 then
    go_to(units, x, y)
    show_mark(x, y, "#fff27a")
  elseif building then
    building.rally = { x = x, y = y, node = thing and thing.id, kind = thing and thing.kind }
    show_mark(x, y, "#8fb8ff")
    say("New units from here will go there.")
  end
end

local function drag_box(x1, y1, x2, y2)
  local left, right, up, down = min(x1, x2), max(x1, x2), min(y1, y2), max(y1, y2)
  local function inside(unit)
    return unit.x > left - 4 and unit.x < right + 4 and unit.y > up - 4 and unit.y < down + 4
  end
  -- An army is what one usually wants. Settlers are chosen only if they are alone.
  if select_kind(function(unit) return unit.kind ~= "settler" and inside(unit) end) == 0 then
    select_kind(inside)
  end
end

-- The box of a building held at x, y.
local function box_under(kind, x, y)
  local size = BUILDINGS[kind].size
  local column = floor((x - size * CELL / 2) / CELL + 0.5) + 1
  local row = floor((y - TOP - size * CELL / 2) / CELL + 0.5) + 1
  return max(1, min(COLS - size + 1, column)), max(1, min(ROWS - size + 1, row))
end

local function place_at(x, y)
  local kind = state.placing
  local column, row = box_under(kind, x, y)
  local settlers = {}
  for _, unit in ipairs(selected_units()) do
    if unit.kind == "settler" then settlers[#settlers + 1] = unit end
  end
  if #settlers == 0 then
    local free = nearest(state.units, x, y, function(unit)
      return unit.team == PLAYER and unit.kind == "settler" and unit.order ~= "build"
    end)
    settlers[1] = free
  end
  local ok, why = place(PLAYER, kind, column, row, settlers)
  if ok then state.placing = nil else say(why) end
end

-- Trains in the building that is free soonest, or in the selected one.
local function train_anywhere(kind)
  local best
  for _, building in ipairs(state.buildings) do
    if building.team == PLAYER and building.done then
      for _, other in ipairs(BUILDINGS[building.kind].trains) do
        if other == kind and (not best or building.id == state.building
          or #building.queue < #best.queue and best.id ~= state.building) then best = building end
      end
    end
  end
  if not best then say("Build a barracks first.") return end
  local ok, why = train(best, kind)
  if not ok then say(why) end
end

local function start_placing(kind)
  if state.placing == kind then state.placing = nil return end
  local ok, missing = can_pay(state.sides[PLAYER], BUILDINGS[kind].cost)
  if ok then state.placing = kind else say("Not enough " .. missing .. " for a " .. BUILDINGS[kind].name .. ".") end
end

local function select_army()
  state.placing = nil
  if select_kind(function(unit) return unit.kind ~= "settler" end) == 0 then say("You have no soldiers yet.") end
end

local function select_idle()
  state.placing = nil
  if select_kind(function(unit) return unit.kind == "settler" and unit.order == "idle" end) == 0 then
    say("Every settler is busy.")
  end
end

local function pull_back()
  state.placing = nil
  local soldiers = {}
  for _, unit in ipairs(selected_units()) do
    if unit.kind ~= "settler" then soldiers[#soldiers + 1] = unit end
  end
  if #soldiers == 0 then say("Select soldiers first. They will walk home without fighting.") end
  retreat(soldiers)
end

-- What the ten buttons are now: title, note, whether it can be used, and what it does.
local function menu()
  local side = state.sides[PLAYER]
  if state.choosing and side.offer then
    local people, room = population(PLAYER)
    local list = {}
    for choice, number in ipairs(side.offer) do
      local card = CARDS[number]
      list[choice * 2] = {
        title = card.name, wide = true,
        note = card.units and "arrives in 8 s, needs " .. #card.units .. " room" or "arrives in 8 s",
        ready = not card.units or people + #card.units <= room,
        special = not card.units or people + #card.units <= room,
        run = function()
          local ok, why = take_card(PLAYER, choice)
          if ok then state.choosing = false else say(why) end
        end,
      }
    end
    list[10] = { title = "LATER", note = "", ready = true, run = function() state.choosing = false end }
    return list
  end
  local list = {}
  for i, kind in ipairs(UNIT_ORDER) do
    local waiting, trainer = 0, false
    for _, building in ipairs(state.buildings) do
      if building.team == PLAYER then
        trainer = trainer or building.done and building.kind == (kind == "settler" and "town" or "barracks")
        for _, other in ipairs(building.queue) do if other == kind then waiting = waiting + 1 end end
      end
    end
    list[i] = {
      title = UNITS[kind].name:upper(), ready = trainer and can_pay(side, UNITS[kind].cost),
      note = price(UNITS[kind].cost) .. (waiting > 0 and "  +" .. waiting or ""),
      run = function() train_anywhere(kind) end,
    }
  end
  for i, kind in ipairs({ "house", "barracks" }) do
    local chosen = state.placing == kind
    list[4 + i] = {
      title = chosen and "CANCEL" or BUILDINGS[kind].name:upper(), special = chosen,
      note = price(BUILDINGS[kind].cost), ready = can_pay(side, BUILDINGS[kind].cost),
      run = function() start_placing(kind) end,
    }
  end
  list[7] = { title = "ARMY", note = "select all", ready = true, run = select_army }
  list[8] = { title = "IDLE", note = "settlers", ready = true, run = select_idle }
  list[9] = { title = "RETREAT", note = "go home", ready = true, run = pull_back }
  list[10] = {
    title = "SHIPMENT", note = side.offer and "ready!" or floor(100 * side.points / points_needed(side)) .. "%",
    ready = side.offer ~= nil, special = side.offer ~= nil,
    run = function()
      if side.offer then state.choosing = true else say("Gather, build and fight to fill the blue bar.") end
    end,
  }
  return list
end

local function button_at(list, x)
  local i = max(1, min(10, x // BUTTON_W + 1))
  return list[i] or list[i + 1] and list[i + 1].wide and list[i + 1]
end

local function has_builder(building)
  for _, unit in ipairs(state.units) do
    if unit.order == "build" and unit.target == building.id then return true end
  end
  return false
end

local function describe_selection()
  if state.placing then
    return "Press on the map to aim, and let go to build the " .. BUILDINGS[state.placing].name .. "."
  end
  local building = state.building and thing_by_id[state.building]
  if building then
    local text = BUILDINGS[building.kind].name .. ", health " .. floor(building.health)
    if #BUILDINGS[building.kind].trains > 0 then text = text .. ". Tap the map to say where its new units go." end
    return text
  end
  local count, parts = {}, {}
  for _, unit in ipairs(selected_units()) do count[unit.kind] = (count[unit.kind] or 0) + 1 end
  for _, kind in ipairs(UNIT_ORDER) do
    if count[kind] then parts[#parts + 1] = count[kind] .. " " .. kind .. (count[kind] > 1 and kind ~= "cavalry" and "s" or "") end
  end
  if #parts == 0 then
    local idle = 0
    for _, unit in ipairs(state.units) do
      if unit.team == PLAYER and unit.kind == "settler" and unit.order == "idle" then idle = idle + 1 end
    end
    for _, other in ipairs(state.buildings) do
      if other.team == PLAYER and not other.done and not has_builder(other) then
        return "Nobody is building the " .. BUILDINGS[other.kind].name .. ". Select a settler and tap it."
      end
    end
    if idle > 0 then return "Settlers with nothing to do: " .. idle .. ". Tap one, or IDLE, then tap berries, trees or gold." end
    return "Tap or drag a box around units to select them."
  end
  local text = table.concat(parts, ", "):gsub("pikemans", "pikemen")
  return text .. (count.settler and ": tap berries, trees or gold to gather." or ": tap where to march or whom to attack.")
end

local function clock()
  local seconds = state.tick // SECOND
  return string.format("%d:%02d", seconds // 60, seconds % 60)
end

local function draw()
  local side = state.sides[PLAYER]
  for _, good in ipairs(GOODS) do set(top_labels[good], "text", good:upper() .. " " .. side.stock[good]) end
  local people, room = population(PLAYER)
  set(top_labels.people, "text", "PEOPLE " .. people .. "/" .. room)
  set(top_labels.people, "color", people >= room and "#ffb08a" or INK)
  set(top_labels.time, "text", clock())
  set(top_labels.points, "text", "SHIPMENT " .. side.shipments + 1)
  set(entities.h_bar, "w", side.offer and 120 or 120 * min(1, side.points / points_needed(side)))
  set(message, "text", state.tick < state.message_until and state.message or describe_selection())
  local list = menu()
  for i, button in ipairs(buttons) do
    local item = list[i]
    -- A wide button also covers the place on its left.
    local covered = list[i + 1] and list[i + 1].wide
    local x = (i - 1) * BUTTON_W + 2
    set(button.back, "visible", item ~= nil)
    if item then
      local left, width = x, BUTTON_W - 4
      if item.wide then left, width = x - BUTTON_W, 2 * BUTTON_W - 4 end
      set(button.back, "x", left)
      set(button.back, "w", width)
      set(button.back, "color", item.special and "#2e6b4f" or item.ready and "#3a4a63" or "#2f332c")
      set(button.title, "x", left + 2)
      set(button.title, "w", width - 4)
      set(button.note, "x", left + 2)
      set(button.note, "w", width - 4)
      set(button.title, "color", item.ready and INK or FAINT)
    end
    set(button.title, "text", item and item.title or " ")
    set(button.note, "text", item and item.note ~= "" and item.note or " ")
    if covered then set(button.back, "visible", false) end
  end
end

local function draw_drag(x, y)
  local press = state.press
  for _, edge in ipairs(box_edges) do edge.visible = press.dragged == true and not state.placing end
  if state.placing then
    local size = BUILDINGS[state.placing].size
    local column, row = box_under(state.placing, x, y)
    ghost.x, ghost.y = (column - 1) * CELL, TOP + (row - 1) * CELL
    ghost.w, ghost.h, ghost.visible = size * CELL, size * CELL, true
    ghost.color = can_place(state.placing, column, row) and "#9be0a0" or "#ff8a70"
  elseif press.dragged then
    local left, up, w, h = min(x, press.x), min(y, press.y), abs(x - press.x), abs(y - press.y)
    for i, edge in ipairs(box_edges) do
      edge.x, edge.y = i == 2 and left + w or left, i == 4 and up + h or up
      edge.w, edge.h = i <= 2 and 1 or w, i <= 2 and h or 1
    end
  end
end

local function hide_drag()
  for _, edge in ipairs(box_edges) do edge.visible = false end
  ghost.visible = false
end

-- Follows the finger or the mouse. All that counts happens when it lets go.
local function read_pointer()
  local x, y = input.pointer()
  local press = state.press
  if x then
    if not press then
      press = { x = x, y = y, on_map = y >= TOP and y < BAR }
      state.press = press
    end
    y = press.on_map and max(TOP, min(BAR - 1, y)) or y
    press.last_x, press.last_y = max(0, min(screen.w - 1, x)), y
    if abs(x - press.x) > DRAG or abs(y - press.y) > DRAG then press.dragged = true end
    if press.on_map then draw_drag(press.last_x, y) end
    return
  end
  if not press then return end
  state.press = nil
  hide_drag()
  if press.on_map then
    if state.placing then
      place_at(press.last_x, press.last_y)
    elseif press.dragged then
      drag_box(press.x, press.y, press.last_x, press.last_y)
    else
      tap_map(press.x, press.y)
    end
  elseif press.y >= BUTTON_Y - 4 and press.last_y >= BAR then
    local list = menu()
    local button = button_at(list, press.last_x)
    if button and button == button_at(list, press.x) then button.run() end
  end
  draw()
end

local function show_words(title, ...)
  big.visible = title ~= nil
  big.text = title or " "
  local words = { ... }
  for i, line in ipairs(lines) do
    line.visible = words[i] ~= nil
    line.text = words[i] or " "
  end
  -- Letters would show through, because text is always above rectangles.
  for _, list in ipairs({ state.units, state.buildings }) do
    for _, thing in ipairs(list) do looks[thing.id].letter.visible = title == nil end
  end
end

Screen.draw = draw
Screen.read_pointer = read_pointer
Screen.hide_drag = hide_drag
Screen.show_words = show_words
Screen.select_army = select_army
Screen.select_idle = select_idle
Screen.mark = mark
Screen.clock = clock
Screen.BUTTON_W = BUTTON_W
Screen.BUTTON_Y = BUTTON_Y
Screen.BUTTON_H = BUTTON_H
end

------------------------------------------------------------------ THE MATCH

local function mirrored(box)
  return {
    column = COLS + 2 - box.column - box.columns, row = ROWS + 2 - box.row - box.rows,
    columns = box.columns, rows = box.rows,
  }
end

-- Puts something on the left half and its mirror image on the right, so that both
-- colonies have the same land.
local function scatter(count, columns, rows, from_column, to_column, from_row, to_row, margin, put)
  for _ = 1, count do
    for _ = 1, 40 do
      local box = {
        column = random(from_column, to_column), row = random(from_row, to_row),
        columns = random(columns[1], columns[2]), rows = random(rows[1], rows[2]),
      }
      local other = mirrored(box)
      if box.column + box.columns < COLS / 2 + 1 and box_is_open(box, margin) and box_is_open(other, margin) then
        put(box)
        put(other)
        break
      end
    end
  end
end

local function make_map()
  clear_ground()
  local town = box_at(8, 13, 4)
  local other = mirrored(town)
  add_building(PLAYER, "town", town.column, town.row, true)
  add_building(RIVAL, "town", other.column, other.row, true)
  local function nodes(kind, amount)
    return function(box) add_node(kind, box, amount) end
  end
  local two = { 2, 2 }
  local wild = FAR_FROM_TOWN
  scatter(3, two, two, 3, 15, 4, 9, 2, nodes("food", NODES.food.amount))
  scatter(3, two, two, 3, 15, 20, 25, 2, nodes("wood", NODES.wood.amount))
  scatter(2, two, two, 2, 4, 9, 19, 2, nodes("gold", NODES.gold.amount))
  scatter(1, two, two, 21, 30, 2, 9, 2, nodes("gold", NODES.gold.amount * wild))
  scatter(2, two, two, 19, 30, 1, 28, 2, nodes("food", NODES.food.amount * wild))
  scatter(1, two, two, 19, 30, 18, 28, 2, nodes("wood", NODES.wood.amount * wild))
  scatter(6, { 2, 4 }, { 2, 5 }, 18, 30, 1, 27, 2, function(box)
    local rock = add_box({ kind = "rock", rock = true }, box)
    state.rocks[#state.rocks + 1] = rock
    looks[rock.id] = { body = draw_box(rock, "b", "#777468", 0) }
  end)
end

local function new_side()
  local side = {
    stock = {}, earned = {}, spent = {}, points = 0, shipments = 0, arrivals = {},
    next_alarm = 0, brain = Rival.new_brain(),
  }
  for _, good in ipairs(GOODS) do
    side.stock[good], side.earned[good], side.spent[good] = START[good], START[good], 0
  end
  return side
end

local function new_match()
  for _, list in ipairs({ state.units or {}, state.buildings or {}, state.nodes or {}, state.rocks or {} }) do
    for _, thing in ipairs(list) do
      forget_look(thing.id)
      thing_by_id[thing.id] = nil
    end
  end
  for _, shot in ipairs(state.shots or {}) do remove(entities["g" .. shot.id]) end
  state.tick, state.last_id, state.last_shot = 0, 0, 0
  state.units, state.buildings, state.nodes, state.rocks, state.shots = {}, {}, {}, {}, {}
  state.sides = { new_side(), new_side() }
  state.selected, state.building, state.placing, state.choosing = {}, nil, nil, false
  state.message, state.message_until, state.mark_until = "", 0, 0
  state.anyone_died, state.winner = false, nil
  state.rival_awake = true -- tests turn this off to have the map to themselves
  fields, field_by_goal = {}, {}
  make_map()
  for team = PLAYER, RIVAL do
    local town = town_of(team)
    local side = team == PLAYER and 1 or -1
    for i = 1, START_SETTLERS do
      add_unit(team, "settler", town.x + side * 30, town.y + (i - 3) * 11)
    end
    local berries = nearest(state.nodes, town.x, town.y, function(node) return node.kind == "food" end)
    town.rally = { x = berries.x, y = berries.y, node = berries.id, kind = "food" }
  end
end

local function finish(winner)
  state.phase, state.winner, state.wait = "over", winner, SECOND
  state.choosing, state.placing, state.press = false, nil, nil
  Screen.hide_drag()
  clear_old_shots(true) -- the engine would keep moving them
  local time = Screen.clock()
  emit(winner == PLAYER and "win" or "lose")
  if winner == PLAYER then
    Screen.show_words("VICTORY", "The rival town center fell after " .. time .. ".", "Tap to play again.")
  else
    Screen.show_words("DEFEAT", "Your town center fell after " .. time .. ".", "Tap to play again.")
  end
end

local function run_match()
  state.tick = state.tick + 1
  floods_left = FLOODS_PER_TICK
  Screen.read_pointer()
  if input.pressed("a") then Screen.select_army() end
  if input.pressed("b") then Screen.select_idle() end
  if state.tick == SIEGE_TIME then say("Siege guns have arrived: buildings now fall faster and faster.") end
  if state.rival_awake and state.tick % Rival.THINK_EVERY == 0 then Rival.think(RIVAL) end
  for _, building in ipairs(state.buildings) do run_building(building) end
  for _, unit in ipairs(state.units) do act(unit) end
  move_units(state.units)
  clear_old_shots()
  bury_the_dead()
  -- Nothing below may run without both town centers.
  if not town_of(PLAYER) then return finish(RIVAL) end
  if not town_of(RIVAL) then return finish(PLAYER) end
  run_shipments(PLAYER)
  run_shipments(RIVAL)
  if state.tick >= state.mark_until and Screen.mark.visible then Screen.mark.visible = false end
  if state.tick % 6 == 0 then Screen.draw() end
end

-- What tests and simulated players may use. A test cannot see local names.
smolony = {
  UNITS = UNITS, BUILDINGS = BUILDINGS, CARDS = CARDS, add_unit = add_unit, add_building = add_building,
  add_points = add_points, population = population, can_place = can_place, thing = function(id) return thing_by_id[id] end, town_of = town_of,
}

state.phase = "title"
new_match()
Screen.show_words("SMOLONY", "You lead the blue colony. Destroy the red town center to win.",
  "Tap a settler, then tap berries, trees or gold.",
  "Pikemen beat cavalry, cavalry beat musketeers, musketeers beat pikemen.", "Tap to begin.")
Screen.draw()

function update()
  if state.phase == "playing" then
    run_match()
  else
    -- Waiting draws random numbers, so the moment of the tap decides the next map.
    random()
    state.wait = max(0, (state.wait or 0) - 1)
    if input.pointer() and state.wait == 0 then
      state.holding = true
    elseif state.holding and not input.pointer() then
      state.holding = nil
      new_match()
      state.phase = "playing"
      Screen.show_words()
      Screen.draw()
    end
  end
end
