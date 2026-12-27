-- The bars and buttons, and what taps and drags do.

local Rules = require("rules")
local Map = require("map")
local Looks = require("looks")
local Colony = require("colony")
local Orders = require("orders")
local Buildings = require("buildings")
local Shipments = require("shipments")
local abs, floor, max, min = math.abs, math.floor, math.max, math.min
local BUILDINGS, CARDS, CHARTERS, CHARTER_ORDER, COVER, GIVE_UP =
  Rules.BUILDINGS, Rules.CARDS, Rules.CHARTERS, Rules.CHARTER_ORDER, Rules.COVER, Rules.GIVE_UP
local GOODS, MOST_PEOPLE, PLAYER, RIVAL, SECOND, TEAM_NAMES =
  Rules.GOODS, Rules.MOST_PEOPLE, Rules.PLAYER, Rules.RIVAL, Rules.SECOND, Rules.TEAM_NAMES
local TOWNSHIP, UNITS, UNIT_ORDER = Rules.TOWNSHIP, Rules.UNITS, Rules.UNIT_ORDER
local CELL, COLS, ROWS, TOP, thing_by_id = Map.CELL, Map.COLS, Map.ROWS, Map.TOP, Map.thing_by_id
local GROUND, OVER_MAP, PICTURES, RINGS, looks =
  Looks.GROUND, Looks.OVER_MAP, Looks.PICTURES, Looks.RINGS, Looks.looks
local can_pay, nearest, population, say = Colony.can_pay, Colony.nearest, Colony.population, Colony.say
local give, go_to, retreat, workers_of = Orders.give, Orders.go_to, Orders.retreat, Orders.workers_of
local advance, can_advance, can_build, can_place, start_building, train =
  Buildings.advance, Buildings.can_advance, Buildings.can_build, Buildings.can_place, Buildings.start_building, Buildings.train
local points_needed, take_card = Shipments.points_needed, Shipments.take_card

-- The bar on top shows the stock. Below the map are a line of text and ten buttons.
-- A press that starts on the map selects, orders or places, on release. There is no
-- hover and no right-click, so everything is a tap or a drag.

local BAR = TOP + ROWS * CELL            -- where the lower bar starts
local BUTTON_Y, BUTTON_W, BUTTON_H = BAR + 16, 64, 36
local DRAG = 7                           -- a press that moves further is a drag
local TAP_REACH = 10                     -- how far off a unit a tap may be
local DOUBLE_TAP = 24
local BUILD_ORDER = { "house", "barracks", "farm" }

local PANEL = 1000                       -- the layer of the bars. What is on them goes above
local INK, FAINT, PAPER_INK = "#f7eed6", "#a89c82", "#3a2614"

local function label(name, x, y, w, h, color, layer)
  return create(name, { x = x, y = y, w = w, h = h, color = color, text = " ", layer = layer or PANEL + 4 })
end
local function picture(name, sprite, x, y, w, h, layer)
  return create(name, { x = x, y = y, w = w, h = h, sprite = sprite, layer = layer })
end

picture("a_ground", "grass", 0, 0, screen.w, screen.h, GROUND)
picture("a_top", "board", 0, 0, screen.w, TOP, PANEL)
picture("a_low", "board", 0, BAR, screen.w, screen.h - BAR, PANEL)
for i, y in ipairs({ TOP - 1, BAR }) do
  create("a_line" .. i, { x = 0, y = y, w = screen.w, h = 1, color = "#c79a4b", layer = PANEL + 1 })
end
create("h_barback", { x = 510, y = 4, w = 122, h = 8, color = "#1a120b", layer = PANEL + 1 })
create("h_bar", { x = 511, y = 5, w = 0, h = 6, color = "#5f9be8", layer = PANEL + 2 })
local box_edges = {}
for i = 1, 4 do
  box_edges[i] = create("h_box" .. i, { x = 0, y = 0, w = 0, h = 0, color = "#ffffff", visible = false, layer = OVER_MAP + 1 })
end
local plot = create("h_plot", { x = 0, y = 0, w = 0, h = 0, sprite = "plot", visible = false, layer = OVER_MAP })
local ghost = create("h_ghost", { x = 0, y = 0, w = 0, h = 0, sprite = "house_blue", visible = false, layer = OVER_MAP + 1 })
local mark = create("h_mark", { x = 0, y = 0, w = 16, h = 8, sprite = "ring", visible = false, layer = RINGS })
local top_labels = {
  food = label("u_food", 20, 3, 44, 10, INK),
  wood = label("u_wood", 86, 3, 44, 10, INK),
  gold = label("u_gold", 152, 3, 44, 10, INK),
  people = label("u_people", 218, 3, 44, 10, INK),
  time = label("u_time", 300, 3, 40, 10, FAINT),
  points = label("u_points", 416, 3, 90, 9, "#a9cbff"),
}
for i, name in ipairs({ "food", "wood", "gold", "people" }) do
  picture("u_good" .. i, "good_" .. name, i * 66 - 62, 0, 16, 16, PANEL + 2)
end
local countdown_back = picture("h_countdown", "board", 150, TOP + 4, 340, 16, PANEL)
local countdown = label("u_countdown", 156, TOP + 7, 328, 10, "#ffd977")
local message = label("u_message", 4, BAR + 3, screen.w - 8, 10, INK)
local paper = picture("y_paper", "scroll", 110, 66, 420, 200, PANEL + 10)
local big = label("z_big", 150, 82, 340, 42, PAPER_INK, PANEL + 11)
local lines = {}
for i = 1, 4 do lines[i] = label("z_line" .. i, 136, 118 + i * 24, 368, 13, PAPER_INK, PANEL + 11) end

local buttons = {}
for i = 1, 10 do
  local x = (i - 1) * BUTTON_W + 2
  buttons[i] = {
    back = picture("h_button" .. i, "button", x, BUTTON_Y, BUTTON_W - 4, BUTTON_H, PANEL + 2),
    icon = picture("i_icon" .. i, "icon_house", x + 3, BUTTON_Y + 2, 20, 24, PANEL + 3),
    title = label("u_title" .. i, x + 3, BUTTON_Y + 26, BUTTON_W - 10, 8, INK),
    note = label("u_note" .. i, x + 24, BUTTON_Y + 5, 33, 8, FAINT),
    more = label("u_more" .. i, x + 24, BUTTON_Y + 14, 33, 8, FAINT),
  }
end

-- Only what differs is written, because most of it stays the same for long.
local function set(entity, key, value)
  if entity[key] ~= value then entity[key] = value end
end

-- A price fits on two lines, because nothing costs three goods.
local function price(cost)
  local parts = {}
  for _, good in ipairs(GOODS) do
    if cost[good] then parts[#parts + 1] = cost[good] .. " " .. good end
  end
  return parts[1], parts[2]
end

local function selected_units()
  local units = {}
  for _, id in ipairs(state.selected) do
    if thing_by_id[id] then units[#units + 1] = thing_by_id[id] end
  end
  return units
end

local function draw_selection()
  for _, unit in ipairs(state.units) do
    local look, wanted = looks[unit.id], false
    if unit.team == PLAYER then
      for _, id in ipairs(state.selected) do wanted = wanted or id == unit.id end
    end
    if wanted and not look.ring then
      look.ring = picture("d" .. unit.id, "ring", unit.x - 8, unit.y - 5, 16, 8, RINGS)
    elseif look.ring and not wanted then
      remove(look.ring)
      look.ring = nil
    end
  end
  for _, building in ipairs(state.buildings) do
    local look, wanted = looks[building.id], building.id == state.building
    if wanted and not look.ring then
      local size = building.columns * CELL + 20
      look.ring = picture("d" .. building.id, "plot", building.x - size / 2, building.y - size / 2, size, size, RINGS)
    elseif look.ring and not wanted then
      remove(look.ring)
      look.ring = nil
    end
  end
end

local function select_units(units)
  state.selected, state.building = {}, nil
  for i, unit in ipairs(units) do state.selected[i] = unit.id end
  draw_selection()
end

local function select_kind(accept)
  local units = {}
  for _, unit in ipairs(state.units) do
    if unit.team == PLAYER and accept(unit) then units[#units + 1] = unit end
  end
  select_units(units)
  return #units
end

local function show_mark(x, y, danger)
  mark.x, mark.y, mark.frame, mark.visible = x - 8, y - 4, danger and 1 or 0, true
  state.mark_until = state.tick + 20
end

-- What is at x, y: things that contain it first, then units near it.
local function thing_at(x, y)
  local function inside(margin)
    for _, list in ipairs({ state.buildings, state.nodes }) do
      for _, thing in ipairs(list) do
        if abs(x - thing.x) <= thing.columns * CELL / 2 + margin
          and abs(y - thing.y) <= thing.rows * CELL / 2 + margin then return thing end
      end
    end
  end
  local thing = inside(0)
  if thing then return thing end
  local unit = nearest(state.units, x, y, function() return true end)
  if unit and abs(unit.x - x) <= TAP_REACH and abs(unit.y - y) <= TAP_REACH then return unit end
  return inside(4)
end

local function tap_map(x, y)
  local thing, units = thing_at(x, y), selected_units()
  local settlers = {}
  for _, unit in ipairs(units) do
    if unit.kind == "settler" then settlers[#settlers + 1] = unit end
  end
  local building = state.building and thing_by_id[state.building]
  if thing and thing.team == RIVAL then
    if #units > 0 then
      if thing.covered then
        say("Settlers near their town center take cover until " .. COVER.ends // (60 * SECOND) .. ":00.")
      else
        give(units, "attack", thing)
        show_mark(x, y, true)
      end
    end
  elseif thing and thing.team == PLAYER and not thing.columns then
    local again = state.last_tap == thing.id and state.tick - state.last_tap_at < DOUBLE_TAP
    state.last_tap, state.last_tap_at = thing.id, state.tick
    if again then
      select_kind(function(unit) return unit.kind == thing.kind end)
    else
      select_units({ thing })
    end
  elseif thing and thing.team == PLAYER then
    if not thing.done and #settlers > 0 then
      give(settlers, "build", thing)
      show_mark(x, y)
    elseif BUILDINGS[thing.kind].gives and #settlers > 0 then
      if give(settlers, "gather", thing) > 0 then
        say("A " .. BUILDINGS[thing.kind].name .. " takes " .. BUILDINGS[thing.kind].workers .. " settlers. The others go on as before.")
      end
      show_mark(x, y)
    else
      select_units({})
      state.building = thing.id
      draw_selection()
    end
  elseif thing and #settlers > 0 then
    give(settlers, "gather", thing)
    show_mark(x, y)
  elseif #units > 0 then
    go_to(units, x, y)
    show_mark(x, y)
  elseif building then
    building.rally = { x = x, y = y, node = thing and thing.id, kind = thing and thing.kind }
    show_mark(x, y)
    say("New units from here will go there.")
  end
end

local function drag_box(x1, y1, x2, y2)
  local left, right, up, down = min(x1, x2), max(x1, x2), min(y1, y2), max(y1, y2)
  local function inside(unit)
    return unit.x > left - 4 and unit.x < right + 4 and unit.y > up - 4 and unit.y < down + 4
  end
  -- An army is what one usually wants. Settlers are chosen only if they are alone.
  if select_kind(function(unit) return unit.kind ~= "settler" and inside(unit) end) == 0 then
    select_kind(inside)
  end
end

-- The box of a building held at x, y.
local function box_under(kind, x, y)
  local size = BUILDINGS[kind].size
  local column = floor((x - size * CELL / 2) / CELL + 0.5) + 1
  local row = floor((y - TOP - size * CELL / 2) / CELL + 0.5) + 1
  return max(1, min(COLS - size + 1, column)), max(1, min(ROWS - size + 1, row))
end

local function place_at(x, y)
  local kind = state.placing
  local column, row = box_under(kind, x, y)
  local settlers = {}
  for _, unit in ipairs(selected_units()) do
    if unit.kind == "settler" then settlers[#settlers + 1] = unit end
  end
  if #settlers == 0 then
    local free = nearest(state.units, x, y, function(unit)
      return unit.team == PLAYER and unit.kind == "settler" and unit.order ~= "build"
    end)
    settlers[1] = free
  end
  local ok, why = start_building(PLAYER, kind, column, row, settlers)
  if ok then state.placing, state.page = nil, "train" else say(why) end
end

-- What the buttons say and do.

-- Trains in the building that is free soonest, or in the selected one.
local function train_anywhere(kind)
  local best
  for _, building in ipairs(state.buildings) do
    if building.team == PLAYER and building.done then
      for _, other in ipairs(BUILDINGS[building.kind].trains) do
        if other == kind and (not best or building.id == state.building
          or #building.queue < #best.queue and best.id ~= state.building) then best = building end
      end
    end
  end
  if not best then say("Build a barracks first.") return end
  local ok, why = train(best, kind)
  if not ok then say(why) end
end

local function start_placing(kind)
  if state.placing == kind then state.placing = nil return end
  local ok, why = can_build(PLAYER, kind)
  if ok then state.placing = kind else say(why) end
end

local function select_army()
  state.placing = nil
  if select_kind(function(unit) return unit.kind ~= "settler" end) == 0 then say("You have no soldiers yet.") end
end

local function select_idle()
  state.placing = nil
  if select_kind(function(unit) return unit.kind == "settler" and unit.order == "idle" end) == 0 then
    say("Every settler is busy.")
  end
end

local function pull_back()
  state.placing = nil
  local soldiers = {}
  for _, unit in ipairs(selected_units()) do
    if unit.kind ~= "settler" then soldiers[#soldiers + 1] = unit end
  end
  retreat(soldiers)
  say("Your soldiers walk home without fighting.")
end

local function has_soldiers_selected()
  for _, unit in ipairs(selected_units()) do
    if unit.kind ~= "settler" then return true end
  end
  return false
end

local function turn_page()
  state.page, state.placing = state.page == "train" and "build" or "train", nil
end

-- The button for the charter, and the two wide ones to choose with.
local function charter_button(side)
  if side.charter then
    return { title = CHARTERS[side.charter].name, note = "your", more = "charter", icon = "icon_" .. side.charter, ready = true,
      run = function() say("Your charter: " .. CHARTERS[side.charter].text .. ".") end }
  end
  if side.advancing then
    return { title = "CHARTER", note = "ready in", more = (side.advancing.at - state.tick) // SECOND + 1 .. " s", icon = "icon_charter",
      run = function() say("The town center trains nobody until then.") end }
  end
  local one, two = price(TOWNSHIP.cost)
  local ok = can_pay(side, TOWNSHIP.cost)
  return { title = "CHARTER", note = one, more = two, icon = "icon_charter", ready = ok, special = ok,
    run = function() state.choosing, state.placing = "charter", nil end }
end

local function charter_choices()
  local list = {}
  for i, charter in ipairs(CHARTER_ORDER) do
    local ok = can_advance(PLAYER)
    list[i * 2] = {
      title = CHARTERS[charter].name, note = CHARTERS[charter].lines[1], more = CHARTERS[charter].lines[2], icon = "icon_" .. charter, wide = true, ready = ok, special = ok,
      run = function()
        local done, why = advance(PLAYER, charter)
        if done then state.choosing, state.page = nil, "train" else say(why) end
      end,
    }
  end
  list[10] = { title = "LATER", note = "", ready = true, run = function() state.choosing = nil end }
  return list
end

-- What the ten buttons are now: title, note, whether it can be used, and what it does.
local function menu()
  local side = state.sides[PLAYER]
  if state.choosing == "charter" then return charter_choices() end
  if state.choosing and side.offer then
    local people, room = population(PLAYER)
    local list = {}
    for choice, number in ipairs(side.offer) do
      local card = CARDS[number]
      list[choice * 2] = {
        title = card.name, wide = true,
        icon = card.units and "icon_" .. card.units[1] or card.goods.food and "good_food" or card.goods.wood and "good_wood" or "good_gold",
        note = card.units and "arrives in 8 s, needs " .. #card.units .. " room" or "arrives in 8 s",
        ready = not card.units or people + #card.units <= room,
        special = not card.units or people + #card.units <= room,
        run = function()
          local ok, why = take_card(PLAYER, choice)
          if ok then state.choosing = nil else say(why) end
        end,
      }
    end
    list[10] = { title = "LATER", note = "", ready = true, run = function() state.choosing = nil end }
    return list
  end
  local list, building_page = {}, state.page == "build"
  for i, kind in ipairs(building_page and {} or UNIT_ORDER) do
    local waiting, trainer = 0, false
    for _, building in ipairs(state.buildings) do
      if building.team == PLAYER then
        trainer = trainer or building.done and building.kind == (kind == "settler" and "town" or "barracks")
        for _, other in ipairs(building.queue) do if other == kind then waiting = waiting + 1 end end
      end
    end
    if kind == "settler" and side.advancing then trainer = false end
    local one, two = price(UNITS[kind].cost)
    list[i] = {
      title = UNITS[kind].name:upper() .. (waiting > 0 and " +" .. waiting or ""), icon = "icon_" .. kind,
      ready = trainer and can_pay(side, UNITS[kind].cost), note = one, more = two,
      run = function() train_anywhere(kind) end,
    }
  end
  if building_page then
    for i, kind in ipairs(BUILD_ORDER) do
      local chosen, locked = state.placing == kind, BUILDINGS[kind].charter and not side.charter
      list[i] = {
        title = chosen and "CANCEL" or BUILDINGS[kind].name:upper(), special = chosen, icon = "icon_" .. kind,
        note = locked and "needs a" or (price(BUILDINGS[kind].cost)), more = locked and "Township" or nil,
        ready = can_build(PLAYER, kind), run = function() start_placing(kind) end,
      }
    end
    list[6] = charter_button(side)
  end
  list[7] = { title = "ARMY", note = "select", more = "all", icon = "icon_army", ready = true, run = select_army }
  if has_soldiers_selected() then
    list[8] = { title = "RETREAT", note = "go", more = "home", icon = "icon_retreat", ready = true, run = pull_back }
  else
    list[8] = { title = "IDLE", note = "select", more = "settlers", icon = "icon_idle", ready = true, run = select_idle }
  end
  if building_page then
    list[9] = { title = "TRAIN", note = "back to", more = "people", icon = "icon_train", ready = true, run = turn_page }
  else
    -- It shines when there is something new to find behind it.
    local new = not side.charter and not side.advancing and can_pay(side, TOWNSHIP.cost)
    list[9] = { title = "BUILD", note = new and "charter" or "houses", more = new and "ready!" or "and more", icon = "icon_build", ready = true, special = new, run = turn_page }
  end
  list[10] = {
    title = "SHIPMENT", icon = "icon_ship", note = side.offer and "ready!" or floor(100 * side.points / points_needed(side)) .. "%",
    ready = side.offer ~= nil, special = side.offer ~= nil,
    run = function()
      if side.offer then state.choosing, state.placing = "shipment", nil else say("Gather, build and fight to fill the blue bar.") end
    end,
  }
  return list
end

local function button_at(list, x)
  local i = max(1, min(10, x // BUTTON_W + 1))
  return list[i] or list[i + 1] and list[i + 1].wide and list[i + 1]
end

local function has_builder(building)
  for _, unit in ipairs(state.units) do
    if unit.order == "build" and unit.target == building.id then return true end
  end
  return false
end

local function describe_selection()
  if state.choosing == "charter" then
    return "A Township has room for " .. MOST_PEOPLE .. " people and can build farms. It costs " .. TOWNSHIP.cost.food .. " food, "
      .. TOWNSHIP.cost.gold .. " gold and " .. TOWNSHIP.time // SECOND .. " s without new settlers."
  end
  if state.placing then
    return "Press on the map to aim, and let go to build the " .. BUILDINGS[state.placing].name .. "."
  end
  local building = state.building and thing_by_id[state.building]
  if building then
    local text = BUILDINGS[building.kind].name .. ", health " .. floor(building.health)
    if BUILDINGS[building.kind].gives and building.done then
      return text .. ". Settlers at work: " .. workers_of(building) .. " of " .. BUILDINGS[building.kind].workers .. ". Select settlers and tap it to send them."
    end
    if #BUILDINGS[building.kind].trains > 0 then text = text .. ". Tap the map to say where its new units go." end
    return text
  end
  local count, parts = {}, {}
  for _, unit in ipairs(selected_units()) do count[unit.kind] = (count[unit.kind] or 0) + 1 end
  for _, kind in ipairs(UNIT_ORDER) do
    if count[kind] then parts[#parts + 1] = count[kind] .. " " .. kind .. (count[kind] > 1 and kind ~= "cavalry" and "s" or "") end
  end
  if #parts == 0 then
    local idle = 0
    for _, unit in ipairs(state.units) do
      if unit.team == PLAYER and unit.kind == "settler" and unit.order == "idle" then idle = idle + 1 end
    end
    for _, other in ipairs(state.buildings) do
      if other.team == PLAYER and not other.done and not has_builder(other) then
        return "Nobody is building the " .. BUILDINGS[other.kind].name .. ". Select a settler and tap it."
      end
    end
    if idle > 0 then return "Settlers with nothing to do: " .. idle .. ". Tap one, or IDLE, then tap berries, trees or gold." end
    return "Tap or drag a box around units to select them."
  end
  local text = table.concat(parts, ", "):gsub("pikemans", "pikemen")
  return text .. (count.settler and ": tap berries, trees or gold to gather." or ": tap where to march or whom to attack.")
end

local function clock()
  local seconds = state.tick // SECOND
  return string.format("%d:%02d", seconds // 60, seconds % 60)
end

local function draw()
  local side = state.sides[PLAYER]
  for _, good in ipairs(GOODS) do set(top_labels[good], "text", tostring(side.stock[good])) end
  local people, room = population(PLAYER)
  set(top_labels.people, "text", people .. "/" .. room)
  set(top_labels.people, "color", people >= room and "#ffb08a" or INK)
  set(top_labels.time, "text", clock())
  set(top_labels.points, "text", "SHIPMENT " .. side.shipments + 1)
  set(entities.h_bar, "w", side.offer and 120 or 120 * min(1, side.points / points_needed(side)))
  set(message, "text", state.tick < state.message_until and state.message or describe_selection())
  local hopeless = state.hopeless
  set(countdown, "visible", hopeless ~= nil)
  set(countdown_back, "visible", hopeless ~= nil)
  if hopeless then
    local left = max(0, hopeless.since + GIVE_UP.time - state.tick + SECOND - 1) // SECOND
    set(countdown, "text", hopeless.team == PLAYER
      and "Your colony gives up in " .. left .. " s, unless it has " .. hopeless.needs .. " people."
      or "The rival gives up in " .. left .. " s, unless it has " .. hopeless.needs .. " people.")
    set(countdown, "color", hopeless.team == PLAYER and "#ffb08a" or "#ffd977")
  end
  local list = menu()
  for i, button in ipairs(buttons) do
    local item = list[i]
    local x = (i - 1) * BUTTON_W + 2
    set(button.back, "visible", item ~= nil)
    set(button.icon, "visible", item ~= nil and item.icon ~= nil)
    if item then
      local width = BUTTON_W - 4
      -- A wide button also covers the place on its left.
      if item.wide then x, width = x - BUTTON_W, 2 * BUTTON_W - 4 end
      set(button.back, "sprite", item.wide and "wide" or "button")
      set(button.back, "frame", item.special and 1 or item.ready and 0 or 2)
      set(button.back, "x", x)
      set(button.back, "w", width)
      if item.icon then
        local good = item.icon:find("^good") ~= nil
        set(button.icon, "sprite", item.icon)
        set(button.icon, "x", x + 3)
        set(button.icon, "w", good and 16 or item.icon == "icon_ship" and 32 or 20)
        set(button.icon, "h", good and 16 or 24)
      end
      set(button.title, "x", x + 3)
      set(button.title, "w", width - 6)
      local left = item.icon == "icon_ship" and 34 or item.icon and 24 or 3
      set(button.note, "x", x + left)
      set(button.note, "w", width - left - 3)
      set(button.more, "x", x + left)
      set(button.more, "w", width - left - 3)
      set(button.title, "color", item.ready and INK or FAINT)
      set(button.note, "color", item.ready and "#e6cf9a" or FAINT)
      set(button.more, "color", item.ready and "#e6cf9a" or FAINT)
    end
    set(button.title, "text", item and item.title or " ")
    set(button.note, "text", item and item.note ~= "" and item.note or " ")
    set(button.more, "text", item and item.more or " ")
  end
  for _, building in ipairs(state.buildings) do
    local look = looks[building.id]
    for i = 1, 3 do
      if look["fire" .. i] then look["fire" .. i].frame = (state.tick // 6 + i * 2) % 6 end
    end
  end
end

local function draw_drag(x, y)
  local press = state.press
  for _, edge in ipairs(box_edges) do edge.visible = press.dragged == true and not state.placing end
  if state.placing then
    local size = BUILDINGS[state.placing].size
    local column, row = box_under(state.placing, x, y)
    local picture = PICTURES[state.placing]
    local left, up = (column - 1) * CELL, TOP + (row - 1) * CELL
    plot.x, plot.y, plot.w, plot.h, plot.visible = left, up, size * CELL, size * CELL, true
    plot.frame = can_place(state.placing, column, row) and 0 or 1
    ghost.sprite, ghost.frame = state.placing .. "_" .. TEAM_NAMES[PLAYER], 2
    ghost.x, ghost.y, ghost.visible = left - picture.left, up - picture.up, plot.frame == 0
    ghost.w, ghost.h = picture.w, picture.h
  elseif press.dragged then
    local left, up, w, h = min(x, press.x), min(y, press.y), abs(x - press.x), abs(y - press.y)
    for i, edge in ipairs(box_edges) do
      edge.x, edge.y = i == 2 and left + w or left, i == 4 and up + h or up
      edge.w, edge.h = i <= 2 and 1 or w, i <= 2 and h or 1
    end
  end
end

local function hide_drag()
  for _, edge in ipairs(box_edges) do edge.visible = false end
  ghost.visible, plot.visible = false, false
end

-- Follows the finger or the mouse. All that counts happens when it lets go.
local function read_pointer()
  local x, y = input.pointer()
  local press = state.press
  if x then
    if not press then
      press = { x = x, y = y, on_map = y >= TOP and y < BAR }
      state.press = press
    end
    y = press.on_map and max(TOP, min(BAR - 1, y)) or y
    press.last_x, press.last_y = max(0, min(screen.w - 1, x)), y
    if abs(x - press.x) > DRAG or abs(y - press.y) > DRAG then press.dragged = true end
    if press.on_map then draw_drag(press.last_x, y) end
    return
  end
  if not press then return end
  state.press = nil
  hide_drag()
  if press.on_map then
    if state.placing then
      place_at(press.last_x, press.last_y)
    elseif press.dragged then
      drag_box(press.x, press.y, press.last_x, press.last_y)
    else
      tap_map(press.x, press.y)
    end
  elseif press.y >= BUTTON_Y - 4 and press.last_y >= BAR then
    local list = menu()
    local button = button_at(list, press.last_x)
    if button and button == button_at(list, press.x) then button.run() end
  end
  draw()
end

local function show_words(title, ...)
  big.visible, paper.visible = title ~= nil, title ~= nil
  big.text = title or " "
  local words = { ... }
  for i, line in ipairs(lines) do
    line.visible = words[i] ~= nil
    line.text = words[i] or " "
  end
end

return {
  BUTTON_Y = BUTTON_Y, BUTTON_W = BUTTON_W, BUTTON_H = BUTTON_H, mark = mark,
  select_army = select_army, select_idle = select_idle, clock = clock, draw = draw, hide_drag = hide_drag,
  read_pointer = read_pointer, show_words = show_words,
}
