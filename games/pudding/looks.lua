-- Shows the world: sky, hills, ground, things, puddings and dust. It changes nothing of the game.
-- Everything is put again in each tick; what is not put any more is removed.
local Rules = require("rules")
local Course = require("course")
local Art = require("art")
local Looks = {}
local R = Rules.R
local floor, max, min, sin = math.floor, math.max, math.min, math.sin

-- ---- Pictures by name

-- What each entity was told last. Only what changed is told again, which saves most of the time.
local shown, seen = {}, {}
local function put(name, x, y, w, h, layer, sprite, frame, color, fixed, text)
  local was = shown[name]
  if not was then
    was = { e = create(name, { x = x, y = y, w = w, h = h, layer = layer, fixed = fixed or false }), x = x, y = y, w = w, h = h, layer = layer }
    shown[name] = was
  end
  seen[name] = was
  local e = was.e
  if was.x ~= x then e.x = x; was.x = x end
  if was.y ~= y then e.y = y; was.y = y end
  if was.w ~= w then e.w = w; was.w = w end
  if was.h ~= h then e.h = h; was.h = h end
  if was.layer ~= layer then e.layer = layer; was.layer = layer end
  if sprite then
    frame = frame or 0
    if was.sprite ~= sprite then e.sprite = sprite; was.sprite = sprite; was.frame = 0 end
    if was.frame ~= frame then e.frame = frame; was.frame = frame end
  end
  if color and was.color ~= color then e.color = color; was.color = color end
  if text and was.text ~= text then e.text = text; was.text = text end
end
Looks.put = put

-- A sprite with its own 0, 0 at x, y, `sw` and `sh` times as large.
local function stand(name, sprite, x, y, layer, frame, sw, sh, color, fixed)
  local a = Art[sprite]
  sw = sw or 1; sh = sh or sw
  return put(name, x - a.x * sw, y - a.y * sh, a.w * sw, a.h * sh, layer, sprite, frame, color, fixed)
end
Looks.stand = stand

-- Text with a dark edge below it, so that it can be read anywhere. `x` is its middle.
local function write(name, text, x, y, w, h, color, fixed, layer, dark)
  local off = h * 0.08
  put(name .. "_a", x - w / 2 + off, y + off, w, h, layer or 60, nil, nil, dark or "#3a1a2c", fixed, text)
  put(name .. "_b", x - w / 2, y, w, h, layer or 60, nil, nil, color or "#ffffff", fixed, text)
end
Looks.write = write

function Looks.begin() seen = {} end
function Looks.finish()
  for name, was in pairs(shown) do if not seen[name] then remove(was.e) end end
  shown = seen
end

-- ---- Colors

local function rgb(text) return { tonumber(text:sub(2, 3), 16), tonumber(text:sub(4, 5), 16), tonumber(text:sub(6, 7), 16) } end
local function mix(a, b, t) return { a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t } end
-- In steps of 3, so that there are not too many different colors.
local function hex(c) return ("#%02x%02x%02x"):format(floor(c[1] / 3) * 3, floor(c[2] / 3) * 3, floor(c[3] / 3) * 3) end
local HIGH = { rgb("#4fb0ea"), rgb("#8c7edc"), rgb("#f0a062"), rgb("#5f9fe6"), rgb("#1c1b44") }
local LOW = { rgb("#e2f6e0"), rgb("#ffd8e4"), rgb("#fff0c0"), rgb("#f2faff"), rgb("#7d5594") }
local FAR = { "#9cd4a1", "#cf90bf", "#ecbd87", "#c8ddf2", "#332f60" }
local NEAR = { "#6cb75f", "#9a5290", "#d18c4b", "#aac9ea", "#251f49" }
local SPACE_HIGH, SPACE_LOW = rgb("#14153f"), rgb("#6d6cc0")
Looks.FLAVORS = { "#ff86ad", "#6fe3a0", "#94a2ff", "#ffa05c", "#5fd6e6" }

-- How far into a land a place is, for colors that change slowly: the land and a part of the next.
local function between(meters)
  local at = Rules.land(meters * Rules.SCALE)
  local after = Rules.LANDS[at + 1]
  if not after then return at, at, 0 end
  return at, at + 1, max(0, min(1, (meters - after.from + 90) / 90))
end

-- ---- The camera

local view = { zoom = 1, x = 0, y = 0 }
function Looks.camera(snap)
  local p, look = state.p, state.look
  local far = max(0, min(1, (p.vx - 5) / 9))
  local zoom = max(0.5, min(1.25 - 0.42 * far, 190 / (-p.y + 30)))
  if state.mode ~= "fly" then zoom = state.mode == "won" and 0.72 or 1.2 end
  look.zoom = snap and zoom or look.zoom + (zoom - look.zoom) * 0.05
  local z = look.zoom
  local w, h = screen.w / z, screen.h / z
  local ahead = state.mode == "fly" and 0.27 or state.mode == "won" and 0.4 or 0.34
  look.ahead = snap and ahead or look.ahead + (ahead - look.ahead) * 0.05
  look.shake = max(0, look.shake - 0.6)
  local x = p.x - w * look.ahead
  local y = min(44 - h, p.y - h * 0.42)
  if not snap and state.mode ~= "won" then y = look.y + (y - look.y) * 0.35 end
  look.y = y
  view.zoom, view.x = z, x + sin(state.clock * 2.1) * look.shake * 0.5
  view.y = y + sin(state.clock * 2.9 + 1) * look.shake * 0.5
  camera.zoom, camera.x, camera.y = view.zoom, view.x, view.y
end

-- The same as `put`, but at a place on the screen, behind the world.
local function back(name, x, y, w, h, layer, sprite, frame, color)
  local z = view.zoom
  return put(name, view.x + x / z, view.y + y / z, w / z, h / z, layer, sprite, frame, color)
end

local function hills(name, layer, slow, colors, y)
  local W = 390
  local middle = (view.x + screen.w / view.zoom / 2) * slow
  for i = floor((middle - 285) / W), floor((middle + 285) / W) do
    local x = floor(195 + (i + 0.5) * W - middle - 150)
    local land = Rules.land(max(0, (i + 0.5) * W / slow))
    back(name .. i % 4, x, y - 170, 480, 170, layer + (i % 4), name, land - 1)
    if y < screen.h then back(name .. "under" .. i % 4, x + 45, y - 0.5, W + 1, screen.h - y + 1, layer, nil, nil, colors[land]) end
  end
end

function Looks.sky()
  local z = view.zoom
  local meters = max(0, state.p.x / Rules.SCALE)
  local up = max(0, min(1, (-view.y - screen.h / z - 40) / 700))
  local a, b, t = between(meters)
  back("sky", 0, 0, screen.w, screen.h, -100, nil, nil, hex(mix(mix(HIGH[a], HIGH[b], t), SPACE_HIGH, up * 0.9)))
  local ground = -view.y * z
  local horizon = 150 + (ground - 150) * 0.4
  back("glow", 0, horizon - 250, screen.w, 250, -99, "glow", 0, hex(mix(mix(LOW[a], LOW[b], t), SPACE_LOW, up * 0.8)))
  local night = max(a == 5 and 1 or b == 5 and t or 0, min(1, up * 1.8))
  if night > 0 then
    local slide = -(view.x * 0.02) % 320
    for i = 0, 2 do back("stars" .. i, floor(slide) - 320 + i * 320, -240 * (1 - night), 320, 240, -98, "stars") end
  end
  -- The sun sets where the larder begins, and a biscuit rises.
  local dark = a == 5 and 1 or b == 5 and t or 0
  local set = dark < 0.5 and dark * 2 or (1 - dark) * 2
  back("sun", 340, 14 + 170 * set + min(60, (ground - 270) * 0.05), 90, 90, -97, "sun", dark < 0.5 and 0 or 1)
  if dark < 0.5 then
    for i = 0, 3 do
      local x = (i * 197 - view.x * 0.05 - state.clock * 0.05) % 700 - 160
      back("haze" .. i, x, 34 + (i * 53) % 90 + (ground - 270) * 0.12, 150, 50, -96, "haze", i % 3)
    end
  end
  hills("far", -90, 0.07, FAR, floor(236 + (ground - 270) * 0.32))
  hills("near", -80, 0.2, NEAR, floor(290 + (ground - 270) * 0.6))
end

-- ---- The way, and what stands beside it. A place's number alone decides what is there

local function dice(n, sides)
  n = (n * 7919 + 104729) % 1000003
  n = (n * 31337 + 271) % 1000003
  return n % sides
end

function Looks.land()
  local left, right = view.x, view.x + screen.w / view.zoom
  local W = 240
  for i = floor(left / W), floor(right / W) do
    local land = Rules.land(max(0, (i + 0.5) * W))
    put("ground" .. i % 8, i * W, -10, W + 0.6, 70, -50, "ground", land - 1)
  end
  for i = floor((left - 60) / 120), floor((right + 60) / 120) do
    local x = i * 120 + dice(i, 60)
    if (x > 170 or x < -170) and x < Rules.GOAL * Rules.SCALE - 300 then
      local land = Rules.land(max(0, x))
      stand("decor" .. i % 16, "decor", x, 3, -40, (land - 1) * 3 + dice(i + 5, 3), 0.8 + dice(i + 9, 35) / 100)
    end
  end
  for i, land in ipairs(Rules.LANDS) do
    local x = i == 1 and 175 or land.from * Rules.SCALE
    if x > left - 80 and x < right + 80 then
      stand("sign" .. i, "sign", x, 2, -30)
      put("signtext" .. i, x - 41, -42.5, 86, 10.5, -29, nil, nil, "#6b3a22", false, i == 1 and ("CHERRY " .. Rules.GOAL .. " m") or land.name)
    end
  end
  if left < 120 then
    stand("stand", "stand", 0, 0, -20)
    local fling = state.mode == "fly" and min(12, 8 + floor(state.time / 2) + 1) or state.mode == "ready" and 0 or floor(state.power * 8 + 0.5)
    if state.mode == "shop" or state.mode == "won" then fling = 12 end
    stand("spoon", "spoon", 6, -49, -19, fling)
  end
  local goal = Rules.GOAL * Rules.SCALE + 90
  if right > goal - 120 then
    stand("sundae", "sundae", goal, 4, -25)
    if not state.look.worn then stand("cherry", "cherry", goal, -291 + sin(state.clock * 0.08) * 2, -24, 0, 0.8) end
  end
end

-- ---- Things

local function things()
  local time = state.clock
  for _, t in ipairs(state.things) do
    local name, hit = "t" .. t.id, t.hit and state.time - t.hit
    -- A thing that was hit is squashed, and springs back.
    local s = hit and hit < 40 and 0.42 * math.exp(-hit * 0.11) * math.cos(hit * 0.5) or 0
    local w, h, base = 1 + s * 0.7, 1 - s, t.y + t.h / 2
    if t.kind == "ant" then stand(name, "ant", t.x, base, 0, t.used and 0 or floor(time / 5) % 4, w, h * (t.used and 0.55 or 1))
    elseif t.kind == "jelly" then stand(name, "jelly", t.x, base, 0, 0, w + sin(time * 0.1 + t.id) * 0.02, h)
    elseif t.kind == "toaster" then stand(name, "toaster", t.x, base, 0, t.used and 1 or 0, w, h)
    elseif t.kind == "pepper" then stand(name, "pepper", t.x, base, 0, 0, w, h)
    elseif t.kind == "cat" then stand(name, "cat", t.x, base, 0, t.used and hit < 50 and 1 or 0, w, h + (t.used and 0 or sin(time * 0.05) * 0.02))
    elseif t.kind == "trolley" then stand(name, "trolley", t.x, base, 0, 0, w, h)
    elseif t.kind == "jam" then stand(name, "jam", t.x, 1, 0)
    elseif t.kind == "fork" then stand(name, "fork", t.x, base, 0, 0, w, h)
    elseif t.kind == "steam" then
      stand(name .. "k", "kettle", t.x, 0, 1)
      put(name, t.x - 24, -160, 48, 156, 0, "steam", floor(time / 5) % 6)
    elseif t.kind == "gull" then stand(name, "gull", t.x, t.y, 0, t.used and 2 or floor(time / 6) % 4, w, h)
    elseif t.kind == "cloud" then stand(name, "whip", t.x, t.y + 6, -5, 0, w, h)
    elseif t.kind == "butter" then stand(name, "butter", t.x, t.y + sin(time * 0.1 + t.id) * 5, 0, floor(time / 4) % 4)
    elseif t.kind == "coin" then stand(name, "coin", t.x, t.y, 2, floor(time / 5 + t.id) % 8)
    elseif t.kind == "star" then stand(name, "star", t.x, t.y, 2, floor(time / 8 + t.id) % 4) end
  end
end

-- `bend` above 0 is flat and wide, below 0 long and thin. It keeps what is below in place.
local function blob(name, sprite, x, y, layer, turn, bend, frame, color, size)
  local w, h = (1 + bend) * (size or 1), (1 - bend * 0.85) * (size or 1)
  local at = floor(turn / (2 * math.pi) * 16 + 0.5) % 16
  stand(name, sprite, x, y + (bend > 0 and 11 * bend or 0), layer, frame + at, w, h, color)
end

local function puddings()
  local p, look = state.p, state.look
  for i, ghost in ipairs(state.ghosts) do
    if not ghost.used then
      local rest = ghost.rests and 0 or ghost.x / R * 0.55
      blob("ghost" .. i, "leftover", ghost.x, ghost.y, 5, rest, ghost.rests and 0.05 + 0.04 * sin(state.clock * 0.07 + i) or 0, 0, Looks.FLAVORS[i])
    end
  end
  -- Those that you caught follow you.
  local n = #look.trail
  for k, i in ipairs(state.stack) do
    local at = look.trail[max(1, n - 5 * (#state.stack - k + 1))] or p
    blob("caught" .. k, "leftover", at.x - 4, at.y, 9, look.turn, 0, 0, Looks.FLAVORS[i], 0.8)
  end
  local mood = look.ouch > 0 and 2 or state.diving and 1 or state.mode == "shop" and 3 or 0
  blob("pudding", "pudding", p.x, p.y, 10, look.turn, look.bend, mood * 16)
  if look.worn then stand("cherry", "cherry", p.x, p.y - 8 * (1 - look.bend), 11, 0, 0.42) end
  local high = -p.y - R
  if high < 300 and state.mode ~= "won" then
    local s = 1 - high / 330
    put("shadow", p.x - 18 * s, -4, 36 * s, 9 * s, -10, "shadow")
  end
  if state.crust > 0 and state.mode == "fly" then stand("crust", "shell", p.x, p.y, 12, 0, 1) end
end

-- Dice of its own, so that dust never changes what happens in the game.
local function roll(low, high)
  local look = state.look
  look.dice = (look.dice * 48271) % 2147483647
  return low + look.dice % (high - low + 1)
end

-- ---- What flies about: { s = sprite, x, y, vx, vy, age, life, size, fall, frames }

local function add(s, x, y, more)
  if #state.fx > 60 then table.remove(state.fx, 1) end
  local fx = more or {}
  fx.s, fx.x, fx.y, fx.age = s, x, y, 0
  fx.vx, fx.vy, fx.life, fx.size = fx.vx or 0, fx.vy or 0, fx.life or 24, fx.size or 1
  state.fx[#state.fx + 1] = fx
end
local function word(text, x, y, color, size)
  if #state.words > 5 then table.remove(state.words, 1) end
  state.words[#state.words + 1] = { text = text, x = x, y = y, color = color or "#ffffff", size = size or 16, age = 0 }
end
local function bits(kind, x, y, n, push)
  for i = 1, n do
    add("crumb", x, y, { frame = kind, vx = push * 0.5 + roll(-20, 20) / 10, vy = -roll(8, 42) / 10, fall = 0.16, life = 40, size = roll(6, 14) / 10 })
  end
end

local WORDS = { ant = "SPLAT!", gull = "BONK!", jelly = "WOBBLE!", cloud = "FLOOF!", toaster = "POP!", pepper = "ACHOO!", cat = "MEOW!", trolley = "ALL ABOARD!", jam = "STICKY!", butter = "BUTTERED UP!" }
local HURT = { fork = "FORKED!", gull = "PECKED!" }

function Looks.react()
  local p, look = state.p, state.look
  for _, s in ipairs(state.said) do
    local what, kind = s.what, s.more
    if what == "ground" then
      if s.more > 2 then
        look.push = 0.05 * s.more
        add("puff", s.x, -6, { size = 0.6 + s.more * 0.08 })
        if s.more > 6 then bits(0, s.x, -6, 4, p.vx); look.shake = max(look.shake, 2) end
      end
    elseif what == "slam" then
      look.push = 0.5
      look.shake = max(look.shake, kind == "cat" and 12 or 5)
      add("boom", s.x, s.y, { size = 0.8, life = 16 })
      add("splat", s.x, s.y, { size = 0.9, life = 18 })
      bits(0, s.x, s.y, 5, p.vx)
      word(WORDS[kind] or "SPLAT!", s.x, s.y - 26, "#ffe27a", 17)
      if state.combo > 1 then word(state.combo .. " IN A ROW", s.x + 30, s.y - 46, "#ffffff", 11 + min(8, state.combo)) end
    elseif what == "touch" then
      look.push = 0.3
      if WORDS[kind] and kind ~= "ant" and kind ~= "gull" then word(WORDS[kind], s.x, s.y - 26, "#ffffff", 14) end
      add("puff", s.x, s.y, { size = 0.8 })
    elseif what == "helping" then
      look.push = 0.55
      look.shake = max(look.shake, 8)
      add("boom", s.x, s.y, { size = 1.2, life = 18 })
      bits(0, s.x, s.y, 8, p.vx)
      word("SECOND HELPING!", s.x + 20, s.y - 34, "#ff9dbb", 20)
    elseif what == "catch" then
      add("boom", s.x, s.y, { size = 0.6, life = 14 })
      word("LEFTOVERS!", s.x, s.y - 24, "#8fe0ae", 14)
    elseif what == "leap" then
      look.push = -0.35
      add("boom", s.x, s.y + 10, { size = 0.9, life = 16 })
      add("leftover", s.x, s.y + 12, { vx = p.vx * 0.3, vy = 3, fall = 0.2, life = 60, color = Looks.FLAVORS[s.more] })
      word("HOP!", s.x, s.y - 24, "#8fe0ae", 16)
    elseif what == "squirt" then
      look.push = -0.3
      for i = 1, 5 do add("puff", s.x - 6, s.y + 8, { vx = -roll(0, 20) / 10, vy = roll(5, 25) / 10, size = roll(3, 6) / 10 }) end
    elseif what == "ouch" then
      look.ouch = 40
      look.shake = max(look.shake, 7)
      word(HURT[kind], s.x, s.y - 30, "#ff8a8a", 17)
    elseif what == "crust" then
      bits(1, s.x, s.y, 9, p.vx)
      word("CRUNCH!", s.x, s.y - 30, "#ffcf4a", 17)
    elseif what == "coin" or what == "star" then
      add("coin", s.x, s.y, { vy = -2.4, fall = 0.1, life = 16, spin = true, size = what == "star" and 1.4 or 0.9 })
      if what == "star" then word("+5", s.x, s.y - 14, "#fff3a8", 13) end
    elseif what == "steam" then word("WHOOSH!", s.x, s.y - 30, "#ffffff", 15)
    elseif what == "soft" then word("GETTING SOFT ...", p.x + 40, p.y - 40, "#ffd9e4", 15)
    elseif what == "fling" then
      look.push = -0.4
      add("puff", p.x, p.y + 10, { size = 1.1 })
      if s.more >= 0.95 then word("PERFECT!", p.x + 60, p.y - 40, "#ffe27a", 22); look.shake = 6 end
    end
  end
end

-- How the pudding wobbles: a spring that every hit pushes.
function Looks.move()
  local p, look = state.p, state.look
  if look.push ~= 0 then look.bend, look.swing, look.push = look.push, 0, 0 end
  if state.freeze > 0 then return end
  look.swing = (look.swing - look.bend * 0.16) * 0.88
  look.bend = max(-0.4, min(0.6, look.bend + look.swing))
  if state.mode == "fly" then
    if state.diving then
      look.bend = look.bend + (-0.16 - look.bend) * 0.25
      look.turn = look.turn + ((floor(look.turn / (2 * math.pi) + 0.5) * 2 * math.pi) - look.turn) * 0.25
    elseif state.ride or p.vy == 0 then
      look.turn = look.turn + ((floor(look.turn / (2 * math.pi) + 0.5) * 2 * math.pi) - look.turn) * 0.15
    else look.turn = look.turn + p.vx * 0.022 end
    look.trail[#look.trail + 1] = { x = p.x, y = p.y }
    if #look.trail > 32 then table.remove(look.trail, 1) end
    if p.vx > 8 and state.clock % 4 == 0 then add("streak", p.x - 30 - roll(0, 20), p.y + roll(-14, 14), { life = 12, size = 0.6 + p.vx * 0.05 }) end
    if state.butter > 0 and state.clock % 5 == 0 then bits(0, p.x - 8, p.y + 8, 1, 0) end
  end
  look.ouch = max(0, look.ouch - 1)
  local kept = {}
  for _, fx in ipairs(state.fx) do
    fx.age = fx.age + 1
    fx.x, fx.y = fx.x + fx.vx, fx.y + fx.vy
    fx.vy = fx.vy + (fx.fall or 0)
    if fx.age < fx.life then kept[#kept + 1] = fx end
  end
  state.fx = kept
  local words = {}
  for _, w in ipairs(state.words) do
    w.age = w.age + 1
    if w.age < 46 then words[#words + 1] = w end
  end
  state.words = words
end

-- Crumbs and coins rain while the cherry sits down.
function Looks.party(x, y)
  if state.since % 3 == 0 then bits(roll(0, 3), x + roll(-150, 150), y - 90, 1, 0) end
  if state.since % 14 == 0 then add("boom", x + roll(-110, 110), y + roll(-60, 60), { size = roll(6, 13) / 10, life = 20 }) end
  if state.since == 84 then
    word("A CHERRY ON TOP!", x, y - 44, "#ff86ad", 24)
    add("boom", x, y, { size = 1.8, life = 24 })
    add("splat", x, y, { size = 1.6, life = 24 })
  end
end

local FRAMES = { puff = 6, splat = 6, boom = 6 }
function Looks.world()
  things()
  puddings()
  for i, fx in ipairs(state.fx) do
    local frame = fx.frame or 0
    if FRAMES[fx.s] then frame = min(5, floor(fx.age / fx.life * 6)) elseif fx.spin then frame = fx.age % 8 end
    if fx.s == "leftover" then frame = floor(fx.age / 3) % 16 end
    stand("fx" .. i .. fx.s, fx.s, fx.x, fx.y, 15, frame, fx.size, fx.size, fx.color)
  end
  for i, w in ipairs(state.words) do
    local grow = min(1, 0.4 + w.age * 0.12) * (1 + 0.25 * max(0, 1 - math.abs(w.age - 6) / 5)) / view.zoom
    local size = w.size * grow * (w.age > 38 and (46 - w.age) / 8 or 1)
    write("word" .. i, w.text, w.x + w.age * state.p.vx * 0.55, w.y - w.age * 0.5, 300 / view.zoom, size, w.color, false, 20)
  end
  -- What a dive would land on now.
  if state.aim and state.mode == "fly" and not state.diving then
    stand("aim", "aim", state.aim.x, state.aim.y - 22 + sin(state.clock * 0.3) * 3, 14, 0, 0.8 / view.zoom)
  end
end

return Looks
