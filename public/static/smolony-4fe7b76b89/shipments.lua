-- Experience brings shipments from home.

local Rules = require("rules")
local Colony = require("colony")
local Buildings = require("buildings")
local Landings = require("landings")
local random = math.random
local CARDS, CHARTERS, OFFER, PACKS, SHIP_TIME = Rules.CARDS, Rules.CHARTERS, Rules.OFFER, Rules.PACKS, Rules.SHIP_TIME
local earn, population, tell, town_of = Colony.earn, Colony.population, Colony.tell, Colony.town_of
local spawn = Buildings.spawn

local function points_needed(side)
  return Rules.FIRST_SHIPMENT + Rules.NEXT_SHIPMENT * side.shipments
end

-- Can this card be offered now?
local function is_open(side, card)
  return side.shipments + 1 >= (card.first or 1) and (not card.charter or side.charter ~= nil) and (not card.province or side.province ~= nil)
end

-- The numbers of the cards that were not used in this round and can be offered now.
local function cards_left(side)
  local left = {}
  for _, number in ipairs(PACKS[side.pack].cards) do
    local used = false
    for _, other in ipairs(side.used) do used = used or other == number end
    if not used and is_open(side, CARDS[number]) then left[#left + 1] = number end
  end
  return left
end

-- Cards of this round, picked at random, in the order of the pack: OFFER of them, or all that are
-- left. When none is left that can be offered, the used cards return. Since every pack has cards
-- that are always open, no offer is empty.
local function deal(side)
  local offer = cards_left(side)
  if #offer == 0 then
    side.used = {}
    offer = cards_left(side)
  end
  while #offer > OFFER do table.remove(offer, random(#offer)) end
  return offer
end

-- What a card brings instead if there is no room for its people or its building: their price in
-- goods. So a card can always be used. Nil if there is room.
local function goods_instead(team, card)
  if card.units then
    local people, room = population(team)
    if people + Colony.heads_of(card) <= room then return end
    local goods = {}
    for _, kind in ipairs(card.units) do
      for good, amount in pairs(Rules.UNITS[kind].cost) do goods[good] = (goods[good] or 0) + amount end
    end
    return goods
  elseif card.builds and not Buildings.has_place_for(team, card.builds) then
    return Rules.BUILDINGS[card.builds].cost
  end
end

-- How many cards of this offer a colony may take. With a harbour it is two of every second one,
-- beginning with the second.
local function cards_each(side)
  return side.next_double and 2 or 1
end

local function take_card(team, choice)
  local side = state.sides[team]
  local number = side.offer and side.offer[choice]
  if not number then return false, "No shipment is ready." end
  side.arrivals[#side.arrivals + 1] = { card = number, at = state.tick + SHIP_TIME, instead = goods_instead(team, CARDS[number]) }
  side.used[#side.used + 1] = number
  side.taken = side.taken + 1
  emit("ship")
  if side.taken < cards_each(side) then
    table.remove(side.offer, choice)
    if #side.offer == 0 then side.offer = deal(side) end
    tell(team, "On its way: " .. CARDS[number].name .. ". Your harbour lets you take one more card.")
    return true
  end
  local charter = CHARTERS[side.province]
  side.next_double = charter and charter.doubles and not side.next_double or nil
  side.offer, side.taken = nil, 0
  side.shipments = side.shipments + 1
  tell(team, "Shipment on its way: " .. CARDS[number].name .. (side.next_double and ". Your harbour lets you take two cards of the next one." or ""))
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
  for good, amount in pairs(arrival.instead or card.goods or {}) do earn(side, good, amount) end
  if arrival.instead then
    tell(team, "There was no room for " .. card.name .. ", so the ship brought their price in goods.")
    emit("arrive")
    return
  end
  if card.builds then
    side.shipped[card.builds] = (side.shipped[card.builds] or 0) + 1
    tell(team, "Arrived from home: all for " .. card.name:lower() .. ". Tap BUILD and place it, it costs nothing now.")
    emit("arrive")
    return
  end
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
  deal = deal, is_open = is_open, cards_left = cards_left, goods_instead = goods_instead, cards_each = cards_each,
  points_needed = points_needed, take_card = take_card, run_shipments = run_shipments,
}
