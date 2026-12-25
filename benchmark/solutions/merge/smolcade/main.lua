local COLORS = {
  [2] = "#eee4da", [4] = "#f2d8a0", [8] = "#f2b179", [16] = "#f59563",
  [32] = "#f67c5f", [64] = "#ff6a4a", [128] = "#edcf72", [256] = "#edcc61",
  [512] = "#9be07a", [1024] = "#6ad1c0",
}
local DIRS = {
  { button = "up", dr = -1, dc = 0 },
  { button = "down", dr = 1, dc = 0 },
  { button = "left", dr = 0, dc = -1 },
  { button = "right", dr = 0, dc = 1 },
}

local function copy(list)
  local out = {}
  for i = 1, #list do out[i] = list[i] end
  return out
end

-- The square next to i, or nil at the side of the board.
local function neighbour(i, d)
  local r, c = (i - 1) // 4 + d.dr, (i - 1) % 4 + d.dc
  if r < 0 or r > 3 or c < 0 or c > 3 then return nil end
  return r * 4 + c + 1
end

-- Returns the board after a slide, the points and whether anything changed.
local function slide(board, d)
  local b, merged, points, changed = copy(board), {}, 0, false
  -- Tiles nearest to the side they move to go first.
  local first, last, step = 1, 16, 1
  if d.dr + d.dc > 0 then first, last, step = 16, 1, -1 end
  for i = first, last, step do
    local v = b[i]
    if v > 0 then
      local at = i
      local to = neighbour(at, d)
      while to and b[to] == 0 do
        at = to
        to = neighbour(at, d)
      end
      if to and b[to] == v and not merged[to] then
        b[i] = 0
        b[to] = v * 2
        merged[to] = true
        points = points + v * 2
        changed = true
      elseif at ~= i then
        b[i] = 0
        b[at] = v
        changed = true
      end
    end
  end
  return b, points, changed
end

local function is_over()
  for _, d in ipairs(DIRS) do
    local _, _, changed = slide(state.board, d)
    if changed then return false end
  end
  return true
end

local function new_game()
  state.board = { 0, 0, 0, 0, 0, 2, -1, 0, 0, 0, 2, 0, 0, 0, 0, 0 }
  state.score = 0
  state.moves = 0
  state.undos = 0
  state.over = false
  state.history = {}
end

local function play(d)
  local b, points, changed = slide(state.board, d)
  if not changed then return end
  table.insert(state.history, { board = state.board, score = state.score, moves = state.moves })
  if #state.history > 3 then table.remove(state.history, 1) end
  state.score = state.score + points
  state.moves = state.moves + 1
  local empty = {}
  for i = 1, 16 do
    if b[i] == 0 then empty[#empty + 1] = i end
  end
  b[empty[(state.moves * 7) % #empty + 1]] = state.moves % 5 == 0 and 4 or 2
  state.board = b
end

local function undo()
  local last = table.remove(state.history)
  if not last then return end
  state.board, state.score, state.moves = last.board, last.score, last.moves
end

local function draw()
  for i = 1, 16 do
    local n, v = string.format("%02d", i), state.board[i]
    local square, label = entities["square" .. n], entities["text" .. n]
    label.visible = v > 0
    if v > 0 then
      square.color = COLORS[v] or "#c9a0ff"
      label.text = tostring(v)
    elseif v == 0 then
      square.color = "#4a5a6a"
    else
      square.color = "#b03a8c"
    end
  end
  entities.score.text = tostring(state.score)
  entities.moves.text = "Moves " .. state.moves
  entities.undos.text = "Undos " .. state.undos
  entities.over.visible = state.over
end

new_game()

function update()
  if input.pressed("a") then new_game() end
  if input.pressed("b") then undo() end
  for _, d in ipairs(DIRS) do
    if input.pressed(d.button) then play(d) end
  end
  state.undos = #state.history
  state.over = is_over()
  draw()
end
