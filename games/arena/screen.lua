-- Draws the menu, the match and the result, and says what was tapped. Changes nothing in a match.
local Maps = require("maps")
local Rules = require("rules")
local Bots = require("bots")
local Screen = {}

local R = Rules.R
local COLORS = { "#f47c20", "#2a9fe0" } -- also different for people who see red and green alike
local LIGHT, QUIET, GOLD, ALARM = "#fff4e0", "#d9bfa8", "#ffd86b", "#ff9a86"
local MIDDLE_X, MIDDLE_Y = 240, 190 -- of the table
local PLAYER = { id = "you", name = "You", look = "you", about = "Arrows walk, Z shoots. X: lid, or a dash while you walk." }

function Screen.bot(id) return id == "you" and PLAYER or Bots.known[id] end
local LOOKS = { simmer = true, potlid = true, whistler = true, drizzle = true, percolator = true, earl = true, teaspoon = true, you = true }
local function look(id)
  local own = Screen.bot(id).look or id
  return LOOKS[own] and own or "teaspoon"
end

---- Entities by name. What is not drawn again in a tick goes away.

local drawn = {}
local function put(name, x, y, w, h, more)
  drawn[name] = true
  local e = exists(name) and entities[name] or create(name, { x = x, y = y, w = w, h = h })
  e.x, e.y, e.w, e.h = x, y, w, h
  -- First the sprite, because a new one starts at frame 0.
  if more.sprite and e.sprite ~= more.sprite then e.sprite = more.sprite end
  for field, value in pairs(more) do
    if e[field] ~= value then e[field] = value end
  end
end
local function write(name, x, y, w, h, text, color, layer)
  if text == "" then return end -- an entity without text is a rectangle
  put(name, x, y, w, h, { text = tostring(text), color = color or LIGHT, layer = layer or 1000 })
end
local function clean()
  for name, e in pairs(entities) do
    if not drawn[name] then remove(e) end
  end
  drawn = {}
end

local below = {}
-- The pictures below everything. `key` says which ones, so that they are placed only when it changes.
local function ground(key, place_all)
  if state.ground == key then return end
  state.ground = key
  for _, picture in ipairs(below) do remove(picture) end
  below = { place("table", { x = 0, y = 0, w = 480, h = 368 }) }
  place_all()
end

---- Buttons

local buttons = {}
local function button(id, x, y, w, h, text, frame, size)
  buttons[#buttons + 1] = { id, x, y, w, h }
  put("button_" .. id, x, y, w, h, { sprite = "button", frame = frame or 0, layer = 990 })
  write("button_" .. id .. "_text", x + 5, y + h / 2 - (size or 18) / 2, w - 10, size or 18, text)
end
-- The button at a place, or nil. The last one drawn is on top.
function Screen.at(x, y)
  for i = #buttons, 1, -1 do
    local b = buttons[i]
    if x >= b[2] and x < b[2] + b[4] and y >= b[3] and y < b[3] + b[5] then return b[1] end
  end
end

---- Menu

local ROWS, PAGE = 2, 8
-- What the cards show: all bots and the player, or 7 of them and MORE.
function Screen.cards()
  local all = { "you" }
  for _, id in ipairs(Bots.files) do all[#all + 1] = id end
  if #all <= PAGE then return all end
  local pages = math.ceil(#all / (PAGE - 1))
  local first, cards = (state.page % pages) * (PAGE - 1), {}
  for i = 1, PAGE - 1 do cards[#cards + 1] = all[first + i] end
  cards[#cards + 1] = "more"
  return cards
end

local function small_arena(x, y, w, h)
  local map = Maps.list[state.arena]
  local k = w / (Maps.HALF_W * 2)
  put("small_top", x, y, w, h, { sprite = "top_" .. state.arena, layer = 1 })
  for i, wall in ipairs(map.walls) do
    local ww, wh = wall.right - wall.left, wall.bottom - wall.top
    put("small_wall" .. i, x + w / 2 + (wall.left - 8) * k, y + h / 2 + (wall.top - 28) * k, (ww + 36) * k, (wh + 40) * k, { sprite = wall.look, layer = 2 })
  end
end

function Screen.menu()
  buttons = {}
  ground("menu", function() end)
  write("title", 60, 8, 360, 34, "KETTLE CLASH", GOLD)
  for s = 1, 2 do
    local id = state.chosen[s]
    local x = s == 1 and 12 or 320
    put("slot" .. s, x, 48, 148, 92, { sprite = "slot", frame = state.slot == s and 1 or 0, layer = 1 })
    put("slot" .. s .. "_kettle", x + 26, 42, 104, 80, { sprite = "big_" .. look(id), frame = s - 1, color = COLORS[s], layer = 3 })
    write("slot" .. s .. "_name", x + 6, 118, 136, 17, Screen.bot(id).name, LIGHT)
    buttons[#buttons + 1] = { "slot" .. s, x, 48, 148, 92 }
  end
  small_arena(196, 54, 88, 48)
  put("small_frame", 194, 50, 92, 56, { sprite = "arena", layer = 5 })
  write("arena_name", 166, 107, 148, 16, Maps.list[state.arena].name)
  write("arena_hint", 166, 124, 148, 14, "tap to change", QUIET)
  buttons[#buttons + 1] = { "arena", 164, 48, 152, 92 }

  local active = Screen.bot(state.chosen[state.slot])
  write("about", 12, 146, 456, 16, active.broken and "Does not work: " .. active.broken or active.about, active.broken and ALARM or QUIET)
  for i, id in ipairs(Screen.cards()) do
    local x, y = 12 + (i - 1) % 4 * 114.5, 168 + (i - 1) // 4 * 57
    local card = "card" .. i
    put(card, x, y, 112, 54, { sprite = "card", frame = id == state.chosen[state.slot] and 1 or 0, layer = 1 })
    buttons[#buttons + 1] = { "card_" .. id, x, y, 112, 54 }
    if id == "more" then
      write(card .. "_name", x + 6, y + 19, 100, 16, "MORE")
    else
      local own = Screen.bot(id)
      -- Half as large as in the slots.
      put(card .. "_kettle", x + 1, y + 2, 65, 50, { sprite = "big_" .. look(id), color = COLORS[state.slot], layer = 3 })
      write(card .. "_name", x + 50, y + 20, 58, 15, own.name, own.broken and ALARM or LIGHT)
    end
  end
  button("random", 12, 302, 112, 44, "RANDOM")
  button("fight", 160, 294, 160, 56, "FIGHT!", 1, 26)
  button("swap", 356, 302, 112, 44, "SWAP")
  clean()
end

---- Match

local function on_table(s, x, y)
  if s == 2 then x, y = -x, -y end
  return MIDDLE_X + x, MIDDLE_Y + y
end
-- From the screen to what a side counts in.
function Screen.to_side(s, x, y)
  x, y = x - MIDDLE_X, y - MIDDLE_Y
  if s == 2 then x, y = -x, -y end
  return x, y
end

local function way(x, y, s)
  if s == 2 then x, y = -x, -y end
  return math.floor(math.atan(y, x) / (2 * math.pi) * 16 + 0.5) % 16
end

local function effect(kind, s, x, y, life)
  x, y = on_table(s, x, y)
  state.effects[#state.effects + 1] = { kind = kind, x = x, y = y, age = 0, life = life, id = state.count % 40 }
  state.count = state.count + 1
end

local function say(text, weight, color)
  if weight >= state.weight then state.line, state.weight, state.line_age, state.line_color = text, weight, 0, color end
end

-- What happened in a tick becomes steam, splashes and words. Call once after each tick of the rules.
function Screen.notice(match)
  local names = { Screen.bot(match.sides[1].bot).name, Screen.bot(match.sides[2].bot).name }
  for _, event in ipairs(match.events) do
    local what, s = event[1], event[2]
    local me, foe = match.sides[s], match.sides[3 - s]
    if what ~= "splash" then emit(what) end
    if what == "shot" then effect("steam", s, me.x + me.aim_x * 20, me.y + me.aim_y * 20, 12)
    elseif what == "hit" then
      effect("splash", 3 - s, foe.x, foe.y, 15)
      state.flash[3 - s] = 5
    elseif what == "block" then effect("splash", s, me.x + me.aim_x * 17, me.y + me.aim_y * 17, 12)
    elseif what == "wind" then say(names[s] .. " builds up steam...", 1, COLORS[s])
    elseif what == "ram" then
      effect("splash", 3 - s, foe.x, foe.y, 20)
      state.flash[3 - s] = 10
      say(names[s] .. " rams " .. names[3 - s] .. "!", 3, COLORS[s])
    elseif what == "crack" then
      state.flash[3 - s] = 10
      say(names[s] .. " cracks the lid of " .. names[3 - s] .. "!", 4, COLORS[s])
    elseif what == "lost turn" then say(names[s] .. " lost a turn: " .. me.problem, 5, ALARM) end
  end
  for s = 1, 2 do
    local k = match.sides[s]
    if k.dash > 0 and match.time % 2 == 0 then effect("steam", s, k.x, k.y, 24) end
    if k.wind > 0 and match.time % 4 == 0 then effect("steam", s, k.x - k.aim_x * 8, k.y - k.aim_y * 8 - (s == 1 and 14 or -14), 18) end
    if k.health > 0 and k.health < R.health / 4 and not state.warned[s] then
      state.warned[s] = true
      say(names[s] .. " is nearly out of health!", 4, COLORS[s])
    end
  end
  if match.time == R.hot_from then say("The edge of the table gets hot!", 5, ALARM) end
  for _, e in ipairs(state.effects) do e.age = e.age + 1 end
  for i = #state.effects, 1, -1 do
    if state.effects[i].age >= state.effects[i].life then table.remove(state.effects, i) end
  end
  for s = 1, 2 do state.flash[s] = math.max(0, state.flash[s] - 1) end
  state.line_age = state.line_age + 1
  if state.line_age > 100 then state.weight = 0 end
  if state.line_age > 170 then state.line = "" end
end

local function bar(name, x, y, w, h, part, color, from_right)
  put(name .. "_back", x - 2, y - 2, w + 4, h + 4, { color = "#160e0b", layer = 900 })
  if part > 0 then put(name, from_right and x + w * (1 - part) or x, y, w * part, h, { color = color, layer = 901 }) end
end

local function head(match, s)
  local k = match.sides[s]
  local right = s == 2
  local id = "head" .. s
  put(id, right and 416 or -8, 6, 78, 60, { sprite = "big_" .. look(k.bot), frame = s - 1, color = COLORS[s], layer = 902 })
  local x = right and 276 or 62
  write(id .. "_name", x, 4, 142, 18, Screen.bot(k.bot).name, COLORS[s])
  bar("health" .. s, x, 25, 142, 17, k.health / R.health, k.health < R.health / 4 and "#e5383b" or "#57b84a", right)
  write(id .. "_health", x, 26, 142, 15, math.ceil(k.health))
  bar("steam" .. s, x, 48, 142, 9, k.steam / R.steam, k.steam < R.shot_cost and "#8d99a6" or "#e8f4ff", right)
end

local function kettle(match, s)
  local k = match.sides[s]
  local x, y = on_table(s, k.x, k.y)
  local id = "kettle" .. s
  local hop = (k.vx ~= 0 or k.vy ~= 0) and k.dash == 0 and math.abs(math.sin(match.time * 0.25)) * 3 or 0
  if k.wind > 0 then x = x + (match.time // 2 % 2 == 0 and 1.2 or -1.2) end
  local color = state.flash[s] > 0 and "#ffffff" or COLORS[s]
  if k.health == 0 or k.failed then
    -- Out of steam: it sinks down.
    put(id, x - 34, y - 20, 80, 42, { sprite = "kettle_" .. look(k.bot), frame = way(k.aim_x, k.aim_y, s), color = "#8b8580", layer = y })
    return
  end
  if k.bot == "you" then put(id .. "_ring", x - 24, y - 10, 48, 33, { sprite = "ring", layer = -1 }) end
  put(id, x - 32, y - 36 - hop, 76, 60, { sprite = "kettle_" .. look(k.bot), frame = way(k.aim_x, k.aim_y, s), color = color, layer = y })
  if k.shield then
    local up = s == 1 and k.aim_y < -0.05 or s == 2 and k.aim_y > 0.05
    put(id .. "_lid", x - 36, y - 38, 72, 68, { sprite = "lid", frame = way(k.aim_x, k.aim_y, s), color = color, layer = up and y - 0.5 or y + 0.5 })
  end
  if k.stun > 0 then
    for i = 0, 2 do
      local a = match.time * 0.12 + i * 2.1
      put(id .. "_star" .. i, x + math.cos(a) * 14 - 6, y - 38 + math.sin(a) * 5, 12, 12, { sprite = "star", layer = 500 })
    end
  end
  if k.burning and match.time % 12 < 6 then put(id .. "_hot", x - 9, y - 42, 18, 18, { sprite = "steam", frame = match.time // 3 % 4, layer = 500 }) end
end

local WHY = { health = "The other kettle is empty.", time = "More health when the time was up.", failed = "", both = "Both at the same moment." }

local function result(match)
  put("sheet", 90, 72, 300, 226, { sprite = "sheet", layer = 950 })
  local w = match.winner
  if w == 0 then
    write("result", 105, 86, 270, 28, "A DRAW", GOLD)
    for s = 1, 2 do put("result_kettle" .. s, 40 + s * 96, 112, 104, 80, { sprite = "big_" .. look(match.sides[s].bot), frame = s - 1, color = COLORS[s], layer = 951 }) end
  else
    local bot = match.sides[w].bot
    write("result", 105, 86, 270, 28, bot == "you" and "YOU WIN!" or string.upper(Screen.bot(bot).name) .. " WINS!", COLORS[w])
    put("result_kettle", 192, 112, 104, 80, { sprite = "big_" .. look(bot), color = COLORS[w], layer = 951 })
  end
  local loser = match.sides[w == 1 and 2 or 1]
  local why = WHY[match.reason]
  if match.reason == "failed" then why = Screen.bot(loser.bot).name .. " " .. loser.failed .. (loser.problem ~= loser.failed and ": " .. loser.problem or ".") end
  if match.reason == "time" and w == 0 then why = "Equal health when the time was up." end
  write("why", 102, 194, 276, 14, why, QUIET)
  for s = 1, 2 do
    local c = match.sides[s].count
    local x = s == 1 and 102 or 244
    write("stat" .. s .. "a", x, 211, 134, 14, c.hits .. " of " .. c.shots .. " shots hit", COLORS[s])
    write("stat" .. s .. "b", x, 227, 134, 14, "rams: " .. c.rams .. ", blocks: " .. c.blocks, COLORS[s])
  end
  button("replay", 98, 248, 90, 42, "REPLAY", 0, 16)
  button("again", 192, 248, 96, 42, "NEW", 1, 18)
  button("menu", 292, 248, 90, 42, "MENU", 0, 16)
end

function Screen.match(match)
  buttons = {}
  ground("arena" .. match.arena, function()
    below[2] = place("top_" .. match.arena, { x = 8, y = 68, w = 464, h = 244 })
  end)
  for i, w in ipairs(Maps.list[match.arena].walls) do
    local x, y = on_table(1, w.left - 8, w.top - 28)
    put("wall" .. i, x, y, w.right - w.left + 36, w.bottom - w.top + 40, { sprite = w.look, layer = MIDDLE_Y + (w.top + w.bottom) / 2 })
  end
  local cw, ch = Rules.cool(match)
  if cw < Maps.HALF_W then
    local hot = { sprite = "hot", layer = -2 }
    local dx, dy = Maps.HALF_W - cw, Maps.HALF_H - ch
    put("hot1", 8, 68, dx, 244, hot)
    put("hot2", 472 - dx, 68, dx, 244, hot)
    put("hot3", 8 + dx, 68, cw * 2, dy, hot)
    put("hot4", 8 + dx, 312 - dy, cw * 2, dy, hot)
  end
  for s = 1, 2 do
    kettle(match, s)
    head(match, s)
    for i, d in ipairs(match.sides[s].shots) do
      local x, y = on_table(s, d.x, d.y)
      put("drop" .. s .. "_" .. i, x - 7, y - 7, 14, 14, { sprite = "drop", color = COLORS[s], layer = y + 6 })
    end
  end
  for _, e in ipairs(state.effects) do
    local size, frames = e.kind == "steam" and 18 or 30, e.kind == "steam" and 6 or 5
    put("effect" .. e.id, e.x - size / 2, e.y - size / 2 - (e.kind == "steam" and e.age * 0.4 or 0), size, size,
      { sprite = e.kind, frame = e.age * frames // e.life, layer = 400 })
  end
  local left = math.ceil((R.length - match.time) / 60)
  write("time", 208, 8, 64, 30, left, left <= 10 and ALARM or LIGHT)
  if match.over and state.after > 70 then
    result(match)
  else
    button("menu", 8, 316, 70, 40, "MENU", 0, 16)
    if not state.person then button("fast", 402, 316, 70, 40, state.fast and "FAST" or "SPEED", state.fast and 1 or 0, 16) end
    write("line", 84, 327, 312, 18, state.line, state.line_color or LIGHT)
  end
  clean()
end

return Screen
