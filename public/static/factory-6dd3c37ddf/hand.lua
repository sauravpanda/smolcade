-- Taps and drags. Below the map are buttons. On the map a tap places or selects, and a drag
-- lays a belt, or takes away if REMOVE is chosen.

local R = require("rules")
local Flow = require("flow")
local Works = require("works")
local Looks = require("looks")
local Screen = require("screen")
local TILE, TOP, BOTTOM, COLUMNS, ROWS = R.TILE, R.TOP, R.BOTTOM, R.COLUMNS, R.ROWS
local floor, abs, max, min = math.floor, math.abs, math.max, math.min
local say = Screen.say
local Hand = {}

-- A finger must be this far inside the next tile before it counts. A tap that slips stays a tap.
local SLIP = 6

local function column_row(x, y)
  return max(1, min(COLUMNS, floor(x / TILE) + 1)), max(1, min(ROWS, floor((y - TOP) / TILE) + 1))
end

local function take_away(tile)
  local paid = Works.take_away(tile)
  if not paid then return false end
  if paid > 0 then say(paid .. " coins came back.") end
  emit("remove")
  return true
end

-- ---- Buttons

local function press_tool(tool)
  if tool ~= "remove" and not state.open[tool] then
    say("You get this machine with a later goal.")
  elseif state.tool == tool then
    state.tool = nil
  else
    state.tool = tool
    if tool == "remove" then
      say("Tap or drag over what should go. All coins come back.")
    elseif state.coins < Works.price(tool) then
      say("It costs " .. Works.price(tool) .. " coins. The pier pays for all goods.")
    elseif tool == "digger" then
      say("Tap wax, sand or ore to set down a digger.")
    else
      say("Tap a free place, or a belt that it should stand on.")
    end
  end
end

local function press_button(i)
  local tile = state.selected
  if not tile then return press_tool(R.TOOLS[i]) end
  local thing = state.things[tile]
  if i == 3 and Works.turn(tile) then
    emit("turn")
  elseif i == 4 and thing.has then
    local price = Works.better_price(thing)
    if not state.open.faster then
      say("You can do this after goal 4.")
    elseif not price then
      say("It cannot get any faster.")
    elseif Works.improve(tile) then
      emit("faster")
    else
      say("That costs " .. price - floor(state.coins) .. " coins more than you have.")
    end
  elseif i == 5 then
    take_away(tile)
    state.selected = nil
  elseif i ~= 3 and i ~= 4 then
    state.selected = nil
  end
end

-- ---- The map

local function tap(tile)
  local tool, there = state.tool, state.things[tile]
  if tool == "remove" then
    if not take_away(tile) then say("Nothing to take away here.") end
  elseif there and there.kind == "pier" then
    state.selected = nil
    say("The pier takes everything and pays for it.")
  elseif there and (not tool or there.kind ~= "belt" or tool == "digger" and not state.fields[tile]) then
    state.selected, state.tool, state.message_until = tile, nil, 0
  elseif tool then
    state.selected = nil
    local thing, why = Works.place(tool, tile)
    if not thing then return say(why) end
    emit("place")
    if state.goal > 1 and thing.dir and not state.things[Flow.BESIDE[tile][thing.dir]] then say("Drag from it to where its goods should go.") end
  elseif state.selected then
    state.selected = nil
  elseif state.fields[tile] then
    say("Here lies " .. R.NAMES[state.fields[tile]] .. ". Pick DIGGER to dig it.")
  else
    say("Pick a machine below, or drag to lay a belt.")
  end
end

-- The stroke follows the finger tile by tile, also if it moved over several at once.
local function follow(press, x, y)
  local column, row = Flow.place_of(press.tile)
  local left, top = (column - 1) * TILE, TOP + (row - 1) * TILE
  if x >= left - SLIP and x < left + TILE + SLIP and y >= top - SLIP and y < top + TILE + SLIP then return end
  local to_column, to_row = column_row(x, y)
  if not press.dragged then
    press.dragged = true
    state.selected = nil
    if state.tool == "remove" then take_away(press.tile) else Works.start_stroke(press.tile) end
  end
  for _ = 1, COLUMNS + ROWS do
    column, row = Flow.place_of(press.tile)
    local dx, dy = to_column - column, to_row - row
    if press.ended or dx == 0 and dy == 0 then return end
    local along, down = dx ~= 0 and (dx > 0 and 1 or 3), dy ~= 0 and (dy > 0 and 2 or 4)
    local first, second = along, down
    if abs(dy) > abs(dx) then first, second = down, along end
    if state.tool == "remove" then
      press.tile = Flow.BESIDE[press.tile][first]
      take_away(press.tile)
    else
      local side = Works.stroke_to(first) and first or second and Works.stroke_to(second) and second
      if not side then return end
      press.tile = Flow.BESIDE[press.tile][side]
      emit("lay")
      local there = state.things[press.tile]
      if there and there.kind == "pier" then press.ended = true end
    end
  end
end

function Hand.read()
  local x, y = input.pointer()
  local press = state.press
  if x and not press then
    local button = Screen.button_at(x, y)
    press = { x = x, y = y, button = button }
    if not button and y >= TOP and y < BOTTOM and x >= 0 and x < screen.w then
      press.tile = Flow.tile_at(column_row(x, y))
      local there = state.things[press.tile]
      if there and there.kind == "pier" then press.ended = true end
    end
    state.press = press
  elseif x then
    if press.button and Screen.button_at(x, y) ~= press.button then press.button = nil end
    if press.tile and not press.ended then follow(press, x, y) end
  elseif press then
    state.press, state.stroke = nil, nil
    if press.button then press_button(press.button)
    elseif press.tile and not press.dragged then tap(press.tile) end
  end
end

return Hand
