-- The engine moves everything here, so `state` trails the picture by one tick.
local paddle, ball = entities.paddle, entities.ball

local function drop()
  ball.x, ball.y, ball.vy = math.random(0, screen.w - 8), 6, 2
end

local function start()
  paddle.x = 140
  state.score, state.lives, state.over = 0, 3, false
  drop()
end

start()

function update()
  paddle.vx = 0
  if state.over then
    ball.vy = 0
    if input.pressed("a") then start() end
  else
    if input.down("left") and paddle.x > 0 then paddle.vx = -4 end
    if input.down("right") and paddle.x < screen.w - paddle.w then paddle.vx = 4 end
    if hit(ball, paddle) then
      state.score = state.score + 1
      drop()
    elseif ball.y >= screen.h then
      state.lives = state.lives - 1
      if state.lives == 0 then
        state.over = true
        ball.vy = 0
      else
        drop()
      end
    end
  end
  state.paddle_x = paddle.x + paddle.w / 2
  state.ball_x, state.ball_y = ball.x + 4, ball.y + 4
  entities.score.text = state.score
end
