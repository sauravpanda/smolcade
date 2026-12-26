-- A world of 4 by 4 screens with 60 units. Buttons move the view, `a` changes the zoom.
-- A touch in the world sends all units there, unless it is on the bar.
local WORLD_W, WORLD_H = 1280, 720
local units = {}
state.goal_x, state.goal_y, state.orders, state.presses = 640, 360, 0, 0

for i = 1, 60 do
  units[i] = create("unit" .. i, {
    x = math.random(0, WORLD_W - 16), y = math.random(0, WORLD_H - 16), w = 16, h = 16, sprite = "unit",
  })
end

local function clamp(value, most) return math.max(0, math.min(most, value)) end

local function look(dx, dy)
  camera.x = clamp(camera.x + dx, WORLD_W - screen.w / camera.zoom)
  camera.y = clamp(camera.y + dy, WORLD_H - screen.h / camera.zoom)
end

local was_down = false
local function touch()
  local x, y = input.pointer()
  local pressed = x and not was_down
  was_down = x ~= nil
  if not pressed then return end
  local finger = entities.finger
  finger.x, finger.y = x, y
  if hit(finger, entities.button) then state.presses = state.presses + 1 end
  if not hit(finger, entities.bar) then
    state.goal_x, state.goal_y = input.world_pointer()
    state.orders = state.orders + 1
  end
end

function update()
  if input.down("left") then look(-3.7, 0) end
  if input.down("right") then look(3.7, 0) end
  if input.down("up") then look(0, -3.7) end
  if input.down("down") then look(0, 3.7) end
  if input.pressed("a") then
    camera.zoom = camera.zoom == 1 and 2 or camera.zoom == 2 and 0.75 or 1
    look(0, 0)
  end
  touch()
  for i, unit in ipairs(units) do
    local dx, dy = state.goal_x + i % 10 * 18 - unit.x, state.goal_y + i // 10 * 18 - unit.y
    local far = math.sqrt(dx * dx + dy * dy)
    if far > 2 then
      unit.x, unit.y = unit.x + dx / far * 1.3, unit.y + dy / far * 1.3
      unit.frame = i % 2
    end
  end
end
