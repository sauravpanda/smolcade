local MAP = {
  "################################################################",
  "#...............................................#......o.....#.#",
  "#.......oC...........o..F..........oo........K..#......#..F..#.#",
  "#......###...o............................o.###.#......#o...o#.#",
  "#..........................o....................#....C.#..o..#.#",
  "#.S.oo....W......C.......P....N..==..==.........D.P..C.#.K.W.DX#",
  "#############^^#####^^^#####=###^^^^^^^^########################",
  "################################################################",
}
local COLS, ROWS, SEEN = 64, 8, 16
local COLORS = {
  rock = "#5c677d", spikes = "#e63946", floor = "#a98467", door = "#9d4edd", exit = "#80ed99", nest = "#6a994e",
  checkpoint = "#48bfe3", active = "#ffffff", gem = "#00f5d4", key = "#ffd60a", crate = "#bc6c25",
  walker = "#ff5d8f", flyer = "#f8961e", stone = "#ced4da", player = "#ffff66",
}

local function letter(col, row)
  return MAP[row + 1]:sub(col + 1, col + 1)
end

-- all squares with a letter, column by column
local function find(what)
  local list = {}
  for col = 0, COLS - 1 do
    for row = 0, ROWS - 1 do
      if letter(col, row) == what then list[#list + 1] = { col = col, row = row } end
    end
  end
  return list
end

local START, NEST, CHECKPOINTS = find("S")[1], find("N")[1], find("P")

local function at(list, col, row)
  for i, o in ipairs(list) do
    if o.col == col and o.row == row then return o, i end
  end
  return nil
end

-- takes everything in a square out of a list, returns the rest and how many went
local function without(list, col, row)
  local rest = {}
  for _, o in ipairs(list) do
    if o.col ~= col or o.row ~= row then rest[#rest + 1] = o end
  end
  return rest, #list - #rest
end

local function put_back()
  local from = state.checkpoint > 0 and CHECKPOINTS[state.checkpoint] or START
  state.column, state.row, state.speed = from.col, from.row, 0
  state.crate_list = find("C")
  state.walker_list = find("W")
  state.flyer_list = find("F")
  for _, w in ipairs(state.walker_list) do w.dir = -1 end
  for _, f in ipairs(state.flyer_list) do f.dir = -1 f.home = f.col end
  state.floor_list = find("=")
  for _, f in ipairs(state.floor_list) do f.began = 0 f.gone = false end
  state.stone_list = {}
  state.dropped_list = {}
end

local function new_game()
  state.ticks, state.steps, state.lives, state.score = 0, 0, 3, 0
  state.gems, state.keys, state.view, state.checkpoint = 0, 0, 0, 0
  state.over, state.won, state.hurt, state.a_before = false, false, false, false
  state.gem_list, state.key_list, state.door_list = find("o"), find("K"), find("D")
  put_back()
end

local function solid(col, row)
  if letter(col, row) == "#" or at(state.door_list, col, row) or at(state.crate_list, col, row) then return true end
  local floor = at(state.floor_list, col, row)
  return floor ~= nil and not floor.gone
end

local function in_view(col)
  return col >= state.view and col < state.view + SEEN
end

local function creature_at(col, row)
  return at(state.walker_list, col, row) ~= nil or at(state.flyer_list, col, row) ~= nil
end

local function destroy_at(col, row)
  local walkers, flyers
  state.walker_list, walkers = without(state.walker_list, col, row)
  state.flyer_list, flyers = without(state.flyer_list, col, row)
  return walkers + flyers
end

local function player_at(o)
  return o.col == state.column and o.row == state.row
end

local function take(col, row)
  local gems, dropped, keys
  state.gem_list, gems = without(state.gem_list, col, row)
  state.dropped_list, dropped = without(state.dropped_list, col, row)
  for _ = 1, gems + dropped do
    state.score = state.score + 10
    state.gems = state.gems + 1
    if state.gems % 8 == 0 then state.lives = state.lives + 1 end
  end
  state.key_list, keys = without(state.key_list, col, row)
  state.keys = state.keys + keys
  local _, checkpoint = at(CHECKPOINTS, col, row)
  if checkpoint then state.checkpoint = checkpoint end
end

-- the player comes to a square; returns true if a longer move may go on
local function come(col, row, from_above)
  state.column, state.row = col, row
  local stones
  state.stone_list, stones = without(state.stone_list, col, row)
  local creatures = creature_at(col, row)
  if stones > 0 or letter(col, row) == "^" or (creatures and not from_above) then
    state.hurt = true
    return false
  end
  take(col, row)
  if not creatures then return true end
  for _ = 1, destroy_at(col, row) do
    state.score = state.score + 20
    table.insert(state.dropped_list, { col = col, row = row, since = state.steps })
  end
  state.speed = -3
  return false
end

local function timers()
  local kept = {}
  for _, d in ipairs(state.dropped_list) do
    if state.steps < d.since + 15 then kept[#kept + 1] = d end
  end
  state.dropped_list = kept
  for _, f in ipairs(state.floor_list) do
    if f.began > 0 then
      if state.steps == f.began + 4 then f.gone = true end
      local busy = player_at(f) or at(state.crate_list, f.col, f.row) or creature_at(f.col, f.row)
      if state.steps >= f.began + 19 and not busy then
        f.gone = false
        f.began = 0
      end
    end
  end
end

local function sideways()
  local dir = (input.down("right") and 1 or 0) - (input.down("left") and 1 or 0)
  if dir == 0 then return end
  local col, row = state.column + dir, state.row
  local crate = at(state.crate_list, col, row)
  local _, door = at(state.door_list, col, row)
  if door and state.keys > 0 then
    state.keys = state.keys - 1
    table.remove(state.door_list, door)
  elseif crate and solid(state.column, row + 1) and not solid(col + dir, row) and not creature_at(col + dir, row) then
    crate.col = crate.col + dir
  end
  if not solid(col, row) then come(col, row, false) end
end

local function up_and_down()
  local held = input.down("a")
  local fresh = held and not state.a_before
  state.a_before = held
  if state.hurt then return end
  if state.speed >= 0 and solid(state.column, state.row + 1) then
    state.speed = fresh and -2 or 0
  else
    state.speed = math.min(2, state.speed + 1)
  end
  local dir = state.speed < 0 and -1 or 1
  for _ = 1, math.abs(state.speed) do
    if solid(state.column, state.row + dir) then
      state.speed = 0
      break
    end
    if not come(state.column, state.row + dir, dir == 1) then break end
  end
  if state.hurt then return end
  local floor = at(state.floor_list, state.column, state.row + 1)
  if floor and floor.began == 0 then floor.began = state.steps end
end

local function crates_fall()
  local order = {}
  for row = ROWS - 1, 0, -1 do
    for _, c in ipairs(state.crate_list) do
      if c.row == row then order[#order + 1] = c end
    end
  end
  for _, c in ipairs(order) do
    if not solid(c.col, c.row + 1) then
      c.row = c.row + 1
      if player_at(c) then state.hurt = true end
      state.score = state.score + 50 * destroy_at(c.col, c.row)
    end
  end
end

local function stones_fall()
  local kept = {}
  for _, s in ipairs(state.stone_list) do
    local gone = false
    for _ = 1, 2 do
      s.row = s.row + 1
      if solid(s.col, s.row) then gone = true break end
      if player_at(s) then
        state.hurt = true
        gone = true
        break
      end
    end
    if not gone then kept[#kept + 1] = s end
  end
  state.stone_list = kept
end

local function walk(w)
  if not solid(w.col, w.row + 1) then
    w.row = w.row + 1
  elseif state.steps % 2 == 0 then
    local col = w.col + w.dir
    if solid(col, w.row) or not solid(col, w.row + 1) then w.dir = -w.dir else w.col = col end
  end
  if player_at(w) then state.hurt = true end
end

local function fly(f)
  local col = f.col + f.dir
  if solid(col, f.row) or math.abs(col - f.home) > 4 then f.dir = -f.dir else f.col = col end
  if player_at(f) then state.hurt = true end
  local near = state.row > f.row and math.abs(state.column - f.col) <= 3
  if state.steps % 8 == 0 and near and not solid(f.col, f.row + 1) then
    local stone = { col = f.col, row = f.row + 1 }
    if player_at(stone) then state.hurt = true else table.insert(state.stone_list, stone) end
  end
end

local function nest()
  if state.steps % 20 ~= 0 or not in_view(NEST.col) then return end
  local count = 0
  for _, w in ipairs(state.walker_list) do
    if w.from_nest then count = count + 1 end
  end
  if count >= 2 then return end
  table.insert(state.walker_list, { col = NEST.col, row = NEST.row, dir = -1, from_nest = true })
  if player_at(NEST) then state.hurt = true end
end

local function step_game()
  state.steps = state.steps + 1
  state.hurt = false
  timers()
  sideways()
  up_and_down()
  crates_fall()
  stones_fall()
  for _, w in ipairs(state.walker_list) do if in_view(w.col) then walk(w) end end
  for _, f in ipairs(state.flyer_list) do if in_view(f.col) then fly(f) end end
  nest()
  if state.hurt then
    state.lives = state.lives - 1
    if state.lives == 0 then state.over = true else put_back() end
  elseif letter(state.column, state.row) == "X" and state.gems >= 10 then
    state.won = true
    state.score = state.score + 50 * state.lives
  end
  local view = math.max(state.column - 9, math.min(state.column - 6, state.view))
  state.view = math.max(0, math.min(COLS - SEEN, view))
end

local function text(list)
  local parts = {}
  for i, o in ipairs(list) do parts[i] = o.col .. "," .. o.row end
  return table.concat(parts, " ")
end

-- one rectangle stands for each square of the view
local function paint(list, name, w, h)
  for _, o in ipairs(list) do
    if in_view(o.col) then
      local cell = entities["cell_" .. o.row .. "_" .. (o.col - state.view)]
      cell.visible = true
      cell.color = COLORS[name]
      cell.w, cell.h = w, h
      cell.x = (o.col - state.view) * 20 + (20 - w) // 2
      cell.y = 20 + o.row * 20 + (20 - h) // 2
    end
  end
end

local function show()
  local whole, gone = {}, {}
  for _, f in ipairs(state.floor_list) do table.insert(f.gone and gone or whole, f) end
  table.sort(gone, function(a, b) return a.began < b.began end)
  state.doors = #state.door_list
  state.crates, state.walkers, state.flyers = text(state.crate_list), text(state.walker_list), text(state.flyer_list)
  state.stones, state.dropped, state.gone = text(state.stone_list), text(state.dropped_list), text(gone)

  for row = 0, ROWS - 1 do
    for col = 0, SEEN - 1 do entities["cell_" .. row .. "_" .. col].visible = false end
  end
  paint(find("#"), "rock", 20, 20)
  paint(find("^"), "spikes", 18, 8)
  paint(whole, "floor", 20, 14)
  paint(state.door_list, "door", 14, 20)
  paint(find("X"), "exit", 14, 20)
  paint({ NEST }, "nest", 18, 12)
  paint(CHECKPOINTS, "checkpoint", 8, 18)
  if state.checkpoint > 0 then paint({ CHECKPOINTS[state.checkpoint] }, "active", 8, 18) end
  paint(state.gem_list, "gem", 8, 8)
  paint(state.dropped_list, "gem", 8, 8)
  paint(state.key_list, "key", 12, 8)
  paint(state.crate_list, "crate", 18, 18)
  paint(state.walker_list, "walker", 14, 12)
  paint(state.flyer_list, "flyer", 16, 8)
  paint(state.stone_list, "stone", 10, 10)
  paint({ { col = state.column, row = state.row } }, "player", 12, 16)
  entities.text_lives.text = "LIVES " .. state.lives
  entities.text_score.text = "SCORE " .. state.score
  entities.text_gems.text = "GEMS " .. state.gems
  entities.text_keys.text = "KEYS " .. state.keys
end

for row = 0, ROWS - 1 do
  for col = 0, SEEN - 1 do
    create("cell_" .. row .. "_" .. col, { x = col * 20, y = 20 + row * 20, w = 20, h = 20, visible = false })
  end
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
