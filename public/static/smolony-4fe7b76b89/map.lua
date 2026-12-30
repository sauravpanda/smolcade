-- The ground, and the ways over it.

local Rules = require("rules")
local RIVER = Rules.RIVER
local abs, floor, max, min, sqrt = math.abs, math.floor, math.max, math.min, math.sqrt

-- The map is a grid of cells with a solid border. A cell is one number, so that
-- its neighbours are cell - 1, cell + 1, cell - STRIDE and cell + STRIDE.

local CELL, COLS, ROWS = 10, 120, 100
local WIDTH, HEIGHT = COLS * CELL, ROWS * CELL
local STRIDE = COLS + 2
local CELLS = STRIDE * (ROWS + 2)
local OPEN, SOLID = 1000000, 2000000
local LEFT_EDGE, RIGHT_EDGE = 4, WIDTH - 4
local TOP_EDGE, BOTTOM_EDGE = 4, HEIGHT - 4

local ground = {}        -- OPEN or SOLID for each cell
local kept_free = {}     -- cells at the fords, where people walk but nothing can stand
local map_version = 0    -- goes up when `ground` changes, so that old paths are redone

local function cell_of(column, row) return row * STRIDE + column + 1 end

local function cell_at(x, y)
  return (y // CELL + 1) * STRIDE + x // CELL + 2
end

local function cell_center(cell)
  cell = cell - 1
  return (cell % STRIDE - 1) * CELL + CELL / 2, (cell // STRIDE - 1) * CELL + CELL / 2
end

local function clear_ground()
  for cell = 1, CELLS do
    local column, row = (cell - 1) % STRIDE, (cell - 1) // STRIDE
    local inside = column >= 1 and column <= COLS and row >= 1 and row <= ROWS
    ground[cell], kept_free[cell] = inside and OPEN or SOLID, nil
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
      local cell = cell_of(column, row)
      if ground[cell] ~= OPEN or kept_free[cell] then return false end
    end
  end
  return true
end

-- The river. `state.river` has its middle for each row, and `state.landings` are in its fords.
local function add_river()
  for row, middle in ipairs(state.river) do
    local y, ford = (row - 0.5) * CELL, nil
    for _, place in ipairs(state.landings) do
      if abs(place.y - y) < RIVER.free_y then ford = place end
    end
    for column = 1, COLS do
      local x, cell = (column - 0.5) * CELL, cell_of(column, row)
      if ford and abs(x - ford.x) < RIVER.free_x then kept_free[cell] = true end
      if abs(x - middle) < RIVER.half and not (ford and abs(ford.y - y) < RIVER.ford) then ground[cell] = SOLID end
    end
  end
  map_version = map_version + 1
end

-- About how far it is to walk from one position to another: straight, or by way of a ford if the
-- river is between them.
local function way(x, y, to_x, to_y)
  local straight = sqrt((x - to_x) ^ 2 + (y - to_y) ^ 2)
  local here, there = state.river[max(1, min(ROWS, y // CELL + 1))], state.river[max(1, min(ROWS, to_y // CELL + 1))]
  if not here or (x < here) == (to_x < there) then return straight end
  local best
  for _, ford in ipairs(state.landings) do
    -- Who is as far up or down as the ford can cross without going to its middle.
    local cross = max(ford.y - RIVER.ford, min(ford.y + RIVER.ford, (y + to_y) / 2))
    local long = sqrt((x - ford.x) ^ 2 + (y - cross) ^ 2) + sqrt((to_x - ford.x) ^ 2 + (to_y - cross) ^ 2)
    if not best or long < best then best = long end
  end
  return best or straight
end

-- Is the way round so much longer that nobody would go there for a fight?
local function is_across(x, y, to_x, to_y)
  return way(x, y, to_x, to_y) > 1.5 * sqrt((x - to_x) ^ 2 + (y - to_y) ^ 2) + 40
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

-- Paths.

-- A field holds the number of steps to a goal from every cell, so any number of
-- units can share it. Each unit walks to the neighbouring cell with the fewest.

local FLOODS_PER_TICK = 1

local fields = {}        -- in no special order: { goal, version, used, steps }
local field_by_goal = {}
local floods_left = 0
local thing_by_id = {}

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

local SIGHT_LINE = 220   -- longer straight lines are not looked for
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

-- At the start of each tick, there is time for some new fields.
local function allow_floods() floods_left = FLOODS_PER_TICK end

-- For a new match.
local function forget_fields() fields, field_by_goal = {}, {} end

local function has_field(goal) return field_by_goal[goal] ~= nil end

-- Makes the ground and `thing_by_id` again from `state`. For simulated players: they have
-- a copy of `state`, but not of what this file keeps.
local function read_state()
  clear_ground()
  add_river()
  for id in pairs(thing_by_id) do thing_by_id[id] = nil end
  for _, list in ipairs({ state.units, state.buildings, state.nodes, state.rocks }) do
    for _, thing in ipairs(list) do
      thing_by_id[thing.id] = thing
      if thing.columns then set_ground(thing, SOLID) end
    end
  end
end

return {
  CELL = CELL, COLS = COLS, ROWS = ROWS, WIDTH = WIDTH, HEIGHT = HEIGHT, STRIDE = STRIDE, CELLS = CELLS, OPEN = OPEN,
  SOLID = SOLID, LEFT_EDGE = LEFT_EDGE, RIGHT_EDGE = RIGHT_EDGE, TOP_EDGE = TOP_EDGE,
  BOTTOM_EDGE = BOTTOM_EDGE, ground = ground, cell_at = cell_at, cell_center = cell_center,
  clear_ground = clear_ground, set_ground = set_ground, box_is_open = box_is_open,
  open_cell_near = open_cell_near, thing_by_id = thing_by_id, field_to = field_to, HALF = HALF,
  clear_line = clear_line, allow_floods = allow_floods, forget_fields = forget_fields,
  has_field = has_field, add_river = add_river, way = way, is_across = is_across, read_state = read_state,
}
