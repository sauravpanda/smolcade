-- The entities that show units, buildings and shots.

local Rules = require("rules")
local Map = require("map")
local P = require("pictures")
local ceil, cos, floor, max, pi, sin, sqrt = math.ceil, math.cos, math.floor, math.max, math.pi, math.sin, math.sqrt
local BUILDINGS, TEAM_COLORS, UNIT_ORDER = Rules.BUILDINGS, Rules.TEAM_COLORS, Rules.UNIT_ORDER
local CELL, art = Map.CELL, P.art

-- Entities are only pictures here, and nothing in the rules depends on them. What stands
-- on the map has its y as its layer, so that whatever is further down covers what is
-- behind it. The y of a unit is where its feet are, and of a building its middle.

local RUINS, RINGS, OVER_MAP = -30, -20, Map.HEIGHT + 100

local looks = {}         -- entities of each thing, by id
local poses = {}         -- how each unit moves its legs and arms, by id

-- Ticks for each picture of an action. `hit` is when a blow or shot lands. Somebody who
-- fell lies there for the last one.
local ACTIONS = {
  settler_chop = { 9, 14, 5, 4, 16, 10, hit = 32 }, settler_mine = { 9, 14, 5, 4, 18, 12, hit = 32 },
  settler_build = { 8, 10, 4, 12, hit = 22 }, settler_forage = { 14, 12, 12, 16 }, settler_farm = { 12, 8, 14, 12, 10 },
  musketeer_fire = { 14, 30, 10, 18, 40, 40, hit = 44 }, pikeman_stab = { 14, 14, 5, 10, 18, hit = 31 },
  ranger_fire = { 14, 34, 10, 18, 44, 44, hit = 48 },
  cavalry_strike = { 12, 14, 5, 10, 14, hit = 29 }, gun_fire = { 26, 34, 8, 22, 50, hit = 60 },
}
local FALL = { 6, 8, 8, 7, 180 }
local ATTACK = { settler = "chop", musketeer = "fire", ranger = "fire", pikeman = "stab", cavalry = "strike", gun = "fire" }
local WORK = { wood = "chop", gold = "mine", food = "forage" }
local STANDING = 8       -- the picture after the 8 steps of a walk
-- Steps for each pixel of the way, so that feet do not slide.
local STEPS = { settler = 8 / 11.2, musketeer = 8 / 11.2, pikeman = 8 / 11.2, ranger = 8 / 11.2, gun = 8 / 11.2, cavalry = 8 / 30 }

-- For each action and each of 8 directions the name of its sprite. And for each tick of an
-- action its picture.
local sprites, pictures = {}, {}
local function add_action(name, times)
  sprites[name], pictures[name] = {}, {}
  for way = 0, 7 do sprites[name][way] = name .. "_" .. way end
  for i, long in ipairs(times or {}) do
    for _ = 1, long do table.insert(pictures[name], i - 1) end
  end
end
for name, times in pairs(ACTIONS) do add_action(name, times) end
for _, kind in ipairs(UNIT_ORDER) do
  add_action(kind .. "_walk")
  add_action(kind .. "_fall", FALL)
end

-- Is a place on the screen, or close to it? What comes and goes by itself is only made there.
local function in_view(x, y)
  local w, h = screen.w / camera.zoom, screen.h / camera.zoom
  return x > camera.x - 60 and x < camera.x + w + 60 and y > camera.y - 60 and y < camera.y + h + 60
end

-- ---- Units

local function turn_to(unit, dx, dy)
  poses[unit.id].way = floor(math.atan(dy, dx) / (pi / 4) + 0.5) % 8
end

local function add_unit_look(unit)
  -- Turned to the other colony at first.
  poses[unit.id] = { way = unit.x < Map.WIDTH / 2 and 0 or 4, steps = 0, moved = -100, turn_at = 0 }
  local name = unit.kind .. "_walk"
  looks[unit.id] = {
    body = P.put(sprites[name][0], unit.x, unit.y, { name = "e" .. unit.id, frame = STANDING, color = TEAM_COLORS[unit.team] }),
  }
end

-- After a unit moved by dx, dy.
local function show_unit(unit, dx, dy)
  local distance = sqrt(dx * dx + dy * dy)
  if distance <= 0.15 then return end
  local pose = poses[unit.id]
  pose.steps, pose.moved = (pose.steps + distance * STEPS[unit.kind]) % 8, state.tick
  if state.tick >= pose.turn_at then
    local way = pose.way
    turn_to(unit, dx, dy)
    if pose.way ~= way then pose.turn_at = state.tick + 8 end -- in a crowd it would turn all the time
  end
end

-- Which action a unit does, and the picture of it. `busy` is what a settler works on now.
local function pose_of(unit, busy)
  local pose = poses[unit.id]
  local moving = state.tick - pose.moved < 3
  if pose.struck then
    local name = unit.kind .. "_" .. ATTACK[unit.kind]
    local hit, since = ACTIONS[name].hit, state.tick - pose.struck
    if since < 12 or not moving then
      -- It aims or swings again in time for the next blow.
      if unit.reload > 0 and unit.reload < hit and unit.foe then return name, pictures[name][hit - unit.reload + 1] end
      local frame = pictures[name][hit + since + 1]
      if frame then return name, frame end
      if since > 200 then pose.struck = nil end
    end
  end
  if moving then return unit.kind .. "_walk", floor(pose.steps) end
  if busy then
    local time = state.tick + unit.id * 7
    if time % 60 == 0 or not pose.busy then turn_to(unit, busy.x - unit.x, busy.y - unit.y) end
    pose.busy = true
    local name = "settler_" .. (busy.node and WORK[busy.kind] or busy.done and unit.order ~= "repair" and "farm" or "build")
    return name, pictures[name][time % #pictures[name] + 1]
  end
  pose.busy = nil
  return unit.kind .. "_walk", STANDING
end

local function place_sign(unit, sign)
  sign.x, sign.y = unit.x - sign.w / 2, unit.y - (unit.covered and 30 or 14)
end

local function animate(unit, busy)
  local name, frame = pose_of(unit, busy)
  local look, x, y = looks[unit.id], unit.x, unit.y
  local body, sprite = look.body, sprites[name][poses[unit.id].way]
  local pose = poses[unit.id]
  if sprite ~= pose.sprite then
    body.frame = 0 -- the old one may be too high for the new sprite
    body.sprite, body.w, body.h = sprite, art[sprite].w, art[sprite].h
    pose.sprite, pose.frame, pose.x = sprite, 0, nil
  end
  if frame ~= pose.frame then body.frame, pose.frame = frame, frame end
  if x == pose.x and y == pose.y then return end
  pose.x, pose.y = x, y
  body.x, body.y, body.layer = x - art[sprite].x, y - art[sprite].y, floor(y)
  if look.bar then look.bar.x, look.bar.y = x - 6, y - (unit.kind == "cavalry" and 28 or 22) end
  if look.ring then look.ring.x, look.ring.y = x - art.ring.x, y - art.ring.y end
  if look.sign then place_sign(unit, look.sign) end
end

-- The part of each building that hides who is behind it: left, top and right, from its middle.
-- Of a farm it is the mill.
local HIDES = {
  town = { -36, -42, 36 }, house = { -19, -24, 19 }, barracks = { -20, -34, 24 }, farm = { -35, -30, -13 },
  foundry = { -22, -20, 21 }, blockhouse = { -15, -34, 17 },
}
local function is_hidden(unit)
  local x, y = unit.x, unit.y - 8 -- the middle of the body
  for _, building in ipairs(state.buildings) do
    local part = HIDES[building.kind]
    if unit.y < building.y and x > building.x + part[1] and x < building.x + part[3] and y > building.y + part[2] then return true end
  end
  return false
end

-- A small shield above whoever takes cover, or a small picture of whoever is hidden by a
-- building, in front of it.
local function show_sign(unit)
  local look = looks[unit.id]
  local sprite = unit.covered and "cover" or is_hidden(unit) and "icon_" .. unit.kind or nil
  if look.sign_is == sprite then return end
  if look.sign then remove(look.sign) end
  look.sign, look.sign_is = nil, sprite
  if not sprite then return end
  look.sign = create("j" .. unit.id, {
    x = 0, y = 0, w = unit.covered and 7 or 10, h = unit.covered and 7 or 12,
    sprite = sprite, layer = OVER_MAP, color = TEAM_COLORS[unit.team],
  })
  place_sign(unit, look.sign)
end

-- ---- Bars

-- A bar on a thing, `share` full. "work" is the lower one of a building.
-- Health is green, yellow or red, and work is blue.
local WORK_COLOR = "#7cc8ff"
local function show_bar(thing, slot, share, color)
  local look = looks[thing.id]
  local width = thing.columns and thing.columns * CELL - 4 or 12
  if not look[slot] then
    look[slot] = create("f" .. slot .. thing.id, {
      x = thing.x - width / 2,
      y = thing.y + (thing.columns and thing.rows * CELL / 2 + (slot == "work" and 4 or 0) or thing.kind == "cavalry" and -28 or -22),
      w = width, h = thing.columns and 2.5 or 1.5, layer = OVER_MAP,
    })
  end
  look[slot].w, look[slot].color = max(0, width * share), color or WORK_COLOR
end

local function hide_bar(thing, slot)
  local look = looks[thing.id]
  if look[slot] then remove(look[slot]); look[slot] = nil end
end

local function show_health(thing, full)
  local share = thing.health / full
  show_bar(thing, "bar", share, share > 0.5 and "#8be04e" or share > 0.25 and "#f2c230" or "#ff5a3c")
end

-- ---- What goes away by itself

-- No more than this many at once, however much burns: a game may have 1,000 entities.
local MOST_SHOTS = 120

-- A picture for some ticks. Its frames, if it has more than one, fill its time.
local function show_for(ticks, frames, sprite, x, y, more)
  if #state.shots >= MOST_SHOTS then return end
  local id = state.last_shot + 1
  state.last_shot, more.name = id, "g" .. id
  P.put(sprite, x, y, more)
  state.shots[#state.shots + 1] = { id = id, start = state.tick, stop = state.tick + ticks, frames = frames, first = more.frame or 0 }
end

-- `to` is what the shot flies to. `from` is a unit or a building.
local function show_shot(from, to)
  local x, y, layer
  if from.columns then
    local gun = art[from.kind].gun or { { 0, -34 } }
    x, y, layer = from.x + gun[1][1], from.y + gun[1][2], OVER_MAP
  else
    local way, big = poses[from.id].way, from.kind == "gun"
    local cx, cy = cos(way * pi / 4), sin(way * pi / 4)
    local reach = big and 17 or 12
    x, y, layer = from.x + cx * reach, from.y - 10 + cy * (big and 13 or 9), floor(from.y) + (cy < -0.1 and -1 or 1)
    show_for(6, 2, "flash", x + cx * 5, y + cy * 4, { layer = layer, frame = way * 2, scale = big and 1.8 or 1 })
    if big then
      for i = 1, 3 do show_for(70 + i * 12, 9, "gunsmoke", x + cx * i * 4, y + cy * i * 3, { layer = layer, vx = cx * 0.12 + 0.04, vy = cy * 0.09 - 0.05, scale = 1.2 + i * 0.25 }) end
      show_for(12, 1, "ball", x, y, { layer = OVER_MAP, vx = (to.x - x) / 12, vy = (to.y - 8 - y) / 12, scale = 1.7 })
      return
    end
  end
  show_for(60, 9, "gunsmoke", x, y, { layer = layer, vx = 0.05, vy = -0.05 })
  local ticks = 6
  show_for(ticks, 1, "ball", x, y, { layer = OVER_MAP, vx = (to.x - x) / ticks, vy = (to.y - 8 - y) / ticks })
end

local function clear_old_shots(all)
  local kept = {}
  for _, shot in ipairs(state.shots) do
    if all or state.tick >= shot.stop then
      remove(entities["g" .. shot.id])
    else
      kept[#kept + 1] = shot
      if shot.frames > 1 then
        local frame = shot.first + (state.tick - shot.start) * shot.frames // (shot.stop - shot.start)
        local entity = entities["g" .. shot.id]
        if entity.frame ~= frame then entity.frame = frame end
      end
    end
  end
  state.shots = kept
end

-- What stays for longer: those who fell, and ruins.
-- Only the newest of the fallen
-- stay, so that they do not hide a fight.
local MOST_FALLEN, FALLEN_TIME, RUIN_TIME = 10, 209, 60 * Rules.SECOND

local function leave(sprite, thing, more)
  local id = state.last_shot + 1
  state.last_shot, more.name, more.color = id, "r" .. id, TEAM_COLORS[thing.team]
  P.put(sprite, thing.x, thing.y, more)
  state.remains[#state.remains + 1] = { id = id, start = state.tick, x = thing.x, y = thing.y, fell = not thing.columns }
  local fallen, oldest = 0, nil
  for i, one in ipairs(state.remains) do
    if one.fell then fallen, oldest = fallen + 1, oldest or i end
  end
  if fallen > MOST_FALLEN then remove(entities["r" .. table.remove(state.remains, oldest).id]) end
end

local function leave_body(unit)
  leave(sprites[unit.kind .. "_fall"][poses[unit.id].way], unit, {})
end

-- The picture of a building. The town center of a Province has one of its own.
local function sprite_of(building)
  return building.kind == "town" and state.sides[building.team].province and "province" or building.kind
end

local function leave_ruin(building)
  local foot = art[building.kind].foot
  for i = 1, ceil(building.columns * 2.5) do
    local along, down = i * 0.618 % 1, i * 0.382 % 1
    show_for(60 + i * 4, 12, "blacksmoke", building.x + foot[1] + (foot[3] - foot[1]) * along, building.y + foot[2] + (foot[4] - foot[2]) * down - 4,
      { scale = 1.6, vy = -0.1, layer = floor(building.y) + 3 + i % 3 })
  end
  leave(sprite_of(building), building, { frame = art[sprite_of(building)].frames - 1, layer = RUINS })
end

local function update_remains()
  local kept = {}
  for _, one in ipairs(state.remains) do
    local age, name = state.tick - one.start, "r" .. one.id
    if age >= (one.fell and FALLEN_TIME or RUIN_TIME) then
      remove(entities[name])
    else
      kept[#kept + 1] = one
      if one.fell and age < 30 then
        local frame = age < 6 and 0 or age < 14 and 1 or age < 22 and 2 or age < 29 and 3 or 4
        if entities[name].frame ~= frame then
          entities[name].frame = frame
          if frame == 4 then entities[name].layer = floor(one.y) - 6 end -- others step over it
        end
      end
    end
  end
  state.remains = kept
end

-- Takes ruins away where a new building goes up.
local function clear_ruins(building)
  for _, one in ipairs(state.remains) do
    if not one.fell and math.abs(one.x - building.x) < 80 and math.abs(one.y - building.y) < 50 then one.start = -RUIN_TIME end
  end
end

-- ---- Buildings

local STARTED, HALF, DONE, DAMAGED = 0, 1, 2, 3

local function add_building_look(building)
  looks[building.id] = {
    body = P.put(building.kind, building.x, building.y, { name = "c" .. building.id, color = TEAM_COLORS[building.team] }),
  }
  clear_ruins(building)
end

-- Its stage, flags, sails, smoke and fires.
local function show_building(building)
  local look, rule, a, tick = looks[building.id], BUILDINGS[building.kind], art[sprite_of(building)], state.tick
  local x, y, layer = building.x, building.y, floor(building.y)
  local share = building.health / rule.health
  local stage = building.done and (share < 0.5 and DAMAGED or DONE) or building.work > rule.time / 2 and HALF or STARTED
  local frame = stage - (building.kind == "town" and DONE or STARTED) -- a town center is never built
  if building.kind == "town" and look.body.sprite ~= sprite_of(building) then
    look.body.sprite, look.body.w, look.body.h, look.body.x, look.body.y = sprite_of(building), a.w, a.h, x - a.x, y - a.y
  end
  if look.body.frame ~= frame then look.body.frame = frame end
  if not building.done then return end
  if not look.flag1 and not look.sails then
    for i, place in ipairs(a.flag or {}) do
      look["flag" .. i] = P.put("flag", x + place[1], y + place[2], { name = "h" .. building.id .. "_" .. i, color = TEAM_COLORS[building.team] })
    end
    if a.sails then look.sails = P.put("sails", x + a.sails[1][1], y + a.sails[1][2], { name = "h" .. building.id, layer = layer + 1 }) end
  end
  if tick % 7 == 0 then
    for i = 1, #(a.flag or {}) do look["flag" .. i].frame = (tick // 7 + i * 3 + building.id) % 8 end
  end
  if look.sails and tick % 9 == 0 then look.sails.frame = tick // 9 % 10 end
  -- One fire a little above half its health, and more later.
  for i, limit in ipairs({ 0.55, 0.4, 0.2 }) do
    local slot, place = "fire" .. i, a.fire[i]
    if share < limit and not look[slot] then
      look[slot] = P.put("fire", x + place[1], y + place[2] + 2, { name = "i" .. building.id .. "_" .. i, layer = layer + 2, scale = 0.8 + 0.2 * (i % 2) })
    elseif look[slot] and share >= limit then
      remove(look[slot])
      look[slot] = nil
    elseif look[slot] and tick % 5 == 0 then
      look[slot].frame = (tick // 5 + i * 3) % 8
    end
  end
  if not in_view(x, y) then return end
  if stage == DONE and (tick + building.id * 9) % 48 == 0 then
    for _, place in ipairs(a.smoke or {}) do
      show_for(180, 12, "smoke", x + place[1], y + place[2] - 4, { vx = 0.06, vy = -0.13, layer = layer + 60 })
    end
  elseif stage == DAMAGED and (tick + building.id * 7) % 24 == 0 then
    local place = a.fire[(tick // 24) % 3 + 1]
    show_for(160, 12, "blacksmoke", x + place[1], y + place[2] - 10, { vx = 0.09, vy = -0.17, scale = 1.2, layer = layer + 60 })
  end
end

local function forget_look(id)
  for slot, entity in pairs(looks[id] or {}) do if slot ~= "sign_is" then remove(entity) end end
  looks[id], poses[id] = nil, nil
end

-- For a new match.
local function clear_all()
  for id in pairs(looks) do forget_look(id) end
  if state.shots then clear_old_shots(true) end
  for _, one in ipairs(state.remains or {}) do remove(entities["r" .. one.id]) end
  state.last_shot, state.shots, state.remains = 0, {}, {}
end

return {
  RINGS = RINGS, OVER_MAP = OVER_MAP, looks = looks, poses = poses, turn_to = turn_to,
  add_unit_look = add_unit_look, show_unit = show_unit, animate = animate, show_sign = show_sign,
  show_bar = show_bar, hide_bar = hide_bar, show_health = show_health, show_shot = show_shot,
  clear_old_shots = clear_old_shots, leave_body = leave_body, leave_ruin = leave_ruin,
  update_remains = update_remains, add_building_look = add_building_look, show_building = show_building,
  forget_look = forget_look, clear_all = clear_all,
}
