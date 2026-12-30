-- The night itself: noises walk, toys play, buttons come in. It knows nothing of pictures or
-- fingers. All that changes is in `state.now`, except the plan of the waves, so that `tape` can
-- keep and bring back a whole moment.
--
-- `Play.show(kind, ...)` tells the pictures what happened. It never changes the game.

local R = require("rules")
local Field = require("field")
local Waves = require("waves")
local X, Y, TILE, NOISE, TOY = Field.X, Field.Y, R.TILE, R.NOISE, R.TOY
local floor, min, max, abs, sqrt = math.floor, math.min, math.max, math.abs, math.sqrt
local Play = {}

Play.show = function() end
local function show(...) Play.show(...) end

local ways -- of the toys that stand now
function Play.find_ways()
  ways = Field.ways(state.bed, state.now.toys)
  Play.ways = ways
  return ways
end

function Play.start(bed)
  state.bed = bed
  state.plan = Waves.plan()
  state.over = nil
  state.now = {
    tick = 0, coins = R.COINS, sleep = R.SLEEP, wave = 0, wait = 0, queue = {},
    toys = {}, ghosts = {}, noises = {}, balls = {}, last = 0, popped = 0, started = false,
  }
  state.snoozes, state.dreams = R.SNOOZES, 0
  state.hurt, state.paid, state.woke = {}, {}, {} -- what each kind of toy did and cost, and who got through
  for _, kind in ipairs(R.TOYS) do state.hurt[kind], state.paid[kind] = 0, 0 end
  Play.find_ways()
end

-- ---- Building

function Play.price(kind) return TOY[kind].cost end
function Play.better_price(toy, path)
  if toy.level >= 3 or toy.level > 1 and toy.path ~= path then return nil end
  return TOY[toy.kind].paths[path][toy.level].cost
end
function Play.worth(toy) return floor(toy.paid * R.REFUND) end

-- nil if a toy may stand on `tile`, or else why not.
function Play.refuses(tile)
  local now = state.now
  if Field.solid(state.bed, tile) then return R.BEDS[state.bed].cat and "The cat lies there." or "There is no room." end
  if now.toys[tile] then return "A toy stands there." end
  local bed = R.BEDS[state.bed]
  if bed.teddy and tile == Field.tile(bed.teddy[1], bed.teddy[2]) then return "Teddy sits there." end
  for door = 1, #bed.doors do
    if tile == Field.door_tile(state.bed, door) then return "They climb up here. That would close the way." end
  end
  local taken = { [tile] = true }
  for other in pairs(now.toys) do taken[other] = true end
  local next_ways = Field.ways(state.bed, taken)
  for door = 1, #bed.doors do
    if not Field.path(state.bed, next_ways, door) then return "That would close the way. They need a way through." end
  end
  for _, noise in ipairs(now.noises) do
    if not noise.flies then
      local on = Field.at(noise.x, noise.y)
      if on and not next_ways[noise.leg].far[on] then return "That would shut somebody in." end
    end
  end
  return nil, next_ways
end

local function new_toy(kind, tile, paid)
  return { kind = kind, tile = tile, path = 1, level = 1, paid = paid, ready = 0, busy = 0, off = 0 }
end

function Play.build(kind, tile)
  local now, price = state.now, Play.price(kind)
  if now.coins < price then return false, "You need " .. price - now.coins .. " more buttons." end
  local why, next_ways = Play.refuses(tile)
  if why then return false, why end
  now.coins = now.coins - price
  now.toys[tile] = new_toy(kind, tile, price)
  state.paid[kind] = state.paid[kind] + price
  now.started = true
  ways, Play.ways = next_ways, next_ways
  show("build", tile, kind)
  emit("build")
  return true
end

function Play.better(tile, path)
  local now = state.now
  local toy = now.toys[tile]
  local price = toy and Play.better_price(toy, path)
  if not price then return false, "It cannot get better." end
  if now.coins < price then return false, "You need " .. price - now.coins .. " more buttons." end
  now.coins = now.coins - price
  toy.path, toy.level, toy.paid = path, toy.level + 1, toy.paid + price
  state.paid[toy.kind] = state.paid[toy.kind] + price
  show("better", tile, toy.kind)
  emit("better")
  return true
end

function Play.sell(tile)
  local now, toy = state.now, state.now.toys[tile]
  if not toy then return end
  now.coins = now.coins + Play.worth(toy)
  now.toys[tile] = nil
  Play.find_ways()
  show("sell", tile, Play.worth(toy))
  emit("sell")
end

-- ---- Noises

local function add_noise(kind, wave, door, x, y, more)
  local now, rule = state.now, NOISE[kind]
  now.last = now.last + 1
  local hp = rule.hp * R.hp(wave) * R.endless(wave) * R.BEDS[state.bed].hp / (rule.boss and 1 or R.crowd(wave))
  local noise = {
    id = now.last, kind = kind, x = x, y = y, ox = 0, oy = 0, leg = 1, to = 0, left = 0, dir = 1,
    hp = hp, full = hp, shell = (rule.shell or 0) * R.shell(wave), speed = rule.speed, flies = rule.flies,
    pays = 0, cold = 0, slow = 0, drowsy = 0, more = 0, tip = 0, push = 0, still = 0, braced = 0, warm = 0, rush = 0, clock = 0, door = door,
  }
  for k, v in pairs(more) do noise[k] = v end
  now.noises[#now.noises + 1] = noise
  return noise
end

local function enter(one, wave, pays)
  local tile = Field.door_tile(state.bed, one.door)
  local noise = add_noise(one.kind, wave, one.door, X[tile], Y[tile] + TILE, { ox = one.ox, oy = one.oy, to = tile, pays = pays })
  if NOISE[one.kind].boss then
    noise.ox, noise.oy = 0, 0
    emit("boss")
  end
  if noise.flies then noise.ox = noise.ox * 4 end -- a flock is wider than a way
end

-- Where a noise must go to wake the sleeper.
local function pillow_x() local p = R.BEDS[state.bed].pillow return (p[1] + p[#p] - 1) / 2 * TILE end

local function wake(noise)
  local now = state.now
  now.sleep = max(0, now.sleep - NOISE[noise.kind].wakes)
  noise.gone = true
  state.woke[noise.kind] = (state.woke[noise.kind] or 0) + 1
  show("wake", noise)
  emit("wake")
end

-- Walks `step` pixels along the way. Returns true at the pillow.
local function walk(noise, step)
  if noise.to == 0 then -- off the bed, up to the pillow
    noise.y = noise.y - step
    return noise.y < R.TOP - 14
  end
  local x, y = X[noise.to], Y[noise.to]
  local dx, dy = x - noise.x, y - noise.y
  local far = abs(dx) + abs(dy)
  if abs(dx) > 0.01 then noise.dir = dx > 0 and 1 or -1 end
  if far > step then
    if dx ~= 0 and dy ~= 0 then far = sqrt(dx * dx + dy * dy) end
    noise.x, noise.y = noise.x + dx / far * step, noise.y + dy / far * step
    return false
  end
  noise.x, noise.y = x, y
  local way = ways[noise.leg]
  if way.far[noise.to] == 0 then
    if noise.leg < #ways then
      noise.leg = noise.leg + 1
      noise.to = ways[noise.leg].next[noise.to] or noise.to
      emit("tug")
      return false
    end
    noise.to = 0
    return false
  end
  noise.to = way.next[noise.to] or noise.to
  return false
end

-- Back the way it came: to the tile beside it that is one step further, straight on if possible.
local function blow(noise, step)
  local on = Field.at(noise.x, noise.y)
  if not on then noise.y = min(noise.y + step, R.BOTTOM + TILE / 2) return end
  local far, toys = ways[noise.leg].far, state.now.toys
  local mx, my = noise.x - X[on], noise.y - Y[on]
  local came, best
  local ahead = ways[noise.leg].next[on]
  for _, other in ipairs(Field.BESIDE[on]) do
    if far[other] and far[on] and far[other] > far[on] and not toys[other] and not Field.solid(state.bed, other) then
      -- Best the side on which it already is, then straight back.
      local score = (X[other] - X[on]) * mx + (Y[other] - Y[on]) * my + (ahead and other - on == on - ahead and 1 or 0)
      if not best or score > best then came, best = other, score end
    end
  end
  local tx, ty = X[on], Y[on]
  if came then tx, ty = X[came], Y[came] elseif on == Field.door_tile(state.bed, noise.door) then ty = Y[on] + TILE / 2 end
  local dx, dy = tx - noise.x, ty - noise.y
  -- First to the middle line of the way, then along it.
  if came and abs(dx) > 0.5 and abs(dy) > 0.5 then
    if abs(X[came] - X[on]) > 1 then dx = 0 else dy = 0 end
  end
  local gap = abs(dx) + abs(dy)
  if gap > 0.01 then
    local go = min(step, gap)
    noise.x, noise.y = noise.x + dx / gap * go, noise.y + dy / gap * go
  end
  noise.to = Field.at(noise.x, noise.y) or on
end

local function fly(noise, step)
  local dx, dy = pillow_x() - noise.x, R.TOP - 16 - noise.y
  local far = sqrt(dx * dx + dy * dy)
  if far <= step then return true end
  if noise.push > 0 and noise.y > R.BOTTOM then return false end
  noise.dir = dx >= 0 and 1 or -1
  noise.x, noise.y, noise.left = noise.x + dx / far * step, noise.y + dy / far * step, far
  return false
end

local PUSHED = 1.7 -- pixels in a tick

local function move_noise(noise, tick)
  local rule = NOISE[noise.kind]
  local step = noise.speed
  if noise.push > 0 then
    noise.push = noise.push - 1
    if noise.flies then fly(noise, -PUSHED) else blow(noise, PUSHED) end
  elseif noise.still > tick then
    step = 0
  else
    if noise.cold > tick and not rule.steady then step = step * (1 - noise.slow) end
    if noise.rush > tick then step = step * 1.6 end
    noise.clock = noise.clock + step
    if noise.flies and fly(noise, step) or not noise.flies and walk(noise, step) then return wake(noise) end
  end
  if not noise.flies then
    local way = ways[noise.leg]
    if noise.to == 0 then noise.left = noise.y - R.TOP
    else
      local far = way.far[noise.to] or 99
      noise.left = (far + way.after + 1) * TILE + abs(X[noise.to] - noise.x) + abs(Y[noise.to] - noise.y)
    end
  end
end

local pop
-- Takes `damage` from a noise for a toy of `kind`. Returns true if it popped.
local function hurt(noise, damage, kind, pierce, tick, quiet)
  if noise.gone then return false end
  if noise.drowsy > tick then damage = damage * (1 + noise.more) end
  if noise.still > tick then damage = damage * R.STILL_HURT end
  if noise.shell > 0 and not pierce then damage = max(damage * 0.2, damage - noise.shell) end
  damage = min(damage, noise.hp)
  noise.hp = noise.hp - damage
  state.hurt[kind] = state.hurt[kind] + damage
  if not quiet then show("hit", noise, damage) end
  if noise.hp <= 0.001 then
    pop(noise, tick)
    return true
  end
  return false
end
Play.hurt = hurt

function pop(noise, tick)
  local now, rule = state.now, NOISE[noise.kind]
  noise.gone = true
  now.popped = now.popped + 1
  local pays = noise.pays
  if noise.drowsy > tick and noise.tip > 0 then pays = pays * (1 + noise.tip) end
  now.coins = now.coins + pays
  show("pop", noise, pays)
  emit(rule.boss and "boss down" or "pop")
  for i = 1, rule.splits or 0 do
    add_noise("ding", now.wave, noise.door, noise.x, noise.y, {
      ox = (i - 2) * 7, oy = (i % 2) * 8 - 4, to = noise.to, leg = noise.leg, left = noise.left, dir = noise.dir, pays = 0.2,
      still = tick + i * 4, hp = noise.full * 0.3, full = noise.full * 0.3,
    })
  end
end

local function special(noise, tick)
  local kind, noises = noise.kind, state.now.noises
  if kind == "mug" and (tick + noise.id * 7) % R.HEAL_EVERY == 0 then
    local healed
    for _, other in ipairs(noises) do
      if other ~= noise and not other.gone and other.hp < other.full and other.still <= tick and not NOISE[other.kind].boss
        and abs(other.x - noise.x) < R.HEAL_REACH and abs(other.y - noise.y) < R.HEAL_REACH then
        other.hp = min(other.full, other.hp + other.full * NOISE.mug.heals)
        healed = true
      end
    end
    if healed then show("heal", noise) end
  elseif kind == "rooster" and tick % R.CROW_EVERY == 0 then
    for _, other in ipairs(noises) do
      if other ~= noise and abs(other.x - noise.x) < R.CROW_REACH and abs(other.y - noise.y) < R.CROW_REACH then other.rush = tick + R.CROW_LASTS end
    end
    show("crow", noise)
    emit("crow")
  elseif kind == "alarm" and tick % R.RING_EVERY == 0 then
    for tile, toy in pairs(state.now.toys) do
      local dx, dy = X[tile] - noise.x, Y[tile] - noise.y
      if dx * dx + dy * dy < R.RING_REACH ^ 2 then toy.off = tick + R.RING_LASTS end
    end
    show("ring", noise)
    emit("ring")
  end
end

-- ---- Toys

-- The noises in range that are closest to the pillow, up to `count`, best first.
local function targets(noises, x, y, range, count, ground, better)
  local found, n, square = {}, 0, range * range
  for i = 1, #noises do
    local noise = noises[i]
    if not noise.gone and not (ground and noise.flies) then
      local dx, dy = noise.x - x, noise.y - y
      if dx * dx + dy * dy <= square then
        local score = better and better(noise) or noise.left
        if n < count or score < found[n].score then
          local at = n < count and n + 1 or n
          if n < count then n = n + 1 end
          while at > 1 and found[at - 1].score > score do
            found[at] = found[at - 1]
            at = at - 1
          end
          found[at] = { noise = noise, score = score }
        end
      end
    end
  end
  return found
end
local function strongest(noise) return -noise.hp end

local WORK = {}

function WORK.jar(toy, power, x, y, tick)
  local found = targets(state.now.noises, x, y, power.range, power.shots, false)
  if #found == 0 then return false end
  local now = state.now
  for i = 1, power.shots do
    local aim = found[(i - 1) % #found + 1].noise
    now.last = now.last + 1
    now.balls[#now.balls + 1] = {
      id = now.last, kind = "fly", x = x + (i - (power.shots + 1) / 2) * 7, y = y - 14, aim = aim.id, speed = 4.4 + i * 0.35,
      damage = power.damage, pierce = power.pierce, ghost = toy.ghost, big = toy.path == 2 and toy.level > 1,
    }
  end
  return true
end

function WORK.jack(toy, power, x, y, tick)
  local found = targets(state.now.noises, x, y, power.range, 1, true, power.strongest and strongest)
  if #found == 0 then return false end
  local now, aim = state.now, found[1].noise
  -- Where it will be when the ball lands, more or less: a little further on its way.
  local flight, tx, ty = 34, aim.x, aim.y
  if aim.to ~= 0 and aim.still <= tick and aim.push <= 0 then
    local dx, dy = X[aim.to] - aim.x, Y[aim.to] - aim.y
    local far = max(1, abs(dx) + abs(dy))
    local go = min(far, flight * aim.speed * (aim.cold > tick and 1 - aim.slow or 1))
    tx, ty = aim.x + dx / far * go, aim.y + dy / far * go
  end
  now.last = now.last + 1
  now.balls[#now.balls + 1] = {
    id = now.last, kind = "ball", x = x, y = y, sx = x, sy = y, tx = tx, ty = ty, t = 0, flight = flight,
    aim = power.strongest and aim.id or nil, damage = power.damage, pierce = power.pierce, blast = power.blast, ghost = toy.ghost,
  }
  return true
end

-- Holds a noise still. Then it has to walk for a while first, or a few toys could hold it for ever.
local function hold(noise, ticks, tick)
  if noise.warm > noise.clock then return end
  noise.still = tick + ticks
  noise.warm = noise.clock + R.HOLD_AGAIN
end

function WORK.sock(toy, power, x, y, tick)
  local found = targets(state.now.noises, x, y, power.range, 1, false)
  if #found == 0 then return false end
  local noises, at, seen, line = state.now.noises, found[1].noise, {}, { x, y - 16 }
  local jumps, damage = power.jumps, power.damage
  while at do
    seen[at.id] = true
    line[#line + 1], line[#line + 2] = at.x + at.ox, at.y + at.oy - 8
    local cold = at.cold > tick
    if cold and jumps < power.jumps + 6 then jumps = jumps + (seen.cold and 0 or R.COLD_JUMPS) seen.cold = true end
    if power.stun and not NOISE[at.kind].boss then hold(at, power.stun, tick) end
    local ax, ay = at.x, at.y
    hurt(at, damage * (cold and 1 + R.COLD_HURT or 1), "sock", false, tick)
    jumps = jumps - 1
    at = nil
    if jumps > 0 then
      local best = power.reach * power.reach
      for i = 1, #noises do
        local other = noises[i]
        if not other.gone and not seen[other.id] then
          local dx, dy = other.x - ax, other.y - ay
          local far = dx * dx + dy * dy
          if far < best then best, at = far, other end
        end
      end
    end
  end
  show("spark", line, toy.ghost, toy.level > 1 and toy.path == 2)
  return true
end

function WORK.globe(toy, power, x, y, tick)
  local noises, square, any = state.now.noises, power.range ^ 2, false
  for i = 1, #noises do
    local noise = noises[i]
    if not noise.gone then
      local dx, dy = noise.x - x, noise.y - y
      if dx * dx + dy * dy <= square then
        any = true
        if noise.cold <= tick or noise.slow <= power.slow then noise.slow, noise.cold = power.slow, tick + 160 end
        if power.damage > 0 then hurt(noise, power.damage, "globe", true, tick, true) end
      end
    end
  end
  if power.freeze and any and tick >= (toy.frozen or 0) then
    toy.frozen = tick + power.freeze_every
    for i = 1, #noises do
      local noise = noises[i]
      if not noise.gone and not NOISE[noise.kind].steady then
        local dx, dy = noise.x - x, noise.y - y
        if dx * dx + dy * dy <= square then
          hold(noise, NOISE[noise.kind].boss and power.freeze // 3 or power.freeze, tick)
          noise.cold, noise.slow = max(noise.cold, tick + power.freeze + 30), max(noise.slow, power.slow)
        end
      end
    end
    show("freeze", toy.tile, power.range)
  end
  return any
end

-- Those that may be blown first, and of them the nearest to the pillow.
local function not_braced(noise) return noise.left + (noise.braced > noise.clock and 1e6 or 0) end
function WORK.fan(toy, power, x, y, tick)
  local found = targets(state.now.noises, x, y, power.range, power.most, false, not_braced)
  if #found == 0 then return false end
  for _, one in ipairs(found) do
    local noise = one.noise
    local rule = NOISE[noise.kind]
    if not rule.steady and noise.braced <= noise.clock then
      noise.push = rule.boss and power.push // 4 or power.push
      noise.braced = noise.clock + noise.push * PUSHED + R.BLOW_AGAIN
    end
    hurt(noise, power.damage, "fan", false, tick, true)
  end
  show("gust", toy.tile, found[1].noise.x, found[1].noise.y, power.range, toy.ghost)
  return true
end

local function not_drowsy(noise) return noise.left + (noise.drowsy > state.now.tick + 40 and 1e6 or 0) end
function WORK.box(toy, power, x, y, tick)
  local found = targets(state.now.noises, x, y, power.range, power.most, false, not_drowsy)
  if #found == 0 then return false end
  for _, one in ipairs(found) do
    local noise = one.noise
    if noise.drowsy <= tick then noise.more, noise.tip = 0, 0 end
    noise.more, noise.tip = max(noise.more, power.drowsy), max(noise.tip, power.tip or 0)
    noise.drowsy = tick + power.lasts
  end
  show("song", toy.tile, toy.ghost)
  return true
end

-- How much faster a toy works beside fans with fresh air.
local function hurry_of(tile, toys)
  local most = 0
  for _, other in ipairs(Field.BESIDE[tile]) do
    local toy = toys[other]
    if toy and toy.kind == "fan" and toy.path == 2 and toy.level > 1 then most = max(most, R.power("fan", 2, toy.level).hurry) end
  end
  return most
end

local function work(toy, toys, tick)
  if toy.off > tick then return end
  toy.ready = toy.ready - 1
  if toy.ready > 0 then return end
  local power = R.power(toy.kind, toy.path, toy.level)
  if WORK[toy.kind](toy, power, X[toy.tile], Y[toy.tile], tick) then
    toy.ready, toy.busy = power.every / (1 + hurry_of(toy.tile, toys)), tick
  else
    toy.ready = 6
  end
end

-- ---- Balls and fireflies

local function move_balls(tick, by_id)
  local now, kept = state.now, {}
  for _, ball in ipairs(now.balls) do
    local keep = true
    if ball.kind == "fly" then
      local aim = by_id[ball.aim]
      if not aim or aim.gone then
        -- Its noise is gone: it takes the nearest other one, or fades.
        local other = targets(now.noises, ball.x, ball.y, 60, 1, false, function(n) return abs(n.x - ball.x) + abs(n.y - ball.y) end)[1]
        aim = other and other.noise
        if aim then ball.aim = aim.id end
      end
      if aim then
        local dx, dy = aim.x + aim.ox - ball.x, aim.y + aim.oy - 8 - ball.y
        local far = sqrt(dx * dx + dy * dy)
        if far <= ball.speed + 3 then
          hurt(aim, ball.damage, "jar", ball.pierce, tick)
          keep = false
        else
          ball.x, ball.y = ball.x + dx / far * ball.speed, ball.y + dy / far * ball.speed
        end
      else
        show("fade", ball)
        keep = false
      end
    else
      ball.t = ball.t + 1
      local aim = ball.aim and by_id[ball.aim]
      if aim and not aim.gone then ball.tx, ball.ty = aim.x, aim.y end
      local t = ball.t / ball.flight
      ball.x, ball.y = ball.sx + (ball.tx - ball.sx) * t, ball.sy + (ball.ty - ball.sy) * t
      if t >= 1 then
        keep = false
        local noises, square = now.noises, ball.blast ^ 2
        for i = 1, #noises do -- not those that it frees by popping a ringer
          local noise = noises[i]
          if not noise.flies and not noise.gone then
            local dx, dy = noise.x - ball.tx, noise.y - ball.ty
            if dx * dx + dy * dy <= square then hurt(noise, ball.damage, "jack", ball.pierce, tick) end
          end
        end
        show("bang", ball.tx, ball.ty, ball.blast, ball.ghost)
      end
    end
    if keep then kept[#kept + 1] = ball end
  end
  now.balls = kept
end

-- ---- Waves

function Play.next_wave(early)
  local now = state.now
  if not now.started or state.over then return false end
  if now.wave >= #state.plan then
    if not state.endless then return false end
    Waves.more()
  end
  if early then
    local bonus = Play.bonus()
    now.coins = now.coins + bonus
    show("early", bonus)
    emit("early")
  end
  now.wave = now.wave + 1
  local list, wave = Waves.list(now.wave), now.wave
  local total = 0
  for _, one in ipairs(list) do total = total + NOISE[one.kind].hp end
  now.queue[#now.queue + 1] = { wave = wave, at = 1, start = now.tick, pays = R.worth(wave) / total }
  now.wait = NOISE[Waves.kinds(wave)[1]].boss and R.BOSS_PERIOD or wave <= 2 and R.FIRST_PERIOD or R.PERIOD
  show("wave", wave)
  emit("wave")
  return true
end
-- Buttons for calling the next wave now.
function Play.bonus() return state.now.wave == 0 and 0 or floor(state.now.wait / 60 * (0.5 + state.now.wave * 0.06)) end
function Play.more_waves() return state.endless or state.now.wave < #state.plan end

local function bring_in(tick)
  local now, kept = state.now, {}
  for _, queue in ipairs(now.queue) do
    local list = Waves.list(queue.wave)
    while queue.at <= #list and queue.start + list[queue.at].at <= tick do
      local one = list[queue.at]
      if #now.noises >= Play.CROWD then break end
      enter(one, queue.wave, NOISE[one.kind].hp * queue.pays)
      queue.at = queue.at + 1
    end
    if queue.at <= #list then kept[#kept + 1] = queue end
  end
  now.queue = kept
end
Play.CROWD = 220 -- more wait at the foot of the bed

-- One tick of the night.
function Play.step()
  local now = state.now
  if not now.started or state.over then return end
  now.tick = now.tick + 1
  local tick = now.tick
  if now.wave == 0 then Play.next_wave() end
  if now.wait > 0 then
    now.wait = now.wait - 1
    if now.wait == 0 and Play.more_waves() then Play.next_wave() end
  end
  bring_in(tick)

  local noises = now.noises
  for i = 1, #noises do move_noise(noises[i], tick) end
  for i = 1, #noises do
    if not noises[i].gone and (noises[i].kind == "mug" or NOISE[noises[i].kind].boss) then special(noises[i], tick) end
  end
  local toys = now.toys
  for tile = 1, R.COLUMNS * R.ROWS do
    if toys[tile] then work(toys[tile], toys, tick) end
  end
  local ghosts = {}
  for _, ghost in ipairs(now.ghosts) do
    if ghost.ends > tick then
      work(ghost, toys, tick)
      ghosts[#ghosts + 1] = ghost
    end
  end
  now.ghosts = ghosts
  local by_id = {}
  for _, noise in ipairs(noises) do by_id[noise.id] = noise end
  move_balls(tick, by_id)

  local kept = {}
  for _, noise in ipairs(now.noises) do
    if not noise.gone then kept[#kept + 1] = noise end
  end
  now.noises = kept

  if now.sleep <= 0 then
    state.over = "awake"
    emit("lose")
  elseif not state.endless and now.wave == #state.plan and #now.queue == 0 and #kept == 0 then
    state.over = "slept"
    emit("win")
  end
end

return Play
