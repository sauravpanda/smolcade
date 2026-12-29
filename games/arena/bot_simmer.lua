-- Simmer: walks up to the other kettle and shoots at it. The simplest bot that works.
local function think(view)
  local me, foe = view.me, view.foe
  local dx, dy, far = view.way(foe.x, foe.y)
  local answer = { aim = { foe.x, foe.y } }
  if far > 90 or not view.clear(foe.x, foe.y) then answer.move = { dx, dy } end
  if me.can_shoot and view.clear(foe.x, foe.y) then answer.act = "shoot" end
  return answer
end

return { name = "Simmer", about = "Walks up and shoots. That is all.", think = think }
