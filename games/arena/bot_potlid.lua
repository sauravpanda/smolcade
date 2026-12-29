-- Potlid: closes its lid when a drop is near, which wins back steam, and shoots when none is.
local function think(view)
  local me, foe = view.me, view.foe
  local dx, dy, far = view.way(foe.x, foe.y)
  local clear = view.clear(foe.x, foe.y)
  local answer = { aim = { foe.x, foe.y } }

  -- The nearest drop that flies towards us.
  local drop, near
  for _, d in ipairs(view.shots) do
    local x, y = me.x - d.x, me.y - d.y
    local along = (x * d.vx + y * d.vy) / 4.6 -- how far it still flies until it is beside us
    local beside = math.abs(x * d.vy - y * d.vx) / 4.6 -- and how far beside us that is
    if along > -10 and beside < 20 and (not near or along < near) then drop, near = d, along end
  end

  -- Someone who dashes at us would crack the lid: step aside.
  if (foe.state == "winding" or foe.state == "dashing") and far < 120 then
    answer.move = { -dy, dx }
  elseif drop and near < 84 then
    answer.act = "shield"
    answer.aim = { drop.x, drop.y }
    answer.move = { dx, dy }
  else
    if far > 85 or not clear then answer.move = { dx, dy } end
    if clear and me.can_shoot and me.steam > 25 then answer.act = "shoot" end
  end
  return answer
end

return { name = "Potlid", about = "Hides behind its lid and waits for its chance.", think = think }
