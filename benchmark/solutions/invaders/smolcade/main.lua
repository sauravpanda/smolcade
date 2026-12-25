local COLS, ROWS = 20, 12
local SHIELD_COLS = { 3, 7, 12, 16 }
local POINTS = { 30, 20, 10 }

local function new_wave(wave)
  state.wave = wave
  state.position = { 1, wave == 1 and 0 or 2 }
  state.direction = 1
  state.invaders = { "xxxxx", "xxxxx", "xxxxx" }
  state.shot_list = {}
  state.bomb_list = {}
end

local function new_game()
  state.ticks = 0
  state.steps = 0
  state.score = 0
  state.lives = 3
  state.ship = 9
  state.shields = { 3, 3, 3, 3 }
  state.last_fired = -10
  state.over = false
  state.won = false
  new_wave(1)
end

local function alive(line, place)
  return state.invaders[line + 1]:sub(place + 1, place + 1) == "x"
end

local function count()
  local n = 0
  for line = 0, 2 do
    for place = 0, 4 do
      if alive(line, place) then n = n + 1 end
    end
  end
  return n
end

local function destroy(line, place)
  local text = state.invaders[line + 1]
  state.invaders[line + 1] = text:sub(1, place) .. "." .. text:sub(place + 2)
  state.score = state.score + POINTS[line + 1]
end

-- line and place of the invader in a square, or nil
local function invader_at(col, row)
  for line = 0, 2 do
    for place = 0, 4 do
      if alive(line, place) and state.position[1] + 2 * place == col
        and state.position[2] + line == row then
        return line, place
      end
    end
  end
  return nil
end

-- number of the shield with strength in a square, or nil
local function shield_at(col, row)
  if row ~= 9 then return nil end
  for i, c in ipairs(SHIELD_COLS) do
    if c == col and state.shields[i] > 0 then return i end
  end
  return nil
end

local function move_shots()
  local left = {}
  for _, shot in ipairs(state.shot_list) do
    local gone = false
    for _ = 1, 2 do
      shot[2] = shot[2] - 1
      if shot[2] < 0 then gone = true break end
      local line, place = invader_at(shot[1], shot[2])
      if line then
        destroy(line, place)
        gone = true
        break
      end
      local shield = shield_at(shot[1], shot[2])
      if shield then
        state.shields[shield] = state.shields[shield] - 1
        gone = true
        break
      end
    end
    if not gone then left[#left + 1] = shot end
  end
  state.shot_list = left
end

local function march()
  local n = count()
  if n == 0 then return end
  local every = n > 10 and 4 or n > 5 and 3 or 2
  if state.steps % every ~= 0 then return end
  for place = 0, 4 do
    local col = state.position[1] + 2 * place + state.direction
    if col < 0 or col >= COLS then
      for line = 0, 2 do
        if alive(line, place) then
          state.position[2] = state.position[2] + 1
          state.direction = -state.direction
          return
        end
      end
    end
  end
  state.position[1] = state.position[1] + state.direction
end

local function meet()
  local left = {}
  for _, shot in ipairs(state.shot_list) do
    local line, place = invader_at(shot[1], shot[2])
    if line then
      destroy(line, place)
    else
      left[#left + 1] = shot
    end
  end
  state.shot_list = left
  for i, col in ipairs(SHIELD_COLS) do
    if invader_at(col, 9) then state.shields[i] = 0 end
  end
end

local function move_bombs()
  local hit_ship = false
  local left = {}
  for _, bomb in ipairs(state.bomb_list) do
    bomb[2] = bomb[2] + 1
    local shield = shield_at(bomb[1], bomb[2])
    if shield then
      state.shields[shield] = state.shields[shield] - 1
    elseif bomb[2] < ROWS then
      if bomb[2] == 11 and bomb[1] == state.ship then hit_ship = true end
      left[#left + 1] = bomb
    end
  end
  state.bomb_list = left
  return hit_ship
end

local function drop()
  if state.steps % 6 ~= 0 then return end
  local first = state.steps // 6 % 5
  for i = 0, 4 do
    local place = (first + i) % 5
    for line = 2, 0, -1 do
      if alive(line, place) then
        local bombs = state.bomb_list
        bombs[#bombs + 1] = { state.position[1] + 2 * place, state.position[2] + line + 1 }
        return
      end
    end
  end
end

local function step_game()
  state.steps = state.steps + 1

  local left, right = input.down("left"), input.down("right")
  if left and not right and state.ship > 0 then state.ship = state.ship - 1 end
  if right and not left and state.ship < COLS - 1 then state.ship = state.ship + 1 end

  move_shots()
  if input.down("a") and #state.shot_list < 2 and state.last_fired ~= state.steps - 1 then
    state.shot_list[#state.shot_list + 1] = { state.ship, 10 }
    state.last_fired = state.steps
  end
  march()
  meet()
  local hit_ship = move_bombs()
  drop()
  if hit_ship then
    state.lives = state.lives - 1
    state.shot_list = {}
    state.bomb_list = {}
  end

  local landed = false
  for line = 0, 2 do
    if state.invaders[line + 1]:find("x") and state.position[2] + line >= 10 then landed = true end
  end
  if state.lives <= 0 or landed then
    state.over = true
  elseif count() == 0 then
    if state.wave == 1 then new_wave(2) else state.won = true end
  end
end

local function place_in(entity, col, row)
  entity.x = 20 + 14 * col + (14 - entity.w) / 2
  entity.y = 11 + 14 * row + (14 - entity.h) / 2
end

local function show_list(list, prefix, max)
  local texts = {}
  for i = 1, max do
    local entity, item = entities[prefix .. i], list[i]
    entity.visible = item ~= nil
    if item then
      place_in(entity, item[1], item[2])
      texts[i] = item[1] .. "," .. item[2]
    end
  end
  return table.concat(texts, " ")
end

local function show()
  place_in(entities.ship, state.ship, 11)
  for i, col in ipairs(SHIELD_COLS) do
    place_in(entities["shield_" .. i], col, 9)
    entities["shield_" .. i].visible = state.shields[i] > 0
  end
  for line = 0, 2 do
    for place = 0, 4 do
      local entity = entities["invader_" .. line .. "_" .. place]
      entity.visible = alive(line, place)
      place_in(entity, state.position[1] + 2 * place, state.position[2] + line)
    end
  end
  state.shots = show_list(state.shot_list, "u_shot_", 2)
  state.bombs = show_list(state.bomb_list, "t_bomb_", 4)
  entities.text_score.text = "SCORE " .. state.score
  entities.text_lives.text = "LIVES " .. state.lives
end

new_game()
show()

function update()
  if state.over or state.won then
    if input.pressed("b") then new_game() end
  else
    state.ticks = state.ticks + 1
    if state.ticks % 10 == 0 then step_game() end
  end
  show()
end
