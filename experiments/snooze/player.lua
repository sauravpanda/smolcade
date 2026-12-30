-- Plays Five More Minutes by touch only, like a person: it taps patches and buttons.
--
-- `--skill good` or average, weak, idle. Options follow, with colons between them:
--   good:bed=2            the second bed
--   good:only=jar         no other toy          good:without=fan   never this one
--   good:snooze=no        never turns back      good:snooze=early  once at a time of its own choice
--   good:path=2           always this path      good:path=jack1    this path for this toy
--   good:early=yes        calls waves early     good:endless=yes   sleeps on after winning
local R = require("rules")
local Field = require("field")
local Hand = require("hand")

local level, options = skill:match("^(%a*):?(.*)$")
level = level == "" and "good" or level
local want = {}
for key, value in options:gmatch("(%a+)=([%w]+)") do want[key] = value end
local BED = math.tointeger(tonumber(want.bed or 1))
local THINK = ({ weak = 200, average = 100, good = 45, idle = 600 })[level]

-- Walls across the bed, each { row, the column of its gap }, in the order of building.
local WALLS = {
  { { 9, 10 }, { 7, 1 }, { 5, 10 }, { 3, 1 } },
  { { 9, 10 }, { 6, 1 }, { 4, 10 }, { 2, 1 } },
  { { 9, 1 }, { 7, 10 }, { 5, 10 }, { 3, 1 } },
}
local CENTER = { 5, 5, 6 }
local plan, middle = {}, {}
local teddy = R.BEDS[BED].teddy
for _, wall in ipairs(WALLS[BED]) do
  local row = {}
  for column = 1, R.COLUMNS do
    local tile = Field.tile(column, wall[1])
    if column ~= wall[2] and not Field.solid(BED, tile) then row[#row + 1] = { tile = tile, far = math.abs(column - CENTER[BED]) * 2 + (column > 5 and 1 or 0) } end
  end
  table.sort(row, function(a, b) return a.far < b.far end)
  for i, one in ipairs(row) do
    plan[#plan + 1] = one.tile
    middle[one.tile] = i <= 4 -- where the ways above and below are long: a place for more than a jar
  end
end

local SHARE = level == "weak" and { jar = 5, globe = 1, sock = 1, fan = 1, box = 1, jack = 1 }
  or { jar = 12, globe = 2, sock = 1.5, fan = 1, box = 1.6, jack = 2.5 }
if want.only then for kind in pairs(SHARE) do if kind ~= want.only then SHARE[kind] = nil end end end
if want.without then SHARE[want.without] = nil end

local taps = {}
local function tap(x, y) taps[#taps + 1] = string.format("@%.1f,%.1f", x, y) end
local function press(name) local b = Hand.BUTTONS[name] tap(b.x + b.w / 2, b.y + b.h / 2) end
local function touch(tile) tap(Field.X[tile], Field.Y[tile]) end
local NUMBER = {}
for i, kind in ipairs(R.TOYS) do NUMBER[kind] = i end

local function next_kind(now)
  local count, all = {}, 0
  for _, toy in pairs(now.toys) do count[toy.kind] = (count[toy.kind] or 0) + 1 all = all + 1 end
  local first = level == "good" and ({ "jar", "jar", "jar", "jar", "globe", "sock", "jar", "jack" })[all + 1]
  if all < (level == "weak" and 3 or level == "average" and 5 or 0) then first = "jar" end
  if first and SHARE[first] then return first, all end
  local best, most
  for _, kind in ipairs(R.TOYS) do
    if SHARE[kind] then
      local score = (count[kind] or 0) / SHARE[kind] + (level ~= "good" and math.random() * 0.5 or 0)
      if not most or score < most then best, most = kind, score end
    end
  end
  return best or first or "jar", all
end

local function path_tiles()
  local ways, on = Field.ways(BED, state.now.toys), {}
  for door = 1, #R.BEDS[BED].doors do
    for _, tile in ipairs(Field.path(BED, ways, door) or {}) do on[tile] = (on[tile] or 0) + 1 end
  end
  return on
end

local function build(now)
  local kind, count = next_kind(now)
  if level == "good" and count >= 5 then
    -- Jars are the cheapest wall, so a good builder closes its walls with them.
    local place
    for _, tile in ipairs(plan) do if not now.toys[tile] then place = tile break end end
    if place and SHARE.jar and not middle[place] then kind = "jar"
    elseif SHARE.jar and kind == "jar" then
      SHARE.jar = nil
      kind = next_kind(now) or "jar"
      SHARE.jar = 12
    end
  end
  if now.coins < R.TOY[kind].cost then return false end
  local place
  if level ~= "good" then
    -- An average player sets toys beside the way, with no plan for a maze. A weak one sets half of them anywhere.
    local on, list, anywhere = path_tiles(), {}, level == "weak" and math.random() < 0.5
    for tile = 1, R.COLUMNS * R.ROWS do
      if not on[tile] and not now.toys[tile] and not Field.solid(BED, tile) then
        local near = anywhere
        for _, other in ipairs(Field.BESIDE[tile]) do near = near or on[other] end
        if near then list[#list + 1] = tile end
      end
    end
    place = #list > 0 and list[math.random(1, #list)] or nil
  else
    for i = 1, #plan do if not now.toys[plan[i]] then place = plan[i] break end end
  end
  if not place then return false end
  if state.tool ~= kind then press("toy" .. NUMBER[kind]) end
  touch(place)
  return true
end

local CHOICE, STRONGER = {}, { jar = 2, sock = 2, globe = 1, jack = 2, fan = 1, box = 1 }
local function path_of(toy)
  if toy.level > 1 then return toy.path end
  if want.path == "1" or want.path == "2" then return tonumber(want.path) end
  local kind, path = (want.path or ""):match("^(%a+)(%d)$")
  if kind == toy.kind then return tonumber(path) end
  -- A good builder knows the path that is mostly the stronger one, and still tries the other at times.
  if not CHOICE[toy.tile] then CHOICE[toy.tile] = level == "good" and math.random() < 0.75 and STRONGER[toy.kind] or math.random(1, 2) end
  return CHOICE[toy.tile]
end

-- What a good builder has learnt: which toys are worth their upgrades (see bench.mjs).
local WORTH = { jar = 0.55, globe = 1.2, sock = 1.3, fan = 1.2, box = 1, jack = 1.1 }
local function improve(now)
  local on, best, most = path_tiles(), nil, 0
  for tile, toy in pairs(now.toys) do
    if toy.level < 3 then
      local path = path_of(toy)
      local cost, near = R.TOY[toy.kind].paths[path][toy.level].cost, 0
      local reach = R.power(toy.kind, path, toy.level + 1).range
      for other in pairs(on) do
        if (Field.X[tile] - Field.X[other]) ^ 2 + (Field.Y[tile] - Field.Y[other]) ^ 2 < reach * reach then near = near + 1 end
      end
      local score = level == "good" and near * WORTH[toy.kind] / cost ^ 0.35 * (toy.level == 1 and 1.2 or 1) or math.random()
      if cost <= now.coins and score > most then best, most = toy, score end
      if level == "good" and cost > now.coins and score > most * 1.6 then best, most = nil, score end -- worth saving for
    end
  end
  if not best then return false end
  touch(best.tile)
  press("path" .. path_of(best))
  press("done")
  return true
end

local slept, used = {}, 0
function play()
  if #taps > 0 then
    local at = table.remove(taps, 1)
    taps.up = true
    return at, 2
  end
  return "none", 1
end
local raw = play
local wait, chosen = 0, false
function play()
  if taps.up then taps.up = nil return "none", 2 end
  if #taps > 0 then return raw() end
  if wait > 0 then wait = wait - 1 return "none", THINK - 10 end
  if level == "idle" then return "none", 600 end
  if not chosen then
    chosen = true
    press("menu") press("bed" .. BED)
    return raw()
  end
  wait = 1
  if state.rewind then return "none", 30 end
  local now = state.now
  if state.over == "awake" then
    if want.snooze ~= "no" and state.snoozes > 0 and level ~= "weak" then press("last") return raw() end
    return "none", 3600
  elseif state.over == "slept" then
    if want.endless then press("last") return raw() end
    return "none", 3600
  end
  if state.selected then press("done") end
  -- Too much got through in the last half minute.
  slept[#slept + 1] = { tick = now.tick, sleep = now.sleep }
  while #slept > 0 and slept[1].tick < now.tick - R.BACK do table.remove(slept, 1) end
  while #slept > 0 and slept[#slept].tick > now.tick do table.remove(slept) end
  if level == "good" and want.snooze ~= "no" and state.snoozes > 0 and #slept > 0 and slept[1].sleep - now.sleep >= 8 then
    slept = {}
    press("snooze")
    return raw()
  end
  local count = 0
  for _ in pairs(now.toys) do count = count + 1 end
  local many = ({ weak = 8 + now.wave * 1.2, average = 6 + now.wave * 1.4, good = 10 + now.wave * 1.8 })[level]
  if count < many and build(now) then return raw() end
  if count >= 5 and improve(now) then return raw() end
  if want.early and #now.noises < 3 and now.wave > 1 and now.wave < R.WAVES and now.wait > 300 then press("early") return raw() end
  if #taps > 0 then return raw() end
  return "none", 10
end

-- `trace=yes` prints one line for each wave.
if want.trace then
  local think, last = play, -1
  function play()
    local now = state.now
    if now.wave ~= last then
      last = now.wave
      local count, up, ways = {}, 0, Field.ways(BED, now.toys)
      for _, toy in pairs(now.toys) do count[toy.kind] = (count[toy.kind] or 0) + 1 up = up + toy.level - 1 end
      local words, path = {}, Field.path(BED, ways, 1)
      for _, kind in ipairs(R.TOYS) do words[#words + 1] = kind .. (count[kind] or 0) end
      print(string.format("wave %d tick %d sleep %d coins %d way %d levels+%d noises %d  %s", now.wave, now.tick, now.sleep, math.floor(now.coins), path and #path or 0, up, #now.noises, table.concat(words, " ")))
    end
    return think()
  end
end
