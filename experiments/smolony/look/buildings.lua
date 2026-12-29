-- Buildings with their smoke, flags, fires and sails. Some are built, burn down and are built again.
local P = require("pictures")
local art, random, floor = P.art, math.random, math.floor
local B = {}

local STARTED, HALF, DONE, DAMAGED, RUIN = 0, 1, 2, 3, 4
B.NAMES = { [0] = "started", "half built", "done", "damaged", "ruin" }
function B.start() state.buildings = {} end

-- `stage` is where it begins. With `times` it goes through all stages for so many ticks each.
function B.add(kind, team, x, y, stage, times)
  local b = { kind = kind, team = team, x = x, y = y, stage = -1, times = times, left = times and times[stage + 1], id = #state.buildings + 1, extra = {} }
  -- The town center is never built, so its pictures begin with the finished one.
  b.first = (kind == "town" or kind == "province") and DONE or STARTED
  b.e = P.put(kind, x, y, { color = P[team] })
  state.buildings[b.id] = b
  B.set(b, stage)
  return b
end

function B.set(b, stage)
  for _, e in ipairs(b.extra) do remove(e) end
  b.stage, b.e.frame, b.extra, b.flags, b.fires, b.sails = stage, stage - b.first, {}, {}, {}, nil
  local a = art[b.kind]
  local function more(list, sprite, place, options)
    local e = P.put(sprite, b.x + place[1], b.y + place[2], options)
    list[#list + 1], b.extra[#b.extra + 1] = e, e
    return e
  end
  if stage == DONE or stage == DAMAGED then
    for _, place in ipairs(a.flag or {}) do more(b.flags, "flag", place, { color = P[b.team] }) end
    if a.sails then b.sails = more({}, "sails", a.sails[1], { layer = floor(b.y) + 1 }) end
  end
  if stage == DAMAGED then
    for i, place in ipairs(a.fire) do more(b.fires, "fire", { place[1], place[2] + 2 }, { layer = floor(b.y) + 2, scale = 0.8 + 0.2 * (i % 2) }) end
  end
  emit(b.kind .. " " .. B.NAMES[stage])
end

function B.update()
  local t = state.tick
  for _, b in ipairs(state.buildings) do
    if b.times then
      b.left = b.left - 1
      if b.left <= 0 then
        local next = b.stage == RUIN and b.first or b.stage + 1
        if next == RUIN then
          local foot = art[b.kind].foot
          for i = 1, 14 do P.puff("blacksmoke", b.x + foot[1] + (foot[3] - foot[1]) * random(), b.y + foot[2] + (foot[4] - foot[2]) * random() - 4, { frames = 12, each = 7, scale = 1.6, vy = -0.1, layer = floor(b.y) + 3 + i % 3 }) end
        end
        B.set(b, next)
        b.left = b.times[next + 1]
      end
    end
    for i, e in ipairs(b.flags) do e.frame = (t // 7 + i * 3 + b.id) % 8 end
    for i, e in ipairs(b.fires) do e.frame = (t // 5 + i * 3) % 8 end
    if b.sails then b.sails.frame = t // 9 % 10 end
    if b.stage == DONE and (t + b.id * 9) % 34 == 0 then
      for _, c in ipairs(art[b.kind].smoke or {}) do P.puff("smoke", b.x + c[1], b.y + c[2] - 4, { frames = 12, each = 16, vx = 0.05 + 0.03 * random(), vy = -0.13, layer = floor(b.y) + 60 }) end
    elseif b.stage == DAMAGED and (t + b.id * 7) % 22 == 0 then
      local c = art[b.kind].fire[random(1, 3)]
      P.puff("blacksmoke", b.x + c[1], b.y + c[2] - 10, { frames = 12, each = 14, vx = 0.09, vy = -0.17, scale = 1.2, layer = floor(b.y) + 60 })
    end
  end
end
return B
