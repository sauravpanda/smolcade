local TARGET_X = { 20, 50, 80, 110, 160, 210, 240, 270, 300 }
local BASE_OF = { [1] = 1, [5] = 2, [9] = 3 }
local CITY_OF = { [2] = 1, [3] = 2, [4] = 3, [6] = 4, [7] = 5, [8] = 6 }
local BASE_X = { 20, 160, 300 }
local GROUND = 160
local SIZES = { 4, 8, 12, 16, 12, 8, 4 }
local WAVES = {
  { rockets = 8, every = 4, speed = 4, planes = {} },
  { rockets = 12, every = 4, speed = 5, planes = { [20] = true } },
  { rockets = 16, every = 3, speed = 8, planes = { [12] = true, [32] = true } },
}
local PLAIN, SPLITTER, ARMOURED, CRACKED = 1, 2, 3, 4
local POINTS = { [PLAIN] = 10, [SPLITTER] = 20, [CRACKED] = 30 }
local ROCKET_COLORS = { "#ff4d6d", "#ffd60a", "#adb5bd", "#f77f00" }

local function new_game()
  state.ticks, state.steps, state.score, state.wave, state.clock = 0, 0, 0, 1, 0
  state.frozen, state.spare, state.number, state.come = 0, 0, 1, 0
  state.ammo = { 8, 8, 8 }
  state.cities = "xxxxxx"
  state.shot_list, state.blast_list, state.rocket_list, state.plane_list, state.box_list = {}, {}, {}, {}, {}
  state.blasts_made = 0
  state.over, state.won = false, false
end

-- keeps the things for which the test is true, in their order
local function keep(list, test)
  local kept = {}
  for _, o in ipairs(list) do
    if test(o) then kept[#kept + 1] = o end
  end
  return kept
end

local function next_number()
  state.number = (state.number * 13 + 7) % 64
  return state.number
end

local function add_points(points)
  local before = state.score // 500
  state.score = state.score + points
  state.spare = state.spare + state.score // 500 - before
end

-- the nearest base, the left one if two are equally near
local function nearest_base(x, only_loaded)
  local best
  for i, base_x in ipairs(BASE_X) do
    if state.ammo[i] > 0 or not only_loaded then
      if not best or math.abs(base_x - x) < math.abs(BASE_X[best] - x) then best = i end
    end
  end
  return best
end

local function set_city(i, letter)
  state.cities = state.cities:sub(1, i - 1) .. letter .. state.cities:sub(i + 1)
end

local function flight(x, y, goal_x, goal_y, moves)
  return { x = x, y = y, start_x = x, start_y = y, goal_x = goal_x, goal_y = goal_y, moves = moves, made = 0 }
end

-- one move; true if the goal is reached
local function move(o)
  o.made = o.made + 1
  o.x = o.start_x + (o.goal_x - o.start_x) * o.made // o.moves
  o.y = o.start_y + (o.goal_y - o.start_y) * o.made // o.moves
  return o.made == o.moves
end

local function add_blast(o, level)
  state.blasts_made = state.blasts_made + 1
  table.insert(state.blast_list, { id = state.blasts_made, x = o.x, y = o.y, level = level, age = 1 })
end

local function add_rocket(kind, x, y, target)
  local rocket = flight(x, y, TARGET_X[target], GROUND, (GROUND - y) // WAVES[state.wave].speed)
  rocket.kind, rocket.target = kind, target
  table.insert(state.rocket_list, rocket)
end

local function touch(x, y)
  if y >= 150 then return end
  local base = nearest_base(x, true)
  if not base then return end
  state.ammo[base] = state.ammo[base] - 1
  local distance = math.max(math.abs(x - BASE_X[base]), GROUND - y)
  table.insert(state.shot_list, flight(BASE_X[base], GROUND, x, y, (distance + 23) // 24))
end

local function move_rockets()
  local parts = {}
  state.rocket_list = keep(state.rocket_list, function(rocket)
    if move(rocket) then
      add_blast(rocket, 1)
      local base = BASE_OF[rocket.target]
      if base then state.ammo[base] = 0 else set_city(CITY_OF[rocket.target], ".") end
      return false
    end
    if rocket.kind ~= SPLITTER or rocket.y ~= 80 then return true end
    parts[#parts + 1] = rocket
    return false
  end)
  for _, old in ipairs(parts) do
    for target = math.max(1, old.target - 1), math.min(9, old.target + 1) do
      add_rocket(PLAIN, old.x, old.y, target)
    end
  end
end

local function move_planes()
  state.plane_list = keep(state.plane_list, function(plane)
    plane.x = plane.x + 8
    if plane.x < 320 and plane.x % 64 == 0 then add_rocket(PLAIN, plane.x, plane.y, 1 + next_number() % 9) end
    return plane.x < 320
  end)
end

local function bring_new()
  local wave = WAVES[state.wave]
  if wave.planes[state.clock] then table.insert(state.plane_list, { x = 0, y = 40 }) end
  if state.clock % wave.every ~= 0 or state.come == wave.rockets then return end
  state.come = state.come + 1
  local kind = state.come % 5 == 0 and ARMOURED or state.come % 4 == 0 and SPLITTER or PLAIN
  local x = next_number() * 5
  add_rocket(kind, x, 0, 1 + next_number() % 9)
end

local function move_boxes()
  state.box_list = keep(state.box_list, function(box)
    box.y = box.y + 4
    if box.y < GROUND then return true end
    local base = nearest_base(box.x, false)
    state.ammo[base] = state.ammo[base] + 3
    return false
  end)
end

local function catch_with(blast)
  local size = SIZES[blast.age]
  local function reached(o)
    return math.abs(o.x - blast.x) <= size and math.abs(o.y - blast.y) <= size
  end
  state.rocket_list = keep(state.rocket_list, function(rocket)
    if not reached(rocket) or rocket.cracked_by == blast.id then return true end
    if rocket.kind == ARMOURED then
      rocket.kind = CRACKED
      rocket.cracked_by = blast.id
      return true
    end
    add_points(POINTS[rocket.kind] * blast.level)
    add_blast(rocket, blast.level + 1)
    return false
  end)
  state.plane_list = keep(state.plane_list, function(plane)
    if not reached(plane) then return true end
    add_points(50 * blast.level)
    table.insert(state.box_list, { x = plane.x, y = plane.y })
    return false
  end)
  state.box_list = keep(state.box_list, function(box)
    if box.y < 80 or not reached(box) then return true end
    state.frozen = 8
    return false
  end)
end

local function end_step()
  if not state.cities:find("x") then
    state.over = true
    return
  end
  local left = #state.rocket_list + #state.plane_list + #state.box_list + #state.shot_list + #state.blast_list
  if left > 0 or state.come < WAVES[state.wave].rockets then return end
  local _, standing = state.cities:gsub("x", "x")
  add_points(5 * (state.ammo[1] + state.ammo[2] + state.ammo[3]) + 20 * standing)
  if state.wave == 3 then
    state.won = true
    return
  end
  while state.spare > 0 and state.cities:find(".", 1, true) do
    set_city(state.cities:find(".", 1, true), "x")
    state.spare = state.spare - 1
  end
  state.wave = state.wave + 1
  state.clock, state.frozen, state.come = 0, 0, 0
  state.ammo = { 8, 8, 8 }
end

local function step_game()
  state.steps = state.steps + 1
  state.blast_list = keep(state.blast_list, function(blast)
    blast.age = blast.age + 1
    return blast.age <= #SIZES
  end)
  state.shot_list = keep(state.shot_list, function(shot)
    if not move(shot) then return true end
    add_blast(shot, 1)
    return false
  end)
  if state.frozen > 0 then
    state.frozen = state.frozen - 1
  else
    state.clock = state.clock + 1
    move_rockets()
    move_planes()
    bring_new()
  end
  move_boxes()
  -- blasts that are added on the way get their turn too
  local i = 1
  while i <= #state.blast_list do
    catch_with(state.blast_list[i])
    i = i + 1
  end
  end_step()
end

local function text(list, extra)
  local parts = {}
  for i, o in ipairs(list) do
    parts[i] = o.x .. "," .. o.y .. (extra and "," .. extra(o) or "")
  end
  return table.concat(parts, " ")
end

local function show()
  state.shots, state.planes, state.boxes = text(state.shot_list), text(state.plane_list), text(state.box_list)
  state.rockets = text(state.rocket_list, function(r) return r.kind end)
  state.blasts = text(state.blast_list, function(b) return SIZES[b.age] end)

  -- everything that comes and goes is made anew
  for name, e in pairs(entities) do
    if name:find("^thing") then remove(e) end
  end
  local count = 0
  local function draw(layer, x, y, w, h, color)
    count = count + 1
    create("thing_" .. layer .. "_" .. count, { x = x - w // 2, y = y - h // 2, w = w, h = h, color = color })
  end
  for i, x in ipairs(TARGET_X) do
    local city = CITY_OF[i]
    if not city then draw("a", x, GROUND + 5, 20, 10, "#4895ef")
    elseif state.cities:sub(city, city) == "x" then draw("a", x, GROUND + 5, 20, 10, "#80ed99") end
  end
  for _, b in ipairs(state.blast_list) do draw("b", b.x, b.y, 2 * SIZES[b.age], 2 * SIZES[b.age], "#ffffff") end
  for _, p in ipairs(state.plane_list) do draw("c", p.x, p.y, 12, 8, "#c77dff") end
  for _, b in ipairs(state.box_list) do draw("d", b.x, b.y, 10, 10, "#bc6c25") end
  for _, r in ipairs(state.rocket_list) do draw("e", r.x, r.y, 6, 8, ROCKET_COLORS[r.kind]) end
  for _, s in ipairs(state.shot_list) do draw("f", s.x, s.y, 6, 6, "#00f5d4") end
  entities.text_ammo.text = "AMMO " .. table.concat(state.ammo, " ")
  entities.text_wave.text = "WAVE " .. state.wave
  entities.text_score.text = "SCORE " .. state.score
end

state.touching = false
new_game()
show()

function update()
  local x, y = input.pointer()
  local touched = x ~= nil and not state.touching
  state.touching = x ~= nil
  if state.over or state.won then
    if not input.pressed("a") then return end
    new_game()
  else
    if touched then touch(math.floor(x), math.floor(y)) end
    state.ticks = state.ticks + 1
    if state.ticks % 10 == 0 then step_game() elseif not touched then return end
  end
  show()
end
