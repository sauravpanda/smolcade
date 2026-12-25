local COLS, ROWS, FALL = 8, 12, 60
local ORDER = { "T", "L", "S", "O", "I", "J", "Z" }
local SHAPES = { -- the first square is the centre
  T = { {3, 0}, {2, 0}, {4, 0}, {3, 1} },
  L = { {3, 0}, {2, 0}, {4, 0}, {2, 1} },
  S = { {3, 0}, {4, 0}, {2, 1}, {3, 1} },
  O = { {3, 0}, {4, 0}, {3, 1}, {4, 1} },
  I = { {3, 0}, {2, 0}, {4, 0}, {5, 0} },
  J = { {3, 0}, {2, 0}, {4, 0}, {4, 1} },
  Z = { {3, 0}, {2, 0}, {3, 1}, {4, 1} },
}
local COLORS = {
  T = "#c77dff", L = "#ff9f43", S = "#5be36b", O = "#ffe14d",
  I = "#4ce0f0", J = "#6f9bff", Z = "#ff5d6c",
}
local POINTS = { 1, 3, 5, 8 }
local EMPTY = string.rep(".", COLS)

local function moved(squares, dc, dr)
  local out = {}
  for i, s in ipairs(squares) do out[i] = { s[1] + dc, s[2] + dr } end
  return out
end

local function free(squares)
  for _, s in ipairs(squares) do
    local c, r = s[1], s[2]
    if c < 0 or c >= COLS or r >= ROWS then return false end
    if r >= 0 and state.well[r + 1]:sub(c + 1, c + 1) ~= "." then return false end
  end
  return true
end

local function appear(kind)
  state.kind = kind
  state.squares = moved(SHAPES[kind], 0, 0)
  state.timer = 0
  if not free(state.squares) then state.over = true end
end

local function next_kind()
  local kind = ORDER[state.next]
  state.next = state.next % #ORDER + 1
  return kind
end

local function new_game()
  state.well = {}
  for r = 1, ROWS do state.well[r] = EMPTY end
  state.held, state.hold_used = "", false
  state.rows, state.score, state.over = 0, 0, false
  state.last_cleared = false
  state.next = 1
  appear(next_kind())
end

local function fix()
  local above = false
  for _, s in ipairs(state.squares) do
    local c, r = s[1], s[2]
    if r < 0 then
      above = true
    else
      local row = state.well[r + 1]
      state.well[r + 1] = row:sub(1, c) .. state.kind .. row:sub(c + 2)
    end
  end
  local kept = {}
  for _, row in ipairs(state.well) do
    if row:find(".", 1, true) then kept[#kept + 1] = row end
  end
  local removed = ROWS - #kept
  for _ = 1, removed do table.insert(kept, 1, EMPTY) end
  state.well = kept
  if removed > 0 then
    state.rows = state.rows + removed
    state.score = state.score + POINTS[removed] + (state.last_cleared and 2 or 0)
  end
  state.last_cleared = removed > 0
  state.hold_used = false
  if above then
    state.over = true
  else
    appear(next_kind())
  end
end

local function try(squares)
  if not free(squares) then return false end
  state.squares = squares
  return true
end

local function down()
  if try(moved(state.squares, 0, 1)) then state.timer = 0 else fix() end
end

local function turn()
  if state.kind == "O" then return end
  local m, out = state.squares[1], {}
  for i, s in ipairs(state.squares) do
    local dx, dy = s[1] - m[1], s[2] - m[2]
    out[i] = { m[1] - dy, m[2] + dx }
  end
  if try(out) or try(moved(out, -1, 0)) then return end
  try(moved(out, 1, 0))
end

local function drop()
  while try(moved(state.squares, 0, 1)) do end
  fix()
end

local function hold()
  if state.hold_used then return end
  local kind = state.held
  state.held = state.kind
  state.hold_used = true
  appear(kind ~= "" and kind or next_kind())
end

local ACTIONS = {
  { "left", function() try(moved(state.squares, -1, 0)) end },
  { "right", function() try(moved(state.squares, 1, 0)) end },
  { "up", turn }, { "down", down }, { "a", drop }, { "b", hold },
}

local function report()
  local p = moved(state.squares, 0, 0)
  table.sort(p, function(m, n)
    if m[2] ~= n[2] then return m[2] < n[2] end
    return m[1] < n[1]
  end)
  state.piece = p
end

local function draw()
  for r = 0, ROWS - 1 do
    for c = 0, COLS - 1 do
      local e, kind = entities["b_" .. r .. "_" .. c], state.well[r + 1]:sub(c + 1, c + 1)
      e.visible = kind ~= "."
      if kind ~= "." then e.color = COLORS[kind] end
    end
  end
  for i, s in ipairs(state.squares) do
    local e = entities["c_piece" .. i]
    e.x, e.y, e.color, e.visible = 105 + s[1] * 14, 7 + s[2] * 14, COLORS[state.kind], true
  end
  entities.score.text = tostring(state.score)
  entities.held.visible = state.held ~= ""
  if state.held ~= "" then entities.held.text = state.held end
end

new_game()
report()

function update()
  if state.over then
    if input.pressed("a") then new_game() end
  else
    state.timer = state.timer + 1
    for _, action in ipairs(ACTIONS) do
      if not state.over and input.pressed(action[1]) then action[2]() end
    end
    if not state.over and state.timer >= FALL then down() end
  end
  report()
  draw()
end
