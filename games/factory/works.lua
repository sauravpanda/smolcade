-- The map, and all that a person can build on it. Knows nothing of pictures or touches.

local R = require("rules")
local Flow = require("flow")
local BESIDE, back, tile_at, place_of = Flow.BESIDE, Flow.back, Flow.tile_at, Flow.place_of
local MACHINES, COLUMNS, ROWS, GAP = R.MACHINES, R.COLUMNS, R.ROWS, R.GAP
local random = math.random
local Works = {}

Works.PIER = { tile_at(14, 5), tile_at(14, 6), tile_at(14, 7) }
Works.SHORE = 13 -- the last column of land

-- ---- The map

local function make_map()
  state.fields, state.rocks, state.things = {}, {}, {}
  for _, tile in ipairs(Works.PIER) do state.things[tile] = { kind = "pier", tile = tile } end
  -- Wax is always near the pier. Sand and ore are further away, on either side.
  local wax_below, sand_first = random(0, 1) == 1, random(0, 1) == 1
  local function field(kind, column, row, columns, rows)
    for r = row, row + rows - 1 do
      for c = column, column + columns - 1 do state.fields[tile_at(c, r)] = kind end
    end
  end
  field("wax", random(7, 9), wax_below and random(8, 9) or random(1, 2), 3, 2)
  local first, second = "sand", "ore"
  if not sand_first then first, second = second, first end
  field(first, random(1, 3), random(1, 2), 3, 2)
  field(second, random(1, 3), random(8, 9), 3, 2)
  -- Rocks stand alone and away from fields and pier, so that they close no way.
  local tries = 0
  while #state.rocks < 5 and tries < 200 do
    tries = tries + 1
    local column, row = random(2, 11), random(2, 9)
    local free = true
    for c = column - 1, column + 1 do
      for r = row - 1, row + 1 do
        local tile = tile_at(c, r)
        if state.fields[tile] then free = false end
        for _, rock in ipairs(state.rocks) do if rock == tile then free = false end end
      end
    end
    if free then state.rocks[#state.rocks + 1] = tile_at(column, row) end
  end
end

-- Can anything stand there at all?
local function is_land(tile)
  if not tile or (tile - 1) % COLUMNS + 1 > Works.SHORE then return false end
  for _, rock in ipairs(state.rocks) do if rock == tile then return false end end
  return true
end
Works.is_land = is_land

-- ---- Removing. What lay on a tile is cleared away and counted, never just gone.

local function clear(items)
  for _, item in ipairs(items) do state.cleared[item.kind] = state.cleared[item.kind] + 1 end
end

local function empty(thing)
  if thing.items then clear(thing.items) end
  if thing.lanes then clear(thing.lanes[1].items) clear(thing.lanes[2].items) end
  if thing.has then
    for kind, count in pairs(thing.has) do state.cleared[kind] = state.cleared[kind] + count end
    for _, kind in ipairs(thing.out) do state.cleared[kind] = state.cleared[kind] + 1 end
  end
end

-- Does the neighbour at `side` lead into this tile?
local function fed_from(tile, side)
  local other = state.things[BESIDE[tile][side]]
  return other and (other.dir == back(side) or other.kind == "splitter" or other.lanes and other.lanes[side % 2 + 1].dir == back(side)) or false
end
local function is_fed(tile) return fed_from(tile, 1) or fed_from(tile, 2) or fed_from(tile, 3) or fed_from(tile, 4) end

-- Returns the coins that came back, or nil if there is nothing to remove.
function Works.take_away(tile)
  local thing = state.things[tile]
  if not thing or thing.kind == "pier" then return nil end
  empty(thing)
  state.things[tile] = nil
  local paid = thing.paid or 0
  state.coins = state.coins + paid
  return paid
end

-- ---- Machines

function Works.price(kind) return MACHINES[kind].cost end

-- Can this machine stand there? If not, says why.
function Works.can_place(kind, tile)
  if not state.open[kind] then return false, "Not yet. Reach the next goals first." end
  if not is_land(tile) then return false, "Nothing can stand there." end
  local there = state.things[tile]
  if there and there.kind ~= "belt" then return false, "Something stands there already." end
  if kind == "digger" and not state.fields[tile] then return false, "A digger must stand on wax, sand or ore." end
  if state.coins < MACHINES[kind].cost then
    return false, "That costs " .. MACHINES[kind].cost - state.coins // 1 .. " coins more than you have."
  end
  return true
end

-- Which way a new machine looks: like the belt it replaces, to the pier, on from a belt that ends
-- here, or to a belt that starts here. Never onto a belt in use, if there is another way.
local function best_way(tile)
  local there = state.things[tile]
  if there then return there.dir end
  local starts, free, on
  for side = 1, 4 do
    local next_to = BESIDE[tile][side]
    local other = state.things[next_to]
    if other and other.kind == "pier" then return side end
    if other and other.kind == "belt" and other.dir ~= back(side) and not is_fed(next_to) then starts = starts or side end
    if other and other.dir == back(side) and not state.things[BESIDE[tile][back(side)]] then on = back(side) end
    if not other and is_land(next_to) then free = free or side end
  end
  return starts or on or free or 1
end

function Works.place(kind, tile)
  local ok, why = Works.can_place(kind, tile)
  if not ok then return nil, why end
  local dir = best_way(tile)
  Works.take_away(tile)
  local cost = MACHINES[kind].cost
  state.coins = state.coins - cost
  local thing = { kind = kind, tile = tile, paid = cost, level = 1 }
  if kind == "splitter" then
    thing.items, thing.last, thing.still = {}, 4, 0
  else
    thing.dir, thing.has, thing.out, thing.done, thing.busy, thing.still = dir, {}, {}, 0, 0, 0
  end
  state.things[tile] = thing
  return thing
end

-- Goods that came from where the belt now leads count as coming from behind.
local function turn_belt(belt, dir)
  belt.dir = dir
  for _, item in ipairs(belt.items) do if item.from == dir then item.from = back(dir) end end
end

function Works.turn(tile)
  local thing = state.things[tile]
  if not thing or not thing.dir then return false end
  local dir = thing.dir % 4 + 1
  if thing.kind == "belt" then turn_belt(thing, dir) else thing.dir = dir end
  return true
end

function Works.better_price(thing)
  if not thing.has or thing.level >= #R.SPEED then return nil end
  return MACHINES[thing.kind].cost * R.BETTER[thing.level + 1]
end

function Works.improve(tile)
  local thing = state.things[tile]
  local price = thing and Works.better_price(thing)
  if not price or not state.open.faster or state.coins < price then return false end
  state.coins, thing.paid, thing.level = state.coins - price, thing.paid + price, thing.level + 1
  return true
end

-- ---- Belts, laid by strokes

-- state.stroke is one drag: the tiles it went over, which of them it made new, and how the
-- others were before, so that dragging back undoes it.
function Works.start_stroke(tile)
  state.stroke = { path = { tile }, new = {}, before = {} }
  if state.things[tile] or not is_land(tile) then return end
  -- A belt that starts right beside a digger that leads nowhere starts at the digger. Not at other
  -- machines, which such a belt may as well be meant to feed.
  for side = 1, 4 do
    local machine = state.things[BESIDE[tile][side]]
    if machine and machine.kind == "digger" and not state.things[BESIDE[machine.tile][machine.dir]] then
      state.stroke.path = { machine.tile }
      Works.stroke_to(back(side))
      return
    end
  end
end

-- Turns a belt that is crossed straight on into a crossing of both.
local function cross(tile, side)
  local belt = state.things[tile]
  local lanes = {}
  for _, item in ipairs(belt.items) do item.from = back(belt.dir) end
  lanes[belt.dir % 2 + 1] = { dir = belt.dir, items = belt.items }
  lanes[side % 2 + 1] = { dir = side, items = {} }
  state.things[tile] = { kind = "crossing", tile = tile, lanes = lanes }
end

local function undo_last()
  local stroke = state.stroke
  local path = stroke.path
  local last, left = path[#path], path[#path - 1]
  if stroke.new[last] then Works.take_away(last) end
  stroke.new[last] = nil
  path[#path] = nil
  local thing, dir = state.things[left], stroke.before[#path]
  if dir and thing and thing.kind == "crossing" then
    local other = thing.lanes[(dir + 1) % 2 + 1]
    if #other.items == 0 then
      state.things[left] = { kind = "belt", tile = left, dir = dir, items = thing.lanes[dir % 2 + 1].items }
    end
  elseif dir and thing and thing.dir then
    if thing.kind == "belt" then turn_belt(thing, dir) else thing.dir = dir end
  end
  stroke.before[#path] = nil
end

-- The stroke goes on from its last tile to the one at `side`. Returns false where it cannot.
function Works.stroke_to(side)
  local stroke = state.stroke
  local path, new = stroke.path, stroke.new
  local here = path[#path]
  local there = BESIDE[here][side]
  if not there or not is_land(there) and not state.things[there] then return false end
  if path[#path - 1] == there then undo_last() return true end
  local thing = state.things[here]
  local straight = #path > 1 and BESIDE[path[#path - 1]][side] == here
  -- One value for each step, false if there is nothing to undo.
  stroke.before[#path] = thing and not new[here] and thing.dir or false
  if thing and thing.kind == "belt" then
    -- A corner that nothing feeds from behind has no line to cross: it turns.
    local crosses = straight and not new[here] and thing.dir % 2 ~= side % 2 and fed_from(here, back(thing.dir))
    if crosses then cross(here, side) else turn_belt(thing, side) end
  elseif thing and thing.kind == "crossing" then
    local lane = thing.lanes[side % 2 + 1]
    if straight and lane.dir ~= side then
      lane.dir = side
      for _, item in ipairs(lane.items) do item.from = back(side) end
    end
  elseif thing and thing.dir then
    thing.dir = side
  elseif not thing and is_land(here) then
    state.things[here] = { kind = "belt", tile = here, dir = side, items = {} }
    new[here] = true
  end
  if state.things[there] then
    new[there] = nil -- a stroke that comes back over itself crosses itself
  else
    state.things[there] = { kind = "belt", tile = there, dir = side, items = {} }
    new[there] = true
  end
  path[#path + 1] = there
  return true
end

-- ---- A new game

function Works.start()
  state.tick, state.last_item, state.coins, state.goal, state.have = 0, 0, R.START_COINS, 1, 0
  state.recent, state.open, state.reached = {}, { digger = true }, {}
  state.made, state.used, state.delivered, state.cleared = {}, {}, {}, {}
  for _, kind in ipairs(R.GOODS) do
    state.made[kind], state.used[kind], state.delivered[kind], state.cleared[kind] = 0, 0, 0, 0
  end
  state.selected, state.tool, state.stroke, state.press = nil, nil, nil, nil
  make_map()
end

-- What the pier took. Returns the goal that this reached, if any.
function Works.deliver(kind)
  state.delivered[kind] = state.delivered[kind] + 1
  state.coins = state.coins + R.PRICE[kind]
  local goal = R.GOALS[state.goal]
  if not goal or goal.good ~= kind then return nil end
  if goal.within then state.recent[#state.recent + 1] = state.tick else state.have = state.have + 1 end
end

-- Once each tick: has the goal been reached? Returns it, then.
function Works.check_goal()
  local goal = R.GOALS[state.goal]
  if not goal then return nil end
  if goal.within then
    local recent = {}
    for _, tick in ipairs(state.recent) do if state.tick - tick < R.MINUTE then recent[#recent + 1] = tick end end
    state.recent, state.have = recent, #recent
  end
  if state.have < goal.count then return nil end
  state.coins = state.coins + goal.pays
  if goal.opens then state.open[goal.opens] = true end
  state.reached[state.goal] = state.tick
  state.goal, state.have, state.recent = state.goal + 1, 0, {}
  return goal
end

return Works
