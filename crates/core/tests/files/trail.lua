local shared = require("shared")
local Trail = {}
state.steps = 0

function Trail.update()
  if shared.ticks % 5 ~= 0 then return end
  state.steps = state.steps + 1
  local walker = entities.walker
  create("step" .. state.steps, { x = walker.x + math.random(-3, 3), y = walker.y, w = 2, h = 2 })
  if state.steps > 10 then remove(entities["step" .. state.steps - 10]) end
end

return Trail
