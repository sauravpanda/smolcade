local Rules = require("rules")
local Bots = require("bots")
local Maps = require("maps")
local R = Rules.R

---- Helpers

-- A bot that always gives the same answer.
local function always(id, answer)
  Bots.add(id, { name = id, think = function() return answer end })
  return id
end

-- One tick of a match without the screen, as main.lua does it.
local function tick(match)
  Rules.tick(match)
  local s = Rules.turn(match)
  if s then Bots.think(match, s) end
end
-- Many ticks. Each step gives us new Lua work to spend.
local function run(match, ticks, look)
  for i = 1, ticks do
    if i % 40 == 0 then step(1) end
    tick(match)
    if look then look(match) end
    if match.over then return end
  end
end
local function finish(match) run(match, R.length + 1) end

-- Two kettles at chosen places. Both count from their own side, so x = -50 for both is 100 apart.
local function pair(left, right, x1, y1, x2, y2)
  local match = Rules.new(left, right, 1, 1)
  local a, b = match.sides[1], match.sides[2]
  a.x, a.y, b.x, b.y = x1, y1, x2, y2
  Rules.see(match)
  return match, a, b
end
local function near(a, b) return math.abs(a - b) < 1e-6 end

---- Rules

test("a drop costs steam, flies and takes health, and the next one has to wait", function()
  local match, a, b = pair(always("gun", { act = "shoot" }), always("still", {}), -60, -100, -60, 100)
  run(match, 6)
  assert(#a.shots == 1 and a.count.shots == 1)
  assert(near(a.steam, 100 - R.shot_cost + R.refill), a.steam)
  assert(b.health == R.health)
  run(match, 27)
  assert(b.health == R.health - R.shot_damage and a.count.hits == 1, b.health)
  run(match, 2)
  assert(a.count.shots == 1, "still loading")
  run(match, 2)
  assert(a.count.shots == 2, "loaded after " .. R.reload)
end)

test("without steam there is no drop", function()
  local match, a = pair(always("gun", { act = "shoot" }), always("still", {}), -60, -100, -60, 100)
  a.steam = 2.0
  run(match, 20)
  assert(a.count.shots == 0)
end)

test("a lid stops drops from the front and wins back steam, but not from behind", function()
  always("lid", { act = "shield", aim = { 100, -100 } }) -- towards the foe
  local match, a, b = pair(always("gun", { act = "shoot" }), "lid", -60, -100, -60, 100)
  -- For the right side the foe is at 60, 100.
  Bots.add("lid", { name = "lid", think = function(view) return { act = "shield", aim = { view.foe.x, view.foe.y } } end })
  run(match, 60)
  assert(b.shield and b.health == R.health and b.count.blocks >= 1)

  Bots.add("back", { name = "back", think = function(view) return { act = "shield", aim = { -500, view.me.y } } end })
  match, a, b = pair("gun", "back", -60, -100, -60, 100)
  b.aim_x = -1.0
  run(match, 60)
  assert(b.shield and b.count.blocks == 0 and b.health < R.health)
end)

test("a lid uses up steam and slows down", function()
  local match, a, b = pair(always("lid", { act = "shield", move = { 0, 1 } }), always("walk", { move = { 0, -1 } }), -200, -80, -200, 80)
  run(match, 26)
  assert(a.steam < 92 and b.steam == R.steam)
  assert(near(a.y + 80, 21 * R.speed * R.shield_speed), a.y)
  assert(near(80 - b.y, 21 * R.speed), b.y)
end)

test("a dash winds up, rams, and leaves both apart", function()
  local match, a, b = pair(always("ram", { act = "dash" }), always("still", {}), -30, -100, -40, 100)
  run(match, 6 + R.dash_wind - 2)
  assert(a.wind > 0 and a.x == -30.0 and a.steam < 75)
  run(match, 12)
  assert(near(b.health, R.health - R.ram_damage) and a.count.rams == 1, b.health)
  assert(a.tired > 0 and b.stun == 0)
  assert(-b.x - a.x >= 2 * Maps.RADIUS - 0.001)
end)

test("a dash that misses goes a fixed way and tires", function()
  local match, a = pair(always("ram", { act = "dash", move = { 0, 1 } }), always("still", {}), -200, -100, -200, 0)
  run(match, 5 + R.dash_wind + R.dash_ticks)
  assert(near(a.y, -100 + R.dash_speed * R.dash_ticks), a.y)
  assert(a.tired == R.tired)
end)

test("a dash cracks a lid and stuns", function()
  Bots.add("lid", { name = "lid", think = function(view) return { act = "shield", aim = { view.foe.x, view.foe.y } } end })
  local match, a, b = pair(always("ram", { act = "dash" }), "lid", -35, -100, -35, 100)
  run(match, 6 + R.dash_wind + 11)
  assert(b.stun > 0 and not b.shield, "stunned")
  assert(b.health == R.health - R.crack_damage)
end)

test("walls stop kettles and drops", function()
  -- The chocolate is at -138 to -110, from -84 to 6.
  local match, a, b = pair(always("go", { move = { 1, 0 }, act = "shoot" }), always("still", {}), -190, -40, 60, 40)
  run(match, 200)
  assert(near(a.x, -138 - Maps.RADIUS), a.x)
  assert(a.count.shots > 3 and a.count.hits == 0 and b.health == R.health)
  a.x, a.y = -190, 100
  run(match, 400)
  assert(a.x > -100, "past the wall")
end)

test("a dash into a wall ends there", function()
  local match, a = pair(always("ram", { act = "dash", move = { 1, 0 } }), always("still", {}), -170, -40, -200, 0)
  run(match, 6 + R.dash_wind + 6)
  assert(near(a.x, -138 - Maps.RADIUS) and a.dash == 0 and a.tired > 0)
end)

test("nobody ends up in a wall or off the table, whatever they do", function()
  Bots.add("mad", { name = "mad", think = function()
    local acts = { "shoot", "shield", "dash", "dash" }
    return { move = { math.random() - 0.5, math.random() - 0.5 }, act = acts[math.random(4)] }
  end })
  for arena, map in ipairs(Maps.list) do
    local match = Rules.new("mad", "mad", arena, arena)
    match.sides[1].health, match.sides[2].health = 1e6, 1e6
    run(match, 900, function()
      for _, k in ipairs(match.sides) do
        assert(math.abs(k.x) <= Maps.HALF_W - Maps.RADIUS and math.abs(k.y) <= Maps.HALF_H - Maps.RADIUS)
        for _, w in ipairs(map.walls) do
          assert(not (k.x > w.left and k.x < w.right and k.y > w.top and k.y < w.bottom), "in a wall")
        end
      end
    end)
  end
end)

test("the way leads around walls to every place", function()
  for _, map in ipairs(Maps.list) do
    for _, goal in ipairs({ { 210, 100 }, { 210, -100 }, { 0, 0 }, { -210, 100 }, { 90, 0 } }) do
      local x, y = -210.0, -100.0
      local _, _, all = Maps.way(map, x, y, goal[1], goal[2])
      for _ = 1, math.ceil(all) + 8 do
        local dx, dy = Maps.way(map, x, y, goal[1], goal[2])
        x, y = x + dx, y + dy
      end
      assert(math.abs(x - goal[1]) < 3 and math.abs(y - goal[2]) < 3, map.name .. " " .. x .. " " .. y)
      step(1)
    end
  end
end)

test("the edge gets hot and shrinks", function()
  local match, a, b = pair(always("still", {}), "still", -200, 0, 0, 80)
  match.time = R.hot_from - 1
  run(match, 60)
  assert(a.health == R.health and b.health == R.health)
  run(match, 1000)
  assert(a.health < R.health - 60, a.health)
  assert(a.health < b.health, "the edge comes from outside")
end)

---- The end

test("who has no health left loses", function()
  local match, a, b = pair(always("gun", { act = "shoot" }), always("still", {}), -60, -100, -60, 100)
  b.health = 2.0
  run(match, 60)
  assert(match.over and match.winner == 1 and match.reason == "health" and b.health == 0)
end)

test("when the time is up, more health wins, and equal health is a draw", function()
  for _, case in ipairs({ { 90.0, 80.0, 1 }, { 70.0, 80.0, 2 }, { 80.0, 80.0, 0 } }) do
    local match, a, b = pair(always("still", {}), "still", 0, -60, 0, -60)
    a.health, b.health, match.time = case[1], case[2], R.length - 5
    run(match, 10)
    assert(match.over and match.winner == case[3] and match.reason == "time", match.winner)
    assert(match.time == R.length)
  end
end)

test("both at zero in the same tick is a draw", function()
  local match, a, b = pair(always("gun", { act = "shoot" }), "gun", -60, -100, -60, -100)
  a.health, b.health = 1.0, 1.0
  a.y, b.y = -100.0, 100.0
  run(match, 60)
  assert(match.over and match.winner == 0 and match.reason == "both")
end)

---- Equal sides, same seed

local function same(a, b, path)
  if type(a) ~= "table" or type(b) ~= "table" then
    assert(a == b, path .. ": " .. tostring(a) .. " and " .. tostring(b))
    return
  end
  for key, value in pairs(a) do same(value, b[key], path .. "." .. key) end
  for key in pairs(b) do assert(a[key] ~= nil, path .. "." .. key) end
end

test("swapping the sides gives exactly the same match, half a turn round", function()
  local function copy(t)
    if type(t) ~= "table" then return t end
    local c = {}
    for key, value in pairs(t) do c[key] = copy(value) end
    return c
  end
  -- The sides of a match every 60 ticks.
  local function film(left, right, arena)
    local match, frames = Rules.new(left, right, arena, 5), {}
    run(match, R.length + 1, function() if match.time % 60 == 0 or match.over then frames[#frames + 1] = copy(match.sides) end end)
    return match, frames
  end
  local arena = 0
  for left, right in pairs({ simmer = "potlid", whistler = "percolator", drizzle = "earl" }) do
    arena = arena + 1
    local one, frames = film(left, right, arena)
    local two, turned = film(right, left, arena)
    assert(one.time == two.time and #frames == #turned and #frames > 10 and one.winner == ({ [0] = 0, 2, 1 })[two.winner])
    for i = 1, #frames do
      if i % 5 == 0 then step(1) end
      same(frames[i][1], turned[i][2], left)
      same(frames[i][2], turned[i][1], right)
    end
  end
end)

test("the same seed gives the same match, another seed another", function()
  local function play(seed)
    local match = Rules.new("percolator", "whistler", 2, seed)
    finish(match)
    return match
  end
  local first, again, other = play(3), play(3), play(4)
  same(first.sides, again.sides, "sides")
  assert(first.over and first.time == again.time and first.winner == again.winner)
  assert(first.time ~= other.time or first.sides[1].health ~= other.sides[1].health)
end)

---- Bots that do not work

local function watch(think, ticks)
  Bots.add("bad", { name = "Bad", think = think })
  local match = Rules.new("bad", always("still", {}), 1, 1)
  run(match, ticks or 12)
  return match, match.sides[1]
end

test("an error costs the turn and says where", function()
  local match, bad = watch(function() local x = nil; return x.y end)
  assert(bad.lost_turns == 2 and not match.over)
  assert(bad.problem:find("attempt to index"), bad.problem)
  assert(bad.vx == 0 and match.sides[2].lost_turns == 0)
end)

test("ten lost turns lose the match", function()
  local match, bad = watch(function() error("oh no") end, 100)
  assert(match.over and match.winner == 2 and match.reason == "failed", tostring(match.over))
  assert(bad.lost_turns == Bots.LOST_TURNS and bad.problem == "lost 10 turns" or bad.problem:find("oh no"), bad.problem)
end)

test("an answer that makes no sense costs the turn", function()
  local nan, huge = 0 / 0, math.huge
  for want, answer in pairs({
    ["must return a table"] = 5, ["unknown field `shoot`"] = { shoot = true }, ["act must be"] = { act = "fly" },
    ["move must be a pair"] = { move = "left" }, ["move must have two"] = { move = { 1 } }, ["aim must have two"] = { aim = { x = 1, y = 2 } },
    ["aim is not a finite"] = { aim = { nan, 0 } }, ["move is not a finite"] = { move = { huge, 0 } }, ["unknown field `1`"] = { 1, 0 },
  }) do
    local _, bad = watch(function() return answer end)
    assert(bad.lost_turns == 2 and bad.problem:find(want, 1, true), want .. ": " .. tostring(bad.problem))
  end
  local _, bad = watch(function() end)
  assert(bad.lost_turns == 2 and bad.problem:find("got nil"), bad.problem)
  _, bad = watch(function() return { move = { 1e308, -1e308 }, aim = { 1e308, 1e308 } } end, 60)
  assert(bad.lost_turns == 0 and bad.x == bad.x and bad.y == bad.y and bad.aim_x == bad.aim_x)
end)

test("a bot that thinks without end loses at once, and only that bot", function()
  local match, bad = watch(function() while true do end end, 12)
  assert(match.over and match.winner == 2 and bad.failed == "thought for too long", tostring(bad.failed))
  assert(match.sides[2].lost_turns == 0)
  -- The same in the running game: it goes on, and the result shows.
  Bots.known.simmer.think = function() while true do end end
  state.chosen = { "simmer", "earl" }
  step(1, "a")
  step(120)
  assert(state.match.over and state.match.winner == 2)
  assert(entities.why.text == "Simmer thought for too long.", entities.why.text)
  step(1, "b")
  step(1)
  assert(state.screen == "menu")
end)

test("a bot that uses too much memory or calls itself without end only loses turns", function()
  local _, bad = watch(function() local s = "x"; while true do s = s .. s end end)
  assert(bad.lost_turns > 0 and bad.problem == "used too much memory", bad.problem)
  local function deep(n) return 1 + deep(n + 1) end
  _, bad = watch(function() return deep(1) end)
  assert(bad.lost_turns > 0 and bad.problem == "used too much memory", bad.problem)
end)

test("a bot whose file does not work loses with a message", function()
  Bots.add("empty", nil)
  assert(Bots.known.empty.broken:find("must end with"))
  Bots.add("thoughtless", { name = "Thoughtless" })
  assert(Bots.known.thoughtless.broken:find("no function"))
  local match = Rules.new("empty", always("still", {}), 1, 1)
  run(match, 5)
  assert(match.over and match.winner == 2 and match.sides[1].problem:find("must end with"))
end)

---- What a bot cannot do

test("a bot cannot reach or change the game", function()
  for want, think in pairs({
    ["has no `state`"] = function() state.match = nil end,
    ["has no `entities`"] = function() entities.title.x = 5 end,
    ["has no `create`"] = function() create("cheat", { x = 0, y = 0, w = 9, h = 9 }) end,
    ["has no `input`"] = function() return input.down("a") end,
    ["has no `require`"] = function() require("rules").R.health = 1 end,
    ["has no `pcall`"] = function() pcall(error) end,
    ["has no `rawset`"] = function() rawset(_ENV, "update", nil) end,
    ["has no `setmetatable`"] = function() setmetatable({}, {}) end,
    ["write `local target`"] = function() target = 5 end,
    ["write `local update`"] = function() function update() end end,
    ["has no `os`"] = function() return os.time() end,
  }) do
    local match, bad = watch(think)
    assert(bad.lost_turns == 2 and bad.problem:find(want, 1, true), want .. ": " .. tostring(bad.problem))
    assert(match.sides[2].health == R.health and R.health == 120)
  end
  -- And everything is back afterwards.
  step(1)
  assert(state.screen == "menu" and exists("title") and type(update) == "function" and ("abc"):find("b") == 2)
end)

test("a view is a copy", function()
  local before = Maps.list[1].walls[1].left
  local seen = {}
  Bots.add("vandal", { name = "Vandal", think = function(view)
    seen[#seen + 1] = view.me.health
    view.me.health, view.me.x, view.me.steam = 1e9, 0, 1e9
    view.foe.health, view.foe.x = 0, 0
    for _, w in ipairs(view.walls) do w.left, w.right = 0, 0 end
    for _, d in ipairs(view.shots) do d.vx, d.vy = 0, 0 end
    view.cool.left = 0
    view.walls, view.way, view.clear = nil, nil, nil
    return {}
  end })
  local match, a, b = pair("vandal", always("gun", { act = "shoot" }), -60, -100, -60, 100)
  run(match, 90)
  local honest, c = pair(always("still", {}), "gun", -60, -100, -60, 100)
  run(honest, 90)
  assert(a.health == c.health and a.health < R.health and b.health == R.health and a.x == -60 and a.steam == R.steam)
  assert(#seen == 15 and seen[1] == R.health and Maps.list[1].walls[1].left == before)
end)

test("breaking math or string harms nobody else", function()
  watch(function()
    math.sqrt, math.floor, math.random, table.insert, string.format = nil, nil, nil, nil, nil
    return {}
  end)
  assert(math.sqrt(9) == 3 and string.format("%d", 5) == "5")
  local match = Rules.new("earl", "drizzle", 1, 1)
  run(match, 300)
  assert(match.sides[1].lost_turns == 0 and match.sides[2].lost_turns == 0)
end)

test("memory is separate for each side and empty in a new match", function()
  local first = {}
  Bots.add("elephant", { name = "Elephant", think = function(view)
    local m = view.memory
    if not m.n then first[#first + 1] = view.me.y end
    m.n = (m.n or 0) + 1
    return { move = { 0, m.n % 2 == 0 and 1 or -1 }, aim = { m.n, 0 } }
  end })
  local match = Rules.new("elephant", "elephant", 1, 1)
  run(match, 60)
  assert(#first == 2, #first)
  assert(match.sides[1].plan.aim[1] == 10 and match.sides[2].plan.aim[1] == 10, "each counts for itself")
  run(Rules.new("elephant", "elephant", 1, 2), 60)
  assert(#first == 4, "empty again")
end)

test("a bot does not see the foe's steam or plan, and the right side sees itself on the left", function()
  local seen = {}
  Bots.add("eye", { name = "Eye", think = function(view) seen[#seen + 1] = view; return {} end })
  run(Rules.new("eye", "eye", 1, 1), 3)
  assert(#seen == 2)
  for _, view in ipairs(seen) do
    assert(view.me.x < 0 and view.foe.x > 0 and view.me.steam == R.steam)
    for name in pairs(view.foe) do assert(name ~= "steam" and name ~= "plan" and name ~= "memory", name) end
    assert(view.time_left == 90 and #view.walls == 4 and view.cool.right == Maps.HALF_W)
  end
end)

---- The shipped bots

test("the example of BOTS.md beats a kettle that stands still, and no shipped bot loses a turn", function()
  local match = Rules.new("teaspoon", always("still", {}), 2, 1)
  finish(match)
  assert(match.winner == 1 and match.reason == "health", match.reason)
  local files = Bots.files
  for i, id in ipairs(files) do
    assert(not Bots.known[id].broken, id)
    match = Rules.new(id, files[i % #files + 1], i % 3 + 1, i)
    finish(match)
    assert(match.over and match.sides[1].lost_turns == 0 and match.sides[2].lost_turns == 0, id)
  end
end)

---- The game around it

local function tap(name)
  local e = entities[name]
  step(1, "@" .. math.floor(e.x + e.w / 2) .. "," .. math.floor(e.y + e.h / 2))
  step(1)
end

test("tapping chooses two bots and an arena, and starts the match", function()
  step(1)
  tap("card7") -- earl, for the left side
  assert(state.chosen[1] == "earl" and state.slot == 2)
  tap("card3")
  assert(state.chosen[2] == "potlid" and state.slot == 1)
  tap("slot2")
  tap("card4")
  assert(state.chosen[2] == "whistler")
  tap("small_top")
  assert(state.arena == 2 and entities.arena_name.text == "Pantry")
  tap("button_swap")
  tap("button_fight")
  assert(state.screen == "match" and state.match.arena == 2)
  assert(state.match.sides[1].bot == "whistler" and state.match.sides[2].bot == "earl")
end)

test("a match ends with a result, and replay plays the same one again", function()
  step(1, "a")
  tap("button_fast")
  assert(state.fast)
  step(3200)
  assert(state.match.over and exists("result"))
  local seed, time, winner = state.seed, state.match.time, state.match.winner
  local health = state.match.sides[winner].health
  tap("button_replay")
  assert(state.match.time < 10 and not exists("result"))
  tap("button_fast") -- at the other speed
  step(R.length + 100)
  assert(state.seed == seed and state.match.time == time and state.match.winner == winner and state.match.sides[winner].health == health)
  tap("button_again")
  assert(state.seed ~= seed and state.match.time < 10)
  step(300)
  for name, e in pairs(entities) do assert(not name:find("line") or e.text ~= "", "a box without text") end
  tap("button_menu")
  assert(state.screen == "menu" and not state.match)
end)

test("a person walks, shoots, shields and dashes", function()
  step(1)
  tap("card1")
  assert(state.chosen[1] == "you")
  tap("card1")
  assert(state.chosen[1] ~= "you" and state.chosen[2] == "you", "only one side can be a person")
  Bots.known[state.chosen[1]].think = function() return {} end
  step(1, "a")
  step(1)
  local me = state.match.sides[2]
  local x = me.x
  step(20, "left") -- from the right side towards the middle
  assert(me.x > x + 25)
  step(1, "a")
  assert(me.count.shots == 1)
  step(30, "b")
  assert(me.shield)
  step(1)
  step(40, "left+b")
  assert(me.count.dashes == 1, me.count.dashes)
  step(60)
  local shots = me.count.shots
  step(2, "@240,100")
  assert(me.count.shots == shots + 1, "a finger on the table shoots")
end)

test("the keyboard alone can do everything in the menu", function()
  local first = state.chosen[1]
  step(1, "right")
  step(1)
  assert(state.chosen[1] ~= first)
  step(1, "b")
  step(1, "left")
  step(1, "down")
  assert(state.slot == 2 and state.arena == 2)
  step(1, "a")
  assert(state.screen == "match")
end)
