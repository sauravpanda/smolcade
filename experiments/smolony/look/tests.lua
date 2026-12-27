local function person(job, team)
  for i = 1, state.made do
    local p = state.people[i]
    if p and p.job == job and p.team == team then return p end
  end
end

test("villagers walk, and their feet move with the way they go", function()
  local p = person("round")
  p.rest = 0
  step(1)
  local x, y, steps = p.x, p.y, p.steps
  step(20)
  assert(p.x ~= x or p.y ~= y)
  assert(math.abs((p.steps - steps) % 8 - 20 * p.speed * 8 / 11.2) < 0.001)
  assert(p.e.frame // 9 == p.way, "row " .. p.e.frame // 9 .. " for way " .. p.way)
end)

test("a walker looks where it goes", function()
  local p = person("round")
  for way, to in ipairs({ { 50, 0 }, { 50, 50 }, { 0, 50 }, { -50, 50 }, { -50, 0 }, { -50, -50 }, { 0, -50 }, { 50, -50 } }) do
    p.rest, p.stops, p.stop = 0, { { p.x + to[1], p.y + to[2] } }, 1
    step(2)
    assert(p.way == way - 1, "way " .. p.way .. ", not " .. way - 1)
  end
end)

test("the settler cuts wood again and again", function()
  step(300)
  assert(event_count("chop") >= 8, "chops " .. event_count("chop"))
end)

test("the raiders shoot, fall, and come again", function()
  step(3600)
  assert(event_count("shot") > 10 and event_count("fall") >= 4)
  assert(state.red_at or person("fight", "_red"), "nobody comes back")
  assert(person("fight", "_blue"), "blue has no soldiers left")
end)

test("the camera moves by itself, and stays inside the land", function()
  local x = camera.x
  for _ = 1, 40 do
    step(100)
    assert(camera.x >= 0 and camera.x + screen.w / camera.zoom <= 640.01)
    assert(camera.y >= 0 and camera.y + screen.h / camera.zoom <= 400.01)
  end
  assert(camera.x ~= x)
end)

test("dragging moves the land with the finger", function()
  step(1, "@300,200")
  local x, y = camera.x, camera.y
  step(1, "@340,180")
  assert(math.abs(camera.x - (x - 20)) < 0.01 and math.abs(camera.y - (y + 10)) < 0.01)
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
  for _ = 1, 30 do
    step(100)
    local count = 0
    for _ in pairs(entities) do count = count + 1 end
    most = math.max(most, count)
  end
  print("most entities: " .. most)
  assert(most < 960, "entities " .. most)
end)
