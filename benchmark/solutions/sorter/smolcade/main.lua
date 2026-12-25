local START = { { 60, 40 }, { 160, 40 }, { 260, 40 } }
local BINS = { { 160, 140 }, { 260, 140 }, { 60, 140 } }

local function inside(x, y, box, half)
  return math.abs(x - box[1]) <= half and math.abs(y - box[2]) <= half
end

local function start()
  state.blocks = {}
  for i = 1, 3 do state.blocks[i] = { START[i][1], START[i][2] } end
  state.placed = { false, false, false }
  state.held, state.sorted, state.mistakes, state.won = 0, 0, 0, false
end

local function pick(x, y)
  for i = 1, 3 do
    if not state.placed[i] and inside(x, y, state.blocks[i], 10) then
      state.held = i
      return
    end
  end
end

local function drop()
  local i = state.held
  local block = state.blocks[i]
  if inside(block[1], block[2], BINS[i], 20) then
    state.blocks[i] = { BINS[i][1], BINS[i][2] }
    state.placed[i] = true
    state.sorted = state.sorted + 1
    state.won = state.sorted == 3
  else
    state.blocks[i] = { START[i][1], START[i][2] }
    state.mistakes = state.mistakes + 1
  end
  state.held = 0
end

start()
state.touching = false

function update()
  local x, y = input.pointer()
  if input.pressed("b") then start() end
  if x and not state.touching then pick(x, y) end
  if state.held > 0 then
    if x then state.blocks[state.held] = { x, y } else drop() end
  end
  state.touching = x ~= nil
  for i = 1, 3 do
    local block = entities["block" .. i]
    block.x, block.y = state.blocks[i][1] - 10, state.blocks[i][2] - 10
  end
  entities.mistakes.text = state.mistakes
end
