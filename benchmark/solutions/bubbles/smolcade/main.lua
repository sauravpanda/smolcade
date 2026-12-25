local ROWS, LAST_X, GOAL = 12, 18, 1500
local COLOURS = { "R", "G", "B", "Y" }
local ROW_KINDS = "RGBYRGBYRGBYrbX#"
local LOOKS = {
  R = "#ff4d4d", G = "#2dc653", B = "#4361ee", Y = "#ffd60a", r = "#9d6b6b", b = "#6c7a9c",
  ["#"] = "#8d99ae", X = "#ff9f1c", ["*"] = "#ffffff", ["!"] = "#f72585",
}
-- Each move: how x and y change
local UL, UR, L, R = { -1, -1 }, { 1, -1 }, { -2, 0 }, { 2, 0 }
local MOVES = { { UL, L }, { UL }, { UL, UL, UR }, { UL, UR }, { UR, UR, UL }, { UR }, { UR, R } }
local NEIGHBOURS = { { -1, -1 }, { 1, -1 }, { -2, 0 }, { 2, 0 }, { -1, 1 }, { 1, 1 } }

-- The working data. g.field[y][x] is the letter of a bubble, or nil.
local g

local function is_shifted(y)
  return (y % 2 == 0) == g.top_shifted
end

local function first_x(y)
  return is_shifted(y) and 1 or 0
end

local function at(x, y)
  return g.field[y] and g.field[y][x]
end

local function add_row()
  for y = ROWS - 1, 1, -1 do g.field[y] = g.field[y - 1] end
  g.field[0] = {}
  g.top_shifted = not g.top_shifted
  for x = first_x(0), LAST_X, 2 do
    g.row_number = (g.row_number * 13 + 7) % 64
    local place = g.row_number // 4 + 1
    g.field[0][x] = ROW_KINDS:sub(place, place)
  end
end

local function draw_bubble()
  if state.prizes > 0 then
    state.prizes = state.prizes - 1
    return "!"
  end
  g.counted = g.counted + 1
  if g.counted % 6 == 0 then return "*" end
  local present = {}
  for y = 0, ROWS - 1 do
    for _, kind in pairs(g.field[y]) do present[kind:upper()] = true end
  end
  local colours = {}
  for _, colour in ipairs(COLOURS) do
    if present[colour] then colours[#colours + 1] = colour end
  end
  if #colours == 0 then colours = COLOURS end
  g.shot_number = (g.shot_number * 21 + 17) % 100
  return colours[g.shot_number * #colours // 100 + 1]
end

local function new_game()
  g = {
    ticks = 0, a_held = true, b_held = true, field = {}, top_shifted = true, row_number = 3, shot_number = 5, counted = 0,
    basket_way = 1, waiting = 0, flying = nil, falling = {},
  }
  for y = 0, ROWS - 1 do g.field[y] = {} end
  state.steps, state.score, state.misses, state.caught, state.prizes = 0, 0, 0, 0, 0
  state.aim, state.basket = 4, 0
  state.over, state.won = false, false
  for _ = 1, 5 do add_row() end
  state.loaded = draw_bubble()
  state.next = draw_bubble()
end

-- A list of places without doubles. It can grow while it is gone through.
local function new_set()
  return { list = {}, has = {} }
end

local function add(set, x, y)
  local id = x .. "," .. y
  if set.has[id] then return end
  set.has[id] = true
  set.list[#set.list + 1] = { x, y }
end

-- Calls visit(x, y, kind) for every bubble next to a place of the set, also for places added on the way
local function around_all(set, visit)
  local i = 1
  while set.list[i] do
    local x, y = set.list[i][1], set.list[i][2]
    for _, n in ipairs(NEIGHBOURS) do
      local kind = at(x + n[1], y + n[2])
      if kind then visit(x + n[1], y + n[2], kind) end
    end
    i = i + 1
  end
end

-- The bubble at x, y, if it had this colour, and all of the colour that hang together with it
local function group(x, y, colour)
  local set = new_set()
  add(set, x, y)
  around_all(set, function(nx, ny, kind)
    if kind == colour then add(set, nx, ny) end
  end)
  return set
end

-- Adds a place and all the bubbles next to it
local function pop_around(set, x, y)
  add(set, x, y)
  for _, n in ipairs(NEIGHBOURS) do
    if at(x + n[1], y + n[2]) then add(set, x + n[1], y + n[2]) end
  end
end

local function drop_loose()
  local hanging = new_set()
  for x in pairs(g.field[0]) do add(hanging, x, 0) end
  around_all(hanging, function(x, y) add(hanging, x, y) end)
  for y = 0, ROWS - 1 do
    for x = first_x(y), LAST_X, 2 do
      local kind = at(x, y)
      if kind and not hanging.has[x .. "," .. y] then
        g.field[y][x] = nil
        g.falling[#g.falling + 1] = { x = x, y = y, kind = kind }
      end
    end
  end
end

local function land(bubble)
  local x, y, kind = bubble.x, bubble.y, bubble.kind
  if kind == "*" then
    local most = 0
    for _, colour in ipairs(COLOURS) do
      local size = #group(x, y, colour).list
      if size > most then most, kind = size, colour end
    end
  end
  g.field[y][x] = kind

  local popped = new_set()
  if kind == "!" then
    pop_around(popped, x, y)
  else
    local same = group(x, y, kind)
    if #same.list >= 3 then popped = same end
  end

  if #popped.list == 0 then
    state.misses = state.misses + 1
    if state.misses == 4 then
      state.misses = 0
      add_row()
    end
    return
  end

  around_all(popped, function(nx, ny, near)
    if near == "X" then pop_around(popped, nx, ny) end
  end)
  for _, place in ipairs(popped.list) do g.field[place[2]][place[1]] = nil end
  state.score = state.score + 10 * #popped.list
  around_all(popped, function(nx, ny, near)
    g.field[ny][nx] = near:upper()
  end)
  drop_loose()
end

local function move_falling()
  local left = {}
  for _, bubble in ipairs(g.falling) do
    bubble.y = bubble.y + 1
    if bubble.y < ROWS then
      left[#left + 1] = bubble
    elseif bubble.x >= state.basket and bubble.x <= state.basket + 4 then
      state.score = state.score + 50
      state.caught = state.caught + 1
      if state.caught % 5 == 0 then state.prizes = state.prizes + 1 end
    else
      state.score = state.score + 10
    end
  end
  g.falling = left
end

local function fire()
  local x = 9
  if not is_shifted(ROWS - 1) then x = state.aim <= 4 and 8 or 10 end
  g.flying = { x = x, y = ROWS - 1, kind = state.loaded, moves = MOVES[state.aim], count = 0, side = 1 }
  g.waiting = 0
  state.loaded = state.next
  state.next = draw_bubble()
end

local function move_flying()
  local bubble = g.flying
  for _ = 1, 2 do
    local move = bubble.moves[bubble.count % #bubble.moves + 1]
    local x, y = bubble.x + move[1] * bubble.side, bubble.y + move[2]
    if x < 0 or x > LAST_X then
      bubble.side = -bubble.side
      x = bubble.x + move[1] * bubble.side
    end
    if y < 0 or at(x, y) then
      g.flying = nil
      land(bubble)
      return
    end
    bubble.x, bubble.y = x, y
    bubble.count = bubble.count + 1
  end
end

local function step_game()
  local a, b = input.down("a"), input.down("b")
  local a_pressed, b_pressed = a and not g.a_held, b and not g.b_held
  g.a_held, g.b_held = a, b
  state.steps = state.steps + 1

  local wanted = state.basket + g.basket_way
  if wanted < 0 or wanted > 14 then g.basket_way = -g.basket_way end
  state.basket = state.basket + g.basket_way

  move_falling()

  local left, right = input.down("left"), input.down("right")
  if left and not right then state.aim = math.max(1, state.aim - 1) end
  if right and not left then state.aim = math.min(7, state.aim + 1) end

  if b_pressed then state.loaded, state.next = state.next, state.loaded end

  if g.flying then
    move_flying()
  else
    g.waiting = g.waiting + 1
    if a_pressed or g.waiting == 40 then fire() end
  end

  local landed = false
  for _ in pairs(g.field[ROWS - 1]) do landed = true end
  if landed then
    state.over = true
  elseif state.score >= GOAL then
    state.won = true
  end
end

-- Everything that moves is drawn anew after each step. `layer` decides what is on top.
local boxes = {}
local function clear()
  for _, entity in ipairs(boxes) do remove(entity) end
  boxes = {}
end

local function box(layer, x, y, w, h, color)
  boxes[#boxes + 1] = create(layer .. #boxes, { x = x - w / 2, y = y - h / 2, w = w, h = h, color = color })
end

local function draw_place(layer, bubble)
  box(layer, 90 + 7 * bubble.x, 16 + 12 * bubble.y, 10, 10, LOOKS[bubble.kind])
end

local function name(bubble)
  return bubble.kind .. ":" .. bubble.x .. "," .. bubble.y
end

local function show()
  clear()
  state.field = {}
  for y = 0, ROWS - 1 do
    local row = ""
    for x = first_x(y), LAST_X, 2 do
      local kind = at(x, y)
      row = row .. (kind or ".")
      if kind then draw_place("a", { x = x, y = y, kind = kind }) end
    end
    state.field[y + 1] = row
  end

  local names = {}
  for i, bubble in ipairs(g.falling) do
    names[i] = name(bubble)
    draw_place("b", bubble)
  end
  state.falling = table.concat(names, " ")
  state.flying = g.flying and name(g.flying) or ""
  if g.flying then draw_place("c", g.flying) end

  box("d", 153, 172, 10, 10, LOOKS[state.loaded])
  box("d", 60, 172, 10, 10, LOOKS[state.next])
  box("d", 104 + 7 * state.basket, 160, 38, 8, "#b08968")
  box("d", 230 + 10 * state.aim, 172, 8, 8, "#ffffff")
  entities.text_score.text = "SCORE " .. state.score
  entities.text_misses.text = "MISSES " .. state.misses
  entities.text_prizes.text = "PRIZES " .. state.prizes
end

new_game()
show()

function update()
  if state.over or state.won then
    if not input.pressed("b") then return end
    new_game()
  else
    g.ticks = g.ticks + 1
    if g.ticks % 8 ~= 0 then return end
    step_game()
  end
  show()
end
