local bird, top, bottom = entities.bird, entities.pipe_top, entities.pipe_bottom

local function place(x)
  top.x, bottom.x = x - 15, x - 15
  top.h = state.gap_y - 35
  bottom.y = state.gap_y + 35
  bottom.h = screen.h - bottom.y
  state.pipe_x = x
end

local function new_gap()
  state.gap_y = math.random(55, 125)
end

local function start()
  bird.y = 85
  state.vy, state.score, state.over = 0, 0, false
  new_gap()
  place(335)
end

local function report()
  state.bird_y = bird.y + 5
  entities.score.text = state.score
end

start()

function update()
  if state.over then
    if input.pressed("a") then start() end
    return report()
  end
  state.vy = state.vy + 0.1
  if input.pressed("a") then state.vy = -2.4 end
  bird.y = bird.y + state.vy

  local before = state.pipe_x
  if before <= -15 then
    new_gap()
    place(335)
  else
    place(before - 1.5)
    if before > 60 and state.pipe_x <= 60 then state.score = state.score + 1 end
  end
  if hit(bird, top) or hit(bird, bottom) or bird.y <= 0 or bird.y >= screen.h - 10 then
    state.over = true
  end
  report()
end
