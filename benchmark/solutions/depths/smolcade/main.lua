local MAPS = {
  {
    "########################",
    "#......#.......#.......#",
    "#......#.......#.......#",
    "#..............#.......#",
    "#......#.......#.......#",
    "###.####.......##D######",
    "#......###.#####.......#",
    "#......#.......#.......#",
    "#..............D.......#",
    "#......#.......#......S#",
    "#......#.......#.......#",
    "###.####...N...#.......#",
    "#E.............#.......#",
    "########################",
  },
  {
    "########################",
    "#......#.......#.......#",
    "#......#.......#.......#",
    "#......D...............#",
    "#......#.......#.......#",
    "########.......####.####",
    "#......##.######.......#",
    "#......#.......#.......#",
    "#..............#.......#",
    "#......#..N....D......S#",
    "#......#.......#.......#",
    "#..............#.......#",
    "#......#.......#.......#",
    "########################",
  },
}
local MONSTERS = { "r5,8 s9,3 o11,2 s9,12 r12,9 r19,7", "r18,10 s17,2 r11,3 o4,8 s2,11 o4,2" }
local ITEMS = { "p2,1 k5,2 i3,7 f12,7 p20,11 w21,2", "k21,1 p13,1 f9,7 i13,11 g1,1 p2,4" }
local NESTS = { { 11, 11 }, { 10, 9 } }
local HEALTH = { r = 3, s = 4, o = 8 }
local COLS, ROWS = 24, 14
local SQUARE_COLORS = { ["#"] = "#5c677d", ["."] = "#263238", D = "#9c6644", S = "#e0e0e0", E = "#2a9d8f", N = "#4a2c40" }
local ITEM_COLORS = { p = "#ff70a6", f = "#ff9f1c", i = "#90e0ef", k = "#ffd60a", w = "#adb5bd", g = "#00f5d4" }
local MONSTER_COLORS = { r = "#bc8a5f", s = "#70e000", o = "#d00000" }
local MOVES = { up = { 0, -1 }, down = { 0, 1 }, left = { -1, 0 }, right = { 1, 0 } }

local function here()
  return state.floors[state.floor]
end

local function square_at(col, row)
  return here().map[row + 1]:sub(col + 1, col + 1)
end

local function set_letter(lines, col, row, letter)
  local line = lines[row + 1]
  lines[row + 1] = line:sub(1, col) .. letter .. line:sub(col + 2)
end

local function at(list, col, row)
  for i, thing in ipairs(list) do
    if thing.col == col and thing.row == row then return thing, i end
  end
  return nil
end

local function is_player(col, row)
  return state.player[1] == col and state.player[2] == row
end

local function look()
  local col, row = state.player[1], state.player[2]
  for r = math.max(0, row - 2), math.min(ROWS - 1, row + 2) do
    for c = math.max(0, col - 3), math.min(COLS - 1, col + 3) do
      set_letter(here().seen, c, r, "x")
    end
  end
end

local function parse(text)
  local list = {}
  for kind, col, row in text:gmatch("(%a)(%d+),(%d+)") do
    list[#list + 1] = { kind = kind, col = math.tointeger(tonumber(col)), row = math.tointeger(tonumber(row)) }
  end
  return list
end

local function new_monster(kind, col, row)
  return { kind = kind, col = col, row = row, health = HEALTH[kind], direction = 1, awake = false }
end

local function new_game()
  state.floors = {}
  for f = 1, 2 do
    local floor = { map = {}, seen = {}, monsters = {}, items = parse(ITEMS[f]) }
    for r = 1, ROWS do
      floor.map[r] = MAPS[f][r]
      floor.seen[r] = ("."):rep(COLS)
    end
    for i, m in ipairs(parse(MONSTERS[f])) do
      floor.monsters[i] = new_monster(m.kind, m.col, m.row)
    end
    state.floors[f] = floor
  end
  state.turns = 0
  state.floor = 1
  state.player = { 1, 12 }
  state.health = 20
  state.strength = 2
  state.poison = 0
  state.ice = 0
  state.keys = 0
  state.bag = ""
  state.gem = false
  state.destroyed = 0
  state.over = false
  state.won = false
  look()
end

local function hurt_player(amount)
  state.health = math.max(0, state.health - amount)
  if state.health == 0 then state.over = true end
end

local function hurt_monster(monster, amount)
  monster.health = monster.health - amount
  monster.awake = true
  if monster.health > 0 then return end
  local monsters, items = here().monsters, here().items
  local _, index = at(monsters, monster.col, monster.row)
  table.remove(monsters, index)
  state.destroyed = state.destroyed + 1
  if monster.kind == "o" then
    items[#items + 1] = { kind = "k", col = monster.col, row = monster.row }
  elseif state.destroyed % 3 == 0 and #items < 8 then
    items[#items + 1] = { kind = "p", col = monster.col, row = monster.row }
  end
end

local function use_item()
  local kind = state.bag:sub(1, 1)
  state.bag = state.bag:sub(2)
  if kind == "p" then
    state.health = math.min(20, state.health + 8)
    state.poison = 0
  elseif kind == "i" then
    state.ice = 4
  else
    local near = {}
    for _, m in ipairs(here().monsters) do
      if math.abs(m.col - state.player[1]) <= 2 and math.abs(m.row - state.player[2]) <= 2 then near[#near + 1] = m end
    end
    for _, m in ipairs(near) do hurt_monster(m, 3) end
  end
end

local function pick_up(col, row)
  local item, index = at(here().items, col, row)
  if not item then return end
  if item.kind == "k" then
    state.keys = state.keys + 1
  elseif item.kind == "w" then
    state.strength = state.strength + 1
  elseif item.kind == "g" then
    state.gem = true
    for _, floor in ipairs(state.floors) do
      for _, m in ipairs(floor.monsters) do m.awake = true end
    end
  else
    if #state.bag >= 3 then return end
    state.bag = state.bag .. item.kind
  end
  table.remove(here().items, index)
end

-- Returns false if nothing happens
local function go(button)
  local col, row = state.player[1] + MOVES[button][1], state.player[2] + MOVES[button][2]
  local square = square_at(col, row)
  if square == "#" then return false end
  if square == "D" then
    if state.keys == 0 then return false end
    state.keys = state.keys - 1
    set_letter(here().map, col, row, ".")
    return true
  end
  local monster = at(here().monsters, col, row)
  if monster then
    hurt_monster(monster, state.strength)
    return true
  end
  state.player = { col, row }
  pick_up(col, row)
  if square == "E" and state.gem then state.won = true end
  if square == "S" then state.floor = 3 - state.floor end -- the same square on both floors
  return true
end

local function move_monster(monster, dcol, drow)
  if dcol == 0 and drow == 0 then return false end
  local col, row = monster.col + dcol, monster.row + drow
  local square = square_at(col, row)
  if square ~= "." and square ~= "N" then return false end
  if at(here().monsters, col, row) or at(here().items, col, row) or is_player(col, row) then return false end
  monster.col, monster.row = col, row
  return true
end

local function sign(n)
  return n > 0 and 1 or n < 0 and -1 or 0
end

local function act(monster)
  local dcol, drow = state.player[1] - monster.col, state.player[2] - monster.row
  local distance = math.abs(dcol) + math.abs(drow)
  if monster.kind == "o" then
    if distance <= 4 then monster.awake = true end
    if not monster.awake or state.turns % 2 == 1 then return end
  end
  if distance == 1 then
    hurt_player(monster.kind == "o" and 3 or 1)
    if monster.kind == "s" and not state.over then state.poison = 4 end
  elseif monster.kind == "s" then
    if not move_monster(monster, monster.direction, 0) then monster.direction = -monster.direction end
  elseif monster.kind == "o" or distance <= 6 then
    if math.abs(dcol) >= math.abs(drow) then
      if not move_monster(monster, sign(dcol), 0) then move_monster(monster, 0, sign(drow)) end
    else
      if not move_monster(monster, 0, sign(drow)) then move_monster(monster, sign(dcol), 0) end
    end
  end
end

local function nest()
  local monsters = here().monsters
  if state.turns % 12 ~= 0 or #monsters >= 8 then return end
  local col, row = NESTS[state.floor][1], NESTS[state.floor][2]
  if at(monsters, col, row) or at(here().items, col, row) or is_player(col, row) then return end
  monsters[#monsters + 1] = new_monster("r", col, row)
end

local function turn(button)
  local floor = state.floor
  if button == "b" then
    if state.bag == "" then return end
    use_item()
  elseif button ~= "a" then
    if not go(button) then return end
  end
  state.turns = state.turns + 1
  if state.won then return end

  if state.poison > 0 then
    state.poison = state.poison - 1
    hurt_player(1)
  elseif state.turns % 10 == 0 then
    state.health = math.min(20, state.health + 1)
  end
  if state.over then return end

  if state.floor == floor then
    if state.ice > 0 then
      state.ice = state.ice - 1
    else
      for _, monster in ipairs(here().monsters) do
        act(monster)
        if state.over then return end
      end
      nest()
    end
  end
  look()
end

local function show()
  local floor = here()
  local texts = {}
  for i, m in ipairs(floor.monsters) do
    local letter = m.kind == "o" and not m.awake and "z" or m.kind
    texts[i] = letter .. m.col .. "," .. m.row .. ":" .. m.health
  end
  state.monsters = table.concat(texts, " ")
  texts = {}
  for i, item in ipairs(floor.items) do texts[i] = item.kind .. item.col .. "," .. item.row end
  state.items = table.concat(texts, " ")
  texts = {}
  for row = 0, ROWS - 1 do
    for col = 0, COLS - 1 do
      if square_at(col, row) == "D" then texts[#texts + 1] = col .. "," .. row end
    end
  end
  state.doors = table.concat(texts, " ")
  state.seen = floor.seen

  local left = math.max(0, math.min(9, state.player[1] - 7))
  local top = math.max(0, math.min(5, state.player[2] - 4))
  state.view = { left, top }
  for r = 0, 8 do
    for c = 0, 14 do
      local col, row = left + c, top + r
      local square, thing = entities["a_square_" .. r .. "_" .. c], entities["b_thing_" .. r .. "_" .. c]
      local seen = floor.seen[row + 1]:sub(col + 1, col + 1) == "x"
      local item, monster = at(floor.items, col, row), at(floor.monsters, col, row)
      square.visible = seen
      square.color = SQUARE_COLORS[square_at(col, row)]
      thing.visible = seen and (is_player(col, row) or item ~= nil or monster ~= nil)
      if is_player(col, row) then
        thing.color = "#ffffff"
      elseif monster then
        thing.color = MONSTER_COLORS[monster.kind]
      elseif item then
        thing.color = ITEM_COLORS[item.kind]
      end
    end
  end
  entities.text_floor.text = "FLOOR " .. state.floor
  entities.text_health.text = "HEALTH " .. state.health
  entities.text_keys.text = "KEYS " .. state.keys
  entities.text_bag.text = "BAG " .. state.bag
end

new_game()
show()

function update()
  for _, button in ipairs({ "up", "down", "left", "right", "a", "b" }) do
    if input.pressed(button) then
      if not state.over and not state.won then
        turn(button)
      elseif button == "a" then
        new_game()
      end
    end
  end
  show()
end
