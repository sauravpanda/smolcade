local TICKS_PER_STEP = 10
local COLUMNS, LANES, SQUARES = 8, 5, 40
local MAX_SHOTS = 12
local REMOVE = 4

local DEFENDERS = {
  { letter = "p", cost = 10, health = 8, rest = 10, timer = 15 },
  { letter = "s", cost = 20, health = 8, rest = 15, timer = 3 },
  { letter = "b", cost = 10, health = 40, rest = 30, timer = 0 },
  { letter = "m", cost = 5, health = 8, rest = 25, timer = 20 },
}
local ATTACKERS = {
  w = { health = 5, speed = 4, bite = 1 },
  r = { health = 3, speed = 6, bite = 1 },
  j = { health = 4, speed = 5, bite = 1 },
  g = { health = 14, speed = 3, bite = 3 },
}
local WAVES = {
  { gap = 15, coming = { "w2", "w0", "r3", "w4", "j1", "w2" } },
  { gap = 10, coming = { "w1", "j3", "g2", "r0", "r2", "w4", "j1", "r3", "w0", "g4" } },
  { gap = 6, coming = { "g1", "w3", "j0", "r2", "g4", "w1", "j2", "r4", "w0", "g3", "r1", "w2" } },
}
local COLORS = {
  p = "#ffd166", s = "#4cc9f0", b = "#9c6644", m = "#6c757d", a = "#ff4d4d",
  w = "#80ed99", r = "#ff9f1c", j = "#c77dff", g = "#2a9d8f",
}

-- Squares are numbered 0 to 39 in their order. `false` means there is no defender.
local squares, piece_timers, shots, attackers
local fall_square, came, ticks, touching, got_through

local function left_of(column) return 50 + 30 * column end
local function middle_of(column) return left_of(column) + 15 end
local function lane_y(lane) return 50 + 28 * lane end
local function column_at(x) return (x - 50) // 30 end

local function new_game()
  squares, piece_timers, shots, attackers = {}, {}, {}, {}
  for i = 0, SQUARES - 1 do
    squares[i] = false
    piece_timers[i] = 0
  end
  fall_square = 34
  came = 0
  ticks = 0
  got_through = false
  state.steps = 0
  state.wave = 1
  state.next = 24
  state.energy = 20
  state.chosen = 0
  state.rests = { 0, 0, 0, 0 }
  state.guards = { 1, 1, 1, 1, 1 }
  state.destroyed = 0
  state.over = false
  state.won = false
end

local function touch(x, y)
  if y >= 4 and y < 24 then
    local button = (x - 8) // 40
    if button >= 0 and button <= 4 and x - 8 - 40 * button < 36 then state.chosen = button end
    return
  end
  local column, lane = column_at(x), (y - 36) // 28
  if column < 0 or column >= COLUMNS or lane < 0 or lane >= LANES then return end
  local square = lane * COLUMNS + column
  if piece_timers[square] > 0 then
    piece_timers[square] = 0
    state.energy = state.energy + 5
  elseif state.chosen == REMOVE then
    squares[square] = false
  elseif not squares[square] then
    local n = state.chosen + 1
    local kind = DEFENDERS[n]
    if state.rests[n] > 0 or state.energy < kind.cost then return end
    state.energy = state.energy - kind.cost
    state.rests[n] = kind.rest
    squares[square] = { letter = kind.letter, health = kind.health, timer = kind.timer }
  end
end

local function run_timers()
  for i = 1, 4 do state.rests[i] = math.max(0, state.rests[i] - 1) end
  for i = 0, SQUARES - 1 do
    piece_timers[i] = math.max(0, piece_timers[i] - 1)
    local mine = squares[i]
    if mine and mine.letter == "m" then
      mine.timer = mine.timer - 1
      if mine.timer == 0 then mine.letter = "a" end
    end
  end
end

-- Destroys all attackers for which `doomed` is true
local function destroy(doomed)
  local left = {}
  for _, attacker in ipairs(attackers) do
    if doomed(attacker) then
      attacker.health = 0
      state.destroyed = state.destroyed + 1
    else
      left[#left + 1] = attacker
    end
  end
  attackers = left
end

-- Moves a shot. Returns false when it is gone.
local function fly(shot)
  local from = shot.x
  shot.x = from + 12
  local target
  for _, attacker in ipairs(attackers) do
    if attacker.lane == shot.lane and attacker.x >= from and attacker.x <= shot.x + 6
      and (not target or attacker.x < target.x) then
      target = attacker
    end
  end
  if not target then return shot.x <= 300 end
  target.health = target.health - 1
  if target.health == 0 then destroy(function(other) return other == target end) end
  return false
end

local function move_shots()
  local left = {}
  for _, shot in ipairs(shots) do
    if fly(shot) then left[#left + 1] = shot end
  end
  shots = left
end

local function act(attacker)
  local rules = ATTACKERS[attacker.letter]
  local lane, column = attacker.lane, column_at(attacker.x)
  local square = lane * COLUMNS + column
  local defender = column >= 0 and column < COLUMNS and squares[square]
  if not defender then
    attacker.x = attacker.x - rules.speed
    if attacker.x >= 40 then return end
    if state.guards[lane + 1] == 1 then
      state.guards[lane + 1] = 0
      destroy(function(other) return other.lane == lane end)
    else
      got_through = true
    end
  elseif defender.letter == "a" then
    local middle = middle_of(column)
    destroy(function(other) return other.lane == lane and math.abs(other.x - middle) <= 30 end)
    squares[square] = false
  elseif attacker.letter == "j" then
    attacker.x = left_of(column) - 1
    attacker.letter = "w"
  else
    defender.health = defender.health - rules.bite
    if defender.health <= 0 then squares[square] = false end
  end
end

local function sees_attacker(lane, x)
  for _, attacker in ipairs(attackers) do
    if attacker.lane == lane and attacker.x >= x then return true end
  end
  return false
end

local function add_piece(square)
  if piece_timers[square] == 0 then piece_timers[square] = 40 end
end

local function shoot_all()
  for i = 0, SQUARES - 1 do
    local shooter = squares[i]
    if shooter and shooter.letter == "s" then
      local lane, x = i // COLUMNS, middle_of(i % COLUMNS)
      if shooter.timer > 0 then shooter.timer = shooter.timer - 1 end
      if shooter.timer == 0 and #shots < MAX_SHOTS and sees_attacker(lane, x) then
        shots[#shots + 1] = { x = x, lane = lane }
        shooter.timer = 6
      end
    end
  end
end

local function produce_all()
  for i = 0, SQUARES - 1 do
    local producer = squares[i]
    if producer and producer.letter == "p" and piece_timers[i] == 0 then
      producer.timer = producer.timer - 1
      if producer.timer == 0 then
        add_piece(i)
        producer.timer = 20
      end
    end
  end
end

local function come_and_end()
  local wave = WAVES[state.wave]
  if came < #wave.coming then
    state.next = state.next - 1
    if state.next == 0 then
      came = came + 1
      local letter, lane = wave.coming[came]:match("(%a)(%d)")
      attackers[#attackers + 1] = { letter = letter, lane = math.tointeger(tonumber(lane)), x = 300, health = ATTACKERS[letter].health }
      if came < #wave.coming then state.next = wave.gap end
    end
  end
  if got_through then
    state.over = true
  elseif came == #wave.coming and #attackers == 0 then
    if state.wave == #WAVES then
      state.won = true
    else
      state.wave = state.wave + 1
      state.next = 20
      came = 0
    end
  end
end

local function step_game()
  state.steps = state.steps + 1
  run_timers()
  move_shots()
  for _, attacker in ipairs(attackers) do -- `destroy` makes a new list, so this one stays whole
    if attacker.health > 0 then act(attacker) end
  end
  shoot_all()
  produce_all()
  if state.steps % 15 == 0 then
    add_piece(fall_square)
    fall_square = (fall_square * 21 + 7) % 40
  end
  come_and_end()
end

-- Draws a rectangle around its centre. Everything in the field is drawn anew in every tick.
local function draw(name, x, y, w, h, color)
  create("field_" .. name, { x = x - w / 2, y = y - h / 2, w = w, h = h, color = color })
end

local function show()
  for name, view in pairs(entities) do
    if name:find("^field_") then remove(view) end
  end
  local defender_texts, piece_texts, shot_texts, attacker_texts = {}, {}, {}, {}
  for lane = 0, LANES - 1 do
    if state.guards[lane + 1] == 1 then draw("guard" .. lane, 30, lane_y(lane), 10, 16, "#4361ee") end
  end
  for i = 0, SQUARES - 1 do
    local column, lane, defender = i % COLUMNS, i // COLUMNS, squares[i]
    if defender then
      draw("defender" .. i, middle_of(column), lane_y(lane), 14, 14, COLORS[defender.letter])
      defender_texts[#defender_texts + 1] = table.concat({ defender.letter, column, lane, defender.health }, ",")
    end
    if piece_timers[i] > 0 then
      draw("piece" .. i, left_of(column) + 4, lane_y(lane) - 9, 6, 6, "#ffff66")
      piece_texts[#piece_texts + 1] = table.concat({ column, lane, piece_timers[i] }, ",")
    end
  end
  for i, a in ipairs(attackers) do
    draw("attacker" .. i, a.x, lane_y(a.lane), 10, 16, COLORS[a.letter])
    attacker_texts[i] = table.concat({ a.letter, a.x, a.lane, a.health }, ",")
  end
  for i, shot in ipairs(shots) do
    draw("shot" .. i, shot.x, lane_y(shot.lane), 6, 6, "#ffffff")
    shot_texts[i] = shot.x .. "," .. shot.lane
  end
  for i = 0, 4 do entities["button" .. i].color = i == state.chosen and "#d62828" or "#33415c" end
  state.defenders = table.concat(defender_texts, " ")
  state.pieces = table.concat(piece_texts, " ")
  state.shots = table.concat(shot_texts, " ")
  state.attackers = table.concat(attacker_texts, " ")
  entities.energy.text = "ENERGY " .. state.energy
  entities.wave.text = "WAVE " .. state.wave
end

for i, label in ipairs({ "PROD 10", "SHOOT 20", "BLOCK 10", "MINE 5", "REMOVE" }) do
  local x = 40 * i - 32
  create("button" .. i - 1, { x = x, y = 4, w = 36, h = 20 })
  create("label" .. i - 1, { x = x + 1, y = 9, w = 34, h = 10, text = label })
end
touching = false
new_game()
show()

function update()
  local x, y = input.pointer()
  local started = x ~= nil and not touching
  touching = x ~= nil
  if state.over or state.won then
    if input.pressed("a") then new_game() end
  else
    if started then touch(math.floor(x + 0.5), math.floor(y + 0.5)) end
    ticks = ticks + 1
    if ticks % TICKS_PER_STEP == 0 then step_game() end
  end
  show()
end
