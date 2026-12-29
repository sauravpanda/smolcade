-- The arenas, and what can be asked about their walls. 0, 0 is the middle of the table.
-- Every arena looks the same after half a turn, so both kettles have the same way to go.
local Maps = {}

Maps.HALF_W, Maps.HALF_H = 232, 122
Maps.RADIUS = 13 -- of a kettle
Maps.SHOT = 4 -- radius of a drop

-- Half of the walls: left, top, right, bottom, picture. The other half follows from them.
-- None is in the very middle: two kettles would chase each other around it for ever.
local function arena(name, half)
  local walls = {}
  for _, w in ipairs(half) do
    walls[#walls + 1] = w
    walls[#walls + 1] = { -w[3], -w[4], -w[1], -w[2], w[5] }
  end
  local named = {}
  for i, w in ipairs(walls) do named[i] = { left = w[1] + 0.0, top = w[2] + 0.0, right = w[3] + 0.0, bottom = w[4] + 0.0, look = w[5] } end
  return { name = name, walls = named }
end

Maps.list = {
  arena("Breakfast", { { -138, -84, -110, 6, "chocolate" }, { -56, 22, -16, 62, "sugar" } }),
  arena("Pantry", { { -120, -58, -8, -34, "pin" }, { -152, 34, -124, 78, "jars" } }),
  arena("Stove", { { -112, -72, -72, -32, "pot" }, { -112, 32, -72, 72, "pot" } }),
}

-- Does the line from x1, y1 to x2, y2 pass through a box that is `more` larger on each side?
local function crosses(w, more, x1, y1, x2, y2)
  local left, right, top, bottom = w.left - more, w.right + more, w.top - more, w.bottom + more
  local from, to = 0.0, 1.0
  local dx, dy = x2 - x1, y2 - y1
  if dx == 0 then
    if x1 <= left or x1 >= right then return false end
  else
    local a, b = (left - x1) / dx, (right - x1) / dx
    if a > b then a, b = b, a end
    if a > from then from = a end
    if b < to then to = b end
    if from >= to then return false end
  end
  if dy == 0 then
    if y1 <= top or y1 >= bottom then return false end
  else
    local a, b = (top - y1) / dy, (bottom - y1) / dy
    if a > b then a, b = b, a end
    if a > from then from = a end
    if b < to then to = b end
    if from >= to then return false end
  end
  return true
end

local function free(walls, more, x1, y1, x2, y2)
  for i = 1, #walls do
    if crosses(walls[i], more, x1, y1, x2, y2) then return false end
  end
  return true
end

-- Could a drop fly from one place to the other?
function Maps.clear(map, x1, y1, x2, y2) return free(map.walls, Maps.SHOT, x1, y1, x2, y2) end

-- A kettle that touches a wall is not in it.
local BODY = Maps.RADIUS - 0.5
local sqrt, huge = math.sqrt, math.huge
local function far(x1, y1, x2, y2) return sqrt((x2 - x1) ^ 2 + (y2 - y1) ^ 2) end

-- The corners that a kettle can turn around, and the shortest ways between them.
for _, map in ipairs(Maps.list) do
  local out, corners = Maps.RADIUS + 1.5, {}
  for _, w in ipairs(map.walls) do
    for _, c in ipairs({ { w.left - out, w.top - out }, { w.right + out, w.top - out }, { w.left - out, w.bottom + out }, { w.right + out, w.bottom + out } }) do
      local inside = math.abs(c[1]) <= Maps.HALF_W - Maps.RADIUS and math.abs(c[2]) <= Maps.HALF_H - Maps.RADIUS
      for _, other in ipairs(map.walls) do
        if crosses(other, BODY, c[1] - 0.1, c[2], c[1] + 0.1, c[2]) then inside = false end
      end
      if inside then corners[#corners + 1] = c end
    end
  end
  local ways = {}
  for i, a in ipairs(corners) do
    ways[i] = {}
    for j, b in ipairs(corners) do ways[i][j] = free(map.walls, BODY, a[1], a[2], b[1], b[2]) and far(a[1], a[2], b[1], b[2]) or huge end
  end
  for k = 1, #corners do
    for i = 1, #corners do
      for j = 1, #corners do ways[i][j] = math.min(ways[i][j], ways[i][k] + ways[k][j]) end
    end
  end
  map.corners, map.ways = corners, ways
end

-- The direction to walk from one place to another, around the walls, and how far it is.
function Maps.way(map, x1, y1, x2, y2)
  local walls, corners, ways = map.walls, map.corners, map.ways
  local tx, ty, length = x2, y2, far(x1, y1, x2, y2)
  if not free(walls, BODY, x1, y1, x2, y2) then
    local last = {}
    for j = 1, #corners do
      local c = corners[j]
      if free(walls, BODY, c[1], c[2], x2, y2) then last[#last + 1] = { j, far(c[1], c[2], x2, y2) } end
    end
    local best = huge
    for i = 1, #corners do
      local c = corners[i]
      local first, row = far(x1, y1, c[1], c[2]), ways[i]
      -- Standing on a corner, the next one counts.
      if first > 1 and first < best and free(walls, BODY, x1, y1, c[1], c[2]) then
        for k = 1, #last do
          local all = first + row[last[k][1]] + last[k][2]
          if all < best then best, tx, ty = all, c[1], c[2] end
        end
      end
    end
    if best < huge then length = best end
  end
  local d = far(x1, y1, tx, ty)
  if d == 0 then return 0.0, 0.0, 0.0 end
  return (tx - x1) / d, (ty - y1) / d, length
end

return Maps
