local COLS, ROWS, LAST_STEP = 40, 20, 200
local KINDS = {
  c = { health = 1, every = 2, bite = 1, worth = 1, color = "#80ed99" },
  b = { health = 1, every = 1, bite = 1, worth = 2, color = "#c77dff" },
  g = { health = 4, every = 3, bite = 2, worth = 3, color = "#ff4d4d" },
}
local ORDER = "ccbcgbcb"

-- Every thing in the field is a table with id, col, row and more, kept in one
-- of these lists of state.game, the oldest first. Its entity is called by its id.
local LISTS = { "monsters", "shots", "gems", "magnets" }

local function name_of(thing) return "thing" .. thing.id end

local function place(entity, thing)
  entity.x, entity.y = 8 * thing.col + 1, 20 + 8 * thing.row + 1
end

local function add(list, color, thing)
  state.made = state.made + 1
  thing.id = state.made
  place(create(name_of(thing), { x = 0, y = 0, w = 6, h = 6, color = color }), thing)
  list[#list + 1] = thing
end

local function discard(thing)
  remove(entities[name_of(thing)])
end

-- Keeps the things for which `stays` returns true, and discards the others
local function filter(list, stays)
  local kept = {}
  for _, thing in ipairs(list) do
    if stays(thing) then kept[#kept + 1] = thing else discard(thing) end
  end
  return kept
end

local function distance(a, b)
  return math.max(math.abs(a.col - b.col), math.abs(a.row - b.row))
end

local function same(a, b) return a.col == b.col and a.row == b.row end

local function sign(v) return v > 0 and 1 or v < 0 and -1 or 0 end

local function move_towards(thing, target)
  thing.col = thing.col + sign(target.col - thing.col)
  thing.row = thing.row + sign(target.row - thing.row)
end

local function add_monster(kind, col, row)
  add(state.game.monsters, KINDS[kind].color, { kind = kind, col = col, row = row, health = KINDS[kind].health })
end

local function damage(monster, amount)
  local game = state.game
  monster.health = monster.health - amount
  if monster.health > 0 then return end
  for i, m in ipairs(game.monsters) do
    if m.id == monster.id then
      table.remove(game.monsters, i)
      break
    end
  end
  discard(monster)
  state.destroyed = state.destroyed + 1
  local col, row = monster.col, monster.row
  if state.destroyed % 12 == 0 then
    add(game.magnets, "#ff9f1c", { col = col, row = row })
  else
    add(game.gems, "#4cc9f0", { col = col, row = row, worth = KINDS[monster.kind].worth, step = state.steps, flying = false })
  end
  if monster.kind == "g" then
    if col > 0 then add_monster("c", col - 1, row) end
    if col < COLS - 1 then add_monster("c", col + 1, row) end
  end
end

-- The monsters within a distance, the nearest first, and the oldest first among equals
local function by_distance(from, limit)
  local near = {}
  for _, m in ipairs(state.game.monsters) do
    if distance(m, from) <= limit then near[#near + 1] = m end
  end
  table.sort(near, function(a, b)
    local da, db = distance(a, from), distance(b, from)
    if da ~= db then return da < db end
    return a.id < b.id
  end)
  return near
end

local function level_up()
  local game = state.game
  state.level = state.level + 1
  local upgrade = (state.level - 2) % 5
  if upgrade == 0 then game.pace = game.pace - 1
  elseif upgrade == 1 then game.barrels = game.barrels + 1
  elseif upgrade == 2 then game.reach = game.reach + 1
  elseif upgrade == 3 then state.health = state.health + 2
  else state.bombs = state.bombs + 1 end
end

-- Returns whether the gem is still there
local function move_gem(gem)
  local game = state.game
  if distance(gem, game.player) <= game.reach then gem.flying = true end
  if not gem.flying then return state.steps < gem.step + 30 end
  for _ = 1, 2 do move_towards(gem, game.player) end
  if not same(gem, game.player) then return true end
  state.points = state.points + gem.worth
  local price = 3 + 2 * state.level
  if state.points >= price then
    state.points = state.points - price
    level_up()
  end
  return false
end

local function monster_with(id)
  for _, m in ipairs(state.game.monsters) do
    if m.id == id then return m end
  end
  return nil
end

-- Returns whether the shot is still there
local function move_shot(shot)
  for _ = 1, 3 do
    local target = monster_with(shot.target)
    if not target then target = by_distance(shot, COLS)[1] end
    if not target then return false end
    shot.target = target.id
    move_towards(shot, target)
    for _, m in ipairs(state.game.monsters) do
      if same(m, shot) then
        damage(m, 1)
        return false
      end
    end
  end
  shot.age = shot.age + 1
  return shot.age < 4
end

local function taken(monster, col, row)
  for _, m in ipairs(state.game.monsters) do
    if m.id ~= monster.id and m.col == col and m.row == row then return true end
  end
  return false
end

local function walk(m)
  local player = state.game.player
  local dc, dr = sign(player.col - m.col), sign(player.row - m.row)
  for _, way in ipairs({ { dc, dr }, { dc, 0 }, { 0, dr } }) do
    local col, row = m.col + way[1], m.row + way[2]
    if m.kind == "b" or not taken(m, col, row) then
      m.col, m.row = col, row
      return
    end
  end
end

local function arrive()
  local game = state.game
  game.arrived = game.arrived + 1
  local n = game.arrived
  local k = (n - 1) % #ORDER + 1
  local kind = ORDER:sub(k, k)
  local col, row = (n * 13 + 5) % COLS, (n * 7 + 3) % ROWS
  if n % 4 == 1 then add_monster(kind, col, 0)
  elseif n % 4 == 2 then add_monster(kind, COLS - 1, row)
  elseif n % 4 == 3 then add_monster(kind, col, ROWS - 1)
  else add_monster(kind, 0, row) end
end

local function held(name) return input.down(name) and 1 or 0 end

local function step()
  local game = state.game
  local player = game.player
  state.steps = state.steps + 1
  local n = state.steps

  -- 1. Player
  player.col = math.max(0, math.min(COLS - 1, player.col + held("right") - held("left")))
  player.row = math.max(0, math.min(ROWS - 1, player.row + held("down") - held("up")))

  -- 2. Bomb
  local a = input.down("a")
  if a and not game.a_was_held and state.bombs > 0 then
    state.bombs = state.bombs - 1
    local near = {}
    for _, m in ipairs(game.monsters) do
      if distance(m, player) <= 4 then near[#near + 1] = m end
    end
    for _, m in ipairs(near) do damage(m, 3) end
  end
  game.a_was_held = a

  -- 3. Magnets
  local before = #game.magnets
  game.magnets = filter(game.magnets, function(m) return not same(m, player) end)
  if #game.magnets < before then
    for _, gem in ipairs(game.gems) do gem.flying = true end
  end

  -- 4. Gems, 5. Shots fly
  game.gems = filter(game.gems, move_gem)
  game.shots = filter(game.shots, move_shot)

  -- 6. Shooting
  if n - game.last_shot >= game.pace then
    for i, target in ipairs(by_distance(player, 12)) do
      if i > game.barrels then break end
      add(game.shots, "#ffff66", { col = player.col, row = player.row, target = target.id, age = 0 })
      game.last_shot = n
    end
  end

  -- 7. Monsters walk
  for _, m in ipairs(game.monsters) do
    if n % KINDS[m.kind].every == 0 and not same(m, player) then walk(m) end
  end

  -- 8. Bites
  if n - game.last_bite > 5 then
    local bites = 0
    for _, m in ipairs(game.monsters) do
      if same(m, player) then bites = bites + KINDS[m.kind].bite end
    end
    if bites > 0 then
      state.health = math.max(0, state.health - bites)
      game.last_bite = n
      game.monsters = filter(game.monsters, function(m) return m.kind ~= "b" or not same(m, player) end)
    end
  end

  -- 9. New monsters
  if n % 4 == 0 then
    for _ = 1, (n + 39) // 40 do arrive() end
  end

  -- 10. End
  if state.health == 0 then state.over = true
  elseif n == LAST_STEP then state.won = true end
end

local function new_game()
  if state.game then
    for _, list in ipairs(LISTS) do
      for _, thing in ipairs(state.game[list]) do discard(thing) end
    end
  end
  state.steps, state.health, state.level, state.points = 0, 6, 1, 0
  state.bombs, state.destroyed = 1, 0
  state.over, state.won = false, false
  state.game = {
    ticks = 0, player = { col = 20, row = 10 }, monsters = {}, shots = {}, gems = {}, magnets = {},
    pace = 5, barrels = 1, reach = 2, last_shot = -100, last_bite = -100, a_was_held = false, arrived = 0,
  }
end

local function join(list, describe)
  local texts = {}
  for i, thing in ipairs(list) do texts[i] = describe(thing) end
  return table.concat(texts, " ")
end

local function publish()
  local game = state.game
  local function square(t) return t.col .. "," .. t.row end
  state.player = { game.player.col, game.player.row }
  state.monsters = join(game.monsters, function(m) return m.kind .. "," .. square(m) .. "," .. m.health end)
  state.shots = join(game.shots, square)
  state.magnets = join(game.magnets, square)
  state.gems = join(game.gems, function(g) return square(g) .. "," .. g.worth end)

  for _, list in ipairs(LISTS) do
    for _, thing in ipairs(game[list]) do place(entities[name_of(thing)], thing) end
  end
  place(entities.player, game.player)
  entities.health.text = "HEALTH " .. state.health
  entities.level.text = "LEVEL " .. state.level
  entities.bombs.text = "BOMBS " .. state.bombs
end

state.made = 0 -- numbers all things, through all games
new_game()
publish()

function update()
  if state.over or state.won then
    if input.pressed("b") then new_game() end
  else
    state.game.ticks = state.game.ticks + 1
    if state.game.ticks % 6 == 0 then step() end
  end
  publish()
end
