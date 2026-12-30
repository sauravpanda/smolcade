-- Draws the land of any map: grass, a river, paths, yards, trees, berries, gold and rocks.
-- It does not decide anything about the map. The game makes the map and hands it over:
--
--   land.start({
--     w = 1600, h = 1440, seed = 7,         -- and x, y if the map does not begin at 0, 0
--     things = { { kind = "wood", x = 90, y = 70, columns = 2, rows = 2 }, ... },
--     buildings = { { kind = "town", x = 300, y = 200 }, ... },
--     roads = { { a, b }, ... },            -- a and b: buildings, or tables with x and y
--     river = { { 0, 300 }, { 1600, 380 } }, fords = { { x = 700, y = 330 } },
--   })
--
-- A thing's x, y is its middle, and columns and rows count cells of 10. Its kind is wood, food,
-- gold, rock (2 to 4 by 2 to 5 cells), tree (one tree), or a sprite such as "well". Wood with
-- `single` is one tree too.
-- What people can walk behind becomes an entity. All else is placed and costs none.
-- Looks come from the map's seed, never from math.random, so a match does not depend on them.
local P = require("pictures")
local art, lay = P.art, P.lay
local floor, sqrt, sin, cos, max, min, abs = math.floor, math.sqrt, math.sin, math.cos, math.max, math.min, math.abs
local L = {}

local CELL, STEP = 10, 20      -- of the grid for what is where, and of the grid for finding ways
local AROUND_X, AROUND_Y = 15, 12 -- a road keeps this far from what stands there
local BANK, WATER = 40, 24     -- how far a river reaches with its banks, and the water alone
local RIPPLES = 40

local map, cols, rows, step_cols, step_rows
local stands, tufts, bare       -- by cell: how much stands there, small plants, no plants grow here
local blocked, roads            -- by step: no way through, the road there
local looks, standing, yards, pictures, water, ripples

local dice = 1
local function rnd() dice = dice * 48271 % 2147483647 return dice / 2147483647 end
local function pick(from, to) return from + floor(rnd() * (to - from + 1)) end

local function keep(number) pictures[number] = true return number end
local function drop(number) if pictures[number] then pictures[number] = nil remove(number) end end

local function clear_plants(c)
  for _, number in ipairs(tufts[c] or {}) do drop(number) end
  tufts[c] = nil
end

-- The cells of a box, as numbers.
local function cells(x1, y1, x2, y2)
  local list = {}
  for row = max(0, (y1 - map.y) // CELL), min(rows - 1, (y2 - map.y) // CELL) do
    for column = max(0, (x1 - map.x) // CELL), min(cols - 1, (x2 - map.x) // CELL) do list[#list + 1] = floor(row * cols + column) end
  end
  return list
end

local function block(x1, y1, x2, y2, by)
  for row = max(0, floor((y1 - map.y) / STEP + 0.5)), min(step_rows - 1, floor((y2 - map.y) / STEP - 0.5)) do
    for column = max(0, floor((x1 - map.x) / STEP + 0.5)), min(step_cols - 1, floor((x2 - map.x) / STEP - 0.5)) do
      local s = row * step_cols + column
      blocked[s] = (blocked[s] or 0) + by
    end
  end
end

-- ---- Lines, for the river and the paths

-- Points along a line, `gap` apart.
local function along(line, gap)
  local points, left = {}, 0
  for i = 2, #line do
    local a, b = line[i - 1], line[i]
    local long = sqrt((b[1] - a[1]) ^ 2 + (b[2] - a[2]) ^ 2)
    while left <= long and long > 0 do
      points[#points + 1] = { a[1] + (b[1] - a[1]) * left / long, a[2] + (b[2] - a[2]) * left / long }
      left = left + gap
    end
    left = left - long
  end
  return points
end
-- Rounds the corners of a line.
local function curved(line)
  for _ = 1, 3 do
    local new = { line[1] }
    for i = 1, #line - 1 do
      local a, b = line[i], line[i + 1]
      if i > 1 then new[#new + 1] = { a[1] * 0.75 + b[1] * 0.25, a[2] * 0.75 + b[2] * 0.25 } end
      if i < #line - 1 then new[#new + 1] = { a[1] * 0.25 + b[1] * 0.75, a[2] * 0.25 + b[2] * 0.75 } end
    end
    new[#new + 1] = line[#line]
    line = new
  end
  return line
end

-- ---- What stands on the land

local TREES = { "oak1", "pine1", "oak2", "pine2", "birch", "oak1", "pine1", "oak2", "oak3" }

local function box_of(thing)
  local half_w, half_h = (thing.columns or 1) * CELL / 2, (thing.rows or 1) * CELL / 2
  return thing.x - half_w, thing.y - half_h, thing.x + half_w, thing.y + half_h
end
local function mark(thing, by)
  local x1, y1, x2, y2 = box_of(thing)
  for _, c in ipairs(cells(x1, y1, x2 - 1, y2 - 1)) do stands[c] = (stands[c] or 0) + by end
  block(x1 - AROUND_X, y1 - AROUND_Y, x2 + AROUND_X, y2 + AROUND_Y, by)
end

-- Adds a thing, also during play.
function L.add(thing)
  local sprite, frame, scale = thing.single and "tree" or thing.kind, thing.frame, 1
  if sprite == "wood" then sprite, frame = "woods", frame or pick(0, 3)
  elseif sprite == "food" then sprite, frame = "berries", frame or pick(0, 1)
  elseif sprite == "rock" then sprite = "rocks" .. thing.columns .. "x" .. thing.rows
  elseif sprite == "tree" then sprite, scale = TREES[pick(1, #TREES)], 0.85 + rnd() * 0.3 end
  looks[thing] = { e = P.put(sprite, thing.x, thing.y, { frame = frame, scale = scale, color = thing.color }), sprite = sprite, scale = scale }
  standing[#standing + 1] = looks[thing].e
  mark(thing, 1)
  for _, c in ipairs(cells(box_of(thing))) do
    clear_plants(c)
  end
end

-- A small flat thing. It goes away when a path or a yard comes here.
local function scatter(sprite, x, y, more)
  more.layer = -40
  local c = cells(x, y, x, y)[1]
  if not c or bare[c] then return end
  tufts[c] = tufts[c] or {}
  table.insert(tufts[c], keep(lay(sprite, x, y, more)))
end

-- Shows how much is left of a thing, from 1 for all of it to 0.
function L.left(thing, share)
  local look = looks[thing]
  local a, size = art[look.sprite], look.scale * (0.6 + 0.4 * share)
  look.e.x, look.e.y, look.e.w, look.e.h = thing.x - a.x * size, thing.y - a.y * size, a.w * size, a.h * size
end

-- Takes a thing away. What was used up leaves something behind.
function L.used_up(thing)
  remove(looks[thing].e)
  looks[thing] = nil
  mark(thing, -1)
  local left = ({ wood = "stump", tree = "stump", food = "tuft", gold = "pebbles" })[thing.kind]
  if not left then return end
  for i = 1, (thing.kind == "tree" or thing.single) and 1 or 3 do
    local a = i * 2.1 + rnd()
    scatter(left, thing.x + cos(a) * 7, thing.y + sin(a) * 4 + 2, { frame = left == "tuft" and 4 * (i % 2) or 0, scale = 0.8 + 0.3 * rnd() })
  end
end

-- ---- Bare earth

-- A blot of earth, unless something stands in it.
local function earth(list, x, y, scale, layer)
  local w, h = 14 * scale, 9 * scale
  for _, c in ipairs(cells(x - w, y - h, x + w, y + h)) do
    if (stands[c] or 0) > 0 then return end
  end
  for _, c in ipairs(cells(x - w, y - h, x + w, y + h)) do
    clear_plants(c)
    bare[c] = true
  end
  list[#list + 1] = keep(lay("dirt", x, y, { frame = pick(0, 5), scale = scale, layer = layer }))
end

-- The nearest free step.
local function step_at(x, y)
  local column, row = floor((x - map.x) / STEP), floor((y - map.y) / STEP)
  local best, best_far
  for ring = 0, 6 do
    for r = max(0, row - ring), min(step_rows - 1, row + ring) do
      for c = max(0, column - ring), min(step_cols - 1, column + ring) do
        local s = r * step_cols + c
        if (blocked[s] or 0) == 0 then
          local far = ((c + 0.5) * STEP + map.x - x) ^ 2 + ((r + 0.5) * STEP + map.y - y) ^ 2
          if not best or far < best_far then best, best_far = s, far end
        end
      end
    end
    if best then return best end
  end
end
local WAYS = { { 1, 0, 1 }, { -1, 0, 1 }, { 0, 1, 1 }, { 0, -1, 1 }, { 1, 1, 1.42 }, { -1, 1, 1.42 }, { 1, -1, 1.42 }, { -1, -1, 1.42 } }
-- Finds a way with steps in 8 directions to where `there(step)` is true. `to` is the step to go
-- for, if there is only one. Returns a list of steps, or nil.
local function find_way(from, there, to)
  local to_column, to_row
  if to then to_column, to_row = to % step_cols, to // step_cols end
  local cost, before, closed = { [from] = 0 }, {}, {}
  local heap, keys, n = { from }, { 0 }, 1
  while n > 0 do
    -- Take the step with the smallest key off the heap.
    local s = heap[1]
    local last, key = heap[n], keys[n]
    n = n - 1
    local i = 1
    while true do
      local child = i * 2
      if child > n then break end
      if child < n and keys[child + 1] < keys[child] then child = child + 1 end
      if keys[child] >= key then break end
      heap[i], keys[i] = heap[child], keys[child]
      i = child
    end
    heap[i], keys[i] = last, key
    if not closed[s] then
      closed[s] = true
      if there(s) then
        local way = { s }
        while before[s] do s = before[s] table.insert(way, 1, s) end
        return way
      end
      local column, row = s % step_cols, s // step_cols
      for _, w in ipairs(WAYS) do
        local c, r = column + w[1], row + w[2]
        local t = r * step_cols + c
        if c >= 0 and c < step_cols and r >= 0 and r < step_rows and not closed[t] and (blocked[t] or 0) == 0
          and (w[3] == 1 or ((blocked[row * step_cols + c] or 0) == 0 and (blocked[r * step_cols + column] or 0) == 0)) then
          -- A road that is there already is cheap, and rough ground makes the way wind.
          local new = cost[s] + w[3] * (roads[t] and 0.45 or 0.8 + (t * 7919 + row * 31) % 13 / 16)
          if not cost[t] or new < cost[t] then
            cost[t], before[t] = new, s
            local k = new + (to and 1.1 * sqrt((c - to_column) ^ 2 + (r - to_row) ^ 2) or 0)
            n = n + 1
            local j = n
            while j > 1 and keys[j // 2] > k do heap[j], keys[j] = heap[j // 2], keys[j // 2] j = j // 2 end
            heap[j], keys[j] = t, k
          end
        end
      end
    end
  end
end

-- True if few steps can be reached from here. Without this look, a way to a place that is
-- shut in by woods would be searched on the whole map.
local function shut_in(from, other)
  local seen, list = { [from] = true }, { from }
  local i = 1
  while list[i] do
    if list[i] == other or #list > 200 then return false end
    local column, row = list[i] % step_cols, list[i] // step_cols
    for k = 1, 4 do
      local c, r = column + WAYS[k][1], row + WAYS[k][2]
      local t = r * step_cols + c
      if c >= 0 and c < step_cols and r >= 0 and r < step_rows and not seen[t] and (blocked[t] or 0) == 0 then
        seen[t] = true
        list[#list + 1] = t
      end
    end
    i = i + 1
  end
  return true
end

-- Where a path ends at a place: before the door of a building, or at the point itself.
local function door(p)
  local a = p.kind and art[p.kind]
  return p.x, p.y + (a and a.foot and a.foot[4] + 6 or 0)
end

local function near_something(s)
  for _, by in ipairs({ -1, 1, -step_cols, step_cols, -step_cols - 1, -step_cols + 1, step_cols - 1, step_cols + 1 }) do
    if (blocked[s + by] or 0) > 0 then return true end
  end
  return false
end
local function middle_of(s) return { map.x + (s % step_cols + 0.5) * STEP, map.y + (s // step_cols + 0.5) * STEP } end
-- Looks at twice as many points as get earth.
local function is_clear(line)
  for _, p in ipairs(along(line, 4.5)) do
    local c = cells(p[1], p[2], p[1], p[2])[1]
    if c and (stands[c] or 0) > 0 then return false end
  end
  return true
end
-- The bends of a way, from one place to another. Every second step is enough, and gives rounder
-- bends. If that cuts through something, it takes every step, and at last leaves out the ends.
local function smooth(way, from, to)
  local line
  for try = 1, 3 do
    line = {}
    if try < 3 or #way < 2 then line[1] = from end
    for i, s in ipairs(way) do
      if try > 1 or i % 2 == 1 or i == #way or near_something(s) then line[#line + 1] = middle_of(s) end
    end
    if try < 3 or #way < 2 then line[#line + 1] = to end
    line = curved(line)
    if is_clear(line) then break end
  end
  return line
end

local function draw_way(way, from, to)
  local road = { pictures = {}, steps = {}, joined = 0 }
  for _, s in ipairs(way) do
    if not roads[s] then roads[s] = road road.steps[#road.steps + 1] = s end
  end
  local line = smooth(way, from, to)
  for _, p in ipairs(along(line, 9)) do
    local c = cells(p[1], p[2], p[1], p[2])[1]
    if c and (L.trodden[c] or road) == road and not water[c] then
      L.trodden[c] = road
      earth(road.pictures, p[1] + rnd() * 4 - 2, p[2] + rnd() * 2 - 1, 0.66 + rnd() * 0.2, -60)
    end
  end
  road.line = line
  return road
end

-- A path from a to b, around all that stands in the way. Returns its points for people to
-- walk on, or nil if there is no way.
function L.road(a, b)
  local ax, ay = door(a)
  local bx, by = door(b)
  local from, to = step_at(ax, ay), step_at(bx, by)
  local way = from and to and not shut_in(to, from) and find_way(from, function(s) return s == to end, to)
  if not way then return nil end
  return draw_way(way, { ax, ay }, { bx, by }).line
end

-- A path from a building to the nearest one.
local function join(building)
  local x, y = door(building)
  local from = step_at(x, y)
  local way = from and find_way(from, function(s) return roads[s] end)
  if not way then return nil end
  local s = way[#way]
  local other = roads[s]
  other.joined = other.joined + 1
  local road = draw_way(way, { x, y }, middle_of(s))
  road.other = other
  return road
end

-- ---- Buildings. The game draws the building itself, and this its ground.

-- How far a building with its yard reaches: left, up, right and down of its x, y.
function L.room(kind)
  local foot = art[kind].foot
  if kind == "town" then return 60, 30, 60, 68 end
  return -foot[1] + 12, -foot[2] + 8, foot[3] + 12, foot[4] + 14
end

local function mark_building(building, by)
  local foot = art[building.kind].foot
  block(building.x + foot[1] - AROUND_X, building.y + foot[2] - AROUND_Y, building.x + foot[3] + AROUND_X, building.y + foot[4] + 4, by)
end

local function draw_yard(building)
  local yard = { pictures = {} }
  yards[building] = yard
  mark_building(building, 1)
  local x, y, foot = building.x, building.y, art[building.kind].foot
  if building.kind == "town" then
    local free = true
    for _, c in ipairs(cells(x - 50, y, x + 50, y + 62)) do free = free and (stands[c] or 0) == 0 end
    if free then
      yard.pictures[1] = keep(lay("cobble", x, y + 34, { layer = -55, scale = 0.95 }))
      for _, c in ipairs(cells(x - 58, y, x + 58, y + 68)) do
        clear_plants(c)
        bare[c] = true
      end
    end
  end
  local wide = foot[3] - foot[1]
  for i = 0, 5 do
    local down = i % 2
    earth(yard.pictures, x + (i - 2.5) * wide * 0.2, y + foot[4] * (0.3 + 0.7 * down) + rnd() * 4, wide / 42 + 0.15, -61)
  end
  return yard
end

-- A new building: its yard, and a path to the nearest path.
function L.build(building)
  local yard = draw_yard(building)
  if #L.lines > 0 then yard.road = join(building) end
end

-- A building is gone: its yard goes too, and its path if nobody else uses it.
function L.unbuild(building)
  local yard = yards[building]
  yards[building] = nil
  mark_building(building, -1)
  for _, number in ipairs(yard.pictures) do drop(number) end
  local road = yard.road
  if road and road.joined == 0 then
    for _, number in ipairs(road.pictures) do drop(number) end
    for _, s in ipairs(road.steps) do roads[s] = nil end
    for c, owner in pairs(L.trodden) do if owner == road then L.trodden[c] = nil end end
    road.other.joined = road.other.joined - 1
  end
end

-- ---- The river

local function near_ford(x, y, far)
  for _, ford in ipairs(map.fords or {}) do
    if (ford.x - x) ^ 2 + (ford.y - y) ^ 2 < far * far then return true end
  end
  return false
end

local function draw_river()
  local line = curved(map.river)
  for i, layer in ipairs({ "bank", "earth", "foam", "shallow", "deep" }) do
    for k, p in ipairs(along(line, 25)) do
      if layer ~= "deep" or not near_ford(p[1], p[2], 42) then
        -- The water lies lower than the grass, so the far bank shows and the near one hides it.
        keep(lay(layer, p[1] + 3 * sin(k * 2.3), p[2] + (i <= 2 and 0 or 2.5), { frame = k % 3, layer = -90 + i, scale = 1 + 0.1 * sin(k * 1.7) }))
      end
    end
  end
  local middle = along(line, 12)
  for _, p in ipairs(middle) do
    for _, c in ipairs(cells(p[1] - WATER, p[2] - WATER * 0.8, p[1] + WATER, p[2] + WATER * 0.8)) do water[c] = true end
    if not near_ford(p[1], p[2], 48) then block(p[1] - BANK, p[2] - BANK * 0.8, p[1] + BANK, p[2] + BANK * 0.8, 1) end
    for _, c in ipairs(cells(p[1] - BANK, p[2] - BANK * 0.7, p[1] + BANK, p[2] + BANK * 0.7)) do bare[c] = true end
  end
  for i, p in ipairs(along(line, 34)) do
    local q = middle[min(#middle, floor(i * 34 / 12) + 1)]
    local dx, dy = q[1] - p[1], q[2] - p[2]
    local long, side = max(1, sqrt(dx * dx + dy * dy)), i % 3 == 0 and 1 or -1
    if not near_ford(p[1], p[2], 60) then
      keep(lay(i % 5 == 0 and "pebbles" or "reeds", p[1] - dy / long * 36 * side + pick(-5, 5), p[2] + dx / long * 27 * side + pick(-2, 2), { frame = i % 2, layer = -50 }))
    end
    ripples.spots[#ripples.spots + 1] = { x = p[1] + pick(-6, 6), y = p[2] + (i % 3 - 1) * 12, kind = i % 2, phase = pick(0, 159) }
    ripples.spots[#ripples.spots + 1] = { x = p[1] + pick(-14, 14), y = p[2] + (i % 3 - 1) * 9 + 8, kind = (i + 1) % 2, phase = pick(0, 159) }
  end
  -- Stones to step on, across each ford.
  for _, ford in ipairs(map.fords or {}) do
    for i = 1, 9 do
      keep(lay("pebbles", ford.x + pick(-14, 14), ford.y + pick(-20, 20), { frame = i % 2, layer = -70, scale = 0.9 + rnd() * 0.5 }))
    end
  end
end

-- Waves move, so they are entities, but only where the camera looks.
function L.update()
  ripples.tick = ripples.tick + 1
  local x1, y1 = camera.x - 10, camera.y - 10
  local x2, y2 = camera.x + screen.w / camera.zoom + 10, camera.y + screen.h / camera.zoom + 10
  local a = art.ripple
  for _, spot in ipairs(ripples.spots) do
    local seen = spot.x > x1 and spot.x < x2 and spot.y > y1 and spot.y < y2
    if seen and not spot.e and ripples.count < RIPPLES then
      spot.e = table.remove(ripples.idle) or P.put("ripple", 0, 0, { layer = -80 })
      spot.e.x, spot.e.y, spot.e.visible = spot.x - a.x, spot.y - a.y, true
      ripples.count = ripples.count + 1
    elseif spot.e and not seen then
      spot.e.visible = false
      table.insert(ripples.idle, spot.e)
      spot.e, ripples.count = nil, ripples.count - 1
    end
    if spot.e then spot.e.frame = spot.kind * 8 + (ripples.tick + spot.phase) // 20 % 8 end
  end
end

-- ---- All of it

-- Takes everything away that this module drew.
function L.clear()
  L.ready = false
  for number in pairs(pictures or {}) do remove(number) end
  for _, e in ipairs(standing or {}) do if exists(e) then remove(e) end end
  for _, spot in ipairs(ripples and ripples.spots or {}) do if spot.e then remove(spot.e) end end
  for _, e in ipairs(ripples and ripples.idle or {}) do remove(e) end
  bare = {}
  stands, tufts, blocked, roads, looks, standing, yards, pictures, water = {}, {}, {}, {}, {}, {}, {}, {}, {}
  ripples, L.trodden, L.lines = { spots = {}, idle = {}, count = 0, tick = 0 }, {}, {}
end

-- The part of the picture of a thing that is not shadow or air: left, top, right and bottom.
function L.picture_of(thing)
  local look = looks[thing]
  local a = look and art[look.sprite]
  if a then return thing.x - 9 * look.scale, thing.y - a.y * 0.85 * look.scale, thing.x + 9 * look.scale, thing.y + 4 end
end

function L.start(new)
  L.clear()
  map = new
  map.x, map.y = map.x or 0, map.y or 0
  cols, rows = math.ceil(map.w / CELL), math.ceil(map.h / CELL)
  step_cols, step_rows = map.w // STEP, map.h // STEP
  dice = (map.seed or 1) * 7919 % 2147483646 + 1

  keep(place("grass", { x = map.x, y = map.y, w = map.w, h = map.h + (map.below or 0), layer = -100 }))
  -- With land below the map, a fence shows where the map ends.
  for x = map.x + 10, map.below and map.x + map.w or map.x, 20 do keep(lay("fence", x, map.y + map.h + 8, { layer = -50 })) end
  local size = map.w * map.h
  for i = 1, size // 22000 do
    keep(lay("meadow", map.x + rnd() * map.w, map.y + rnd() * map.h, { frame = i % 4, layer = -92, scale = 0.6 + rnd() * 0.6 }))
  end
  if map.river then draw_river() end
  for i, thing in ipairs(map.things or {}) do
    L.add(thing)
    if thing.kind == "wood" and i % 2 == 0 then
      keep(lay("meadow", thing.x, thing.y, { frame = i % 4 == 0 and 1 or 3, layer = -91, scale = 0.6 }))
    end
  end
  for _, building in ipairs(map.buildings or {}) do draw_yard(building) end
  L.lines = {}
  for i, road in ipairs(map.roads or {}) do L.lines[i] = L.road(road[1], road[2]) or false end
  if #L.lines > 0 then
    for _, building in ipairs(map.buildings or {}) do
      local x, y = door(building)
      if not roads[step_at(x, y)] then yards[building].road = join(building) end
    end
  end
  L.ready = true
  -- Tufts and flowers grow in small groups, where nothing else is.
  for i = 1, size // 14000 do
    local x, y, kind = map.x + rnd() * map.w, map.y + rnd() * map.h, i % 6
    for _ = 1, 4 do
      local tx, ty = x + pick(-15, 15), y + pick(-9, 9)
      local c = cells(tx, ty, tx, ty)[1]
      if c and not bare[c] and (stands[c] or 0) == 0 then
        scatter("tuft", tx, ty, { frame = rnd() < 0.6 and kind or 4 * pick(0, 1), scale = 0.8 + rnd() * 0.5 })
      end
    end
  end
end

-- True if a path crosses this box, for a map maker that keeps new buildings off the paths.
function L.on_road(x1, y1, x2, y2)
  for _, c in ipairs(cells(x1, y1, x2, y2)) do
    if L.trodden[c] then return true end
  end
  return false
end

-- Puts one more flat picture on the land, that goes away with it.
function L.lay(sprite, x, y, more) return keep(lay(sprite, x, y, more)) end

-- For tests: how many pictures there are.
function L.count() local n = 0 for _ in pairs(pictures) do n = n + 1 end return n end
return L
