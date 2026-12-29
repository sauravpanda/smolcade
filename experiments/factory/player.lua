-- Plays Wickwork by touch alone, through the same buttons as a person.
--
--   smolcade sim games/factory --player experiments/factory/player.lua --skill average --seed 3 --ticks 144000
--
-- For each goal it picks a factory that it can pay for, searches places and ways for it on this
-- map, clears the old one away and taps out the new one. Skills differ in how long they think
-- and how fast they tap. `messy` first taps and drags at random for two minutes.

local R = require("rules")
local Flow = require("flow")
local Works = require("works")
local BESIDE, back = Flow.BESIDE, Flow.back

-- think: before each goal. act: between two actions. slide: for each tile of a drag. In ticks.
local SKILLS = {
  beginner = { think = 45 * 60, act = 130, slide = 12 },
  average = { think = 20 * 60, act = 70, slide = 7 },
  quick = { think = 6 * 60, act = 25, slide = 3 },
}
SKILLS.messy = SKILLS.average
local me = SKILLS[skill] or SKILLS.average

-- ---- Factories. Each node is { kind, field or list of inputs }. The last one feeds the pier.

local function dig(field) return { kind = "digger", field = field } end
local function melt(field, level) return { kind = "kiln", dig(field), level = level } end
local function join(a, b, level) return { kind = "bench", a, b, level = level } end
local function lamp(level) return join(melt("wax"), melt("sand"), level) end
local function mirror(level) return join(melt("ore"), melt("sand"), level) end
local function lantern(level) return join(lamp(level), melt("ore"), level) end
local function beacon(level) return { kind = "smith", lantern(level), mirror(level), melt("wax"), level = level } end
-- For each goal the factories from the best to the cheapest.
local PLANS = {
  { { dig("wax"), dig("wax"), dig("wax") }, { dig("wax"), dig("wax") }, { dig("wax") } },
  { { melt("wax"), melt("wax"), melt("wax") }, { melt("wax"), melt("wax") }, { melt("wax") } },
  { { melt("sand"), melt("sand"), melt("sand") }, { melt("sand"), melt("sand") }, { melt("sand") } },
  { { lamp() } },
  { { lamp(2) } },
  { { mirror(2) }, { mirror() } },
  { { lantern(2) }, { lantern() } },
  { { lantern(2) } },
  { { beacon(2) }, { beacon() } },
}
local function cost_of(node, with_levels)
  local cost = R.MACHINES[node.kind].cost
  if with_levels and node.level == 2 then cost = cost * 2 end
  for _, input in ipairs(node) do cost = cost + cost_of(input, with_levels) end
  return cost
end

-- ---- Search: random places, then the shortest way for each link, from the pier backwards

local LAND = {}
local function find_way(plan, from, to)
  -- A step is a tile and the way it was entered: number (tile - 1) * 4 + dir.
  local queue, came, head = {}, {}, 1
  local source = plan[from]
  for dir = 1, 4 do
    queue[#queue + 1] = { from, dir }
  end
  while queue[head] do
    local here, dir = queue[head][1], queue[head][2]
    local parent = queue[head]
    head = head + 1
    local there = BESIDE[here][dir]
    if there then
      local thing = plan[there]
      local reached = to == "pier" and thing and thing.kind == "pier" or there == to and thing.dir ~= back(dir)
      if reached then
        local way, step = { there }, parent
        while step do
          if step[1] ~= way[1] then table.insert(way, 1, step[1]) end
          step = step[3]
        end
        return way
      end
      local key = (there - 1) * 4 + dir
      if not came[key] then
        came[key] = true
        if not thing and LAND[there] then
          for turn = 1, 4 do if turn ~= back(dir) then queue[#queue + 1] = { there, turn, parent } end end
        elseif thing and thing.kind == "belt" and thing.straight and thing.dir % 2 ~= dir % 2 then
          queue[#queue + 1] = { there, dir, parent } -- straight across
        end
      end
    end
  end
  return source and nil
end

local function side_to(a, b) for side = 1, 4 do if BESIDE[a][side] == b then return side end end end

local function lay(plan, way)
  for i = 2, #way - 1 do
    local tile, came, goes = way[i], side_to(way[i - 1], way[i]), side_to(way[i], way[i + 1])
    if plan[tile] then plan[tile] = { kind = "crossing" } else plan[tile] = { kind = "belt", dir = goes, straight = came == goes } end
  end
  plan[way[1]].dir = side_to(way[1], way[2])
end

local function spot_for(plan, node, near)
  local best, best_far
  for _ = 1, node.field and 6 or 5 do
    local tile
    for _ = 1, 40 do
      local try = math.random(1, 150)
      if LAND[try] and not plan[try] and (node.field and state.fields[try] == node.field or not node.field and not state.fields[try]) then tile = try break end
    end
    if tile then
      local c, r = Flow.place_of(tile)
      local c2, r2 = Flow.place_of(near)
      local far = math.abs(c - c2) + math.abs(r - r2)
      if not node.field and far < 2 then far = 9 end
      if not best or far < best_far then best, best_far = tile, far end
    end
  end
  return best
end

-- One try. Returns the places and ways, or nil.
local function try_plan(roots)
  local plan, machines, ways = {}, {}, {}
  for _, tile in ipairs(Works.PIER) do plan[tile] = { kind = "pier" } end
  local fails = false
  local function put_down(node, near)
    local tile = spot_for(plan, node, near)
    if not tile then fails = true return end
    plan[tile] = { kind = node.kind }
    local machine = { tile = tile, kind = node.kind, level = node.level or 1 }
    machines[#machines + 1] = machine
    for _, input in ipairs(node) do
      local other = put_down(input, tile)
      if fails then return end
      machine[#machine + 1] = other
    end
    return tile
  end
  local tops = {}
  for i, root in ipairs(roots) do
    tops[i] = put_down(root, Works.PIER[2] - 4)
    if fails then return nil end
  end
  local links = {}
  for _, tile in ipairs(tops) do links[#links + 1] = { tile, "pier" } end
  for _, machine in ipairs(machines) do for _, input in ipairs(machine) do links[#links + 1] = { input, machine.tile } end end
  local length = 0
  for _, link in ipairs(links) do
    local way = find_way(plan, link[1], link[2])
    if not way then return nil end
    lay(plan, way)
    ways[#ways + 1] = way
    length = length + #way
  end
  return { machines = machines, ways = ways, length = length }
end

-- ---- What to press

local queue = {}   -- actions: { what, ticks }
local function wait(ticks) queue[#queue + 1] = { "none", ticks } end
local function at(x, y) return string.format("@%d,%d", x // 1, y // 1) end
local function center(tile)
  local c, r = Flow.place_of(tile)
  return (c - 0.5) * 32, 66 + (r - 0.5) * 32
end
-- People do not hit the middle.
local function near(tile)
  local x, y = center(tile)
  return at(x + math.random(-11, 11), y + math.random(-11, 11))
end
local function pause() wait(math.max(2, me.act * math.random(60, 140) // 100)) end
local function tap(tile) queue[#queue + 1] = { near(tile), 4 } pause() end
local function button(i) queue[#queue + 1] = { at((i - 0.5) * 80 + math.random(-25, 25), 417 + math.random(-15, 15)), 4 } pause() end
local function drag(way)
  for _, tile in ipairs(way) do
    local x, y = center(tile)
    queue[#queue + 1] = { at(x + math.random(-7, 7), y + math.random(-7, 7)), me.slide }
  end
  pause()
end

local SLOT = { digger = 1, kiln = 2, splitter = 3, bench = 4, smith = 5, remove = 6 }
local held -- the tool that is selected, as far as this player knows
local function pick(tool)
  if held ~= tool then button(SLOT[tool]) end
  held = tool
end

local function worth()
  local sum = state.coins
  for _, thing in pairs(state.things) do sum = sum + (thing.paid or 0) end
  return sum
end

local function sweep()
  -- Drags REMOVE over every row that has something on it.
  local any = false
  for row = 1, 10 do
    local first, last
    for c = 1, 13 do
      local tile = Flow.tile_at(c, row)
      if state.things[tile] then first, last = first or tile, tile end
    end
    if first then
      if not any then pick("remove") any = true end
      local way = {}
      for tile = first, last do way[#way + 1] = tile end
      if #way == 1 then tap(first) else drag(way) end
    end
  end
  return any
end

-- ---- Thinking

local seed_wait
local goal, stage, roots, found, tries, choice, checked, built, built_at = 0, "think", nil, nil, 0, nil, 0, nil, 0
local mess_until = skill == "messy" and 7200 or 0

local function choose()
  local plans, have = PLANS[state.goal], worth()
  for i, plan in ipairs(plans) do
    local cost, small = 0, 0
    for _, root in ipairs(plan) do cost, small = cost + cost_of(root, true), small + cost_of(root) end
    if cost <= have or i == #plans and small <= have then return plan, i end
  end
end

local function build(layout)
  held = state.tool
  if state.selected then button(6) held = nil end
  sweep()
  for _, kind in ipairs({ "kiln", "bench", "smith" }) do
    for _, machine in ipairs(layout.machines) do
      if machine.kind == kind then
        pick(kind)
        tap(machine.tile)
      end
    end
  end
  -- Diggers last, each with its belt, so that none digs onto the belt of another.
  for _, way in ipairs(layout.ways) do
    for _, machine in ipairs(layout.machines) do
      if machine.kind == "digger" and machine.tile == way[1] then
        pick("digger")
        tap(machine.tile)
      end
    end
    drag(way)
  end
end

-- Does everything stand as planned? Dirs and kinds only.
local function stands(layout)
  for _, machine in ipairs(layout.machines) do
    local thing = state.things[machine.tile]
    if not thing or thing.kind ~= machine.kind then return false end
  end
  for _, way in ipairs(layout.ways) do
    for i = 1, #way - 1 do
      local thing, side = state.things[way[i]], side_to(way[i], way[i + 1])
      if not thing then return false end
      local dir = thing.lanes and thing.lanes[side % 2 + 1].dir or thing.dir
      if dir ~= side then return false end
    end
  end
  return true
end

local function improve(layout)
  for _, machine in ipairs(layout.machines) do
    local thing = state.things[machine.tile]
    if thing.level < machine.level and state.open.faster and state.coins >= Works.better_price(thing) then
      if state.tool then button(SLOT[state.tool]) end
      tap(machine.tile)
      button(4)
      button(6)
      return true
    end
  end
end

local function mess()
  local n = math.random(1, 10)
  if n <= 4 then button(math.random(1, 6))
  elseif n <= 7 then tap(math.random(1, 150))
  else
    local way = { math.random(1, 150) }
    for _ = 1, math.random(2, 12) do way[#way + 1] = BESIDE[way[#way]][math.random(1, 4)] or way[#way] end
    drag(way)
  end
end

local function think()
  if state.phase ~= "playing" then
    if state.phase == "won" then return wait(600) end
    wait(20 + seed_wait())
    queue[#queue + 1] = { "@240,200", 4 }
    return wait(20)
  end
  if state.tick < mess_until then return mess() end
  if state.goal ~= goal then
    goal, stage, choice, built = state.goal, "choose", nil, nil
    if goal > #PLANS then return wait(60) end
    return wait(me.think * math.random(70, 130) // 100)
  end
  if stage == "choose" then
    local plan, i = choose()
    if not plan or i == choice then stage = "run" return wait(120) end
    roots, choice, found, tries = plan, i, nil, 0
    for tile = 1, 150 do LAND[tile] = Works.is_land(tile) or nil end
    stage = "search"
  elseif stage == "search" then
    for _ = 1, 10 do
      local layout = try_plan(roots)
      tries = tries + 1
      if layout and (not found or layout.length < found.length) then found = layout end
    end
    if tries >= 100 and found then
      build(found)
      built, stage, checked = found, "check", 0
    elseif tries > 4000 then
      print("no layout for goal " .. goal)
      stage = "run"
      return wait(600)
    end
    return wait(1)
  elseif stage == "check" then
    if stands(built) then stage, built_at = "run", state.tick return end
    -- A slip of the finger: once more, all of it.
    checked = checked + 1
    print("slip at goal " .. goal .. ", tick " .. state.tick)
    build(built)
    if checked > 3 then stage, choice = "choose", nil end
  elseif stage == "run" then
    -- A machine that got something wrong, or nothing for long: all of it once more.
    for _, thing in pairs(state.things) do
      if built and state.tick - built_at > 2400 and thing.has and thing.still > 900 and (thing.why == "wrong" or thing.why == "waits" and thing.still > 2400) then
        print("stuck at goal " .. goal .. ", tick " .. state.tick .. ": " .. thing.kind .. " " .. thing.why .. " " .. (thing.what or ""))
        build(built)
        stage = "check"
        return
      end
    end
    if built and improve(built) then return end
    if choice ~= 1 and choose() then
      local _, i = choose()
      if not choice or i < choice then stage = "choose" return end
    end
    wait(120)
  end
end

local started
seed_wait = function()
  if started then return 0 end
  started = true
  return math.random(0, 400)
end

function play()
  if #queue == 0 then think() end
  local action = table.remove(queue, 1)
  if action then return action[1], action[2] end
  return "none", 1
end
