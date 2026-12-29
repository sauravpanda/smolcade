-- Collects every coin on a fixed way. Each step is where to walk, and for a jump also how high
-- the feet have to be before it walks, so that it does not hit its head.
local player = entities.player
local way = {
  { 28 }, { 60, 131 }, { 76 }, { 122, 131 }, { 214 }, { 250, 99 }, { 276 }, { 306 },
  { 288 }, { 252 }, { 236, 139 }, { 218 }, { 178 }, { 122, 163 },
}
local at = 1
local jumped = false

function play()
  local step = way[at]
  if not step or state.over then return "none", 60 end
  local x, feet = step[1], step[2]
  local enemy = exists("enemy") and entities.enemy
  if enemy and state.grounded and player.y + player.h == enemy.y + enemy.h then
    -- Jumps so that it comes down on the enemy, which walks on meanwhile.
    local gap = enemy.x - player.x + state.enemy_vx * 33
    if gap > 0 and gap < 52 then return "right+up", 2 end
  end
  if math.abs(player.x - x) < 1.5 and state.grounded and (jumped or not feet) then
    at, jumped = at + 1, false
    return "none", 1
  end
  if feet and not jumped then
    jumped = true
    return "up", 2
  end
  if feet and player.y + player.h > feet and state.vy < 0 or math.abs(player.x - x) < 1.5 then return "none", 1 end
  return player.x < x and "right" or "left", 1
end
