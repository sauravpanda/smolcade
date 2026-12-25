local paddle, ball = entities.paddle, entities.ball
local bricks = {}
for i = 1, 10 do bricks[i] = entities["brick" .. i] end

local function serve()
  ball.x, ball.y = 157, 137
  state.vx, state.vy = 2, -2
end

local function start()
  paddle.x = 136
  for _, brick in ipairs(bricks) do brick.visible = true end
  state.bricks, state.lives, state.over, state.won = 10, 3, false, false
  serve()
end

local function report()
  state.paddle_x = paddle.x + 24
  state.ball_x, state.ball_y = ball.x + 3, ball.y + 3
  entities.lives.text = state.lives
end

start()

function update()
  if state.over or state.won then
    if input.pressed("a") then start() end
    return report()
  end
  if input.down("left") then paddle.x = math.max(0, paddle.x - 4) end
  if input.down("right") then paddle.x = math.min(screen.w - 48, paddle.x + 4) end

  ball.x, ball.y = ball.x + state.vx, ball.y + state.vy
  if ball.x <= 0 then state.vx = math.abs(state.vx) end
  if ball.x >= screen.w - 6 then state.vx = -math.abs(state.vx) end
  if ball.y <= 0 then state.vy = 2 end
  if state.vy > 0 and hit(ball, paddle) then
    state.vy = -2
    state.vx = (ball.x + 3 - paddle.x - 24) / 8
  end
  for _, brick in ipairs(bricks) do
    if brick.visible and hit(ball, brick) then
      brick.visible = false
      state.bricks = state.bricks - 1
      state.won = state.bricks == 0
      state.vy = -state.vy
      break
    end
  end
  if ball.y >= screen.h then
    state.lives = state.lives - 1
    state.over = state.lives == 0
    if not state.over then serve() end
  end
  report()
end
