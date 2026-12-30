-- All numbers of the rules. What changes during play is in `state`.

-- Times are in ticks, 60 per second. Speeds are in pixels per tick.

local PLAYER, RIVAL = 1, 2
local SECOND = 60
local GOODS = { "food", "wood", "gold" }
local START = { food = 200, wood = 150, gold = 50 }
local START_SETTLERS = 5
local LANDING_PEOPLE, MOST_PEOPLE = 22, 30 -- before and after the charter, however many houses there are

-- `strong` multiplies the damage against a kind of unit, or against any building. `arms` is what
-- an upgrade can make better. A siege gun counts as 2 `people`, needs a Province, and shoots at
-- buildings before anything else.
local UNITS = {
  settler = {
    name = "settler", cost = { food = 50 }, time = 16 * SECOND,
    health = 60, speed = 0.92, damage = 4, reload = 90, range = 15, sight = 0, strong = {},
  },
  musketeer = {
    name = "musketeer", cost = { food = 50, gold = 30 }, time = 20 * SECOND,
    health = 100, speed = 0.92, damage = 12, reload = 90, range = 86, sight = 125,
    strong = { pikeman = 2, building = 0.8 }, arms = "powder",
  },
  pikeman = {
    name = "pikeman", cost = { food = 45, wood = 30 }, time = 18 * SECOND,
    health = 120, speed = 1.0, damage = 12, reload = 60, range = 20, sight = 110,
    strong = { cavalry = 2.5, building = 1.6 }, arms = "points",
  },
  cavalry = {
    name = "cavalry", cost = { food = 70, gold = 50 }, time = 26 * SECOND,
    health = 170, speed = 1.7, damage = 16, reload = 60, range = 19, sight = 125,
    strong = { musketeer = 1.8, ranger = 1.8, settler = 1.5, gun = 2, building = 0.8 }, arms = "points",
  },
  ranger = {
    name = "ranger", cost = { food = 40, wood = 50 }, time = 22 * SECOND,
    health = 90, speed = 1.0, damage = 13, reload = 100, range = 108, sight = 140,
    strong = { musketeer = 1.7, gun = 2, building = 0.4 }, arms = "powder",
  },
  gun = {
    name = "siege gun", cost = { wood = 120, gold = 100 }, time = 32 * SECOND, people = 2, siege = true, province = true,
    health = 120, speed = 0.69, damage = 28, reload = 150, range = 150, sight = 165,
    strong = { building = 7 },
  },
}
local UNIT_ORDER = { "settler", "musketeer", "pikeman", "cavalry", "ranger", "gun" }
local SOLDIERS = { "musketeer", "pikeman", "cavalry", "ranger" }

-- `houses` is how many people a building makes room for. `columns` and `rows` are the cells it covers.
-- `gives` is what up to `workers` settlers get from it, one piece each in `pace` ticks.
-- `most` is how many a colony may have. For houses, barracks and foundries it is more than
-- anyone needs, and keeps the game below the engine's limit of 1,000 entities. `many` is the
-- name of several. With `charter`, a colony must be a Township first. `gun` shoots at enemies.
local BUILDINGS = {
  town = { name = "town center", columns = 8, rows = 4, health = 6500, houses = 10, trains = { "settler" }, gun = { range = 145, damage = 20, reload = 45 } },
  house = { name = "house", columns = 4, rows = 2, health = 600, houses = 5, cost = { wood = 60 }, time = 15 * SECOND, trains = {}, most = 10 },
  barracks = { name = "barracks", many = "barracks", columns = 4, rows = 3, health = 1400, houses = 0, cost = { wood = 120 }, time = 25 * SECOND, trains = { "musketeer", "pikeman", "cavalry" }, most = 6 },
  farm = {
    name = "farm", columns = 7, rows = 3, health = 500, houses = 0, cost = { wood = 80 }, time = 20 * SECOND, trains = {},
    gives = "food", workers = 3, pace = 140, most = 3, charter = true,
  },
  foundry = {
    name = "foundry", many = "foundries", columns = 5, rows = 3, health = 1200, houses = 0, cost = { wood = 150 }, time = 30 * SECOND,
    trains = { "ranger", "gun" }, upgrades = true, most = 3, charter = true,
  },
  blockhouse = {
    name = "blockhouse", columns = 4, rows = 2, health = 900, houses = 0, cost = { wood = 100, gold = 50 }, time = 25 * SECOND, trains = {},
    gun = { range = 132, damage = 10, reload = 60 }, arms = "powder", most = 2, charter = true,
  },
}
local LONGEST_QUEUE = 5
-- A settler repairs `health` in `pace` ticks for one wood, once nobody has hit the building for `quiet`.
local REPAIR = { health = 10, pace = 20, quiet = 10 * SECOND }
-- Until SIEGE_TIME units do only this share of their damage to buildings. From then on they
-- do all of it, and more and more: SIEGE_GROWTH times as much again after one minute, 4 times
-- that after two, and 9 times that after three.
local EARLY_SHARE, SIEGE_TIME, SIEGE_GROWTH = 0.5, 9 * 60 * SECOND, 3
-- The walls of a town center: soldiers do only the share `damage` of their damage to it, and it
-- loses no more by them than the share `most` of what it can lose at all (see TOWN_LASTS). So
-- they alone need long for it, and siege guns are what opens it. In the last battle the walls
-- are weak, and the share is `last`.
local WALLS = { damage = 0.7, most = 0.4, last = 0.5 }
local SIEGE_WARNING = 60 * SECOND -- it is announced this long before
-- However many attack it, a town center takes `full` seconds to go from full health to none, and
-- `least` seconds from the first hit of an attack, even if it had little health left. An attack
-- begins with a hit after `quiet`.
local TOWN_LASTS = { full = 45, least = 24, quiet = 15 * SECOND }
-- From SIEGE_TIME on nobody can repair a town center, and each wears down by itself, as fast as
-- from full health to none in `seconds`, but never below the share `rest`. Only an attack takes one.
local TOWN_WEARS = { seconds = 8 * 60, rest = 0.5 }
-- From here on town centers no longer shoot, and the rival attacks with all it has.
local LAST_BATTLE = 13 * 60 * SECOND
-- If both town centers still stand at `time`, the one with more health wins. A countdown shows
-- this from `warning` before.
local TIME_UP = { time = 20 * 60 * SECOND, warning = 90 * SECOND }
-- Settlers within `home` of their town center take cover when an enemy soldier is within
-- `danger`, until none is within `clear`. They cannot be hurt and do not work, and each
-- makes the town center shoot faster by `gun`.
local COVER = { home = 225, danger = 112, clear = 168, gun = 0.15, ends = 9 * 60 * SECOND }
-- A colony gives up when it has had fewer than `share` of the other's people for `time`.
local GIVE_UP = {
  time = 45 * SECOND,
  { from = 9 * 60 * SECOND + 15 * SECOND, share = 1 / 3 },
  { from = 12 * 60 * SECOND, share = 1 / 2 },
}
-- Becoming a Township costs this, and for `time` the town center trains nothing. It brings
-- farms, foundries, blockhouses, more people, and one of two advantages for good.
local TOWNSHIP = { name = "Township", cost = { food = 350, gold = 150 }, time = 45 * SECOND }
-- A Township can become a Province in the same way. It brings siege guns, a second upgrade, and
-- one of two more advantages.
local PROVINCE = { name = "Province", cost = { food = 300, wood = 200, gold = 300 }, time = 45 * SECOND }
local CHARTERS = {
  growers = { name = "GROWERS", text = "settlers gather 20% faster", lines = { "settlers gather", "20% faster" }, gathering = 1.2 },
  militia = { name = "MILITIA", text = "soldiers have 10% more health", lines = { "soldiers have", "10% more health" }, health = 1.1 },
  gunners = { name = "GUNNERS", text = "siege guns cost and take 25% less", lines = { "siege guns cost", "and take 25% less" }, guns = 0.75, province = true },
  harbour = { name = "HARBOUR", text = "every second shipment brings two cards", lines = { "every second shipment", "brings two cards" }, doubles = true, province = true },
}
local CHARTER_ORDER, PROVINCE_ORDER = { "growers", "militia" }, { "gunners", "harbour" }
-- Made in a foundry, in the same queue as its units. A Township can have one and a Province two.
local UPGRADES = {
  powder = { name = "fine powder", lines = { "muskets, rifles and", "blockhouses hit 15% harder" }, powder = 1.15 },
  points = { name = "steel points", lines = { "pikemen and cavalry", "hit 15% harder" }, points = 1.15 },
  tools = { name = "iron tools", lines = { "wood and gold are", "gathered 15% faster" }, tools = 1.15 },
}
for _, upgrade in pairs(UPGRADES) do upgrade.cost, upgrade.time = { wood = 100, gold = 100 }, 40 * SECOND end
local UPGRADE_ORDER = { "powder", "points", "tools" }

-- `pace` is how long a settler takes for one piece. Resources away from the towns hold `far`.
local NODES = {
  food = { name = "berries", pace = 110, amount = 600, far = 1400 },
  wood = { name = "trees", pace = 110, amount = 700, far = 1400 },
  gold = { name = "gold", pace = 130, amount = 700, far = 1400 },
}
-- When the berries within `near` of the town center fall below `low`, a message says what to do.
local HOME_FOOD = { near = 240, low = 400 }
local SINGLE_TREE = 120 -- the wood in a tree that stands alone
local FORAGE_EVERY = 2 * SECOND -- each town center finds one food this often, so nobody is stuck for ever

-- Experience: one point for each piece gathered, plus this share of the cost of
-- what a colony builds, destroys or loses, in points per piece.
local BUILD_POINTS, FIGHT_POINTS = 1, 1
local FIRST_SHIPMENT, NEXT_SHIPMENT = 500, 250  -- points for the first, and more for each next one
local SHIP_TIME = 8 * SECOND
-- What a card brings: `goods`, `units`, or the price and half the work of the next building of the
-- kind `builds`. Only later can it be offered if it has `first` (the number of the shipment),
-- `charter` (as a Township) or `province`.
local CARDS = {
  { name = "250 FOOD", goods = { food = 250 } },
  { name = "300 WOOD", goods = { wood = 300 } },
  { name = "200 GOLD", goods = { gold = 200 } },
  { name = "3 SETTLERS", units = { "settler", "settler", "settler" } },
  { name = "A FARM", builds = "farm", charter = true },
  { name = "3 MUSKETEERS", units = { "musketeer", "musketeer", "musketeer" } },
  { name = "400 FOOD, 200 GOLD", goods = { food = 400, gold = 200 }, first = 4 },
  { name = "2 CAVALRY", units = { "cavalry", "cavalry" } },
  { name = "3 PIKEMEN", units = { "pikeman", "pikeman", "pikeman" } },
  { name = "2 RANGERS", units = { "ranger", "ranger" } },
  { name = "3 CAVALRY", units = { "cavalry", "cavalry", "cavalry" }, first = 5 },
  { name = "A BLOCKHOUSE", builds = "blockhouse", charter = true },
  { name = "A GUN, 2 PIKEMEN", units = { "gun", "pikeman", "pikeman" }, province = true },
  { name = "400 WOOD", goods = { wood = 400 } },
  { name = "300 GOLD", goods = { gold = 300 } },
}
-- Each colony picks a pack before the match. `cards` are numbers in CARDS. An offer shows OFFER
-- cards of the pack, and each comes once until all have been used. The last line is what it has.
local OFFER = 3
local PACKS = {
  growth = { name = "GROWTH", lines = { "grow first,", "fight later" }, has = "settlers, food, a farm", icon = "icon_settler", cards = { 1, 2, 4, 5, 6, 7 } },
  raid = { name = "RAID", lines = { "take the landings,", "strike far away" }, has = "cavalry, rangers, gold", icon = "icon_cavalry", cards = { 3, 1, 8, 9, 10, 11 } },
  siege = { name = "SIEGE", lines = { "hold out at first,", "win with guns" }, has = "a gun, a blockhouse, wood", icon = "icon_gun", cards = { 14, 15, 9, 6, 12, 13 } },
}
local PACK_ORDER = { "growth", "raid", "siege" }

-- The river between the towns is `half` wide to each side of its middle. Nobody walks in it but at
-- the two fords, which reach `ford` up and down from their middle. Within `free_x` and `free_y` of
-- a ford nothing can stand, so that no building closes it.
local RIVER = { half = 30, ford = 45, free_x = 110, free_y = 75, bend = 70 }
-- There is a landing place in the middle of each ford. A side takes it once it has soldiers within
-- `reach`, and the other side none, for `time` in a row, and keeps it until the other side takes it.
-- It gives its owner one gold and one shipment point in `pace` ticks: 30 of each in a minute.
local LANDING = { reach = 75, time = 8 * SECOND, pace = 2 * SECOND, names = { "north", "south" } }

local TEAM_COLORS = { "#3b79f8", "#f04026" }

-- The screen. The bars cover the land above BAR_TOP and below BAR.
local BAR_TOP, BAR = 16, 306
local BUTTON_W, BUTTON_H, BUTTON_Y = 64, 36, BAR + 16
-- The three wide buttons that pick a pack and start a match.
local PACK_BUTTON = { x = 74, y = 144, w = 160, h = 80, step = 166 }
-- The small map, in the corner above the lower bar.
local SMALL_MAP = { x = 5, y = BAR - 80, w = 90, h = 75 }

return {
  PLAYER = PLAYER, RIVAL = RIVAL, SECOND = SECOND, GOODS = GOODS, START = START,
  START_SETTLERS = START_SETTLERS, LANDING_PEOPLE = LANDING_PEOPLE, MOST_PEOPLE = MOST_PEOPLE,
  UNITS = UNITS, UNIT_ORDER = UNIT_ORDER, SOLDIERS = SOLDIERS, BUILDINGS = BUILDINGS,
  LONGEST_QUEUE = LONGEST_QUEUE, REPAIR = REPAIR, EARLY_SHARE = EARLY_SHARE, SIEGE_TIME = SIEGE_TIME,
  SIEGE_GROWTH = SIEGE_GROWTH, SIEGE_WARNING = SIEGE_WARNING, TOWN_LASTS = TOWN_LASTS, TOWN_WEARS = TOWN_WEARS, LAST_BATTLE = LAST_BATTLE, TIME_UP = TIME_UP, COVER = COVER, GIVE_UP = GIVE_UP, TOWNSHIP = TOWNSHIP, CHARTERS = CHARTERS,
  PROVINCE = PROVINCE, PROVINCE_ORDER = PROVINCE_ORDER, UPGRADES = UPGRADES, UPGRADE_ORDER = UPGRADE_ORDER, WALLS = WALLS,
  CHARTER_ORDER = CHARTER_ORDER, NODES = NODES, SINGLE_TREE = SINGLE_TREE, HOME_FOOD = HOME_FOOD, FORAGE_EVERY = FORAGE_EVERY,
  BUILD_POINTS = BUILD_POINTS, FIGHT_POINTS = FIGHT_POINTS, FIRST_SHIPMENT = FIRST_SHIPMENT,
  NEXT_SHIPMENT = NEXT_SHIPMENT, SHIP_TIME = SHIP_TIME, CARDS = CARDS, TEAM_COLORS = TEAM_COLORS,
  BAR_TOP = BAR_TOP, BAR = BAR, BUTTON_W = BUTTON_W, BUTTON_H = BUTTON_H, BUTTON_Y = BUTTON_Y,
  SMALL_MAP = SMALL_MAP, PACKS = PACKS, PACK_ORDER = PACK_ORDER, PACK_BUTTON = PACK_BUTTON, OFFER = OFFER, RIVER = RIVER, LANDING = LANDING,
}
