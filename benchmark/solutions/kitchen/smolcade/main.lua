local STEP = 12
local EMPTY = "#33415c"
local COLORS = {
  b = "#e9c46a", m = "#ff6b81", e = "#ffffff", t = "#ff2020",
  M = "#9c5a2e", E = "#ffe600", T = "#ff9f1c", x = "#000000", dish = "#4cc9f0",
}
local DISHES = {
  toast = { parts = "Tb", price = 4, patience = 40 },
  eggroll = { parts = "Eb", price = 5, patience = 40 },
  salad = { parts = "TT", price = 6, patience = 45 },
  burger = { parts = "MTb", price = 8, patience = 55 },
  feast = { parts = "EMTb", price = 12, patience = 70 },
}
local COOKING = {
  m = { ready = 10, burnt = 20, becomes = "M" },
  e = { ready = 6, burnt = 14, becomes = "E" },
}
local BELT_LIST = "btm.betbt.mb"
local CUSTOMERS = {
  [2] = "toast", [6] = "eggroll", [18] = "burger", [30] = "salad", [42] = "toast", [54] = "feast",
  [64] = "eggroll", [74] = "burger", [84] = "toast", [92] = "feast", [100] = "salad", [108] = "burger",
}
local LAST_CUSTOMER = 108

-- All that changes is in state.game. A pan without food, a free seat and an
-- empty board are false, so that the lists keep their length.
local function new_game()
  state.steps, state.points, state.served, state.lost, state.streak = 0, 0, 0, 0, 0
  state.over, state.won = false, false
  state.hand = ""
  state.game = {
    ticks = 0,
    belt = { ".", ".", ".", ".", ".", ".", ".", ".", ".", "." },
    belt_next = 1,
    board = false,
    pans = { false, false },
    plates = { { parts = "", missing = 0 }, { parts = "", missing = 0 } },
    seats = { false, false, false },
    queue = {},
  }
end

local function food_in(pan)
  local rule = COOKING[pan.kind]
  if pan.time >= rule.burnt then return "x" end
  return pan.time >= rule.ready and rule.becomes or pan.kind
end

local function sorted(parts)
  local letters = {}
  for letter in parts:gmatch(".") do letters[#letters + 1] = letter end
  table.sort(letters)
  return table.concat(letters)
end

local function touch_belt(i)
  local belt = state.game.belt
  if state.hand == "" and belt[i] ~= "." then
    state.hand, belt[i] = belt[i], "."
  end
end

local function touch_board()
  local game = state.game
  if not game.board and state.hand == "t" then
    game.board, state.hand = 0, ""
  elseif game.board == 5 and state.hand == "" then
    game.board, state.hand = false, "T"
  end
end

local function touch_pan(i)
  local pans = state.game.pans
  local pan = pans[i]
  if not pan and COOKING[state.hand] then
    pans[i] = { kind = state.hand, time = 0 }
    state.hand = ""
  elseif pan and state.hand == "" and food_in(pan) ~= pan.kind then
    state.hand = food_in(pan)
    pans[i] = false
  end
end

local function touch_plate(i)
  local plate, hand = state.game.plates[i], state.hand
  if plate.missing > 0 then return end
  if (hand == "b" or hand == "M" or hand == "E" or hand == "T") and #plate.parts < 4 then
    plate.parts = plate.parts .. hand
    state.hand = ""
  elseif hand == "" and plate.parts ~= "" then
    state.hand = "dish:" .. plate.parts
    plate.parts = ""
    plate.missing = 6
  end
end

local function touch_seat(i)
  local seat = state.game.seats[i]
  if not seat or not seat.dish or state.hand:sub(1, 5) ~= "dish:" then return end
  local dish = DISHES[seat.dish]
  if sorted(state.hand:sub(6)) == dish.parts then
    state.streak = state.streak + 1
    state.points = state.points + dish.price + seat.patience // 10 + math.min(3, state.streak)
    state.served = state.served + 1
    state.hand = ""
    state.game.seats[i] = { eating = 4 }
  else
    seat.patience = math.max(1, seat.patience - 10)
    state.streak = 0
  end
end

local function touch_bin()
  if state.hand ~= "" then
    state.hand = ""
    state.points = math.max(0, state.points - 1)
  end
end

-- The boxes in game.json are 2 pixels smaller than their places on every side.
local function touched(name, x, y)
  local e = entities[name]
  return x >= e.x - 2 and x < e.x + e.w + 2 and y >= e.y - 2 and y < e.y + e.h + 2
end

local function touch(x, y)
  for i = 1, 3 do if touched("seat" .. i, x, y) then touch_seat(i) end end
  for i = 1, 2 do if touched("pan" .. i, x, y) then touch_pan(i) end end
  for i = 1, 2 do if touched("plate" .. i, x, y) then touch_plate(i) end end
  for i = 0, 9 do if touched("belt" .. i, x, y) then touch_belt(i + 1) end end
  if touched("board", x, y) then touch_board() end
  if touched("bin", x, y) then touch_bin() end
end

local function leave_angry(i)
  local seats = state.game.seats
  seats[i] = false
  state.lost = state.lost + 1
  state.streak = 0
  for _, other in ipairs(seats) do
    if other and other.dish then other.patience = math.max(1, other.patience - 5) end
  end
end

local function step()
  local game = state.game
  state.steps = state.steps + 1

  -- 1. Pans
  local smoke = false
  for _, pan in ipairs(game.pans) do
    if pan then
      pan.time = pan.time + 1
      if food_in(pan) == "x" then smoke = true end
    end
  end

  -- 2. Board
  if game.board and game.board < 5 and state.hand == "" then game.board = game.board + 1 end

  -- 3. Plates
  for _, plate in ipairs(game.plates) do
    if plate.missing > 0 then plate.missing = plate.missing - 1 end
  end

  -- 4. Belt
  if state.steps % 2 == 0 then
    table.remove(game.belt)
    table.insert(game.belt, 1, BELT_LIST:sub(game.belt_next, game.belt_next))
    game.belt_next = game.belt_next % #BELT_LIST + 1
  end

  -- 5. Seats
  for i = 1, 3 do
    local seat = game.seats[i]
    if seat and seat.eating then
      seat.eating = seat.eating - 1
      if seat.eating == 0 then game.seats[i] = false end
    elseif seat then
      seat.patience = seat.patience - (smoke and 2 or 1)
      if seat.patience <= 0 then leave_angry(i) end
    end
  end

  -- 6. New customers
  local dish = CUSTOMERS[state.steps]
  if dish then game.queue[#game.queue + 1] = dish end

  -- 7. Sitting down
  for i = 1, 3 do
    if not game.seats[i] and #game.queue > 0 then
      local first = table.remove(game.queue, 1)
      game.seats[i] = { dish = first, patience = DISHES[first].patience }
    end
  end

  -- 8. End
  if state.lost >= 3 then
    state.over = true
  elseif state.steps >= LAST_CUSTOMER and #game.queue == 0
    and not (game.seats[1] or game.seats[2] or game.seats[3]) then
    state.won = true
  end
end

local function publish()
  local game = state.game
  state.belt = table.concat(game.belt)
  for i, food in ipairs(game.belt) do
    entities["belt" .. (i - 1)].color = COLORS[food] or EMPTY
  end

  entities.hand.color = state.hand == "" and EMPTY or COLORS[state.hand] or COLORS.dish

  state.board = not game.board and "" or game.board == 5 and "T" or "t," .. game.board
  entities.board.color = not game.board and EMPTY or game.board == 5 and COLORS.T or COLORS.t

  local pans, plates, seats = {}, {}, {}
  for i, pan in ipairs(game.pans) do
    local food = pan and food_in(pan)
    pans[i] = not pan and "" or food == "x" and "x" or food .. "," .. pan.time
    entities["pan" .. i].color = not pan and EMPTY or food == "x" and COLORS.x
      or food == pan.kind and COLORS.m or COLORS.M
  end
  for i, plate in ipairs(game.plates) do
    local missing = plate.missing > 0
    plates[i] = missing and "-," .. plate.missing or plate.parts
    entities["plate" .. i].color = missing and "#7b2d26" or "#6c757d"
    entities["plate" .. i .. "_text"].text = plate.parts
  end
  for i, seat in ipairs(game.seats) do
    local waiting = seat and seat.dish
    seats[i] = not seat and "" or waiting and seat.dish .. "," .. seat.patience or "eats," .. seat.eating
    entities["seat" .. i].color = not seat and EMPTY or waiting and "#7209b7" or "#2a9d8f"
    entities["seat" .. i .. "_dish"].text = waiting and seat.dish or ""
    entities["seat" .. i .. "_patience"].text = waiting and tostring(seat.patience) or ""
  end
  state.pans, state.plates, state.seats = pans, plates, seats
  state.queue = table.concat(game.queue, " ")

  entities.points.text = "POINTS " .. state.points
  entities.lost.text = "LOST " .. state.lost
end

state.touching = false
new_game()
publish()

function update()
  local x, y = input.pointer()
  local started = x ~= nil and not state.touching
  state.touching = x ~= nil
  if state.over or state.won then
    if input.pressed("a") then new_game() end
  else
    if started then touch(x, y) end
    state.game.ticks = state.game.ticks + 1
    if state.game.ticks % STEP == 0 then step() end
  end
  publish()
end
