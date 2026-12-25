local MAP = {
  "##############################",
  "#P::o:::::%:::::o::::::::*:::#",
  "#:::*:o:::%::*::::%%%%%%%%:::#",
  "#::::::o::::::::::%s.....%:::#",
  "#:o::::::::%%:::::o......o:*:#",
  "#:%%%:o:*::::::o:::%%%%%%::::#",
  "#:::::::::o:::::::::*::o:::::#",
  "#::......::::::o::::::::....:#",
  "#::.::::.:::*::::::%%%::.::.:#",
  "#::.:*::.:::::::o::::%::m::.:#",
  "#::....f.::%%:::*:::::::....:#",
  "#::::::::::::o::::::o::::::::#",
  "#:o:::*:::......::::*::::o:::#",
  "#::::o::::.::::.:::%%%%::*:::#",
  "#::*::::::m.....::::::::::::c#",
  "##############################",
}
local COLS, ROWS, VIEW_COLS, VIEW_ROWS, SIZE, TOP = 30, 16, 16, 8, 20, 20
local DX, DY = { 0, 1, 0, -1 }, { -1, 0, 1, 0 } -- up, right, down, left
local BUTTONS = { "up", "right", "down", "left" }
local LOOKS = {
  [":"] = { 20, 20, "#6b4a2b" }, ["#"] = { 20, 20, "#8d99ae" }, ["%"] = { 20, 20, "#b5543c" },
  ["o"] = { 16, 16, "#c9c9c9" }, ["*"] = { 12, 12, "#4cc9f0" }, ["P"] = { 12, 18, "#ffffff" },
  ["c"] = { 16, 16, "#5a3d8a" }, ["E"] = { 18, 18, "#57e389" }, ["f"] = { 14, 10, "#ffd60a" },
  ["m"] = { 10, 14, "#f72585" }, ["s"] = { 20, 20, "#2a9d3a" }, ["+"] = { 20, 20, "#ff7b00" },
}

-- Squares are counted from 0, as in the description. cave[row][col] is a table with the thing's kind.
local cave = {}
local player, leaning, lost_at

local function new_try()
  for r = 0, ROWS - 1 do
    cave[r] = {}
    for c = 0, COLS - 1 do
      cave[r][c] = { kind = MAP[r + 1]:sub(c + 1, c + 1), falling = false, dir = 4, acted = 0 }
    end
  end
  player = { 1, 1 }
  leaning = nil
  lost_at = nil
  state.view = { 0, 0 }
  state.gems = 0
  state.time = 240
end

local function new_game()
  state.ticks = 0
  state.steps = 0
  state.score = 0
  state.lives = 3
  state.over = false
  state.won = false
  new_try()
end

local function put(c, r, kind)
  cave[r][c] = { kind = kind, falling = false, dir = 4, acted = 0 }
  return cave[r][c]
end

local function move(c, r, to_c, to_r)
  cave[to_r][to_c] = cave[r][c]
  put(c, r, ".")
end

local function is_stone(thing) return thing.kind == "o" or thing.kind == "*" end
local function is_monster(thing) return thing.kind == "f" or thing.kind == "m" end

-- All squares with this kind, in reading order
local function find(kind)
  local found = {}
  for r = 0, ROWS - 1 do
    for c = 0, COLS - 1 do
      if cave[r][c].kind == kind then found[#found + 1] = { c, r } end
    end
  end
  return found
end

local function burn(c, r, of_moth)
  local old = cave[r][c]
  local fire = put(c, r, "+")
  fire.since = state.steps
  fire.of_moth = of_moth or (old.kind == "+" and old.of_moth)
end

local function explode(c, r)
  local of_moth = cave[r][c].kind == "m"
  local others = {}
  if is_monster(cave[r][c]) then burn(c, r, of_moth) end
  for y = r - 1, r + 1 do
    for x = c - 1, c + 1 do
      local thing = cave[y][x]
      if is_monster(thing) then
        others[#others + 1] = { x, y }
        thing.scorched = thing.scorched or of_moth
      elseif thing.kind ~= "#" and thing.kind ~= "c" and thing.kind ~= "E" then
        if thing.kind == "P" then
          player = nil
          lost_at = state.steps
          state.lives = state.lives - 1
        end
        burn(x, y, of_moth)
      end
    end
  end
  for _, other in ipairs(others) do
    local thing = cave[other[2]][other[1]]
    if is_monster(thing) then -- it may have exploded already
      explode(other[1], other[2])
      if thing.scorched then cave[other[2]][other[1]].of_moth = true end
    end
  end
end

local function put_out_fire()
  for _, at in ipairs(find("+")) do
    local fire = cave[at[2]][at[1]]
    if state.steps - fire.since >= 3 then put(at[1], at[2], fire.of_moth and "*" or ".") end
  end
end

local function collect()
  state.gems = state.gems + 1
  state.score = state.score + (state.gems > 12 and 20 or 10)
  if state.gems == 12 then
    local exit = find("c")[1]
    put(exit[1], exit[2], "E")
  end
end

local function walk(c, r)
  move(player[1], player[2], c, r)
  player = { c, r }
end

local function move_player()
  local leaned = leaning
  leaning = nil
  if not player then return end
  local dir, count = nil, 0
  for i, button in ipairs(BUTTONS) do
    if input.down(button) then dir, count = i, count + 1 end
  end
  if count ~= 1 then return end
  local c, r = player[1] + DX[dir], player[2] + DY[dir]
  local target, in_place = cave[r][c], input.down("a")

  if target.kind == "." or target.kind == ":" or target.kind == "*" then
    if target.kind == "*" then collect() end
    if in_place then put(c, r, ".") else walk(c, r) end
  elseif in_place then
    return
  elseif target.kind == "E" then
    walk(c, r)
    state.won = true
    state.score = state.score + state.time
  elseif target.kind == "o" and not target.falling and DY[dir] == 0 and cave[r][c + DX[dir]].kind == "." then
    if leaned == dir then
      move(c, r, c + DX[dir], r)
      walk(c, r)
    else
      leaning = dir
    end
  end
end

local function move_stone(stone, c, r)
  local below = cave[r + 1][c]
  if below.kind == "." then
    stone.falling = true
    move(c, r, c, r + 1)
    return
  end
  if stone.falling and (below.kind == "P" or is_monster(below)) then
    explode(c, r + 1)
    return
  end
  if below.kind == "%" or (is_stone(below) and not below.falling) then
    for side = -1, 1, 2 do
      if cave[r][c + side].kind == "." and cave[r + 1][c + side].kind == "." then
        stone.falling = true
        move(c, r, c + side, r)
        return
      end
    end
  end
  stone.falling = false
end

local function move_monster(monster, c, r)
  local near = {}
  for dir = 1, 4 do
    near[dir] = cave[r + DY[dir]][c + DX[dir]].kind
    if near[dir] == "P" or near[dir] == "s" then
      explode(c, r)
      return
    end
  end
  local hand = monster.kind == "f" and 3 or 1 -- a quarter turn to the left or to the right
  local first = (monster.dir - 1 + hand) % 4 + 1
  if near[first] == "." then
    monster.dir = first
  elseif near[monster.dir] ~= "." then
    monster.dir = (monster.dir - 1 - hand) % 4 + 1
    return
  end
  move(c, r, c + DX[monster.dir], r + DY[monster.dir])
end

local function move_things()
  for r = 0, ROWS - 1 do
    for c = 0, COLS - 1 do
      local thing = cave[r][c]
      if thing.acted ~= state.steps then
        if is_stone(thing) then
          thing.acted = state.steps
          move_stone(thing, c, r)
        elseif is_monster(thing) then
          thing.acted = state.steps
          move_monster(thing, c, r)
        end
      end
    end
  end
end

local function room(at)
  for dir = 1, 4 do
    local c, r = at[1] + DX[dir], at[2] + DY[dir]
    if cave[r][c].kind == "." or cave[r][c].kind == ":" then return { c, r } end
  end
  return nil
end

local function grow_slime()
  local slime = find("s")
  if #slime == 0 then return end
  local can_grow = false
  for _, at in ipairs(slime) do can_grow = can_grow or room(at) ~= nil end
  if not can_grow then
    for _, at in ipairs(slime) do put(at[1], at[2], "*") end
    return
  end
  if state.steps % 4 ~= 0 then return end
  local turn = state.steps // 4 % #slime
  while not room(slime[turn + 1]) do turn = (turn + 1) % #slime end
  local fresh = room(slime[turn + 1])
  put(fresh[1], fresh[2], "s")
  if #slime + 1 >= 30 then
    for _, at in ipairs(find("s")) do put(at[1], at[2], "o") end
  end
end

local function limit(value, low, high)
  return math.max(low, math.min(high, value))
end

local function move_view()
  if not player then return end
  local c = limit(state.view[1], player[1] - 10, player[1] - 5)
  local r = limit(state.view[2], player[2] - 5, player[2] - 2)
  state.view = { limit(c, 0, COLS - VIEW_COLS), limit(r, 0, ROWS - VIEW_ROWS) }
end

local function step_game()
  state.steps = state.steps + 1
  put_out_fire()
  move_player()
  if not state.won then
    move_things()
    grow_slime()
    if player then
      state.time = state.time - 1
      if state.time == 0 then explode(player[1], player[2]) end
    end
    if state.lives == 0 then
      state.over = true
    elseif lost_at and state.steps == lost_at + 5 then
      new_try()
    end
  end
  move_view()
end

local squares = {} -- what the view shows, one entity per square
for r = 0, VIEW_ROWS - 1 do
  squares[r] = {}
  for c = 0, VIEW_COLS - 1 do
    squares[r][c] = create("square_" .. c .. "_" .. r, { x = c * SIZE, y = TOP + r * SIZE, w = SIZE, h = SIZE })
  end
end

local function show()
  state.player = player and (player[1] .. "," .. player[2]) or ""
  local rows = {}
  for r = 0, ROWS - 1 do
    local letters = {}
    for c = 0, COLS - 1 do letters[c + 1] = cave[r][c].kind end
    rows[r + 1] = table.concat(letters)
  end
  state.cave = rows
  for r = 0, VIEW_ROWS - 1 do
    for c = 0, VIEW_COLS - 1 do
      local square = squares[r][c]
      local look = LOOKS[cave[state.view[2] + r][state.view[1] + c].kind]
      square.visible = look ~= nil
      if look then
        square.w, square.h, square.color = look[1], look[2], look[3]
        square.x = c * SIZE + (SIZE - look[1]) / 2
        square.y = TOP + r * SIZE + (SIZE - look[2]) / 2
      end
    end
  end
  entities.status.text = "GEMS " .. state.gems .. "/12  TIME " .. state.time
    .. "  SCORE " .. state.score .. "  LIVES " .. state.lives
end

new_game()
show()

function update()
  if state.over or state.won then
    if not input.pressed("b") then return end
    new_game()
  else
    state.ticks = state.ticks + 1
    if state.ticks % 8 ~= 0 then return end
    step_game()
  end
  show()
end
