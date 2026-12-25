local player = entities.player
local cars = { entities.car1, entities.car2, entities.car3, entities.car4 }
local SPEEDS = { 1, -1.5, 2, -2.5 }

local function home()
  player.x, player.y = 152, 162
end

local function start()
  home()
  for i, car in ipairs(cars) do car.x = SPEEDS[i] > 0 and 0 or 288 end
  state.score, state.lives, state.over = 0, 3, false
end

local function report()
  state.player_x, state.player_y = player.x, player.y
  state.cars_x = { cars[1].x, cars[2].x, cars[3].x, cars[4].x }
  entities.score.text = state.score
end

local function hop(dx, dy)
  local x, y = player.x + dx, player.y + dy
  if x >= 0 and x <= screen.w - 16 and y >= 0 and y <= screen.h - 16 then
    player.x, player.y = x, y
  end
end

start()

function update()
  if state.over then
    if input.pressed("a") then start() end
    return report()
  end
  if input.pressed("up") then hop(0, -20) end
  if input.pressed("down") then hop(0, 20) end
  if input.pressed("left") then hop(-20, 0) end
  if input.pressed("right") then hop(20, 0) end
  if player.y <= 2 then
    state.score = state.score + 1
    home()
  end
  for i, car in ipairs(cars) do
    car.x = car.x + SPEEDS[i]
    if car.x >= screen.w and SPEEDS[i] > 0 then car.x = -32 end
    if car.x <= -32 and SPEEDS[i] < 0 then car.x = screen.w end
    if hit(car, player) then
      state.lives = state.lives - 1
      state.over = state.lives == 0
      if state.over then break end
      home()
    end
  end
  report()
end
