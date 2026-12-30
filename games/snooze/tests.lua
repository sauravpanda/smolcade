-- Tests play by touch wherever a person would. `snooze` is what main.lua lends them.
local R = require("rules")
local Play, Field, Tape, Hand, Looks = snooze.play, snooze.field, snooze.tape, snooze.hand, snooze.looks

local function tap(x, y)
  step(2, string.format("@%.1f,%.1f", x, y))
  step(1)
end
local function press(name) local b = Hand.BUTTONS[name] tap(b.x + b.w / 2, b.y + b.h / 2) end
local function touch(column, row) local tile = Field.tile(column, row) tap(Field.X[tile], Field.Y[tile]) end
-- A night on a bed with every toy open, and nothing coming yet.
local function night(bed, coins)
  press("menu")
  press("bed" .. (bed or 1))
  state.now.coins = coins or 100000
end
local function quiet() -- the night has begun, but nothing comes
  state.now.started, state.now.wave, state.now.wait, state.now.queue = true, 1, 0, {}
  for i = 1, #state.plan do state.plan[i] = nil end
  state.endless = nil
  state.plan[1], state.plan[2] = { set = "first", number = 1, seed = 1 }, { set = "first", number = 2, seed = 1 }
end
local function toy(kind, column, row, path, level)
  local tile = Field.tile(column, row)
  local new = { kind = kind, tile = tile, path = path or 1, level = level or 1, paid = 0, ready = 0, busy = 0, off = 0 }
  state.now.toys[tile] = new
  Play.find_ways()
  return new
end
local function noise(kind, column, row, more)
  local now, tile, rule = state.now, Field.tile(column, row), R.NOISE[kind]
  now.last = now.last + 1
  local one = { id = now.last, kind = kind, x = Field.X[tile], y = Field.Y[tile], ox = 0, oy = 0, leg = 1, to = tile, left = 0, dir = 1,
    hp = 1000, full = 1000, shell = 0, speed = rule.speed, flies = rule.flies, pays = 1, cold = 0, slow = 0, drowsy = 0, more = 0, tip = 0,
    push = 0, still = 0, braced = 0, warm = 0, rush = 0, clock = 0, door = 1 }
  for k, v in pairs(more or {}) do one[k] = v end
  now.noises[#now.noises + 1] = one
  return one
end
local function gone(one)
  for _, other in ipairs(state.now.noises) do if other.id == one.id then return false end end
  return true
end
local function way(door) return #Field.path(state.bed, Play.ways, door or 1) end

test("the first tap sets down a jar, and the first noise pops within 10 seconds", function()
  step(120)
  assert(state.now.wave == 0, "nothing comes before the first toy")
  touch(6, 8)
  assert(state.now.toys[Field.tile(6, 8)].kind == "jar" and state.now.coins == R.COINS - 15)
  for _ = 1, 480 do
    step(1)
    if event_count("pop") > 0 then return end
  end
  error("no pop")
end)

test("on the first night the toys come one by one, and all are open on the second", function()
  press("toy4")
  assert(state.tool == "jar" and event_count("refused") == 1)
  night()
  press("toy4")
  assert(state.tool == "jack")
end)

test("a press can be aimed, or taken back by sliding off the bed", function()
  local a, b = Field.tile(3, 4), Field.tile(6, 7)
  step(10, "@" .. Field.X[a] .. "," .. Field.Y[a])
  step(10, "@" .. Field.X[b] .. "," .. Field.Y[b])
  assert(event_count("build") == 0)
  step(1)
  assert(state.now.toys[b] and not state.now.toys[a])
  step(5, "@" .. Field.X[a] .. "," .. Field.Y[a])
  step(5, "@200,20")
  step(1)
  assert(event_count("build") == 1)
end)

test("toys change the way at once, and those on the bed follow it", function()
  night()
  local before = way()
  for column = 1, 9 do touch(column, 9) end
  assert(way() > before + 4, way())
  quiet()
  local drip = noise("drip", 5, 10, { speed = 2 })
  step(60)
  assert(drip.x > Field.X[Field.tile(7, 1)] or drip.x > 260, "it walks to the gap on the right, x " .. drip.x)
end)

test("the way can never be closed", function()
  night()
  for column = 1, 9 do touch(column, 9) end
  local coins = state.now.coins
  touch(10, 9)
  assert(not state.now.toys[Field.tile(10, 9)] and state.now.coins == coins)
  assert(event_count("refused") == 1 and state.message:find("close the way"), state.message)
end)

test("nobody can be shut in", function()
  night()
  quiet()
  toy("jar", 1, 2) toy("jar", 2, 2) toy("jar", 3, 1)
  noise("drip", 1, 1, { still = 1e9 })
  -- 1,1 and 2,1 are open only through the pillow side at 3,1, which is taken.
  local why = Play.refuses(Field.tile(8, 8))
  assert(why and why:find("shut"), why)
end)

test("both doors of the cat's bed stay open, and nothing stands on the cat", function()
  night(2)
  touch(5, 6)
  assert(state.message:find("cat"), state.message)
  for column = 1, 9 do touch(column, 11) end
  assert(state.now.toys[Field.tile(1, 11)] and not state.now.toys[Field.tile(2, 11)] and not state.now.toys[Field.tile(9, 11)], "a door was closed")
  assert(way(1) > 0 and way(2) > 0)
end)

test("on Teddy's bed they go to Teddy first, then to the pillow", function()
  night(3)
  quiet()
  local drip = noise("drip", 9, 11, { speed = 3 })
  local near = 1000
  for _ = 1, 1000 do
    step(1)
    local x, y = drip.x - Field.X[Field.tile(2, 6)], drip.y - Field.Y[Field.tile(2, 6)]
    near = math.min(near, math.abs(x) + math.abs(y))
    if gone(drip) then break end
  end
  assert(near < 4 and event_count("tug") == 1 and event_count("wake") == 1, near)
  touch(2, 6)
  assert(state.message:find("Teddy"), state.message)
end)

test("a noise at the pillow costs sleep, and with none left the night is over", function()
  night()
  quiet()
  noise("drip", 5, 1)
  step(120)
  assert(state.now.sleep == R.SLEEP - 1)
  state.now.sleep = 1
  noise("drip", 5, 1)
  step(120)
  assert(state.over == "awake")
end)

test("a toy gets better on the path that was chosen, and can be sold", function()
  night(1, 1000)
  touch(3, 5)
  local coins = state.now.coins
  touch(3, 5)
  press("path2")
  local jar = state.now.toys[Field.tile(3, 5)]
  assert(jar.path == 2 and jar.level == 2 and state.now.coins == coins - 45)
  press("path1") -- shut now
  assert(jar.path == 2 and jar.level == 2)
  press("path2")
  assert(jar.level == 3)
  press("sell")
  assert(not state.now.toys[Field.tile(3, 5)] and state.now.coins == coins - 175 + math.floor(190 * R.REFUND))
end)

test("fireflies hit what flies, and jacks do not", function()
  night() quiet()
  toy("jack", 4, 8)
  local bird = noise("chirp", 5, 8, { speed = 0 })
  step(200)
  assert(bird.hp == 1000)
  toy("jar", 6, 8)
  step(200)
  assert(bird.hp < 1000)
end)

test("a globe slows, and a sock jumps further among the cold", function()
  night() quiet()
  local function crowd() for column = 6, 10 do noise("drip", column, 8, { speed = 0 }) end end
  local function hurt() local n = 0 for _, one in ipairs(state.now.noises) do if one.hp < 1000 then n = n + 1 end end return n end
  crowd()
  toy("sock", 5, 9)
  step(3)
  local warm = hurt()
  assert(warm == 3, warm)
  state.now.noises, state.now.toys = {}, {}
  crowd()
  toy("globe", 7, 7)
  step(12)
  toy("sock", 5, 9)
  step(3)
  assert(hurt() == 5, hurt())
  local walker = noise("drip", 7, 8)
  step(14)
  local y = walker.y
  step(10)
  assert(y - walker.y < 10 * walker.speed * 0.7, "it is slowed")
end)

test("a fan blows them back the way they came, but not the vacuum", function()
  night() quiet()
  toy("jar", 1, 7) toy("fan", 7, 8)
  local drip, vacuum = noise("drip", 5, 8), noise("vacuum", 6, 8)
  step(20)
  assert(drip.y > Field.Y[Field.tile(5, 8)] + 10, "blown back")
  assert(vacuum.y < Field.Y[Field.tile(5, 8)], "it walks on")
end)

test("many fans and globes cannot hold a noise for ever", function()
  night() quiet()
  for column = 2, 8, 2 do toy("fan", column, 7, 1, 3) toy("globe", column, 5, 2, 3) end
  toy("jar", 5, 7) toy("jar", 5, 5)
  local drip = noise("drip", 5, 9, { hp = 1e9, full = 1e9 })
  for _ = 1, 150 do
    step(60)
    if gone(drip) then return end
  end
  error("still on the bed")
end)

test("those that stand still are hurt more, and no mug heals them", function()
  night() quiet()
  local drip = noise("drip", 5, 8, { still = 1e9 })
  Play.hurt(drip, 100, "jar", false, state.now.tick)
  noise("mug", 5, 8, { speed = 0 })
  step(60)
  assert(drip.hp == 850, drip.hp)
end)

test("the drowsy are hurt more, and drop more with an encore", function()
  night() quiet()
  local drip = noise("drip", 5, 8, { speed = 0 })
  toy("box", 6, 8, 2, 2)
  step(3)
  Play.hurt(drip, 100, "jar", false, state.now.tick)
  assert(math.abs(drip.hp - 850) < 0.01, drip.hp)
  local coins = state.now.coins
  drip.pays = 10
  Play.hurt(drip, 10000, "jar", false, state.now.tick)
  assert(math.abs(state.now.coins - coins - 13.5) < 0.01, state.now.coins - coins)
end)

test("shells stop small hits, but not a punch", function()
  night() quiet()
  local bin = noise("bin", 5, 8, { speed = 0, shell = 10 })
  Play.hurt(bin, 5, "jar", false, 1)
  assert(bin.hp == 999, bin.hp)
  Play.hurt(bin, 100, "jack", false, 1)
  assert(bin.hp == 909, bin.hp)
  Play.hurt(bin, 100, "jack", true, 1)
  assert(bin.hp == 809, bin.hp)
end)

test("a ringer bursts into three dings, and a mug heals", function()
  night() quiet()
  local ringer = noise("ringer", 5, 8, { speed = 0 })
  Play.hurt(ringer, 5000, "jack", true, 1)
  step(1)
  assert(#state.now.noises == 3 and state.now.noises[1].kind == "ding")
  local drip = noise("drip", 5, 5, { speed = 0, hp = 500 })
  noise("mug", 5, 4, { speed = 0 })
  step(60)
  assert(drip.hp > 530, drip.hp)
end)

test("the big alarm silences toys near it, and the rooster makes others run", function()
  night() quiet()
  local jar = toy("jar", 6, 8)
  noise("alarm", 5, 8, { speed = 0 })
  step(R.RING_EVERY)
  assert(jar.off > state.now.tick)
  state.now.noises = {}
  local drip = noise("drip", 5, 8, { speed = 0 })
  noise("rooster", 5, 7, { speed = 0 })
  step(R.CROW_EVERY)
  assert(drip.rush > state.now.tick)
end)

test("a wave called early pays for the time it saves", function()
  touch(6, 8)
  step(60)
  local bonus, coins = Play.bonus(), state.now.coins
  press("early")
  assert(state.now.wave == 2 and bonus > 5 and state.now.coins >= coins + bonus - 1)
end)

-- ---- Turning back time

local function same(a, b, at)
  if type(a) ~= "table" or type(b) ~= "table" then return a == b or error(at .. ": " .. tostring(a) .. " and " .. tostring(b)) end
  for k, v in pairs(a) do same(v, b[k], at .. "." .. k) end
  for k in pairs(b) do if a[k] == nil then error(at .. "." .. k .. " is new") end end
  return true
end
local function copy(v) if type(v) ~= "table" then return v end local out = {} for k, x in pairs(v) do out[k] = copy(x) end return out end

test("a snooze brings back the night as it was 30 seconds ago, with the first try as ghosts", function()
  touch(6, 8)
  while state.now.tick < 1200 do step(1) end
  local then_ = copy(state.now)
  touch(6, 6)
  touch(4, 8)
  while state.now.tick < 1200 + R.BACK do step(1) end
  press("snooze")
  while state.rewind do step(1) end
  local now = copy(state.now)
  assert(#now.ghosts == 3, #now.ghosts .. " ghosts")
  local built = 0
  for _ in pairs(now.toys) do built = built + 1 end
  assert(built == 1, "toys built since are ghosts only")
  assert(state.snoozes == R.SNOOZES - 1 and event_count("snooze") == 1)
  -- One tick of the night may have passed since.
  now.ghosts, now.last, then_.last, then_.ghosts = nil, nil, nil, nil
  assert(now.tick - then_.tick <= 1, now.tick)
  if now.tick == then_.tick then same(then_, now, "now") end
  assert(now.coins == then_.coins and now.sleep == then_.sleep and #now.noises == #then_.noises)
end)

test("ghosts shoot, do not stand in the way, and fade after half a minute", function()
  night()
  touch(5, 8)
  while state.now.tick < 700 do step(1) end
  press("snooze")
  while state.rewind do step(1) end
  assert(#state.now.ghosts == 1)
  quiet()
  state.now.toys, state.now.noises = {}, {}
  Play.find_ways()
  assert(way() == 11, "the way leads through the ghost: " .. way())
  local drip = noise("drip", 5, 7, { speed = 0 })
  step(200)
  assert(drip.hp < 1000, "a ghost shoots")
  while state.now.tick < 720 do step(1) end
  assert(#state.now.ghosts == 0)
end)

test("a lost night can be turned back, three times", function()
  night()
  touch(1, 1)
  for i = 1, R.SNOOZES do
    while not state.over do step(10) end
    assert(state.over == "awake" and state.snoozes == R.SNOOZES - i + 1)
    press("last")
    while state.rewind do step(1) end
    assert(not state.over and state.now.sleep > 0)
  end
  while not state.over do step(10) end
  press("last") -- there is no such button any more
  assert(state.over == "awake" and state.snoozes == 0)
  press("again")
  assert(not state.over and state.now.wave == 0 and state.snoozes == R.SNOOZES)
end)

-- ---- The whole night

test("after the last wave the night is won, and can go on without end", function()
  night()
  quiet()
  state.now.wave = 2
  noise("drip", 5, 3, { hp = 1 })
  toy("jar", 6, 3)
  while not state.over do step(5) end
  assert(state.over == "slept" and event_count("win") == 1)
  press("last")
  assert(state.endless and not state.over and state.now.wave == 3 and #state.plan == 3)
end)

test("a very large crowd stays below the limits", function()
  night(1)
  for column = 1, 9 do toy("box", column, 9, 1, 3) toy("globe", column, 5, 1, 3) end
  for column = 2, 10 do toy("sock", column, 7, 1, 3) toy("jar", column, 3, 1, 3) end
  quiet()
  for i = 1, Play.CROWD do noise(i % 5 == 0 and "chirp" or "drip", i % 10 + 1, 10 + i % 2, { hp = 40000, full = 50000 }) end
  local most = 0
  for _ = 1, 40 do
    step(10)
    local n = 0
    for _ in pairs(entities) do n = n + 1 end
    most = math.max(most, n)
  end
  assert(most > 600 and most < 1000, most .. " entities")
end)
