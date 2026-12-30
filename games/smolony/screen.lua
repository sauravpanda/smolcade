-- The bars and buttons, and what taps and drags do.

local Rules = require("rules")
local Map = require("map")
local Looks = require("looks")
local Colony = require("colony")
local Orders = require("orders")
local Buildings = require("buildings")
local Landings = require("landings")
local Shipments = require("shipments")
local Work = require("work")
local View = require("view")
local abs, floor, max, min = math.abs, math.floor, math.max, math.min
local BUILDINGS, CARDS, CHARTERS, CHARTER_ORDER, COVER, GIVE_UP =
  Rules.BUILDINGS, Rules.CARDS, Rules.CHARTERS, Rules.CHARTER_ORDER, Rules.COVER, Rules.GIVE_UP
local GOODS, MOST_PEOPLE, PLAYER, RIVAL, SECOND, TEAM_COLORS =
  Rules.GOODS, Rules.MOST_PEOPLE, Rules.PLAYER, Rules.RIVAL, Rules.SECOND, Rules.TEAM_COLORS
local PROVINCE_ORDER, UNITS, UNIT_ORDER, UPGRADES, UPGRADE_ORDER =
  Rules.PROVINCE_ORDER, Rules.UNITS, Rules.UNIT_ORDER, Rules.UPGRADES, Rules.UPGRADE_ORDER
local BAR, BAR_TOP, BUTTON_H, BUTTON_W, BUTTON_Y =
  Rules.BAR, Rules.BAR_TOP, Rules.BUTTON_H, Rules.BUTTON_W, Rules.BUTTON_Y
local CELL, COLS, ROWS, thing_by_id = Map.CELL, Map.COLS, Map.ROWS, Map.thing_by_id
local Land = require("land")
local OVER_MAP, RINGS, art, looks = Looks.OVER_MAP, Looks.RINGS, require("art"), Looks.looks
local can_pay, nearest, population, say = Colony.can_pay, Colony.nearest, Colony.population, Colony.say
local has_builder = Colony.has_builder
local give, go_to, retreat, workers_of = Orders.give, Orders.go_to, Orders.retreat, Orders.workers_of
local advance, can_advance, can_build, can_place, start_building, train =
  Buildings.advance, Buildings.can_advance, Buildings.can_build, Buildings.can_place, Buildings.start_building, Buildings.train
local points_needed, take_card = Shipments.points_needed, Shipments.take_card

-- The bar on top shows the stock. Below the map are a line of text and ten buttons.
-- A press that starts on the map selects, orders or places, on release. A drag moves the
-- view, or draws a box once BOX was tapped. There is no hover and no right-click, so
-- everything is a tap or a drag.

local DRAG = 7                           -- a press that moves further is a drag
local DOUBLE_TAP = 24
local BUILD_ORDER = { "house", "barracks", "farm", "foundry", "blockhouse" }

local PANEL = 2000                       -- the layer of the bars. What is on them goes above
local INK, FAINT, PAPER_INK = "#f7eed6", "#a89c82", "#3a2614"

local function label(name, x, y, w, h, color, layer)
  return create(name, { x = x, y = y, w = w, h = h, color = color, text = " ", layer = layer or PANEL + 4, fixed = true })
end
local function picture(name, sprite, x, y, w, h, layer)
  return create(name, { x = x, y = y, w = w, h = h, sprite = sprite, layer = layer, fixed = true })
end

picture("a_top", "board", 0, 0, screen.w, BAR_TOP, PANEL)
picture("a_low", "board", 0, BAR, screen.w, screen.h - BAR, PANEL)
for i, y in ipairs({ BAR_TOP - 1, BAR }) do
  create("a_line" .. i, { x = 0, y = y, w = screen.w, h = 1, color = "#c79a4b", layer = PANEL + 1, fixed = true })
end
create("h_barback", { x = 510, y = 4, w = 122, h = 8, color = "#1a120b", layer = PANEL + 1, fixed = true })
create("h_bar", { x = 511, y = 5, w = 0, h = 6, color = "#5f9be8", layer = PANEL + 2, fixed = true })
local box_edges = {}
for i = 1, 4 do
  box_edges[i] = create("h_box" .. i, { x = 0, y = 0, w = 0, h = 0, color = "#ffffff", visible = false, layer = OVER_MAP + 1, fixed = true })
end
local plot = create("h_plot", { x = 0, y = 0, w = 0, h = 0, sprite = "plot", visible = false, layer = OVER_MAP })
local ghost = create("h_ghost", { x = 0, y = 0, w = 0, h = 0, sprite = "house", visible = false, layer = OVER_MAP + 1, color = TEAM_COLORS[PLAYER] })
local mark = create("h_mark", { x = 0, y = 0, w = art.ring.w, h = art.ring.h, sprite = "ring", visible = false, layer = RINGS })
local top_labels = {
  food = label("u_food", 20, 3, 44, 10, INK),
  wood = label("u_wood", 86, 3, 44, 10, INK),
  gold = label("u_gold", 152, 3, 44, 10, INK),
  people = label("u_people", 218, 3, 44, 10, INK),
  time = label("u_time", 300, 3, 40, 10, FAINT),
  siege = label("u_siege", 342, 3, 72, 10, "#ffb08a"),
  points = label("u_points", 416, 3, 90, 9, "#a9cbff"),
}
for i, name in ipairs({ "food", "wood", "gold", "people" }) do
  if name == "people" then
    picture("u_good" .. i, "icon_settler", i * 66 - 61, 0, 13.3, 16, PANEL + 2).color = TEAM_COLORS[PLAYER]
  else
    picture("u_good" .. i, "good_" .. name, i * 66 - 62, 0, 16, 16, PANEL + 2)
  end
end
local countdown_back = picture("h_countdown", "board", 150, BAR_TOP + 4, 340, 16, PANEL)
local countdown = label("u_countdown", 156, BAR_TOP + 7, 328, 10, "#ffd977")
local message = label("u_message", 4, BAR + 3, screen.w - 8, 10, INK)
-- The paper before and after a match: a title, two lines, the packs, and two more lines.
local paper = picture("y_paper", "scroll", 36, 22, 568, 270, PANEL + 30)
local big = label("z_big", 150, 45, 340, 34, PAPER_INK, PANEL + 31)
local lines = {}
for i, y in ipairs({ 90, 121, 234, 252 }) do lines[i] = label("z_line" .. i, 84, y, 472, i == 2 and 14 or 12, PAPER_INK, PANEL + 31) end
local pack_buttons, SPOT = {}, Rules.PACK_BUTTON
for i, pack in ipairs(Rules.PACK_ORDER) do
  local x, y, rule = SPOT.x + (i - 1) * SPOT.step, SPOT.y, Rules.PACKS[pack]
  local button = {
    back = picture("z_pack" .. i, "button", x, y, SPOT.w, SPOT.h, PANEL + 31),
    icon = picture("z_packicon" .. i, rule.icon, x + 8, y + 14, 30, 36, PANEL + 32),
    title = label("z_packname" .. i, x + 40, y + 8, SPOT.w - 46, 14, INK, PANEL + 32),
    one = label("z_packplan" .. i, x + 40, y + 27, SPOT.w - 46, 10, "#e6cf9a", PANEL + 32),
    two = label("z_packmore" .. i, x + 40, y + 40, SPOT.w - 46, 10, "#e6cf9a", PANEL + 32),
    has = label("z_packhas" .. i, x + 6, y + 60, SPOT.w - 12, 9, "#c9c3b0", PANEL + 32),
  }
  button.icon.color = TEAM_COLORS[PLAYER]
  button.title.text, button.one.text, button.two.text, button.has.text = rule.name, rule.lines[1], rule.lines[2], rule.has
  pack_buttons[i] = button
end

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

for _, button in ipairs(buttons) do button.icon.color = TEAM_COLORS[PLAYER] end

-- Two small buttons at the right edge of the map. BOX makes the next drag a box around units.
local side_buttons = {}
for i, name in ipairs({ "box", "zoom" }) do
  local y = BAR - 2 - (3 - i) * 28
  side_buttons[name] = {
    x = 592, y = y, w = 44, h = 26,
    back = picture("n_button" .. i, "button", 592, y, 44, 26, PANEL + 2),
    title = label("u_side" .. i, 594, y + 5, 40, 8, INK),
    note = label("u_sidenote" .. i, 594, y + 14, 40, 7, FAINT),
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
      look.ring = create("d" .. unit.id, {
        x = unit.x - art.ring.x, y = unit.y - art.ring.y, w = art.ring.w, h = art.ring.h, sprite = "ring", layer = RINGS,
      })
    elseif look.ring and not wanted then
      remove(look.ring)
      look.ring = nil
    end
  end
  for _, building in ipairs(state.buildings) do
    local look, wanted = looks[building.id], building.id == state.building
    if wanted and not look.ring then
      local w, h = building.columns * CELL + 20, building.rows * CELL + 20
      look.ring = create("d" .. building.id, { x = building.x - w / 2, y = building.y - h / 2, w = w, h = h, sprite = "plot", layer = RINGS })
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
  mark.x, mark.y, mark.frame, mark.visible = x - art.ring.x, y - art.ring.y, danger and 1 or 0, true
  state.mark_until = state.tick + 20
end

-- What is at x, y. People stand in front of buildings and trees, and all of them are higher
-- than the ground they stand on. Of a unit and a thing it takes the one whose middle is
-- closer, then what is near, and at last what looks as if it were there.
-- A single tree is only one cell wide, but its whole picture counts, before what stands behind it.
local SPRITES = { wood = "woods", food = "berries", rock = "rocks3x3" }
local BODY = 8           -- the middle of a unit is this far above its feet
local function thing_at(x, y)
  local function inside(margin, up)
    for _, list in ipairs({ state.buildings, state.nodes, state.rocks }) do
      for _, thing in ipairs(list) do
        if not thing.single and abs(x - thing.x) <= thing.columns * CELL / 2 + margin and y <= thing.y + thing.rows * CELL / 2 + margin
          and y >= thing.y - thing.rows * CELL / 2 - margin - (up and art[SPRITES[thing.kind] or thing.kind].y * 0.6 or 0) then return thing end
      end
    end
  end
  local thing = inside(-4)
  for _, tree in ipairs(state.nodes) do
    if tree.single and (not thing or tree.y > thing.y) then
      local left, top, right, bottom = Land.picture_of(tree)
      if x >= left and x <= right and y >= top and y <= bottom then thing = tree end
    end
  end
  local unit = nearest(state.units, x, y + BODY, function() return true end)
  if thing and (not unit or abs(unit.x - x) > 7 or (thing.x - x) ^ 2 + (thing.y - y) ^ 2 <= (unit.x - x) ^ 2 + (unit.y - BODY - y) ^ 2) then
    return thing
  end
  if unit and abs(unit.x - x) <= 10 and abs(unit.y - BODY - y) <= 12 then return unit end
  return inside(4) or inside(0, true)
end

-- A tap on a landing place with nothing selected: shipped soldiers go ashore there from now on, or
-- at home again.
local function tap_landing(i, place)
  if state.sides[PLAYER].land_at == i then
    Landings.choose(PLAYER, nil)
    say("Shipped soldiers land at home again.")
  else
    local ok, why = Landings.choose(PLAYER, i)
    say(ok and "Shipped soldiers now land at the " .. place.name .. " landing, not at home. Tap it again to change it." or why)
  end
end

local function tap_map(x, y)
  local thing, units = thing_at(x, y), selected_units()
  local landing, place = Landings.at(x, y)
  if thing then landing = nil end
  if landing then x, y = place.x, place.y end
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
    elseif Colony.is_damaged(thing) and #settlers > 0 then
      give(settlers, "repair", thing)
      show_mark(x, y)
      say("They repair the " .. BUILDINGS[thing.kind].name .. ": 1 wood for " .. Rules.REPAIR.health .. " health, once nobody attacks it.")
    elseif thing.kind == "town" and #settlers > 0 and state.tick >= Rules.SIEGE_TIME and thing.health < BUILDINGS.town.health then
      say("Nobody can repair a town center in the siege.")
    elseif BUILDINGS[thing.kind].gives and #settlers > 0 then
      if give(settlers, "gather", thing) > 0 then
        say("A " .. BUILDINGS[thing.kind].name .. " takes " .. BUILDINGS[thing.kind].workers .. " settlers. The others go on as before.")
      end
      show_mark(x, y)
    else
      select_units({})
      state.building = thing.id
      if BUILDINGS[thing.kind].upgrades then state.message_until = 0 end -- the line shows prices instead
      draw_selection()
    end
  elseif thing and thing.rock and #units == #settlers and not building then
    say("Rocks give nothing. Tap berries, trees or gold.")
  elseif thing and not thing.rock and #settlers > 0 then
    give(settlers, "gather", thing)
    show_mark(x, y)
  elseif #units > 0 then
    go_to(units, x, y)
    show_mark(x, y)
  elseif building and building.done and #BUILDINGS[building.kind].trains > 0 then
    building.rally = { x = x, y = y, node = thing and not thing.rock and thing.id or nil, kind = thing and not thing.rock and thing.kind or nil }
    show_mark(x, y)
    say("New units from here will go there.")
  elseif building then
    select_units({})
  elseif landing then
    tap_landing(landing, place)
  end
end

local function drag_box(x1, y1, x2, y2)
  local left, right, up, down = min(x1, x2), max(x1, x2), min(y1, y2), max(y1, y2)
  local function inside(unit)
    return unit.x > left - 4 and unit.x < right + 4 and unit.y - BODY > up - 8 and unit.y - BODY < down + 8
  end
  -- An army is what one usually wants. Settlers are chosen only if they are alone.
  if select_kind(function(unit) return unit.kind ~= "settler" and inside(unit) end) == 0 then
    select_kind(inside)
  end
end

-- The box of a building held at x, y.
local function box_under(kind, x, y)
  local columns, rows = BUILDINGS[kind].columns, BUILDINGS[kind].rows
  local column = floor((x - columns * CELL / 2) / CELL + 0.5) + 1
  local row = floor((y - rows * CELL / 2) / CELL + 0.5) + 1
  return max(1, min(COLS - columns + 1, column)), max(1, min(ROWS - rows + 1, row))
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

-- The kind of building that trains a kind of unit.
local function trainer_of(kind)
  for name, rule in pairs(BUILDINGS) do
    for _, other in ipairs(rule.trains) do if other == kind then return name end end
  end
end

-- Trains in the building that is free soonest, or in the selected one.
local function train_anywhere(kind)
  local best, side = nil, state.sides[PLAYER]
  if UNITS[kind].province and side.charter and not side.province then
    say("A " .. UNITS[kind].name .. " needs a Province. Tap BUILD, then PROVINCE.")
    return
  end
  for _, building in ipairs(state.buildings) do
    if building.team == PLAYER and building.done then
      for _, other in ipairs(BUILDINGS[building.kind].trains) do
        if other == kind and (not best or building.id == state.building
          or #building.queue < #best.queue and best.id ~= state.building) then best = building end
      end
    end
  end
  if not best then
    local trainer = trainer_of(kind)
    local locked = BUILDINGS[trainer].charter and not state.sides[PLAYER].charter
    say("Build a " .. trainer .. " first." .. (locked and " It needs a Township. Tap BUILD, then CHARTER." or ""))
    return
  end
  local ok, why = train(best, kind)
  if not ok then say(why) end
end

local function start_placing(kind)
  if state.placing == kind then state.placing = nil return end
  local ok, why = can_build(PLAYER, kind)
  if ok then state.placing = kind else say(why) end
end

-- Selects them. If they are selected already, the view goes there.
local function select_or_find(accept)
  local before = table.concat(state.selected, " ")
  local count = select_kind(accept)
  if count > 0 and table.concat(state.selected, " ") == before then
    local first = thing_by_id[state.selected[1]]
    View.look_at(first.x, first.y)
  end
  return count
end

local function select_army()
  state.placing = nil
  if select_or_find(function(unit) return unit.kind ~= "settler" end) == 0 then say("You have no soldiers yet.") end
end

local function select_idle()
  state.placing = nil
  if select_or_find(function(unit) return unit.kind == "settler" and unit.order == "idle" end) == 0 then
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
  if side.province then
    return { title = CHARTERS[side.province].name, note = "your", more = "charter", icon = "icon_" .. side.province, ready = true,
      run = function() say("Your charters: " .. CHARTERS[side.charter].text .. ", and " .. CHARTERS[side.province].text .. ".") end }
  end
  if side.advancing then
    return { title = side.advancing.step.name:upper(), note = "ready in", more = (side.advancing.at - state.tick) // SECOND + 1 .. " s", icon = "icon_charter",
      run = function() say("The town center trains nobody until then.") end }
  end
  local step = Buildings.next_step(side)
  local ok, missing = can_pay(side, step.cost)
  local one, two = price(step.cost)
  -- A Province costs three goods, and there are two lines. The line of text says the rest.
  if side.charter then one, two = ok and "can be" or "needs", ok and "yours!" or step.cost[missing] .. " " .. missing end
  return { title = side.charter and "PROVINCE" or "CHARTER", note = one, more = two, icon = side.charter and "icon_province" or "icon_charter", ready = ok, special = ok,
    run = function() state.choosing, state.placing, state.message_until = "charter", nil, 0 end }
end

local function charter_choices()
  local list = {}
  for i, charter in ipairs(state.sides[PLAYER].charter and PROVINCE_ORDER or CHARTER_ORDER) do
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

-- The foundry that is selected, if it can make upgrades.
local function selected_foundry()
  local building = state.building and thing_by_id[state.building]
  return building and building.done and building.team == PLAYER and BUILDINGS[building.kind].upgrades and building or nil
end

local function upgrade_choices(foundry)
  local list, side = {}, state.sides[PLAYER]
  for i, kind in ipairs(UPGRADE_ORDER) do
    local rule, ok = UPGRADES[kind], Buildings.can_upgrade(PLAYER, kind)
    local count, found = Buildings.count_upgrades(PLAYER, kind)
    local one, two = rule.lines[1], rule.lines[2]
    if side.upgrades[kind] then
      one, two = "yours", " "
    elseif found then
      one, two = "in work", " "
    elseif count >= 2 then
      one, two = "you have two,", "the most there can be"
    elseif count >= 1 and not side.province then
      one, two = "a second one", "needs a Province"
    end
    list[i * 2] = {
      title = rule.name:upper(), note = one, more = two, icon = "icon_" .. kind, wide = true, ready = ok or side.upgrades[kind] ~= nil, special = ok,
      run = function()
        local done, why = Buildings.upgrade(foundry, kind)
        if done then select_units({}) else say(side.upgrades[kind] and "You have it: " .. table.concat(rule.lines, " ") .. "." or why) end
      end,
    }
  end
  return list
end

-- What the ten buttons are now: title, note, whether it can be used, and what it does.
local function menu()
  local side = state.sides[PLAYER]
  if state.choosing == "charter" then return charter_choices() end
  if state.choosing and side.offer then
    local list = {}
    for choice, number in ipairs(side.offer) do
      local card = CARDS[number]
      local instead = Shipments.goods_instead(PLAYER, card)
      local note, more = "arrives in 8 s", nil
      if instead then
        local one, two = price(instead)
        note, more = "no room, so you get", one .. (two and ", " .. two or "")
      elseif card.units then
        more = "needs room for " .. Colony.heads_of(card)
      elseif card.builds then
        note, more = "your next one is free", "and built twice as fast"
      end
      list[choice * 2] = {
        title = card.name, wide = true,
        icon = card.builds and "icon_" .. card.builds or card.units and "icon_" .. card.units[1] or card.goods.food and "good_food" or card.goods.wood and "good_wood" or "good_gold",
        note = note, more = more, ready = true, special = not instead,
        run = function()
          local ok, why = take_card(PLAYER, choice)
          if not ok then say(why) elseif not side.offer then state.choosing = nil end
        end,
      }
    end
    -- Where soldiers go ashore. A tap goes on to the next place that is held.
    local place = Landings.chosen_place(PLAYER)
    local held = place or Landings.next_choice(PLAYER)
    list[8] = {
      title = place and "LAND " .. place.name:upper() or "LAND AT HOME", wide = true, icon = "icon_army", ready = held ~= nil,
      note = held and "soldiers go ashore" or "to land elsewhere,", more = held and "here. Tap to change" or "hold a landing place",
      run = function()
        if held then Landings.choose(PLAYER, Landings.next_choice(PLAYER)) else say("Keep soldiers at a ford for 8 seconds to take its landing place.") end
      end,
    }
    list[10] = { title = "LATER", note = "", ready = true, run = function() state.choosing = nil end }
    return list
  end
  local foundry, building_page = selected_foundry(), state.page == "build"
  local list = foundry and upgrade_choices(foundry) or {}
  if foundry then building_page = false end
  for i, kind in ipairs((building_page or foundry) and {} or UNIT_ORDER) do
    local waiting, trainer, needs = 0, false, trainer_of(kind)
    for _, building in ipairs(state.buildings) do
      if building.team == PLAYER then
        trainer = trainer or building.done and building.kind == needs
        for _, other in ipairs(building.queue) do if other == kind then waiting = waiting + 1 end end
      end
    end
    -- What is not open yet says what it needs instead of its price.
    local cost = Colony.price_of(PLAYER, kind)
    local one, two = price(cost)
    if UNITS[kind].province and not side.province then
      one, two, trainer = "needs a", "Province", false
    elseif not trainer then
      one, two = "needs a", BUILDINGS[needs].charter and not side.charter and "Township" or needs
    end
    if kind == "settler" and side.advancing then trainer = false end
    list[i] = {
      title = UNITS[kind].name:upper() .. (waiting > 0 and " +" .. waiting or ""), icon = "icon_" .. kind,
      ready = trainer and can_pay(side, cost), note = one, more = two,
      run = function() train_anywhere(kind) end,
    }
  end
  if building_page then
    for i, kind in ipairs(BUILD_ORDER) do
      local chosen, locked = state.placing == kind, BUILDINGS[kind].charter and not side.charter
      local one, two = price(BUILDINGS[kind].cost)
      if (side.shipped[kind] or 0) > 0 then one, two = "free, from", "the ship" end
      list[i] = {
        title = chosen and "CANCEL" or BUILDINGS[kind].name:upper(), special = chosen, icon = "icon_" .. kind,
        note = locked and "needs a" or one, more = locked and "Township" or two,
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
  if foundry then
    list[9] = { title = "TRAIN", note = "back to", more = "people", icon = "icon_train", ready = true, run = function() state.page = "train" select_units({}) end }
  elseif building_page then
    list[9] = { title = "TRAIN", note = "back to", more = "people", icon = "icon_train", ready = true, run = turn_page }
  else
    -- It shines when there is something new to find behind it.
    local step = Buildings.next_step(side)
    local new = step and not side.advancing and can_pay(side, step.cost)
    list[9] = { title = "BUILD", note = new and step.name or "houses", more = new and "ready!" or "and more", icon = "icon_build", ready = true, special = new, run = turn_page }
  end
  list[10] = {
    title = "SHIPMENT", icon = "icon_ship", note = side.offer and "ready!" or floor(100 * side.points / points_needed(side)) .. "%",
    ready = side.offer ~= nil, special = side.offer ~= nil,
    run = function()
      if side.offer then state.choosing, state.placing, state.message_until = "shipment", nil, 0 else say("Gather, build and fight to fill the blue bar.") end
    end,
  }
  return list
end

local function button_at(list, x)
  local i = max(1, min(10, x // BUTTON_W + 1))
  return list[i] or list[i + 1] and list[i + 1].wide and list[i + 1]
end

local function describe_selection()
  if state.choosing == "charter" then
    local step, parts = Buildings.next_step(state.sides[PLAYER]) or Rules.PROVINCE, {}
    for _, good in ipairs(GOODS) do if step.cost[good] then parts[#parts + 1] = step.cost[good] .. " " .. good end end
    return (step == Rules.PROVINCE and "A Province has siege guns and a second upgrade." or "A Township has room for " .. MOST_PEOPLE .. " people, farms, foundries and blockhouses.")
      .. " It costs " .. table.concat(parts, ", ") .. " and " .. step.time // SECOND .. " s without new settlers."
  end
  if state.choosing == "shipment" and state.sides[PLAYER].offer then
    local side = state.sides[PLAYER]
    local left = #Rules.PACKS[side.pack].cards - #side.used
    return (Shipments.cards_each(side) - side.taken > 1 and "Choose two cards. " or "Choose a card. ")
      .. "Your " .. Rules.PACKS[side.pack].name .. " pack has " .. left .. " of " .. #Rules.PACKS[side.pack].cards .. " left. When all are used, they return."
  end
  if state.boxing then return "Drag a box around units to select them." end
  if state.placing then
    return "Press on the land to aim, and let go to build the " .. BUILDINGS[state.placing].name .. "."
  end
  local building = state.building and thing_by_id[state.building]
  if building then
    if not building.done then
      return BUILDINGS[building.kind].name .. ", " .. floor(100 * building.work / BUILDINGS[building.kind].time) .. "% built. "
        .. (has_builder(building) and "Select more settlers and tap it to build faster." or "Nobody builds it: select a settler and tap it.")
    end
    local text = BUILDINGS[building.kind].name .. ", health " .. floor(building.health)
    if building == selected_foundry() then
      local working = building.queue[1] and (UPGRADES[building.queue[1]] or UNITS[building.queue[1]])
      return working and "The foundry works on: " .. working.name .. (#building.queue > 1 and ", and " .. #building.queue - 1 .. " more." or ".")
        or "An upgrade costs 100 wood, 100 gold and 40 s. One as a Township, a second as a Province."
    end
    if Colony.is_damaged(building) then return text .. " of " .. BUILDINGS[building.kind].health .. ". Select settlers and tap it to repair it for wood." end
    if BUILDINGS[building.kind].gives and building.done then
      return text .. ". Settlers at work: " .. workers_of(building) .. " of " .. BUILDINGS[building.kind].workers .. ". Select settlers and tap it to send them."
    end
    if BUILDINGS[building.kind].gun and building.kind ~= "town" and building.done then text = text .. ". It shoots at every enemy who comes near." end
    if #BUILDINGS[building.kind].trains > 0 then text = text .. ". Tap the map to say where its new units go." end
    return text
  end
  local count, parts = {}, {}
  for _, unit in ipairs(selected_units()) do count[unit.kind] = (count[unit.kind] or 0) + 1 end
  for _, kind in ipairs(UNIT_ORDER) do
    if count[kind] then parts[#parts + 1] = count[kind] .. " " .. UNITS[kind].name .. (count[kind] > 1 and kind ~= "cavalry" and "s" or "") end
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
    return "Tap a unit to select it, or BOX for many. Drag the land to look around."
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
  local siege = Work.siege()
  set(top_labels.siege, "text", siege >= 1 and string.format("SIEGE x%.1f", siege) or " ")
  -- One line at the top of the map: who is about to give up, or how much of a town center is left.
  local hopeless, struck = state.hopeless, nil
  for _, building in ipairs(state.buildings) do
    if building.kind == "town" and building.struck and state.tick - building.struck < 5 * SECOND
      and (not struck or building.team == PLAYER) then struck = building end
  end
  local soon = state.phase == "playing" and state.tick < Rules.SIEGE_TIME and state.tick >= Rules.SIEGE_TIME - Rules.SIEGE_WARNING
  local worn = state.phase == "playing" and state.tick >= Rules.SIEGE_TIME -- both town centers wear down
  local shown = hopeless ~= nil or struck ~= nil or soon or worn
  set(countdown, "visible", shown)
  set(countdown_back, "visible", shown)
  local ends = Rules.TIME_UP.time - state.tick
  local ending = worn and ends <= Rules.TIME_UP.warning -- shown even while a town center is under attack
  if worn and (not struck or ending) and not hopeless then
    local function left(team)
      local town = Colony.town_of(team)
      return town and math.ceil(100 * town.health / BUILDINGS.town.health) or 0
    end
    local first = ending and "In " .. (ends + SECOND - 1) // SECOND .. " s the stronger town center wins. " or "Town centers. "
    set(countdown, "text", first .. "Yours: " .. left(PLAYER) .. "%, the rival's: " .. left(RIVAL) .. "%.")
    set(countdown, "color", "#ffd977")
  elseif soon and not struck and not hopeless then
    set(countdown, "text", "The siege begins in " .. (Rules.SIEGE_TIME - state.tick + SECOND - 1) // SECOND .. " s: buildings will fall faster and faster.")
    set(countdown, "color", "#ffd977")
  elseif struck and not hopeless then
    set(countdown, "text", (struck.team == PLAYER and "Your town center is under attack: " or "The rival town center: ")
      .. math.ceil(100 * struck.health / BUILDINGS.town.health) .. "% left.")
    set(countdown, "color", struck.team == PLAYER and "#ffb08a" or "#ffd977")
  end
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
  set(side_buttons.box.back, "frame", state.boxing and 1 or 0)
  set(side_buttons.box.title, "text", state.boxing and "CANCEL" or "BOX")
  set(side_buttons.box.note, "text", "select")
  set(side_buttons.zoom.title, "text", "ZOOM")
  set(side_buttons.zoom.note, "text", ({ "middle", "near", "far" })[state.view.zoom])
end

-- x, y is on the screen.
local function draw_box(x, y)
  local press = state.press
  local left, up, w, h = min(x, press.x), min(y, press.y), abs(x - press.x), abs(y - press.y)
  for i, edge in ipairs(box_edges) do
    edge.visible = true
    edge.x, edge.y = i == 2 and left + w or left, i == 4 and up + h or up
    edge.w, edge.h = i <= 2 and 1 or w, i <= 2 and h or 1
  end
end

-- The building that is aimed, at a place on the map.
local function draw_ghost(x, y)
  local kind = state.placing
  local column, row = box_under(kind, x, y)
  local rule, a = BUILDINGS[kind], art[kind]
  local left, up = (column - 1) * CELL, (row - 1) * CELL
  plot.x, plot.y, plot.w, plot.h, plot.visible = left, up, rule.columns * CELL, rule.rows * CELL, true
  plot.frame = can_place(kind, column, row) and 0 or 1
  ghost.sprite, ghost.frame = kind, 2
  ghost.x, ghost.y = left + rule.columns * CELL / 2 - a.x, up + rule.rows * CELL / 2 - a.y
  ghost.w, ghost.h, ghost.visible = a.w, a.h, plot.frame == 0
end

local function hide_drag()
  for _, edge in ipairs(box_edges) do edge.visible = false end
  ghost.visible, plot.visible = false, false
end

local function side_button_at(x, y)
  for name, button in pairs(side_buttons) do
    -- The gaps around them belong to them too.
    if x >= button.x - 4 and y >= button.y - 2 and y < button.y + button.h then return name end
  end
end

-- What a press at x, y is on.
local function area_at(x, y)
  if y >= BAR then return y >= BUTTON_Y - 4 and "buttons" or "message" end
  if y < BAR_TOP then return "top" end
  if View.on_small_map(x, y) then return "small map" end
  return side_button_at(x, y) or x >= side_buttons.zoom.x - 4 and y >= side_buttons.zoom.y and "gap" or "map"
end

-- While it is held.
local function hold(press, x, y)
  if abs(x - press.x) > DRAG or abs(y - press.y) > DRAG then press.dragged = true end
  if press.area == "small map" then
    View.look_at(View.from_small_map(x, y))
  elseif press.area == "map" and state.placing then
    View.follow_edge(x, y)
    draw_ghost(View.to_map(x, y))
  elseif press.area == "map" and state.boxing then
    if press.dragged then draw_box(x, y) end
  elseif press.area == "map" and press.dragged then
    View.shift(press.last_x - x, press.last_y - y)
  end
  press.last_x, press.last_y = x, y
end

-- All that counts happens when the finger or the mouse button goes up.
local function let_go(press)
  local x, y = press.last_x, press.last_y
  if press.area == "map" then
    if state.placing then
      place_at(View.to_map(x, y))
    elseif state.boxing and press.dragged then
      local x1, y1 = View.to_map(press.x, press.y)
      local x2, y2 = View.to_map(x, y)
      drag_box(x1, y1, x2, y2)
      state.boxing = nil
    elseif not press.dragged then
      tap_map(press.map_x, press.map_y)
    end
  elseif press.area == "message" then
    local place = state.tick < state.message_until and state.message_place
    if place and y >= BAR then View.look_at(place.x, place.y) end
  elseif press.area == "buttons" and y >= BAR then
    local list = menu()
    local button = button_at(list, x)
    if button and button == button_at(list, press.x) then
      state.boxing = nil
      button.run()
    end
  elseif press.area == "box" and side_button_at(x, y) == "box" then
    state.boxing, state.placing = not state.boxing or nil, nil
  elseif press.area == "zoom" and side_button_at(x, y) == "zoom" then
    View.change_zoom()
  end
end

local function read_pointer()
  local x, y = input.pointer()
  local press = state.press
  if x then
    if not press then
      press = { x = x, y = y, last_x = x, last_y = y, area = area_at(x, y) }
      press.map_x, press.map_y = View.to_map(x, y)
      state.press = press
    end
    if press.area == "map" then y = max(BAR_TOP, min(BAR - 1, y)) end
    hold(press, max(0, min(screen.w - 1, x)), y)
  elseif press then
    state.press = nil
    hide_drag()
    let_go(press)
    draw()
  end
end

-- The pack whose button is at x, y on the screen.
local function pack_at(x, y)
  if y < SPOT.y or y >= SPOT.y + SPOT.h then return end
  for i, pack in ipairs(Rules.PACK_ORDER) do
    local left = SPOT.x + (i - 1) * SPOT.step
    if x >= left and x < left + SPOT.w then return pack end
  end
end

-- The one that is held shines.
local function draw_packs()
  local held = state.holding and state.holding.from == state.holding.on and state.holding.on
  for i, pack in ipairs(Rules.PACK_ORDER) do set(pack_buttons[i].back, "frame", held == pack and 1 or 0) end
end

local function show_words(title, ...)
  for _, button in ipairs(pack_buttons) do
    for _, entity in pairs(button) do entity.visible = title ~= nil end
  end
  big.visible, paper.visible = title ~= nil, title ~= nil
  big.text = title or " "
  local words = { ... }
  for i, line in ipairs(lines) do
    line.visible = words[i] ~= nil
    line.text = words[i] or " "
  end
end

return {
  mark = mark,  select_army = select_army, select_idle = select_idle, clock = clock, draw = draw, hide_drag = hide_drag,
  read_pointer = read_pointer, pack_at = pack_at, draw_packs = draw_packs, show_words = show_words,
}
