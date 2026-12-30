-- The underground: how it is made from a seed, and how cells change. Each row is a text with one
-- letter for a cell, because few long values are much quicker to copy and to hash than many short
-- ones: `state.kind` says what a cell is, `state.find` what is stuck in it, and `state.water` and
-- `state.gas` how full it is. Rows count down from the grass, columns from the left.
local Rules = require("rules")
local Land = {}
local T, W, H = Rules.T, Rules.W, Rules.DEPTH
local OPEN, EARTH, STONE, LOOSE, WALL = Rules.OPEN, Rules.EARTH, Rules.STONE, Rules.LOOSE, Rules.WALL
local EMBER, VENT, DOOR = Rules.EMBER, Rules.VENT, Rules.DOOR

local byte, char = string.byte, string.char

local function at(c, r) return (r - 1) * W + c end
Land.at = at

-- The cell of a position in the world.
function Land.cell(x, y) return math.floor(x / T) + 1, math.floor(y / T) + 1 end

-- A cell of one of the four, as a number.
local function get(rows, c, r) return byte(rows[r], c) - 48 end
local function set(rows, c, r, n)
  local row = rows[r]
  rows[r] = string.sub(row, 1, c - 1) .. char(n + 48) .. string.sub(row, c + 1)
end
Land.set = set
local function pack(cells)
  local rows = {}
  for r = 1, H do
    local row = {}
    for c = 1, W do row[c] = char(cells[at(c, r)] + 48) end
    rows[r] = table.concat(row)
  end
  return rows
end
Land.NONE = string.rep("0", W)

function Land.kind(c, r)
  if r < 1 then return OPEN end
  if c < 1 or c > W or r > H then return WALL end
  return byte(state.kind[r], c) - 48
end
local function inside(c, r) return r >= 1 and r <= H and c >= 1 and c <= W end
function Land.find(c, r) return inside(c, r) and get(state.find, c, r) or 0 end
function Land.water(c, r) return inside(c, r) and get(state.water, c, r) or 0 end
function Land.gas(c, r) return inside(c, r) and get(state.gas, c, r) or 0 end
function Land.solid(c, r) return Land.kind(c, r) ~= OPEN end
function Land.can_dig(c, r)
  local k = Land.kind(c, r)
  return k == EARTH or k == EMBER
end

-- Makes a whole underground. It has random numbers of its own, so one number names it.
function Land.make(seed)
  local number = seed % 2147483646 + 1
  local function random(n)
    number = number * 48271 % 2147483647
    return number % n + 1
  end
  for _ = 1, 5 do random(2) end
  local kind, find, water, gas = {}, {}, {}, {}
  for i = 1, W * H do kind[i], find[i], water[i], gas[i] = EARTH, 0, 0, 0 end
  local loose, vents, rooms = {}, {}, {}

  -- A hollow with a ragged edge. Returns its cells.
  local function hollow(c, r, wide, high, top, bottom)
    local cells = {}
    for y = math.max(top, r - high), math.min(bottom, r + high) do
      for x = math.max(2, c - wide), math.min(W - 1, c + wide) do
        local dx, dy = (x - c) / (wide + 0.4), (y - r) / (high + 0.4)
        local far = dx * dx + dy * dy
        if far < 0.75 or far < 1.1 and random(2) == 1 then
          if kind[at(x, y)] ~= OPEN then cells[#cells + 1] = at(x, y) end
          kind[at(x, y)] = OPEN
        end
      end
    end
    return cells
  end

  for n, layer in ipairs(Rules.LAYERS) do
    local top, bottom = layer.top, layer.bottom
    local span = bottom - top - 7
    local count = ({ 2, 6, 6, 7, 8 })[n]
    for i = 1, count do
      -- One in each slice of the layer, so that they are spread out.
      local r = top + 4 + (i - 1) * span // count + random(3)
      local c = 3 + random(W - 6)
      if n == 1 and math.abs(c - Rules.PAD) < 4 then c = c < Rules.PAD and 4 or W - 4 end
      local wide, high = random(2) + (n > 2 and 1 or 0), n == 5 and 2 or 1
      local cells = hollow(c, r, wide, high, top + 2, bottom - 5)
      if n == 2 then
        for _, k in ipairs(cells) do gas[k] = 8 end
      elseif n == 3 then
        for _, k in ipairs(cells) do water[k] = 8 end
      end
      rooms[#rooms + 1] = { c = c, r = r, layer = n }
    end
  end

  -- The two floors and the rooms above their doors.
  local doors = {}
  for n, door in ipairs(Rules.DOORS) do
    local c = 5 + random(W - 10)
    for y = door.row, door.row + 1 do
      for x = 1, W do kind[at(x, y)] = WALL end
      for x = c - 1, c + 1 do kind[at(x, y)] = DOOR end
    end
    for y = door.row - 3, door.row - 1 do
      for x = c - 3, c + 3 do
        kind[at(x, y)], water[at(x, y)] = (y == door.row - 3 and math.abs(x - c) == 3) and WALL or OPEN, 0
      end
    end
    doors[n] = { c = c, row = door.row, need = door.need, heard = 0, shut = true, time = 0 }
  end
  -- Below the last door there is one room.
  local last = doors[2]
  for y = last.row + 2, H do
    for x = 1, W do
      local inside = y <= H - 2 and math.abs(x - last.c) <= 4 and (y > last.row + 4 or math.abs(x - last.c) <= 1)
      kind[at(x, y)] = inside and OPEN or WALL
    end
  end

  for n, layer in ipairs(Rules.LAYERS) do
    local top, bottom = layer.top, layer.bottom
    local function spot(low)
      for _ = 1, 60 do
        local c, r = random(W), low + random(bottom - low + 1) - 1
        if kind[at(c, r)] == EARTH and find[at(c, r)] == 0 and not (r < 4 and math.abs(c - Rules.PAD) < 3) then return c, r end
      end
    end
    -- Finds lie in small groups. The better ones are deeper in the layer.
    for g = 1, ({ 26, 24, 24, 25, 27 })[n] do
      local c, r = spot(n == 1 and 2 or top)
      if c then
        local deep = (r - top) / (bottom - top)
        local luck = random(100) / 100 * 0.75 + deep * 0.45
        local which = (n - 1) * 3 + (luck > 0.88 and 3 or luck > 0.5 and 2 or 1)
        for _ = 1, random(3) do
          if c >= 1 and c <= W and r <= bottom and kind[at(c, r)] == EARTH then find[at(c, r)] = which end
          if random(2) == 1 then c = c + (random(2) == 1 and 1 or -1) else r = r + 1 end
        end
      end
    end
    -- One keepsake, in the lower half and never at the very side.
    for _ = 1, 200 do
      local c, r = 3 + random(W - 6), top + (bottom - top) // 2 + random((bottom - top) // 2 - 4)
      if kind[at(c, r)] == EARTH then
        find[at(c, r)] = Rules.FIRST_KEEP + n - 1
        break
      end
    end
    -- Stones that stay where they are, some with a find inside, and stones that fall.
    for _ = 1, ({ 14, 34, 26, 26, 36 })[n] do
      local c, r = spot(top + (n == 1 and 5 or 0))
      if c then
        kind[at(c, r)] = STONE
        if random(3) == 1 then find[at(c, r)] = (n - 1) * 3 + 1 + random(2) end
      end
    end
    for _ = 1, ({ 26, 20, 8, 0, 18 })[n] do
      local c, r = spot(top + (n == 1 and 4 or 0))
      if c and r < bottom and kind[at(c, r + 1)] ~= OPEN then kind[at(c, r)] = LOOSE end
    end
    if n == 5 then
      for _ = 1, 40 do
        local c, r = spot(top)
        if c then kind[at(c, r)] = EMBER end
      end
    end
  end

  -- What lies on the floor of hollows, and vents in the halls of the last layer.
  for _, room in ipairs(rooms) do
    local r = room.r
    while r < H and kind[at(room.c, r)] == OPEN do r = r + 1 end
    if room.layer >= 3 and r > room.r then
      for i = 0, room.layer == 3 and 1 or 0 do
        loose[#loose + 1] = { find = (room.layer - 1) * 3 + 1 + random(2), x = (room.c - 0.5) * T + i * 9 - 4, y = (r - 1) * T - 7, vy = 0 }
      end
    end
    if room.layer == 5 and kind[at(room.c, r)] ~= WALL then
      local side = room.c + (random(2) == 1 and 1 or -1)
      local y = room.r
      while y < H and kind[at(side, y)] == OPEN do y = y + 1 end
      if y > room.r and kind[at(side, y)] ~= WALL and find[at(side, y)] < Rules.FIRST_KEEP then
        kind[at(side, y)], find[at(side, y)] = VENT, 0
        vents[#vents + 1] = { c = side, r = y, time = random(240) }
      end
    end
  end

  -- No stones right above and right below a door.
  for _, door in ipairs(doors) do
    for y = door.row - 6, door.row + 5 do
      for x = door.c - 1, door.c + 1 do
        local k = kind[at(x, y)]
        if k == STONE or k == LOOSE then kind[at(x, y)] = EARTH end
      end
    end
  end

  -- Whoever just holds down for the first time meets no stone for a while, but two finds.
  for y = 1, 14 do
    local i = at(Rules.PAD, y)
    if kind[i] == STONE or kind[i] == LOOSE then kind[i] = EARTH end
  end
  find[at(Rules.PAD, 5)], find[at(Rules.PAD, 10)] = 1, 2

  state.seed, state.kind, state.find, state.water, state.gas = seed, pack(kind), pack(find), pack(water), pack(gas)
  state.loose, state.vents, state.doors, state.falling = loose, vents, doors, {}
  state.changed = 0
  state.worms = {}
  for i = 1, 2 do
    local x, y = (i * 8 - 0.5) * T, (Rules.LAYERS[4].top + i * 11) * T
    state.worms[i] = { x = x, y = y, dir = i * 2.0, mode = "roam", tx = x, ty = y, time = 0, shy = 0, trail = {} }
  end
end

-- Lets a find lie free in the world.
function Land.drop(find, x, y, vx)
  state.loose[#state.loose + 1] = { find = find, x = x, y = y, vy = -1.2, vx = vx or 0, wait = 30 }
end

-- A stone without earth below it starts to shake, and then it falls.
local function undermine(c, r)
  if Land.kind(c, r) == LOOSE and Land.kind(c, r + 1) == OPEN then
    set(state.kind, c, r, OPEN)
    state.falling[#state.falling + 1] = { x = (c - 0.5) * T, y = (r - 0.5) * T, vy = 0, time = 42 }
    state.changed = state.changed + 1
    emit("loosen")
    undermine(c, r - 1)
  end
end

-- Opens a cell. Returns the find that was in it, or 0.
function Land.open(c, r)
  local find = Land.find(c, r)
  set(state.kind, c, r, OPEN)
  if find > 0 then set(state.find, c, r, 0) end
  state.changed = state.changed + 1
  undermine(c, r - 1)
  return find
end

-- Can a digger without any tool get from the grass to each door, digging only down and sideways,
-- and back? Everything that was dug stays open, so the way back is the way there.
function Land.passable()
  local from = 1
  for n, door in ipairs(state.doors) do
    local seen, now = {}, {}
    for c = 1, W do
      local free = from == 1 or math.abs(c - state.doors[n - 1].c) <= 1
      if free then now[#now + 1] = { c, from }; seen[at(c, from)] = true end
    end
    local found = false
    while #now > 0 do
      local cell = table.remove(now)
      local c, r = cell[1], cell[2]
      if r == door.row - 1 and math.abs(c - door.c) <= 1 then found = true break end
      for _, d in ipairs({ { 0, 1 }, { 1, 0 }, { -1, 0 } }) do
        local x, y = c + d[1], r + d[2]
        if x >= 1 and x <= W and y < door.row and not seen[at(x, y)] then
          local k = Land.kind(x, y)
          if k == OPEN or k == EARTH or k == EMBER then
            seen[at(x, y)] = true
            now[#now + 1] = { x, y }
          end
        end
      end
    end
    if not found then return false, n end
    from = door.row + 2
  end
  return true
end

return Land
