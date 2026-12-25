local GOAL = 300
local PIECES = {
  { length = 8, gaps = {}, things = "o2,0 o3,0 o4,0 o5,0" },
  { length = 11, gaps = { 4, 5, 6 }, things = "o4,3 o5,3 o6,3" },
  { length = 11, gaps = {}, things = "c4,0 c8,0 o8,1" },
  { length = 10, gaps = {}, things = "b4,1 o4,0 b5,1 o5,0" },
  { length = 12, gaps = {}, things = "c5,0 c5,1 o5,2 o6,2" },
  { length = 13, gaps = {}, things = "m3,0 o6,4 o7,5 o8,4 o9,0" },
  { length = 13, gaps = { 5, 6, 7, 8 }, things = "s6,4 o10,0" },
  { length = 14, gaps = {}, things = "f9,1 o4,1 f13,0 o11,3" },
}
local COLORS = { c = "#b5651d", b = "#ff4d4d", f = "#c77dff", o = "#ffd166", m = "#f72585", s = "#4cc9f0" }

-- The lists are in the order of the track. Each thing knows the name of its entity.
-- state.thing_list: { name, kind, col, height }, state.ground: { name, col }, state.gap_list: columns

local function screen_x(col)
  return 16 * (col - state.distance + 3)
end

local function add_ground(col)
  local name = "ground" .. col
  create(name, { x = screen_x(col), y = 148, w = 16, h = 16, color = "#5c946e" })
  table.insert(state.ground, { name = name, col = col })
end

local function add_thing(kind, col, height)
  state.made = state.made + 1
  local name = "thing" .. state.made
  create(name, { x = screen_x(col) + 1, y = 133 - 16 * height, w = 14, h = 14, color = COLORS[kind] })
  table.insert(state.thing_list, { name = name, kind = kind, col = col, height = height })
end

local function remove_thing(thing)
  remove(entities[thing.name])
  for i, other in ipairs(state.thing_list) do
    if other == thing then
      table.remove(state.thing_list, i)
      return
    end
  end
end

-- The things for which `test` is true, as a list of its own, so that things can be removed meanwhile
local function select_things(test)
  local list = {}
  for _, thing in ipairs(state.thing_list) do
    if test(thing) then list[#list + 1] = thing end
  end
  return list
end

local function has(list, value)
  for _, v in ipairs(list) do
    if v == value then return true end
  end
  return false
end

local function add_pieces()
  while state.next_piece <= state.distance + 16 do
    state.number = (state.number * 13 + 7) % 64
    local piece = PIECES[state.number // 8 + 1]
    for col = 0, piece.length - 1 do
      if has(piece.gaps, col) then
        table.insert(state.gap_list, state.next_piece + col)
      else
        add_ground(state.next_piece + col)
      end
    end
    for kind, col, height in piece.things:gmatch("(%a)(%d+),(%d+)") do
      add_thing(kind, state.next_piece + math.tointeger(tonumber(col)), math.tointeger(tonumber(height)))
    end
    state.next_piece = state.next_piece + piece.length
  end
end

local function new_game()
  for name, e in pairs(entities) do
    if name:find("^ground") or name:find("^thing") then remove(e) end
  end
  state.ticks = 0
  state.steps = 0
  state.distance = 0
  state.height = 0
  state.rise = 0
  state.ducking = false
  state.lives = 3
  state.coins = 0
  state.streak = 0
  state.score = 0
  state.magnet = 0
  state.shield = false
  state.safe = 0
  state.over = false
  state.won = false
  state.up_was_held = false
  state.second_jump = true
  state.made = 0
  state.thing_list = {}
  state.ground = {}
  state.gap_list = {}
  state.number = 55
  state.next_piece = 10
  for col = -3, 9 do add_ground(col) end
  add_pieces()
end

local function stands()
  if state.rise > 0 then return false end
  if state.height == 0 and not has(state.gap_list, state.distance) then return true end
  for _, t in ipairs(state.thing_list) do
    if t.kind == "c" and t.col == state.distance and t.height == state.height - 1 then return true end
  end
  return false
end

local function in_runner(thing)
  local above = thing.height - state.height
  return thing.col == state.distance and (above == 0 or above == 1 and not state.ducking)
end

local function lose_life()
  state.lives = math.max(0, state.lives - 1)
  state.streak = 0
end

local function take_hit()
  if state.safe > 0 then return end
  if state.shield then
    state.shield = false
  else
    lose_life()
  end
  state.safe = 6
end

local function collect(coin)
  remove_thing(coin)
  state.coins = state.coins + 1
  state.streak = state.streak + 1
  state.score = state.score + (state.streak <= 5 and 1 or state.streak <= 10 and 2 or 3)
  if state.coins % 15 == 0 and state.lives > 0 and state.lives < 3 then state.lives = state.lives + 1 end
end

-- Returns true if the runner bounces off the thing.
local function meet(thing, moving_down)
  local kind = thing.kind
  if kind == "o" then
    collect(thing)
  elseif kind == "m" then
    remove_thing(thing)
    state.magnet = 12
  elseif kind == "s" then
    remove_thing(thing)
    state.shield = true
  elseif kind == "c" then
    remove_thing(thing)
    if state.ducking then
      state.score = state.score + 5
    else
      take_hit()
    end
  elseif kind == "b" then
    take_hit()
  elseif moving_down then
    remove_thing(thing)
    state.score = state.score + 10
    return true
  else
    if state.safe == 0 then remove_thing(thing) end
    take_hit()
  end
  return false
end

local function meet_all(moving_down)
  local bounce = false
  for _, thing in ipairs(select_things(in_runner)) do
    if meet(thing, moving_down) then bounce = true end
  end
  return bounce
end

local function buttons()
  local up = input.down("up")
  local pressed = up and not state.up_was_held
  state.up_was_held = up
  state.ducking = input.down("down")
  if state.ducking then
    if not stands() then state.rise = -2 end
  elseif pressed then
    if stands() then
      state.rise = 2
    elseif state.second_jump then
      state.rise = 2
      state.second_jump = false
    end
  end
end

local function run()
  local columns = 1
  if state.distance >= 180 or state.distance >= 80 and state.steps % 2 == 0 then columns = 2 end
  for _ = 1, columns do
    state.distance = state.distance + 1
    meet_all(false)
  end
end

local function change_height()
  for _ = 1, state.rise do
    if state.height == 6 then break end
    state.height = state.height + 1
    meet_all(false)
  end
  for _ = 1, -state.rise do
    if stands() then break end
    state.height = state.height - 1
    if state.height < 0 then
      lose_life()
      state.height = 4
      state.rise = 0
      state.safe = 6
      state.second_jump = true
      return
    end
    if meet_all(true) then
      state.rise = 2
      state.second_jump = true
      return
    end
  end
  if stands() then
    state.rise = 0
    state.second_jump = true
  else
    state.rise = math.max(-2, state.rise - 1)
  end
end

local function move_birds()
  if state.steps % 2 == 1 then return end
  for _, bird in ipairs(select_things(function(t) return t.kind == "f" end)) do
    bird.col = bird.col - 1
    if in_runner(bird) then meet(bird, false) end
  end
end

local function pull_coins()
  if state.magnet == 0 then return end
  local near = select_things(function(t)
    return t.kind == "o" and t.col >= state.distance and t.col <= state.distance + 3
  end)
  for _, coin in ipairs(near) do collect(coin) end
  state.magnet = state.magnet - 1
end

local function remove_passed()
  local first = state.distance - 3
  for _, thing in ipairs(select_things(function(t) return t.col < first end)) do
    if thing.kind == "o" then state.streak = 0 end
    remove_thing(thing)
  end
  while #state.gap_list > 0 and state.gap_list[1] < first do table.remove(state.gap_list, 1) end
  while #state.ground > 0 and state.ground[1].col < first do
    remove(entities[state.ground[1].name])
    table.remove(state.ground, 1)
  end
end

local function step_game()
  state.steps = state.steps + 1
  buttons()
  run()
  change_height()
  move_birds()
  pull_coins()
  if state.safe > 0 then state.safe = state.safe - 1 end
  remove_passed()
  add_pieces()
  if state.lives == 0 then
    state.over = true
  elseif state.distance >= GOAL then
    state.won = true
    state.score = state.score + 50 * state.lives
  end
end

local function show()
  local texts = {}
  for i, t in ipairs(state.thing_list) do
    texts[i] = t.kind .. t.col .. "," .. t.height
    entities[t.name].x = screen_x(t.col) + 1
  end
  state.things = table.concat(texts, " ")
  state.gaps = table.concat(state.gap_list, " ")
  for _, g in ipairs(state.ground) do entities[g.name].x = screen_x(g.col) end

  local runner = entities.runner
  runner.h = state.ducking and 14 or 30
  runner.y = 147 - 16 * state.height - runner.h
  entities.score.text = "SCORE " .. state.score
  entities.lives.text = "LIVES " .. state.lives
end

new_game()
show()

function update()
  if state.over or state.won then
    if input.pressed("a") then new_game() end
  else
    state.ticks = state.ticks + 1
    if state.ticks % 6 == 0 then step_game() end
  end
  show()
end
