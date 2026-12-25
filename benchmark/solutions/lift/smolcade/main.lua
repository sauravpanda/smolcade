local STEP = 15
local COMES = { 2, 4, 10, 12, 12, 13, 20, 24, 30, 31, 40, 44 }
local FROM = { 3, 1, 5, 2, 2, 2, 4, 1, 3, 3, 5, 1 }
local TO = { 1, 4, 2, 5, 3, 1, 1, 5, 5, 2, 1, 2 }
local CENTRE = { 160, 128, 96, 64, 32 }

local function publish()
  for f = 1, 5 do
    local text = ""
    for i = 1, 12 do
      if state.place[i] == "waiting" and FROM[i] == f then text = text .. TO[i] end
    end
    state.waiting[f] = text
    entities["waiting" .. f].text = tostring(#text)
    entities["button" .. f].color = state.requests[f] and "#ffd23f" or "#5b7083"
  end
  local riders = ""
  for _, i in ipairs(state.inside) do riders = riders .. TO[i] end
  state.riders = riders
  entities.lift.y = CENTRE[state.floor] - 12
  entities.lift.color = state.doors > 0 and "#80ed99" or "#4cc9f0"
  entities.score.text = "Score " .. state.score
end

local function new_game()
  state.timer = 0
  state.steps, state.score, state.lost = 0, 0, 0
  state.floor, state.direction, state.doors = 1, 0, 0
  state.requests = { false, false, false, false, false }
  state.waiting = { "", "", "", "", "" }
  state.riders = ""
  state.over, state.won = false, false
  state.place = {} -- of each passenger: away, waiting, inside, out or lost
  for i = 1, 12 do state.place[i] = "away" end
  state.inside = {} -- passengers in the lift, in the order they got in
  publish()
end

local function touch(x, y)
  if x < 20 or x >= 60 then return end
  for f = 1, 5 do
    if y >= CENTRE[f] - 12 and y < CENTRE[f] + 12 then
      if state.doors > 0 and state.floor == f then
        state.doors = 3
      else
        state.requests[f] = not state.requests[f]
      end
    end
  end
end

local function requested_towards(dir)
  local f = state.floor + dir
  while f >= 1 and f <= 5 do
    if state.requests[f] then return math.abs(f - state.floor) end
    f = f + dir
  end
  return nil
end

local function move_lift()
  if state.doors > 0 then
    state.doors = state.doors - 1
    return
  end
  if state.requests[state.floor] then
    state.doors = 3
    state.requests[state.floor] = false
    return
  end
  local up, down = requested_towards(1), requested_towards(-1)
  if not up and not down then
    state.direction = 0
    return
  end
  if state.direction == 0 then
    state.direction = (up and (not down or up <= down)) and 1 or -1
  elseif state.direction == 1 and not up then
    state.direction = -1
  elseif state.direction == -1 and not down then
    state.direction = 1
  end
  state.floor = state.floor + state.direction
end

local function exchange()
  local stay = {}
  for _, i in ipairs(state.inside) do
    if TO[i] == state.floor then
      state.place[i] = "out"
      state.score = state.score + (state.steps - COMES[i] <= 12 and 5 or 3)
    else
      stay[#stay + 1] = i
    end
  end
  for i = 1, 12 do
    if #stay < 3 and state.place[i] == "waiting" and FROM[i] == state.floor then
      state.place[i] = "inside"
      stay[#stay + 1] = i
      state.requests[TO[i]] = true
    end
  end
  state.inside = stay
end

local function step()
  state.steps = state.steps + 1
  for i = 1, 12 do
    if COMES[i] == state.steps then state.place[i] = "waiting" end
  end
  move_lift()
  if state.doors > 0 then exchange() end
  local finished = 0
  for i = 1, 12 do
    if state.place[i] == "waiting" and state.steps >= COMES[i] + 25 then
      state.place[i] = "lost"
      state.lost = state.lost + 1
    end
    if state.place[i] == "out" or state.place[i] == "lost" then finished = finished + 1 end
  end
  if state.lost >= 3 then
    state.over = true
  elseif finished == 12 then
    state.won = true
  end
end

state.touching = false
new_game()

function update()
  local x, y = input.pointer()
  local started = x ~= nil and not state.touching
  state.touching = x ~= nil
  if state.over or state.won then
    if input.pressed("a") then new_game() end
    return
  end
  if started then touch(x, y) end
  state.timer = state.timer + 1
  if state.timer == STEP then
    state.timer = 0
    step()
  end
  publish()
end
