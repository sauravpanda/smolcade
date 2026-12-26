-- One settlement of Smolony in the new rendered look. Nothing to win here: it shows people,
-- buildings, land and a skirmish, with the camera close. Drag to look around, `a` to zoom.
local art = require("art")

local WORLD_W, WORLD_H = 640, 400
local DOWN = 0.669 -- the camera looks down at 42 degrees, so steps up the screen look shorter
local random, floor, sin = math.random, math.floor, math.sin

-- ---- Placing pictures

local names = {}
-- Puts the foot of a picture at x, y. What stands further down covers what is behind it.
local function put(sprite, x, y, more)
  more = more or {}
  local a, size = art[sprite:gsub("_blue$", ""):gsub("_red$", "")], more.scale or 1
  names[sprite] = (names[sprite] or 0) + 1
  return create(more.name or (sprite .. "_" .. names[sprite]), {
    x = x - a.x * size, y = y - a.y * size, w = a.w * size, h = a.h * size,
    sprite = sprite, frame = more.frame or 0, layer = more.layer or floor(y),
  })
end

-- ---- The land

create("land", { x = 0, y = 0, w = WORLD_W, h = WORLD_H, sprite = "grass", layer = -100 })

local RIVER = { { -40, 334 }, { 80, 326 }, { 170, 338 }, { 260, 354 }, { 350, 350 }, { 440, 336 }, { 530, 340 }, { 690, 362 } }
local PATHS = {
  { { 286, 214 }, { 274, 248 }, { 254, 276 }, { 249, 304 } },
  { { 250, 204 }, { 208, 186 }, { 160, 170 }, { 104, 134 } },
  { { 340, 210 }, { 400, 200 }, { 470, 196 }, { 550, 210 }, { 670, 214 } },
  { { 398, 200 }, { 420, 168 }, { 414, 124 } },
  { { 226, 214 }, { 180, 244 }, { 138, 276 } },
  { { 484, 196 }, { 486, 168 } },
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
local function take(x, y, far) taken[#taken + 1] = { x, y, far } end
local function free(x, y, room)
  for _, t in ipairs(taken) do
    if (x - t[1]) ^ 2 + ((y - t[2]) / 0.75) ^ 2 < (t[3] + room) ^ 2 then return false end
  end
  return true
end

local water = along(RIVER, 20)
for i, layer in ipairs({ "bank", "earth", "foam", "shallow", "deep" }) do
  for k, p in ipairs(water) do
    local grow = 1 + 0.1 * sin(k * 1.7)
    -- The water lies lower than the grass, so the far bank shows and the near one hides it.
    put(layer, p[1] + 3 * sin(k * 2.3), p[2] + ((i == 1 or i == 2) and 0 or 2.5), { frame = k % 3, layer = -90 + i, scale = grow })
  end
end
for _, p in ipairs(water) do take(p[1], p[2], 44) end
for _, path in ipairs(PATHS) do
  for _, p in ipairs(along(path, 8)) do
    put("dirt", p[1] + random(-2, 2), p[2] + random(-1, 1), { frame = random(0, 5), layer = -60, scale = 0.55 + random() * 0.22 })
    take(p[1], p[2], 9)
  end
end

-- ---- Buildings and things

put("cobble", 292, 200, { layer = -55, scale = 1.12 })
take(292, 200, 74)
for _, b in ipairs({
  { "town", 296, 152, 52 }, { "house", 178, 126, 34 }, { "cabin", 418, 106, 34 }, { "house", 128, 244, 34 },
  { "blockhouse", 500, 126, 40 }, { "mill", 92, 92, 26 }, { "field", 58, 196, 42 },
}) do
  put(b[1], b[2], b[3])
  take(b[2], b[3], b[4])
  -- Bare earth where people walk around the walls.
  if b[1] ~= "field" and b[1] ~= "town" then
    for i = 1, 5 do put("dirt", b[2] + (i - 3) * b[4] * 0.36, b[3] + random(1, 6) + (i % 2) * b[4] * 0.2, { frame = i % 6, layer = -61, scale = b[4] / 36 }) end
  end
end
for _, b in ipairs({
  { "palisade", 553, 141, 26 }, { "palisade", 600, 156, 26 }, { "garden", 184, 158, 15 }, { "garden", 66, 256, 16 }, { "well", 352, 226, 8 }, { "stall", 228, 234, 14 }, { "cart", 204, 206, 12 }, { "cannon", 566, 184, 12 }, { "cannon", 572, 246, 12 },
  { "logpile", 402, 262, 14 }, { "stump", 424, 282, 5 }, { "stump", 440, 246, 5 }, { "gold", 352, 276, 14 }, { "rocks3", 584, 60, 24 }, { "rocks2", 24, 140, 12 },
  { "rocks1", 598, 282, 16 }, { "rocks2", 236, 78, 12 }, { "rocks1", 320, 392, 16 }, { "berries", 380, 52, 10 }, { "berries", 398, 62, 10 }, { "berries", 368, 66, 10 },
  { "bush", 214, 142, 8 }, { "bush", 350, 160, 8 }, { "bush", 452, 128, 8 }, { "bush", 160, 262, 8 },
}) do
  put(b[1], b[2], b[3])
  take(b[2], b[3], b[4])
end
for i = 0, 3 do put("fence", 26 + i * 20, 168) end
for i = 0, 2 do put("fence", 26 + i * 20, 232) end
for i = 0, 2 do put("fenceside", 14, 180 + i * 18) end
put("jetty", 252, 324, { layer = 300 })
put("boat", 288, 340)
for i, x in ipairs({ 254, 338, 526 }) do put("flag", x, ({ 216, 214, 172 })[i], { name = "flag" .. i }) end
local sails = put("sails", 92 - 10.6 * 0.435, 92 + 10.6 * 0.9 * DOWN - 39 * 0.743, { layer = 104, name = "sails" })

take(430, 270, 13)
take(488, 288, 13)

-- ---- Plants. Woods stand in groups, so that open land stays open.

local WOODS = { { 230, 36, 60, 9 }, { 330, 26, 44, 6 }, { 480, 40, 60, 9 }, { 610, 60, 40, 7 }, { 20, 40, 34, 5 }, { 466, 268, 34, 6 }, { 606, 300, 26, 4 }, { 40, 276, 34, 4 }, { 120, 398, 70, 5 }, { 470, 402, 90, 7 }, { 630, 172, 3, 1 } }
local KINDS = { "oak1", "pine1", "oak2", "pine2", "birch", "oak1", "pine1", "oak2", "oak3" }
for i, wood in ipairs(WOODS) do
  local x, y, far, count = table.unpack(wood)
  for _ = 1, count do
    for _ = 1, 30 do
      local a, r = random() * 6.283, far * math.sqrt(random())
      local tx, ty = x + math.cos(a) * r, y + sin(a) * r * 0.7
      if ty > 16 and free(tx, ty, 7) then
        put(KINDS[random(1, #KINDS)], tx, ty, { scale = 0.85 + random() * 0.3 })
        take(tx, ty, 6)
        break
      end
    end
  end
  put("meadow", x, y, { frame = i % 2 == 0 and 1 or 3, layer = -91, scale = math.max(0.7, far / 38) })
end
for i = 1, 30 do put("meadow", random(0, WORLD_W), random(0, WORLD_H), { frame = i % 4, layer = -92, scale = 0.6 + random() * 0.6 }) end
for i = 1, 40 do
  -- Tufts and flowers grow in small groups.
  local x, y, kind = random(6, WORLD_W - 6), random(8, WORLD_H - 4), i % 6
  for _ = 1, 5 do
    local tx, ty = x + random(-15, 15), y + random(-9, 9)
    if free(tx, ty, 0) then put("tuft", tx, ty, { frame = random() < 0.6 and kind or 4 * random(0, 1), scale = 0.8 + random() * 0.5 }) end
  end
end
for _, path in ipairs(PATHS) do
  for i, p in ipairs(along(path, 13)) do
    if random() < 0.55 then
      local side = random() < 0.5 and -1 or 1
      put(i % 4 == 0 and "pebbles" or "tuft", p[1] + random(-7, 7), p[2] + side * random(6, 10), { frame = i % 4 == 0 and i % 8 // 4 or random(0, 1) * 4, scale = 0.6 + random() * 0.5 })
    end
  end
end
for i, p in ipairs(along(RIVER, 34)) do
  if math.abs(p[1] - 262) > 40 then
    local side = i % 3 == 0 and 25 or -26
    put(i % 4 == 0 and "rocks1" or "reeds", p[1] + random(-6, 6), p[2] + side + random(-2, 2), { frame = i % 4 == 0 and 0 or i % 2, scale = i % 4 == 0 and 0.6 or 1 })
  end
end

state.ripples = {}
for i, p in ipairs(along(RIVER, 15)) do
  local e = put("ripple", p[1] + random(-5, 5), p[2] + (i % 3 - 1) * 14 + random(-3, 3), { layer = -80 })
  state.ripples[i] = { e = e, kind = i % 2, phase = random(0, 159) }
end

-- ---- People

state.tick, state.people, state.puffs = 0, {}, {}
state.made = 0

local function person(sprite, x, y, more)
  state.made = state.made + 1
  local p = { sprite = sprite, x = x, y = y, way = more.way or 0, steps = random() * 8, speed = more.speed or 0.17, act = "stand", since = 0 }
  for k, v in pairs(more) do p[k] = v end
  p.e = put(sprite .. "_walk" .. (p.team or ""), x, y, { name = "person" .. state.made })
  state.people[state.made] = p
  return p
end

-- Shows one picture of an action, for the way that the person looks.
local function show(p, action, row, columns, column)
  local name, a = p.sprite .. "_" .. action, art[p.sprite .. "_" .. action]
  local e = p.e
  name = name .. (p.team or "")
  if e.sprite ~= name then e.sprite = name end
  e.frame = row * columns + column
  e.x, e.y, e.w, e.h, e.layer = p.x - a.x, p.y - a.y, a.w, a.h, floor(p.y)
end

-- Walks towards a point. True when there.
local function walk(p, x, y)
  local dx, dy = x - p.x, y - p.y
  local ground = math.sqrt(dx * dx + (dy / DOWN) ^ 2)
  if ground <= p.speed then
    p.x, p.y = x, y
    show(p, "walk", p.way, 9, 8)
    return true
  end
  local k = p.speed / ground
  p.x, p.y = p.x + dx * k, p.y + dy * k
  -- Eight pictures for the 11.2 units of two steps, so that feet do not slide.
  p.steps = (p.steps + p.speed * 8 / 11.2) % 8
  p.way = floor(math.atan(dy, dx) / (math.pi / 4) + 0.5) % 8
  show(p, "walk", p.way, 9, floor(p.steps))
  return false
end

-- Villagers go around their own round of places, and rest a little at each.
local ROUNDS = {
  { "settler", { 248, 214 }, { 254, 270 }, { 250, 304 }, { 262, 262 }, { 318, 222 } },
  { "woman", { 342, 234 }, { 262, 236 }, { 206, 188 }, { 160, 172 }, { 226, 206 } },
  { "woman", { 150, 172 }, { 106, 138 }, { 100, 170 }, { 112, 142 }, { 200, 184 } },
  { "settler", { 98, 206 }, { 98, 176 }, { 110, 146 }, { 180, 182 }, { 110, 150 } },
  { "settler", { 412, 246 }, { 400, 204 }, { 330, 214 }, { 398, 200 } },
  { "woman", { 416, 144 }, { 402, 196 }, { 340, 216 }, { 300, 226 }, { 398, 198 } },
  { "settler", { 146, 268 }, { 190, 240 }, { 238, 250 }, { 184, 246 } },
  { "woman", { 256, 238 }, { 300, 214 }, { 282, 246 } },
}
for _, r in ipairs(ROUNDS) do
  local stops = {}
  for i = 2, #r do stops[i - 1] = r[i] end
  person(r[1], stops[1][1], stops[1][2], { job = "round", stops = stops, stop = 2, rest = random(1, 90) })
end
-- Three soldiers march behind each other.
for i = 0, 2 do
  person("musketeer", 330 + i * 13, 206, { team = "_blue", job = "round", stops = { { 262, 212 }, { 310, 232 }, { 400, 204 }, { 470, 196 }, { 400, 204 } }, stop = 1, rest = 0, march = true, speed = 0.2, steps = 0 })
end
person("settler", 430, 270, { job = "chop", way = 0 })
person("settler", 488, 288, { job = "chop", way = 4 })
put("oak2", 445, 270)
put("pine2", 472, 287)

local work = {}
function work.round(p)
  if p.rest > 0 then
    p.rest = p.rest - 1
    show(p, "walk", p.way, 9, 8)
  elseif walk(p, p.stops[p.stop][1], p.stops[p.stop][2]) then
    p.stop = p.stop % #p.stops + 1
    p.rest = p.march and 0 or random(40, 160)
  end
end
-- How long each picture of a blow, a shot and a fall stays.
local CHOP, FIRE, FALL = { 9, 14, 5, 4, 16, 10 }, { 14, 46, 10, 18, 44, 44 }, { 6, 8, 8, 7, 420, 30, 30 }
local function picture(times, t)
  for i, long in ipairs(times) do
    if t < long then return i - 1 end
    t = t - long
  end
end
function work.chop(p)
  local k = picture(CHOP, p.since)
  if not k then p.since, k = 0, 0 end
  if k == 4 and p.since == 32 then emit("chop") end
  show(p, "chop", p.way // 4, 6, k)
  p.since = p.since + 1
end

local function puff(sprite, frames, each, x, y, vx, vy, layer, first)
  state.made = state.made + 1
  local e = put(sprite, x, y, { name = "puff" .. state.made, layer = layer, frame = first })
  e.vx, e.vy = vx, vy
  state.puffs[state.made] = { e = e, age = 0, frames = frames, each = each, first = first or 0 }
end

-- ---- The skirmish. Blue holds a line in front of its blockhouse, red comes down the road.

local POSTS = { { 520, 192 }, { 526, 206 }, { 520, 220 }, { 527, 234 }, { 520, 248 } }
local FRONT = { { 594, 196 }, { 600, 210 }, { 594, 224 }, { 600, 238 } }
state.red_at = 1

local function soldier(team, x, y, post) return person("musketeer", x, y, { team = team, job = "fight", post = post, speed = 0.24, health = team == "_blue" and 3 or 2, way = team == "_blue" and 0 or 4 }) end
for i, p in ipairs(POSTS) do soldier("_blue", p[1], p[2], i) end

local function soldiers(team)
  local all = {}
  for i = 1, state.made do
    local p = state.people[i]
    if p and p.team == team and p.job == "fight" and p.act ~= "fall" then all[#all + 1] = p end
  end
  return all
end

local function shoot(p)
  local right = p.way == 0
  local x, y = p.x + (right and 11 or -11), p.y - 10.3
  puff("flash", 2, 3, x + (right and 7 or -7), y, 0, 0, floor(p.y) + 1, right and 0 or 2)
  puff("gunsmoke", 9, 9, x + (right and 5 or -5), y, right and 0.07 or -0.07, -0.05, floor(p.y) + 1)
  emit("shot")
  local others = soldiers(p.team == "_blue" and "_red" or "_blue")
  if #others == 0 then return end
  local target = others[random(1, #others)]
  if random() < (p.team == "_blue" and 0.55 or 0.3) then
    target.health = target.health - 1
    if target.health <= 0 then
      target.act, target.since = "fall", 0
      emit("fall")
    end
  end
end

function work.fight(p, n)
  if p.act == "fall" then
    local k = picture(FALL, p.since)
    if not k then
      remove(p.e)
      state.people[n] = nil
      return
    end
    show(p, "fall", p.way // 4, 7, k)
    p.since = p.since + 1
    return
  end
  local place = (p.team == "_blue" and POSTS or FRONT)[p.post]
  if p.act ~= "fire" and not walk(p, place[1], place[2]) then return end
  p.way = p.team == "_blue" and 0 or 4
  local others = soldiers(p.team == "_blue" and "_red" or "_blue")
  local near = false
  for _, o in ipairs(others) do near = near or math.abs(o.x - p.x) < 90 end
  if p.act ~= "fire" then
    show(p, "walk", p.way, 9, 8)
    if near then
      p.wait = (p.wait or random(1, 60)) - 1
      if p.wait <= 0 then p.act, p.since, p.wait = "fire", 0, nil end
    end
    return
  end
  local k = picture(FIRE, p.since)
  if not k then
    p.act = "stand"
    k = 5
  end
  if p.since == 60 then shoot(p) end
  show(p, "fire", p.way // 4, 6, k)
  p.since = p.since + 1
end

local function skirmish()
  local red, blue = soldiers("_red"), soldiers("_blue")
  if #red == 0 and not state.red_at then state.red_at = state.tick + 900 end
  if state.red_at and state.tick >= state.red_at then
    state.red_at = nil
    for i = 1, #FRONT do soldier("_red", (state.tick < 10 and 636 or 660) + (i % 2) * 14, 204 + i * 5, i) end
  end
  -- Those who fell are replaced from the blockhouse.
  if state.tick % 300 == 0 then
    local held = {}
    for _, p in ipairs(blue) do held[p.post] = true end
    for i = 1, #POSTS do
      if not held[i] then
        soldier("_blue", 490, 156, i)
        break
      end
    end
  end
end

-- ---- The camera: looks at one place after the other, until someone drags it.

local VIEWS = { { 292, 178 }, { 540, 200 }, { 420, 220 }, { 262, 290 }, { 130, 180 } }
local ZOOMS = { 2, 3, 1.6 }
local hint = create("hint", { x = 170, y = 336, w = 300, h = 13, text = "Drag to look around. Press Space to come closer.", color = "#fff6dc", fixed = true, layer = 1000 })
state.camera = { x = 292, y = 178, zoom = 1, view = 1, stay = 420, rest = 0 }

local function look()
  local c = state.camera
  if input.pressed("a") then c.zoom = c.zoom % #ZOOMS + 1 end
  local zoom = camera.zoom + (ZOOMS[c.zoom] - camera.zoom) * 0.12
  if math.abs(zoom - ZOOMS[c.zoom]) < 0.002 then zoom = ZOOMS[c.zoom] end
  local x, y = input.pointer()
  if x then
    if c.from_x then c.x, c.y = c.x - (x - c.from_x) / zoom, c.y - (y - c.from_y) / zoom end
    c.from_x, c.from_y, c.rest = x, y, 300
    hint.visible = false
  else
    c.from_x, c.from_y = nil, nil
    if c.rest > 0 then
      c.rest = c.rest - 1
    else
      local view = VIEWS[c.view]
      local across, down = screen.w / zoom / 2, screen.h / zoom / 2
      view = { math.max(across, math.min(WORLD_W - across, view[1])), math.max(down, math.min(WORLD_H - down, view[2])) }
      local dx, dy = view[1] - c.x, view[2] - c.y
      local far = math.sqrt(dx * dx + dy * dy)
      if far < 3 then
        c.stay = c.stay - 1
        if c.stay <= 0 then c.view, c.stay = c.view % #VIEWS + 1, 360 end
      else
        local step = math.min(0.42, far * 0.012)
        c.x, c.y = c.x + dx / far * step, c.y + dy / far * step
      end
    end
  end
  local w, h = screen.w / zoom / 2, screen.h / zoom / 2
  c.x, c.y = math.max(w, math.min(WORLD_W - w, c.x)), math.max(h, math.min(WORLD_H - h, c.y))
  camera.zoom, camera.x, camera.y = zoom, c.x - w, c.y - h
end
camera.zoom = ZOOMS[1]

-- ---- Every tick

local CHIMNEYS = { { 193.3, 100.5 }, { 403.3, 82 }, { 143.3, 218.5 }, { 277.9, 107 } }

function update()
  state.tick = state.tick + 1
  local t = state.tick
  skirmish()
  for n = 1, state.made do
    local p = state.people[n]
    if p then work[p.job](p, n) end
  end
  for i = 1, 3 do entities["flag" .. i].frame = (t // 7 + i * 3) % 8 end
  sails.frame = t // 9 % 10
  for _, r in ipairs(state.ripples) do r.e.frame = r.kind * 8 + (t + r.phase) // 20 % 8 end
  for i, c in ipairs(CHIMNEYS) do
    if (t + i * 9) % 34 == 0 then puff("smoke", 12, 16, c[1], c[2], 0.05 + 0.03 * random(), -0.13, 420) end
  end
  for n, p in pairs(state.puffs) do
    p.age = p.age + 1
    local frame = p.age // p.each
    if frame >= p.frames then
      remove(p.e)
      state.puffs[n] = nil
    else
      p.e.frame = p.first + frame
    end
  end
  if t == 480 then hint.visible = false end
  look()
end
