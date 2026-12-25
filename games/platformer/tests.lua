local player = entities.player

local function place(x, feet)
  player.x, player.y, state.vy = x, feet - player.h, 0
end

local function check_feet(solid, what)
  local feet = player.y + player.h
  assert(feet == solid.y, what .. ": feet at " .. feet .. ", top at " .. solid.y)
end

test("the player lands exactly on a platform and stays still", function()
  place(60, 100)
  step(30)
  for _ = 1, 60 do
    step(1)
    check_feet(entities.solid_low, "standing")
    assert(state.grounded and state.vy == 0, "should rest on every tick, vy is " .. state.vy)
  end
end)

test("no solid lets the player through at the highest falling speed", function()
  for name, solid in pairs(entities) do
    if name:find("^solid") then
      for gap = 1, 5, 0.25 do   -- different gaps, so the last step ends at different depths
        place(solid.x + 1, solid.y - gap)
        state.vy = 100   -- the game limits this to its highest speed
        step(3)
        check_feet(solid, name .. " from " .. gap)
      end
    end
  end
end)

test("up jumps from the ground but not in the air", function()
  step(1)
  step(10, "up")
  step(1)
  step(10, "up")
  assert(event_count("jump") == 1, "jumps: " .. event_count("jump"))
end)

test("walking off an edge makes the player fall", function()
  place(78, 132)
  step(8, "right")
  assert(not state.grounded and state.vy > 0, "should be falling")
  step(40)
  check_feet(entities.solid_ground_left, "after the fall")
end)

test("a platform overhead stops a jump", function()
  place(60, 164)
  step(1)
  local top = player.y
  for _ = 1, 20 do
    step(1, "up")
    top = math.min(top, player.y)
  end
  assert(top == 140, "head should stop at 140, not " .. top)
  assert(event_count("coin") == 0, "the coin above must stay out of reach")
end)

test("the block is a wall from both sides", function()
  local block = entities.solid_block
  place(200, 164)
  step(60, "right")
  assert(player.x + player.w == block.x, "right side is at " .. player.x + player.w)
  place(280, 164)
  step(60, "left")
  assert(player.x == block.x + block.w, "left side is at " .. player.x)
end)

test("a coin is collected once and adds to the score", function()
  place(60, 132)
  step(10)
  assert(state.score == 1 and not exists("coin1"), "score is " .. state.score)
  assert(entities.score.text == "COINS 1/5  LIVES 3", entities.score.text)
end)

test("touching the enemy from the side costs a life", function()
  place(150, 100)
  step(60)
  assert(state.lives == 2 and exists("enemy"), "lives: " .. state.lives)
  assert(player.x == 16, "the player should be back at the start")
end)

test("falling beside the enemy does not defeat it", function()
  place(169, 92)   -- feet already below the top of the enemy, which walks this way
  step(5)
  assert(state.lives == 2 and exists("enemy"), "lives: " .. state.lives)
end)

test("landing on the enemy defeats it", function()
  place(175, 70)
  step(30)
  assert(event_count("stomp") == 1 and not exists("enemy"), "the enemy should be gone")
  assert(state.lives == 3, "lives: " .. state.lives)
end)

test("the enemy stays on its platform", function()
  local enemy, middle = entities.enemy, entities.solid_middle
  for _ = 1, 600 do
    step(1)
    assert(enemy.x >= middle.x and enemy.x + enemy.w <= middle.x + middle.w, "enemy.x is " .. enemy.x)
  end
end)

test("three falls into the gap end the game, and a restarts it", function()
  step(300, "right")
  assert(event_count("life_lost") == 3, "lives lost: " .. event_count("life_lost"))
  assert(state.over and entities.message.text == "GAME OVER - press A", entities.message.text)
  local x = player.x
  step(10, "left")
  assert(player.x == x, "nothing should move after game over")
  step(1, "a")
  assert(not state.over and state.lives == 3 and state.score == 0, "should start again")
  assert(not entities.message.visible, "the message should be hidden")
end)

test("the level can be won with the buttons alone", function()
  step(1)
  step(20, "up+right")   -- onto the low platform: coin 1
  step(22, "right")
  step(15, "up+right")   -- onto the middle platform
  step(18, "right")
  step(1, "up")          -- onto the enemy
  step(40)
  step(58, "right")      -- coin 3
  step(20, "up+right")   -- onto the high platform: coin 4
  step(80, "right")      -- down to the ground
  step(36, "left")       -- coin 5
  step(30, "up+left")    -- over the block
  step(24, "left")
  step(20, "up+left")    -- across the gap: coin 2
  assert(state.over and state.score == 5, "score is " .. state.score)
  assert(entities.message.text == "YOU WIN - press A", entities.message.text)
  assert(state.lives == 3 and event_count("stomp") == 1, "lives: " .. state.lives)
  step(1, "a")
  assert(state.score == 0 and exists("coin1") and exists("enemy"), "should start again")
end)
