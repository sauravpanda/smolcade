local MAZE = {
  "###########",
  "#P..x....M#",
  "#.#x#.#x#.#",
  "#..x..x...#",
  "#x#.#x#.#x#",
  "#M...x..x.#",
  "###########",
}
local DIRS = { "up", "down", "left", "right" }
local DX = { up = 0, down = 0, left = -1, right = 1 }
local DY = { up = -1, down = 1, left = 0, right = 0 }
local HIDDEN = { ["3_2"] = true, ["6_3"] = true }

-- state.cells[row + 1][column + 1] is "#", "x", "+" or "."; bombs are in state.bombs.
local function cell(c, r) return state.cells[r + 1][c + 1] end

local function bomb_at(c, r)
  for _, b in ipairs(state.bombs) do
    if b.c == c and b.r == r then return b end
  end
  return nil
end

local function blocked(c, r)
  local l = cell(c, r)
  return l == "#" or l == "x" or bomb_at(c, r) ~= nil
end

local function write_maze()
  state.maze = {}
  for r = 0, 6 do
    local row = {}
    for c = 0, 10 do
      local b = bomb_at(c, r)
      row[c + 1] = b and tostring(b.number) or cell(c, r)
    end
    state.maze[r + 1] = table.concat(row)
  end
end

local function new_game()
  state.cells = {}
  for r = 1, 7 do
    state.cells[r] = {}
    for c = 1, 11 do
      local l = MAZE[r]:sub(c, c)
      state.cells[r][c] = (l == "#" or l == "x") and l or "."
    end
  end
  state.bombs = {}
  state.player = { 1, 1 }
  state.monsters = { { 9, 1 }, { 1, 5 } }
  state.monster_dx = { -1, 1 }
  state.turns = 0
  state.score = 0
  state.lives = 3
  state.reach = 2
  state.over = false
  state.won = false
  write_maze()
end

local function hit_player()
  if state.was_hit then return end
  state.was_hit = true
  state.lives = state.lives - 1
  state.player = { 1, 1 }
end

local function check_monsters()
  for _, m in ipairs(state.monsters) do
    if m[1] == state.player[1] and m[2] == state.player[2] then
      hit_player()
      return
    end
  end
end

-- The squares that all exploding bombs cover; takes those bombs away.
local function explode()
  local covered, queue = {}, {}
  local function light(b)
    if not b.lit then
      b.lit = true
      queue[#queue + 1] = b
    end
  end
  local function cover(c, r)
    covered[c .. "_" .. r] = true
    local other = bomb_at(c, r)
    if other then light(other) end
  end
  for _, b in ipairs(state.bombs) do
    if b.number == 0 then light(b) end
  end
  local i = 1
  while queue[i] do
    local b = queue[i]
    cover(b.c, b.r)
    for _, dir in ipairs(DIRS) do
      for n = 1, state.reach do
        local c, r = b.c + n * DX[dir], b.r + n * DY[dir]
        if cell(c, r) == "#" then break end
        cover(c, r)
        if cell(c, r) == "x" then break end
      end
    end
    i = i + 1
  end
  local left = {}
  for _, b in ipairs(state.bombs) do
    if not b.lit then left[#left + 1] = b end
  end
  state.bombs = left
  return covered
end

local function finish_turn()
  state.turns = state.turns + 1
  state.was_hit = false
  check_monsters()

  for _, b in ipairs(state.bombs) do b.number = b.number - 1 end
  local covered = explode()

  for r = 0, 6 do
    for c = 0, 10 do
      local key = c .. "_" .. r
      if covered[key] and cell(c, r) == "x" then
        state.cells[r + 1][c + 1] = HIDDEN[key] and "+" or "."
        state.score = state.score + 1
      end
    end
  end

  for i, m in ipairs(state.monsters) do
    if covered[m[1] .. "_" .. m[2]] then
      state.monsters[i] = { -1, -1 }
      state.score = state.score + 5
    end
  end
  if covered[state.player[1] .. "_" .. state.player[2]] then hit_player() end

  for i, m in ipairs(state.monsters) do
    if m[1] ~= -1 then
      local c = m[1] + state.monster_dx[i]
      if blocked(c, m[2]) then
        state.monster_dx[i] = -state.monster_dx[i]
      else
        state.monsters[i] = { c, m[2] }
      end
    end
  end
  check_monsters()

  if state.lives == 0 then
    state.over = true
  elseif state.monsters[1][1] == -1 and state.monsters[2][1] == -1 then
    state.won = true
  end
  write_maze()
end

local function press(button)
  local c, r = state.player[1], state.player[2]
  if button == "a" then
    if #state.bombs >= 2 or bomb_at(c, r) then return end
    state.bombs[#state.bombs + 1] = { c = c, r = r, number = 5 }
  elseif button ~= "b" then
    c, r = c + DX[button], r + DY[button]
    if blocked(c, r) then return end
    state.player = { c, r }
    if cell(c, r) == "+" then
      state.cells[r + 1][c + 1] = "."
      state.reach = state.reach + 1
    end
  end
  finish_turn()
end

local function place(e, c, r)
  e.x = 50 + c * 20 + (20 - e.w) / 2
  e.y = 30 + r * 20 + (20 - e.h) / 2
end

local function draw()
  for r = 0, 6 do
    for c = 0, 10 do
      if MAZE[r + 1]:sub(c + 1, c + 1) == "x" then
        entities["b_crate_" .. c .. "_" .. r].visible = cell(c, r) == "x"
      end
    end
  end
  entities.b_power_3_2.visible = cell(3, 2) == "+"
  entities.b_power_6_3.visible = cell(6, 3) == "+"
  for i = 1, 2 do
    local b = state.bombs[i]
    local box, number = entities["c_bomb" .. i], entities["f_number" .. i]
    box.visible = b ~= nil
    number.visible = b ~= nil
    if b then
      place(box, b.c, b.r)
      place(number, b.c, b.r)
      number.text = tostring(b.number)
    end
    local m, e = state.monsters[i], entities["d_monster" .. i]
    e.visible = m[1] ~= -1
    if e.visible then place(e, m[1], m[2]) end
  end
  place(entities.e_player, state.player[1], state.player[2])
  entities.g_score.text = "SCORE " .. state.score
  entities.g_lives.text = "LIVES " .. state.lives
end

new_game()

function update()
  if state.over or state.won then
    if input.pressed("a") then new_game() end
  else
    for _, button in ipairs({ "up", "down", "left", "right", "a", "b" }) do
      if input.pressed(button) and not (state.over or state.won) then press(button) end
    end
  end
  draw()
end
