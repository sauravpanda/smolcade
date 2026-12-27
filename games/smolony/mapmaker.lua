-- Makes the random map.

local Rules = require("rules")
local Map = require("map")
local Looks = require("looks")
local Colony = require("colony")
local random = math.random
local NODES, PLAYER, RIVAL = Rules.NODES, Rules.PLAYER, Rules.RIVAL
local CELL, COLS, OPEN, ROWS, TOP, box_is_open = Map.CELL, Map.COLS, Map.OPEN, Map.ROWS, Map.TOP, Map.box_is_open
local cell_at, clear_ground, ground = Map.cell_at, Map.clear_ground, Map.ground
local PATCHES, looks = Looks.PATCHES, Looks.looks
local add_box, add_building, add_node, box_at, draw_box =
  Colony.add_box, Colony.add_building, Colony.add_node, Colony.box_at, Colony.draw_box

local function mirrored(box)
  return {
    column = COLS + 2 - box.column - box.columns, row = ROWS + 2 - box.row - box.rows,
    columns = box.columns, rows = box.rows,
  }
end

-- Puts something on the left half and its mirror image on the right, so that both
-- colonies have the same land.
local function scatter(count, columns, rows, from_column, to_column, from_row, to_row, margin, put)
  for _ = 1, count do
    for _ = 1, 40 do
      local box = {
        column = random(from_column, to_column), row = random(from_row, to_row),
        columns = random(columns[1], columns[2]), rows = random(rows[1], rows[2]),
      }
      local other = mirrored(box)
      if box.column + box.columns < COLS / 2 + 1 and box_is_open(box, margin) and box_is_open(other, margin) then
        put(box)
        put(other)
        break
      end
    end
  end
end

local function make_map()
  clear_ground()
  local town = box_at(8, 13, 4)
  local other = mirrored(town)
  add_building(PLAYER, "town", town.column, town.row, true)
  add_building(RIVAL, "town", other.column, other.row, true)
  local function nodes(kind, amount)
    return function(box) add_node(kind, box, amount) end
  end
  local two = { 2, 2 }
  scatter(3, two, two, 3, 15, 4, 9, 2, nodes("food", NODES.food.amount))
  scatter(3, two, two, 3, 15, 20, 25, 2, nodes("wood", NODES.wood.amount))
  scatter(2, two, two, 2, 4, 9, 19, 2, nodes("gold", NODES.gold.amount))
  scatter(1, two, two, 21, 30, 2, 9, 2, nodes("gold", NODES.gold.far))
  scatter(2, two, two, 19, 30, 1, 28, 2, nodes("food", NODES.food.far))
  scatter(1, two, two, 19, 30, 18, 28, 2, nodes("wood", NODES.wood.far))
  scatter(6, { 2, 4 }, { 2, 5 }, 18, 30, 1, 27, 2, function(box)
    local rock = add_box({ kind = "rock", rock = true }, box)
    state.rocks[#state.rocks + 1] = rock
    local name = "rocks" .. rock.columns .. "x" .. rock.rows
    looks[rock.id] = { body = draw_box(rock, name, 3, 5, rock.columns * CELL + 6, rock.rows * CELL + 6) }
  end)
end

-- Patches of other grass, flowers and stones. They come from the map itself and not from
-- `random`, so that a match does not depend on what it looks like.
local PATCHES_SHOWN, TUFTS_SHOWN = 16, 90
local function make_scenery()
  local seed = 1
  for _, node in ipairs(state.nodes) do seed = (seed * 31 + node.column * 64 + node.row) % 1000003 end
  local function pick(count) -- from 0 to count - 1
    seed = (seed * 1103 + 12345) % 1000003
    return seed // 7 % count
  end
  for i = 1, PATCHES_SHOWN + TUFTS_SHOWN do
    if exists("k" .. i) then remove(entities["k" .. i]) end
    local x, y = pick(screen.w), TOP + pick(ROWS * CELL)
    if i <= PATCHES_SHOWN then
      create("k" .. i, { x = x - 56, y = y - 40, w = 112, h = 80, sprite = "meadow", frame = pick(3), layer = PATCHES })
    elseif ground[cell_at(x, y)] == OPEN then
      create("k" .. i, { x = x - 6, y = y - 6, w = 12, h = 12, sprite = "tuft", frame = pick(6), layer = PATCHES + 2 })
    end
  end
end

return {
  make_map = make_map, make_scenery = make_scenery,
}
