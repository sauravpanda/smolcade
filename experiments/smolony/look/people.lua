-- People: how long each picture of an action stays, walking, work, and the battle.
local P = require("pictures")
local art, random, floor = P.art, math.random, math.floor
local People = {}

-- Ticks for each picture. `hit` is when a blow or shot lands. The last picture of a fall is long.
People.ACTIONS = {
  settler_chop = { 9, 14, 5, 4, 16, 10, hit = 32 }, settler_mine = { 9, 14, 5, 4, 18, 12, hit = 32 }, settler_build = { 8, 10, 4, 12, hit = 22 },
  settler_forage = { 14, 12, 12, 16 }, settler_farm = { 12, 8, 14, 12, 10 }, settler_fall = { 6, 8, 8, 7, 420 },
  musketeer_fire = { 14, 30, 10, 18, 40, 40, hit = 44 }, musketeer_fall = { 6, 8, 8, 7, 420 },
  pikeman_stab = { 14, 14, 5, 10, 18, hit = 31 }, pikeman_fall = { 6, 8, 8, 7, 420 },
  ranger_fire = { 14, 34, 10, 18, 44, 44, hit = 48 }, ranger_fall = { 6, 8, 8, 7, 420 },
  gun_fire = { 26, 34, 8, 22, 50, hit = 60 }, gun_fall = { 7, 8, 8, 8, 420 },
  cavalry_strike = { 12, 14, 5, 10, 14, hit = 29 }, cavalry_fall = { 7, 8, 8, 8, 420 },
}
-- Steps of the walk for each unit of the way, so that feet do not slide.
local STEPS = { settler = 8 / 11.2, musketeer = 8 / 11.2, pikeman = 8 / 11.2, ranger = 8 / 11.2, gun = 8 / 11.2, cavalry = 8 / 30 }

-- Which picture of an action it is after so many ticks, or nil when it is over.
function People.picture(action, t)
  for i, long in ipairs(People.ACTIONS[action]) do
    if t < long then return i - 1 end
    t = t - long
  end
end

function People.start() state.made, state.people, state.next_troop = 0, {}, nil end
function People.add(kind, team, x, y, more)
  state.made = state.made + 1
  local p = { kind = kind, team = team, x = x, y = y, way = 0, steps = random() * 8, speed = kind == "cavalry" and 0.5 or 0.22, since = 0, n = state.made }
  for k, v in pairs(more or {}) do p[k] = v end
  p.e = P.put(kind .. "_walk_" .. p.way, x, y, { name = "person" .. p.n, color = P[team] })
  state.people[p.n] = p
  return p
end

function People.show(p, action, frame)
  local name = p.kind .. "_" .. action .. "_" .. p.way
  local a, e = art[name], p.e
  if e.sprite ~= name then e.frame = 0 e.sprite = name end -- the old frame may be too high for it
  e.frame = frame
  e.x, e.y, e.w, e.h, e.layer = p.x - a.x, p.y - a.y, a.w, a.h, floor(p.y)
end
local show = People.show

function People.look_to(p, dx, dy) p.way = floor(math.atan(dy, dx) / (math.pi / 4) + 0.5) % 8 end

-- Walks towards a point. True when there.
function People.walk(p, x, y)
  local dx, dy = x - p.x, y - p.y
  local ground = math.sqrt(dx * dx + (dy / P.DOWN) ^ 2)
  if ground <= p.speed then
    p.x, p.y = x, y
    show(p, "walk", 8)
    return true
  end
  local k = p.speed / ground
  p.x, p.y = p.x + dx * k, p.y + dy * k
  p.steps = (p.steps + p.speed * STEPS[p.kind]) % 8
  -- Turning at once would flicker where a path is nearly between two directions.
  local old = p.way
  People.look_to(p, dx, dy)
  if p.way ~= old and (p.turned or 0) > state.tick - 6 then p.way = old elseif p.way ~= old then p.turned = state.tick end
  show(p, "walk", floor(p.steps))
  return false
end

-- Does an action again and again. True at the moment of the blow.
function People.work(p, action)
  local name = p.kind .. "_" .. action
  local frame = People.picture(name, p.since)
  if not frame then p.since, frame = 0, 0 end
  show(p, action, frame)
  p.since = p.since + 1
  return p.since - 1 == People.ACTIONS[name].hit
end

local jobs = {}
-- Goes around a round of places, and rests a little at each.
function jobs.round(p)
  if p.rest > 0 then
    p.rest = p.rest - 1
    show(p, "walk", 8)
  elseif People.walk(p, p.stops[p.stop][1], p.stops[p.stop][2]) then
    p.stop, p.rest = p.stop % #p.stops + 1, p.march and 0 or random(40, 160)
  end
end
for _, action in ipairs({ "chop", "mine", "build", "forage", "farm" }) do
  jobs[action] = function(p) if People.work(p, action) then emit(action) end end
end

-- ---- The battle: everyone goes to the nearest enemy and fights, and new ones come after a while

local RULES = {
  musketeer = { attack = "fire", reach = 78, health = 5, damage = 2 },
  pikeman = { attack = "stab", reach = 23, health = 6, damage = 2 },
  cavalry = { attack = "strike", reach = 19, health = 8, damage = 3 },
}
local ROOM = 15 -- soldiers keep this far apart

local function alive(team)
  local all = {}
  for n = 1, state.made do
    local p = state.people[n]
    if p and p.job == "fight" and p.team == team and not p.fallen then all[#all + 1] = p end
  end
  return all
end
People.alive = alive

local function far(a, b) return math.sqrt((a.x - b.x) ^ 2 + ((a.y - b.y) / P.DOWN) ^ 2) end

local function nearest(p, list)
  local best, best_far
  for _, o in ipairs(list) do
    local d = far(p, o)
    if not best or d < best_far then best, best_far = o, d end
  end
  return best, best_far
end

function People.fall(p)
  p.fallen, p.since = true, 0
  emit("fall " .. p.kind)
end

local function shoot(p)
  local a = p.way * math.pi / 4
  local cx, cy = math.cos(a), math.sin(a)
  local x, y = p.x + cx * 12, p.y - 10 + cy * 9
  P.puff("flash", x + cx * 5, y + cy * 4, { layer = floor(p.y) + (cy < -0.1 and -1 or 1), first = p.way * 2, frames = 2, each = 3 })
  P.puff("gunsmoke", x + cx * 4, y + cy * 3, { layer = floor(p.y) + 1, frames = 9, each = 9, vx = cx * 0.07, vy = cy * 0.06 - 0.04 })
end

function jobs.fight(p)
  if p.fallen then
    local frame = People.picture(p.kind .. "_fall", p.since)
    if frame then
      show(p, "fall", frame)
      p.since = p.since + 1
      if frame == 4 then p.e.layer = floor(p.y) - 6 end
    else
      remove(p.e)
      state.people[p.n] = nil
    end
    return
  end
  local rule = RULES[p.kind]
  if p.target then
    -- In the middle of a blow.
    local o = state.people[p.target]
    local name = p.kind .. "_" .. rule.attack
    if People.picture(name, p.since) then
      if People.work(p, rule.attack) then
        emit(rule.attack)
        if p.kind == "musketeer" then shoot(p) end
        if o and not o.fallen then
          o.health = o.health - (p.kind == "musketeer" and random(0, 2) or random(1, rule.damage))
          if o.health <= 0 then People.fall(o) end
        end
      end
      return
    end
    p.target, p.since = nil, 0
  end
  local enemy, distance = nearest(p, alive(p.team == "BLUE" and "RED" or "BLUE"))
  if not enemy then
    People.walk(p, p.home[1], p.home[2])
  elseif distance <= rule.reach then
    People.look_to(p, enemy.x - p.x, enemy.y - p.y)
    p.target, p.since = enemy.n, 0
    People.work(p, rule.attack)
  else
    People.walk(p, enemy.x, enemy.y)
  end
end

-- Nobody stands on somebody else.
local function keep_apart()
  local all = alive("BLUE")
  for _, p in ipairs(alive("RED")) do all[#all + 1] = p end
  for i, a in ipairs(all) do
    for k = i + 1, #all do
      local b = all[k]
      local dx, dy = b.x - a.x, (b.y - a.y) / P.DOWN
      local d = math.sqrt(dx * dx + dy * dy)
      if d < ROOM then
        if d < 0.1 then dx, dy, d = 1, 0, 1 end
        local push = (ROOM - d) * 0.06
        a.x, a.y = a.x - dx / d * push, a.y - dy / d * push * P.DOWN
        b.x, b.y = b.x + dx / d * push, b.y + dy / d * push * P.DOWN
      end
    end
  end
end

local TROOP = { "musketeer", "cavalry", "pikeman", "musketeer", "pikeman", "musketeer" }
-- From now on, both colonies send soldiers to meet at x, y.
function People.start_battle(x, y) state.next_troop, state.battle = { BLUE = 0, RED = 0 }, { x, y } end
local function send(team)
  local side = team == "BLUE" and -1 or 1
  for i, kind in ipairs(TROOP) do
    local x, y = state.battle[1] + side * (100 + (i % 2) * 16 + (kind == "musketeer" and 20 or 0)), state.battle[2] - 44 + i * 14
    People.add(kind, team, x, y, { job = "fight", health = RULES[kind].health, way = side < 0 and 0 or 4, home = { x, y } })
  end
end

function People.update()
  for _, team in ipairs(state.next_troop and { "BLUE", "RED" } or {}) do
    if #alive(team) <= 1 and state.tick >= state.next_troop[team] then
      send(team)
      state.next_troop[team] = state.tick + 600
    end
  end
  if state.next_troop then keep_apart() end
  for n = 1, state.made do
    local p = state.people[n]
    if p and jobs[p.job] then jobs[p.job](p) end
  end
end
return People
