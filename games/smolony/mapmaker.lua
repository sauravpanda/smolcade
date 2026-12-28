-- Makes the random map. Both colonies have the same land, turned by half.

local Rules = require("rules")
local Map = require("map")
local Land = require("land")
local Colony = require("colony")
local cos, floor, pi, random, sin = math.cos, math.floor, math.pi, math.random, math.sin
local BUILDINGS, NODES, PLAYER, RIVAL = Rules.BUILDINGS, Rules.NODES, Rules.PLAYER, Rules.RIVAL
local COLS, ROWS, box_is_open = Map.COLS, Map.ROWS, Map.box_is_open
local add_box, add_building, add_node, box_at, nearest =
  Colony.add_box, Colony.add_building, Colony.add_node, Colony.box_at, Colony.nearest

local TWO = { columns = 2, rows = 2 }
local TREE = { columns = 1, rows = 1 }

local function mirrored(box)
  return {
    column = COLS + 2 - box.column - box.columns, row = ROWS + 2 - box.row - box.rows,
    columns = box.columns, rows = box.rows,
  }
end

-- Puts a box on the left half and its mirror image on the right, if both have room.
-- `square` is the paved place before the town center, which stays free.
local square
local function put_both(box, margin, put)
  if box.column + box.columns > COLS / 2 + 1 or not box_is_open(box, margin) or not box_is_open(mirrored(box), margin) then return false end
  for _, one in ipairs({ box, mirrored(box) }) do
    if one.column < square.column + square.columns and one.column + one.columns > square.column
      and one.row < square.row + square.rows and one.row + one.rows > square.row then return false end
  end
  put(box)
  put(mirrored(box))
  return true
end

-- Tries places between `near` and `far` cells from a middle, in the directions around
-- `way` (an angle) up to `open` to both sides.
local function around(count, column, row, near, far, way, open, size, margin, put)
  for _ = 1, count do
    for _ = 1, 40 do
      local angle, reach = way + (random() * 2 - 1) * open, near + random() * (far - near)
      local box = box_at(floor(column + cos(angle) * reach), floor(row + sin(angle) * reach), size)
      if put_both(box, margin, put) then break end
    end
  end
end

-- Tries places anywhere on the left half, `away` cells from the town center.
local function anywhere(count, town, away, margin, size, put)
  for _ = 1, count do
    for _ = 1, 40 do
      local box = box_at(random(2, COLS // 2 - 2), random(2, ROWS - 5), size or { columns = random(2, 4), rows = random(2, 5) })
      if (box.column - town.column) ^ 2 + (box.row - town.row) ^ 2 > away * away and put_both(box, margin, put) then break end
    end
  end
end

local function add_nodes(kind, amount)
  return function(box) add_node(kind, box, amount) end
end

-- Every tree can be cut. One that stands alone holds less.
local function add_tree(box) add_node("wood", box, Rules.SINGLE_TREE).single = true end

local function add_rock(box) state.rocks[#state.rocks + 1] = add_box({ kind = "rock", rock = true }, box) end

local function draw_land()
  local roads, seed = {}, 1
  for _, node in ipairs(state.nodes) do seed = (seed * 31 + node.column * 128 + node.row) % 1000003 end
  local towns = { state.buildings[PLAYER], state.buildings[RIVAL] }
  roads[1] = towns
  for _, town in ipairs(towns) do
    for _, kind in ipairs({ "gold", "wood", "food" }) do
      local node = nearest(state.nodes, town.x, town.y, function(other) return other.kind == kind and not other.single end)
      roads[#roads + 1] = { town, { x = node.x, y = node.y + 20 } }
    end
  end
  local things = {}
  for _, list in ipairs({ state.nodes, state.rocks }) do
    for _, thing in ipairs(list) do things[#things + 1] = thing end
  end
  -- How the land looks comes from the map itself and not from `random`.
  Land.start({ w = Map.WIDTH, h = Map.HEIGHT, below = 100, seed = seed, things = things, buildings = towns, roads = roads })
end

local function make_map()
  Land.clear()
  Map.clear_ground()
  local town = box_at(random(13, 18), random(30, 66), BUILDINGS.town)
  local other = mirrored(town)
  add_building(PLAYER, "town", town.column, town.row, true)
  add_building(RIVAL, "town", other.column, other.row, true)
  square = box_at(town.column - 2, town.row, { columns = 12, rows = 10 })
  -- At home: behind the town center and beside it.
  local x, y = town.column + 3, town.row + 1
  around(3, x, y, 11, 18, -pi / 2, 0.9, TWO, 2, add_nodes("food", NODES.food.amount))
  around(3, x, y, 13, 20, pi / 2, 0.9, TWO, 1, add_nodes("wood", NODES.wood.amount))
  around(2, x, y, 10, 17, pi, 1, TWO, 2, add_nodes("gold", NODES.gold.amount))
  -- Away from both.
  anywhere(2, town, 30, 2, TWO, add_nodes("gold", NODES.gold.far))
  anywhere(3, town, 28, 2, TWO, add_nodes("food", NODES.food.far))
  for _ = 1, 5 do
    -- A forest: woods to cut, and single trees around them.
    local column, row = random(4, COLS // 2 - 6), random(4, ROWS - 6)
    if (column - x) ^ 2 + (row - y) ^ 2 > 27 ^ 2 then
      around(4, column, row, 0, 7, 0, pi, TWO, 1, add_nodes("wood", NODES.wood.amount))
      around(4, column, row, 4, 10, 0, pi, TREE, 1, add_tree)
    end
  end
  anywhere(12, town, 24, 2, nil, add_rock)
  anywhere(10, town, 12, 1, TREE, add_tree)
  draw_land()
end

return { make_map = make_map }
