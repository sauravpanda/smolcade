-- Smolony: a small real-time strategy game. One screen, two colonies.
--
-- The files, each using only those before it: rules (all numbers), map (ground and ways),
-- looks (entities), colony (goods and things), orders (and walking), work (gathering and
-- fighting), buildings (and the charter), shipments, rival (the computer opponent),
-- screen (taps and buttons), mapmaker, and here the match itself.
--
-- What changes during play is in `state`. Local tables only cache what follows from
-- it. Things refer to each other by id, because `state` cannot hold loops.
-- Both colonies use the same functions to spend, train, build and take shipments.

local Rules = require("rules")
local Map = require("map")
local Looks = require("looks")
local Colony = require("colony")
local Orders = require("orders")
local Work = require("work")
local Buildings = require("buildings")
local Shipments = require("shipments")
local Rival = require("rival")
local Screen = require("screen")
local Mapmaker = require("mapmaker")
local max, random = math.max, math.random
local BUILDINGS, CARDS, COVER, GIVE_UP, GOODS, PLAYER =
  Rules.BUILDINGS, Rules.CARDS, Rules.COVER, Rules.GIVE_UP, Rules.GOODS, Rules.PLAYER
local RIVAL, SECOND, SIEGE_TIME, START, START_SETTLERS, TOWNSHIP =
  Rules.RIVAL, Rules.SECOND, Rules.SIEGE_TIME, Rules.START, Rules.START_SETTLERS, Rules.TOWNSHIP
local UNITS = Rules.UNITS
local allow_floods, forget_fields, thing_by_id = Map.allow_floods, Map.forget_fields, Map.thing_by_id
local animate, clear_old_shots, forget_look = Looks.animate, Looks.clear_old_shots, Looks.forget_look
local add_building, add_points, add_unit, bury_the_dead, nearest, population =
  Colony.add_building, Colony.add_points, Colony.add_unit, Colony.bury_the_dead, Colony.nearest, Colony.population
local say, town_of = Colony.say, Colony.town_of
local move_units, workers_of = Orders.move_units, Orders.workers_of
local act = Work.act
local advance, can_place, run_building = Buildings.advance, Buildings.can_place, Buildings.run_building
local run_shipments = Shipments.run_shipments
local make_map, make_scenery = Mapmaker.make_map, Mapmaker.make_scenery

local function new_side()
  local side = {
    stock = {}, earned = {}, spent = {}, points = 0, shipments = 0, arrivals = {},
    next_alarm = 0, brain = Rival.new_brain(),
  }
  for _, good in ipairs(GOODS) do
    side.stock[good], side.earned[good], side.spent[good] = START[good], START[good], 0
  end
  return side
end

local function new_match()
  for _, list in ipairs({ state.units or {}, state.buildings or {}, state.nodes or {}, state.rocks or {} }) do
    for _, thing in ipairs(list) do
      forget_look(thing.id)
      thing_by_id[thing.id] = nil
    end
  end
  for _, shot in ipairs(state.shots or {}) do remove(entities["g" .. shot.id]) end
  state.tick, state.last_id, state.last_shot = 0, 0, 0
  state.units, state.buildings, state.nodes, state.rocks, state.shots = {}, {}, {}, {}, {}
  state.sides = { new_side(), new_side() }
  state.selected, state.building, state.placing, state.choosing, state.page = {}, nil, nil, nil, "train"
  state.message, state.message_until, state.mark_until = "", 0, 0
  state.last_tap = nil
  state.anyone_died, state.winner, state.hopeless = false, nil, nil
  state.rival_awake = true -- tests turn this off to have the map to themselves
  forget_fields()
  make_map()
  make_scenery()
  for team = PLAYER, RIVAL do
    local town = town_of(team)
    local side = team == PLAYER and 1 or -1
    for i = 1, START_SETTLERS do
      add_unit(team, "settler", town.x + side * 30, town.y + (i - 3) * 11)
    end
    local berries = nearest(state.nodes, town.x, town.y, function(node) return node.kind == "food" end)
    town.rally = { x = berries.x, y = berries.y, node = berries.id, kind = "food" }
  end
end

-- A colony with too few people for too long gives up. Returns it, if one does now.
-- `state.hopeless` is what the countdown shows.
local function who_gives_up()
  local share
  for _, rule in ipairs(GIVE_UP) do if state.tick >= rule.from then share = rule.share end end
  if not share then return end
  local people = { 0, 0 }
  for _, unit in ipairs(state.units) do people[unit.team] = people[unit.team] + 1 end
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

local function finish(winner, gave_up)
  state.phase, state.winner, state.wait = "over", winner, SECOND
  state.choosing, state.placing, state.press, state.hopeless = nil, nil, nil, nil
  Screen.hide_drag()
  clear_old_shots(true) -- the engine would keep moving them
  Screen.draw() -- without the countdown
  local time = Screen.clock()
  emit(winner == PLAYER and "win" or "lose")
  if gave_up then emit("give up") end
  if winner == PLAYER then
    Screen.show_words("VICTORY", (gave_up and "The rival gave up after " or "The rival town center fell after ") .. time .. ".", "Tap to play again.")
  else
    Screen.show_words("DEFEAT", (gave_up and "Your colony had too few people left and gave up after " or "Your town center fell after ") .. time .. ".", "Tap to play again.")
  end
end

local function run_match()
  state.tick = state.tick + 1
  allow_floods()
  Screen.read_pointer()
  if input.pressed("a") then Screen.select_army() end
  if input.pressed("b") then Screen.select_idle() end
  if state.tick == SIEGE_TIME then say("Settlers no longer take cover, and buildings now fall faster and faster.") end
  if state.rival_awake and state.tick % Rival.THINK_EVERY == 0 then Rival.think(RIVAL) end
  for _, building in ipairs(state.buildings) do run_building(building) end
  for _, unit in ipairs(state.units) do act(unit) end
  move_units(state.units)
  clear_old_shots()
  bury_the_dead()
  for _, unit in ipairs(state.units) do
    local busy = not unit.covered and (unit.order == "gather" or unit.order == "build") and thing_by_id[unit.target]
    animate(unit, busy)
  end
  -- Nothing below may run without both town centers.
  if not town_of(PLAYER) then return finish(RIVAL) end
  if not town_of(RIVAL) then return finish(PLAYER) end
  local quitter = who_gives_up()
  if quitter then return finish(3 - quitter, true) end
  run_shipments(PLAYER)
  run_shipments(RIVAL)
  if state.tick >= state.mark_until and Screen.mark.visible then Screen.mark.visible = false end
  if state.tick % 6 == 0 then Screen.draw() end
end

-- What tests and simulated players may use. A test cannot see local names.
smolony = {
  UNITS = UNITS, BUILDINGS = BUILDINGS, CARDS = CARDS, add_unit = add_unit, add_building = add_building,
  add_points = add_points, population = population, can_place = can_place, thing = function(id) return thing_by_id[id] end, town_of = town_of,
  TOWNSHIP = TOWNSHIP, advance = advance, COVER = COVER, GIVE_UP = GIVE_UP, workers_of = workers_of,
}

state.phase = "title"
new_match()
Screen.show_words("SMOLONY", "You lead the blue colony. Destroy the red town center to win.",
  "Tap a settler, then tap berries, trees or gold.",
  "Pikemen beat cavalry, cavalry beat musketeers, musketeers beat pikemen.", "Tap to begin.")
Screen.draw()

function update()
  if state.phase == "playing" then
    run_match()
  else
    -- Waiting draws random numbers, so the moment of the tap decides the next map.
    random()
    state.wait = max(0, (state.wait or 0) - 1)
    if input.pointer() and state.wait == 0 then
      state.holding = true
    elseif state.holding and not input.pointer() then
      state.holding = nil
      new_match()
      state.phase = "playing"
      Screen.show_words()
      Screen.draw()
    end
  end
end
