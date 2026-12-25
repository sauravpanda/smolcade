-- Left/right walk, up jumps. Collect every coin. `a` restarts after a win or game over.
-- Every entity whose name starts with "solid" is ground, wall and ceiling.
local player, message, middle = entities.player, entities.message, entities.solid_middle
local WALK_SPEED, JUMP_SPEED, BOUNCE_SPEED, ENEMY_SPEED = 1.5, 4.5, 3, 0.5
local GRAVITY, MAX_FALL = 0.25, 5
local COINS = { { 60, 122 }, { 153, 122 }, { 200, 90 }, { 276, 62 }, { 292, 154 } }

local function spawn()
  player.x, player.y = 16, 152
  state.vy, state.grounded = 0, false
end

local function start()
  state.score, state.lives, state.over = 0, 3, false
  for name, e in pairs(entities) do
    if name:find("^coin") or name == "enemy" then remove(e) end
  end
  for i, at in ipairs(COINS) do
    create("coin" .. i, { x = at[1], y = at[2], w = 6, h = 6, color = "#ffb703" })
  end
  create("enemy", { x = 180, y = middle.y - 10, w = 12, h = 10, color = "#f72585" })
  state.enemy_vx = -ENEMY_SPEED
  message.visible = false
  spawn()
end

local function finish(result)
  state.over = true
  message.text, message.visible = result .. " - press A", true
end

local function lose_life()
  state.lives = state.lives - 1
  emit("life_lost")
  if state.lives == 0 then finish("GAME OVER") else spawn() end
end

local function move_player()
  local dx = 0
  if input.down("left") then dx = dx - WALK_SPEED end
  if input.down("right") then dx = dx + WALK_SPEED end
  if input.down("up") and state.grounded then
    state.vy = -JUMP_SPEED
    emit("jump")
  end
  state.vy = math.min(MAX_FALL, state.vy + GRAVITY)
  local _, stop = move(player, dx, state.vy, "solid")
  state.grounded = stop ~= nil and state.vy > 0
  if stop then state.vy = 0 end
  player.x = math.max(0, math.min(screen.w - player.w, player.x))
end

local function update_enemy(old_feet)
  local enemy = entities.enemy
  enemy.x = enemy.x + state.enemy_vx
  if enemy.x <= middle.x then state.enemy_vx = ENEMY_SPEED end
  if enemy.x + enemy.w >= middle.x + middle.w then state.enemy_vx = -ENEMY_SPEED end
  if not hit(player, enemy) then return end
  if state.vy > 0 and old_feet <= enemy.y then
    remove(enemy)
    state.vy = -BOUNCE_SPEED
    emit("stomp")
  else
    lose_life()
  end
end

local function collect_coins()
  for name, e in pairs(entities) do
    if name:find("^coin") and hit(player, e) then
      remove(e)
      state.score = state.score + 1
      emit("coin")
    end
  end
  if state.score == #COINS then finish("YOU WIN") end
end

start()

function update()
  if state.over then
    if input.pressed("a") then start() end
  else
    local old_feet = player.y + player.h
    move_player()
    collect_coins()
    if exists("enemy") and not state.over then update_enemy(old_feet) end
    if player.y > screen.h then lose_life() end
  end
  entities.score.text = "COINS " .. state.score .. "/" .. #COINS .. "  LIVES " .. state.lives
end
