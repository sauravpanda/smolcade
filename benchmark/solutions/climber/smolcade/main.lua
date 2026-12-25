local SOLIDS = { "ground_left", "ground_right", "platform_1", "platform_2", "platform_3", "platform_4", "moving" }

local function to_start()
  state.x, state.y = 20, 154
  state.speed = 0          -- downwards
  state.standing_on = "ground_left"
  state.since_standing = 0 -- ticks since the player last stood; 99 after a jump
  state.since_press = 99   -- ticks since `a` went down; 99 when used up
end

local function new_game()
  state.platform_x = 140
  state.platform_dir = 1
  state.coins = { false, false, false, false, false }
  state.lives = 3
  state.over = false
  state.won = false
  to_start()
end

local function show()
  entities.player.x = state.x - 5
  entities.player.y = state.y - 6
  entities.moving.x = state.platform_x - 15
  for i = 1, 5 do entities["coin_" .. i].visible = not state.coins[i] end
  entities.text_lives.text = "LIVES " .. state.lives
end

local function tick()
  -- 1. Moving platform
  local moved = state.platform_dir
  state.platform_x = state.platform_x + moved
  if state.platform_x >= 200 then state.platform_dir = -1 end
  if state.platform_x <= 140 then state.platform_dir = 1 end
  if state.standing_on == "moving" then state.x = state.x + moved end

  -- 2. Walking
  local left, right = input.down("left"), input.down("right")
  if left and not right then state.x = state.x - 2 end
  if right and not left then state.x = state.x + 2 end
  state.x = math.max(5, math.min(315, state.x))

  -- 3. Jump
  state.since_press = input.pressed("a") and 0 or math.min(99, state.since_press + 1)
  state.since_standing = math.min(99, state.since_standing + 1)
  if state.since_press <= 6 and state.since_standing <= 6 then
    state.speed = -5
    state.since_press = 99
    state.since_standing = 99
  end

  -- 4. Short press
  if not input.down("a") and state.speed < -2 then state.speed = -2 end

  -- 5. Falling
  state.speed = math.min(5, state.speed + 0.25)
  local feet = state.y + 6
  state.y = state.y + state.speed

  -- 6. Landing
  show()
  state.standing_on = ""
  if state.speed > 0 then
    for _, name in ipairs(SOLIDS) do
      local solid = entities[name]
      if feet <= solid.y and state.y + 6 > solid.y
        and state.x + 5 > solid.x and state.x - 5 < solid.x + solid.w then
        state.y = solid.y - 6
        state.speed = 0
        state.standing_on = name
        state.since_standing = 0
        break
      end
    end
  end
  show()

  -- 7. Coins
  local all = true
  for i = 1, 5 do
    if hit(entities.player, entities["coin_" .. i]) then state.coins[i] = true end
    all = all and state.coins[i]
  end

  -- 8. Spikes and falling out
  if hit(entities.player, entities.spikes) or state.y > 200 then
    state.lives = state.lives - 1
    to_start()
    if state.lives == 0 then state.over = true end
  end
  show()

  -- 9. Door
  if all and not state.over and hit(entities.player, entities.door) then state.won = true end
end

new_game()
show()

function update()
  if state.over or state.won then
    if input.pressed("a") then new_game() end
  else
    tick()
  end
  show()
end
