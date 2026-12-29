-- Orders to units, and how they walk.

local Rules = require("rules")
local Map = require("map")
local Looks = require("looks")
local Colony = require("colony")
local abs, floor, max, min, sqrt = math.abs, math.floor, math.max, math.min, math.sqrt
local BUILDINGS, UNITS = Rules.BUILDINGS, Rules.UNITS
local BOTTOM_EDGE, CELL, HALF, LEFT_EDGE, OPEN =
  Map.BOTTOM_EDGE, Map.CELL, Map.HALF, Map.LEFT_EDGE, Map.OPEN
local RIGHT_EDGE, STRIDE, TOP_EDGE, cell_at, cell_center =
  Map.RIGHT_EDGE, Map.STRIDE, Map.TOP_EDGE, Map.cell_at, Map.cell_center
local clear_line, field_to, ground, has_field, open_cell_near =
  Map.clear_line, Map.field_to, Map.ground, Map.has_field, Map.open_cell_near
local thing_by_id = Map.thing_by_id
local show_unit = Looks.show_unit
local town_of = Colony.town_of

-- Cells for `count` units around a cell, nearest first, all connected to it. It takes every
-- second cell, like the black fields of a chessboard, so that everyone has room.
local function places_around(cell, count)
  local places, cells, depth = { cell }, { cell }, { [cell] = 0 }
  local i = 1
  while i <= #cells and #places < count do
    for _, step in ipairs({ -1, 1, -STRIDE, STRIDE }) do
      local other = cells[i] + step
      if not depth[other] and ground[other] == OPEN and #places < count then
        depth[other] = depth[cells[i]] + 1
        cells[#cells + 1] = other
        if depth[other] % 2 == 0 then places[#places + 1] = other end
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

local function new_group()
  state.last_group = (state.last_group or 0) + 1
  return state.last_group
end

-- Whoever is ahead of a group, because it started closer or chased somebody on the way, walks
-- slowly until the others are there, and those behind hurry. Nobody waits for one who is more
-- than FAR_BEHIND behind the first. In a fight everyone has his own speed.
local WAIT_EVERY, TOGETHER, FAR_BEHIND = 15, 40, 300
local function keep_together()
  if state.tick % WAIT_EVERY ~= 0 then return end
  local groups = {}
  for _, unit in ipairs(state.units) do
    if unit.group and (unit.order == "march" or unit.order == "attack") then
      local to = unit.order == "attack" and thing_by_id[unit.target]
      local x, y = to and to.x or unit.to_x, to and to.y or unit.to_y
      -- A siege gun that shoots already is in its place, and nobody waits for it.
      local shoots = to and UNITS[unit.kind].siege and Colony.reach_to(unit, to) <= UNITS[unit.kind].range
      if x and not shoots and (not unit.foe or unit.foe == unit.target) then
        local group = groups[unit.group] or { first = math.huge }
        groups[unit.group] = group
        group[#group + 1] = { unit = unit, left = sqrt((unit.x - x) ^ 2 + (unit.y - y) ^ 2) }
        group.first = min(group.first, group[#group].left)
      end
    end
  end
  for _, group in pairs(groups) do
    local last = 0
    for _, one in ipairs(group) do
      if one.left <= group.first + FAR_BEHIND then last = max(last, one.left) end
    end
    for _, one in ipairs(group) do
      local unit, ahead = one.unit, last - one.left
      if ahead > TOGETHER then
        unit.pace = unit.group_pace * max(0.3, 1 - (ahead - TOGETHER) / 100)
      elseif last - group.first > TOGETHER then
        unit.pace = UNITS[unit.kind].speed
      else
        unit.pace = unit.group_pace
      end
    end
  end
end

-- Sends units to a position. They share one path and each gets its own place there.
local function send(units, order, x, y)
  local goal, pace = open_cell_near(x, y), slowest(units)
  local waiting, group = {}, order == "march" and #units > 1 and new_group() or nil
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
    unit.target, unit.foe, unit.pace, unit.group, unit.group_pace = nil, nil, pace, group, pace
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
  local pace, refused, group = slowest(units), 0, order == "attack" and #units > 1 and new_group() or nil
  for _, unit in ipairs(units) do
    if order == "gather" and target.columns and target.team and unit.target ~= target.id
      and not takes_worker(target, unit) then
      refused = refused + 1
    else
      unit.order, unit.target, unit.foe, unit.pace, unit.group, unit.group_pace = order, target.id, nil, pace, group, pace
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
  if town then send(units, "retreat", town.x + (town.x < Map.WIDTH / 2 and 70 or -70), town.y) end
end

-- Movement.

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
      if has_field(goal) then unit.path = goal end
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
    if unit.patience > (distance < 84 and 90 or 900) then return true end
  end
  if distance < 84 then unit.goal = unit.place end
  return not head_for(unit, unit.goal, unit.to_x, unit.to_y, speed)
end

local SPACE = 13         -- units closer than this push each other apart
local CROWD = 14         -- the cells of the grid that finds who is near
local CROWD_STRIDE = Map.WIDTH // CROWD + 3
local crowd, crowd_cells, next_in_cell = {}, {}, {}
for cell = 1, CROWD_STRIDE * (Map.HEIGHT // CROWD + 3) do crowd[cell] = 0 end

local function crowd_at(x, y) return floor((y // CROWD + 1) * CROWD_STRIDE + x // CROWD + 2) end

-- Which units stand in which cell, as linked lists of positions in state.units.
local function find_crowds(units)
  for i = 1, #crowd_cells do crowd[crowd_cells[i]] = 0; crowd_cells[i] = nil end
  for i = 1, #units do
    local unit = units[i]
    local cell = crowd_at(unit.x, unit.y)
    next_in_cell[i] = crowd[cell]
    crowd[cell] = i
    crowd_cells[#crowd_cells + 1] = cell
  end
end

local AROUND = {
  -CROWD_STRIDE - 1, -CROWD_STRIDE, -CROWD_STRIDE + 1, -1, 0, 1, CROWD_STRIDE - 1, CROWD_STRIDE, CROWD_STRIDE + 1,
}

local function fits(x, y)
  local left, right = (x - HALF) // CELL + 2, (x + HALF) // CELL + 2
  local up, down = ((y - HALF) // CELL + 1) * STRIDE, ((y + HALF) // CELL + 1) * STRIDE
  return ground[up + left] == OPEN and ground[up + right] == OPEN
    and ground[down + left] == OPEN and ground[down + right] == OPEN
end

local function move_units(units)
  find_crowds(units)
  for i = 1, #units do
    local unit = units[i]
    local x, y, vx, vy = unit.x, unit.y, unit.vx, unit.vy
    local walking = vx ~= 0 or vy ~= 0
    local cell = crowd_at(x, y)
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

return {
  send = send, workers_of = workers_of, takes_worker = takes_worker, give = give, go_to = go_to,
  retreat = retreat, keep_together = keep_together, head_for = head_for, walk_to_place = walk_to_place, move_units = move_units,
}
