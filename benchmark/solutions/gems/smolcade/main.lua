local N = 6
local START = {
  1,2,3,4,5,1,
  3,4,1,2,2,3,
  5,5,2,1,3,4,
  2,1,4,4,1,5,
  4,3,5,1,2,2,
  1,2,2,3,4,1,
}
local LIST = { 3,1,4,1,5,2,2,5,3,4,4,2,1,5,3,3,2,4,5,1,2,3,5 }
local COLORS = { "#e63946", "#2a9df4", "#43c059", "#ffd23f", "#b15ce6" }

local function new_game()
  state.board = {}
  for i = 1, 36 do state.board[i] = START[i] end
  state.selected = 0
  state.score = 0
  state.moves_left = 12
  state.rounds = 0
  state.over = false
  state.next_gem = 1
end

-- Marks the gems in lines. Returns the marks, their number and the number of long lines.
local function find_lines(b)
  local marks, count, long = {}, 0, 0
  local function scan(first, stride)
    local from = 0
    while from < N do
      local color, to = b[first + from * stride], from + 1
      while to < N and b[first + to * stride] == color do to = to + 1 end
      if to - from >= 3 then
        if to - from >= 4 then long = long + 1 end
        for k = from, to - 1 do
          local i = first + k * stride
          if not marks[i] then marks[i] = true; count = count + 1 end
        end
      end
      from = to
    end
  end
  for k = 0, N - 1 do
    scan(1 + k * N, 1)
    scan(1 + k, N)
  end
  return marks, count, long
end

local function refill(b, marks)
  for col = 1, N do
    local kept = {}
    for row = N - 1, 0, -1 do
      local i = row * N + col
      if not marks[i] then kept[#kept + 1] = b[i] end
    end
    for k = 1, N do
      local color = kept[k]
      if not color then
        color = LIST[state.next_gem]
        state.next_gem = state.next_gem % #LIST + 1
      end
      b[(N - k) * N + col] = color
    end
  end
end

local function swap(p, q)
  local b = state.board
  b[p], b[q] = b[q], b[p]
  local marks, count, long = find_lines(b)
  if count == 0 then
    b[p], b[q] = b[q], b[p]
    return
  end
  state.moves_left = state.moves_left - 1
  local round = 0
  while count > 0 do
    round = round + 1
    state.score = state.score + count * 10 * round + long * 20
    refill(b, marks)
    marks, count, long = find_lines(b)
  end
  state.rounds = round
  state.over = state.moves_left == 0
end

local function touch(x, y)
  if state.over then return end
  local col, row = (x - 100) // 26, (y - 16) // 26
  if col < 0 or col >= N or row < 0 or row >= N then return end
  local i = math.tointeger(row * N + col + 1)
  local s = state.selected
  if s == 0 then
    state.selected = i
  elseif s == i then
    state.selected = 0
  else
    local scol, srow = (s - 1) % N, (s - 1) // N
    if math.abs(scol - col) + math.abs(srow - row) == 1 then
      state.selected = 0
      swap(s, i)
    else
      state.selected = i
    end
  end
end

local function draw()
  for i = 1, 36 do entities["gem_" .. i].color = COLORS[state.board[i]] end
  local s, mark = state.selected, entities.a_mark
  mark.visible = s > 0
  if s > 0 then
    mark.x = 100 + (s - 1) % N * 26
    mark.y = 16 + (s - 1) // N * 26
  end
  entities.score.text = "Score " .. state.score
  entities.moves.text = "Moves " .. state.moves_left
end

new_game()
state.touching = false

function update()
  if input.pressed("a") then new_game() end
  local x, y = input.pointer()
  if x and not state.touching then touch(x, y) end
  state.touching = x ~= nil
  draw()
end
