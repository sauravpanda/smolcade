-- Smolony: a small real-time strategy game. One screen, two colonies.
--
-- Sections, in order: RULES (all numbers), MAP, PATHS, LOOKS, COLONIES (stock and
-- population), THINGS, ORDERS, MOVEMENT, WORK AND FIGHTING, CHARTER, SHIPMENTS, RIVAL
-- (the computer opponent), SCREEN (taps and buttons), and the match itself.
--
-- What changes during play is in `state`. Local tables only cache what follows from
-- it. Things refer to each other by id, because `state` cannot hold loops.
-- Both colonies use the same functions to spend, train, build and take shipments.

local floor, sqrt, abs, min, max, random = math.floor, math.sqrt, math.abs, math.min, math.max, math.random
local sin, cos = math.sin, math.cos

----------------------------------------------------------------------- RULES
-- Times are in ticks, 60 per second. Speeds are in pixels per tick.

local PLAYER, RIVAL = 1, 2
local SECOND = 60
local GOODS = { "food", "wood", "gold" }
local START = { food = 200, wood = 150, gold = 50 }
local START_SETTLERS = 5
local LANDING_PEOPLE, MOST_PEOPLE = 22, 30 -- before and after the charter, however many houses there are

-- `strong` multiplies the damage against a kind of unit, or against any building.
local UNITS = {
  settler = {
    name = "settler", cost = { food = 50 }, time = 16 * SECOND,
    health = 60, speed = 0.6, damage = 4, reload = 90, range = 11, sight = 0, strong = {},
  },
  musketeer = {
    name = "musketeer", cost = { food = 50, gold = 30 }, time = 20 * SECOND,
    health = 100, speed = 0.6, damage = 12, reload = 90, range = 62, sight = 90,
    strong = { pikeman = 2, building = 0.8 },
  },
  pikeman = {
    name = "pikeman", cost = { food = 45, wood = 30 }, time = 18 * SECOND,
    health = 120, speed = 0.65, damage = 12, reload = 60, range = 13, sight = 80,
    strong = { cavalry = 2.5, building = 1.6 },
  },
  cavalry = {
    name = "cavalry", cost = { food = 70, gold = 50 }, time = 26 * SECOND,
    health = 170, speed = 1.1, damage = 16, reload = 60, range = 13, sight = 90,
    strong = { musketeer = 1.8, settler = 1.5, building = 0.8 },
  },
}
local UNIT_ORDER = { "settler", "musketeer", "pikeman", "cavalry" }
local SOLDIERS = { "musketeer", "pikeman", "cavalry" }

-- `houses` is how many people a building makes room for. `size` is in cells.
-- `gives` is what up to `workers` settlers get from it, one piece each in `pace` ticks.
-- `most` is how many a colony may have, and `charter` that it must be a Township first.
local BUILDINGS = {
  town = { name = "town center", size = 4, health = 6500, houses = 10, trains = { "settler" } },
  house = { name = "house", size = 2, health = 600, houses = 5, cost = { wood = 60 }, time = 15 * SECOND, trains = {} },
  barracks = { name = "barracks", size = 3, health = 1400, houses = 0, cost = { wood = 120 }, time = 25 * SECOND, trains = SOLDIERS },
  farm = {
    name = "farm", size = 3, health = 500, houses = 0, cost = { wood = 80 }, time = 20 * SECOND, trains = {},
    gives = "food", workers = 3, pace = 140, most = 3, charter = true,
  },
}
local LONGEST_QUEUE = 5
-- Until SIEGE_TIME units do only this share of their damage to buildings. From then on they
-- do all of it, and SIEGE_GROWTH times as much again with every minute.
local EARLY_SHARE, SIEGE_TIME, SIEGE_GROWTH = 0.5, 9 * 60 * SECOND, 4
-- Settlers within `home` of their town center take cover when an enemy soldier is within
-- `danger`, until none is within `clear`. They cannot be hurt and do not work, and each
-- makes the town center shoot faster by `gun`.
local COVER = { home = 160, danger = 80, clear = 120, gun = 0.15, ends = 9 * 60 * SECOND }
-- A colony gives up when it has had fewer than `share` of the other's people for `time`.
local GIVE_UP = {
  time = 45 * SECOND,
  { from = 9 * 60 * SECOND + 15 * SECOND, share = 1 / 3 },
  { from = 12 * 60 * SECOND, share = 1 / 2 },
}
-- Becoming a Township costs this, and for `time` the town center trains nothing. It brings
-- farms, more people, and one of two advantages for good.
local TOWNSHIP = { cost = { food = 350, gold = 150 }, time = 45 * SECOND }
local CHARTERS = {
  growers = { name = "GROWERS", text = "settlers gather 20% faster", lines = { "settlers gather", "20% faster" }, gathering = 1.2 },
  militia = { name = "MILITIA", text = "soldiers have 8% more health", lines = { "soldiers have", "8% more health" }, health = 1.08 },
}
local CHARTER_ORDER = { "growers", "militia" }
local GUN = { range = 105, damage = 20, reload = 45 } -- the town center shoots

-- `pace` is how long a settler takes for one piece. Resources away from the towns hold `far`.
local NODES = {
  food = { name = "berries", pace = 110, amount = 450, far = 1400 },
  wood = { name = "trees", pace = 110, amount = 700, far = 1400 },
  gold = { name = "gold", pace = 130, amount = 700, far = 1400 },
}
local FORAGE_EVERY = 2 * SECOND -- each town center finds one food this often, so nobody is stuck for ever

-- Experience: one point for each piece gathered, plus this share of the cost of
-- what a colony builds, destroys or loses, in points per piece.
local BUILD_POINTS, FIGHT_POINTS = 1, 1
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

local TEAM_NAMES = { "blue", "red" } -- as the pictures are called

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

local FLOODS_PER_TICK = 1

local fields = {}        -- in no special order: { goal, version, used, steps }
local field_by_goal = {}
local floods_left = 0
local thing_by_id = {}
local field_to
do -- a file may have 200 local names, so this keeps its own

local FIELDS_KEPT = 48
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

-- A goal is a cell, or the negative id of a building or resource to stand next to.
-- Returns nil if there was no time for it in this tick.
function field_to(goal)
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
-- Entities are only pictures here, and nothing in the rules depends on them. The pictures
-- are in art.png, which ART.md describes. What stands on the map has its y as its
-- layer, so that whatever is further down covers what is behind it.

local GROUND, PATCHES, RINGS, OVER_MAP = -300, -200, -100, 400

local looks = {}         -- entities of each thing, by id
local poses = {}         -- how each unit moves its legs and arms, by id
local POSES = 7          -- pictures for each of 4 directions: standing, 4 steps, 2 strikes
local BODY, FEET = 32, 23 -- the size of a unit's picture, and how far down in it the feet are
-- How far a building's picture reaches over the left and the top of its place, and its size.
local PICTURES = {
  town = { left = 4, up = 9, w = 48, h = 46 },
  house = { left = 2, up = 6, w = 24, h = 26 },
  barracks = { left = 1, up = 5, w = 32, h = 34 },
  farm = { left = 1, up = 4, w = 32, h = 34 },
}
local PUFF = 16

local function turn_to(unit, dx, dy)
  poses[unit.id].direction = floor(math.atan(dy, dx) / (math.pi / 2) + 0.5) % 4
end

local function show_unit(unit, dx, dy)
  local look, pose, x, y = looks[unit.id], poses[unit.id], unit.x, unit.y
  local body = look.body
  body.x, body.y, body.layer = x - BODY / 2, y - FEET, y
  if look.bar then look.bar.x, look.bar.y = x - 5, y - (unit.kind == "cavalry" and 24 or 17) end
  if look.ring then look.ring.x, look.ring.y = x - 8, y - 5 end
  if look.cover then look.cover.x, look.cover.y, look.cover.layer = x - 8, y - 12, y + 1 end
  local distance = sqrt(dx * dx + dy * dy)
  if distance > 0.15 then
    pose.walked, pose.moved = pose.walked + distance, state.tick
    if state.tick >= pose.turn_at then
      turn_to(unit, dx, dy)
      pose.turn_at = state.tick + 8 -- in a crowd it would turn all the time
    end
  end
end

-- `busy` is what a settler works on now, if it does.
local function animate(unit, busy)
  local pose = poses[unit.id]
  local step = 0
  if pose.struck and state.tick - pose.struck < 24 then
    step = state.tick - pose.struck < 9 and 5 or 6
  elseif state.tick - pose.moved < 3 then
    step = 1 + floor(pose.walked / 3.2) % 4
  elseif busy then
    if (state.tick + unit.id * 7) % 60 == 0 then turn_to(unit, busy.x - unit.x, busy.y - unit.y) end
    step = (state.tick + unit.id * 7) % 50 < 32 and 5 or 6
  end
  local frame = pose.direction * POSES + step
  if frame ~= pose.frame then
    pose.frame = frame
    looks[unit.id].body.frame = frame
  end
end

-- A bar on a thing, `share` full.
local function show_bar(thing, slot, share, color, below)
  local look = looks[thing.id]
  local width = thing.columns and thing.columns * CELL - 4 or 10
  if not look[slot] then
    look[slot] = create("f" .. slot .. thing.id, {
      x = thing.x - width / 2, y = thing.y + (thing.columns and thing.rows * CELL / 2 - below or -17),
      w = width, h = thing.columns and 2.5 or 1.5, layer = OVER_MAP,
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
  if not thing.columns or not thing.done then return end
  -- One fire at half its health, and more later.
  local look, size = looks[thing.id], thing.columns * CELL
  for i, limit in ipairs({ 0.6, 0.4, 0.2 }) do
    if share < limit and not look["fire" .. i] then
      look["fire" .. i] = create("h" .. thing.id .. "_" .. i, {
        x = thing.x + ({ 0, -0.3, 0.28 })[i] * size - 6, y = thing.y + ({ 0, 0.2, 0.12 })[i] * size - 16,
        w = 12, h = 16, sprite = "fire", frame = i * 2 - 1, layer = thing.y + size / 2,
      })
    end
  end
end

local function show_cover(unit)
  local look = looks[unit.id]
  if unit.covered and not look.cover then
    look.cover = create("j" .. unit.id, {
      x = unit.x - 8, y = unit.y - 12, w = 16, h = 16, sprite = "cover", layer = unit.y + 1,
    })
  elseif look.cover and not unit.covered then
    remove(look.cover)
    look.cover = nil
  end
end

local function forget_look(id)
  for _, entity in pairs(looks[id]) do remove(entity) end
  looks[id], poses[id] = nil, nil
end

-- A picture that goes away by itself. Its frames, if it has more than one, fill its time.
local function show_for(ticks, frames, fields)
  local id = state.last_shot + 1
  state.last_shot = id
  create("g" .. id, fields)
  state.shots[#state.shots + 1] = { id = id, start = state.tick, stop = state.tick + ticks, frames = frames }
end

local function show_smoke(x, y, ticks)
  show_for(ticks, 5, { x = x - PUFF / 2, y = y - PUFF / 2, w = PUFF, h = PUFF, vy = -0.12, vx = 0.06, sprite = "smoke", layer = OVER_MAP })
end

-- `high` is how far above the ground the gun is.
local function show_shot(from, to, high)
  local dx, dy = to.x - from.x, to.y - from.y
  local distance, ticks = max(1, sqrt(dx * dx + dy * dy)), 6
  local x, y = from.x + dx / distance * 9, from.y - high + dy / distance * 7
  show_smoke(x, y, 40)
  show_for(ticks, 1, {
    x = x - 3, y = y - 3, w = 6, h = 6, sprite = "ball", layer = OVER_MAP,
    vx = (to.x - x) / ticks, vy = (to.y - 4 - y) / ticks,
  })
end

local function clear_old_shots(all)
  local kept = {}
  for _, shot in ipairs(state.shots) do
    if all or state.tick >= shot.stop then
      remove(entities["g" .. shot.id])
    else
      kept[#kept + 1] = shot
      if shot.frames > 1 and state.tick % 4 == 0 then
        entities["g" .. shot.id].frame = (state.tick - shot.start) * shot.frames // (shot.stop - shot.start)
      end
    end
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

---------------------------------------------------------------------- THINGS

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

local function workers_of(building)
  local count = 0
  for _, unit in ipairs(state.units) do
    if unit.order == "gather" and unit.target == building.id then count = count + 1 end
  end
  return count
end

-- Can this settler start to work in this building?
local function takes_worker(building, unit)
  local rule = BUILDINGS[building.kind]
  return rule.gives ~= nil and building.done and building.team == unit.team and building.health > 0
    and workers_of(building) < rule.workers
end

-- `order` is "gather", "build" or "attack". Returns how many found no room: a farm takes
-- only so many, and the others go on with what they did.
local function give(units, order, target)
  local pace, refused = slowest(units), 0
  for _, unit in ipairs(units) do
    if order == "gather" and target.columns and target.team and unit.target ~= target.id
      and not takes_worker(target, unit) then
      refused = refused + 1
    else
      unit.order, unit.target, unit.foe, unit.pace = order, target.id, nil, pace
      if order == "gather" then unit.job = target.team and BUILDINGS[target.kind].gives or target.kind end
    end
  end
  return refused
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

local move_units
do -- a file may have 200 local names, so this keeps its own

local SPACE = 9          -- units closer than this push each other apart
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

function move_units(units)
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
        local dx, dy = x - unit.x, y - unit.y
        unit.x, unit.y = x, y
        show_unit(unit, dx, dy)
      end
    end
  end
end

end

---------------------------------------------------------- WORK AND FIGHTING

local act, find_source
do -- a file may have 200 local names, so this keeps its own

-- Walks a unit until it is within `reach` of a thing. True once it is.
local function approach(unit, thing, reach, speed)
  local distance, x, y = reach_to(unit, thing)
  if distance <= reach then return true end
  local goal = thing.columns and -thing.id or open_cell_near(x, y)
  if not head_for(unit, goal, x, y, speed) then unit.order, unit.foe = "idle", nil end
  return false
end

-- The nearest place to a position where this settler can get some kind of goods.
function find_source(unit, kind, x, y)
  local node = nearest(state.nodes, x, y, function(other) return other.kind == kind end)
  local farm = nearest(state.buildings, x, y, function(building)
    return BUILDINGS[building.kind].gives == kind and takes_worker(building, unit)
  end)
  if not node or not farm then return node or farm end
  return distance_between(farm, { x = x, y = y }) < distance_between(node, { x = x, y = y }) and farm or node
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
  unit.work = unit.work + bonus(unit.team, "gathering")
  if unit.work < rule.pace then return end
  unit.work = unit.work - rule.pace
  earn(state.sides[unit.team], unit.job, 1)
  add_points(unit.team, 1)
  if node.team then node.made = (node.made or 0) + 1 return end
  node.amount = node.amount - 1
  if node.amount == 0 then
    remove_node(node)
    emit("used up")
  elseif node.amount % 20 == 0 then
    -- What is left shows as how much of its place it fills.
    local body, share = looks[node.id].body, 0.5 + 0.5 * node.amount / node.full
    local wood = node.kind == "wood"
    body.w, body.h = (wood and 40 or 32) * share, (wood and 42 or 28) * share
    body.x, body.y = node.x - (wood and 16 or 14) * share, node.y - (wood and 28 or 16) * share
  end
end

local function finish_building(building)
  building.done = true
  hide_bar(building, "work")
  looks[building.id].body.frame = 2
  add_points(building.team, floor(worth(BUILDINGS[building.kind].cost) * BUILD_POINTS))
  tell(building.team, "The " .. BUILDINGS[building.kind].name .. " is ready.")
  emit("built " .. building.kind)
end

local function build(unit)
  local building = thing_by_id[unit.target]
  if not building or building.done or building.health <= 0 then
    -- Those who built a farm work there. Others go back to what they gathered before.
    if building and takes_worker(building, unit) then
      give({ unit }, "gather", building)
    else
      unit.order, unit.target = unit.job and "gather" or "idle", nil
    end
    return
  end
  if not approach(unit, building, 11, UNITS.settler.speed) then return end
  local rule = BUILDINGS[building.kind]
  building.work = building.work + 1
  building.health = min(rule.health, building.health + rule.health * 0.9 / rule.time)
  if building.work % 15 == 0 then
    show_bar(building, "work", building.work / rule.time, "#ffffff", 9)
    if building.work > rule.time / 2 then looks[building.id].body.frame = 1 end
  end
  if building.work >= rule.time then finish_building(building) end
end

local function strike(unit, foe, x, y)
  local rule = UNITS[unit.kind]
  unit.reload = rule.reload
  poses[unit.id].struck = state.tick
  turn_to(unit, x - unit.x, y - unit.y)
  if rule.range > 20 then show_shot(unit, { x = x, y = y }, 5) end
  local damage = rule.damage * (rule.strong[foe.columns and "building" or foe.kind] or 1)
  if foe.columns then
    damage = damage * (state.tick < SIEGE_TIME and EARLY_SHARE
      or 1 + SIEGE_GROWTH * (state.tick - SIEGE_TIME) / (60 * SECOND))
  end
  hurt(foe, damage, unit)
end

local LEASH = 120        -- how far an idle soldier chases from its post

-- The nearest enemy that a soldier would turn on by itself.
local function find_foe(unit)
  local sight = UNITS[unit.kind].sight
  local best, best_distance = nil, sight * sight
  for _, other in ipairs(state.units) do
    if other.team ~= unit.team and not other.covered then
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
    show_cover(unit)
    local side = state.sides[unit.team]
    if covered and state.tick >= side.next_alarm then
      side.next_alarm = state.tick + 10 * SECOND
      tell(unit.team, "Enemy soldiers! Settlers near your town center take cover.")
    end
    if covered then emit("cover") end
  end
end

function act(unit)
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
  elseif unit.kind ~= "settler" or order == "attack" then
    fight(unit)
  end
end

end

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

-------------------------------------------------------------------- CHARTER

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
    if left % 10 == 0 then show_bar(town, "work", 1 - left / TOWNSHIP.time, "#ffd977", 9) end
    return
  end
  hide_bar(town, "work")
  side.charter, side.advancing = side.advancing.charter, nil
  -- Soldiers who are here already gain the same share.
  for _, unit in ipairs(state.units) do
    if unit.team == team and unit.kind ~= "settler" then unit.health = unit.health * bonus(team, "health") end
  end
  if team == PLAYER then
    say("You are a Township now: " .. CHARTERS[side.charter].text .. ". You can build farms.")
  else
    say("The rival is a Township now: its " .. CHARTERS[side.charter].text .. ".")
  end
  emit("charter " .. side.charter)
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
  run_charter(building.team, building)
  if state.tick % FORAGE_EVERY == 0 then earn(state.sides[building.team], "food", 1) end
  if building.reload > 0 then building.reload = building.reload - 1 return end
  if state.tick % 10 ~= 0 then return end
  local foe = nearest(state.units, building.x, building.y, function(unit) return unit.team ~= building.team end)
  if foe and distance_between(building, foe) <= GUN.range then
    local covered = 0
    for _, unit in ipairs(state.units) do
      if unit.team == building.team and unit.covered then covered = covered + 1 end
    end
    building.reload = floor(GUN.reload / (1 + COVER.gun * covered))
    show_shot(building, foe, 24)
    hurt(foe, GUN.damage, building)
  end
end

-- Buildings keep one open cell around them, so they can never close off a way.
local function can_place(kind, column, row)
  return box_is_open(box_at(column, row, BUILDINGS[kind].size), 1)
end

-- Can the colony pay for a building and have one more? If not, also why not.
local function can_build(team, kind)
  local side, rule = state.sides[team], BUILDINGS[kind]
  if rule.charter and not side.charter then return false, "A " .. rule.name .. " needs a Township. Tap CHARTER." end
  local count = 0
  for _, building in ipairs(state.buildings) do
    if building.team == team and building.kind == kind then count = count + 1 end
  end
  if count >= (rule.most or math.huge) then return false, "You have " .. count .. " " .. rule.name .. "s, the most there can be." end
  local ok, missing = can_pay(side, rule.cost)
  if not ok then return false, "Not enough " .. missing .. " for a " .. rule.name .. "." end
  return true
end

-- Pays for a building and sends settlers to build it.
local function place(team, kind, column, row, settlers)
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
local ARMY_AT_START, ONE_MORE = 5, 170 * SECOND
-- It leaves this share of its soldiers at home, and calls its raiders back when more
-- soldiers than that stand at its door.
local GUARD = 0.25
local PEACE = 4 * 60 * SECOND  -- it does not attack before this
local CHARTER_AT = { settlers = 10, soldiers = 5 }
local OVERWHELMING = 1.5       -- with this many times the enemy's soldiers it attacks at once
local NEAR_HOME = 170          -- resources within this are at home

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
    if column and builder then place(team, kind, column, row, { builder }) end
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
  elseif not threat and state.tick > PEACE and (#home - guards >= min(brain.wave, FIRST_WAVE + 2 + defenders)
    or #home - guards >= 4 and #soldiers >= OVERWHELMING * defenders) then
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

Rival.THINK_EVERY = THINK_EVERY
Rival.think = think
Rival.new_brain = new_brain
Rival.count_people = count_people
Rival.find_place = find_place
Rival.needs_farm = needs_farm
Rival.far_picker = far_picker
Rival.saves_for_charter = saves_for_charter
Rival.choose_charter = choose_charter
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
local BUILD_ORDER = { "house", "barracks", "farm" }

local PANEL = 1000                       -- the layer of the bars. What is on them goes above
local INK, FAINT, PAPER_INK = "#f7eed6", "#a89c82", "#3a2614"

local function label(name, x, y, w, h, color, layer)
  return create(name, { x = x, y = y, w = w, h = h, color = color, text = " ", layer = layer or PANEL + 4 })
end
local function picture(name, sprite, x, y, w, h, layer)
  return create(name, { x = x, y = y, w = w, h = h, sprite = sprite, layer = layer })
end

picture("a_ground", "grass", 0, 0, screen.w, screen.h, GROUND)
picture("a_top", "board", 0, 0, screen.w, TOP, PANEL)
picture("a_low", "board", 0, BAR, screen.w, screen.h - BAR, PANEL)
for i, y in ipairs({ TOP - 1, BAR }) do
  create("a_line" .. i, { x = 0, y = y, w = screen.w, h = 1, color = "#c79a4b", layer = PANEL + 1 })
end
create("h_barback", { x = 510, y = 4, w = 122, h = 8, color = "#1a120b", layer = PANEL + 1 })
create("h_bar", { x = 511, y = 5, w = 0, h = 6, color = "#5f9be8", layer = PANEL + 2 })
local box_edges = {}
for i = 1, 4 do
  box_edges[i] = create("h_box" .. i, { x = 0, y = 0, w = 0, h = 0, color = "#ffffff", visible = false, layer = OVER_MAP + 1 })
end
local plot = create("h_plot", { x = 0, y = 0, w = 0, h = 0, sprite = "plot", visible = false, layer = OVER_MAP })
local ghost = create("h_ghost", { x = 0, y = 0, w = 0, h = 0, sprite = "house_blue", visible = false, layer = OVER_MAP + 1 })
local mark = create("h_mark", { x = 0, y = 0, w = 16, h = 8, sprite = "ring", visible = false, layer = RINGS })
local top_labels = {
  food = label("u_food", 20, 3, 44, 10, INK),
  wood = label("u_wood", 86, 3, 44, 10, INK),
  gold = label("u_gold", 152, 3, 44, 10, INK),
  people = label("u_people", 218, 3, 44, 10, INK),
  time = label("u_time", 300, 3, 40, 10, FAINT),
  points = label("u_points", 416, 3, 90, 9, "#a9cbff"),
}
for i, name in ipairs({ "food", "wood", "gold", "people" }) do
  picture("u_good" .. i, "good_" .. name, i * 66 - 62, 0, 16, 16, PANEL + 2)
end
local countdown_back = picture("h_countdown", "board", 150, TOP + 4, 340, 16, PANEL)
local countdown = label("u_countdown", 156, TOP + 7, 328, 10, "#ffd977")
local message = label("u_message", 4, BAR + 3, screen.w - 8, 10, INK)
local paper = picture("y_paper", "scroll", 110, 66, 420, 200, PANEL + 10)
local big = label("z_big", 150, 82, 340, 42, PAPER_INK, PANEL + 11)
local lines = {}
for i = 1, 4 do lines[i] = label("z_line" .. i, 136, 118 + i * 24, 368, 13, PAPER_INK, PANEL + 11) end

local buttons = {}
for i = 1, 10 do
  local x = (i - 1) * BUTTON_W + 2
  buttons[i] = {
    back = picture("h_button" .. i, "button", x, BUTTON_Y, BUTTON_W - 4, BUTTON_H, PANEL + 2),
    icon = picture("i_icon" .. i, "icon_house", x + 3, BUTTON_Y + 2, 20, 24, PANEL + 3),
    title = label("u_title" .. i, x + 3, BUTTON_Y + 26, BUTTON_W - 10, 8, INK),
    note = label("u_note" .. i, x + 24, BUTTON_Y + 5, 33, 8, FAINT),
    more = label("u_more" .. i, x + 24, BUTTON_Y + 14, 33, 8, FAINT),
  }
end

-- Only what differs is written, because most of it stays the same for long.
local function set(entity, key, value)
  if entity[key] ~= value then entity[key] = value end
end

-- A price fits on two lines, because nothing costs three goods.
local function price(cost)
  local parts = {}
  for _, good in ipairs(GOODS) do
    if cost[good] then parts[#parts + 1] = cost[good] .. " " .. good end
  end
  return parts[1], parts[2]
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
      look.ring = picture("d" .. unit.id, "ring", unit.x - 8, unit.y - 5, 16, 8, RINGS)
    elseif look.ring and not wanted then
      remove(look.ring)
      look.ring = nil
    end
  end
  for _, building in ipairs(state.buildings) do
    local look, wanted = looks[building.id], building.id == state.building
    if wanted and not look.ring then
      local size = building.columns * CELL + 20
      look.ring = picture("d" .. building.id, "plot", building.x - size / 2, building.y - size / 2, size, size, RINGS)
    elseif look.ring and not wanted then
      remove(look.ring)
      look.ring = nil
    end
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

local function show_mark(x, y, danger)
  mark.x, mark.y, mark.frame, mark.visible = x - 8, y - 4, danger and 1 or 0, true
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
      if thing.covered then
        say("Settlers near their town center take cover until " .. COVER.ends // (60 * SECOND) .. ":00.")
      else
        give(units, "attack", thing)
        show_mark(x, y, true)
      end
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
      show_mark(x, y)
    elseif BUILDINGS[thing.kind].gives and #settlers > 0 then
      if give(settlers, "gather", thing) > 0 then
        say("A " .. BUILDINGS[thing.kind].name .. " takes " .. BUILDINGS[thing.kind].workers .. " settlers. The others go on as before.")
      end
      show_mark(x, y)
    else
      select_units({})
      state.building = thing.id
      draw_selection()
    end
  elseif thing and #settlers > 0 then
    give(settlers, "gather", thing)
    show_mark(x, y)
  elseif #units > 0 then
    go_to(units, x, y)
    show_mark(x, y)
  elseif building then
    building.rally = { x = x, y = y, node = thing and thing.id, kind = thing and thing.kind }
    show_mark(x, y)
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
  if ok then state.placing, state.page = nil, "train" else say(why) end
end

local menu
do -- what the buttons say and do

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
  local ok, why = can_build(PLAYER, kind)
  if ok then state.placing = kind else say(why) end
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
  retreat(soldiers)
  say("Your soldiers walk home without fighting.")
end

local function has_soldiers_selected()
  for _, unit in ipairs(selected_units()) do
    if unit.kind ~= "settler" then return true end
  end
  return false
end

local function turn_page()
  state.page, state.placing = state.page == "train" and "build" or "train", nil
end

-- The button for the charter, and the two wide ones to choose with.
local function charter_button(side)
  if side.charter then
    return { title = CHARTERS[side.charter].name, note = "your", more = "charter", icon = "icon_" .. side.charter, ready = true,
      run = function() say("Your charter: " .. CHARTERS[side.charter].text .. ".") end }
  end
  if side.advancing then
    return { title = "CHARTER", note = "ready in", more = (side.advancing.at - state.tick) // SECOND + 1 .. " s", icon = "icon_charter",
      run = function() say("The town center trains nobody until then.") end }
  end
  local one, two = price(TOWNSHIP.cost)
  local ok = can_pay(side, TOWNSHIP.cost)
  return { title = "CHARTER", note = one, more = two, icon = "icon_charter", ready = ok, special = ok,
    run = function() state.choosing, state.placing = "charter", nil end }
end

local function charter_choices()
  local list = {}
  for i, charter in ipairs(CHARTER_ORDER) do
    local ok = can_advance(PLAYER)
    list[i * 2] = {
      title = CHARTERS[charter].name, note = CHARTERS[charter].lines[1], more = CHARTERS[charter].lines[2], icon = "icon_" .. charter, wide = true, ready = ok, special = ok,
      run = function()
        local done, why = advance(PLAYER, charter)
        if done then state.choosing, state.page = nil, "train" else say(why) end
      end,
    }
  end
  list[10] = { title = "LATER", note = "", ready = true, run = function() state.choosing = nil end }
  return list
end

-- What the ten buttons are now: title, note, whether it can be used, and what it does.
function menu()
  local side = state.sides[PLAYER]
  if state.choosing == "charter" then return charter_choices() end
  if state.choosing and side.offer then
    local people, room = population(PLAYER)
    local list = {}
    for choice, number in ipairs(side.offer) do
      local card = CARDS[number]
      list[choice * 2] = {
        title = card.name, wide = true,
        icon = card.units and "icon_" .. card.units[1] or card.goods.food and "good_food" or card.goods.wood and "good_wood" or "good_gold",
        note = card.units and "arrives in 8 s, needs " .. #card.units .. " room" or "arrives in 8 s",
        ready = not card.units or people + #card.units <= room,
        special = not card.units or people + #card.units <= room,
        run = function()
          local ok, why = take_card(PLAYER, choice)
          if ok then state.choosing = nil else say(why) end
        end,
      }
    end
    list[10] = { title = "LATER", note = "", ready = true, run = function() state.choosing = nil end }
    return list
  end
  local list, building_page = {}, state.page == "build"
  for i, kind in ipairs(building_page and {} or UNIT_ORDER) do
    local waiting, trainer = 0, false
    for _, building in ipairs(state.buildings) do
      if building.team == PLAYER then
        trainer = trainer or building.done and building.kind == (kind == "settler" and "town" or "barracks")
        for _, other in ipairs(building.queue) do if other == kind then waiting = waiting + 1 end end
      end
    end
    if kind == "settler" and side.advancing then trainer = false end
    local one, two = price(UNITS[kind].cost)
    list[i] = {
      title = UNITS[kind].name:upper() .. (waiting > 0 and " +" .. waiting or ""), icon = "icon_" .. kind,
      ready = trainer and can_pay(side, UNITS[kind].cost), note = one, more = two,
      run = function() train_anywhere(kind) end,
    }
  end
  if building_page then
    for i, kind in ipairs(BUILD_ORDER) do
      local chosen, locked = state.placing == kind, BUILDINGS[kind].charter and not side.charter
      list[i] = {
        title = chosen and "CANCEL" or BUILDINGS[kind].name:upper(), special = chosen, icon = "icon_" .. kind,
        note = locked and "needs a" or (price(BUILDINGS[kind].cost)), more = locked and "Township" or nil,
        ready = can_build(PLAYER, kind), run = function() start_placing(kind) end,
      }
    end
    list[6] = charter_button(side)
  end
  list[7] = { title = "ARMY", note = "select", more = "all", icon = "icon_army", ready = true, run = select_army }
  if has_soldiers_selected() then
    list[8] = { title = "RETREAT", note = "go", more = "home", icon = "icon_retreat", ready = true, run = pull_back }
  else
    list[8] = { title = "IDLE", note = "select", more = "settlers", icon = "icon_idle", ready = true, run = select_idle }
  end
  if building_page then
    list[9] = { title = "TRAIN", note = "back to", more = "people", icon = "icon_train", ready = true, run = turn_page }
  else
    -- It shines when there is something new to find behind it.
    local new = not side.charter and not side.advancing and can_pay(side, TOWNSHIP.cost)
    list[9] = { title = "BUILD", note = new and "charter" or "houses", more = new and "ready!" or "and more", icon = "icon_build", ready = true, special = new, run = turn_page }
  end
  list[10] = {
    title = "SHIPMENT", icon = "icon_ship", note = side.offer and "ready!" or floor(100 * side.points / points_needed(side)) .. "%",
    ready = side.offer ~= nil, special = side.offer ~= nil,
    run = function()
      if side.offer then state.choosing, state.placing = "shipment", nil else say("Gather, build and fight to fill the blue bar.") end
    end,
  }
  return list
end

Screen.select_army = select_army
Screen.select_idle = select_idle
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
  if state.choosing == "charter" then
    return "A Township has room for " .. MOST_PEOPLE .. " people and can build farms. It costs " .. TOWNSHIP.cost.food .. " food, "
      .. TOWNSHIP.cost.gold .. " gold and " .. TOWNSHIP.time // SECOND .. " s without new settlers."
  end
  if state.placing then
    return "Press on the map to aim, and let go to build the " .. BUILDINGS[state.placing].name .. "."
  end
  local building = state.building and thing_by_id[state.building]
  if building then
    local text = BUILDINGS[building.kind].name .. ", health " .. floor(building.health)
    if BUILDINGS[building.kind].gives and building.done then
      return text .. ". Settlers at work: " .. workers_of(building) .. " of " .. BUILDINGS[building.kind].workers .. ". Select settlers and tap it to send them."
    end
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
  for _, good in ipairs(GOODS) do set(top_labels[good], "text", tostring(side.stock[good])) end
  local people, room = population(PLAYER)
  set(top_labels.people, "text", people .. "/" .. room)
  set(top_labels.people, "color", people >= room and "#ffb08a" or INK)
  set(top_labels.time, "text", clock())
  set(top_labels.points, "text", "SHIPMENT " .. side.shipments + 1)
  set(entities.h_bar, "w", side.offer and 120 or 120 * min(1, side.points / points_needed(side)))
  set(message, "text", state.tick < state.message_until and state.message or describe_selection())
  local hopeless = state.hopeless
  set(countdown, "visible", hopeless ~= nil)
  set(countdown_back, "visible", hopeless ~= nil)
  if hopeless then
    local left = max(0, hopeless.since + GIVE_UP.time - state.tick + SECOND - 1) // SECOND
    set(countdown, "text", hopeless.team == PLAYER
      and "Your colony gives up in " .. left .. " s, unless it has " .. hopeless.needs .. " people."
      or "The rival gives up in " .. left .. " s, unless it has " .. hopeless.needs .. " people.")
    set(countdown, "color", hopeless.team == PLAYER and "#ffb08a" or "#ffd977")
  end
  local list = menu()
  for i, button in ipairs(buttons) do
    local item = list[i]
    local x = (i - 1) * BUTTON_W + 2
    set(button.back, "visible", item ~= nil)
    set(button.icon, "visible", item ~= nil and item.icon ~= nil)
    if item then
      local width = BUTTON_W - 4
      -- A wide button also covers the place on its left.
      if item.wide then x, width = x - BUTTON_W, 2 * BUTTON_W - 4 end
      set(button.back, "sprite", item.wide and "wide" or "button")
      set(button.back, "frame", item.special and 1 or item.ready and 0 or 2)
      set(button.back, "x", x)
      set(button.back, "w", width)
      if item.icon then
        local good = item.icon:find("^good") ~= nil
        set(button.icon, "sprite", item.icon)
        set(button.icon, "x", x + 3)
        set(button.icon, "w", good and 16 or item.icon == "icon_ship" and 32 or 20)
        set(button.icon, "h", good and 16 or 24)
      end
      set(button.title, "x", x + 3)
      set(button.title, "w", width - 6)
      local left = item.icon == "icon_ship" and 34 or item.icon and 24 or 3
      set(button.note, "x", x + left)
      set(button.note, "w", width - left - 3)
      set(button.more, "x", x + left)
      set(button.more, "w", width - left - 3)
      set(button.title, "color", item.ready and INK or FAINT)
      set(button.note, "color", item.ready and "#e6cf9a" or FAINT)
      set(button.more, "color", item.ready and "#e6cf9a" or FAINT)
    end
    set(button.title, "text", item and item.title or " ")
    set(button.note, "text", item and item.note ~= "" and item.note or " ")
    set(button.more, "text", item and item.more or " ")
  end
  for _, building in ipairs(state.buildings) do
    local look = looks[building.id]
    for i = 1, 3 do
      if look["fire" .. i] then look["fire" .. i].frame = (state.tick // 6 + i * 2) % 6 end
    end
  end
end

local function draw_drag(x, y)
  local press = state.press
  for _, edge in ipairs(box_edges) do edge.visible = press.dragged == true and not state.placing end
  if state.placing then
    local size = BUILDINGS[state.placing].size
    local column, row = box_under(state.placing, x, y)
    local picture = PICTURES[state.placing]
    local left, up = (column - 1) * CELL, TOP + (row - 1) * CELL
    plot.x, plot.y, plot.w, plot.h, plot.visible = left, up, size * CELL, size * CELL, true
    plot.frame = can_place(state.placing, column, row) and 0 or 1
    ghost.sprite, ghost.frame = state.placing .. "_" .. TEAM_NAMES[PLAYER], 2
    ghost.x, ghost.y, ghost.visible = left - picture.left, up - picture.up, plot.frame == 0
    ghost.w, ghost.h = picture.w, picture.h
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
  ghost.visible, plot.visible = false, false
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
  big.visible, paper.visible = title ~= nil, title ~= nil
  big.text = title or " "
  local words = { ... }
  for i, line in ipairs(lines) do
    line.visible = words[i] ~= nil
    line.text = words[i] or " "
  end
end

Screen.draw = draw
Screen.read_pointer = read_pointer
Screen.hide_drag = hide_drag
Screen.show_words = show_words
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
  scatter(3, two, two, 3, 15, 4, 9, 2, nodes("food", NODES.food.amount))
  scatter(3, two, two, 3, 15, 20, 25, 2, nodes("wood", NODES.wood.amount))
  scatter(2, two, two, 2, 4, 9, 19, 2, nodes("gold", NODES.gold.amount))
  scatter(1, two, two, 21, 30, 2, 9, 2, nodes("gold", NODES.gold.far))
  scatter(2, two, two, 19, 30, 1, 28, 2, nodes("food", NODES.food.far))
  scatter(1, two, two, 19, 30, 18, 28, 2, nodes("wood", NODES.wood.far))
  scatter(6, { 2, 4 }, { 2, 5 }, 18, 30, 1, 27, 2, function(box)
    local rock = add_box({ kind = "rock", rock = true }, box)
    state.rocks[#state.rocks + 1] = rock
    local name = "rocks" .. rock.columns .. "x" .. rock.rows
    looks[rock.id] = { body = draw_box(rock, name, 3, 5, rock.columns * CELL + 6, rock.rows * CELL + 6) }
  end)
end

-- Patches of other grass, flowers and stones. They come from the map itself and not from
-- `random`, so that a match does not depend on what it looks like.
local PATCHES_SHOWN, TUFTS_SHOWN = 16, 90
local function make_scenery()
  local seed = 1
  for _, node in ipairs(state.nodes) do seed = (seed * 31 + node.column * 64 + node.row) % 1000003 end
  local function pick(count) -- from 0 to count - 1
    seed = (seed * 1103 + 12345) % 1000003
    return seed // 7 % count
  end
  for i = 1, PATCHES_SHOWN + TUFTS_SHOWN do
    if exists("k" .. i) then remove(entities["k" .. i]) end
    local x, y = pick(screen.w), TOP + pick(ROWS * CELL)
    if i <= PATCHES_SHOWN then
      create("k" .. i, { x = x - 56, y = y - 40, w = 112, h = 80, sprite = "meadow", frame = pick(3), layer = PATCHES })
    elseif ground[cell_at(x, y)] == OPEN then
      create("k" .. i, { x = x - 6, y = y - 6, w = 12, h = 12, sprite = "tuft", frame = pick(6), layer = PATCHES + 2 })
    end
  end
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
  state.selected, state.building, state.placing, state.choosing, state.page = {}, nil, nil, nil, "train"
  state.message, state.message_until, state.mark_until = "", 0, 0
  state.last_tap = nil
  state.anyone_died, state.winner, state.hopeless = false, nil, nil
  state.rival_awake = true -- tests turn this off to have the map to themselves
  fields, field_by_goal = {}, {}
  make_map()
  make_scenery()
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

-- A colony with too few people for too long gives up. Returns it, if one does now.
-- `state.hopeless` is what the countdown shows.
local function who_gives_up()
  local share
  for _, rule in ipairs(GIVE_UP) do if state.tick >= rule.from then share = rule.share end end
  if not share then return end
  local people = { 0, 0 }
  for _, unit in ipairs(state.units) do people[unit.team] = people[unit.team] + 1 end
  local few = people[PLAYER] < people[RIVAL] and PLAYER or RIVAL
  local needs = math.ceil(people[3 - few] * share)
  if people[few] >= needs then state.hopeless = nil return end
  if not state.hopeless or state.hopeless.team ~= few then
    state.hopeless = { team = few, since = state.tick }
    emit("hopeless")
  end
  state.hopeless.needs = needs
  if state.tick - state.hopeless.since >= GIVE_UP.time then return few end
end

local function finish(winner, gave_up)
  state.phase, state.winner, state.wait = "over", winner, SECOND
  state.choosing, state.placing, state.press, state.hopeless = nil, nil, nil, nil
  Screen.hide_drag()
  clear_old_shots(true) -- the engine would keep moving them
  Screen.draw() -- without the countdown
  local time = Screen.clock()
  emit(winner == PLAYER and "win" or "lose")
  if gave_up then emit("give up") end
  if winner == PLAYER then
    Screen.show_words("VICTORY", (gave_up and "The rival gave up after " or "The rival town center fell after ") .. time .. ".", "Tap to play again.")
  else
    Screen.show_words("DEFEAT", (gave_up and "Your colony had too few people left and gave up after " or "Your town center fell after ") .. time .. ".", "Tap to play again.")
  end
end

local function run_match()
  state.tick = state.tick + 1
  floods_left = FLOODS_PER_TICK
  Screen.read_pointer()
  if input.pressed("a") then Screen.select_army() end
  if input.pressed("b") then Screen.select_idle() end
  if state.tick == SIEGE_TIME then say("Settlers no longer take cover, and buildings now fall faster and faster.") end
  if state.rival_awake and state.tick % Rival.THINK_EVERY == 0 then Rival.think(RIVAL) end
  for _, building in ipairs(state.buildings) do run_building(building) end
  for _, unit in ipairs(state.units) do act(unit) end
  move_units(state.units)
  clear_old_shots()
  bury_the_dead()
  for _, unit in ipairs(state.units) do
    local busy = not unit.covered and (unit.order == "gather" or unit.order == "build") and thing_by_id[unit.target]
    animate(unit, busy)
  end
  -- Nothing below may run without both town centers.
  if not town_of(PLAYER) then return finish(RIVAL) end
  if not town_of(RIVAL) then return finish(PLAYER) end
  local quitter = who_gives_up()
  if quitter then return finish(3 - quitter, true) end
  run_shipments(PLAYER)
  run_shipments(RIVAL)
  if state.tick >= state.mark_until and Screen.mark.visible then Screen.mark.visible = false end
  if state.tick % 6 == 0 then Screen.draw() end
end

-- What tests and simulated players may use. A test cannot see local names.
smolony = {
  UNITS = UNITS, BUILDINGS = BUILDINGS, CARDS = CARDS, add_unit = add_unit, add_building = add_building,
  add_points = add_points, population = population, can_place = can_place, thing = function(id) return thing_by_id[id] end, town_of = town_of,
  TOWNSHIP = TOWNSHIP, advance = advance, COVER = COVER, GIVE_UP = GIVE_UP, workers_of = workers_of,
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
