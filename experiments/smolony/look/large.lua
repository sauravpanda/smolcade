-- A large random map in the way the game makes its own, to try the land module: both colonies
-- have the same land, turned by half. While it runs, woods are used up and houses are built.
local P = require("pictures")
local Land, People, B = require("land"), require("people"), require("buildings")
local add, random, floor = People.add, math.random, math.floor
local G = { w = 1600, h = 1440 }
local W, H = G.w, G.h

local boxes, things, buildings, river, fords -- of the map now
local function clear_of(x1, y1, x2, y2)
  if x1 < 16 or y1 < 30 or x2 > W - 16 or y2 > H - 16 then return false end
  for _, b in ipairs(boxes) do
    if x1 < b[3] and x2 > b[1] and y1 < b[4] and y2 > b[2] then return false end
  end
  for i = 2, river and #river or 0 do
    local a, b = river[i - 1], river[i]
    local x, y = (x1 + x2) / 2, (y1 + y2) / 2
    local share = math.max(0, math.min(1, ((x - a[1]) * (b[1] - a[1]) + (y - a[2]) * (b[2] - a[2])) / ((b[1] - a[1]) ^ 2 + (b[2] - a[2]) ^ 2)))
    if (a[1] + share * (b[1] - a[1]) - x) ^ 2 + (a[2] + share * (b[2] - a[2]) - y) ^ 2 < (56 + (x2 - x1) / 2) ^ 2 then return false end
  end
  for _, f in ipairs(fords) do
    if (f.x - (x1 + x2) / 2) ^ 2 + (f.y - (y1 + y2) / 2) ^ 2 < 110 ^ 2 then return false end
  end
  return true
end

local function thing(kind, x, y, columns, rows, margin)
  local w, h = columns * 5, rows * 5
  if not clear_of(x - w - margin, y - h - margin, x + w + margin, y + h + margin) then return nil end
  boxes[#boxes + 1] = { x - w, y - h, x + w, y + h }
  things[#things + 1] = { kind = kind, x = x, y = y, columns = columns, rows = rows }
  return things[#things]
end
local function building(kind, x, y)
  local left, up, right, down = Land.room(kind)
  if not clear_of(x - left - 8, y - up - 8, x + right + 8, y + down + 8) then return nil end
  boxes[#boxes + 1] = { x - left, y - up, x + right, y + down }
  buildings[#buildings + 1] = { kind = kind, x = x, y = y }
  return buildings[#buildings]
end
-- Tries places around x, y until `count` things stand there and on the other side.
local function both(count, x, y, near, far, make)
  for _ = 1, count do
    for _ = 1, 40 do
      local a, r = random() * 6.283, near + (far - near) * random()
      local px, py = floor(x + math.cos(a) * r), floor(y + math.sin(a) * r * 0.8)
      local before = { #boxes, #things, #buildings }
      if make(px, py) then
        if make(W - px, H - py) then break end
        for i, list in ipairs({ boxes, things, buildings }) do while #list > before[i] do table.remove(list) end end
      end
    end
  end
end

local function make_map()
  boxes, things, buildings, river, fords = {}, {}, {}, nil, {}
  if random(3) > 1 then
    -- A river between the colonies, with three fords.
    river = {}
    local half = {}
    for i = 0, 3 do half[i] = { W / 2 + 170 - i * 40 + random(-70, 70), -60 + i * 220 } end
    for i = 0, 3 do river[#river + 1] = half[i] end
    river[#river + 1] = { W / 2, H / 2 }
    for i = 3, 0, -1 do river[#river + 1] = { W - half[i][1], H - half[i][2] } end
    fords = { { x = W / 2, y = H / 2 }, { x = (half[1][1] + half[2][1]) / 2, y = 270 }, { x = W - (half[1][1] + half[2][1]) / 2, y = H - 270 } }
  end
  local x, y = 250 + random(0, 60), 640 + random(-200, 200)
  building("town", x, y)
  building("town", W - x, H - y)
  local function put(kind, margin)
    return function(px, py) return thing(kind, px, py, 2, 2, margin) end
  end
  for _, kind in ipairs({ "barracks", "house", "house", "farm", "house", "barracks", "farm" }) do
    both(1, x, y + 20, 110, 240, function(px, py) return building(kind, px, py) end)
  end
  both(3, x, y, 130, 270, put("food", 20))
  both(2, x, y, 150, 290, put("gold", 20))
  both(5, x, y, 150, 320, put("wood", 16))
  local mid_x, mid_y = W / 4 + 40, H / 2
  both(2, mid_x, mid_y, 100, 760, put("gold", 20))
  both(4, mid_x, mid_y, 100, 760, put("food", 20))
  both(18, mid_x, mid_y, 60, 780, function(px, py) return thing("rock", px, py, random(2, 4), random(2, 5), 20) end)
  -- Forests: woods to cut, close together, and single trees around them.
  for _ = 1, 7 do
    local fx, fy = random(40, floor(W / 2 - 60)), random(60, H - 60)
    both(4, fx, fy, 0, 62, put("wood", 2))
    both(3, fx, fy, 40, 90, function(px, py) return thing("tree", px, py, 1, 1, 6) end)
  end
end

local function team_of(x) return x < W / 2 and "BLUE" or "RED" end

function G.start()
  make_map()
  local blue, red = buildings[1], buildings[2]
  local roads = { { blue, red } }
  for _, b in ipairs({ blue, red }) do
    -- Paths to the nearest gold and wood, and to the fords.
    for _, kind in ipairs({ "gold", "wood" }) do
      local best, best_far
      for _, t in ipairs(things) do
        local far = (t.x - b.x) ^ 2 + (t.y - b.y) ^ 2
        if t.kind == kind and (not best or far < best_far) then best, best_far = t, far end
      end
      if best then roads[#roads + 1] = { b, { x = best.x, y = best.y + 22 } } end
    end
  end
  -- The path to a ford goes on for a bit on the other side.
  for i = 2, #fords do
    local up = fords[i].y < H / 2
    roads[#roads + 1] = { up and red or blue, { x = fords[i].x + (up and -100 or 100), y = fords[i].y } }
  end
  for _, b in ipairs(buildings) do b.shown = B.add(b.kind, team_of(b.x), b.x, b.y, 2) end
  Land.start({ w = W, h = H, seed = random(1, 1000000), things = things, buildings = buildings, roads = roads, river = river, fords = fords })
  G.views = { { blue.x, blue.y + 20 }, { fords[1] and fords[1].x or W / 2, H / 2 }, { red.x, red.y }, { W / 2, 200 }, { 320, H - 240 } }
  state.camera.x, state.camera.y = blue.x, blue.y + 20

  -- People: at work around the towns, and on the paths.
  local WORK = { wood = "chop", food = "forage", gold = "mine" }
  for _, t in ipairs(things) do
    if WORK[t.kind] and ((t.x - blue.x) ^ 2 + (t.y - blue.y) ^ 2 < 330 ^ 2 or (t.x - red.x) ^ 2 + (t.y - red.y) ^ 2 < 330 ^ 2) then
      for i, place in ipairs({ { -20, 2, 0 }, { 21, 2, 4 }, { 0, 19, 6 } }) do
        add("settler", team_of(t.x), t.x + place[1], t.y + place[2], { job = WORK[t.kind], way = place[3], since = i * 11, at = { t.x, t.y } })
      end
    end
  end
  for i, line in ipairs(Land.lines) do
    if line then
      local there = {}
      for k = 1, #line, 4 do there[#there + 1] = line[k] end
      for k = #there - 1, 2, -1 do there[#there + 1] = there[k] end
      for k = 1, math.min(16, #there // 3) do
        local at = k * (#there // math.min(16, #there // 3))
        local kind = i > 1 and "settler" or ({ "musketeer", "pikeman", "cavalry" })[k % 3 + 1]
        local p = there[at]
        add(kind, team_of(p[1]), p[1], p[2], { job = "round", march = true, rest = 0, stops = there, stop = at % #there + 1, speed = 0.22 })
      end
    end
  end
  state.next_change = state.tick + 240
end

-- Now and then a wood is used up, and a house is built close to a town.
function G.update()
  for _, b in ipairs(buildings) do
    if b.done_at and state.tick >= b.done_at then
      B.set(b.shown, b.shown.stage + 1)
      b.done_at = b.shown.stage < 2 and state.tick + 200 or nil
    end
  end
  if state.tick < state.next_change then return end
  state.next_change = state.tick + 240
  local town = buildings[random(1, 2)]
  local best, best_far
  for i, t in ipairs(things) do
    local far = (t.x - town.x) ^ 2 + (t.y - town.y) ^ 2
    if (t.kind == "wood" or t.kind == "food") and (not best or far < best_far) then best, best_far = i, far end
  end
  if best then
    local t = table.remove(things, best)
    for i, b in ipairs(boxes) do
      if b[1] == t.x - 10 and b[2] == t.y - 10 then table.remove(boxes, i) break end
    end
    Land.used_up(t)
    emit("used up")
    for n = 1, state.made do
      local p = state.people[n]
      if p and p.at and p.at[1] == t.x and p.at[2] == t.y then remove(p.e) state.people[n] = nil end
    end
  end
  for _ = 1, 30 do
    if #buildings >= 30 then break end
    local a, r = random() * 6.283, 100 + random() * 260
    local x, y = floor(town.x + math.cos(a) * r), floor(town.y + math.sin(a) * r * 0.8)
    local left, up, right, down = Land.room("house")
    local b = not Land.on_road(x - left, y - up, x + right, y + down) and building("house", x, y)
    if b then
      b.shown, b.done_at = B.add("house", team_of(town.x), b.x, b.y, 0), state.tick + 200
      Land.build(b)
      emit("house")
      break
    end
  end
end

-- For tests.
function G.now() return { things = things, buildings = buildings, river = river, fords = fords } end
return G
