-- The land of the sample: river, paths, plants and stones. Nothing here moves but the waves.
local P = require("pictures")
local put, random, sin = P.put, math.random, math.sin
local L = { W = 800, H = 720 }

create("land", { x = 0, y = 0, w = L.W, h = L.H, sprite = "grass", layer = -100 })

local RIVER = { { -40, 372 }, { 80, 362 }, { 190, 376 }, { 300, 392 }, { 420, 384 }, { 540, 370 }, { 660, 380 }, { 850, 398 } }
local PATHS = {
  { { 160, 214 }, { 164, 260 }, { 158, 300 }, { 160, 340 } },
  { { 130, 200 }, { 96, 176 }, { 84, 142 } },
  { { 210, 210 }, { 300, 206 }, { 400, 214 }, { 500, 210 }, { 596, 220 } },
  { { 300, 206 }, { 300, 176 }, { 290, 140 } },
  { { 130, 214 }, { 104, 236 }, { 96, 262 } },
  { { 540, 212 }, { 536, 180 }, { 530, 150 } },
  { { 680, 214 }, { 730, 200 }, { 736, 150 } },
  { { 680, 222 }, { 700, 262 }, { 706, 290 } },
}
-- Points along a line, `gap` apart.
local function along(line, gap)
  local points, left = {}, 0
  for i = 2, #line do
    local a, b = line[i - 1], line[i]
    local long = math.sqrt((b[1] - a[1]) ^ 2 + (b[2] - a[2]) ^ 2)
    while left <= long do
      points[#points + 1] = { a[1] + (b[1] - a[1]) * left / long, a[2] + (b[2] - a[2]) * left / long }
      left = left + gap
    end
    left = left - long
  end
  return points
end
-- Rounds the corners of a line.
local function curved(line)
  for _ = 1, 3 do
    local new = { line[1] }
    for i = 1, #line - 1 do
      local a, b = line[i], line[i + 1]
      if i > 1 then new[#new + 1] = { a[1] * 0.75 + b[1] * 0.25, a[2] * 0.75 + b[2] * 0.25 } end
      if i < #line - 1 then new[#new + 1] = { a[1] * 0.25 + b[1] * 0.75, a[2] * 0.25 + b[2] * 0.75 } end
    end
    new[#new + 1] = line[#line]
    line = new
  end
  return line
end
RIVER = curved(RIVER)
for i, path in ipairs(PATHS) do PATHS[i] = curved(path) end

local taken = {} -- places where no plant may grow: x, y and how far around
function L.take(x, y, far) taken[#taken + 1] = { x, y, far } end
local function free(x, y, room)
  for _, t in ipairs(taken) do
    if (x - t[1]) ^ 2 + ((y - t[2]) / 0.75) ^ 2 < (t[3] + room) ^ 2 then return false end
  end
  return true
end

local water = along(RIVER, 25)
for i, layer in ipairs({ "bank", "earth", "foam", "shallow", "deep" }) do
  for k, p in ipairs(water) do
    -- The water lies lower than the grass, so the far bank shows and the near one hides it.
    put(layer, p[1] + 3 * sin(k * 2.3), p[2] + (i <= 2 and 0 or 2.5), { frame = k % 3, layer = -90 + i, scale = 1 + 0.1 * sin(k * 1.7) })
  end
end
for _, p in ipairs(water) do L.take(p[1], p[2], 46) end
for _, path in ipairs(PATHS) do
  for _, p in ipairs(along(path, 9)) do
    put("dirt", p[1] + random(-2, 2), p[2] + random(-1, 1), { frame = random(0, 5), layer = -60, scale = 0.64 + random() * 0.24 })
    L.take(p[1], p[2], 10)
  end
end
-- Bare earth around a building, where people walk.
function L.yard(x, y, far)
  for i = 1, 4 do put("dirt", x + (i - 2.5) * far * 0.5, y + random(1, 6) + (i % 2) * far * 0.2, { frame = i % 6, layer = -61, scale = far / 34 }) end
  L.take(x, y, far)
end

local KINDS = { "oak1", "pine1", "oak2", "pine2", "birch", "oak1", "pine1", "oak2", "oak3" }
local WOODS = { { 70, 34, 70, 7 }, { 230, 30, 60, 6 }, { 380, 26, 60, 6 }, { 470, 60, 30, 3 }, { 640, 30, 80, 8 }, { 776, 60, 26, 4 }, { 420, 320, 60, 5 }, { 786, 220, 12, 2 }, { 20, 330, 20, 2 }, { 250, 328, 24, 2 }, { 510, 336, 24, 2 }, { 740, 452, 50, 3 } }
-- Plants fill what the buildings and people leave free.
function L.plant()
  for i, wood in ipairs(WOODS) do
    local x, y, far, count = table.unpack(wood)
    for _ = 1, count do
      for _ = 1, 30 do
        local a, r = random() * 6.283, far * math.sqrt(random())
        local tx, ty = x + math.cos(a) * r, y + sin(a) * r * 0.6
        if ty > 16 and free(tx, ty, 7) then
          put(KINDS[random(1, #KINDS)], tx, ty, { scale = 0.85 + random() * 0.3 })
          L.take(tx, ty, 6)
          break
        end
      end
    end
    put("meadow", x, y, { frame = i % 2 == 0 and 1 or 3, layer = -91, scale = math.max(0.7, far / 38) })
  end
  for i = 1, 26 do put("meadow", random(0, L.W), random(0, L.H), { frame = i % 4, layer = -92, scale = 0.6 + random() * 0.6 }) end
  for i = 1, 15 do
    -- Tufts and flowers grow in small groups.
    local x, y, kind = random(6, L.W - 6), random(8, 410), i % 6
    for _ = 1, 4 do
      local tx, ty = x + random(-15, 15), y + random(-9, 9)
      if free(tx, ty, 0) then put("tuft", tx, ty, { frame = random() < 0.6 and kind or 4 * random(0, 1), scale = 0.8 + random() * 0.5 }) end
    end
  end
  for i, p in ipairs(along(RIVER, 34)) do
    if math.abs(p[1] - 162) > 40 then
      put(i % 5 == 0 and "pebbles" or "reeds", p[1] + random(-6, 6), p[2] + (i % 3 == 0 and 26 or -27) + random(-2, 2), { frame = i % 2 })
    end
  end
  state.ripples = {}
  for i, p in ipairs(along(RIVER, 24)) do
    local e = put("ripple", p[1] + random(-5, 5), p[2] + (i % 3 - 1) * 14 + random(-3, 3), { layer = -80 })
    state.ripples[i] = { e = e, kind = i % 2, phase = random(0, 159) }
  end
end
function L.update()
  for _, r in ipairs(state.ripples) do r.e.frame = r.kind * 8 + (state.tick + r.phase) // 20 % 8 end
end
return L
