-- Puts pictures on the map, with their feet at a place.
local art = require("art")
local P = { art = art, DOWN = 0.669, BLUE = "#3b79f8", RED = "#f04026" }

local made = 0
local function spot(sprite, x, y, more)
  local a, size = art[sprite], more.scale or 1
  return { x = x - a.x * size, y = y - a.y * size, w = a.w * size, h = a.h * size, frame = more.frame or 0, layer = more.layer or math.floor(y), color = more.color }
end
-- Something that moves, or that people can walk behind. `more` may have a color, name, frame,
-- layer and scale. What stands further down covers what is behind it.
function P.put(sprite, x, y, more)
  more = more or {}
  local fields = spot(sprite, x, y, more)
  fields.sprite = sprite
  made = made + 1
  return create(more.name or (sprite .. "_" .. made), fields)
end
-- Something flat that never moves. Returns its number for `remove`.
function P.lay(sprite, x, y, more) return place(sprite, spot(sprite, x, y, more or {})) end

-- Smoke, flames and flashes that go away by themselves. `each` is the ticks of a picture.
function P.start() state.puffs = {} end
function P.puff(sprite, x, y, more)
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
