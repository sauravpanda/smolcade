local DIRS = { {-1,-1}, {0,-1}, {1,-1}, {-1,0}, {1,0}, {-1,1}, {0,1}, {1,1} }
local CORNERS = { 1, 6, 31, 36 }
local THINK = 30

local function other(side) return side == "B" and "W" or "B" end

-- Squares caught when `side` plays on square n (empty list: not allowed).
local function caught(side, n)
  local all = {}
  if state.board[n] ~= "" then return all end
  local c0, r0 = (n - 1) % 6, (n - 1) // 6
  for _, d in ipairs(DIRS) do
    local line = {}
    local c, r = c0 + d[1], r0 + d[2]
    while c >= 0 and c < 6 and r >= 0 and r < 6 do
      local i = r * 6 + c + 1
      local v = state.board[i]
      if v == "" then break end
      if v == side then
        for _, k in ipairs(line) do all[#all + 1] = k end
        break
      end
      line[#line + 1] = i
      c, r = c + d[1], r + d[2]
    end
  end
  return all
end

local function can_move(side)
  for n = 1, 36 do
    if #caught(side, n) > 0 then return true end
  end
  return false
end

local function count()
  local b, w = 0, 0
  for n = 1, 36 do
    if state.board[n] == "B" then b = b + 1 elseif state.board[n] == "W" then w = w + 1 end
  end
  state.black, state.white = b, w
end

local function begin_turn(side)
  state.turn = side
  state.timer = side == "W" and THINK or 0
end

local function new_game()
  state.game = (state.game or 0) + 1
  state.board = {}
  for n = 1, 36 do state.board[n] = "" end
  state.board[15], state.board[22] = "W", "W"
  state.board[16], state.board[21] = "B", "B"
  state.passes = 0
  state.winner = ""
  count()
  begin_turn(state.game % 2 == 1 and "B" or "W")
end

local function play(side, n)
  local flips = caught(side, n)
  if #flips == 0 then return end
  state.board[n] = side
  for _, k in ipairs(flips) do state.board[k] = side end
  count()
  if can_move(other(side)) then
    begin_turn(other(side))
  elseif can_move(side) then
    state.passes = state.passes + 1
    begin_turn(side)
  elseif state.black == state.white then
    state.winner = "draw"
  else
    state.winner = state.black > state.white and "B" or "W"
  end
end

local function choose()
  for _, n in ipairs(CORNERS) do
    if #caught("W", n) > 0 then return n end
  end
  local best, most = 0, 0
  for n = 1, 36 do
    local k = #caught("W", n)
    if k > 0 and k >= most then best, most = n, k end
  end
  return best
end

local function draw()
  for n = 1, 36 do
    local disc = entities[string.format("b_disc_%02d", n)]
    local v = state.board[n]
    disc.visible = v ~= ""
    disc.color = v == "B" and "#ff9f1c" or "#ffffff"
  end
  entities.count_b.text = tostring(state.black)
  entities.count_w.text = tostring(state.white)
end

new_game()
state.touching = false

function update()
  local x, y = input.pointer()
  local started = x ~= nil and not state.touching
  state.touching = x ~= nil

  local fresh = input.pressed("a")
  if fresh then new_game() end

  if state.winner == "" then
    if state.turn == "W" then
      if not fresh then
        state.timer = state.timer - 1
        if state.timer <= 0 then play("W", choose()) end
      end
    elseif started and x >= 76 and x < 244 and y >= 6 and y < 174 then
      play("B", math.floor((y - 6) / 28) * 6 + math.floor((x - 76) / 28) + 1)
    end
  end
  draw()
end
