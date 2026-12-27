-- Puts pictures on the map, with their feet at a place.
local art = require("art")
local P = { art = art, DOWN = 0.669, BLUE = "#3b79f8", RED = "#f04026" }

local names, made = {}, 0
-- `more` may have a color, name, frame, layer and scale. What stands further down covers what
-- is behind it.
function P.put(sprite, x, y, more)
  more = more or {}
  local a, size = art[sprite], more.scale or 1
  names[sprite] = (names[sprite] or 0) + 1
  return create(more.name or (sprite .. "_" .. names[sprite]), {
    x = x - a.x * size, y = y - a.y * size, w = a.w * size, h = a.h * size,
    sprite = sprite, frame = more.frame or 0, layer = more.layer or math.floor(y), color = more.color,
  })
end

-- Smoke, flames and flashes that go away by themselves. `each` is the ticks of a picture.
state.puffs = {}
function P.puff(sprite, x, y, more)
  made = made + 1
  more.name = "puff" .. made
  local first = more.first or 0
  more.frame = first
  local e = P.put(sprite, x, y, more)
  e.vx, e.vy = more.vx or 0, more.vy or 0
  state.puffs[#state.puffs + 1] = { e = e, age = 0, frames = more.frames, each = more.each, first = first }
end
function P.update_puffs()
  local kept = {}
  for _, p in ipairs(state.puffs) do
    p.age = p.age + 1
    local frame = p.age // p.each
    if frame >= p.frames then
      remove(p.e)
    else
      p.e.frame = p.first + frame
      kept[#kept + 1] = p
    end
  end
  state.puffs = kept
end
return P
