-- South of the river, everything stands in rows: each action of all people in both colors,
-- the buildings going through their stages, rocks, and what settlers gather. `b` shows the buttons.
local P = require("pictures")
local People, B = require("people"), require("buildings")
local put, floor = P.put, math.floor
local F = {}
local panel = {} -- names of what shows now of the bars

local ROWS = {
  { "settler", "walk", "chop", "mine", "build", "forage", "farm", "fall" },
  { "musketeer", "walk", "fire", "fall", "pikeman", "walk", "stab", "fall" },
  { "cavalry", "walk", "strike", "fall", "ranger", "walk", "fire", "fall" },
  { "gun", "walk", "fire", "fall" },
}
local function label(name, text, x, y, w, more)
  local e = { x = x, y = y, w = w, h = 6, text = text, color = "#fff6dc", layer = 900 }
  for k, v in pairs(more or {}) do e[k] = v end
  return create(name, e)
end

function F.start_bars() state.panel, panel = 0, {} end
function F.start()
  F.shown = {}
  for r, row in ipairs(ROWS) do
    local kind, column = nil, 0
    for _, word in ipairs(row) do
      if P.art[word .. "_walk_0"] then kind = word else
        local x, y = 34 + column * (r == 4 and 70 or 50), 446 + (r - 1) * 80 + (r == 4 and 58 or 0)
        for i, team in ipairs({ "BLUE", "RED" }) do
          F.shown[#F.shown + 1] = People.add(kind, team, x + (i - 1) * 8, y + (i - 1) * 32, { action = word, job = "show" })
        end
        label("say_" .. kind .. word, kind .. ": " .. word, x - 25, y + 42, 50)
        column = column + 1
      end
    end
  end
  for i, kind in ipairs({ "town", "house", "barracks", "farm" }) do
    for k, team in ipairs({ "BLUE", "RED" }) do
      local times = kind == "town" and { 1, 1, 240, 240, 240 } or { 200, 200, 240, 240, 240 }
      B.add(kind, team, ({ 436, 520, 604, 702 })[i], ({ 520, 612 })[k], 2, times)
    end
  end
  B.add("province", "BLUE", 296, 772, 2, { 1, 1, 240, 240, 240 })
  for i, kind in ipairs({ "foundry", "blockhouse" }) do
    for k, team in ipairs({ "BLUE", "RED" }) do
      B.add(kind, team, 430 + (i - 1) * 156 + (k - 1) * 78, 762, 2, { 200, 200, 240, 240, 240 })
    end
  end
  local x = 228
  for columns = 2, 4 do
    for rows = 2, 5 do
      put("rocks" .. columns .. "x" .. rows, x + columns * 5, 682)
      x = x + columns * 10 + 13
    end
  end
  for i = 0, 3 do put("woods", 34 + i * 46, 686, { frame = i }) end
  put("berries", 214, 692) put("berries", 340, 640, { frame = 1 }) put("gold", 340, 606)
end

function F.update()
  for _, p in ipairs(F.shown) do
    if p.action == "walk" then
      p.since = p.since + 1
      p.steps = (p.steps + (p.kind == "cavalry" and 0.13 or 0.16)) % 8
      People.show(p, "walk", p.since < 150 and floor(p.steps) or 8)
      if p.since >= 180 then p.since, p.way = 0, (p.way + 1) % 8 end
    else
      local name = p.kind .. "_" .. p.action
      local frame = People.picture(name, p.since)
      if not frame or p.action == "fall" and p.since > 90 then p.since, frame, p.way = 0, 0, (p.way + 1) % 8 end
      People.show(p, p.action, frame)
      p.since = p.since + 1
    end
  end
end

-- ---- The buttons and bars, which stay on the screen. They exist only while they show.

local TOP, LOW = 16, 246
local function fixed(name, x, y, w, h, more)
  local e = { x = x, y = y, w = w, h = h, fixed = true, layer = 1000 }
  for k, v in pairs(more) do e[k] = v end
  create("ui_" .. name, e)
  panel[#panel + 1] = "ui_" .. name
end
local function text(name, words, x, y, w, h, more)
  more = more or {}
  fixed(name, x, y, w, h, { text = words, color = more.color or "#fff6dc", layer = more.layer or 1003 })
end
local ICONS = { "settler", "musketeer", "pikeman", "cavalry", "ranger", "house", "barracks", "farm", "foundry", "blockhouse", "build", "train", "charter", "growers", "militia", "province", "gunners", "harbour", "gun", "powder", "points", "tools", "army", "idle", "retreat", "ship" }
local function show_bars()
  fixed("top", 0, 0, 640, TOP, { sprite = "board" })
  fixed("low", 0, LOW, 640, 360 - LOW, { sprite = "board" })
  for i, good in ipairs({ "food", "wood", "gold", "people" }) do
    fixed("good" .. i, i * 66 - 62, 0, 16, 16, { sprite = "good_" .. good, layer = 1002, color = P.BLUE })
    text("count" .. i, ({ "405", "217", "150", "15/20" })[i], i * 66 - 46, 3, 44, 10)
  end
  for i, icon in ipairs(ICONS) do
    local x, y = 6 + (i - 1) % 10 * 63, LOW + 3 + (i - 1) // 10 * 37
    local wide = icon == "ship"
    fixed("button" .. i, x, y, wide and 122 or 59, 35, { sprite = wide and "wide" or "button", frame = ({ 0, 0, 2, 0, 0, 0, 0, 1, 0 })[(i * 7) % 9 + 1], layer = 1001 })
    fixed("icon" .. i, x + 4, y + 2, wide and 32 or 20, 24, { sprite = "icon_" .. icon, layer = 1002, color = P.BLUE })
    text("name" .. i, icon:upper(), x + 2, y + 26, wide and 118 or 55, 7)
  end
  for i = 0, 1 do
    fixed("ring" .. i, 500 + i * 34, 1, 20, 14, { sprite = "ring", frame = i, layer = 1002 })
    fixed("plot" .. i, 570 + i * 26, 3, 20, 10, { sprite = "plot", frame = i, layer = 1002 })
  end
  fixed("cover", 470, 0, 16, 16, { sprite = "cover", layer = 1002, color = P.RED })
end
local function show_paper()
  fixed("paper", 110, 50, 420, 200, { sprite = "scroll", layer = 1010 })
  text("line1", "SMOLONY", 140, 78, 360, 42, { layer = 1011, color = "#4a2f14" })
  text("line2", "This is how the title and the end of a match look.", 140, 140, 360, 13, { layer = 1011, color = "#4a2f14" })
  text("line3", "Press X to put it away.", 140, 164, 360, 13, { layer = 1011, color = "#4a2f14" })
end
function F.next_panel()
  state.panel = (state.panel + 1) % 3
  if state.panel == 1 then show_bars() elseif state.panel == 2 then show_paper() else
    for _, name in ipairs(panel) do remove(entities[name]) end
    panel = {}
  end
end
return F
