-- The numbers of the game. 10 units of the world are 1 meter. The ground is at y = 0, and up is less.
local Rules = {
  SCALE = 10,
  GOAL = 3000,            -- meters to the cherry
  R = 13,                 -- half the width of the pudding
  START = { x = -38, y = -61 },
  GRAVITY = 0.13,
  DIVE = 0.42,            -- how much more it falls while you hold
  MOST_FALL = 8, MOST_DIVE = 15, MOST_SPEED = 14,
  TAP = 8,                -- a press this short is a squirt of cream
  KEEP = 5,               -- leftovers that the game remembers at most
  LEAD = 40,              -- ticks that each leftover is ahead of the one after it
  SOFT = 1650, MELT = 1900, -- after so many ticks it bounces less and less, and so much later not at all
  FIRMER = 210,           -- more ticks for each level of wobble
  STEP = 3,               -- ticks between two points of a leftover's path
}

-- `from` in meters. `ground` is how much speed a bounce or a slide on the bare ground keeps.
Rules.LANDS = {
  { name = "CRUMB MEADOW", from = 0, ground = 0.84, things = { ant = 5, cloud = 0, jelly = 2, steam = 1, gull = 2, butter = 1 } },
  { name = "JAM MARSH", from = 400, ground = 0.82, things = { ant = 3, jelly = 5, jam = 4, steam = 1, gull = 2, butter = 1, trolley = 1 } },
  { name = "TOAST DESERT", from = 1000, ground = 0.82, things = { ant = 3, toaster = 4, fork = 2, pepper = 3, gull = 2, trolley = 1, steam = 1 } },
  { name = "ICE CREAM ALPS", from = 1700, ground = 0.93, things = { ant = 2, jelly = 2, fork = 4, steam = 3, gull = 4, pepper = 1, trolley = 2, butter = 1 } },
  { name = "THE DARK LARDER", from = 2400, ground = 0.8, things = { ant = 3, toaster = 2, fork = 4, cat = 3, jam = 2, pepper = 2, gull = 3 } },
}

function Rules.land(x)
  local meters, at = x / Rules.SCALE, 1
  for i, land in ipairs(Rules.LANDS) do if meters >= land.from then at = i end end
  return at
end

-- What the shop sells. `cost` of each level.
Rules.SHOP = {
  { key = "spoon", name = "LONGER SPOON", about = "Flings you harder", cost = { 12, 80, 260, 540, 960, 1560 } },
  { key = "wobble", name = "MORE WOBBLE", about = "Bounces keep more speed", cost = { 40, 140, 340, 670, 1200 } },
  { key = "fridge", name = "BIGGER FRIDGE", about = "One more leftover flies with you", cost = { 60, 240, 540, 1080 } },
  { key = "cream", name = "CREAM CAN", about = "Tap in the air to squirt up", cost = { 80, 260, 580, 1080 } },
  { key = "napkin", name = "NAPKIN", about = "Fall slowly until you dive", cost = { 120, 460, 1020 } },
  { key = "crust", name = "SUGAR CRUST", about = "Forks and beaks break it, not you", cost = { 150, 500, 1080 } },
}

function Rules.launch(level, power) return (7.9 + 0.75 * level) * (0.62 + 0.38 * power) end

-- When it begins to go soft. Each throw helps a little too, so that everybody gets there in the end.
function Rules.soft(wobble, throws)
  return Rules.SOFT + Rules.FIRMER * wobble + 10 * math.min(throws, 90)
end

-- How well it still bounces, from 1 to 0.
function Rules.firm(time, wobble, throws)
  return math.max(0, math.min(1, 1 - (time - Rules.soft(wobble, throws)) / Rules.MELT))
end

return Rules
