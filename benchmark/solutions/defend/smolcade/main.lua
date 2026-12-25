local STEP = 15
local PLACES = { { 3, 2 }, { 6, 2 }, { 8, 2 }, { 10, 3 }, { 6, 5 }, { 2, 5 } }
local PATH = {}
for c = 0, 9 do PATH[#PATH + 1] = { c, 1 } end
for r = 2, 4 do PATH[#PATH + 1] = { 9, r } end
for c = 8, 3, -1 do PATH[#PATH + 1] = { c, 4 } end
for _, s in ipairs({ { 3, 5 }, { 3, 6 }, { 4, 6 }, { 5, 6 }, { 6, 6 } }) do PATH[#PATH + 1] = s end

local KINDS = {
  walker = { health = 4, money = 2, layer = "e", size = 12 },
  runner = { health = 2, money = 1, layer = "f", size = 8 },
  giant = { health = 12, money = 5, layer = "d", size = 16 },
}
local ORDER = {
  "walker", "walker", "runner", "walker", "runner", "runner", "giant", "walker",
  "walker", "runner", "giant", "runner", "walker", "runner", "giant", "giant",
}
local COST = { 5, 8 } -- to reach level 1 and level 2
local REFUND = { 2, 6 }
local DAMAGE = { 1, 3 }
local RANGE = { 4, 9 }

local function publish()
  local parts, on_field = {}, {}
  for _, e in ipairs(state.list) do
    parts[#parts + 1] = e.square .. ":" .. e.health
    on_field[e.number] = e
  end
  state.enemies = table.concat(parts, " ")
  for n, name in ipairs(ORDER) do
    local kind = KINDS[name]
    local box = entities[string.format("%s_enemy%02d", kind.layer, n)]
    local e = on_field[n]
    box.visible = e ~= nil
    if e then
      box.x = 30 + 20 * PATH[e.square][1] - kind.size / 2
      box.y = 40 + 20 * PATH[e.square][2] - kind.size / 2
    end
  end
  for p = 1, 6 do
    local box, level = entities["c_tower" .. p], state.towers[p]
    box.visible = level > 0
    box.color = level == 2 and "#ff9f1c" or "#4cc9f0"
  end
  entities.money.text = "Money " .. state.money
  entities.lives.text = "Lives " .. state.lives
end

local function new_game()
  state.timer = 0
  state.steps, state.money, state.lives, state.destroyed = 0, 12, 5, 0
  state.towers = { 0, 0, 0, 0, 0, 0 }
  state.shot = { 0, 0, 0, 0, 0, 0 } -- the step in which each tower last shot, 0 for never
  state.selling, state.over, state.won = false, false, false
  state.list = {} -- the enemies on the path, in the order they came
  publish()
end

local function touch(x, y)
  for p, place in ipairs(PLACES) do
    local left, top = 20 + 20 * place[1], 30 + 20 * place[2]
    if x >= left and x < left + 20 and y >= top and y < top + 20 then
      local level = state.towers[p]
      if state.selling then
        if level > 0 then
          state.money = state.money + REFUND[level]
          state.towers[p] = 0
          state.shot[p] = 0
        end
      elseif level < 2 and state.money >= COST[level + 1] then
        state.money = state.money - COST[level + 1]
        state.towers[p] = level + 1
      end
    end
  end
end

local function move_enemies()
  local left = {}
  for _, e in ipairs(state.list) do
    if e.kind == "runner" then
      e.square = e.square + 2
    elseif e.kind == "walker" or state.steps % 2 == 0 then
      e.square = e.square + 1
    end
    if e.square > #PATH then
      state.lives = math.max(0, state.lives - 1)
    else
      left[#left + 1] = e
    end
  end
  state.list = left
end

local function shoot(p)
  local level = state.towers[p]
  if level == 0 or (state.shot[p] > 0 and state.shot[p] == state.steps - 1) then return end
  local target
  for i, e in ipairs(state.list) do
    local dc, dr = PATH[e.square][1] - PLACES[p][1], PATH[e.square][2] - PLACES[p][2]
    if dc * dc + dr * dr <= RANGE[level] and (not target or e.square > state.list[target].square) then
      target = i
    end
  end
  if not target then return end
  state.shot[p] = state.steps
  local e = state.list[target]
  e.health = e.health - DAMAGE[level]
  if e.health <= 0 then
    state.money = state.money + KINDS[e.kind].money
    state.destroyed = state.destroyed + 1
    table.remove(state.list, target)
  end
end

local function step()
  state.steps = state.steps + 1
  move_enemies()
  local n = (state.steps - 2) // 3
  if state.steps % 3 == 2 and n >= 1 and n <= #ORDER then
    state.list[#state.list + 1] = { number = n, kind = ORDER[n], square = 1, health = KINDS[ORDER[n]].health }
  end
  for p = 1, 6 do shoot(p) end
  if state.lives <= 0 then
    state.over = true
  elseif n >= #ORDER and #state.list == 0 then
    state.won = true
  end
end

state.touching = false
new_game()

function update()
  local x, y = input.pointer()
  local started = x ~= nil and not state.touching
  state.touching = x ~= nil
  if state.over or state.won then
    if input.pressed("a") then new_game() end
    return
  end
  if input.pressed("b") then state.selling = not state.selling end
  if started then touch(x, y) end
  state.timer = state.timer + 1
  if state.timer == STEP then
    state.timer = 0
    step()
  end
  publish()
end
