-- Smolony: a small real-time strategy game. Two colonies on one map.
--
-- The files, each using only those before it: rules (all numbers), map (ground and ways),
-- pictures and art (how they lie on the map), looks (entities), land (all that does not move), colony (goods and things), orders (and walking), work (gathering and
-- fighting), buildings (and the charter), landings (the places at the fords), shipments, rival (the computer opponent),
-- view (camera and small map), screen (taps and buttons), mapmaker, and here the match itself.
--
-- What changes during play is in `state`. Local tables only cache what follows from
-- it. Things refer to each other by id, because `state` cannot hold loops.
-- Both colonies use the same functions to spend, train, build and take shipments.

local Rules = require("rules")
local Map = require("map")
local Looks = require("looks")
local Land = require("land")
local Colony = require("colony")
local Orders = require("orders")
local Work = require("work")
local Buildings = require("buildings")
local Landings = require("landings")
local Shipments = require("shipments")
local Rival = require("rival")
local View = require("view")
local Screen = require("screen")
local Mapmaker = require("mapmaker")
local max, random = math.max, math.random
local BUILDINGS, CARDS, COVER, GIVE_UP, GOODS, PLAYER =
  Rules.BUILDINGS, Rules.CARDS, Rules.COVER, Rules.GIVE_UP, Rules.GOODS, Rules.PLAYER
local RIVAL, SECOND, SIEGE_TIME, START, START_SETTLERS, TOWNSHIP =
  Rules.RIVAL, Rules.SECOND, Rules.SIEGE_TIME, Rules.START, Rules.START_SETTLERS, Rules.TOWNSHIP
local UNITS = Rules.UNITS
local allow_floods, forget_fields, thing_by_id = Map.allow_floods, Map.forget_fields, Map.thing_by_id
local animate, clear_old_shots = Looks.animate, Looks.clear_old_shots
local add_building, add_points, add_unit, bury_the_dead, nearest, population =
  Colony.add_building, Colony.add_points, Colony.add_unit, Colony.bury_the_dead, Colony.nearest, Colony.population
local say, town_of = Colony.say, Colony.town_of
local move_units, workers_of = Orders.move_units, Orders.workers_of
local act = Work.act
local advance, can_place, run_building = Buildings.advance, Buildings.can_place, Buildings.run_building
local run_shipments = Shipments.run_shipments

-- `pack` is the pack of shipments it picked.
local function new_side(pack)
  local side = {
    stock = {}, earned = {}, spent = {}, points = 0, shipments = 0, arrivals = {},
    pack = pack, used = {}, taken = 0, shipped = {},
    next_alarm = 0, alarms = 0, buildings_lost = 0, upgrades = {}, town_damage = {}, repaired = 0, made = {}, held = 0, landing_gold = 0, landed = 0, brain = Rival.new_brain(pack),
  }
  for _, good in ipairs(GOODS) do
    side.stock[good], side.earned[good], side.spent[good] = START[good], START[good], 0
  end
  return side
end

-- `pack` is what the player picked. The rival picks at random.
local function new_match(pack)
  state.tick, state.last_id = 0, 0
  Looks.clear_all()
  Landings.clear()
  for id in pairs(thing_by_id) do thing_by_id[id] = nil end
  state.units, state.buildings, state.nodes, state.rocks = {}, {}, {}, {}
  state.sides = { new_side(pack), new_side(Rules.PACK_ORDER[random(#Rules.PACK_ORDER)]) }
  state.selected, state.building, state.placing, state.choosing, state.boxing, state.page = {}, nil, nil, nil, nil, "train"
  state.message, state.message_until, state.mark_until = "", 0, 0
  state.message_place, state.last_tap = nil, nil
  state.anyone_died, state.winner, state.hopeless = false, nil, nil
  state.rival_awake = true -- tests turn this off to have the map to themselves
  forget_fields()
  Mapmaker.make_map()
  Landings.start()
  for team = PLAYER, RIVAL do
    local town = town_of(team)
    local side = team == PLAYER and 1 or -1
    for i = 1, START_SETTLERS do
      add_unit(team, "settler", town.x + side * 55, town.y + (i - 3) * 14)
    end
    local berries = nearest(state.nodes, town.x, town.y, function(node) return node.kind == "food" end)
    town.rally = { x = berries.x, y = berries.y, node = berries.id, kind = "food" }
  end
  View.start(town_of(PLAYER).x, town_of(PLAYER).y)
  View.draw_view()
  View.draw_small_map()
end

-- A colony with too few people for too long gives up. Returns it, if one does now.
-- `state.hopeless` is what the countdown shows.
local function who_gives_up()
  local share
  for _, rule in ipairs(GIVE_UP) do if state.tick >= rule.from then share = rule.share end end
  if not share then return end
  local people = { 0, 0 }
  for _, unit in ipairs(state.units) do people[unit.team] = people[unit.team] + Colony.heads(unit.kind) end
  local few = people[PLAYER] < people[RIVAL] and PLAYER or RIVAL
  local needs = math.ceil(people[3 - few] * share)
  if people[few] >= needs then state.hopeless = nil return end
  if not state.hopeless or state.hopeless.team ~= few then
    state.hopeless = { team = few, since = state.tick }
    emit("hopeless")
  end
  state.hopeless.needs = needs
  if state.tick - state.hopeless.since >= GIVE_UP.time then return few end
end

-- Whose town center has more health left when the time is up, and then who has more people.
-- The player wins if even these are the same. Also says what decided.
local function who_is_ahead()
  local own, other, why = town_of(PLAYER).health, town_of(RIVAL).health, "town center has more health left"
  if own == other then own, other, why = population(PLAYER), population(RIVAL), "colony has more people" end
  if own == other then return PLAYER, "colony held out" end
  return own > other and PLAYER or RIVAL, why
end

-- `time_up` is what decided, if the time is up.
local function finish(winner, gave_up, time_up)
  state.phase, state.winner, state.wait = "over", winner, SECOND
  state.choosing, state.placing, state.boxing, state.press, state.hopeless = nil, nil, nil, nil, nil
  Screen.hide_drag()
  clear_old_shots(true) -- the engine would keep moving them
  Screen.draw() -- without the countdown
  local time = Screen.clock()
  local again, had = "Pick a pack to play again:", "You had the " .. Rules.PACKS[state.sides[PLAYER].pack].name .. " pack, and the rival " .. Rules.PACKS[state.sides[RIVAL].pack].name .. "."
  emit(winner == PLAYER and "win" or "lose")
  if gave_up then emit("give up") end
  if time_up then
    emit("time up")
    local won = winner == PLAYER
    return Screen.show_words(won and "VICTORY" or "DEFEAT", "Time is up after " .. time .. ", and "
      .. (won and "your " or "the rival's ") .. time_up .. ".", again, had)
  end
  if winner == PLAYER then
    Screen.show_words("VICTORY", (gave_up and "The rival gave up after " or "The rival town center fell after ") .. time .. ".", again, had)
  else
    Screen.show_words("DEFEAT", (gave_up and "Your colony had too few people left and gave up after " or "Your town center fell after ") .. time .. ".", again, had)
  end
end

local function run_match()
  state.tick = state.tick + 1
  allow_floods()
  Screen.read_pointer()
  View.update()
  View.draw_view()
  if input.pressed("a") then Screen.select_army() end
  if input.pressed("b") then Screen.select_idle() end
  if state.tick == SIEGE_TIME - Rules.SIEGE_WARNING then
    say("In one minute the SIEGE begins: buildings fall faster and faster, and town centers wear down.")
    state.message_until = state.tick + 8 * SECOND
    emit("siege soon")
  elseif state.tick == SIEGE_TIME then
    say("The SIEGE has begun! Town centers wear down and cannot be repaired. Settlers take no more cover.")
    state.message_until = state.tick + 8 * SECOND
    emit("siege")
  elseif state.tick == Rules.LAST_BATTLE then
    say("The LAST BATTLE! Town centers no longer shoot, and the rival attacks with all it has.")
    state.message_until = state.tick + 8 * SECOND
    emit("last battle")
  elseif state.tick == Rules.TIME_UP.time - Rules.TIME_UP.warning then
    say("The match ends at 20:00. If both town centers still stand, the one with more health wins.")
    state.message_until = state.tick + 8 * SECOND
  end
  if state.rival_awake and state.tick % Rival.THINK_EVERY == 0 then
    Rival.think(RIVAL)
    if state.sides[PLAYER].plays then Rival.think(PLAYER) end -- never in a real match, see Rival.set_plan
  end
  for _, building in ipairs(state.buildings) do run_building(building) end
  Orders.keep_together()
  for _, unit in ipairs(state.units) do act(unit) end
  move_units(state.units)
  clear_old_shots()
  Looks.update_remains()
  Colony.wear_towns()
  bury_the_dead()
  for _, unit in ipairs(state.units) do
    local busy = not unit.covered and (unit.order == "gather" or unit.order == "build" or unit.order == "repair") and thing_by_id[unit.target]
    animate(unit, busy)
    if (state.tick + unit.id) % 8 == 0 then Looks.show_sign(unit) end
  end
  -- Nothing below may run without both town centers.
  if not town_of(PLAYER) then return finish(RIVAL) end
  if not town_of(RIVAL) then return finish(PLAYER) end
  local quitter = who_gives_up()
  if quitter then return finish(3 - quitter, true) end
  if state.tick >= Rules.TIME_UP.time then
    local winner, why = who_is_ahead()
    return finish(winner, false, why)
  end
  Landings.run()
  Landings.draw()
  Land.update()
  run_shipments(PLAYER)
  run_shipments(RIVAL)
  if state.tick >= state.mark_until and Screen.mark.visible then Screen.mark.visible = false end
  for _, building in ipairs(state.buildings) do Looks.show_building(building) end
  if state.tick % 6 == 0 then Screen.draw() end
  if state.tick % 12 == 0 then View.draw_small_map() end
end

-- For tests that need open land where the river is.
local function open_land()
  state.river, state.landings = {}, {}
  Landings.clear()
  Map.read_state()
end

-- What tests and simulated players may use. A test cannot see local names.
smolony = {
  UNITS = UNITS, BUILDINGS = BUILDINGS, CARDS = CARDS, add_unit = add_unit, add_building = add_building,
  add_points = add_points, population = population, can_place = can_place, thing = function(id) return thing_by_id[id] end, town_of = town_of, remove_node = Colony.remove_node,
  TOWNSHIP = TOWNSHIP, advance = advance, train = Buildings.train, upgrade = Buildings.upgrade, price_of = Colony.price_of, points_needed = Shipments.points_needed, COVER = COVER, GIVE_UP = GIVE_UP, workers_of = workers_of, open_land = open_land, Map = Map, choose_landing = Landings.choose, set_plan = Rival.set_plan, PLAN = Rival.PLAN,
}

state.phase = "title"
new_match(Rules.PACK_ORDER[1])
Screen.show_words("SMOLONY", "You lead the blue colony. Destroy the red town center to win.",
  "Pick what your ships bring. One tap begins:",
  "Tap a settler, then tap berries, trees or gold. Drag the land to look around.",
  "Pikemen beat cavalry, cavalry beat musketeers, musketeers beat pikemen.")
Screen.draw()

local function begin(pack)
  new_match(pack)
  state.phase, state.holding = "playing", nil
  Screen.show_words()
  local rival = Rules.PACKS[state.sides[RIVAL].pack]
  say("The rival has the " .. rival.name .. " pack: " .. table.concat(rival.lines, " ") .. ".")
  state.message_until = state.tick + 8 * SECOND
  Screen.draw()
end

function update()
  if state.phase == "playing" then
    run_match()
  else
    -- Waiting draws random numbers, so the moment of the tap decides the next map.
    random()
    state.wait = max(0, (state.wait or 0) - 1)
    -- A press counts if it begins and ends on the same pack, and began after the wait.
    -- On the title screen Z or Space begins with the first pack.
    local x, y = input.pointer()
    if state.phase == "title" and input.pressed("a") then
      begin(Rules.PACK_ORDER[1])
    elseif x then
      local pack = Screen.pack_at(x, y)
      state.holding = state.holding or { from = state.wait == 0 and pack or nil }
      state.holding.on = pack
    elseif state.holding then
      local from, on = state.holding.from, state.holding.on
      state.holding = nil
      if from and from == on then
        begin(from)
      end
    end
    if state.phase ~= "playing" then Screen.draw_packs() end
  end
end
