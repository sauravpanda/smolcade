-- Follows the ball, but only looks up now and then, so that it also misses some.
local ball, player = entities.ball, entities.player

function play()
  local gap = ball.y + 3 - (player.y + player.h / 2)
  if ball.vx > 0 or math.abs(gap) < 9 then return "none", 6 end
  return gap < 0 and "up" or "down", 4
end
