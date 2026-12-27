-- A map of still pictures, eight screens large. Arrows walk, and trees in the way are cut
-- down. Each leaves a small flag, and now and then a new tree grows.
local W, H = 640, 360
local man = entities.man
state.trees, state.cut = {}, 0

place("grass", { x = 0, y = 0, w = W, h = H, layer = -1 })

local function grow()
  local x, y = math.random(0, W - 16), math.random(0, H - 16)
  local picture = place("tree", { x = x, y = y, w = 16, h = 16, layer = y })
  table.insert(state.trees, { x = x, y = y, picture = picture })
end
for _ = 1, 300 do grow() end

function update()
  man.vx = (input.down("right") and 2 or 0) - (input.down("left") and 2 or 0)
  man.vy = (input.down("down") and 2 or 0) - (input.down("up") and 2 or 0)
  man.x, man.y = math.max(0, math.min(W - 10, man.x)), math.max(0, math.min(H - 11, man.y))
  for i = #state.trees, 1, -1 do
    local t = state.trees[i]
    if math.abs(t.x + 3 - man.x) < 6 and math.abs(t.y + 4 - man.y) < 6 then
      remove(t.picture)
      place("flag", { x = t.x, y = t.y, w = 10, h = 11, layer = t.y, color = state.cut % 2 == 0 and "#c03030" or "#2f5fd0" })
      table.remove(state.trees, i)
      state.cut = state.cut + 1
      emit("cut")
    end
  end
  if math.random(60) == 1 then grow() end
  camera.x = math.max(0, math.min(W - screen.w, man.x - 75))
  camera.y = math.max(0, math.min(H - screen.h, man.y - 40))
end
