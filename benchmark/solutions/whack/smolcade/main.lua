local mole = entities.mole

local function move()
  local next_hole = math.random(1, 8)
  if next_hole >= state.mole then next_hole = next_hole + 1 end
  state.mole, state.stay = next_hole, 60
end

local function start()
  state.mole, state.stay = math.random(1, 9), 60
  state.score, state.misses = 0, 0
  state.ticks_left, state.over = 1200, false
end

local function touch(x, y)
  if x >= mole.x and x < mole.x + mole.w and y >= mole.y and y < mole.y + mole.h then
    state.score = state.score + 1
    move()
  else
    state.misses = state.misses + 1
  end
end

local function place()
  mole.x = 67 + 80 * ((state.mole - 1) % 3)
  mole.y = 27 + 50 * ((state.mole - 1) // 3)
end

start()
place()
state.touching = false

function update()
  local x, y = input.pointer()
  if state.over then
    if input.pressed("a") then start() end
  else
    if x and not state.touching then touch(x, y) end
    state.stay = state.stay - 1
    if state.stay == 0 then move() end
    state.ticks_left = state.ticks_left - 1
    state.over = state.ticks_left == 0
  end
  state.touching = x ~= nil
  place()
  state.seconds_left = (state.ticks_left + 59) // 60
  entities.score.text = state.score
  entities.time.text = state.seconds_left
end
