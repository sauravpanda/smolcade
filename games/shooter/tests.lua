local player = entities.player

local function count(kind)
  local n = 0
  for name in pairs(entities) do
    if name:find("^" .. kind) then n = n + 1 end
  end
  return n
end

-- Leaves one enemy, at x, y.
local function only_enemy(x, y)
  for name, e in pairs(entities) do
    if name:find("^enemy") then remove(e) end
  end
  return create("enemy_test", { x = x, y = y, w = 10, h = 10 })
end

local function lose()
  for _ = 1, 3 do
    state.safe = 0
    only_enemy(player.x, player.y)
    step(1)
  end
end

test("walking diagonally is as fast as walking straight", function()
  local x, y = player.x, player.y
  step(20, "right")
  local straight = player.x - x
  x = player.x
  step(20, "left+up")
  local diagonal = math.sqrt((player.x - x) ^ 2 + (player.y - y) ^ 2)
  assert(math.abs(straight - 30) < 0.01, "straight: " .. straight)
  assert(math.abs(diagonal - 30) < 0.01, "diagonal: " .. diagonal)
end)

test("a wall stops the player, who can slide along it", function()
  local wall = entities.wall2
  player.x, player.y = wall.x - 20, wall.y + 20
  step(30, "right")
  assert(player.x == wall.x - player.w, "player.x is " .. player.x)
  local y = player.y
  step(10, "right+up")
  assert(player.x == wall.x - player.w, "went into the wall: " .. player.x)
  assert(player.y < y - 10, "did not slide: " .. player.y)
end)

test("walls stop enemies", function()
  local wall = entities.wall2
  player.x, player.y = wall.x - 20, wall.y + 15
  local enemy = only_enemy(wall.x + 40, player.y)
  step(120)
  assert(enemy.x == wall.x + wall.w, "enemy.x is " .. enemy.x)
end)

test("a wall stops a shot before the enemy behind it", function()
  local wall = entities.wall2
  player.x, player.y = wall.x - 30, wall.y + 15
  only_enemy(wall.x + 30, player.y)
  step(1, "a")
  assert(count("shot") == 1, "shots: " .. count("shot"))
  step(20)
  assert(count("shot") == 0, "the shot went on")
  assert(state.score == 0, "the enemy was hit through the wall")
end)

test("holding a reloads between shots, which vanish off screen", function()
  step(25, "a")
  assert(event_count("shoot") == 3, "shots fired: " .. event_count("shoot"))
  step(60)
  assert(count("shot") == 0, "shots left: " .. count("shot"))
end)

test("touching shoots towards the finger", function()
  step(1, "@160,20")
  local shot = entities["shot" .. state.created]
  assert(shot.vx == 0 and shot.vy < 0, "shot moves " .. shot.vx .. ", " .. shot.vy)
end)

test("a shot defeats only one of two enemies in the same place", function()
  only_enemy(player.x + 40, player.y)
  create("enemy_twin", { x = player.x + 40, y = player.y, w = 10, h = 10 })
  step(1, "a")
  step(20)
  assert(state.score == 1, "score is " .. state.score)
  assert(count("enemy") == 1 and count("shot") == 0, "enemies left: " .. count("enemy"))
end)

test("defeating a wave starts a larger one", function()
  local first = count("enemy")
  only_enemy(player.x + 20, player.y)
  step(1, "a")
  step(10)
  assert(state.wave == 2, "wave is " .. state.wave)
  assert(count("enemy") == first + 1, "enemies: " .. count("enemy"))
end)

test("being hit costs one life, then the player is safe for a while", function()
  only_enemy(player.x, player.y)
  step(90)
  assert(state.lives == 2, "lives while safe: " .. state.lives)
  step(1)
  assert(state.lives == 1, "lives after the safe time: " .. state.lives)
end)

test("the third hit ends the game, and a restarts it without shooting", function()
  lose()
  assert(state.over and entities.message.visible, "the game should be over")
  step(30, "right")
  assert(player.x == 155, "the player moved after the game was over")
  step(30, "a")
  assert(not state.over and state.lives == 3 and state.wave == 1, "did not restart")
  assert(count("enemy") == 3, "enemies: " .. count("enemy"))
  assert(event_count("shoot") == 0, "the restarting press fired")
  step(1)
  step(1, "a")
  assert(event_count("shoot") == 1, "a new press should fire")
end)

test("five minutes of play leave nothing behind", function()
  local moves = { "right+a", "up+a", "left+a", "down+a", "@300,20", "@20,160", "left+up+a", "right+down+a" }
  local games = 0
  for _ = 1, 600 do
    step(30, moves[math.random(#moves)])
    if state.over then
      games = games + 1
      assert(count("shot") == 0, "shots after the game was over")
      step(1)
      step(1, "a")
    end
    assert(count("shot") <= 8, "shots: " .. count("shot"))
    assert(count("enemy") <= state.wave + 2, "enemies: " .. count("enemy"))
  end
  assert(event_count("defeat") > 20 and games > 0, "defeated " .. event_count("defeat") .. ", games " .. games)
end)
