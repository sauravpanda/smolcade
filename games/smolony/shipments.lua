-- Experience brings shipments from home.

local Rules = require("rules")
local Colony = require("colony")
local Buildings = require("buildings")
local Landings = require("landings")
local random = math.random
local CARDS, FIRST_SHIPMENT, NEXT_SHIPMENT, SHIP_TIME =
  Rules.CARDS, Rules.FIRST_SHIPMENT, Rules.NEXT_SHIPMENT, Rules.SHIP_TIME
local earn, population, tell, town_of = Colony.earn, Colony.population, Colony.tell, Colony.town_of
local spawn = Buildings.spawn

local function points_needed(side)
  local charter = Rules.CHARTERS[side.province]
  return math.floor((FIRST_SHIPMENT + NEXT_SHIPMENT * side.shipments) * (charter and charter.points or 1))
end

-- Three different cards: one with goods, one with units, and any other.
local function deal(side)
  local offer = {}
  local function draw(wanted)
    local choices = {}
    for i, card in ipairs(CARDS) do
      local number = side.shipments + 1
      local known = number >= (card.first or 1) and number <= (card.last or 1000)
      local taken = offer[1] == i or offer[2] == i
      if known and not taken and (not wanted or card[wanted]) then choices[#choices + 1] = i end
    end
    offer[#offer + 1] = choices[random(#choices)]
  end
  draw("goods")
  draw("units")
  draw()
  return offer
end

local function take_card(team, choice)
  local side = state.sides[team]
  if not side.offer then return false, "No shipment is ready." end
  local card = CARDS[side.offer[choice]]
  local people, room = population(team)
  if card.units and people + #card.units > room then
    return false, "No room for " .. #card.units .. " more people. Build a house or pick goods."
  end
  side.arrivals[#side.arrivals + 1] = { card = side.offer[choice], at = state.tick + SHIP_TIME }
  side.offer = nil
  side.shipments = side.shipments + 1
  tell(team, "Shipment on its way: " .. card.name)
  emit("ship")
  return true
end

local function run_shipments(team)
  local side = state.sides[team]
  if not side.offer and side.points >= points_needed(side) then
    side.points = side.points - points_needed(side)
    side.offer = deal(side)
    tell(team, "A shipment is ready. Tap SHIPMENT to choose.")
  end
  local arrival = side.arrivals[1]
  if not arrival or state.tick < arrival.at then return end
  table.remove(side.arrivals, 1)
  local card = CARDS[arrival.card]
  for good, amount in pairs(card.goods or {}) do earn(side, good, amount) end
  -- Soldiers go ashore at the landing place that was chosen. Settlers always come home.
  local place = card.units and card.units[1] ~= "settler" and Landings.chosen_place(team)
  for i, kind in ipairs(card.units or {}) do
    if place then
      Colony.add_unit(team, kind, place.x + (team == Rules.PLAYER and -8 or 8), place.y + (i - (#card.units + 1) / 2) * 14)
    else
      spawn(town_of(team), kind)
    end
  end
  if place then side.landed = side.landed + 1 end
  tell(team, place and "Arrived at the " .. place.name .. " landing: " .. card.name .. ". Tap here to look." or "Arrived from home: " .. card.name, place or nil)
  emit("arrive")
end

return {
  points_needed = points_needed, take_card = take_card, run_shipments = run_shipments,
}
