local WIDTH, HEIGHT, TOP = 320, 160, 20
local DIRS = { [0] = { 0, -1 }, { 1, -1 }, { 1, 0 }, { 1, 1 }, { 0, 1 }, { -1, 1 }, { -1, 0 }, { -1, -1 } }
local ROCKS = {
  B = { size = 28, color = "#8d99ae", points = 20 },
  M = { size = 18, color = "#c9ada7", points = 50 },
  S = { size = 10, color = "#f2e9e4", points = 100 },
  I = { size = 18, color = "#b5651d", points = 150 },
}
local SHIP, SHOT, VISITOR, CAPSULE = 12, 6, 14, 10
local WAVES = {
  { { "B", 40, 30, 2, 1 }, { "B", 280, 130, -1, -2 } },
  { { "B", 30, 120, 2, -1 }, { "B", 290, 40, -2, 1 }, { "B", 160, 10, 1, 2 }, { "I", 60, 20, 1, 1 } },
  { { "B", 20, 20, 2, 2 }, { "B", 300, 20, -2, 1 }, { "B", 20, 140, 1, -2 }, { "B", 300, 140, -2, -2 }, { "I", 160, 5, 0, 2 }, { "I", 10, 80, 2, 0 } },
}

-- The working data. Everything that must be reported is copied to `state` in show().
local g

local function sign(n)
  return n > 0 and 1 or n < 0 and -1 or 0
end

local function limit(n, most)
  return math.max(-most, math.min(most, n))
end

-- The shorter way between two places on a line whose ends are joined
local function distance(a, b, size)
  local d = math.abs(a - b)
  return math.min(d, size - d)
end

local function touch(a, size_a, b, size_b)
  local reach = (size_a + size_b) / 2
  return distance(a.x, b.x, WIDTH) < reach and distance(a.y, b.y, HEIGHT) < reach
end

local function move(thing)
  thing.x = (thing.x + thing.sx) % WIDTH
  thing.y = (thing.y + thing.sy) % HEIGHT
end

-- The things for which keep(thing) is true, in the same order
local function filter(list, keep)
  local left = {}
  for _, thing in ipairs(list) do
    if keep(thing) then left[#left + 1] = thing end
  end
  return left
end

local function next_wave()
  state.wave = state.wave + 1
  g.rocks = {}
  for i, r in ipairs(WAVES[state.wave]) do
    g.rocks[i] = { kind = r[1], x = r[2], y = r[3], sx = r[4], sy = r[5], strength = 3, born = 0 }
  end
end

local function new_ship()
  return { x = 160, y = 80, sx = 0, sy = 0, dir = 0 }
end

local function new_game()
  g = {
    ticks = 0, ship = new_ship(), turned = false, b_held = true, fired_at = -10, jump_number = 5,
    rocks = {}, shots = {}, bullets = {}, capsules = {}, capsule_count = 0, visitor = nil, visitor_count = 0, quiet = 0,
  }
  state.steps, state.score, state.lives, state.jumps, state.wave, state.destroyed = 0, 0, 3, 3, 0, 0
  state.safe, state.triple, state.pause = 20, 0, 0
  state.shield, state.over, state.won = false, false, false
  next_wave()
end

local function add_points(points)
  local before = state.score // 2000
  state.score = state.score + points
  state.lives = state.lives + state.score // 2000 - before
end

local function move_ship()
  local ship = g.ship
  local turn = (input.down("right") and 1 or 0) - (input.down("left") and 1 or 0)
  g.turned = turn ~= 0 and not g.turned
  if g.turned then ship.dir = (ship.dir + turn) % 8 end

  if input.down("up") then
    ship.sx = limit(ship.sx + DIRS[ship.dir][1], 5)
    ship.sy = limit(ship.sy + DIRS[ship.dir][2], 5)
  elseif state.steps % 4 == 0 then
    ship.sx = ship.sx - sign(ship.sx)
    ship.sy = ship.sy - sign(ship.sy)
  end

  local jump = input.down("b") and not g.b_held and state.jumps > 0
  g.b_held = input.down("b")
  if jump then
    state.jumps = state.jumps - 1
    g.jump_number = (g.jump_number * 13 + 7) % 64
    ship.x, ship.y = g.jump_number * 5, g.jump_number * 37 % 160
    ship.sx, ship.sy = 0, 0
    state.safe = math.max(state.safe, 8)
  else
    move(ship)
  end
end

-- Moves shots or bullets, and drops those that have made all their moves
local function fly(list, moves)
  return filter(list, function(shot)
    if shot.moves == moves then return false end
    shot.moves = shot.moves + 1
    move(shot)
    return true
  end)
end

local function aim(dx, dy)
  if dx == 0 and dy == 0 then return 0, 1 end
  if math.abs(dx) > 2 * math.abs(dy) then return sign(dx), 0 end
  if math.abs(dy) > 2 * math.abs(dx) then return 0, sign(dy) end
  return sign(dx), sign(dy)
end

local function update_visitor(paused)
  local v = g.visitor
  if not v then
    if not paused then g.quiet = g.quiet + 1 end
    if g.quiet == 90 then
      g.quiet = 0
      g.visitor_count = g.visitor_count + 1
      if g.visitor_count % 2 == 1 then
        g.visitor = { x = 0, y = 30, sx = 4, moves = 0 }
      else
        g.visitor = { x = 319, y = 100, sx = -4, moves = 0 }
      end
    end
    return
  end
  v.x = v.x + v.sx
  if v.x < 0 or v.x >= WIDTH then
    g.visitor = nil
    return
  end
  v.moves = v.moves + 1
  local part = (v.moves - 1) // 10 % 4
  if part == 1 then v.y = v.y + 3 end
  if part == 3 then v.y = v.y - 3 end
  if v.moves % 12 == 0 then
    local sx, sy = aim(g.ship.x - v.x, g.ship.y - v.y)
    g.bullets[#g.bullets + 1] = { x = v.x, y = v.y, sx = 5 * sx, sy = 5 * sy, moves = 0 }
  end
end

local function fire()
  local ship = g.ship
  for _, turn in ipairs(state.triple > 0 and { 0, -1, 1 } or { 0 }) do
    local dir = DIRS[(ship.dir + turn) % 8]
    g.shots[#g.shots + 1] = {
      x = (ship.x + 8 * dir[1]) % WIDTH, y = (ship.y + 8 * dir[2]) % HEIGHT,
      sx = ship.sx + 8 * dir[1], sy = ship.sy + 8 * dir[2], moves = 0,
    }
  end
  g.fired_at = state.steps
end

local function reward(rock)
  add_points(ROCKS[rock.kind].points)
  state.destroyed = state.destroyed + 1
  if state.destroyed % 4 ~= 0 then return end
  if #g.capsules == 2 then table.remove(g.capsules, 1) end
  local kind = g.capsule_count % 2 == 0 and "S" or "T"
  g.capsules[#g.capsules + 1] = { kind = kind, x = rock.x, y = rock.y, born = state.steps }
  g.capsule_count = g.capsule_count + 1
end

local function add_piece(kind, rock, sx, sy)
  g.rocks[#g.rocks + 1] = { kind = kind, x = rock.x, y = rock.y, sx = sx, sy = sy, strength = 0, born = state.steps }
end

-- Rocks that appeared in this step are not there yet for shots and bullets
local function hits_rock(shot, by_ship)
  for i, rock in ipairs(g.rocks) do
    if rock.born < state.steps and touch(shot, SHOT, rock, ROCKS[rock.kind].size) then
      if rock.kind == "I" then
        rock.strength = rock.strength - 1
        if rock.strength > 0 then
          rock.sx = limit(rock.sx + sign(shot.sx), 3)
          rock.sy = limit(rock.sy + sign(shot.sy), 3)
          return true
        end
      end
      table.remove(g.rocks, i)
      local sx, sy = rock.sx, rock.sy
      if rock.kind == "B" then
        add_piece("M", rock, -sy, sx)
        add_piece("M", rock, sy, -sx)
      elseif rock.kind == "M" then
        add_piece("S", rock, sx + sy, sy - sx)
        add_piece("S", rock, sx - sy, sy + sx)
      end
      if by_ship then reward(rock) end
      return true
    end
  end
  return false
end

local function shot_hits(shot)
  if hits_rock(shot, true) then return true end
  if not g.visitor or not touch(shot, SHOT, g.visitor, VISITOR) then return false end
  g.visitor = nil
  add_points(200)
  return true
end

local function take_capsules()
  g.capsules = filter(g.capsules, function(capsule)
    if not touch(capsule, CAPSULE, g.ship, SHIP) then return true end
    if capsule.kind == "T" then
      state.triple = 60
    elseif state.shield then
      add_points(100)
    else
      state.shield = true
    end
    return false
  end)
end

local function is_touched()
  for _, rock in ipairs(g.rocks) do
    if touch(rock, ROCKS[rock.kind].size, g.ship, SHIP) then return true end
  end
  for _, bullet in ipairs(g.bullets) do
    if touch(bullet, SHOT, g.ship, SHIP) then return true end
  end
  return g.visitor ~= nil and touch(g.visitor, VISITOR, g.ship, SHIP)
end

local function harm()
  g.bullets = {}
  if state.shield then
    state.shield = false
    state.safe = 15
    return
  end
  state.lives = state.lives - 1
  state.triple = 0
  state.safe = 30
  g.ship = new_ship()
end

local function end_step()
  if state.lives == 0 then
    state.over = true
  elseif #g.rocks == 0 and state.wave == 3 then
    state.won = true
  elseif #g.rocks == 0 and state.pause == 0 then
    state.pause = 20
  elseif state.pause > 0 then
    state.pause = state.pause - 1
    if state.pause == 0 then
      next_wave()
      state.jumps = state.jumps + 1
      state.safe = math.max(state.safe, 20)
    end
  end
end

local function step_game()
  local paused = state.pause > 0
  state.steps = state.steps + 1
  if state.safe > 0 then state.safe = state.safe - 1 end
  if state.triple > 0 then state.triple = state.triple - 1 end
  g.capsules = filter(g.capsules, function(c) return state.steps < c.born + 120 end)

  move_ship()
  g.shots = fly(g.shots, 12)
  g.bullets = fly(g.bullets, 20)
  for _, rock in ipairs(g.rocks) do move(rock) end
  update_visitor(paused)
  if input.down("a") and state.steps - g.fired_at > 2 and #g.shots <= 3 then fire() end
  g.shots = filter(g.shots, function(shot) return not shot_hits(shot) end)
  g.bullets = filter(g.bullets, function(bullet) return not hits_rock(bullet, false) end)
  take_capsules()
  if state.safe == 0 and is_touched() then harm() end
  end_step()
end

-- Everything in space is drawn anew after each step. `layer` decides what is on top.
local squares = {}
local function clear()
  for _, entity in ipairs(squares) do remove(entity) end
  squares = {}
end

local function square(layer, x, y, size, color)
  squares[#squares + 1] = create(layer .. #squares, { x = x - size / 2, y = TOP + y - size / 2, w = size, h = size, color = color })
end

-- Draws a list of things and returns it as a text. look(thing) gives its size, colour and name.
local function show_list(layer, list, look)
  local texts = {}
  for i, thing in ipairs(list) do
    local size, color, name = look(thing)
    square(layer, thing.x, thing.y, size, color)
    texts[i] = (name and name .. ":" or "") .. thing.x .. "," .. thing.y
  end
  return table.concat(texts, " ")
end

local function show()
  clear()
  state.rocks = show_list("a", g.rocks, function(r)
    return ROCKS[r.kind].size, ROCKS[r.kind].color, r.kind == "I" and r.strength or r.kind
  end)
  state.capsules = show_list("b", g.capsules, function(c)
    return CAPSULE, c.kind == "S" and "#4cc9f0" or "#f72585", c.kind
  end)
  state.visitor = show_list("c", { g.visitor }, function() return VISITOR, "#80ed99" end)
  state.shots = show_list("d", g.shots, function() return SHOT, "#ffff66" end)
  state.bullets = show_list("e", g.bullets, function() return SHOT, "#ff4d4d" end)

  local ship = g.ship
  local dir = DIRS[ship.dir]
  state.ship = { ship.x, ship.y, ship.sx, ship.sy, ship.dir }
  square("f", ship.x, ship.y, SHIP, state.shield and "#4895ef" or "#ffffff")
  square("g", ship.x + 4 * dir[1], ship.y + 4 * dir[2], 4, "#ff9f1c")
  entities.text_info.text = "SCORE " .. state.score .. "  LIVES " .. state.lives .. "  JUMPS " .. state.jumps .. "  WAVE " .. state.wave
end

new_game()
show()

function update()
  if state.over or state.won then
    if not input.pressed("b") then return end
    new_game()
  else
    g.ticks = g.ticks + 1
    if g.ticks % 6 ~= 0 then return end
    step_game()
  end
  show()
end
