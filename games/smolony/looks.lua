-- The entities that show units, buildings and shots.

local Map = require("map")
local floor, max, sqrt = math.floor, math.max, math.sqrt
local CELL = Map.CELL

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

return {
  GROUND = GROUND, PATCHES = PATCHES, RINGS = RINGS, OVER_MAP = OVER_MAP, looks = looks,
  poses = poses, BODY = BODY, FEET = FEET, PICTURES = PICTURES, turn_to = turn_to, show_unit = show_unit,
  animate = animate, show_bar = show_bar, hide_bar = hide_bar, show_health = show_health,
  show_cover = show_cover, forget_look = forget_look, show_smoke = show_smoke, show_shot = show_shot,
  clear_old_shots = clear_old_shots,
}
