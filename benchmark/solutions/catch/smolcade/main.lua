local paddle, ball = entities.paddle, entities.ball

local function drop()
  ball.x, ball.y = math.random(0, screen.w - 8), 6
end

local function start()
  paddle.x = 140
  state.score, state.lives, state.over = 0, 3, false
  drop()
end

local function report()
  state.paddle_x = paddle.x + 20
  state.ball_x, state.ball_y = ball.x + 4, ball.y + 4
  entities.score.text = state.score
end

start()

function update()
  if state.over then
    if input.pressed("a") then start() end
    return report()
  end
  if input.down("left") then paddle.x = math.max(0, paddle.x - 4) end
  if input.down("right") then paddle.x = math.min(screen.w - 40, paddle.x + 4) end
  ball.y = ball.y + 2
  if hit(ball, paddle) then
    state.score = state.score + 1
    drop()
  elseif ball.y >= screen.h then
    state.lives = state.lives - 1
    state.over = state.lives == 0
    if not state.over then drop() end
  end
  report()
end
