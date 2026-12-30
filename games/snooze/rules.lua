-- All numbers of Five More Minutes. Lengths are in pixels, times in ticks: 60 are a second.

local R = {}

-- ---- The bed: 10 by 11 patches

R.COLUMNS, R.ROWS, R.TILE = 10, 11, 40
R.TOP = 88 -- above it: the bar with the numbers, and the pillow
R.BOTTOM = R.TOP + R.ROWS * R.TILE
R.LINE = R.BOTTOM -- a line of words, then the buttons
R.BAR = R.LINE + 20

R.COINS, R.SLEEP = 120, 20 -- what a night starts with

-- ---- Beds. `doors` are the columns at the foot of the bed where noises climb up, `pillow` the
-- columns that lead to the sleeper. `solid` tiles are taken. A noise goes to `teddy` first.

R.BEDS = {
  { name = "THE BIG BED", about = "One way up, and all the room you want.", doors = { 5 }, pillow = { 5, 6 }, solid = {}, hp = 1 },
  { name = "THE CAT'S BED", about = "Two ways up, and the cat will not move.", doors = { 2, 9 }, pillow = { 5, 6 },
    solid = { { 5, 6 }, { 6, 6 }, { 5, 7 }, { 6, 7 } }, cat = { 5, 6 }, hp = 1 },
  { name = "TEDDY'S BED", about = "They tug at Teddy first, then turn back for you.", doors = { 9 }, pillow = { 8, 9 },
    solid = {}, teddy = { 2, 6 }, hp = 1 },
}

-- ---- Toys, the towers. Each has levels 1, and then 2 and 3 of path 1 or path 2.
-- A level names only what it changes.

R.TOYS = { "jar", "sock", "globe", "jack", "fan", "box" } -- as they open on the first night
R.TOY = {
  jar = {
    name = "Firefly jar", cost = 15, about = "Quick lights. Good at all, best at none.",
    base = { range = 96, every = 42, damage = 5, shots = 1 },
    paths = {
      { name = "Swarm", about = "more fireflies at once", { cost = 45, shots = 3, damage = 6 }, { cost = 130, shots = 6, damage = 13 } },
      { name = "Glow", about = "fewer, but far and strong", { cost = 45, range = 128, damage = 14 }, { cost = 130, range = 160, damage = 48 } },
    },
  },
  globe = {
    name = "Snow globe", cost = 50, about = "Slows all that walks or flies near it.",
    base = { range = 74, every = 12, slow = 0.42, damage = 0 },
    paths = {
      { name = "Blizzard", about = "wider, colder, and it bites", { cost = 60, range = 92, slow = 0.52, damage = 1.2 }, { cost = 140, range = 112, slow = 0.62, damage = 2.8 } },
      { name = "Deep freeze", about = "stops all, and hits hurt more", { cost = 60, range = 86, slow = 0.5, freeze = 90, freeze_every = 200 }, { cost = 140, range = 104, slow = 0.58, freeze = 150, freeze_every = 200 } },
    },
  },
  sock = {
    name = "Static sock", cost = 60, about = "Sparks jump on, further among the cold.",
    base = { range = 84, every = 62, damage = 11, jumps = 3, reach = 62 },
    paths = {
      { name = "Long wool", about = "many more jumps", { cost = 75, jumps = 6, damage = 20 }, { cost = 170, jumps = 11, damage = 40, reach = 74 } },
      { name = "Big zap", about = "strong, and it stuns", { cost = 75, damage = 44, jumps = 2, stun = 24 }, { cost = 170, damage = 125, jumps = 3, stun = 40 } },
    },
  },
  fan = {
    name = "Fan", cost = 60, about = "Blows them back the way they came.",
    base = { range = 80, every = 125, push = 42, most = 7, damage = 5 },
    paths = {
      { name = "Gale", about = "blows more of them further", { cost = 65, push = 50, most = 11, damage = 13 }, { cost = 150, push = 58, most = 16, damage = 34, range = 96 } },
      { name = "Fresh air", about = "toys beside it work faster", { cost = 65, hurry = 0.7 }, { cost = 150, hurry = 1.4, push = 50 } },
    },
  },
  box = {
    name = "Music box", cost = 70, about = "Makes them drowsy: every hit hurts more.",
    base = { range = 88, every = 60, most = 4, drowsy = 0.5, lasts = 600 },
    paths = {
      { name = "Lullaby", about = "more of them, and drowsier", { cost = 80, most = 9, drowsy = 0.8 }, { cost = 170, most = 16, drowsy = 1.25, range = 108 } },
      { name = "Encore", about = "the drowsy drop more buttons", { cost = 80, most = 7, tip = 0.35 }, { cost = 170, most = 14, drowsy = 0.75, tip = 0.8 } },
    },
  },
  jack = {
    name = "Jack-in-the-box", cost = 80, about = "Throws a heavy ball. Not at what flies.",
    base = { range = 112, every = 120, damage = 26, blast = 42, ground = true },
    paths = {
      { name = "Big bang", about = "a much wider bang", { cost = 95, damage = 60, blast = 56 }, { cost = 210, damage = 155, blast = 76 } },
      { name = "Hard punch", about = "hits the strongest, through shells", { cost = 95, damage = 120, blast = 16, pierce = true, strongest = true }, { cost = 210, damage = 380, blast = 16, pierce = true, strongest = true, every = 105 } },
    },
  },
}
R.REFUND = 0.7
-- A noise that was blown back, or stood still, has to walk this far (and all that it was blown) before the
-- next time. So no number of toys can hold it for ever.
R.BLOW_AGAIN, R.HOLD_AGAIN = 110, 40
R.STILL_HURT = 1.5 -- those that stand still are hurt this much more, and no mug can heal them
R.COLD_JUMPS, R.COLD_HURT = 2, 0.5 -- a spark in a chilled noise: more jumps, and more damage

-- The numbers of a toy at a level of a path, with all levels before it.
local made = {}
function R.power(kind, path, level)
  local key = kind .. path .. level
  if not made[key] then
    local all = {}
    for k, v in pairs(R.TOY[kind].base) do all[k] = v end
    for i = 1, level - 1 do
      for k, v in pairs(R.TOY[kind].paths[path][i]) do all[k] = v end
    end
    made[key] = all
  end
  return made[key]
end

-- ---- Noises, the enemies. `hp` is for wave 1; `shell` is taken off each hit.

R.NOISE = {
  drip = { name = "Drip", hp = 11, speed = 0.8, size = 11, wakes = 1 },
  tick = { name = "Tick", hp = 8, speed = 1.45, size = 10, wakes = 1 },
  bin = { name = "Bin", hp = 32, speed = 0.58, size = 14, wakes = 1, shell = 4.5 },
  chirp = { name = "Chirp", hp = 11, speed = 0.75, size = 12, wakes = 1, flies = true },
  ringer = { name = "Ringer", hp = 20, speed = 0.7, size = 14, wakes = 2, splits = 3 },
  ding = { name = "Ding", hp = 5, speed = 1.1, size = 8, wakes = 1 },
  mug = { name = "Mug", hp = 26, speed = 0.66, size = 13, wakes = 1, heals = 0.02 },
  rooster = { name = "THE ROOSTER", hp = 200, speed = 0.5, size = 22, wakes = 6, boss = true },
  vacuum = { name = "THE VACUUM", hp = 200, speed = 0.46, size = 24, wakes = 10, boss = true, shell = 4, steady = true },
  alarm = { name = "THE BIG ALARM", hp = 580, speed = 0.4, size = 28, wakes = 20, boss = true, shell = 2 },
}
R.HINT = {
  drip = "Drips. Many, and simple.", tick = "Ticks. They run: slow them.",
  bin = "Bins. Small hits bounce off their shells.", chirp = "Chirps fly over the maze. Jacks miss them.",
  ringer = "Ringers burst into three Dings.", mug = "Mugs heal all around them. Pop them first.",
  rooster = "THE ROOSTER. Its crow makes the others run.",
  vacuum = "THE VACUUM. Nothing slows or pushes it.",
  alarm = "THE BIG ALARM. Its ring silences toys near it.",
}
R.HEAL_REACH, R.HEAL_EVERY = 62, 30
R.CROW_EVERY, R.CROW_REACH, R.CROW_LASTS = 300, 130, 120
R.RING_EVERY, R.RING_REACH, R.RING_LASTS = 330, 100, 130
R.SPREAD = 9 -- how far a noise walks from the middle of its way

-- ---- Waves. Each is five minutes on the clock: from 5:20 to 7:00.

R.WAVES = 20
R.PERIOD, R.FIRST_PERIOD, R.BOSS_PERIOD = 36 * 60, 24 * 60, 46 * 60
function R.hp(wave) return (1 + 0.33 * (wave - 1)) * 1.133 ^ (wave - 1) end
function R.crowd(wave) return 1 + 0.05 * (math.min(wave, 24) - 1) end -- more of them, and each a little weaker
-- A wave comes in a bunch, not in a long line. In a long line, a toy beside a straight way is busy nearly as
-- long as one between two lanes of a maze.
R.TIGHT = 0.45
function R.endless(wave) return wave > R.WAVES and 1.1 ^ (wave - R.WAVES) or 1 end
function R.shell(wave) return 1 + 0.22 * (wave - 1) end
function R.worth(wave) return 70 + 15 * wave end -- the buttons in all of a wave

-- ---- Snooze

R.SNOOZES = 3
R.BACK = 30 * 60 -- how far back in time, and how long the ghosts stay
R.SNAP = 30 -- a picture of the night is kept this often

return R
