local LINES = {
  { 1, 2, 3 }, { 4, 5, 6 }, { 7, 8, 9 }, { 1, 4, 7 },
  { 2, 5, 8 }, { 3, 6, 9 }, { 1, 5, 9 }, { 3, 5, 7 },
}

local function start()
  state.board = { "", "", "", "", "", "", "", "", "" }
  state.turn, state.winner = "X", ""
end

local function result()
  local b = state.board
  for _, l in ipairs(LINES) do
    if b[l[1]] ~= "" and b[l[1]] == b[l[2]] and b[l[2]] == b[l[3]] then return b[l[1]] end
  end
  for i = 1, 9 do
    if b[i] == "" then return "" end
  end
  return "draw"
end

local function touch(x, y)
  if state.winner ~= "" then return start() end
  local c, r = (x - 85) // 50, (y - 15) // 50
  if c < 0 or c > 2 or r < 0 or r > 2 then return end
  local i = math.floor(r * 3 + c + 1)
  if state.board[i] ~= "" then return end
  state.board[i] = state.turn
  state.turn = state.turn == "X" and "O" or "X"
  state.winner = result()
end

start()
state.touching = false

function update()
  local x, y = input.pointer()
  if x and not state.touching then touch(x, y) end
  state.touching = x ~= nil
  for i = 1, 9 do
    local mark = entities["mark" .. i]
    mark.text = state.board[i]
    mark.visible = state.board[i] ~= ""
  end
end
