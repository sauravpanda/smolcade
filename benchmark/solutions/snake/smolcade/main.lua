local COLS, ROWS, STEP = 12, 8, 15
local DIRS = { up = {0, -1}, down = {0, 1}, left = {-1, 0}, right = {1, 0} }
local ORDER = { "up", "down", "left", "right" }
local WALLS = { {6, 1}, {6, 2}, {5, 6}, {9, 5} }
local PORTALS = { {9, 1}, {2, 6} }
local FOODS = { {7, 4}, {7, 0}, {1, 1}, {10, 6}, {4, 3}, {11, 2}, {3, 7}, {8, 3} }

local function same(p, c, r) return p[1] == c and p[2] == r end

local function contains(list, c, r)
  for _, p in ipairs(list) do
    if same(p, c, r) then return true end
  end
  return false
end

local function next_food()
  for _ = 1, #FOODS do
    state.food_index = state.food_index % #FOODS + 1
    local f = FOODS[state.food_index]
    if not contains(state.snake, f[1], f[2]) then
      state.food = { f[1], f[2] }
      return
    end
  end
end

local function new_game()
  state.steps, state.score, state.eaten = 0, 0, 0
  state.snake = { {3, 4}, {2, 4}, {1, 4} }
  state.dir = "right"
  state.queue = {}
  state.grow = 0
  state.timer = 0
  state.food_index = 0
  state.over, state.won = false, false
  next_food()
end

local function remember(name)
  if #state.queue >= 2 then return end
  local last = DIRS[state.queue[#state.queue] or state.dir]
  local d = DIRS[name]
  -- same axis means same or opposite
  if (last[1] == 0) == (d[1] == 0) then return end
  state.queue[#state.queue + 1] = name
end

local function do_step()
  state.steps = state.steps + 1
  if #state.queue > 0 then state.dir = table.remove(state.queue, 1) end
  local d, head = DIRS[state.dir], state.snake[1]
  local c, r = (head[1] + d[1]) % COLS, (head[2] + d[2]) % ROWS
  if same(PORTALS[1], c, r) then
    c, r = PORTALS[2][1], PORTALS[2][2]
  elseif same(PORTALS[2], c, r) then
    c, r = PORTALS[1][1], PORTALS[1][2]
  end

  local eats = same(state.food, c, r)
  local big = eats and (state.eaten + 1) % 4 == 0
  local grow = state.grow + (eats and (big and 2 or 1) or 0)

  local body = {}
  for i, p in ipairs(state.snake) do
    if i < #state.snake or grow > 0 then body[#body + 1] = { p[1], p[2] } end
  end
  if contains(WALLS, c, r) or contains(body, c, r) then
    state.over = true
    return
  end
  table.insert(body, 1, { c, r })
  state.snake = body
  state.grow = math.max(0, grow - 1)
  if eats then
    state.eaten = state.eaten + 1
    state.score = state.score + (big and 3 or 1)
    next_food()
    if #state.snake >= 12 then state.won = true end
  end
end

local function place(e, p)
  e.x, e.y, e.visible = 41 + p[1] * 20, 19 + p[2] * 20, true
end

local function draw()
  place(entities.e_head, state.snake[1])
  for i = 2, 13 do
    local e = entities["d_body" .. i]
    if state.snake[i] then place(e, state.snake[i]) else e.visible = false end
  end
  place(entities.c_food, state.food)
  entities.score.text = tostring(state.score)
end

new_game()

function update()
  if state.over or state.won then
    if input.pressed("a") then new_game() end
  else
    state.timer = state.timer + 1
    for _, name in ipairs(ORDER) do
      if input.pressed(name) then remember(name) end
    end
    if state.timer == STEP then
      state.timer = 0
      do_step()
    end
  end
  draw()
end
