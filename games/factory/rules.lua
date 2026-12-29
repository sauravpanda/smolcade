-- All numbers of Wickwork. Times are in ticks, 60 a second.

local R = {}

R.COLUMNS, R.ROWS, R.TILE = 15, 10, 32
R.TOP, R.BOTTOM = 66, 386        -- the map on the screen lies between the bars

-- Directions: 1 right, 2 down, 3 left, 4 up.
R.DX, R.DY = { 1, 0, -1, 0 }, { 0, 1, 0, -1 }

-- A good goes 64 steps to cross a tile, PACE each tick, and keeps 32 from the next.
R.LENGTH, R.GAP, R.ON_BELT, R.PACE = 64, 32, 2, 2

R.GOODS = { "wax", "sand", "ore", "candle", "glass", "copper", "lamp", "mirror", "lantern", "beacon" }
R.NAMES = {
  wax = "wax", sand = "sand", ore = "ore", candle = "candles", glass = "glass", copper = "copper",
  lamp = "lamps", mirror = "mirrors", lantern = "lanterns", beacon = "beacons",
}
-- What the pier pays.
R.PRICE = { wax = 1, sand = 1, ore = 1, candle = 3, glass = 3, copper = 3, lamp = 5, mirror = 5, lantern = 8, beacon = 25 }

R.RECIPES = {
  kiln = {
    { needs = { "wax" }, makes = "candle" },
    { needs = { "sand" }, makes = "glass" },
    { needs = { "ore" }, makes = "copper" },
  },
  bench = {
    { needs = { "candle", "glass" }, makes = "lamp" },
    { needs = { "copper", "glass" }, makes = "mirror" },
    { needs = { "lamp", "copper" }, makes = "lantern" },
  },
  smith = {
    { needs = { "lantern", "mirror", "candle" }, makes = "beacon" },
  },
}

-- `time` is what one good takes. A machine keeps up to `holds` of each good it needs, and up
-- to `out` finished ones that found no way out.
R.MACHINES = {
  digger = { name = "Digger", cost = 10, time = 150 },
  kiln = { name = "Kiln", cost = 20, time = 150 },
  splitter = { name = "Splitter", cost = 5 },
  bench = { name = "Bench", cost = 50, time = 240 },
  smith = { name = "Lightsmith", cost = 150, time = 480 },
}
R.TOOLS = { "digger", "kiln", "splitter", "bench", "smith", "remove" }
R.HOLDS, R.OUT = 3, 2
-- How fast each level works, in halves, and what it costs as a share of the machine.
R.SPEED = { 2, 3, 4 }
R.BETTER = { 0, 1, 2 }

R.START_COINS = 30
R.MINUTE = 3600

-- `within` means: so many in any one minute. `opens` is the new machine or ability.
-- `hint` shows until the first one arrives, then `later`.
R.GOALS = {
  { good = "wax", count = 8, pays = 20, opens = "kiln", place = "the harbour master",
    hint = "Good! More diggers on the same belt bring more wax." },
  { good = "candle", count = 15, pays = 30, opens = "splitter", place = "the fishers' windows",
    hint = "Pick KILN and tap your belt. It melts wax into candles.",
    later = "Wax piles up? Then add a second kiln, or lead some past it." },
  { good = "glass", count = 20, pays = 40, opens = "bench", place = "the chapel",
    hint = "A kiln melts sand into glass. Belts may cross and join.",
    later = "More diggers and kilns side by side bring more." },
  { good = "lamp", count = 15, pays = 40, opens = "faster", place = "the boat shed",
    hint = "Lead candles and glass to a BENCH, and its front to the pier.",
    later = "Tap a machine to see how much of its time it works." },
  { good = "lamp", count = 16, within = true, pays = 50, place = "the night market",
    hint = "Find what stands still. Tap a machine to make it FASTER.",
    later = "Too slow? Find what stands still, or what never rests." },
  { good = "mirror", count = 25, pays = 60, place = "the harbour wall",
    hint = "A bench makes mirrors from copper and glass. Ore gives copper.",
    later = "A second line, or faster machines, saves waiting." },
  { good = "lantern", count = 25, pays = 100, opens = "smith", place = "the fishing fleet",
    hint = "A bench makes lanterns from lamps and copper.",
    later = "The slowest machine sets the pace. Which one never rests?" },
  { good = "lantern", count = 16, within = true, pays = 100, place = "the storm watch",
    hint = "A splitter shares one belt between two machines.",
    later = "Two benches side by side, or faster ones?" },
  { good = "beacon", count = 12, pays = 250, place = "the lighthouse",
    hint = "The lightsmith needs a lantern, a mirror and a candle for each.",
    later = "The bay is almost bright." },
}

return R
