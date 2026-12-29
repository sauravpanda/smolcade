local art = require("art")

local function people(accept)
  local all = {}
  for n = 1, state.made do
    if state.people[n] and accept(state.people[n]) then all[#all + 1] = state.people[n] end
  end
  return all
end
local function with_job(job) return people(function(p) return p.job == job end) end

test("people walk, and their feet move with the way they go", function()
  local p = with_job("round")[1]
  p.rest = 0
  step(1)
  local x, y, steps = p.x, p.y, p.steps
  step(20)
  assert(p.x ~= x or p.y ~= y)
  assert(math.abs((p.steps - steps) % 8 - 20 * p.speed * 8 / 11.2) < 0.001)
  assert(p.e.sprite == p.kind .. "_walk_" .. p.way, p.e.sprite .. " for way " .. p.way)
end)

test("a walker looks where it goes", function()
  local p = with_job("round")[1]
  for way, to in ipairs({ { 50, 0 }, { 50, 50 }, { 0, 50 }, { -50, 50 }, { -50, 0 }, { -50, -50 }, { 0, -50 }, { 50, -50 } }) do
    p.rest, p.stops, p.stop = 0, { { p.x + to[1], p.y + to[2] } }, 1
    step(8)
    assert(p.way == way - 1, "way " .. p.way .. ", not " .. way - 1)
  end
end)

test("settlers do every kind of work, again and again", function()
  step(400)
  for _, work in ipairs({ "chop", "mine", "build" }) do
    assert(event_count(work) >= 8, work .. " " .. event_count(work))
  end
end)

test("the rows show every action in all directions and in both colors", function()
  local wanted, seen = {}, {}
  for name in pairs(art) do
    local kind = name:match("^(%a+_%a+)_%d$")
    if kind and not kind:find("^icon") then wanted[name .. " #3b79f8"], wanted[name .. " #f04026"] = true, true end
  end
  for _ = 1, 150 do
    step(10)
    for _, p in ipairs(with_job("show")) do seen[p.e.sprite .. " " .. p.e.color] = true end
  end
  for name in pairs(wanted) do assert(seen[name], name .. " never shows") end
end)

test("every building goes through all its stages", function()
  step(1300)
  for _, kind in ipairs({ "town", "house", "barracks", "farm", "foundry", "blockhouse", "province" }) do
    for _, stage in ipairs({ "started", "half built", "done", "damaged", "ruin" }) do
      if kind ~= "town" and kind ~= "province" or stage ~= "started" and stage ~= "half built" then
        assert(event_count(kind .. " " .. stage) > 0, kind .. " is never " .. stage)
      end
    end
  end
end)

test("all three kinds of soldiers fight and fall, and new ones come", function()
  step(3600)
  for _, what in ipairs({ "fire", "stab", "strike", "fall musketeer", "fall pikeman", "fall cavalry" }) do
    assert(event_count(what) > 0, what .. " never happens")
  end
  assert(event_count("fall musketeer") > 6, "only one troop came")
end)

test("the buttons show and go away", function()
  local function count() local n = 0 for _ in pairs(entities) do n = n + 1 end return n end
  step(1, "b") step(1)
  assert(exists("ui_icon19") and not exists("ui_paper"))
  step(1, "b") step(1)
  assert(exists("ui_paper"))
  step(1, "b") step(1)
  assert(not exists("ui_icon1") and not exists("ui_paper") and count() > 150)
end)

test("the camera moves by itself, and stays inside the land", function()
  local x = camera.x
  for _ = 1, 40 do
    step(100)
    assert(camera.x >= 0 and camera.x + screen.w / camera.zoom <= 800.01)
    assert(camera.y >= 0 and camera.y + screen.h / camera.zoom <= 800.01)
  end
  assert(camera.x ~= x)
end)

test("dragging moves the land with the finger", function()
  step(1, "@300,200")
  local x, y = camera.x, camera.y
  step(1, "@260,180")
  assert(math.abs(camera.x - (x + 20)) < 0.01 and math.abs(camera.y - (y + 10)) < 0.01)
end)

test("a changes how close the camera is", function()
  step(1, "a")
  step(90)
  assert(camera.zoom == 3)
  step(1, "a")
  step(90)
  assert(camera.zoom == 1.6)
end)

test("smoke goes away, and the picture stays small enough", function()
  local most = 0
  step(1, "b") step(1)
  for _ = 1, 60 do
    step(100)
    local count = 0
    for _ in pairs(entities) do count = count + 1 end
    most = math.max(most, count)
  end
  print("most entities: " .. most)
  assert(most < 960, "entities " .. most)
end)

local Land, Large = require("land"), require("large")
local function box(t) return t.x - t.columns * 5, t.y - t.rows * 5, t.x + t.columns * 5, t.y + t.rows * 5 end
local function count_entities(accept)
  local n = 0
  for name in pairs(entities) do if accept(name) then n = n + 1 end end
  return n
end
-- Land and buildings, with what belongs to them, but not people and smoke.
local function is_land(name) return not (name:match("^person") or name:match("smoke") or name == "hint") end
local function check_paths(where)
  local now = Large.now()
  for _, t in ipairs(now.things) do
    local x1, y1, x2, y2 = box(t)
    assert(not Land.on_road(x1 + 1, y1 + 1, x2 - 1, y2 - 1), where .. ": a path crosses " .. t.kind .. " at " .. t.x .. "," .. t.y)
    for _, line in ipairs(Land.lines) do
      for _, p in ipairs(line or {}) do
        assert(p[1] <= x1 or p[1] >= x2 or p[2] <= y1 or p[2] >= y2, where .. ": people walk through " .. t.kind .. " at " .. t.x .. "," .. t.y)
      end
    end
    for _, b in ipairs(now.buildings) do
      local left, up, right, down = Land.room(b.kind)
      assert(x2 <= b.x - left or x1 >= b.x + right or y2 <= b.y - up or y1 >= b.y + down, where .. ": " .. t.kind .. " in a yard")
    end
  end
end

test("on 30 random maps, paths and yards stay clear and few entities are needed", function()
  local most, pictures, rivers, no_way = 0, 0, 0, 0
  for i = 1, 30 do
    step(1, "up") step(1)
    check_paths("map " .. i)
    most, pictures = math.max(most, count_entities(is_land)), math.max(pictures, Land.count())
    if Large.now().river then rivers = rivers + 1 end
    for _, line in ipairs(Land.lines) do if not line then no_way = no_way + 1 end end
    assert(#Large.now().buildings >= 10, "only " .. #Large.now().buildings .. " buildings")
  end
  print("most land and buildings: " .. most .. ", placed: " .. pictures .. ", rivers: " .. rivers .. ", places without a way: " .. no_way)
  assert(most <= 300 and rivers > 0 and rivers < 30)
end)

test("used-up wood goes, a new house gets a yard and a path, and both stay clear", function()
  step(1, "up")
  local things, houses, gone = #Large.now().things, #Large.now().buildings, Large.now().things
  local before = {}
  for i, t in ipairs(gone) do before[i] = t end
  local woods, pictures = count_entities(function(name) return name:match("^woods") or name:match("^berries") end), Land.count()
  step(1300)
  local now = Large.now()
  local used = things - #now.things
  assert(used == 5, "used up " .. used)
  assert(count_entities(function(name) return name:match("^woods") or name:match("^berries") end) == woods - used)
  assert(#now.buildings > houses and Land.count() > pictures)
  for i = houses + 1, #now.buildings do
    local b = now.buildings[i]
    assert(Land.on_road(b.x - 30, b.y, b.x + 30, b.y + 40), "no path at the house at " .. b.x .. "," .. b.y)
  end
  check_paths("later")
end)

test("a building that goes takes its yard and its path along", function()
  step(1, "up") step(1)
  local before = Land.count()
  -- Any free place will do.
  local function is_free(x, y)
    for _, list in ipairs({ Large.now().things, Large.now().buildings }) do
      for _, t in ipairs(list) do
        if math.abs(t.x - x) < 90 and math.abs(t.y - y) < 90 then return false end
      end
    end
    return not Land.on_road(x - 40, y - 30, x + 40, y + 40) and math.abs(x - 800) > 300
  end
  local house
  for y = 60, 1380, 80 do
    for x = 60, 1540, 80 do
      if not house and is_free(x, y) then house = { kind = "house", x = x, y = y } end
    end
  end
  Land.build(house)
  assert(Land.count() > before)
  Land.unbuild(house)
  -- Small plants that made room for it do not come back.
  assert(Land.count() <= before and Land.count() > before - 60, before .. " before, now " .. Land.count())
  assert(not Land.on_road(house.x - 30, house.y, house.x + 30, house.y + 30))
end)

test("down goes back to the sample, and nothing of the large map stays", function()
  local first = count_entities(is_land)
  step(1, "up") step(30) step(1, "down") step(1)
  assert(state.place == "sample")
  assert(math.abs(count_entities(is_land) - first) < 30, first .. " and now " .. count_entities(is_land))
end)

test("a wood gets smaller as it is used, and stays in its place", function()
  step(1, "up")
  local thing, wood
  for _, t in ipairs(Large.now().things) do if t.kind == "wood" then thing = t end end
  local a = art.woods
  for _, e in pairs(entities) do
    if e.sprite == "woods" and math.abs(e.x + a.x - thing.x) < 0.01 and math.abs(e.y + a.y - thing.y) < 0.01 then wood = e end
  end
  Land.left(thing, 0.5)
  assert(math.abs(wood.w - a.w * 0.8) < 0.01 and math.abs(wood.x + a.x * 0.8 - thing.x) < 0.01)
  Land.left(thing, 1)
  assert(math.abs(wood.w - a.w) < 0.01)
end)
