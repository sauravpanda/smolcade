-- What stands and flies where. Things on the ground stay where they are for the whole game, so
-- that you learn the way. What is in the air is new in each throw.
local Rules = require("rules")
local Course = {}

-- Size, and how far the middle is above the ground.
Course.KINDS = {
  ant = { w = 26, h = 18, slam = true },
  jelly = { w = 46, h = 26, slam = true },
  toaster = { w = 38, h = 32, slam = true },
  pepper = { w = 22, h = 40, slam = true },
  cat = { w = 80, h = 40, slam = true },
  trolley = { w = 58, h = 34, slam = true },
  jam = { w = 70, h = 8 },
  fork = { w = 20, h = 44 },
  steam = { w = 34, h = 150 },
  gull = { w = 30, h = 20, slam = true, air = true },
  cloud = { w = 60, h = 26, slam = true, air = true },
  butter = { w = 24, h = 20, air = true },
  coin = { w = 14, h = 14, air = true },
  star = { w = 18, h = 18, air = true },
}

local function pick(weights)
  local names, sum = {}, 0
  for name, w in pairs(weights) do
    if not Course.KINDS[name].air then names[#names + 1] = name end
  end
  table.sort(names)
  for _, name in ipairs(names) do sum = sum + weights[name] end
  local at = math.random() * sum
  for _, name in ipairs(names) do
    at = at - weights[name]
    if at <= 0 then return name end
  end
  return names[#names]
end

-- All that can be seen before the first throw: always a kind thing.
Course.FIRST = "ant 330;"

-- Everything on the ground, from left to right, as one text: `state` is quicker to look at that way.
function Course.lay()
  local list, x, before = {}, 330, nil
  local last = Rules.GOAL * Rules.SCALE - 500
  while x < last do
    local kind = pick(Rules.LANDS[Rules.land(x)].things)
    if kind == before and math.random() < 0.7 then kind = pick(Rules.LANDS[Rules.land(x)].things) end
    list[#list + 1] = kind .. " " .. x
    before = kind
    x = x + math.random(170, 420)
  end
  list[1] = Course.FIRST:sub(1, -2)
  return table.concat(list, ";") .. ";"
end

local function add(kind, x, y)
  local size = Course.KINDS[kind]
  state.made = state.made + 1
  local thing = { kind = kind, x = x, y = y or -size.h / 2, w = size.w, h = size.h, id = state.made }
  state.things[#state.things + 1] = thing
  return thing
end
Course.add = add

local function coins(x)
  local shape, n, y = math.random(3), math.random(5, 8), -math.random(50, 300)
  for i = 0, n - 1 do
    local up = shape == 1 and math.sin(i / (n - 1) * math.pi) * 60 or shape == 2 and i * 16 or 0
    add("coin", x + i * 24, y - up)
  end
end

-- Fills the air from `x` on for one screen.
local function air(x)
  local things = Rules.LANDS[Rules.land(x)].things
  if math.random() < 0.75 then coins(x + math.random(0, 200)) end
  if math.random() < 0.10 * things.gull then
    add("gull", x + math.random(0, 400), -math.random(70, 260)).vx = -math.random(4, 12) / 10
  end
  if math.random() < 0.5 then add("cloud", x + math.random(0, 400), -math.random(220, 460)) end
  if things.butter and math.random() < 0.12 then add("butter", x + math.random(0, 400), -math.random(60, 200)) end
  for i = 1, 2 do
    if math.random() < 0.6 then add("star", x + math.random(0, 400), -math.random(560, 1100)) end
  end
end

function Course.start()
  state.things, state.made, state.next_ground, state.next_air = {}, 0, 1, 360
end

local text, spots
local function ground(i)
  if text ~= state.course then
    text, spots = state.course, {}
    for kind, x in text:gmatch("(%a+) (%d+);") do spots[#spots + 1] = { kind = kind, x = tonumber(x) } end
  end
  return spots[i]
end

-- Brings in what comes near, and forgets what is far behind.
function Course.follow(x)
  while ground(state.next_ground) and ground(state.next_ground).x < x + 1100 do
    local spot = ground(state.next_ground)
    add(spot.kind, spot.x)
    state.next_ground = state.next_ground + 1
  end
  while state.next_air < x + 1100 do
    if state.next_air < Rules.GOAL * Rules.SCALE - 600 then air(state.next_air) end
    state.next_air = state.next_air + 400
  end
  local kept = {}
  for _, thing in ipairs(state.things) do
    if thing.x > x - 700 and not thing.gone then kept[#kept + 1] = thing end
  end
  state.things = kept
end

return Course
