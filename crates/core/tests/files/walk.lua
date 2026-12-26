local shared = require("shared")
local walker = entities.walker
local Walk = {}

function Walk.update()
  local speed = shared.speed + math.sin(shared.ticks / 10)
  if input.down("left") then walker.x = walker.x - speed end
  if input.down("right") then walker.x = walker.x + speed end
  if input.down("up") then walker.y = walker.y - speed end
  if input.down("down") then walker.y = walker.y + speed end
end

return Walk
