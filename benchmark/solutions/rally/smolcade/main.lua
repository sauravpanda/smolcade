local PIECES = { { 24, 0 }, { 16, -1 }, { 12, 0 }, { 32, 1 }, { 20, 0 }, { 24, -1 }, { 8, 0 }, { 16, -1 }, { 16, 0 }, { 24, 1 } }
local KINDS = { [0] = "c", "t", "o", "f", "w", "r", "n", "c" } -- by number mod 8
local VEHICLE = { c = true, t = true, w = true, n = true }
local LOOKS = {
  c = { 6, 8, "#4cc9f0" }, t = { 8, 10, "#ff9f1c" }, w = { 6, 8, "#c77dff" }, n = { 6, 8, "#ef233c" },
  o = { 10, 8, "#111111" }, f = { 6, 8, "#57e389" }, r = { 10, 6, "#ffee88" },
}
local LANES, COLUMNS, FINISH, SIZE, CAR_Y = 8, 32, 600, 10, 140

-- The column of lane 0 in every row from 0 on
local left_edge = { [0] = 12 }
while #left_edge < FINISH + 100 do
  for _, piece in ipairs(PIECES) do
    for i = 1, piece[1] do
      local row = #left_edge + 1
      left_edge[row] = left_edge[row - 1] + (i % 4 == 0 and piece[2] or 0)
    end
  end
end
local function road_left(row) return left_edge[math.max(0, row)] end

local things, made = {}, 0
local police, fast_steps, next_number, next_row, slide_side

-- Entities are drawn in name order: a_road_, a_road_thing_, b_vehicle_, car, police
local road = {}
for i = 0, 15 do
  road[i] = create("a_road_" .. i, { x = 0, y = 20 + SIZE * i, w = LANES * SIZE, h = SIZE, color = "#4a4e58" })
end
local police_view = create("police", { x = 0, y = 0, w = 8, h = 8, color = "#3a50ff", visible = false })

local function add_thing(kind, row, lane)
  made = made + 1
  local look = LOOKS[kind]
  local view = create((VEHICLE[kind] and "b_vehicle_" or "a_road_thing_") .. made, { x = 0, y = 0, w = look[1], h = look[2], color = look[3] })
  things[#things + 1] = { kind = kind, row = row, lane = lane, side = 1, view = view }
end

local function remove_thing(gone)
  remove(gone.view)
  for i, thing in ipairs(things) do
    if thing == gone then
      table.remove(things, i)
      return
    end
  end
end

local function new_game()
  while #things > 0 do remove_thing(things[1]) end
  police = nil
  fast_steps = 0
  next_number = 9
  next_row = 15
  slide_side = 0
  state.ticks = 0
  state.steps = 0
  state.score = 0
  state.lives = 3
  state.row = 0
  state.column = 15
  state.speed = 0
  state.fuel = 100
  state.time = 60
  state.air = 0
  state.slide = 0
  state.safe = 0
  state.over = false
  state.won = false
end

local function column_of(thing) return road_left(thing.row) + thing.lane end

local function vehicle_at(row, column)
  for _, thing in ipairs(things) do
    if VEHICLE[thing.kind] and thing.row == row and column_of(thing) == column then return thing end
  end
  return nil
end

local function ground_at(row, column)
  for _, thing in ipairs(things) do
    if not VEHICLE[thing.kind] and thing.row == row and column_of(thing) == column then return thing end
  end
  return nil
end

-- Is the car in this square, and can it be touched?
local function car_at(row, column)
  return state.row == row and state.column == column and state.air == 0 and state.safe == 0
end

local function crash(vehicle)
  remove_thing(vehicle)
  state.lives = state.lives - 1
  state.speed = 0
  state.slide = 0
  state.safe = 10
end

local function change_lane(weaver)
  local lane, column = weaver.lane + weaver.side, column_of(weaver) + weaver.side
  if lane < 0 or lane >= LANES or vehicle_at(weaver.row, column) or car_at(weaver.row, column) then
    weaver.side = -weaver.side
  else
    weaver.lane = lane
  end
end

local function move_vehicle(vehicle)
  local rows, way = 1, 1
  if vehicle.kind == "w" then rows = 2 end
  if vehicle.kind == "t" and state.steps % 2 == 1 then rows = 0 end
  if vehicle.kind == "n" then way = -1 end
  for _ = 1, rows do
    local row = vehicle.row + way
    local column = road_left(row) + vehicle.lane
    if vehicle_at(row, column) then break end
    if car_at(row, column) then
      if vehicle.kind == "n" then crash(vehicle) end
      break
    end
    vehicle.row = row
  end
  if vehicle.kind == "w" and state.steps % 3 == 0 then change_lane(vehicle) end
end

local function move_traffic()
  local vehicles = {}
  for _, thing in ipairs(things) do
    if VEHICLE[thing.kind] then vehicles[#vehicles + 1] = thing end
  end
  for _, vehicle in ipairs(vehicles) do move_vehicle(vehicle) end
end

-- Returns whether the vehicle made room
local function push_aside(vehicle, side)
  if vehicle.kind == "t" or vehicle.kind == "n" then return false end
  local lane = vehicle.lane + side
  if lane < 0 or lane >= LANES then
    remove_thing(vehicle)
    state.score = state.score + 20
    return true
  end
  if vehicle_at(vehicle.row, column_of(vehicle) + side) then return false end
  vehicle.lane = lane
  return true
end

local function steer()
  local sliding = state.slide > 0
  if sliding then state.slide = state.slide - 1 end
  if state.air > 0 then return end

  local change = 0
  if state.fuel == 0 then
    change = -1
  elseif sliding then
    change = 0
  elseif input.down("down") then
    change = -1
  elseif input.down("up") and state.steps % 3 == 0 then
    change = 1
  end
  state.speed = math.max(0, math.min(5, state.speed + change))

  local side = (input.down("right") and 1 or 0) - (input.down("left") and 1 or 0)
  if sliding then side = slide_side end
  local column = state.column + side
  if side == 0 or column < 0 or column >= COLUMNS then return end
  local vehicle = state.safe == 0 and vehicle_at(state.row, column)
  if vehicle and not push_aside(vehicle, side) then return end
  state.column = column
end

local function meet(vehicle)
  if vehicle.kind == "t" or vehicle.kind == "n" then
    crash(vehicle)
  elseif state.speed >= 4 then
    remove_thing(vehicle)
    state.score = state.score + 20
    state.speed = state.speed - 2
  else
    state.speed = 1
    local ahead = vehicle_at(vehicle.row + 1, road_left(vehicle.row + 1) + vehicle.lane)
    if ahead then
      remove_thing(vehicle)
      remove_thing(ahead)
      state.score = state.score + 40
    else
      vehicle.row = vehicle.row + 1
    end
  end
end

local function touch_ground()
  local thing = ground_at(state.row, state.column)
  if not thing then return end
  if thing.kind == "f" then
    remove_thing(thing)
    state.fuel = math.min(100, state.fuel + 40)
    state.score = state.score + 10
  elseif thing.kind == "o" then
    state.slide = 4
    slide_side = thing.lane <= 3 and -1 or 1
  elseif state.speed >= 3 then
    state.air = 9
  end
end

local function drive()
  local rows = state.speed
  while rows > 0 do
    rows = rows - 1
    state.row = state.row + 1
    local vehicle = state.safe == 0 and vehicle_at(state.row, state.column)
    if state.air > 0 then
      state.air = state.air - 1
      if state.air == 0 and vehicle then
        remove_thing(vehicle)
        state.score = state.score + 50
      end
    elseif vehicle then
      rows = 0
      meet(vehicle)
    end
    if state.air == 0 then touch_ground() end

    if state.row == FINISH then
      state.won = true
      state.score = state.score + state.time
      return
    end
    if state.row % 150 == 0 then state.time = state.time + 40 end
  end
  local lane = state.column - road_left(state.row)
  if state.air == 0 and state.speed > 1 and (lane < 0 or lane >= LANES) then state.speed = state.speed - 1 end
end

local function move_police()
  if not police then
    fast_steps = state.speed == 5 and fast_steps + 1 or 0
    if fast_steps == 6 then
      police = { row = state.row - 4, column = state.column }
      fast_steps = 0
    end
    return
  end
  if police.column < state.column then
    police.column = police.column + 1
  elseif police.column > state.column then
    police.column = police.column - 1
  end
  for _ = 1, math.min(4, state.row - police.row) do
    police.row = police.row + 1
    local vehicle, ground = vehicle_at(police.row, police.column), ground_at(police.row, police.column)
    if vehicle or (ground and ground.kind == "o") then
      if vehicle then remove_thing(vehicle) end
      state.score = state.score + 100
      police = nil
      return
    end
  end
  if car_at(police.row, police.column) then
    police = nil
    state.speed = 0
    state.time = math.max(0, state.time - 20)
  elseif state.row - police.row > 8 then
    police = nil
  end
end

local function come_and_go()
  for i = #things, 1, -1 do
    local row = things[i].row
    if row < state.row - 6 or row > state.row + 18 then remove_thing(things[i]) end
  end
  while next_row <= state.row + 12 do
    local lane, free = next_number // 8, true
    for _, thing in ipairs(things) do
      if thing.row == next_row and thing.lane == lane then free = false end
    end
    if free then add_thing(KINDS[next_number % 8], next_row, lane) end
    next_number = (next_number * 13 + 7) % 64
    next_row = next_row + 4
  end
end

local function step_game()
  state.steps = state.steps + 1
  if state.safe > 0 then state.safe = state.safe - 1 end
  move_traffic()
  steer()
  drive()
  if state.won then return end
  move_police()
  if state.speed > 0 then state.fuel = math.max(0, state.fuel - (state.speed >= 4 and 2 or 1)) end
  state.time = math.max(0, state.time - 1)
  come_and_go()
  if state.lives == 0 or state.time == 0 or (state.fuel == 0 and state.speed == 0) then state.over = true end
end

local function place(view, row, column)
  view.x = column * SIZE + (SIZE - view.w) / 2
  view.y = CAR_Y - (row - state.row) * SIZE + (SIZE - view.h) / 2
  view.visible = row >= state.row - 3 and row <= state.row + 12
end

local function show()
  local texts = {}
  for i, thing in ipairs(things) do
    texts[i] = thing.kind .. ":" .. thing.row .. "," .. thing.lane
    place(thing.view, thing.row, column_of(thing))
  end
  state.things = table.concat(texts, " ")
  state.police = police and (police.row .. "," .. police.column) or ""
  if police then place(police_view, police.row, police.column) else police_view.visible = false end
  for i = 0, 15 do road[i].x = road_left(state.row + 12 - i) * SIZE end
  place(entities.car, state.row, state.column)
  entities.car.color = state.air > 0 and "#ffd60a" or "#ffffff"
  entities.status.text = "SPEED " .. state.speed .. "  FUEL " .. state.fuel .. "  TIME " .. state.time
    .. "  SCORE " .. state.score .. "  LIVES " .. state.lives
end

new_game()
show()

function update()
  if state.over or state.won then
    if not input.pressed("b") then return end
    new_game()
  else
    state.ticks = state.ticks + 1
    if state.ticks % 8 ~= 0 then return end
    step_game()
  end
  show()
end
