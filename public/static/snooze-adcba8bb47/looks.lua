-- Shows the bed: one entity for each toy, noise and ball, some for what is wrong with it, and short
-- effects. It reads `state` and never changes it. Local tables only remember which entity shows what,
-- so after a snooze the pictures simply follow the older moment.

local R = require("rules")
local Field = require("field")
local art = require("art")
local X, Y, TILE = Field.X, Field.Y, R.TILE
local floor, min, max, sin, abs = math.floor, math.min, math.max, math.sin, math.abs
local Looks = {}

-- Layers. What stands on the bed is sorted by how far down it is: 100 + y.
local STITCHES, MARKS, FLOOR, STAND, ABOVE, LIGHT, OVER = 5, 8, 10, 100, 700, 800, 850
Looks.FOOT, Looks.SCREEN = 900, 1000

-- ---- Entities, counted, because there can be 1000

local count, last = 0, 0
local ROOM = 820 -- beyond it: no more effects and bars, so that toys and ghosts always fit
local function put(name, sprite, x, y, layer, size, more)
  local a, fields = art[sprite], more or {}
  size = size or 1
  fields.sprite, fields.layer = sprite, layer
  fields.x, fields.y, fields.w, fields.h = x - a.x * size, y - a.y * size, a.w * size, a.h * size
  count = count + 1
  return create(name, fields)
end
local function drop(e)
  if e then
    count = count - 1
    remove(e)
  end
end
local function set(e, field, value) if e[field] ~= value then e[field] = value end end
-- Moves an entity so that the anchor of its picture is at x, y, stretched by `wide` and `high`.
local function lay(e, sprite, x, y, wide, high)
  local a = art[sprite]
  wide, high = wide or 1, high or wide or 1
  e.x, e.y = x - a.x * wide, y - a.y * high
  set(e, "w", a.w * wide)
  set(e, "h", a.h * high)
end
function Looks.text(name, fields)
  count = count + 1
  return create(name, fields)
end
Looks.put, Looks.drop, Looks.set, Looks.lay = put, drop, set, lay

-- ---- Short effects

local effects, texts = {}, 0
local function effect(sprite, x, y, layer, wide, high, frames, pace, color, first)
  if #effects > 200 or count > ROOM then return end
  last = last + 1
  local a = art[sprite]
  local e = create("f" .. last, { sprite = sprite, x = x - a.x * wide, y = y - a.y * high, w = a.w * wide, h = a.h * high, layer = layer, frame = first or 0, color = color })
  count = count + 1
  effects[#effects + 1] = { e = e, frames = frames, pace = pace, age = 0, first = first or 0 }
  return effects[#effects]
end
local function words(text, x, y, color, high, long)
  if texts > 16 then return end
  last, texts, count = last + 1, texts + 1, count + 1
  local e = create("f" .. last, { x = x - 50, y = y - high / 2, w = 100, h = high, text = text, color = color, layer = OVER, vy = -0.5 })
  effects[#effects + 1] = { e = e, age = 0, ends = long or 50, text = true }
end
local function run_effects(all)
  local kept = {}
  for _, fx in ipairs(effects) do
    fx.age = fx.age + 1
    local done = all or fx.age >= (fx.ends or fx.frames * fx.pace)
    if done then
      drop(fx.e)
      if fx.text then texts = texts - 1 end
    else
      if fx.frames and fx.frames > 1 then set(fx.e, "frame", fx.first + fx.age // fx.pace) end
      kept[#kept + 1] = fx
    end
  end
  effects = kept
end

local COLOR = { drip = "#5cc0ff", tick = "#ff9a3c", bin = "#c4ceda", chirp = "#ffe04a", ringer = "#ffc83a", ding = "#ffd968", mug = "#f2e6d2",
  rooster = "#ff6f6f", vacuum = "#b16cf0", alarm = "#ff4f45" }
Looks.COLOR = COLOR
local seen_noises, seen_toys, waves_shown = {}, {}, {}
local woke = -1000
local SHOW = {}

local function wave(x, y, range, color, pace)
  -- Many boxes play at once: one ring from each at a time is enough.
  effect("wave", x, y, FLOOR, range / 62, range / 62, 7, pace or 4, color)
end

function SHOW.hit(noise) local look = seen_noises[noise.id] if look then look.flash = 5 end end
function SHOW.pop(noise, pays)
  local rule = R.NOISE[noise.kind]
  local x, y = noise.x + noise.ox, noise.y + noise.oy - (noise.flies and 26 or 8)
  local size = rule.size / 13
  effect("puff", x, y, STAND + floor(noise.y) + 40, size, size, 7, 4, COLOR[noise.kind])
  if rule.boss then
    for i = 1, 5 do effect("puff", x + sin(i * 2.5) * 26, y + sin(i * 4.1) * 20, ABOVE, 1.6, 1.6, 7, 6 + i, COLOR[noise.kind]) end
    words("+" .. floor(pays), x, y - 16, "#ffd257", 24, 80)
  elseif pays >= 4 then words("+" .. floor(pays), x, y - 10, "#ffd257", 13) end
end
function SHOW.wake(noise)
  woke = state.clock
  words("-" .. R.NOISE[noise.kind].wakes, noise.x, R.TOP - 10, "#ff7a6a", 26, 70)
end
function SHOW.spark(line, ghost, big)
  for i = 1, #line - 3, 2 do
    local x, y, u, v = line[i], line[i + 1], line[i + 2], line[i + 3]
    local dx, dy = u - x, v - y
    local far = max(8, math.sqrt(dx * dx + dy * dy))
    local turn = floor(math.atan(dy, dx) / math.pi * 16 + 16.5) % 16
    effect("bolt", (x + u) / 2, (y + v) / 2, ABOVE, far / 60, far / 60, 1, 9, nil, turn + (big and 16 or 0))
  end
end
function SHOW.bang(x, y, blast) effect("bang", x, y, STAND + floor(y) + 30, blast * 1.1 / 62, blast * 1.1 / 62, 7, 3) end
function SHOW.gust(tile, x, y, range) effect("gust", X[tile], Y[tile] - 6, ABOVE, range / 62, range / 62, 7, 5) end
function SHOW.song(tile)
  if state.clock - (waves_shown[tile] or -100) > 40 then
    waves_shown[tile] = state.clock
    wave(X[tile], Y[tile], 54, "#c98bff", 5)
  end
end
function SHOW.freeze(tile, range) wave(X[tile], Y[tile], range, "#9fe8ff", 5) end
function SHOW.heal(noise) wave(noise.x, noise.y, R.HEAL_REACH, "#7be86a", 4) end
function SHOW.crow(noise) wave(noise.x, noise.y, R.CROW_REACH, "#ff6a4a", 5) words("COCK-A-DOODLE!", noise.x, noise.y - 60, "#ffb0a0", 17, 70) end
function SHOW.ring(noise) wave(noise.x, noise.y, R.RING_REACH, "#ffd83a", 5) words("RRRING!", noise.x, noise.y - 66, "#ffe58a", 20, 70) end
function SHOW.build(tile) effect("puff", X[tile], Y[tile], FLOOR, 0.9, 0.7, 7, 3, "#cfc6ff") end
function SHOW.better(tile) wave(X[tile], Y[tile], 42, "#ffd257", 4) if seen_toys[tile] then seen_toys[tile].born = 0 end end
function SHOW.sell(tile, coins) effect("puff", X[tile], Y[tile] - 6, ABOVE, 1, 1, 7, 4, "#ffd257") words("+" .. coins, X[tile], Y[tile] - 16, "#ffd257", 16) end
function SHOW.early(coins) if coins > 0 then words("+" .. coins, 230, R.BAR + 50, "#ffd257", 20, 60) end end
function Looks.show(kind, ...) if SHOW[kind] then SHOW[kind](...) end end

-- ---- Noises

local round = 0
local function away(look)
  drop(look.e) drop(look.back) drop(look.bar) drop(look.cold) drop(look.zz) drop(look.under)
end

local function draw_noise(noise, tick)
  local look = seen_noises[noise.id]
  local rule = R.NOISE[noise.kind]
  if look and look.kind ~= noise.kind then away(look) look = nil end
  if not look then
    if count > ROOM + 80 then return end
    look = { kind = noise.kind, flash = 0, e = put("n" .. noise.id, noise.kind, 0, 0, STAND) }
    if noise.flies then look.under = put("u" .. noise.id, "shadow", 0, 0, FLOOR) end
    seen_noises[noise.id] = look
  end
  look.seen = round
  local x, y = noise.x + noise.ox, noise.y + noise.oy
  local layer = noise.flies and ABOVE - 50 or STAND + floor(y)
  local step = noise.flies and tick // 5 or floor(noise.clock / (rule.boss and 9 or 6))
  if noise.still > tick then step = 0 end
  set(look.e, "frame", step % 4 + (noise.dir < 0 and 4 or 0))
  local wide, high = 1, 1
  if look.flash > 0 then
    look.flash = look.flash - 1
    wide, high = 1 + look.flash * 0.035, 1 - look.flash * 0.03
  elseif noise.push > 0 then wide, high = 0.9, 1.1 end
  if noise.flies then
    lay(look.under, "shadow", x, y)
    lay(look.e, noise.kind, x, y + sin((tick + noise.id * 9) / 14) * 3, wide, high)
  else
    lay(look.e, noise.kind, x, y + 3, wide, high)
  end
  set(look.e, "layer", layer)

  -- How much is left of it.
  if noise.hp < noise.full * 0.995 and (look.bar or count < ROOM) then
    local long, thick = rule.boss and 50 or 15, rule.boss and 5 or 2
    local top = y - (noise.flies and 40 or rule.size * 1.7 + 6)
    if not look.bar then
      look.back = create("h" .. noise.id, { x = 0, y = 0, w = long + (rule.boss and 2 or 1), h = thick + (rule.boss and 2 or 1), color = "#1c1330", layer = ABOVE + 1 })
      look.bar = create("i" .. noise.id, { x = 0, y = 0, w = long, h = thick, color = "#7fe36a", layer = ABOVE + 2 })
      count = count + 2
    end
    local part = max(0, noise.hp / noise.full)
    look.back.x, look.back.y = x - long / 2 - (rule.boss and 1 or 0.5), top - (rule.boss and 1 or 0.5)
    look.bar.x, look.bar.y = x - long / 2, top
    look.bar.w = long * part
    set(look.bar, "color", part > 0.55 and "#7fe36a" or part > 0.28 and "#ffc83a" or "#ff6050")
  elseif look.bar and noise.hp >= noise.full * 0.995 then
    drop(look.bar) drop(look.back)
    look.bar, look.back = nil, nil
  end
  local cold = noise.cold > tick and not rule.steady
  if cold and not look.cold and count < ROOM then look.cold = put("c" .. noise.id, "frost", 0, 0, STAND) end
  if look.cold then
    if cold then
      lay(look.cold, "frost", x, y + 3, rule.size / 12)
      set(look.cold, "layer", noise.flies and FLOOR or layer - 1)
      set(look.cold, "frame", noise.still > tick and 1 or 0)
    else
      drop(look.cold)
      look.cold = nil
    end
  end
  local drowsy = noise.drowsy > tick
  if drowsy and not look.zz and count < ROOM then look.zz = put("z" .. noise.id, "drowsy", 0, 0, ABOVE) end
  if look.zz then
    if drowsy then
      lay(look.zz, "drowsy", x + rule.size * 0.4, y - (noise.flies and 34 or rule.size * 1.3))
      set(look.zz, "frame", (tick // 9 + noise.id) % 4)
    else
      drop(look.zz)
      look.zz = nil
    end
  end
end

-- ---- Toys and ghosts

local function look_of(toy) return toy.level == 1 and 0 or (toy.path - 1) * 2 + toy.level - 1 end
Looks.look_of = look_of
local function working(toy, tick)
  if toy.off > tick then return 0 end
  local since = tick - toy.busy
  if toy.kind == "fan" then return since < 60 and toy.busy > 0 and tick // 3 % 3 or tick // 14 % 3 end
  if toy.busy == 0 then return 0 end
  if toy.kind == "jack" then return since < 9 and 1 or since < 20 and 2 or 0 end
  if toy.kind == "box" or toy.kind == "globe" then return since < 62 and tick // 12 % 3 or 0 end
  return since < 12 and 1 + since // 6 or 0
end

local function draw_toy(toy, tick)
  local look = seen_toys[toy.tile]
  if look and look.kind ~= toy.kind then drop(look.e) drop(look.zz) look = nil end
  if not look then
    look = { kind = toy.kind, born = 0, e = put("t" .. toy.tile, toy.kind, 0, 0, STAND + floor(Y[toy.tile]) + 8) }
    seen_toys[toy.tile] = look
  end
  look.seen, look.born = round, look.born + 1
  set(look.e, "frame", look_of(toy) * 3 + working(toy, tick))
  local wide, high = 1, 1
  if look.born < 14 then
    local t = look.born / 14
    high = 1 + sin(t * 9) * 0.28 * (1 - t)
    wide = 2 - high
  end
  lay(look.e, toy.kind, X[toy.tile], Y[toy.tile] + 8, wide, high)
  local off = toy.off > tick
  if off and not look.zz then look.zz = put("y" .. toy.tile, "drowsy", X[toy.tile] + 4, Y[toy.tile] - 22, ABOVE, 1.4) end
  if look.zz then
    if off then set(look.zz, "frame", tick // 10 % 4) else drop(look.zz) look.zz = nil end
  end
end

local ghosts = {}
local function draw_ghosts(list, tick)
  local shown = {}
  for i = #list, 1, -1 do -- of several on a tile, the latest
    local ghost = list[i]
    if not shown[ghost.tile] then
      shown[ghost.tile] = true
      local look = ghosts[ghost.tile]
      local sprite = "ghost_" .. ghost.kind
      if look and look.sprite ~= sprite then drop(look.e) look = nil end
      if not look then
        look = { sprite = sprite, e = put("g" .. ghost.tile, sprite, 0, 0, STAND) }
        ghosts[ghost.tile] = look
      end
      set(look.e, "frame", look_of(ghost))
      local left = ghost.ends - tick
      set(look.e, "visible", left > 180 or tick // 8 % 2 == 0)
      local alone = not state.now.toys[ghost.tile]
      local rise = sin((tick + ghost.tile * 11) / 22) * 2.5
      local kick = tick - ghost.busy < 10 and ghost.busy > 0 and 1.12 or 1
      lay(look.e, sprite, X[ghost.tile] + (alone and 0 or 9), Y[ghost.tile] + (alone and 6 or -5) + rise, kick)
      set(look.e, "layer", STAND + floor(Y[ghost.tile]) + (alone and 7 or 9))
    end
  end
  for tile, look in pairs(ghosts) do
    if not shown[tile] then
      drop(look.e)
      ghosts[tile] = nil
    end
  end
end

-- ---- Balls and fireflies

local balls = {}
local function draw_ball(ball)
  local look = balls[ball.id]
  local fly = ball.kind == "fly"
  if not look then
    if count > ROOM then return end
    look = { e = put("b" .. ball.id, fly and "fly" or "ball", 0, 0, ABOVE) }
    if not fly then look.under = put("s" .. ball.id, "shadow", 0, 0, FLOOR) end
    balls[ball.id] = look
  end
  look.seen = round
  if fly then
    lay(look.e, "fly", ball.x, ball.y, ball.big and 1.25 or 1)
    set(look.e, "frame", (state.clock // 4 + ball.id) % 2 + (ball.big and 2 or 0))
  else
    lay(look.e, "ball", ball.x, ball.y - 12 - sin(ball.t / ball.flight * math.pi) * 48, ball.damage > 60 and 1.3 or 1)
    lay(look.under, "shadow", ball.x, ball.y, 0.7)
  end
end

-- ---- The way, and the marks of a press

local stitches, way_shown = {}, nil
local DIR = { [-R.COLUMNS] = 0, [1] = 1, [R.COLUMNS] = 2, [-1] = 3 }
local function draw_way(ways)
  if way_shown ~= ways then
    way_shown = ways
    local n, taken = 0, {}
    for door = 1, #R.BEDS[state.bed].doors do
      local path = Field.path(state.bed, ways, door) or {}
      for i, tile in ipairs(path) do
        local from = i == 1 and 2 or (DIR[tile - path[i - 1]] + 2) % 4
        local to = i == #path and 0 or DIR[path[i + 1] - tile]
        local key = tile * 16 + from * 4 + to
        if not taken[key] and from ~= to and n < 150 then
          taken[key] = true
          n = n + 1
          if not stitches[n] then stitches[n] = { e = put("a" .. n, "stitch", 0, 0, STITCHES) } end
          local s = stitches[n]
          lay(s.e, "stitch", X[tile], Y[tile])
          s.frame, s.e.visible = from * 16 + to * 4, true
        end
      end
    end
    for i = n + 1, #stitches do set(stitches[i].e, "visible", false) end
    stitches.n = n
  end
  local step = state.clock // 5 % 4
  for i = 1, stitches.n do stitches[i].e.frame = stitches[i].frame + step end
end

local reach = put("m_reach", "reach", 0, 0, MARKS, 1, { visible = false })
local spot = put("m_spot", "spot", 0, 0, MARKS + 1, 1, { visible = false })
local aim = put("m_aim", "ghost_jar", 0, 0, ABOVE, 1, { visible = false })
local hand = put("m_hand", "hand", 0, 0, OVER, 1, { visible = false })
local function draw_marks()
  local press, tile, kind, range, bad = state.press, nil, nil, nil, false
  local now = state.now
  if state.page or state.over then
    press = nil
  elseif press and press.tile and press.over then
    tile, bad = press.over, press.why ~= nil
    if not now.toys[tile] then
      kind, range = state.tool, R.TOY[state.tool].base.range
      bad = bad or now.coins < R.TOY[state.tool].cost
    end
  end
  if not tile and state.selected and not state.page then tile = state.selected end
  local toy = tile and now.toys[tile]
  if toy then range = R.power(toy.kind, toy.path, toy.level).range end
  set(reach, "visible", range ~= nil)
  set(spot, "visible", tile ~= nil)
  set(aim, "visible", kind ~= nil)
  if range then
    lay(reach, "reach", X[tile], Y[tile], range / 62)
    set(reach, "frame", bad and 1 or 0)
  end
  if tile then
    lay(spot, "spot", X[tile], Y[tile])
    set(spot, "frame", bad and 1 or 0)
  end
  if kind then
    if aim.sprite ~= "ghost_" .. kind then aim.sprite = "ghost_" .. kind end
    lay(aim, "ghost_" .. kind, X[tile], Y[tile] + 6)
  end
  -- The first tap.
  local first = Looks.first
  local help = first and not now.started and not state.page and not press
  set(hand, "visible", help or false)
  if help then
    lay(hand, "hand", X[first] + 4, Y[first] + 8 + abs(sin(state.clock / 16)) * 9)
    lay(spot, "spot", X[first], Y[first], 1 + 0.06 * sin(state.clock / 9))
    spot.visible, spot.frame = true, 0
  end
end

-- ---- What stands still, and the light

local laid = {}
local sleeper, cat, teddy
local dawn = put("l_dawn", "dawn", 0, R.TOP, LIGHT)
local dream = put("l_dream", "dream", 0, R.TOP, LIGHT + 1, 1, { visible = false })
local streaks = put("l_streaks", "streaks", 0, R.TOP, LIGHT + 2, 1, { visible = false })
local clock = put("l_clock", "clock", 200, R.TOP + 200, OVER + 1, 1, { visible = false })
local title = { put("l_title1", "title1", 200, 190, OVER), put("l_title2", "title2", 200, 262, OVER) }
put("l_foot", "foot", 0, R.BOTTOM, Looks.FOOT)

function Looks.new_bed()
  Looks.clear()
  way_shown = nil
  for _, number in ipairs(laid) do remove(number) end
  laid = {}
  local function lay_down(sprite, x, y, frame)
    local a = art[sprite]
    laid[#laid + 1] = place(sprite, { x = x - a.x, y = y - a.y, w = a.w, h = a.h, frame = frame or 0 })
  end
  for tile = 1, R.COLUMNS * R.ROWS do
    local column, row = Field.place(tile)
    lay_down("patch", X[tile], Y[tile], (state.bed - 1) * 8 + (column * 3 + row * 5 + column * row // 3) % 8)
  end
  lay_down("head", 0, 0)
  local bed = R.BEDS[state.bed]
  local middle = (bed.pillow[1] + bed.pillow[#bed.pillow] - 1) / 2 * TILE
  lay_down("pillow", middle, 66)
  drop(sleeper) drop(cat) drop(teddy)
  sleeper, cat, teddy = nil, nil, nil
  sleeper = put("p_sleeper", "sleeper", middle - 2, 80, STAND - 1)
  if bed.cat then cat = put("p_cat", "cat", bed.cat[1] * TILE, R.TOP + bed.cat[2] * TILE, STAND + R.TOP + bed.cat[2] * TILE + 10) end
  if bed.teddy then
    local tile = Field.tile(bed.teddy[1], bed.teddy[2])
    teddy = put("p_teddy", "teddy", X[tile], Y[tile] + 8, STAND + floor(Y[tile]))
  end
  Looks.first = state.nights == 0 and Field.tile(6, 8) or nil
end

function Looks.clear()
  for id, look in pairs(seen_noises) do away(look) seen_noises[id] = nil end
  for id, look in pairs(balls) do drop(look.e) drop(look.under) balls[id] = nil end
  for tile, look in pairs(seen_toys) do drop(look.e) drop(look.zz) seen_toys[tile] = nil end
  for tile, look in pairs(ghosts) do drop(look.e) ghosts[tile] = nil end
  run_effects(true)
end

-- All of it, once each tick. `now` is `state.now`, or a moment that a snooze passes on its way back.
function Looks.draw(now, back)
  round = round + 1
  local tick = now.tick
  for _, noise in ipairs(now.noises) do draw_noise(noise, tick) end
  for id, look in pairs(seen_noises) do
    if look.seen ~= round then away(look) seen_noises[id] = nil end
  end
  for tile = 1, R.COLUMNS * R.ROWS do
    if now.toys[tile] then draw_toy(now.toys[tile], tick) end
  end
  for tile, look in pairs(seen_toys) do
    if look.seen ~= round then drop(look.e) drop(look.zz) seen_toys[tile] = nil end
  end
  draw_ghosts(now.ghosts, tick)
  for _, ball in ipairs(now.balls) do draw_ball(ball) end
  for id, look in pairs(balls) do
    if look.seen ~= round then drop(look.e) drop(look.under) balls[id] = nil end
  end
  run_effects()
  draw_way(state.press and not back and Looks.preview or Looks.ways())
  draw_marks()

  local beat = state.clock
  set(sleeper, "frame", state.over == "awake" and 3 or beat - woke < 70 and 2 or beat // 55 % 2)
  if cat then set(cat, "frame", beat // 28 % 4) end
  if teddy then set(teddy, "frame", beat // 24 % 2) end
  set(dawn, "frame", min(7, now.wave * 7 // R.WAVES))
  local dreaming = #now.ghosts > 0
  set(dream, "visible", dreaming or back or false)
  set(dream, "frame", beat // 9 % 4)
  set(streaks, "visible", back or false)
  set(clock, "visible", back or false)
  if back then
    set(streaks, "frame", beat // 2 % 6)
    set(clock, "frame", beat // 2 % 12)
    set(clock, "layer", OVER + 1)
  end
  local titled = state.nights == 0 and now.wave == 0 and not state.page
  for i, e in ipairs(title) do
    set(e, "visible", titled)
    if titled then e.y = ({ 190, 262 })[i] - art["title" .. i].y + sin(beat / 30 + i) * 3 end
  end
end
function Looks.count() return count end

return Looks
