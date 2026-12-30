-- Numbers of Underknock: sizes, layers, finds, upgrades.
local Rules = {
  T = 30, -- a cell in pixels
  W = 24, -- cells from side to side
  PAD = 12, -- the column below the winch
  OPEN = 0, EARTH = 1, STONE = 2, LOOSE = 3, WALL = 4, EMBER = 5, VENT = 6, DOOR = 7,
  BREATH = 360, -- ticks that a digger holds out without air
  KNOCK_AIR = 1.5, KNOCK_REACH = 6.5, -- seconds of air, cells
  ECHO_REACH = 84, ECHO_AIR = 0.4, -- close to an echo, air lasts longer
}

-- `hard` is the ticks to dig a cell with the first drill, `lamp` how far your light reaches.
Rules.LAYERS = {
  { name = "The Allotments", top = 1, bottom = 30, hard = 20, lamp = 215 },
  { name = "The Chalk", top = 31, bottom = 62, hard = 44, lamp = 175 },
  { name = "The Drowned Rooms", top = 63, bottom = 96, hard = 72, lamp = 160 },
  { name = "The Soft Dark", top = 99, bottom = 132, hard = 105, lamp = 140 },
  { name = "The Ember Halls", top = 133, bottom = 168, hard = 145, lamp = 150 },
}
Rules.DEPTH = 182
-- Old floors of paving close off what is below. Each has one door, and it wants that many knocks.
Rules.DOORS = { { row = 97, need = 2 }, { row = 169, need = 3 } }

function Rules.layer(r)
  for n = 1, 5 do
    if r <= Rules.LAYERS[n].bottom then return n end
  end
  return 5
end

-- What people lost above, and what the deep made of it. In the order of their pictures.
Rules.FINDS = {
  { id = "button", name = "Button", worth = 5, layer = 1 },
  { id = "spoon", name = "Spoon", worth = 8, layer = 1 },
  { id = "key", name = "Key", worth = 13, layer = 1 },
  { id = "snail", name = "Stone snail", worth = 19, layer = 2 },
  { id = "tooth", name = "Big tooth", worth = 27, layer = 2 },
  { id = "whistle", name = "Bone whistle", worth = 40, layer = 2 },
  { id = "float", name = "Glass float", worth = 50, layer = 3 },
  { id = "pearl", name = "Pearl", worth = 68, layer = 3 },
  { id = "bell", name = "Drowned bell", worth = 95, layer = 3 },
  { id = "mooncap", name = "Mooncap", worth = 125, layer = 4 },
  { id = "amber", name = "Amber", worth = 165, layer = 4 },
  { id = "tune", name = "Music box", worth = 230, layer = 4 },
  { id = "star", name = "Star iron", worth = 300, layer = 5 },
  { id = "coal", name = "Living coal", worth = 380, layer = 5 },
  { id = "clock", name = "Warm clock", worth = 520, layer = 5 },
  -- One of each in every underground. They tell what is going on.
  { id = "knocker", name = "A door knocker", worth = 60, layer = 1, keep = "A brass knocker. No door." },
  { id = "scarf", name = "A scarf in chalk", worth = 200, layer = 2, keep = "A scarf, turned to chalk. It has your colour." },
  { id = "bottle", name = "A bottle", worth = 450, layer = 3, keep = "A letter in a bottle: a list of all your names." },
  { id = "pod", name = "A tin pod", worth = 1000, layer = 4, keep = "A toy of your pod. It is very, very old." },
  { id = "slipper", name = "A slipper", worth = 2200, layer = 5, keep = "One slipper. Still warm." },
}
Rules.FIRST_KEEP = 16

-- Tracks grow in steps, tools are bought once. `now` holds the value at each level, from 0.
Rules.UPGRADES = {
  { id = "tank", name = "Air", now = { 46, 66, 90, 118, 150, 190 }, cost = { 35, 160, 700, 2600, 7500 }, says = "%d seconds of air" },
  { id = "drill", name = "Drill", now = { 1, 1.5, 2.2, 3.2, 4.6, 6.4 }, cost = { 45, 190, 750, 2600, 7500 }, says = "Digs %.1f times as fast" },
  { id = "hold", name = "Hold", now = { 6, 9, 12, 16, 20 }, cost = { 40, 180, 900, 3800 }, says = "Room for %d finds" },
  { id = "rotor", name = "Rotor", now = { 2.7, 3.3, 3.9, 4.6, 5.4 }, cost = { 60, 260, 1100, 4200 }, says = "Climbs %.1f times as fast", of = 2.7 },
  { id = "crown", name = "Crown drill", cost = { 320 }, says = "Digs up, too" },
  { id = "hard", name = "Hard knock", cost = { 650 }, says = "Knocking breaks stones" },
  { id = "balloon", name = "Balloon", cost = { 1600 }, says = "Sends your hold home, once a trip" },
  { id = "cool", name = "Frost coat", cost = { 4500 }, says = "Heat hurts far less" },
}
Rules.BY_ID = {}
for _, u in ipairs(Rules.UPGRADES) do Rules.BY_ID[u.id] = u end

-- What an upgrade gives now.
function Rules.value(id) return Rules.BY_ID[id].now[state.has[id] + 1] end

-- What friends of a lost digger pay for bringing them home, by layer.
Rules.THANKS = { 10, 30, 90, 220, 450 }

Rules.CREW = { "Pim", "Odda", "Ruck", "Tansy", "Bram", "Fenna", "Joost", "Willa", "Knud", "Maren", "Otto", "Sunniva", "Teun", "Greet", "Lubb", "Hedda" }
Rules.COLORS = { "#ff9f1c", "#4cc9f0", "#f25f8b", "#8bd450", "#c79bff", "#ffd84d", "#5be0b3", "#ff7650" }

return Rules
