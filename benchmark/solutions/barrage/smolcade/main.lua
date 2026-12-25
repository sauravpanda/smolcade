local COLS, ROWS = 16, 12
local TICKS_PER_STEP = 8
local KINDS = {
  D = { health = 1, points = 10, w = 10, h = 10, color = "#ffd166" },
  W = { health = 2, points = 20, w = 12, h = 12, color = "#80ed99" },
  G = { health = 4, points = 40, w = 14, h = 14, color = "#f72585" },
  X = { health = 36, points = 200, w = 42, h = 28, color = "#9d4edd" },
}
local SQUADS = {
  { first = 3, kind = "D", columns = { 5, 5, 5, 5 }, leaves = "W" },
  { first = 16, kind = "D", columns = { 11, 10, 9, 8 }, leaves = "S" },
  { first = 26, kind = "W", columns = { 0, 0, 0 }, leaves = "W" },
  { first = 44, kind = "G", columns = { 4, 11 }, leaves = "B" },
  { first = 58, kind = "D", columns = { 2, 5, 8, 11, 14 }, leaves = "S" },
  { first = 66, kind = "W", columns = { 15, 15, 15, 15 }, leaves = "W" },
  { first = 88, kind = "G", columns = { 3, 8, 13 }, leaves = "B" },
  { first = 100, kind = "D", columns = { 1, 14, 1, 14, 1, 14 }, leaves = "S" },
  { first = 112, kind = "W", columns = { 0, 15, 0, 15 }, leaves = "B" },
}
local LAST_COMING = 118
local DROP_COLORS = { W = "#ff7b00", S = "#4361ee", B = "#e63946" }
local SHOT_COLUMNS = { { 0 }, { -1, 1 }, { -1, 0, 1 } }

local function in_field(col, row)
  return col >= 0 and col < COLS and row >= 0 and row < ROWS
end

local function sign(v)
  return v > 0 and 1 or v < 0 and -1 or 0
end

local function copy(list)
  return table.move(list, 1, #list, 1, {})
end

-- Things that come and go. Each one is a table in a list, and an entity with its name.

local function add_thing(list, thing, w, h, color)
  state.made = state.made + 1
  thing.name = "thing" .. state.made
  create(thing.name, { x = 0, y = 0, w = w, h = h, color = color })
  list[#list + 1] = thing
end

local function remove_thing(list, thing)
  remove(entities[thing.name])
  for i, other in ipairs(list) do
    if other == thing then
      table.remove(list, i)
      return
    end
  end
end

local function clear(list)
  for _, thing in ipairs(copy(list)) do remove_thing(list, thing) end
end

local function new_game()
  state.made = 0
  state.enemy_list, state.shot_list, state.bullet_list, state.drop_list = {}, {}, {}, {}
  state.helpers = {}
  state.ticks, state.steps, state.score, state.lives = 0, 0, 0, 3
  state.power, state.bombs, state.ship = 1, 2, { 7, 10 }
  state.shield, state.safe, state.guard = false, 0, 0
  state.fired, state.b_held, state.extra_life = false, false, false
  state.boss_came, state.boss_destroyed = false, false
  state.squad_left = {}
  for i, squad in ipairs(SQUADS) do state.squad_left[i] = #squad.columns end
  state.over, state.won = false, false
end

local function add_enemy(kind, col, squad)
  local k, boss = KINDS[kind], kind == "X"
  add_thing(state.enemy_list, {
    kind = kind, col = col, row = 0, health = k.health, age = 0, squad = squad or 0,
    dir = (boss or col <= 7) and 1 or -1, wide = boss and 3 or 1, high = boss and 2 or 1,
  }, k.w, k.h, k.color)
end

local function add_bullet(col, row, dir)
  if in_field(col, row) then
    add_thing(state.bullet_list, { col = col, row = row, dir = dir, born = state.steps }, 6, 6, "#ff8fa3")
  end
end

-- Harm

local function destroy_enemy(enemy)
  remove_thing(state.enemy_list, enemy)
  state.score = state.score + KINDS[enemy.kind].points
  if enemy.kind == "X" then state.boss_destroyed = true end
  if enemy.squad == 0 then return end
  state.squad_left[enemy.squad] = state.squad_left[enemy.squad] - 1
  if state.squad_left[enemy.squad] == 0 then
    local kind = SQUADS[enemy.squad].leaves
    add_thing(state.drop_list, { kind = kind, col = enemy.col, row = enemy.row, born = state.steps }, 8, 8, DROP_COLORS[kind])
  end
end

local function begin_phase(limit)
  state.guard = 8
  clear(state.bullet_list)
  state.helpers = limit == 24 and { { "D", 2 }, { "D", 13 } } or { { "W", 0 }, { "W", 15 } }
end

local function harm(enemy, amount)
  if enemy.kind == "X" and state.guard > 0 then return end
  local before = enemy.health
  enemy.health = before - amount
  if enemy.kind == "X" then
    for _, limit in ipairs({ 24, 12 }) do
      if before > limit and enemy.health <= limit then
        enemy.health = limit
        begin_phase(limit)
        return
      end
    end
  end
  if enemy.health <= 0 then destroy_enemy(enemy) end
end

-- Lets a shot hit what is in its square
local function try_hit(shot)
  for _, e in ipairs(state.enemy_list) do
    if shot.col >= e.col and shot.col < e.col + e.wide and shot.row >= e.row and shot.row < e.row + e.high then
      remove_thing(state.shot_list, shot)
      harm(e, 1)
      return true
    end
  end
  return false
end

-- The parts of a step

local function held(button)
  return input.down(button) and 1 or 0
end

local function move_ship()
  local col = state.ship[1] + held("right") - held("left")
  local row = state.ship[2] + held("down") - held("up")
  state.ship = { math.max(0, math.min(COLS - 1, col)), math.max(6, math.min(ROWS - 1, row)) }
end

local function use_bomb()
  local pressed = input.down("b") and not state.b_held
  state.b_held = input.down("b")
  if not pressed or state.bombs == 0 then return end
  state.bombs = state.bombs - 1
  clear(state.bullet_list)
  for _, enemy in ipairs(copy(state.enemy_list)) do harm(enemy, 3) end
end

local function move_shots()
  for _, shot in ipairs(copy(state.shot_list)) do
    for _ = 1, 2 do
      shot.row = shot.row - 1
      if shot.row < 0 then
        remove_thing(state.shot_list, shot)
        break
      end
      if try_hit(shot) then break end
    end
  end
end

local function fire()
  state.fired = input.down("a") and not state.fired
  if not state.fired then return end
  for _, d in ipairs(SHOT_COLUMNS[state.power]) do
    local col, row = state.ship[1] + d, state.ship[2]
    if in_field(col, row) then add_thing(state.shot_list, { col = col, row = row }, 6, 10, "#4cc9f0") end
  end
end

local function sideways(enemy)
  local next_col = enemy.col + enemy.dir
  if next_col < 0 or next_col + enemy.wide > COLS then enemy.dir = -enemy.dir end
  enemy.col = enemy.col + enemy.dir
end

local function aim(col)
  return sign(state.ship[1] - col)
end

local ACT = {}

function ACT.D(dart)
  dart.row = dart.row + 1
end

function ACT.W(weaver)
  if weaver.age % 4 == 0 then weaver.row = weaver.row + 1 else sideways(weaver) end
  if weaver.age % 6 == 0 then add_bullet(weaver.col, weaver.row + 1, aim(weaver.col)) end
end

function ACT.G(gunner)
  if gunner.age <= 3 then gunner.row = gunner.row + 1 end
  if gunner.age >= 28 then gunner.row = gunner.row - 1 end
  if gunner.age % 6 == 0 and gunner.age <= 24 then add_bullet(gunner.col, gunner.row + 1, 0) end
end

function ACT.X(boss)
  local phase = boss.health > 24 and 1 or boss.health > 12 and 2 or 3
  if phase == 3 or boss.age % 2 == 0 then sideways(boss) end
  local left, middle, right = boss.col, boss.col + 1, boss.col + 2
  if phase == 1 and boss.age % 6 == 0 then
    add_bullet(left, 2, 0)
    add_bullet(middle, 2, 0)
    add_bullet(right, 2, 0)
  elseif phase == 2 and boss.age % 4 == 0 then
    add_bullet(left, 2, aim(left))
    add_bullet(right, 2, aim(right))
  elseif phase == 3 and boss.age % 5 == 0 then
    add_bullet(left, 2, -1)
    add_bullet(middle, 2, 0)
    add_bullet(right, 2, 1)
  end
end

local function act(enemy)
  if enemy.kind == "X" and state.guard > 0 then return end
  enemy.age = enemy.age + 1
  ACT[enemy.kind](enemy)
  if enemy.row < 0 or enemy.row >= ROWS then remove_thing(state.enemy_list, enemy) end
end

local function move_bullets()
  for _, bullet in ipairs(copy(state.bullet_list)) do
    if bullet.born < state.steps then
      bullet.row = bullet.row + 1
      bullet.col = bullet.col + bullet.dir
      if not in_field(bullet.col, bullet.row) then remove_thing(state.bullet_list, bullet) end
    end
  end
end

local function move_drops()
  if state.steps % 2 ~= 0 then return end
  for _, drop in ipairs(copy(state.drop_list)) do
    if drop.born < state.steps then
      drop.row = drop.row + 1
      if drop.row >= ROWS then remove_thing(state.drop_list, drop) end
    end
  end
end

local function come()
  for i, squad in ipairs(SQUADS) do
    local since = state.steps - squad.first
    if since >= 0 and since % 2 == 0 and squad.columns[since // 2 + 1] then
      add_enemy(squad.kind, squad.columns[since // 2 + 1], i)
    end
  end
  for _, helper in ipairs(state.helpers) do add_enemy(helper[1], helper[2]) end
  state.helpers = {}
  if state.steps >= LAST_COMING and #state.enemy_list == 0 and not state.boss_came then
    state.boss_came = true
    add_enemy("X", 6)
  end
end

local function with_ship(thing)
  return thing.col == state.ship[1] and thing.row == state.ship[2]
end

local function take()
  for _, drop in ipairs(copy(state.drop_list)) do
    if with_ship(drop) and drop.born < state.steps then
      remove_thing(state.drop_list, drop)
      if drop.kind == "W" and state.power < 3 then
        state.power = state.power + 1
      elseif drop.kind == "S" and not state.shield then
        state.shield = true
      elseif drop.kind == "B" and state.bombs < 3 then
        state.bombs = state.bombs + 1
      else
        state.score = state.score + 50
      end
    end
  end
end

local function touch()
  if state.safe > 0 then return end
  local hit_ship = false
  for _, bullet in ipairs(copy(state.bullet_list)) do
    if with_ship(bullet) then
      hit_ship = true
      remove_thing(state.bullet_list, bullet)
    end
  end
  for _, enemy in ipairs(copy(state.enemy_list)) do
    if with_ship(enemy) then
      hit_ship = true
      destroy_enemy(enemy)
    end
  end
  if not hit_ship then return end
  if state.shield then
    state.shield = false
    state.safe = 4
    return
  end
  state.lives = state.lives - 1
  clear(state.bullet_list)
  state.power = 1
  state.safe = 10
  state.ship = { 7, 10 }
end

local function finish()
  if state.score >= 300 and not state.extra_life then
    state.extra_life = true
    state.lives = state.lives + 1
  end
  if state.lives == 0 then
    state.over = true
  elseif state.boss_destroyed then
    state.won = true
  end
end

local function step_game()
  state.steps = state.steps + 1
  state.safe = math.max(0, state.safe - 1)
  state.guard = math.max(0, state.guard - 1)
  move_ship()
  use_bomb()
  move_shots()
  fire()
  for _, enemy in ipairs(copy(state.enemy_list)) do act(enemy) end
  for _, shot in ipairs(copy(state.shot_list)) do try_hit(shot) end
  move_bullets()
  move_drops()
  come()
  take()
  touch()
  finish()
end

-- Showing

local function place(entity, col, row, wide, high)
  entity.x = 8 + 14 * col + (14 * wide - entity.w) / 2
  entity.y = 6 + 14 * row + (14 * high - entity.h) / 2
end

local function show(list, before, after)
  local parts = {}
  for i, thing in ipairs(list) do
    place(entities[thing.name], thing.col, thing.row, thing.wide or 1, thing.high or 1)
    parts[i] = before(thing) .. thing.col .. "," .. thing.row .. after(thing)
  end
  return table.concat(parts, " ")
end

local function nothing() return "" end
local function kind_of(thing) return thing.kind end

local function publish()
  state.enemies = show(state.enemy_list, kind_of, function(e) return ":" .. e.health end)
  state.shots = show(state.shot_list, nothing, nothing)
  state.bullets = show(state.bullet_list, nothing, nothing)
  state.drops = show(state.drop_list, kind_of, nothing)
  for _, enemy in ipairs(state.enemy_list) do
    if enemy.kind == "X" then entities[enemy.name].color = state.guard > 0 and "#6c757d" or KINDS.X.color end
  end
  place(entities.ship, state.ship[1], state.ship[2], 1, 1)
  entities.ship.color = state.shield and "#00f5d4" or "#ffffff"
  entities.text_score.text = "SCORE " .. state.score
  entities.text_lives.text = "LIVES " .. state.lives
  entities.text_bombs.text = "BOMBS " .. state.bombs
end

new_game()
publish()

function update()
  if state.over or state.won then
    if input.pressed("a") then
      for _, list in ipairs({ state.enemy_list, state.shot_list, state.bullet_list, state.drop_list }) do clear(list) end
      new_game()
    end
  else
    state.ticks = state.ticks + 1
    if state.ticks % TICKS_PER_STEP == 0 then step_game() end
  end
  publish()
end
