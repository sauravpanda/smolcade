-- The bed: where its patches are, and the ways across it. All noises on the same errand share one
-- field of distances, so a crowd costs no more than one.

local R = require("rules")
local COLUMNS, ROWS, TILE, TOP = R.COLUMNS, R.ROWS, R.TILE, R.TOP
local COUNT = COLUMNS * ROWS
local Field = {}

function Field.tile(column, row) return (row - 1) * COLUMNS + column end
function Field.place(tile) return (tile - 1) % COLUMNS + 1, (tile - 1) // COLUMNS + 1 end
Field.X, Field.Y = {}, {} -- the middle of each tile
for tile = 1, COUNT do
  local column, row = Field.place(tile)
  Field.X[tile], Field.Y[tile] = (column - 0.5) * TILE, TOP + (row - 0.5) * TILE
end
function Field.at(x, y)
  local column, row = x // TILE + 1, (y - TOP) // TILE + 1
  if column < 1 or column > COLUMNS or row < 1 or row > ROWS then return nil end
  return math.tointeger((row - 1) * COLUMNS + column)
end

-- Neighbours: up first, as that is where the pillow is.
local BESIDE = {}
for tile = 1, COUNT do
  local column, row = Field.place(tile)
  local list = {}
  if row > 1 then list[#list + 1] = tile - COLUMNS end
  if column > 1 then list[#list + 1] = tile - 1 end
  if column < COLUMNS then list[#list + 1] = tile + 1 end
  if row < ROWS then list[#list + 1] = tile + COLUMNS end
  BESIDE[tile] = list
end
Field.BESIDE = BESIDE

local SOLID = {} -- of each bed
for i, bed in ipairs(R.BEDS) do
  SOLID[i] = {}
  for _, at in ipairs(bed.solid) do SOLID[i][Field.tile(at[1], at[2])] = true end
end
function Field.solid(bed, tile) return SOLID[bed][tile] end

-- Steps from each tile to the nearest of `goals`. A taken tile gets a number too, so that
-- whoever stands there finds out, but no way leads through it.
local function distances(taken, solid, goals)
  local far, queue, first, last = {}, {}, 1, 0
  for _, goal in ipairs(goals) do
    if not taken[goal] and not solid[goal] then
      last = last + 1
      queue[last], far[goal] = goal, 0
    end
  end
  while first <= last do
    local tile = queue[first]
    first = first + 1
    local steps = far[tile] + 1
    for _, next_to in ipairs(BESIDE[tile]) do
      if not far[next_to] then
        far[next_to] = steps
        if not taken[next_to] and not solid[next_to] then
          last = last + 1
          queue[last] = next_to
        end
      end
    end
  end
  return far
end

-- The ways across a bed: one errand, or two if there is a teddy. `taken` has the tiles of toys.
-- Each errand has `far` and `next`: how many steps are left, and the next tile.
function Field.ways(bed_number, taken)
  local bed, solid = R.BEDS[bed_number], SOLID[bed_number]
  local pillow = {}
  for i, column in ipairs(bed.pillow) do pillow[i] = column end -- row 1
  local ways = { { goals = pillow } }
  if bed.teddy then table.insert(ways, 1, { goals = { Field.tile(bed.teddy[1], bed.teddy[2]) } }) end
  for _, way in ipairs(ways) do
    local far = distances(taken, solid, way.goals)
    local next_tile = {}
    for tile = 1, COUNT do
      local best = far[tile]
      if best and best > 0 then
        for _, other in ipairs(BESIDE[tile]) do
          if far[other] and far[other] < best and not taken[other] and not solid[other] then
            best, next_tile[tile] = far[other], other
          end
        end
      end
    end
    way.far, way.next = far, next_tile
  end
  -- What is left after an errand: the way from the teddy to the pillow.
  if bed.teddy then ways[1].after = ways[2].far[ways[1].goals[1]] end
  for _, way in ipairs(ways) do way.after = way.after or 0 end
  return ways
end

function Field.door_tile(bed_number, door) return Field.tile(R.BEDS[bed_number].doors[door], ROWS) end

-- The tiles from a door to the pillow, or nil if there is no way.
function Field.path(bed_number, ways, door)
  local list, tile = {}, Field.door_tile(bed_number, door)
  if not tile or not ways[1].far[tile] then return nil end
  for i, way in ipairs(ways) do
    if not way.far[tile] then return nil end
    if i == 1 then list[1] = tile end
    while way.far[tile] > 0 do
      tile = way.next[tile]
      if not tile then return nil end
      list[#list + 1] = tile
    end
  end
  return list
end

return Field
