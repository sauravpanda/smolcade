-- What moves: belts, crossings, splitters and machines. Knows nothing of pictures.
--
-- state.things[tile] is what stands on a tile. Tiles count from 1, row by row. All kinds
-- share one idea: whoever has room asks its neighbours, and takes from one of them after the
-- other. So belts join fairly, and a good is always in exactly one place.
--
-- A good is { id, kind, p, from }: p is how far it has come on its tile, from 0 where it
-- enters to 64 where it leaves, and `from` the side it came from. Below 0 it is still
-- inside the machine or splitter that gave it.

local R = require("rules")
local COLUMNS, ROWS, DX, DY, LENGTH, GAP, PACE = R.COLUMNS, R.ROWS, R.DX, R.DY, R.LENGTH, R.GAP, R.PACE
local GOODS, HOLDS, OUT, RECIPES, MACHINES, SPEED = R.GOODS, R.HOLDS, R.OUT, R.RECIPES, R.MACHINES, R.SPEED
local Flow = {}

local function tile_at(column, row)
  if column < 1 or row < 1 or column > COLUMNS or row > ROWS then return nil end
  return (row - 1) * COLUMNS + column
end
local function place_of(tile) return (tile - 1) % COLUMNS + 1, (tile - 1) // COLUMNS + 1 end
local function back(side) return (side + 1) % 4 + 1 end
Flow.tile_at, Flow.place_of, Flow.back = tile_at, place_of, back

-- BESIDE[tile][side] is the next tile that way, or false.
local BESIDE = {}
for tile = 1, COLUMNS * ROWS do
  local column, row = place_of(tile)
  BESIDE[tile] = {}
  for side = 1, 4 do BESIDE[tile][side] = tile_at(column + DX[side], row + DY[side]) or false end
end
Flow.BESIDE = BESIDE

-- The recipe that a machine follows with what it has: { needs, makes }. nil if more than one is possible.
local function recipe_of(thing)
  local found
  for _, recipe in ipairs(RECIPES[thing.kind] or {}) do
    local fits, uses = true, {}
    for _, kind in ipairs(recipe.needs) do uses[kind] = true end
    for _, kind in ipairs(GOODS) do if (thing.has[kind] or 0) > 0 and not uses[kind] then fits = false end end
    if fits then
      if found then return nil end
      found = recipe
    end
  end
  return found
end
Flow.recipe_of = recipe_of

-- Could this machine ever use the good, with what it has now?
local function can_use(thing, kind)
  for _, recipe in ipairs(RECIPES[thing.kind] or {}) do
    local uses, fits = false, true
    for _, need in ipairs(recipe.needs) do if need == kind then uses = true end end
    -- A kiln has one good per recipe and may mix them. The others must fit what is there.
    if uses and thing.kind ~= "kiln" then
      for have, count in pairs(thing.has) do
        local known = false
        for _, need in ipairs(recipe.needs) do if need == have then known = true end end
        if count > 0 and not known then fits = false end
      end
    end
    if uses and fits then return true end
  end
  return false
end
Flow.can_use = can_use

-- Has this row of goods room for one that starts at `p`?
local function room(items, p)
  local count = #items
  return count == 0 or count < R.ON_BELT and items[count].p >= p + GAP
end

-- Does `thing` take this good from the neighbour at `side`? `p` is where it would start.
local function takes(thing, kind, side, p)
  local what = thing.kind
  if what == "belt" then return side ~= thing.dir and room(thing.items, p) end
  if what == "crossing" then
    local lane = thing.lanes[side % 2 + 1]
    return side == back(lane.dir) and room(lane.items, p)
  end
  if what == "splitter" then return #thing.items == 0 end
  if what == "pier" then return true end
  if what == "digger" or side == thing.dir then return false end
  return (thing.has[kind] or 0) < HOLDS and can_use(thing, kind)
end

-- A splitter gives to every neighbour that leads away from it.
local function leads_away(splitter, side)
  local to = state.things[BESIDE[splitter.tile][side]]
  if not to then return false end
  if to.kind == "belt" then return to.dir ~= back(side) end
  if to.kind == "crossing" then return to.lanes[side % 2 + 1].dir == side end
  if to.kind == "splitter" then return false end -- two of them would play catch
  return to.kind == "pier" or to.kind ~= "digger" and to.dir ~= back(side)
end
Flow.leads_away = leads_away

-- The good that `giver` would hand over at its side `side` now, and where it would start.
local function offer(giver, side)
  if giver.tile == state.at_finger then return nil end
  local what = giver.kind
  if what == "belt" or what == "crossing" then
    local lane = what == "belt" and giver or giver.lanes[side % 2 + 1]
    local first = lane.items[1]
    if lane.dir == side and first and first.p >= LENGTH then return first.kind, 0 end
  elseif what == "splitter" then
    local item = giver.items[1]
    if not item or item.p < GAP then return nil end
    -- The next side after the last one that has room now.
    for i = 1, 4 do
      local other = (giver.last + i - 1) % 4 + 1
      if other ~= item.from and leads_away(giver, other)
        and takes(state.things[BESIDE[giver.tile][other]], item.kind, back(other), -GAP) then
        if other == side then return item.kind, -GAP end
        return nil
      end
    end
  elseif what ~= "pier" and giver.dir == side and giver.out[1] then
    return giver.out[1], -GAP / 2
  end
end

-- Takes the good out of `giver`, and returns it.
local function hand_over(giver, side)
  if giver.out then
    local kind = table.remove(giver.out, 1)
    state.last_item = state.last_item + 1
    return { id = state.last_item, kind = kind }
  end
  if giver.kind == "splitter" then giver.last = side end
  return table.remove((giver.kind == "crossing" and giver.lanes[side % 2 + 1] or giver).items, 1)
end

local events -- filled by step: what the pictures and goals need to know

local function receive(thing, item, side, p)
  local what = thing.kind
  if what == "pier" then
    events.delivered[#events.delivered + 1] = { kind = item.kind, tile = thing.tile, id = item.id }
  elseif thing.has then
    thing.has[item.kind] = (thing.has[item.kind] or 0) + 1
    events.swallowed[#events.swallowed + 1] = item.id
  else
    item.p, item.from = p, side
    local items = what == "crossing" and thing.lanes[side % 2 + 1].items or thing.items
    items[#items + 1] = item
  end
end

-- Asks the neighbours, starting after the one that gave last.
local function pull(thing)
  local many = thing.has ~= nil or thing.kind == "pier" or thing.kind == "crossing"
  local start = thing.turn or 0
  for i = 1, 4 do
    local side = (start + i - 1) % 4 + 1
    local giver = state.things[BESIDE[thing.tile][side]]
    if giver then
      local kind, p = offer(giver, back(side))
      if kind and takes(thing, kind, side, p) then
        receive(thing, hand_over(giver, back(side)), side, p)
        thing.turn = side
        if not many then return end
      end
    end
  end
end

local function advance(items, last)
  local limit = last
  for i = 1, #items do
    local item = items[i]
    if item.p < limit then item.p = item.p + PACE end
    limit = item.p - GAP
  end
end

-- Why a machine stands still: "full" (no way out), "waits" for a good, or "wrong", a good at
-- its door that it cannot use. nil while it works.
local function trouble(thing)
  if #thing.out >= OUT then return "full" end
  if thing.kind == "digger" then return nil end
  for side = 1, 4 do
    local giver = side ~= thing.dir and state.things[BESIDE[thing.tile][side]]
    if giver and giver.kind ~= "splitter" then
      local kind = offer(giver, back(side))
      if kind and not can_use(thing, kind) then return "wrong", kind end
    end
  end
  local recipe = recipe_of(thing)
  if recipe then
    for _, kind in ipairs(recipe.needs) do
      if (thing.has[kind] or 0) == 0 then return "waits", kind end
    end
  end
  return "waits"
end

local function run_machine(thing)
  local machine = MACHINES[thing.kind]
  if not thing.making and #thing.out < OUT then
    if thing.kind == "digger" then
      thing.making = state.fields[thing.tile]
    else
      local recipes = RECIPES[thing.kind]
      for i = 1, #recipes do
        local n = ((thing.recipe or 0) + i - 1) % #recipes + 1
        local ready = true
        for _, kind in ipairs(recipes[n].needs) do if (thing.has[kind] or 0) == 0 then ready = false end end
        if ready then
          for _, kind in ipairs(recipes[n].needs) do
            thing.has[kind] = thing.has[kind] - 1
            state.used[kind] = state.used[kind] + 1
          end
          thing.recipe, thing.making = n, recipes[n].makes
          break
        end
      end
    end
  end
  if thing.making then
    thing.done = thing.done + SPEED[thing.level]
    if thing.done >= machine.time * SPEED[1] then
      thing.out[#thing.out + 1] = thing.making
      state.made[thing.making] = state.made[thing.making] + 1
      thing.making, thing.done = nil, 0
    end
    thing.why, thing.what, thing.still = nil, nil, 0
  else
    thing.why, thing.what = trouble(thing)
    thing.still = thing.still + 1
  end
  -- How much of its time it works, over the last ten seconds or so.
  thing.busy = thing.busy + ((thing.making and 1 or 0) - thing.busy) / 600
end

-- One tick of the whole factory. Returns what was delivered and what went into machines.
function Flow.step()
  events = { delivered = {}, swallowed = {} }
  -- Where a finger lays a belt right now, nothing goes on from the tile before the last: it may
  -- be about to cross the last one, and must not leave goods on it.
  local path = state.stroke and state.stroke.path
  state.at_finger = path and path[#path - 1]
  local things = state.things
  for tile = 1, COLUMNS * ROWS do
    local thing = things[tile]
    if thing then
      if thing.kind == "belt" then advance(thing.items, LENGTH)
      elseif thing.kind == "crossing" then
        advance(thing.lanes[1].items, LENGTH)
        advance(thing.lanes[2].items, LENGTH)
      elseif thing.kind == "splitter" then advance(thing.items, GAP)
      elseif thing.has then run_machine(thing) end
    end
  end
  for tile = 1, COLUMNS * ROWS do
    local thing = things[tile]
    if thing and thing.kind ~= "digger" then pull(thing) end
  end
  for tile = 1, COLUMNS * ROWS do
    local thing = things[tile]
    if thing and thing.kind == "splitter" then
      -- What it holds in the middle now found nobody who takes it.
      local held = thing.items[1] and thing.items[1].p >= GAP
      thing.why, thing.still = held and "full" or nil, held and thing.still + 1 or 0
    end
  end
  return events
end

-- Counts every good on the map, by kind: on belts, waiting in machines and finished in them.
function Flow.on_map()
  local count = {}
  for _, kind in ipairs(GOODS) do count[kind] = 0 end
  local function add(items) for _, item in ipairs(items) do count[item.kind] = count[item.kind] + 1 end end
  for _, thing in pairs(state.things) do
    if thing.items then add(thing.items) end
    if thing.lanes then add(thing.lanes[1].items) add(thing.lanes[2].items) end
    if thing.has then
      for kind, n in pairs(thing.has) do count[kind] = count[kind] + n end
      for _, kind in ipairs(thing.out) do count[kind] = count[kind] + 1 end
    end
  end
  return count
end

return Flow
