-- Arrows walk. `a` shoots the way you last walked; touching shoots at the finger.
local player, status, message = entities.player, entities.status, entities.message
local PLAYER_SPEED, ENEMY_SPEED, SHOT_SPEED = 1.5, 0.6, 4
local RELOAD_TICKS, SAFE_TICKS = 12, 90
local ENTRY_DISTANCE = 80 -- enemies never enter closer to the player than this

-- Every entity whose name starts with `kind`, in a new list.
local function all(kind)
  local found = {}
  for name, e in pairs(entities) do
    if name:find("^" .. kind) then found[#found + 1] = e end
  end
  return found
end

local function remove_all(kind)
  for _, e in ipairs(all(kind)) do remove(e) end
end

local walls = all("wall")

local function add(kind, x, y, size, color)
  state.created = state.created + 1
  return create(kind .. state.created, { x = x, y = y, w = size, h = size, color = color })
end

local function touching(e, others)
  for _, other in ipairs(others) do
    if hit(e, other) then return other end
  end
end

-- Scales dx, dy to length 1, so that diagonals are not faster.
local function direction(dx, dy)
  local length = math.sqrt(dx * dx + dy * dy)
  if length == 0 then return 0, 0 end
  return dx / length, dy / length
end

local function start_wave()
  state.wave = state.wave + 1
  for _ = 1, state.wave + 2 do
    local x, y
    repeat
      x, y = math.random(0, screen.w - 10), math.random(0, screen.h - 10)
      if math.random(2) == 1 then
        x = math.random(2) == 1 and -10 or screen.w
      else
        y = math.random(2) == 1 and -10 or screen.h
      end
    until math.abs(x - player.x) + math.abs(y - player.y) > ENTRY_DISTANCE
    add("enemy", x, y, 10, "#f72585")
  end
end

local function start_game()
  remove_all("enemy")
  player.x, player.y = 155, 85
  state.score, state.lives, state.wave, state.created = 0, 3, 0, 0
  state.aim_x, state.aim_y = 1, 0
  state.reload, state.safe = 0, 0
  state.firing, state.over = false, false
  start_wave()
end

local function held(button) return input.down(button) and 1 or 0 end

local function move_player()
  local dx, dy = held("right") - held("left"), held("down") - held("up")
  if dx == 0 and dy == 0 then return end
  state.aim_x, state.aim_y = direction(dx, dy)
  move(player, state.aim_x * PLAYER_SPEED, state.aim_y * PLAYER_SPEED, "wall")
  player.x = math.max(0, math.min(screen.w - player.w, player.x))
  player.y = math.max(0, math.min(screen.h - player.h, player.y))
end

local function shoot()
  -- Firing starts with a press, so still holding the `a` that restarted the game does not fire.
  if input.pressed("a") then state.firing = true end
  if not input.down("a") then state.firing = false end
  state.reload = math.max(0, state.reload - 1)
  local x, y = player.x + player.w / 2, player.y + player.h / 2
  local dx, dy = 0, 0
  local touch_x, touch_y = input.pointer()
  if touch_x then
    dx, dy = direction(touch_x - x, touch_y - y)
  elseif state.firing then
    dx, dy = state.aim_x, state.aim_y
  end
  if state.reload > 0 or (dx == 0 and dy == 0) then return end
  local shot = add("shot", x - 2, y - 2, 4, "#ffb703")
  shot.vx, shot.vy = dx * SHOT_SPEED, dy * SHOT_SPEED
  state.reload = RELOAD_TICKS
  emit("shoot")
end

local function check_shots()
  for _, shot in ipairs(all("shot")) do
    local enemy = touching(shot, all("enemy"))
    if touching(shot, walls) or shot.x + shot.w < 0 or shot.x > screen.w
      or shot.y + shot.h < 0 or shot.y > screen.h then
      remove(shot)
    elseif enemy then
      remove(shot)
      remove(enemy)
      state.score = state.score + 1
      emit("defeat")
    end
  end
end

-- Enemies walk straight at the player, so one directly behind a wall waits there.
local function move_enemies()
  local enemies = all("enemy")
  for _, enemy in ipairs(enemies) do
    local dx, dy = direction(player.x - enemy.x, player.y - enemy.y)
    move(enemy, dx * ENEMY_SPEED, dy * ENEMY_SPEED, "wall")
  end
  state.safe = math.max(0, state.safe - 1)
  if state.safe == 0 and touching(player, enemies) then
    state.lives = state.lives - 1
    state.safe = SAFE_TICKS
    emit("hurt")
    if state.lives == 0 then
      state.over = true
      remove_all("shot") -- the engine would keep moving them
    end
  end
  if #enemies == 0 then start_wave() end
end

start_game()

function update()
  if not state.over then
    move_player()
    shoot()
    check_shots()
    move_enemies()
  elseif input.pressed("a") then
    start_game()
  end
  player.visible = state.over or state.safe % 10 < 5 -- blinks while safe
  message.visible = state.over
  status.text = "SCORE " .. state.score .. "   LIVES " .. state.lives .. "   WAVE " .. state.wave
end
