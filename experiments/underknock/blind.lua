-- Takes the place of screen.lua when many games are measured. The rules do not depend on the screen:
-- `games.mjs --check` proves that by playing games with and without it.
local Screen = {}
function Screen.fresh() end
function Screen.draw() end
function Screen.pod_at() return screen.w / 2, 210 end
function Screen.shop_at() return nil end
return Screen
