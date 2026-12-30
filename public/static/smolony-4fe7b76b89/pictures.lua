-- Puts pictures on the map, with their feet at a place.
local art = require("art")
local P = { art = art }

local made = 0
local function spot(sprite, x, y, more)
  local a, size = art[sprite], more.scale or 1
  return {
    x = x - a.x * size, y = y - a.y * size, w = a.w * size, h = a.h * size,
    frame = more.frame or 0, layer = more.layer or math.floor(y), color = more.color,
    vx = more.vx, vy = more.vy,
  }
end

-- Something that moves, or that people can walk behind. `more` may have a color, name, frame,
-- layer, scale, vx and vy. What stands further down covers what is behind it.
function P.put(sprite, x, y, more)
  more = more or {}
  local fields = spot(sprite, x, y, more)
  fields.sprite = sprite
  made = made + 1
  return create(more.name or (sprite .. "_" .. made), fields)
end

-- Something flat that never moves. Returns its number for `remove`.
function P.lay(sprite, x, y, more) return place(sprite, spot(sprite, x, y, more or {})) end
return P
