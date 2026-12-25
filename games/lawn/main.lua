-- Arrows drive the mower. `a` sows grass where the mower stands.
local mower, score = entities.mower, entities.score
local SPEED = 2
state.mowed, state.grown = 0, 0

local function grow(x, y)
  state.grown = state.grown + 1
  return create("grass" .. state.grown, { x = x, y = y, w = 14, h = 14, color = "#2a9d8f" })
end

for row = 0, 7 do
  for column = 0, 15 do grow(32 + column * 16, 36 + row * 16) end
end

local function drive(dx, dy)
  mower.x = math.max(0, math.min(screen.w - mower.w, mower.x + dx))
  mower.y = math.max(0, math.min(screen.h - mower.h, mower.y + dy))
end

function update()
  if input.down("left") then drive(-SPEED, 0) end
  if input.down("right") then drive(SPEED, 0) end
  if input.down("up") then drive(0, -SPEED) end
  if input.down("down") then drive(0, SPEED) end
  for name, e in pairs(entities) do
    if name:find("^grass") and hit(e, mower) then
      remove(e)
      state.mowed = state.mowed + 1
      emit("mow")
    end
  end
  if input.pressed("a") then grow(mower.x, mower.y) end
  score.text = state.mowed
end
