local MAZE = {
  "###########",
  "#o.......o#",
  "#.##.#.##.#",
  ".....G.....",
  "#.##.#.##.#",
  "#G...P....#",
  "###########",
}
-- In the order that decides between equally good squares.
local ORDER = { "up", "left", "down", "right" }
local DX = { up = 0, left = -1, down = 0, right = 1 }
local DY = { up = -1, left = 0, down = 1, right = 0 }
local BACK = { up = "down", down = "up", left = "right", right = "left" }

local function letter(c, r) return MAZE[r + 1]:sub(c + 1, c + 1) end

-- The square next to (c, r), through the open ends, or nil for a wall.
local function beside(c, r, dir)
  local nc, nr = (c + DX[dir]) % 11, r + DY[dir]
  if letter(nc, nr) == "#" then return nil end
  return nc, nr
end

local function to_starts()
  state.player = { 5, 5 }
  state.facing = "none"
  state.wanted = "none"
  state.ghosts = { { 5, 3 }, { 1, 5 } }
  state.ghost_facing = { "left", "right" }
end

local function new_game()
  state.ticks = 0
  state.steps = 0
  state.score = 0
  state.lives = 3
  state.scared = 0
  state.over = false
  state.won = false
  state.dots = {}
  state.dots_left = 0
  for r = 0, 6 do
    for c = 0, 10 do
      local l = letter(c, r)
      if l == "." or l == "o" then
        state.dots[c .. "_" .. r] = l
        state.dots_left = state.dots_left + 1
      end
    end
  end
  to_starts()
end

local function ghost_home(i)
  state.ghosts[i] = i == 1 and { 5, 3 } or { 1, 5 }
  state.ghost_facing[i] = i == 1 and "left" or "right"
end

-- Returns true if the step ends here.
local function meet()
  local met = false
  for i = 1, 2 do
    local g = state.ghosts[i]
    if g[1] == state.player[1] and g[2] == state.player[2] then
      met = true
      if state.scared > 0 then
        state.score = state.score + 10
        ghost_home(i)
      end
    end
  end
  if not met or state.scared > 0 then return false end
  state.lives = state.lives - 1
  if state.lives == 0 then
    state.over = true
  else
    to_starts()
  end
  return true
end

local function move_ghost(i)
  local g = state.ghosts[i]
  local facing = state.ghost_facing[i]
  local tc, tr = state.player[1], state.player[2]
  local scared = state.scared > 0
  if i == 2 and not scared and state.facing ~= "none" then
    tc = tc + 2 * DX[state.facing]
    tr = tr + 2 * DY[state.facing]
  end
  local best, best_dir
  for _, dir in ipairs(ORDER) do
    local c, r = beside(g[1], g[2], dir)
    if c and dir ~= BACK[facing] then
      local d = (c - tc) ^ 2 + (r - tr) ^ 2
      if scared then d = -d end
      if not best or d < best then best, best_dir = d, dir end
    end
  end
  best_dir = best_dir or BACK[facing]
  local c, r = beside(g[1], g[2], best_dir)
  state.ghosts[i] = { c, r }
  state.ghost_facing[i] = best_dir
end

local function step()
  state.steps = state.steps + 1
  if state.scared > 0 then state.scared = state.scared - 1 end

  local p = state.player
  if state.wanted ~= "none" and beside(p[1], p[2], state.wanted) then
    state.facing = state.wanted
  end
  if state.facing ~= "none" then
    local c, r = beside(p[1], p[2], state.facing)
    if c then state.player = { c, r } end
  end

  local key = state.player[1] .. "_" .. state.player[2]
  local dot = state.dots[key]
  if dot then
    state.dots[key] = nil
    state.dots_left = state.dots_left - 1
    if dot == "o" then
      state.score = state.score + 5
      state.scared = 15
      for i = 1, 2 do state.ghost_facing[i] = BACK[state.ghost_facing[i]] end
    else
      state.score = state.score + 1
    end
    if state.dots_left == 0 then
      state.won = true
      return
    end
  end

  if meet() then return end
  if state.scared == 0 or state.steps % 2 == 0 then
    move_ghost(1)
    move_ghost(2)
  end
  meet()
end

local function place(e, square)
  e.x = 50 + square[1] * 20 + (20 - e.w) / 2
  e.y = 30 + square[2] * 20 + (20 - e.h) / 2
end

local function draw()
  for r = 0, 6 do
    for c = 0, 10 do
      local l = letter(c, r)
      if l == "." or l == "o" then
        entities["b_dot_" .. c .. "_" .. r].visible = state.dots[c .. "_" .. r] ~= nil
      end
    end
  end
  place(entities.d_player, state.player)
  place(entities.c_ghost1, state.ghosts[1])
  place(entities.c_ghost2, state.ghosts[2])
  entities.c_ghost1.color = state.scared > 0 and "#5ce1ff" or "#ff4d6d"
  entities.c_ghost2.color = state.scared > 0 and "#5ce1ff" or "#4dff88"
  entities.e_score.text = "SCORE " .. state.score
  entities.e_lives.text = "LIVES " .. state.lives
end

new_game()

function update()
  if state.over or state.won then
    if input.pressed("a") then new_game() end
  else
    for _, dir in ipairs(ORDER) do
      if input.pressed(dir) then state.wanted = dir end
    end
    state.ticks = state.ticks + 1
    if state.ticks % 15 == 0 then step() end
  end
  draw()
end
