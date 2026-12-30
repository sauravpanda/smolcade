-- Plays Shooter or Kettle Clash roughly as a hand does: it decides a few times a second, and its
-- pointer glides to where it aims and trembles. Not a person: it stands in for one to measure links.
-- `skill` is "keys" (buttons only), "touch" (short touches) or "mouse" (the button held all the time).
local way = "none"
local think, menu = 0, 0
local x, y = 160, 90
local aim_x, aim_y, pause = 160, 90, 0
local arena -- true in Kettle Clash. This file is read before the game has started

local function nearest_enemy()
  local best, found = 1e9, nil
  for name, e in pairs(entities) do
    if name:find("^enemy") then
      local d = (e.x - entities.player.x) ^ 2 + (e.y - entities.player.y) ^ 2
      if d < best then best, found = d, e end
    end
  end
  return found, best
end

local WAYS = { "left", "right", "up", "down", "left+up", "right+up", "left+down", "right+down", "none" }

local function decide()
  way = WAYS[math.random(#WAYS)]
  if arena then
    local foe = state.match.sides[2]
    aim_x, aim_y = 240 + foe.x + math.random(-8, 8), 190 + foe.y + math.random(-8, 8)
    think = math.random(12, 40)
    return
  end
  local enemy, distance = nearest_enemy()
  think = math.random(10, 30)
  if not enemy then return end
  aim_x, aim_y = enemy.x + math.random(0, 10), enemy.y + math.random(0, 10)
  if distance < 70 ^ 2 then
    way = (enemy.x > entities.player.x and "left" or "right") .. (enemy.y > entities.player.y and "+up" or "+down")
  end
end

function play()
  arena = state.chosen ~= nil
  if arena and state.screen == "menu" then
    -- First "you" on the left, then FIGHT.
    menu = menu + 1
    if menu == 1 then return "none", 40 end
    if menu % 2 == 0 then return state.chosen[1] == "you" and "a" or "left", 5 end
    return "none", 12
  end
  if arena and state.match.over or not arena and state.over then
    if menu < 200 then menu = 200 return "none", 100 end
    menu = 100
    return "a", 6
  end
  if think <= 0 then decide() end
  think = think - 1
  local held = way == "none" and "" or "+" .. way
  if skill == "keys" then
    if think % 20 < 14 then held = held .. "+a" end
    return held == "" and "none" or held:sub(2), 1
  end
  if skill == "touch" then
    pause = pause - 1
    if pause < -18 then pause = math.random(6, 16) end
    if pause == 0 then x, y = aim_x, aim_y end
    if pause > 0 then return held == "" and "none" or held:sub(2), 1 end
  end
  local dx, dy = aim_x - x, aim_y - y
  local far = math.abs(dx) + math.abs(dy)
  local shake = far > 3 and 0.8 or 0.15
  x = math.max(0, math.min(screen.w, x + dx * 0.16 + (math.random() - 0.5) * shake * 2))
  y = math.max(0, math.min(screen.h, y + dy * 0.16 + (math.random() - 0.5) * shake * 2))
  return ("@%.0f,%.0f"):format(x, y) .. held, 1
end
