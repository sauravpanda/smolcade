-- What stays in place on the screen: the way to the cherry, coins, hints and the shop.
local Rules = require("rules")
local Looks = require("looks")
local Art = require("art")
local Screen = {}
local floor, max, min, sin = math.floor, math.max, math.min, math.sin

-- ---- Where the buttons are, for the finger, for tests and for simulated players

function Screen.row(i) return 14, 60 + (i - 1) * 40, 280, 38 end
function Screen.again() return 318, 208, 148, 76 end
local function inside(px, py, x, y, w, h) return px >= x and px < x + w and py >= y and py < y + h end

function Screen.price(i)
  local item = Rules.SHOP[i]
  return item.cost[state.has[item.key] + 1]
end

function Screen.buy(i)
  local cost = Screen.price(i)
  if cost and state.coins >= cost then
    state.coins = state.coins - cost
    local key = Rules.SHOP[i].key
    state.has[key] = state.has[key] + 1
    state.bought = { i = i, at = state.clock }
    emit("buy")
  else
    state.refused = { i = i, at = state.clock }
  end
end

-- Returns true if the next throw should start. `pick` is what the keys chose: 0 is AGAIN.
function Screen.shop(fresh)
  if state.since < 20 then return end
  local n = #Rules.SHOP
  local px, py = input.pointer()
  if px then
    if not fresh then return end
    for i = 1, n do if inside(px, py, Screen.row(i)) then Screen.buy(i) end end
    return inside(px, py, Screen.again())
  end
  if input.pressed("down") then state.pick = (state.pick or 0) % n + 1
  elseif input.pressed("up") then state.pick = ((state.pick or 0) - 2) % n + 1
  elseif input.pressed("left") then state.pick = 1
  elseif input.pressed("right") then state.pick = 0 end
  if input.pressed("a") then
    if (state.pick or 0) == 0 then return true end
    Screen.buy(state.pick)
  end
end

-- ---- Drawing

local function pic(name, sprite, x, y, w, h, layer, frame) Looks.put(name, x, y, w, h, layer or 50, sprite, frame, nil, true) end
local function words(name, text, x, y, w, h, color, layer) Looks.write(name, text, x, y, w, h, color, true, layer) end
local function ink(name, text, x, y, w, h, color, layer)
  Looks.put(name, x - w / 2, y, w, h, layer or 62, nil, nil, color, true, text)
end

local TRACK_X, TRACK_W = 116, 248
local function map()
  pic("map", "track", 110, 7, 260, 12, 40)
  local function at(x) return TRACK_X + TRACK_W * max(0, min(1, x / Rules.SCALE / Rules.GOAL)) end
  if state.best > 0 then pic("mapbest", "pip", at(state.best * Rules.SCALE) - 3, 10, 6, 6, 41, 1) end
  for i, ghost in ipairs(state.ghosts) do
    if not ghost.used then
      Looks.put("mapghost" .. i, at(ghost.x) - 6.5, 5, 13, 13, 42, "leftover", 0, Looks.FLAVORS[i], true)
    end
  end
  pic("mapcherry", "cherry", 361, -3, 18, 23, 43)
  pic("mapme", "pudding", at(state.p.x) - 10, 2, 20, 20, 44, state.diving and 16 or 0)
end

local function purse(coins)
  pic("purseback", "pill", 382, 24, 92, 22, 40)
  pic("pursecoin", "coin", 386, 26, 18, 18, 41, floor(state.clock / 6) % 8)
  words("purse", coins, 438, 27.5, 62, 15, "#ffe27a", 45)
end

local function hint(text, x, y, w)
  pic("hintback", "pill", x - w / 2, y - 6, w, 30, 46)
  words("hint", text, x, y, w - 20, 17, "#ffffff", 47)
end

local function hand(x, y, down) pic("hand", "hand", x, y - (down and 0 or 7), 34, 40, 48) end

local function flying()
  local p = state.p
  pic("farback", "pill", 6, 24, 92, 22, 40)
  words("far", max(0, floor(p.x / Rules.SCALE)) .. " m", 52, 27.5, 84, 15, "#ffffff", 45)
  purse(state.coins + state.got)
  if state.combo > 1 then words("combo", "x" .. state.combo, 440, 48, 60, 18 + min(10, state.combo), "#ff9dbb", 45) end
  -- What a tap would use: first the leftovers you caught, then cream.
  local x = 10
  for i, which in ipairs(state.stack) do
    Looks.put("tap" .. i, x, 284, 28, 28, 45, "leftover", 0, Looks.FLAVORS[which], true)
    x = x + 25
  end
  for i = 1, state.cream do pic("cream" .. i, "item", x, 286, 26, 26, 45, 3); x = x + 18 end
  for i = 1, state.crust do pic("crustleft" .. i, "item", 450 - (i - 1) * 20, 288, 24, 24, 45, 5) end
  if #state.stack > 0 and state.taught.leap < 2 then
    hint("TAP TO HOP OFF A LEFTOVER", 240, 270, 300)
    hand(396, 268, state.clock % 40 < 8)
  elseif state.aim and state.taught.slam < 3 and not state.diving then
    hint("HOLD TO DIVE ONTO IT", 240, 270, 260)
    hand(376, 268, state.clock % 40 < 28)
  end
  if state.ride and state.taught.ride < 2 then hint("TAP TO JUMP OFF", 240, 270, 200) end
end

local function ready()
  local p = state.p
  local x = (p.x - camera.x) * camera.zoom
  local y = (p.y - camera.y) * camera.zoom
  if state.throws == 0 and state.mode == "ready" then
    pic("title", "title", 122, 20 + sin(state.clock * 0.05) * 3, 236, 100, 45)
  else purse(state.coins) end
  if state.mode == "charge" then
    pic("meter", "meter", x - 62, y - 92, 26, 124, 45)
    pic("needle", "pointer", x - 40, y - 92 + 112 - 100 * state.power - 7, 22, 14, 46)
  end
  if state.throws < 2 then
    if state.mode == "ready" then hint("HOLD, THEN LET GO", 240, 282, 230) else hint(state.power > 0.8 and "NOW!" or "WAIT FOR THE TOP ...", 240, 282, 230) end
    if state.mode == "ready" then hand(x + 6, y + 6, state.clock % 50 < 25) end
  elseif state.mode == "ready" then hint("HOLD", 240, 286, 90) end
end

local function clock(ticks) return ("%d:%02d"):format(ticks // 3600, ticks // 60 % 60) end

local function shop()
  local slide = 240 * max(0, 1 - state.since / 14) ^ 2
  pic("veil", "veil", 0, 0, screen.w, screen.h, 49)
  pic("board", "board", 6 - slide, 46, 296, 268, 50)
  for i, item in ipairs(Rules.SHOP) do
    local x, y, w, h = Screen.row(i)
    x = x - slide
    local cost, level = Screen.price(i), state.has[item.key]
    local can = cost and cost <= state.coins
    local b, r = state.bought, state.refused
    local pop = b and b.i == i and state.clock - b.at < 12 and 3 * sin((state.clock - b.at) / 12 * math.pi) or 0
    local shake = r and r.i == i and state.clock - r.at < 14 and 3 * sin((state.clock - r.at) * 1.3) or 0
    x = x + shake
    pic("card" .. i, "card", x - pop, y - pop, w + 2 * pop, h + 2 * pop, 51, can and 2 or cost and 1 or 0)
    pic("cardpic" .. i, "item", x + 4 - pop, y + 2 - pop, 32 + 2 * pop, 32 + 2 * pop, 52, i - 1)
    ink("cardname" .. i, item.name, x + 118, y + 4, 156, 13, "#5a2d1a")
    ink("cardabout" .. i, item.about, x + 118, y + 18.5, 164, 11, "#80563a")
    for k = 1, #item.cost do pic("pip" .. i .. "_" .. k, "pip", x + 236 - #item.cost * 4 + (k - 1) * 8, y + 22, 7.5, 7.5, 52, k <= level and 1 or 0) end
    if cost then
      pic("cardcoin" .. i, "coin", x + 209, y + 5, 15, 15, 52)
      ink("cardcost" .. i, cost, x + 247, y + 5, 46, 15, can and "#5a2d1a" or "#a58a6c")
    else ink("cardcost" .. i, "FULL", x + 236, y + 6, 60, 13, "#a3541c") end
    if state.pick == i then pic("pick", "pointer", x - 6 + 2 * sin(state.clock * 0.2), y + 10, 22, 14, 55) end
  end
  purse(state.coins)

  local x = 318 + slide
  pic("result", "result", x, 52, 148, 128, 50)
  if state.mode == "won" then
    words("resulttop", "CHERRY ON TOP!", x + 74, 64, 130, 17, "#ff9dbb")
    words("resultfar", clock(state.won), x + 74, 86, 130, 28, "#ffe27a")
    words("result1", state.won_throws .. " helpings", x + 74, 122, 130, 15)
    words("result2", "The end. Seconds?", x + 74, 146, 130, 13, "#ffd9e4")
  else
    -- The meters count up.
    local t = min(1, state.since / 35)
    words("resulttop", state.record and "NEW BEST!" or "SPLAT.", x + 74, 62, 130, 14, state.record and "#8fe0ae" or "#ffd9e4")
    words("resultfar", floor(state.meters * t) .. " m", x + 74, 78, 130, 30, "#ffe27a")
    words("result1", "Way +" .. state.pay.far .. "  Height +" .. state.pay.high, x + 74, 114, 134, 11.5)
    words("result2", "Coins and slams +" .. state.pay.got, x + 74, 129, 134, 11.5)
    words("result3", "BEST " .. state.best .. " m", x + 74, 150, 130, 13, "#ffd9e4")
  end
  local ax, ay, aw, ah = Screen.again()
  local beat = state.since > 20 and 2 * sin(state.clock * 0.12) or 0
  pic("go", "go", ax + slide - beat, ay - beat, aw + 2 * beat, ah + 2 * beat, 51, state.pick == 0 and 1 or 0)
  words("gotext", "AGAIN!", ax + slide + aw / 2, ay + 21, aw - 20, 30, "#ffffff")
  if state.pick == 0 then pic("pick", "pointer", ax - 12 + 2 * sin(state.clock * 0.2), ay + 28, 22, 14, 55) end
end

function Screen.draw()
  map()
  if state.mode == "ready" or state.mode == "charge" then ready()
  elseif state.mode == "fly" then flying()
  elseif state.mode == "shop" or state.mode == "won" and state.since > 170 then shop() end
end

return Screen
