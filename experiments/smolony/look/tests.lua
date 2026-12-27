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
  for _, kind in ipairs({ "town", "house", "barracks", "farm" }) do
    for _, stage in ipairs({ "started", "half built", "done", "damaged", "ruin" }) do
      if kind ~= "town" or stage ~= "started" and stage ~= "half built" then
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
  assert(exists("ui_icon16") and not exists("ui_paper"))
  step(1, "b") step(1)
  assert(exists("ui_paper"))
  step(1, "b") step(1)
  assert(not exists("ui_icon1") and not exists("ui_paper") and count() > 300)
end)

test("the camera moves by itself, and stays inside the land", function()
  local x = camera.x
  for _ = 1, 40 do
    step(100)
    assert(camera.x >= 0 and camera.x + screen.w / camera.zoom <= 800.01)
    assert(camera.y >= 0 and camera.y + screen.h / camera.zoom <= 720.01)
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
