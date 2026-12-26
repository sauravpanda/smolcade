-- Plays Pong for tests/player.rs. A "quick" player looks 4 times as often.
local LOOK = skill == "quick" and 5 or 20

function play()
  local paddle, ball = entities.player, entities.ball
  local gap = ball.y + ball.h / 2 - (paddle.y + paddle.h / 2)
  if math.abs(gap) < 4 then return "none", LOOK end
  if skill == "touch" then return "@13," .. ball.y, math.random(1, 9) end
  return gap < 0 and "up" or "down", LOOK
end
