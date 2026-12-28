-- The sample: two small colonies with every kind of work, buildings that rise and burn, a
-- battle, and south of the river all pictures in rows.
local P = require("pictures")
local Land, People, B, F = require("land"), require("people"), require("buildings"), require("field")
local put, add, random = P.put, People.add, math.random
local S = { w = 800, h = 800, views = { { 170, 190 }, { 260, 250 }, { 400, 215 }, { 600, 230 }, { 700, 200 }, { 162, 330 }, { 190, 540 }, { 580, 560 } } }

local WOODS = { { 70, 34, 70, 7 }, { 230, 30, 60, 6 }, { 380, 26, 60, 6 }, { 470, 60, 30, 3 }, { 640, 30, 80, 8 }, { 776, 60, 26, 4 }, { 420, 320, 60, 5 }, { 786, 220, 12, 2 }, { 20, 330, 20, 2 }, { 250, 328, 24, 2 }, { 510, 336, 24, 2 } }

function S.start()
  local buildings, things = {}, {}
  for i, b in ipairs({
    { "town", "BLUE", 158, 172, 2 }, { "house", "BLUE", 74, 126, 2 }, { "barracks", "BLUE", 292, 126, 2 },
    { "farm", "BLUE", 80, 288, 2 }, { "house", "BLUE", 232, 262, 0, { 700, 700, 900, 500, 500 } },
    { "town", "RED", 640, 178, 3 }, { "house", "RED", 742, 132, 2, { 500, 500, 500, 800, 600 } }, { "barracks", "RED", 528, 132, 2 },
    { "farm", "RED", 700, 312, 2 }, { "barracks", "RED", 556, 282, 1, { 700, 900, 900, 500, 500 } },
  }) do
    buildings[i] = { kind = b[1], x = b[3], y = b[4] }
    B.add(b[1], b[2], b[3], b[4], b[5], b[6])
  end
  for i, t in ipairs({
    { "wood", 330, 292, 2, 2, 0 }, { "food", 30, 190, 2, 2, 0 }, { "gold", 26, 232, 2, 2 }, { "wood", 468, 300, 2, 2, 1 }, { "food", 776, 268, 2, 2, 1 }, { "gold", 624, 292, 2, 2 },
    { "rock", 372, 92, 2, 3 }, { "rock", 430, 124, 4, 3 }, { "rock", 396, 286, 3, 2 }, { "well", 226, 216, 1, 1 }, { "cart", 88, 232, 2, 1 }, { "stall", 712, 234, 2, 2 },
    { "cannon", 330, 176, 2, 1 }, { "cannon", 334, 238, 2, 1 }, { "logpile", 366, 304, 2, 1 }, { "garden", 34, 150, 3, 2 }, { "stump", 352, 278, 1, 1 }, { "palisade", 344, 128, 4, 1 },
    { "bush", 118, 150, 1, 1 }, { "bush", 596, 164, 1, 1 }, { "bush", 214, 150, 1, 1 }, { "jetty", 162, 352, 1, 1 },
  }) do
    things[i] = { kind = t[1], x = t[2], y = t[3], columns = t[4], rows = t[5], frame = t[6], color = t[1] == "stall" and P.RED or nil }
  end
  local given = #things
  local function free(x, y)
    if (x - 400) ^ 2 + ((y - 210) / 0.6) ^ 2 < 100 ^ 2 then return false end -- the battle
    for _, b in ipairs(buildings) do
      local left, up, right, down = Land.room(b.kind)
      if x > b.x - left - 6 and x < b.x + right + 6 and y > b.y - up - 4 and y < b.y + down + 6 then return false end
    end
    for i, t in ipairs(things) do
      local gap = i <= given and 24 or 11
      if (x - t.x) ^ 2 + ((y - t.y) / 0.75) ^ 2 < gap ^ 2 then return false end
    end
    return y > 16 and y < 334
  end
  for _, wood in ipairs(WOODS) do
    local x, y, far, count = table.unpack(wood)
    for _ = 1, count do
      for _ = 1, 30 do
        local a, r = random() * 6.283, far * math.sqrt(random())
        local tx, ty = x + math.cos(a) * r, y + math.sin(a) * r * 0.6
        if free(tx, ty) then things[#things + 1] = { kind = "tree", x = tx, y = ty } break end
      end
    end
  end
  Land.start({
    w = S.w, h = S.h, seed = 3, things = things, buildings = buildings,
    roads = { { buildings[1], buildings[6] }, { buildings[1], { x = 162, y = 338 } } },
    river = { { -40, 372 }, { 80, 362 }, { 190, 376 }, { 300, 392 }, { 420, 384 }, { 540, 370 }, { 660, 380 }, { 850, 398 } },
  })
  put("boat", 200, 368, { color = P.BLUE })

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
  People.start_battle(400, 210)
  F.start()
end

function S.update()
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
  F.update()
end
return S
