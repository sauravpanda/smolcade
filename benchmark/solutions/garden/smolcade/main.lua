local COLS, ROWS, BEDS = 8, 6, 48
local TICKS_PER_STEP, DAY = 12, 24
local NAMES = { "radish", "corn", "melon" }
local BUTTONS = { "radish", "corn", "melon", "can", "hand", "well" }
local KINDS = {
  radish = { index = 1, letter = "r", cost = 2, grows = 8, price = 5, falls = 1, rises = 3, color = "#ff5d8f" },
  corn = { index = 2, letter = "c", cost = 4, grows = 16, price = 12, falls = 2, rises = 6, color = "#ffd60a" },
  melon = { index = 3, letter = "m", cost = 8, grows = 28, price = 26, falls = 4, rises = 12, color = "#80ed99" },
}
local PLACES = { { 0, 1 }, { 7, 4 }, { 3, 0 }, { 4, 5 }, { 7, 0 } }
local RENT = { [48] = 20, [96] = 80, [144] = 200 }

for i, name in ipairs(BUTTONS) do
  create("a_button_" .. name, { x = 34 * i - 14, y = 28, w = 30, h = 16 })
  create("t_" .. name, { x = 34 * i - 13, y = 31, w = 28, h = 10, text = name })
end
for i, name in ipairs(NAMES) do
  create("t_price_" .. name, { x = 228, y = 44 + 16 * i, w = 80, h = 12, text = name })
end
for n = 1, BEDS do
  local x, y = 21 + 20 * ((n - 1) % COLS), 51 + 20 * ((n - 1) // COLS)
  create("a_soil_" .. n, { x = x, y = y, w = 18, h = 18 })
  create("b_plant_" .. n, { x = x, y = y, w = 18, h = 18, visible = false })
end

-- state.garden has a table for every bed, by number + 1. `name` is "" for an empty bed.
local function empty_bed()
  return { name = "", water = 0 }
end

local function remove_animal(animal)
  remove(entities["c_animal_" .. animal.number])
end

local function new_game()
  for _, animal in ipairs(state.animal_list or {}) do remove_animal(animal) end
  state.ticks, state.steps, state.money, state.day = 0, 0, 20, 1
  state.tool, state.can, state.filling = "hand", 10, 0
  state.prices = { 5, 12, 26 }
  state.garden, state.animal_list, state.came = {}, {}, 0
  for n = 1, BEDS do state.garden[n] = empty_bed() end
  state.over, state.won = false, false
end

local function growing(bed)
  return KINDS[bed.name] ~= nil and not bed.ripe
end

-- The beds above, right, below and left of bed n (1 to 48)
local function around(n)
  local col, row = (n - 1) % COLS, (n - 1) // COLS
  local list = {}
  if row > 0 then list[#list + 1] = n - COLS end
  if col < COLS - 1 then list[#list + 1] = n + 1 end
  if row < ROWS - 1 then list[#list + 1] = n + COLS end
  if col > 0 then list[#list + 1] = n - 1 end
  return list
end

local function add_weed(n)
  state.garden[n] = { name = "weed", water = 0, age = 0, born = state.steps }
end

local function sell(name)
  local kind = KINDS[name]
  local price = state.prices[kind.index]
  local favourite = (state.day - 1) % 3 + 1 == kind.index
  state.money = state.money + (favourite and 2 * price or price)
  state.prices[kind.index] = math.max(1, price - kind.falls)
end

local function touch_bed(n)
  local bed, kind = state.garden[n], KINDS[state.tool]
  if kind then
    if bed.name == "" and state.money >= kind.cost then
      state.money = state.money - kind.cost
      state.garden[n] = { name = state.tool, water = 0, grown = 0, ripe = false, age = 0, bites = 0 }
    end
  elseif state.tool == "can" then
    if growing(bed) and state.can > 0 then
      bed.water = 9
      state.can = state.can - 1
    end
  elseif bed.name == "weed" then
    state.garden[n] = empty_bed()
  elseif bed.ripe then
    sell(bed.name)
    state.garden[n] = empty_bed()
  end
end

local function touch(x, y)
  for i, name in ipairs(BUTTONS) do
    local left = 20 + 34 * (i - 1)
    if x >= left and x < left + 30 and y >= 28 and y < 44 then
      if name ~= "well" then
        state.tool = name
      elseif state.filling == 0 then
        state.filling = 4
        state.can = 0
      end
      return
    end
  end
  local col, row = (x - 20) // 20, (y - 50) // 20
  if col < 0 or col >= COLS or row < 0 or row >= ROWS then return end
  for i, animal in ipairs(state.animal_list) do
    if animal.col == col and animal.row == row then
      animal.touches = animal.touches - 1
      if animal.touches == 0 then
        remove_animal(animal)
        table.remove(state.animal_list, i)
      end
      return
    end
  end
  touch_bed(math.tointeger(row * COLS + col) + 1)
end

local function grow()
  for n, bed in ipairs(state.garden) do
    if bed.ripe then
      bed.age = bed.age + 1
      if bed.age == 30 then add_weed(n) end
    elseif growing(bed) and bed.water > 0 then
      local thirst = 1
      for _, k in ipairs(around(n)) do
        local other = state.garden[k]
        if other.name == "weed" and other.born < state.steps then thirst = 2 end
      end
      bed.grown = bed.grown + 1
      bed.water = math.max(0, bed.water - thirst)
      if bed.grown == KINDS[bed.name].grows then
        bed.ripe = true
        bed.water = 0
      end
    end
  end
end

local function spread()
  for n = 1, BEDS do
    local bed = state.garden[n]
    if bed.name == "weed" and bed.born < state.steps then
      bed.age = bed.age + 1
      if bed.age % 10 == 0 then
        for _, k in ipairs(around(n)) do
          if state.garden[k].name == "" then
            add_weed(k)
            break
          end
        end
      end
    end
  end
end

local function nearest_ripe(animal)
  local best, least = nil, 1000
  for n, bed in ipairs(state.garden) do
    if bed.ripe then
      local far = math.abs((n - 1) % COLS - animal.col) + math.abs((n - 1) // COLS - animal.row)
      if far < least then best, least = n, far end
    end
  end
  return best
end

-- Returns true if the animal goes away
local function act(animal)
  if state.steps % (animal.boar and 3 or 2) ~= 0 then return false end
  local goal = nearest_ripe(animal)
  if not goal then return false end
  local col, row = (goal - 1) % COLS, (goal - 1) // COLS
  if col == animal.col and row == animal.row then
    local bed = state.garden[goal]
    if animal.boar then
      state.garden[goal] = empty_bed()
      return false
    end
    bed.bites = bed.bites + 1
    if bed.bites < 3 then return false end
    state.garden[goal] = empty_bed()
    return true
  end
  if col ~= animal.col then
    animal.col = animal.col + (col > animal.col and 1 or -1)
  else
    animal.row = animal.row + (row > animal.row and 1 or -1)
  end
  local n = animal.row * COLS + animal.col + 1
  if animal.boar and KINDS[state.garden[n].name] then state.garden[n] = empty_bed() end
  return false
end

local function animals_act()
  local left = {}
  for _, animal in ipairs(state.animal_list) do
    if act(animal) then remove_animal(animal) else left[#left + 1] = animal end
  end
  state.animal_list = left
end

local function animal_comes()
  if state.steps % 10 ~= 0 or #state.animal_list >= 4 then return end
  local place = PLACES[state.came % #PLACES + 1]
  state.came = state.came + 1
  local boar = state.came % 3 == 0
  local size = boar and 12 or 8
  create("c_animal_" .. state.came, { x = 0, y = 0, w = size, h = size, color = boar and "#9d4edd" or "#e0e1dd" })
  state.animal_list[#state.animal_list + 1] = { number = state.came, boar = boar, col = place[1], row = place[2], touches = boar and 2 or 1 }
end

local function evening()
  if state.steps % DAY ~= 0 then return end
  for i, name in ipairs(NAMES) do
    state.prices[i] = math.min(KINDS[name].price, state.prices[i] + KINDS[name].rises)
  end
  local rent = RENT[state.steps] or 0
  if state.money < rent then
    state.over = true
    return
  end
  state.money = state.money - rent
  if state.steps == 6 * DAY then state.won = true end
end

local function step_game()
  state.steps = state.steps + 1
  state.day = (state.steps - 1) // DAY + 1
  if state.filling > 0 then
    state.filling = state.filling - 1
    if state.filling == 0 then state.can = 10 end
  end
  if state.steps == 2 * DAY + 1 or state.steps == 4 * DAY + 1 then
    for _, bed in ipairs(state.garden) do
      if growing(bed) then bed.water = 9 end
    end
  end
  grow()
  spread()
  if state.steps % 16 == 0 then
    local n = (state.steps // 16 * 29 + 5) % BEDS + 1
    if state.garden[n].name == "" then add_weed(n) end
  end
  animals_act()
  animal_comes()
  evening()
end

local function letter(bed)
  if bed.name == "" then return "." end
  if bed.name == "weed" then return "x" end
  local text = KINDS[bed.name].letter
  return bed.ripe and text:upper() or text
end

local function show_plant(n, bed)
  entities["a_soil_" .. n].color = bed.water > 0 and "#1d4e89" or "#4a3728"
  local plant = entities["b_plant_" .. n]
  plant.visible = bed.name ~= ""
  if not plant.visible then return end
  local size = bed.name == "weed" and 14 or bed.ripe and 16 or 8
  plant.w, plant.h = size, size
  plant.x = 30 + 20 * ((n - 1) % COLS) - size / 2
  plant.y = 60 + 20 * ((n - 1) // COLS) - size / 2
  plant.color = bed.name == "weed" and "#386641" or KINDS[bed.name].color
end

local function publish()
  local beds, water = {}, {}
  for row = 0, ROWS - 1 do
    local letters, digits = {}, {}
    for col = 0, COLS - 1 do
      local bed = state.garden[row * COLS + col + 1]
      letters[#letters + 1] = letter(bed)
      digits[#digits + 1] = tostring(bed.water)
      show_plant(row * COLS + col + 1, bed)
    end
    beds[row + 1], water[row + 1] = table.concat(letters), table.concat(digits)
  end
  state.beds, state.water = beds, water

  local parts = {}
  for i, animal in ipairs(state.animal_list) do
    parts[i] = (animal.boar and "b" or "m") .. animal.col .. "," .. animal.row .. ":" .. animal.touches
    local view = entities["c_animal_" .. animal.number]
    view.x, view.y = 30 + 20 * animal.col - view.w / 2, 60 + 20 * animal.row - view.h / 2
  end
  state.animals = table.concat(parts, " ")

  for _, name in ipairs(BUTTONS) do
    entities["a_button_" .. name].color = name == state.tool and "#e07a1f" or "#415a77"
  end
  entities.t_top.text = "MONEY " .. state.money .. "  DAY " .. state.day .. "  CAN " .. state.can
  for i, name in ipairs(NAMES) do entities["t_price_" .. name].text = name .. " " .. state.prices[i] end
end

state.touching = false
new_game()
publish()

function update()
  local x, y = input.pointer()
  local started = x ~= nil and not state.touching
  state.touching = x ~= nil
  if state.over or state.won then
    if input.pressed("a") then new_game() end
  else
    if started then touch(x, y) end
    state.ticks = state.ticks + 1
    if state.ticks % TICKS_PER_STEP == 0 then step_game() end
  end
  publish()
end
