test("holding up stops the paddle at the top", function()
  step(120, "up")
  assert(entities.player.y == 0, "player.y is " .. entities.player.y)
end)

test("holding down stops the paddle at the bottom", function()
  step(120, "down")
  assert(entities.player.y == screen.h - entities.player.h, "player.y is " .. entities.player.y)
end)

test("touching moves the paddle to the finger, and letting go stops it", function()
  step(60, "@13,40")
  local middle = entities.player.y + entities.player.h / 2
  assert(middle == 40, "paddle middle is " .. middle)
  step(1, "@13,170")
  local y = entities.player.y
  step(30)
  assert(entities.player.y == y, "paddle moved after letting go")
end)

test("a player who stays put returns the first serve", function()
  step(80)
  assert(event_count("bounce") == 1, "bounces: " .. event_count("bounce"))
  assert(entities.ball.vx > 0, "ball should be moving right")
end)

test("a player who hides in the corner concedes a point", function()
  step(120, "up")
  assert(state.rival == 1, "rival score is " .. state.rival)
end)

test("the ball never leaves the top or bottom", function()
  for _ = 1, 3000 do
    step(1)
    local y = entities.ball.y
    assert(y > -10 and y < screen.h + 10, "ball.y is " .. y)
  end
end)

test("rallies end even if nobody moves the player", function()
  step(18000)
  local points = state.player + state.rival
  assert(points >= 10, "only " .. points .. " points in 5 minutes")
end)
