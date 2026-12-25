local function start()
  local faces = { 1, 1, 2, 2, 3, 3, 4, 4 }
  for i = 8, 2, -1 do
    local j = math.random(1, i)
    faces[i], faces[j] = faces[j], faces[i]
  end
  state.faces = faces
  state.up = { false, false, false, false, false, false, false, false }
  state.first, state.second, state.wait = 0, 0, 0
  state.turns, state.won = 0, false
end

local function card_at(x, y)
  for i = 1, 8 do
    local card = entities["card" .. i]
    if x >= card.x and x < card.x + card.w and y >= card.y and y < card.y + card.h then return i end
  end
end

local function touch(x, y)
  if state.won then return start() end
  local i = card_at(x, y)
  if state.wait > 0 or not i or state.up[i] then return end
  state.up[i] = true
  if state.first == 0 then
    state.first = i
    return
  end
  state.turns = state.turns + 1
  if state.faces[i] == state.faces[state.first] then
    state.first = 0
    state.won = true
    for k = 1, 8 do state.won = state.won and state.up[k] end
  else
    state.second, state.wait = i, 60
  end
end

start()
state.touching = false

function update()
  if state.wait > 0 then
    state.wait = state.wait - 1
    if state.wait == 0 then
      state.up[state.first], state.up[state.second] = false, false
      state.first = 0
    end
  end
  local x, y = input.pointer()
  if x and not state.touching then touch(x, y) end
  state.touching = x ~= nil
  for i = 1, 8 do
    local number = entities["number" .. i]
    number.text, number.visible = state.faces[i], state.up[i]
    entities["card" .. i].color = state.up[i] and "#ffffff" or "#4361ee"
  end
end
