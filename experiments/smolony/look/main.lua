-- Smolony in its new look: two small colonies with every kind of work, buildings that rise and
-- burn, a battle, and south of the river all pictures in rows. Nothing to win here.
-- Drag to look around, `a` to come closer, `b` for the buttons.
state.tick = 0
local P = require("pictures")
local L = require("land")
local People, B = require("people"), require("buildings")
local put, add = P.put, People.add

-- ---- Two colonies: blue in the west, red in the east

put("cobble", 158, 206, { layer = -55, scale = 0.95 })
put("cobble", 642, 212, { layer = -55, scale = 0.95 })
for _, b in ipairs({
  { "town", "BLUE", 158, 172, 2, 46 }, { "house", "BLUE", 74, 126, 2, 34 }, { "barracks", "BLUE", 292, 126, 2, 36 },
  { "farm", "BLUE", 80, 288, 2, 44 }, { "house", "BLUE", 232, 262, 0, 32, { 700, 700, 900, 500, 500 } },
  { "town", "RED", 640, 178, 3, 46 }, { "house", "RED", 742, 132, 2, 34, { 500, 500, 500, 800, 600 } }, { "barracks", "RED", 528, 132, 2, 36 },
  { "farm", "RED", 700, 312, 2, 44 }, { "barracks", "RED", 556, 282, 1, 34, { 700, 900, 900, 500, 500 } },
}) do
  B.add(b[1], b[2], b[3], b[4], b[5], b[7])
  L.yard(b[3], b[4], b[6])
end
for _, b in ipairs({
  { "woods", 330, 292, 18 }, { "berries", 30, 190, 14 }, { "gold", 26, 232, 13 }, { "woods", 468, 300, 18, 1 }, { "berries", 776, 268, 14, 1 }, { "gold", 624, 292, 13 },
  { "rocks2x3", 372, 92, 16 }, { "rocks4x3", 430, 124, 24 }, { "rocks3x2", 396, 286, 18 }, { "well", 212, 226, 8 }, { "cart", 108, 236, 12 }, { "stall", 700, 234, 14 },
  { "cannon", 330, 176, 12 }, { "cannon", 334, 238, 12 }, { "logpile", 366, 304, 12 }, { "garden", 34, 150, 15 }, { "stump", 352, 278, 5 }, { "palisade", 344, 128, 24 },
  { "bush", 118, 150, 8 }, { "bush", 596, 164, 8 }, { "bush", 214, 150, 8 }, { "jetty", 162, 352, 4 },
}) do
  put(b[1], b[2], b[3], { frame = b[5], color = b[1] == "stall" and P.RED or nil })
  L.take(b[2], b[3], b[4])
end
put("boat", 200, 368, { color = P.BLUE })
L.take(400, 210, 96)
L.plant()

-- Settlers at every kind of work. `way` is where they look: 0 is right, 2 down, 4 left, 6 up.
for _, w in ipairs({
  { "chop", "BLUE", 311, 300, 0 }, { "chop", "BLUE", 349, 296, 4 }, { "chop", "BLUE", 328, 314, 6 },
  { "forage", "BLUE", 9, 190, 0 }, { "forage", "BLUE", 31, 209, 6 }, { "forage", "BLUE", 52, 188, 4 }, { "mine", "BLUE", 45, 233, 4 }, { "mine", "BLUE", 27, 250, 6 },
  { "farm", "BLUE", 66, 306, 7 }, { "farm", "BLUE", 90, 308, 6 }, { "farm", "BLUE", 118, 294, 4 },
  { "chop", "RED", 449, 306, 0 }, { "chop", "RED", 472, 320, 6 }, { "forage", "RED", 757, 276, 7 }, { "forage", "RED", 778, 287, 6 }, { "mine", "RED", 604, 294, 0 }, { "mine", "RED", 643, 292, 4 },
  { "farm", "RED", 688, 331, 7 }, { "farm", "RED", 712, 332, 6 },
}) do
  add("settler", w[2], w[3], w[4], { job = w[1], way = w[5], since = math.random(0, 40) })
end
-- Builders hammer while there is something to build, and walk away for the rest.
state.builders = {}
for _, w in ipairs({ { 5, 214, 284, 7 }, { 5, 244, 284, 6 }, { 5, 262, 268, 4 }, { 10, 536, 308, 7 }, { 10, 566, 310, 6 }, { 7, 730, 154, 7 }, { 7, 754, 154, 5 } }) do
  local team = state.buildings[w[1]].team
  state.builders[#state.builders + 1] = add("settler", team, w[2], w[3], { site = w[1], post = { w[2], w[3], w[4] }, away = { w[2] + (team == "BLUE" and -26 or 14), w[3] + 26 } })
end
for _, r in ipairs({
  { "settler", "BLUE", { 160, 236 }, { 162, 270 }, { 160, 340 }, { 170, 252 }, { 130, 216 } },
  { "settler", "BLUE", { 96, 178 }, { 84, 146 }, { 130, 202 }, { 190, 226 } },
  { "settler", "RED", { 690, 210 }, { 726, 200 }, { 736, 162 }, { 676, 232 } },
  { "settler", "RED", { 640, 236 }, { 690, 252 }, { 704, 272 }, { 610, 224 } },
}) do
  local stops = {}
  for i = 3, #r do stops[i - 2] = r[i] end
  add(r[1], r[2], stops[1][1], stops[1][2], { job = "round", stops = stops, stop = 2, rest = math.random(1, 90) })
end
-- A patrol of each kind of soldier goes around in all directions.
for i, kind in ipairs({ "cavalry", "musketeer", "pikeman", "musketeer" }) do
  add(kind, "BLUE", 270 - i * 25, 206, { job = "round", march = true, rest = 0, speed = 0.24, stop = 1, stops = { { 216, 210 }, { 184, 240 }, { 200, 300 }, { 262, 306 }, { 276, 250 }, { 262, 206 } } })
end
local F = require("field")

-- ---- The camera: looks at one place after the other, until someone drags it

local VIEWS = { { 170, 190 }, { 260, 250 }, { 400, 215 }, { 600, 230 }, { 700, 200 }, { 162, 330 }, { 190, 540 }, { 580, 560 } }
local ZOOMS = { 2, 3, 1.6 }
local hint = create("hint", { x = 120, y = 336, w = 400, h = 13, text = "Drag to look around. Space comes closer, X shows the buttons.", color = "#fff6dc", fixed = true, layer = 990 })
state.camera = { x = 170, y = 190, zoom = 1, view = 1, stay = 420, rest = 0 }

local function look()
  local c = state.camera
  if input.pressed("a") then c.zoom = c.zoom % #ZOOMS + 1 end
  if input.pressed("b") then F.next_panel() end
  local zoom = camera.zoom + (ZOOMS[c.zoom] - camera.zoom) * 0.12
  if math.abs(zoom - ZOOMS[c.zoom]) < 0.002 then zoom = ZOOMS[c.zoom] end
  local x, y = input.pointer()
  local w, h = screen.w / zoom / 2, screen.h / zoom / 2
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
      local dx, dy = math.max(w, math.min(L.W - w, view[1])) - c.x, math.max(h, math.min(L.H - h, view[2])) - c.y
      local far = math.sqrt(dx * dx + dy * dy)
      if far < 3 then
        c.stay = c.stay - 1
        if c.stay <= 0 then c.view, c.stay = c.view % #VIEWS + 1, 400 end
      else
        local step = math.min(0.6, far * 0.012)
        c.x, c.y = c.x + dx / far * step, c.y + dy / far * step
      end
    end
  end
  c.x, c.y = math.max(w, math.min(L.W - w, c.x)), math.max(h, math.min(L.H - h, c.y))
  camera.zoom, camera.x, camera.y = zoom, c.x - w, c.y - h
end
camera.zoom = ZOOMS[1]

-- ---- Every tick

function update()
  state.tick = state.tick + 1
  for _, p in ipairs(state.builders) do
    if state.buildings[p.site].stage < 2 then
      if People.walk(p, p.post[1], p.post[2]) then
        p.way = p.post[3]
        if People.work(p, "build") then emit("build") end
      end
    else
      People.walk(p, p.away[1], p.away[2])
    end
  end
  People.update()
  F.update()
  B.update()
  L.update()
  P.update_puffs()
  if state.tick == 480 then hint.visible = false end
  look()
end
