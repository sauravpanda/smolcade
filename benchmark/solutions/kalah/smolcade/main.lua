-- Ring places: 1-5 are houses 1-5, 6 is store 1, 7-11 are houses 6-10, 12 is store 2.
local undo = nil

local function copy(list)
  local out = {}
  for i, v in ipairs(list) do out[i] = v end
  return out
end

local function new_game(first)
  state.first = first
  state.houses = { 4, 4, 4, 4, 4, 4, 4, 4, 4, 4 }
  state.stores = { 0, 0 }
  state.turn = first
  state.extra = 0
  state.can_undo = false
  state.winner = 0
  undo = nil
end

local function side_sum(p)
  local sum = 0
  for i = p * 5 - 4, p * 5 do sum = sum + state.houses[i] end
  return sum
end

local function sow(house)
  local me = state.turn
  local other = 3 - me
  local h, stores = state.houses, state.stores
  undo = { houses = copy(h), stores = copy(stores), turn = me, extra = state.extra }
  state.can_undo = true

  local seeds = h[house]
  h[house] = 0
  local start = house <= 5 and house or house + 1
  local place = start
  while seeds > 0 do
    place = place % 12 + 1
    if place ~= start and place ~= other * 6 then
      seeds = seeds - 1
      if place == me * 6 then
        stores[me] = stores[me] + 1
      else
        local i = place < 6 and place or place - 1
        h[i] = h[i] + 1
      end
    end
  end

  if place == me * 6 and state.extra < 2 then
    state.extra = state.extra + 1
  else
    state.turn = other
    state.extra = 0
  end

  if place ~= me * 6 then
    local i = place < 6 and place or place - 1
    local mine = (i <= 5) == (me == 1)
    local across = 11 - i
    if mine and h[i] == 1 and h[across] > 0 then
      stores[me] = stores[me] + 1 + h[across]
      h[i] = 0
      h[across] = 0
    end
  end

  if side_sum(1) == 0 or side_sum(2) == 0 then
    stores[1] = stores[1] + side_sum(1)
    stores[2] = stores[2] + side_sum(2)
    for i = 1, 10 do h[i] = 0 end
    if stores[1] == stores[2] then state.winner = 3
    else state.winner = stores[1] > stores[2] and 1 or 2 end
  end
end

local function take_back()
  if not undo then return end
  state.houses, state.stores = undo.houses, undo.stores
  state.turn, state.extra = undo.turn, undo.extra
  state.winner = 0
  state.can_undo = false
  undo = nil
end

local function touch(x, y)
  if state.winner ~= 0 then
    new_game(3 - state.first)
    return
  end
  for i = state.turn * 5 - 4, state.turn * 5 do
    local b = entities["box_house_" .. i]
    if x >= b.x and x < b.x + b.w and y >= b.y and y < b.y + b.h then
      if state.houses[i] > 0 then sow(i) end
      return
    end
  end
end

new_game(1)
state.touching = false

function update()
  if input.pressed("b") then take_back() end
  local x, y = input.pointer()
  if x and not state.touching then touch(x, y) end
  state.touching = x ~= nil
  for i = 1, 10 do entities["num_house_" .. i].text = tostring(state.houses[i]) end
  for i = 1, 2 do entities["num_store_" .. i].text = tostring(state.stores[i]) end
end
