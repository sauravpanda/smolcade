-- The landing places at the two fords: who holds them, what they give, and how they look.

local Rules = require("rules")
local Map = require("map")
local Looks = require("looks")
local Land = require("land")
local Colony = require("colony")
local P = require("pictures")
local LANDING, PLAYER, RIVAL, RIVER, TEAM_COLORS = Rules.LANDING, Rules.PLAYER, Rules.RIVAL, Rules.RIVER, Rules.TEAM_COLORS
local tell = Colony.tell

local EVERY = 6            -- ticks between two looks at who is there
local NOBODY = "#efe6cf"   -- the color of a flag without an owner

-- How many soldiers of each side are at each place.
local function count_soldiers()
  for _, place in ipairs(state.landings) do place.here[1], place.here[2] = 0, 0 end
  for _, unit in ipairs(state.units) do
    if unit.kind ~= "settler" then
      for _, place in ipairs(state.landings) do
        if (unit.x - place.x) ^ 2 + (unit.y - place.y) ^ 2 <= LANDING.reach ^ 2 then
          place.here[unit.team] = place.here[unit.team] + 1
        end
      end
    end
  end
end

local function change_owner(i, place, team)
  local loser = place.owner
  place.owner, place.by, place.progress = team, nil, 0
  -- For whoever measures: how often it was taken, and how often from the other side.
  place.taken, place.changed = place.taken + 1, place.changed + (loser and 1 or 0)
  if loser and state.sides[loser].land_at == i then state.sides[loser].land_at = nil end
  if team == PLAYER then
    tell(PLAYER, "The " .. place.name .. " landing is yours: 30 gold and 30 shipment points a minute.", place)
  else
    tell(PLAYER, "The rival has taken the " .. place.name .. " landing. Tap here to look.", place)
  end
  emit("landing " .. team)
end

-- Where a side's shipped soldiers go ashore: the place it chose, if it still holds it, or nil for home.
local function chosen_place(team)
  local place = state.landings[state.sides[team].land_at]
  return place and place.owner == team and place or nil
end

-- Makes a place the one where shipped soldiers land, or home if `i` is nil. False and why not if
-- the side does not hold it.
local function choose(team, i)
  local place = state.landings[i]
  if place and place.owner ~= team then
    return false, "The " .. place.name .. " landing is not yours. Keep soldiers there for 8 seconds, with no enemy soldiers near."
  end
  state.sides[team].land_at = i
  return true
end

-- What comes after the place that is chosen now: home, then each place the side holds.
local function next_choice(team)
  for i = (state.sides[team].land_at or 0) + 1, #state.landings do
    if state.landings[i].owner == team then return i end
  end
end

local function run()
  if state.tick % EVERY == 0 then
    count_soldiers()
    for i, place in ipairs(state.landings) do
      local alone = place.here[PLAYER] > 0 and place.here[RIVAL] == 0 and PLAYER or place.here[RIVAL] > 0 and place.here[PLAYER] == 0 and RIVAL
      if alone and alone ~= place.owner then
        if place.by ~= alone then place.by, place.progress = alone, 0 end
        place.progress = place.progress + EVERY
        if place.progress >= LANDING.time then change_owner(i, place, alone) end
      else
        place.by, place.progress = nil, 0
      end
    end
  end
  for _, place in ipairs(state.landings) do
    local side = state.sides[place.owner]
    if side then
      side.held = side.held + 1
      if state.tick % LANDING.pace == 0 then
        Colony.earn(side, "gold", 1)
        Colony.add_points(place.owner, 1)
        side.landing_gold = side.landing_gold + 1
      end
    end
  end
end

-- ---- How they look

-- The jetty is on the bank above the ford, with a flag in the color of the owner. A boat lies there
-- if the owner's shipments land here. While somebody takes the place, a bar fills.
local JETTY_UP, BAR_W = RIVER.ford + 26, 48
local function jetty_of(place)
  local y = place.y - JETTY_UP
  return state.river[y // Map.CELL + 1] - 27, y
end

local parts = {}
local function start()
  parts = {}
  for i, place in ipairs(state.landings) do
    local x, y = jetty_of(place)
    Land.lay("jetty", x, y, { layer = -48 })
    local layer = Looks.OVER_MAP
    parts[i] = {
      flag = P.put("flag", x - 14, y + 16, { name = "w_flag" .. i, scale = 1.5, layer = math.floor(y + 16) }),
      boat = P.put("boat", x + 34, y + 6, { name = "w_boat" .. i, layer = -47 }),
      back = create("w_back" .. i, { x = place.x - BAR_W / 2 - 1, y = place.y - 1, w = BAR_W + 2, h = 7, color = "#1a120b", visible = false, layer = layer }),
      bar = create("w_bar" .. i, { x = place.x - BAR_W / 2, y = place.y, w = 0, h = 5, color = NOBODY, visible = false, layer = layer + 1 }),
    }
  end
end

local function clear()
  for _, part in ipairs(parts) do
    for _, entity in pairs(part) do remove(entity) end
  end
  parts = {}
end

local function set(entity, key, value) if entity[key] ~= value then entity[key] = value end end

local function draw()
  for i, place in ipairs(state.landings) do
    local part, owner = parts[i], place.owner
    set(part.flag, "color", owner and TEAM_COLORS[owner] or NOBODY)
    set(part.flag, "frame", (state.tick // 7 + i * 3) % 8)
    set(part.boat, "visible", owner ~= nil and state.sides[owner].land_at == i)
    if owner then set(part.boat, "color", TEAM_COLORS[owner]) end
    set(part.back, "visible", place.by ~= nil)
    set(part.bar, "visible", place.by ~= nil)
    if place.by then
      set(part.bar, "color", TEAM_COLORS[place.by])
      set(part.bar, "w", BAR_W * place.progress / LANDING.time)
    end
  end
end

-- The number of the landing place at x, y on the map: the ford, the jetty or the flag.
local function at(x, y)
  for i, place in ipairs(state.landings) do
    local jx, jy = jetty_of(place)
    if math.abs(x - place.x) <= 40 and math.abs(y - place.y) <= RIVER.ford
      or x >= jx - 22 and x <= jx + 52 and y >= jy - 26 and y <= jy + 26 then return i, place end
  end
end

return {
  run = run, start = start, clear = clear, draw = draw, at = at, choose = choose, chosen_place = chosen_place,
  next_choice = next_choice, NOBODY = NOBODY,
}
