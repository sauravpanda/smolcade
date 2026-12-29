-- The bars, buttons, hints and words: everything on the screen that is not the map.

local R = require("rules")
local Flow = require("flow")
local Works = require("works")
local Looks = require("looks")
local art = require("art")
local GOALS, MACHINES, NAMES, TOOLS = R.GOALS, R.MACHINES, R.NAMES, R.TOOLS
local put, set, CENTER, FRAME = Looks.put, Looks.set, Looks.CENTER, Looks.FRAME
local floor, min, max = math.floor, math.min, math.max
local Screen = {}

local LAYER = 1000
local W, BAR, SLOT = screen.w, R.BOTTOM, screen.w / 6
local LIGHT, SOFT, WARM, GOOD = "#fff4d6", "#c9bfa4", "#ffcf6b", "#a8e08a"

local function text(name, x, y, w, h, color, layer)
  return create(name, { x = x, y = y, w = w, h = h, text = "-", visible = false, color = color, layer = layer or LAYER + 3 })
end
local function show(e, words, color)
  words = tostring(words)
  set(e, "visible", words ~= "") -- without words an entity would be a rectangle
  if words ~= "" then set(e, "text", words) end
  if color then set(e, "color", color) end
end

-- ---- The bar above: the goal, how far it is, and the coins

put("u_top", "top", 0, 0, LAYER)
put("u_bottom", "bottom", 0, BAR, LAYER)
local goal_icon = put("u_goal", "good", 24, 22, LAYER + 2, { scale = 1.9 })
local goal_name = text("u_goal_name", 48, 4, 222, 17, LIGHT)
local goal_have = text("u_goal_have", 272, 4, 98, 17, WARM)
create("u_bar_back", { x = 50, y = 26, w = 316, h = 10, color = "#0d1420", layer = LAYER + 1 })
local goal_bar = create("u_bar", { x = 51, y = 27, w = 0, h = 8, color = "#ffb93f", layer = LAYER + 2 })
put("u_coin", "coin", 392, 22, LAYER + 2)
local coins = text("u_coins", 406, 11, 70, 22, WARM)
local line = text("u_line", 6, 46, W - 12, 16, LIGHT)

local function good_name(kind) return NAMES[kind]:sub(1, 1):upper() .. NAMES[kind]:sub(2) end

-- ---- The buttons below

local buttons = {}
for i = 1, 6 do
  local x = (i - 1) * SLOT
  buttons[i] = {
    body = put("u_b" .. i, "button", x + SLOT / 2, BAR + 31, LAYER + 1),
    icon = put("u_i" .. i, "icon", x + 25, BAR + 25, LAYER + 2),
    name = text("u_n" .. i, x + 6, BAR + 43, SLOT - 12, 12, LIGHT),
    note = text("u_c" .. i, x + 42, BAR + 17, 32, 15, WARM),
  }
end
-- What is selected, over the first two buttons.
local about = text("u_about", 6, BAR + 8, 2 * SLOT - 12, 18, LIGHT)
local about_more = text("u_about2", 6, BAR + 33, 2 * SLOT - 12, 15, SOFT)

local ICON = { digger = 0, kiln = 1, splitter = 2, bench = 3, smith = 4, remove = 5, turn = 6, faster = 7, done = 8, lock = 9 }
local OPENS_AT = {}
for i, goal in ipairs(GOALS) do if goal.opens then OPENS_AT[goal.opens] = i end end

-- Which button is at x, y: a number from 1 to 6, or nil.
function Screen.button_at(x, y)
  if y < BAR or x < 0 or x >= W then return nil end
  return floor(x / SLOT) + 1
end

local function draw_button(i, icon, name, note, look)
  local b = buttons[i]
  local hidden = icon == nil
  set(b.body, "visible", not hidden)
  set(b.icon, "visible", not hidden)
  if hidden then
    show(b.name, "")
    return show(b.note, "")
  end
  local down = state.press and state.press.button == i
  set(b.body, "frame", down and 1 or look == "off" and 2 or look == "on" and 1 or 0)
  set(b.icon, "frame", ICON[icon])
  show(b.name, name, look == "off" and SOFT or LIGHT)
  show(b.note, note, look == "off" and SOFT or WARM)
end

local function draw_tools()
  show(about, "")
  show(about_more, "")
  for i, tool in ipairs(TOOLS) do
    if tool == "remove" then
      draw_button(i, "remove", "REMOVE", "", state.tool == tool and "on")
    elseif not state.open[tool] then
      draw_button(i, "lock", "goal " .. OPENS_AT[tool], "", "off")
    else
      local look = state.tool == tool and "on" or state.coins < Works.price(tool) and "off"
      draw_button(i, tool, MACHINES[tool].name:upper(), MACHINES[tool].cost, look)
    end
  end
end

-- ---- What the line says

local function list(kinds)
  local words = {}
  for i, kind in ipairs(kinds) do words[i] = NAMES[kind] end
  return table.concat(words, #kinds == 2 and " and " or ", ")
end

-- What a machine does and why it stands still, in one line.
function Screen.describe(thing)
  local kind = thing.kind
  if kind == "belt" then return "A belt. It takes from behind and from both sides." end
  if kind == "crossing" then return "Two belts cross here. They do not mix." end
  if thing.why and kind == "splitter" then return "Splitter: nothing beside it takes " .. NAMES[thing.items[1].kind] .. " now." end
  if kind == "splitter" then return "It shares goods among all belts and machines beside it." end
  local name = MACHINES[kind].name
  if thing.why == "full" then return name .. ": full. Its front leads nowhere, or the way is blocked." end
  if thing.why == "wrong" then
    local recipe = Flow.recipe_of(thing)
    if recipe and kind ~= "kiln" then return "It makes " .. NAMES[recipe.makes] .. " and has no use for " .. NAMES[thing.what] .. "." end
    return name .. ": it has no use for " .. NAMES[thing.what] .. "."
  end
  if thing.why == "waits" and thing.what then
    for _, have in ipairs(R.GOODS) do
      if (thing.has[have] or 0) >= R.HOLDS then return name .. ": full of " .. NAMES[have] .. ", waits for " .. NAMES[thing.what] .. "." end
    end
    return name .. ": waits for " .. NAMES[thing.what] .. "."
  end
  if kind == "digger" then return "It digs " .. NAMES[state.fields[thing.tile]] .. "." end
  if kind == "kiln" then return thing.why and "Kiln: waits for wax, sand or ore." or "It makes " .. NAMES[thing.making or "glass"] .. "." end
  if kind == "bench" then
    local recipe = Flow.recipe_of(thing)
    for _, have in ipairs(R.GOODS) do
      if thing.why and (thing.has[have] or 0) > 0 then return "Bench: has " .. NAMES[have] .. ", waits for something that fits." end
    end
    if thing.why or not recipe then return "Bench: waits for two goods that fit together." end
    return "It makes " .. NAMES[recipe.makes] .. " from " .. list(recipe.needs) .. "."
  end
  return "It makes beacons from lanterns, mirrors and candles."
end

local function draw_selected(thing)
  local machine = MACHINES[thing.kind]
  local name = machine and machine.name or thing.kind == "belt" and "Belt" or "Crossing"
  show(about, thing.level and thing.has and name .. ", level " .. thing.level or name)
  if thing.has then
    local share = floor(thing.busy * 20 + 0.5) * 5
    show(about_more, "works " .. share .. "% of the time", share > 90 and GOOD or SOFT)
  else
    show(about_more, machine and "" or "free")
  end
  draw_button(1)
  draw_button(2)
  if thing.dir then draw_button(3, "turn", "TURN", "") else draw_button(3) end
  local price = Works.better_price(thing)
  if not thing.has then draw_button(4)
  elseif not state.open.faster then draw_button(4, "lock", "goal " .. OPENS_AT.faster, "", "off")
  elseif not price then draw_button(4, "faster", "FASTEST", "", "off")
  else draw_button(4, "faster", "FASTER", price, state.coins < price and "off") end
  draw_button(5, "remove", "REMOVE", thing.paid and thing.paid > 0 and "+" .. thing.paid or "")
  draw_button(6, "done", "DONE", "")
end

function Screen.say(words, seconds)
  state.message, state.message_until = words, state.tick + (seconds or 4) * 60
end

-- ---- Help for the first minute

local ring = put("v_ring", "ring", 0, 0, Looks.MARKS, { visible = false })
local pointer = put("v_hand", "hand", 0, 0, Looks.MARKS + 1, { visible = false })
local function at_tile(e, sprite, tile)
  local c = CENTER[tile]
  e.x, e.y = c.x - art[sprite].x, c.y - art[sprite].y
end

-- The wax tile that is closest to the pier.
function Screen.first_tile()
  local best, best_far
  for tile = 1, R.COLUMNS * R.ROWS do
    if state.fields[tile] == "wax" then
      local column, row = Flow.place_of(tile)
      local far = 13 - column + math.abs(row - 6)
      if not best or far < best_far then best, best_far = tile, far end
    end
  end
  return best
end

local function first_digger()
  for tile = 1, R.COLUMNS * R.ROWS do
    local thing = state.things[tile]
    if thing and thing.kind == "digger" then return thing end
  end
end

local function hint()
  local goal = GOALS[state.goal]
  if state.goal > 1 then return goal and (state.have > 0 and goal.later or goal.hint) or "The bay is bright. Build on as you like." end
  local digger = first_digger()
  if not digger then return "Tap the blinking wax to set down a digger." end
  if state.delivered.wax > 0 then return goal.hint end
  local next_to = state.things[Flow.BESIDE[digger.tile][digger.dir]]
  if next_to and next_to.kind == "belt" and #next_to.items > 0 then return "The wax is on its way. The belt must end at the pier." end
  return "Now drag from the digger to the pier. That lays a belt."
end

-- A ring blinks on the first tile, then a hand shows the first drag.
local function draw_help()
  local help_ring, help_hand
  if state.phase == "playing" and state.goal == 1 and state.delivered.wax == 0 and not state.press then
    local digger = first_digger()
    if not digger then
      help_ring = Screen.first_tile()
      ring.visible = state.tick % 40 < 28
    else
      local next_to = state.things[Flow.BESIDE[digger.tile][digger.dir]]
      if not (next_to and next_to.kind ~= "digger") then
        help_hand = digger.tile
      end
    end
  end
  if help_ring then
    at_tile(ring, "ring", help_ring)
    set(ring, "frame", 0)
  elseif state.press and state.press.tile and not state.press.dragged then
    local ok = not state.tool or state.tool == "remove" or state.things[state.press.tile] or Works.can_place(state.tool, state.press.tile)
    at_tile(ring, "ring", state.press.tile)
    set(ring, "frame", ok and 0 or 1)
    set(ring, "visible", true)
  elseif state.selected then
    at_tile(ring, "ring", state.selected)
    set(ring, "frame", 0)
    set(ring, "visible", true)
  else
    set(ring, "visible", false)
  end
  set(pointer, "visible", help_hand ~= nil)
  if help_hand then
    -- Along the row to the shore, along the shore, and onto the pier.
    local from, to = CENTER[help_hand], CENTER[Works.PIER[2]]
    local along, down = to.x - R.TILE - from.x, to.y - from.y
    local way = max(0, min(1, (state.tick % 150 - 20) / 100)) * (along + math.abs(down) + R.TILE)
    local x = from.x + min(way, along) + max(0, way - along - math.abs(down))
    local y = from.y + (down > 0 and 1 or -1) * max(0, min(way - along, math.abs(down)))
    pointer.x, pointer.y = x - art.hand.x, y - art.hand.y
  end
end

-- ---- The lamps on the water, the lighthouse, and the coins that rise from the pier

local LAMPS = { { 14.2, 3.2 }, { 15.1, 3.9 }, { 14.5, 8.6 }, { 15.2, 9.2 }, { 14.1, 9.7 }, { 15.3, 7.9 }, { 14.7, 10.4 }, { 14.6, 4.3 } }
local lamps = {}
for i, at in ipairs(LAMPS) do
  lamps[i] = put("w_lamp" .. i, "buoy", (at[1] - 0.5) * R.TILE, R.TOP + (at[2] - 0.5) * R.TILE, 8)
end
local tower = put("w_tower", "lighthouse", 14.5 * R.TILE, R.TOP + 1.9 * R.TILE, 9)
local beam = put("w_beam", "beam", 14.5 * R.TILE, R.TOP + 1.9 * R.TILE - 49, 500, { visible = false })
local boat = put("w_boat", "boat", 463, R.TOP + 5.6 * R.TILE, 8, { scale = 0.8 })
local waves = {}
for i = 1, 5 do waves[i] = put("w_wave" .. i, "wave", 0, 0, 7) end

local function draw_water()
  local tick = state.tick + (state.idle or 0)
  for i, lamp in ipairs(lamps) do
    lamp.y = R.TOP + (LAMPS[i][2] - 0.5) * R.TILE - art.buoy.y + floor(math.sin(tick / 40 + i * 2) * 1.5 * 8) / 8
    set(lamp, "frame", state.reached[i] and 1 + (tick // 12 + i) % 3 or 0)
  end
  boat.y = R.TOP + 5.6 * R.TILE - art.boat.y * 0.8 + floor(math.sin(tick / 55) * 1.5 * 8) / 8
  for i, wave in ipairs(waves) do
    local t = (tick + i * 173) % 480
    wave.x = 13.35 * R.TILE + (i * 37 % 40) - t / 40 - art.wave.x
    wave.y = R.TOP + (i * 61 % 290) + 15 - art.wave.y
    set(wave, "frame", min(7, t // 60))
  end
  local lit = state.reached[#GOALS] ~= nil
  set(tower, "frame", lit and 1 or 0)
  set(beam, "visible", lit)
  if lit then set(beam, "frame", tick // 5 % 16) end
end

local pops = {}
function Screen.pop(tile, kind)
  -- Not more than 6 at once: a fast pier would hide itself.
  if #pops >= 6 then return end
  state.last_pop = (state.last_pop or 0) + 1
  local c = CENTER[tile]
  local e = create("z_pop" .. state.last_pop, {
    x = c.x + 12, y = c.y - 10, w = 40, h = 16, text = "+" .. R.PRICE[kind], color = LIGHT, layer = Looks.MARKS + 5, vy = -0.35,
  })
  pops[#pops + 1] = { e = e, ends = state.tick + 50 }
end
local function clear_pops(all)
  for i = #pops, 1, -1 do
    if all or state.tick >= pops[i].ends then
      remove(pops[i].e)
      table.remove(pops, i)
    end
  end
end

-- ---- Words over the map

local panel = put("x_panel", "panel", W / 2, 214, LAYER + 10)
panel.y, panel.h = 106, 206
local big = text("x_big", 60, 120, 360, 40, WARM, LAYER + 11)
local lines = {}
for i = 1, 5 do lines[i] = text("x_line" .. i, 66, 144 + i * 25, 348, 16, LIGHT, LAYER + 11) end

function Screen.words(title, ...)
  local rows = { ... }
  panel.visible = title ~= nil
  show(big, title or "")
  for i, e in ipairs(lines) do
    e.y = #rows > 3 and 144 + i * 25 or 148 + i * 36 -- a few lines fill the panel too
    show(e, rows[i] or "", i == #rows and GOOD or LIGHT)
  end
end

function Screen.time()
  local seconds = state.tick // 60
  return string.format("%d:%02d", seconds // 60, seconds % 60)
end

-- ---- All of it, once each tick

function Screen.draw()
  local goal = GOALS[state.goal]
  if goal then
    set(goal_icon, "frame", FRAME[goal.good])
    show(goal_name, good_name(goal.good) .. " for " .. goal.place)
    show(goal_have, state.have .. " / " .. goal.count .. (goal.within and " a minute" or ""))
    set(goal_bar, "w", 314 * min(1, state.have / goal.count))
  else
    show(goal_name, "The lighthouse shines over the bay")
    show(goal_have, "")
    set(goal_bar, "w", 314)
  end
  show(coins, floor(state.coins))
  local thing = state.selected and state.things[state.selected]
  if state.selected and not thing then state.selected = nil end
  local urgent = state.tick < (state.message_until or 0)
  show(line, urgent and state.message or thing and Screen.describe(thing) or hint(), urgent and WARM or LIGHT)
  if thing then draw_selected(thing) else draw_tools() end
  draw_help()
  draw_water()
  clear_pops()
end

function Screen.start()
  clear_pops(true)
  state.message, state.message_until = "", 0
end

return Screen
