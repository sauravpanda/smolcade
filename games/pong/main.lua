-- Player: up/down or touch. The rival follows the ball, but slower.
local player, rival, ball = entities.player, entities.rival, entities.ball
local PLAYER_SPEED, RIVAL_SPEED, BALL_SPEED = 3, 1.2, 2.5

state.player = 0
state.rival = 0

local function serve(direction)
  ball.x, ball.y = screen.w / 2 - 3, screen.h / 2 - 3
  ball.vx = BALL_SPEED * direction
  ball.vy = math.random(-10, 10) / 10
end

local function move(paddle, dy)
  paddle.y = math.max(0, math.min(screen.h - paddle.h, paddle.y + dy))
end

local function toward(paddle, target_y, speed)
  local gap = target_y - (paddle.y + paddle.h / 2)
  move(paddle, math.max(-speed, math.min(speed, gap)))
end

local function bounce(paddle, direction)
  if hit(ball, paddle) and ball.vx * direction < 0 then
    ball.vx = -ball.vx
    -- The random spin keeps a dead-centre hit from starting an endless flat rally.
    local offset = ball.y + ball.h / 2 - paddle.y - paddle.h / 2
    ball.vy = offset / 8 + math.random(-5, 5) / 10
    emit("bounce")
  end
end

local function point(who, direction)
  state[who] = state[who] + 1
  entities.score.text = state.player .. " : " .. state.rival
  emit(who .. "_scored")
  serve(direction)
end

serve(-1)

function update()
  if input.down("up") then move(player, -PLAYER_SPEED) end
  if input.down("down") then move(player, PLAYER_SPEED) end
  local _, touch_y = input.pointer()
  if touch_y then toward(player, touch_y, PLAYER_SPEED) end
  toward(rival, ball.y + ball.h / 2, RIVAL_SPEED)

  if ball.y < 0 then ball.vy = math.abs(ball.vy) end
  if ball.y + ball.h > screen.h then ball.vy = -math.abs(ball.vy) end
  bounce(player, 1)
  bounce(rival, -1)

  if ball.x + ball.w < 0 then point("rival", 1) end
  if ball.x > screen.w then point("player", -1) end
end
