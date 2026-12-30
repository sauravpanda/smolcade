-- The numbers above, the line of words, the buttons below, and the pages over the bed.

local R = require("rules")
local Waves = require("waves")
local Play = require("play")
local Tape = require("tape")
local Hand = require("hand")
local Looks = require("looks")
local art = require("art")
local put, set, lay = Looks.put, Looks.set, Looks.lay
local floor, max = math.floor, math.max
local Screen = {}

local LAYER, PAGE = Looks.SCREEN, Looks.SCREEN + 100
local LIGHT, SOFT, WARM, BAD, GOOD, COOL = "#fff6e0", "#b9b2d6", "#ffd257", "#ff9484", "#a9ec8c", "#a8dcff"
local B = Hand.BUTTONS

local function text(name, x, y, w, h, color, layer)
  return Looks.text(name, { x = x, y = y, w = w, h = h, text = "-", visible = false, color = color, layer = layer or LAYER + 5 })
end
local function show(e, words, color)
  words = tostring(words or "")
  set(e, "visible", words ~= "") -- without words an entity would be a rectangle
  if words ~= "" then set(e, "text", words) end
  if color then set(e, "color", color) end
end
local SIGN = { button = 0, sleep = 1, moon = 2, menu = 3, lock = 4, cross = 5, sell = 6, back = 7, next = 8, fast1 = 9, fast2 = 10, fast3 = 11 }
local function sign(name, kind, x, y, size, layer) return put(name, "sign", x, y, layer or LAYER + 3, size, { frame = SIGN[kind] }) end

-- ---- Above

sign("h_moon", "moon", 17, 21, 0.9)
local clock = text("h_clock", 30, 9, 58, 23, LIGHT)
local wave = text("h_wave", 90, 13, 80, 16, SOFT)
local coin = sign("h_coin", "button", 190, 21, 0.95)
local coins = text("h_coins", 204, 9, 62, 23, WARM)
sign("h_sleep", "sleep", 289, 21, 0.95)
local sleep = text("h_sleep2", 303, 9, 44, 23, COOL)
local line = text("h_line", 6, R.LINE + 3, screen.w - 12, 15, LIGHT)

-- ---- Buttons

local SPRITE = { menu = "b_menu", snooze = "b_snooze", early = "b_early", speed = "b_speed", path1 = "b_path", path2 = "b_path", sell = "b_toy", done = "b_toy",
  bed1 = "b_card", bed2 = "b_card", bed3 = "b_card", back = "b_wide", again = "b_wide", beds = "b_wide", last = "b_wide" }
for i = 1, 6 do SPRITE["toy" .. i] = "b_toy" end
local ON_PAGE = { bed1 = true, bed2 = true, bed3 = true, back = true, again = true, beds = true, last = true }
local bodies = {}
local NAMES = {} -- in a fixed order, so that the same game makes the same entities
for name in pairs(B) do NAMES[#NAMES + 1] = name end
table.sort(NAMES)
for _, name in ipairs(NAMES) do
  local b, sprite = B[name], SPRITE[name]
  bodies[name] = put("k_b_" .. name, sprite, 0, 0, ON_PAGE[name] and PAGE + 1 or LAYER + 1, 1, { visible = false })
  bodies[name].x, bodies[name].y, bodies[name].w = b.x + (b.w - math.min(b.w, art[sprite].w)) / 2, b.y + (b.h - math.min(b.h, art[sprite].h)) / 2, math.min(b.w, art[sprite].w)
end

local toys = {}
for i, kind in ipairs(R.TOYS) do
  local b = B["toy" .. i]
  toys[i] = {
    icon = put("k_icon" .. i, kind, b.x + b.w / 2 - 1, b.y + 32, LAYER + 3, 0.78),
    lock = sign("k_lock" .. i, "lock", b.x + b.w / 2, b.y + 26, 1),
    price = text("k_price" .. i, b.x + 4, b.y + 42, b.w - 8, 14, WARM),
  }
end
local paths = {}
for i = 1, 2 do
  local b = B["path" .. i]
  paths[i] = {
    icon = put("k_path_icon" .. i, "jar", b.x + 24, b.y + 41, LAYER + 3, 0.85, { visible = false }),
    name = text("k_path_name" .. i, b.x + 42, b.y + 11, 86, 17, LIGHT), price = text("k_path_price" .. i, b.x + 46, b.y + 32, 76, 17, WARM),
  }
end
local sell_icon, sell_price = sign("k_sell_icon", "sell", B.sell.x + 33, B.sell.y + 22, 0.95), text("k_sell_price", B.sell.x + 4, B.sell.y + 39, 58, 15, WARM)
local done_icon = sign("k_done_icon", "cross", B.done.x + 33, B.done.y + 29, 1)
local back_icon = sign("k_back_icon", "back", B.snooze.x + 24, B.snooze.y + 25, 1.25)
local snooze_name, snooze_left = text("k_snooze", B.snooze.x + 42, B.snooze.y + 8, 94, 19, LIGHT), text("k_left", B.snooze.x + 42, B.snooze.y + 28, 94, 13, SOFT)
local next_icon
local next_name, next_bonus = text("k_next", B.early.x + 46, B.early.y + 8, 116, 19, LIGHT), text("k_bonus", B.early.x + 46, B.early.y + 28, 116, 13, WARM)
sign("k_menu_icon", "menu", 378, 21, 0.9)
local fast = sign("k_fast", "fast1", B.speed.x + 42, B.speed.y + 25, 1.35)

local function body(name, look)
  local press = state.press
  set(bodies[name], "visible", true)
  set(bodies[name], "frame", press and press.button == name and 1 or look or 0)
end

function Screen.clock(wave_number)
  local minutes = 5 * 60 + 20 + 5 * wave_number
  return string.format("%d:%02d", minutes // 60 % 12 == 0 and 12 or minutes // 60 % 12, minutes % 60)
end

local function next_kind()
  if not Play.more_waves() then return nil end
  local number = state.now.wave + 1
  return state.plan[number] and Waves.kinds(number)[1]
end

-- What the line says when nothing else is up.
local function hint()
  local now = state.now
  if not now.started then return state.nights == 0 and "Noises want to wake you. Tap the patch to set down a jar!" or "Set down the first toy, and the night begins.", LIGHT end
  if state.nights == 0 and now.wave == 1 then
    local count = 0
    for _ in pairs(now.toys) do count = count + 1 end
    if count < 3 then return "Toys are walls too. Make the stitched way longer!", LIGHT end
    if now.wait > 500 then return "Tap a toy to make it better.", LIGHT end
  end
  if #now.ghosts > 0 then return "Your first try helps: its ghosts stay for " .. max(0, now.ghosts[#now.ghosts].ends - now.tick) // 60 .. " seconds.", "#d9c6ff" end
  local kind = next_kind()
  if kind and now.wait < 12 * 60 then return "Next: " .. R.HINT[kind], COOL end
  return R.HINT[Waves.kinds(max(1, now.wave))[1]], SOFT
end

local function draw_line()
  local press = state.press
  local x = 6
  if press and press.tile and press.why then show(line, press.why, BAD)
  elseif state.clock < state.message_until then show(line, state.message, state.message_bad and BAD or WARM)
  elseif state.selected and state.now.toys[state.selected] then
    local toy = state.now.toys[state.selected]
    local rule = R.TOY[toy.kind]
    if toy.level == 1 then show(line, rule.paths[1].name .. ": " .. rule.paths[1].about .. ".  " .. rule.paths[2].name .. ": " .. rule.paths[2].about .. ".", LIGHT)
    else show(line, rule.name .. ", " .. rule.paths[toy.path].name .. (toy.level == 3 and ". It cannot get better." or ": " .. rule.paths[toy.path].about .. "."), LIGHT) end
  else show(line, hint()) end
  if state.clock < (state.shake or 0) then x = 6 + math.sin(state.clock * 1.7) * 4 end
  set(line, "x", x)
end

local function hide(...) for _, e in ipairs({ ... }) do set(e, "visible", false) end end

local function draw_toys()
  local now = state.now
  local toy = state.selected and now.toys[state.selected]
  for i, kind in ipairs(R.TOYS) do
    local t, name = toys[i], "toy" .. i
    if toy then
      hide(bodies[name], t.icon, t.lock, t.price)
    else
      local open = Hand.open(kind)
      body(name, not open and 2 or state.tool == kind and 1 or now.coins < R.TOY[kind].cost and 2 or 0)
      set(t.icon, "visible", open)
      set(t.lock, "visible", not open)
      show(t.price, open and R.TOY[kind].cost or "wave " .. Hand.OPENS[kind], not open and SOFT or state.tool == kind and "#4a2a10" or now.coins < R.TOY[kind].cost and SOFT or WARM)
    end
  end
  for i, p in ipairs(paths) do
    local name = "path" .. i
    if not toy then hide(bodies[name], p.icon, p.name, p.price)
    else
      local price, mine = Play.better_price(toy, i), toy.level == 1 or toy.path == i
      if not mine then hide(bodies[name], p.icon, p.name, p.price) else
        local other = toy.kind
        body(name, not price and 2 or now.coins < price and 2 or 0)
        if p.icon.sprite ~= other then p.icon.sprite = other end
        set(p.icon, "visible", true)
        set(p.icon, "frame", ((i - 1) * 2 + math.min(3, toy.level + 1) - 1) * 3)
        show(p.name, R.TOY[toy.kind].paths[i].name, LIGHT)
        show(p.price, price or "best", price and now.coins < price and SOFT or WARM)
      end
    end
  end
  if toy then
    body("sell") body("done")
    set(sell_icon, "visible", true) set(done_icon, "visible", true)
    show(sell_price, "+" .. Play.worth(toy))
  else hide(bodies.sell, bodies.done, sell_icon, done_icon, sell_price) end
end

local seen_coins, bounce = 0, 0
local function draw_numbers()
  local now = state.now
  show(clock, Screen.clock(now.wave))
  show(wave, state.endless and "wave " .. now.wave or "wave " .. now.wave .. "/" .. R.WAVES)
  local have = floor(now.coins + 0.001)
  if have > seen_coins then bounce = 8 end
  seen_coins, bounce = have, max(0, bounce - 1)
  show(coins, have)
  lay(coin, "sign", 190, 21, 0.95 + bounce * 0.03)
  show(sleep, now.sleep, now.sleep <= 6 and (state.clock // 20 % 2 == 0 and BAD or COOL) or COOL)
  body("menu")
  local can = Tape.can()
  -- It asks for attention when much got through just now.
  local hurt = can and now.sleep < (state.slept_well or now.sleep) and state.clock // 12 % 2 == 0
  body("snooze", hurt and 1 or not can and 2 or 0)
  show(snooze_name, "SNOOZE")
  show(snooze_left, state.snoozes == 0 and "none left" or state.snoozes .. " left: 30s back", state.snoozes == 0 and SOFT or LIGHT)
  local kind = next_kind()
  body("early", (not now.started or not kind) and 2 or 0)
  if kind then
    if not next_icon then next_icon = put("k_next_icon", kind, 0, 0, LAYER + 3) end
    if next_icon.sprite ~= kind then next_icon.sprite = kind end
    local a = art[kind]
    local size = 34 / max(a.w, a.h)
    next_icon.w, next_icon.h = a.w * size, a.h * size
    next_icon.x, next_icon.y = B.early.x + 27 - a.w * size / 2, B.early.y + 25 - a.h * size / 2
    set(next_icon, "visible", true)
  elseif next_icon then set(next_icon, "visible", false) end
  show(next_name, not now.started and "FIRST WAVE" or kind and "NEXT " .. now.wait // 60 .. "s" or "LAST WAVE")
  show(next_bonus, now.started and kind and "now: +" .. Play.bonus() or "")
  body("speed", state.speed > 1 and 1 or 0)
  set(fast, "frame", 8 + state.speed)
end

-- ---- Pages

local panel = put("q_panel", "panel", 200, 330, PAGE, 1, { visible = false })
local big = text("q_big", 34, 118, 332, 30, WARM, PAGE + 5)
local rows, labels, cards = {}, {}, {}
for i = 1, 4 do rows[i] = text("q_row" .. i, 40, 130 + i * 28, 320, 17, LIGHT, PAGE + 5) end
for _, name in ipairs({ "again", "back", "beds", "last" }) do labels[name] = text("q_l_" .. name, B[name].x + 12, B[name].y + 15, B[name].w - 24, 19, LIGHT, PAGE + 6) end
for i, bed in ipairs(R.BEDS) do
  local b = B["bed" .. i]
  cards[i] = { text("q_card" .. i, b.x + 80, b.y + 16, 240, 21, WARM, PAGE + 6), text("q_card_about" .. i, b.x + 80, b.y + 44, 246, 14, LIGHT, PAGE + 6),
    put("q_patch" .. i, "patch", b.x + 42, b.y + 38, PAGE + 3, 1.2, { frame = (i - 1) * 8 + 6, visible = false }),
    i == 2 and put("q_mark2", "cat", b.x + 42, b.y + 42, PAGE + 4, 0.55, { visible = false }) or i == 3 and put("q_mark3", "teddy", b.x + 42, b.y + 54, PAGE + 4, 0.9, { visible = false }) or put("q_mark1", "sleeper", b.x + 36, b.y + 54, PAGE + 4, 0.75, { visible = false }) }
end

local function draw_pages()
  local open = state.page == "menu" or state.over
  local live = {}
  if open then for _, name in ipairs(Hand.live()) do live[name] = true end end
  for name in pairs(ON_PAGE) do
    if live[name] then body(name) else set(bodies[name], "visible", false) end
    if labels[name] and not live[name] then show(labels[name], "") end
  end
  for i, card in ipairs(cards) do
    local on = live["bed" .. i]
    show(card[1], on and R.BEDS[i].name or "")
    show(card[2], on and R.BEDS[i].about or "")
    for k = 3, 4 do set(card[k], "visible", on or false) end
  end
  set(panel, "visible", open and true or false)
  if not open then
    show(big, "")
    for _, row in ipairs(rows) do show(row, "") end
    return
  end
  local says = {}
  local top, high = 100, 430
  if state.page == "menu" then
    show(big, "WHICH BED TONIGHT?")
    says = { "A new night starts on the bed you choose." }
    if live.back then show(labels.back, "BACK TO SLEEP") end
  else
    local now = state.now
    local best, most = nil, 0
    for _, kind in ipairs(R.TOYS) do if state.hurt[kind] > most then best, most = kind, state.hurt[kind] end end
    if state.over == "slept" then
      show(big, "YOU SLEPT TILL SEVEN!")
      says = { "Sleep left: " .. now.sleep .. " of " .. R.SLEEP, "Noises popped: " .. now.popped, "Hardest worker: " .. (best and R.TOY[best].name or "nobody"), state.dreams == 0 and "And not one snooze!" or "Snoozes used: " .. state.dreams }
      show(labels.last, "SLEEP ON, ENDLESS")
    else
      show(big, "WIDE AWAKE AT " .. Screen.clock(now.wave))
      says = { "Wave " .. now.wave .. (state.endless and "" or " of " .. R.WAVES), "Noises popped: " .. now.popped, "Hardest worker: " .. (best and R.TOY[best].name or "nobody"), live.last and "Was it only a dream? Turn it back!" or "No snoozes left." }
      if live.last then show(labels.last, "SNOOZE! 30 SECONDS BACK", WARM) end
    end
    show(labels.again, "NEW NIGHT, SAME BED")
    show(labels.beds, "ANOTHER BED")
    high = 400
  end
  for i, row in ipairs(rows) do show(row, says[i] or "", i == 4 and GOOD or LIGHT) end
  panel.y, panel.h = top, high
end

function Screen.draw()
  -- How well it was going until a moment ago, for the button that wants to be pressed.
  if state.clock % 600 == 0 or state.now.sleep > (state.slept_well or 0) then state.slept_well = state.now.sleep end
  draw_numbers()
  draw_toys()
  draw_line()
  draw_pages()
end

return Screen
