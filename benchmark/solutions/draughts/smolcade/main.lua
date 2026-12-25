local LEFT, TOP, SIZE = 76, 6, 28

local function side(piece)
  if piece == "" then return "" end
  return string.lower(piece)
end

local function square(r, c)
  if r < 0 or r > 5 or c < 0 or c > 5 then return nil end
  return r * 6 + c + 1
end

-- Fills `out` with target -> captured square (or 0 for a step).
local function targets(from, capturing)
  local out, any = {}, false
  local piece = state.board[from]
  local r, c = (from - 1) // 6, (from - 1) % 6
  local rows = { -1, 1 }
  if piece == "w" then rows = { -1 } elseif piece == "b" then rows = { 1 } end
  for _, dr in ipairs(rows) do
    for dc = -1, 1, 2 do
      local near = square(r + dr, c + dc)
      if capturing then
        local far = square(r + 2 * dr, c + 2 * dc)
        if far and state.board[far] == "" and state.board[near] ~= ""
          and side(state.board[near]) ~= side(piece) then
          out[far] = near
          any = true
        end
      elseif near and state.board[near] == "" then
        out[near] = 0
        any = true
      end
    end
  end
  return out, any
end

-- What each piece of the player may do now: from -> targets.
local function allowed(player)
  for _, capturing in ipairs({ true, false }) do
    local moves, found = {}, false
    for i = 1, 36 do
      if side(state.board[i]) == player then
        local out, any = targets(i, capturing)
        if any then
          moves[i] = out
          found = true
        end
      end
    end
    if found then return moves, true end
  end
  return {}, false
end

local function new_game()
  state.board = {}
  for i = 1, 36 do
    local r, c = (i - 1) // 6, (i - 1) % 6
    local piece = ""
    if (r + c) % 2 == 1 then
      if r <= 1 then piece = "b" elseif r >= 4 then piece = "w" end
    end
    state.board[i] = piece
  end
  state.turn = "w"
  state.selected = 0
  state.quiet = 0
  state.winner = ""
  state.chain = false
end

local function end_turn(captured)
  local mover = state.turn
  state.selected = 0
  state.chain = false
  if not captured then state.quiet = state.quiet + 1 end
  state.turn = mover == "w" and "b" or "w"
  local _, can_move = allowed(state.turn)
  if not can_move then
    state.winner = mover
  elseif state.quiet >= 16 then
    state.winner = "draw"
  end
end

local function move(from, to, victim)
  local piece = state.board[from]
  state.board[from] = ""
  local row = (to - 1) // 6
  local crowned = (piece == "w" and row == 0) or (piece == "b" and row == 5)
  state.board[to] = crowned and string.upper(piece) or piece
  local captured = victim ~= 0
  if captured then
    state.board[victim] = ""
    state.quiet = 0
    if not crowned then
      local _, again = targets(to, true)
      if again then
        state.selected = to
        state.chain = true
        return
      end
    end
  end
  end_turn(captured)
end

local function touch(x, y)
  if state.winner ~= "" then
    new_game()
    return
  end
  local at = square((y - TOP) // SIZE, (x - LEFT) // SIZE)
  if at then at = math.floor(at) end
  if state.chain then
    local out = targets(state.selected, true)
    if at and out[at] then move(state.selected, at, out[at]) end
    return
  end
  local moves = allowed(state.turn)
  if at and moves[at] then
    state.selected = at
  elseif at and state.selected ~= 0 and moves[state.selected][at] then
    move(state.selected, at, moves[state.selected][at])
  else
    state.selected = 0
  end
end

local function draw()
  for i = 1, 36 do
    if ((i - 1) // 6 + (i - 1) % 6) % 2 == 1 then
      local n, piece = string.format("%02d", i), state.board[i]
      local body, king = entities["c_piece" .. n], entities["d_king" .. n]
      local white = side(piece) == "w"
      body.visible = piece ~= ""
      body.color = white and "#ffffff" or "#d02c3c"
      king.visible = piece == "W" or piece == "B"
      king.color = white and "#101820" or "#ffffff"
    end
  end
  local ring = entities.b_selected
  ring.visible = state.selected ~= 0
  if state.selected ~= 0 then
    ring.x = LEFT + (state.selected - 1) % 6 * SIZE + 2
    ring.y = TOP + (state.selected - 1) // 6 * SIZE + 2
  end
  entities.turn.text = "Turn " .. state.turn
  entities.turn.visible = state.winner == ""
  entities.quiet.text = "Quiet " .. state.quiet
  entities.winner.visible = state.winner ~= ""
  entities.winner.text = state.winner == "draw" and "draw" or state.winner .. " wins"
end

new_game()
state.touching = false

function update()
  local x, y = input.pointer()
  if x and not state.touching then touch(x, y) end
  state.touching = x ~= nil
  draw()
end
