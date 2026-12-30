-- The camera, and the small map in the corner.

local Rules = require("rules")
local Map = require("map")
local RIVER = Rules.RIVER
local abs, max, min = math.abs, math.max, math.min
local BAR, BAR_TOP, PLAYER, SMALL_MAP, TEAM_COLORS = Rules.BAR, Rules.BAR_TOP, Rules.PLAYER, Rules.SMALL_MAP, Rules.TEAM_COLORS
local WIDTH, HEIGHT = Map.WIDTH, Map.HEIGHT

-- state.view is what the camera looks at: x, y is the place in the middle between the bars,
-- and `zoom` one of these.
local ZOOMS = { 1.5, 2.2, 1 }
local MIDDLE_X, MIDDLE_Y, HALF_H = screen.w / 2, (BAR_TOP + BAR) / 2, (BAR - BAR_TOP) / 2
-- The view goes this many pixels of the screen past the lower edge of the map, so that nothing
-- there stays below the small map and the buttons in the corners.
local BELOW = BAR - SMALL_MAP.y + 7
local SPEED = 7          -- of the arrow keys, in pixels of the screen

local function move_camera()
  local view, zoom = state.view, camera.zoom
  local w, h = MIDDLE_X / zoom, HALF_H / zoom
  view.x, view.y = max(w, min(WIDTH - w, view.x)), max(h, min(HEIGHT - h + BELOW / zoom, view.y))
  camera.x, camera.y = view.x - w, view.y - MIDDLE_Y / zoom
end

local function look_at(x, y)
  state.view.x, state.view.y = x, y
  move_camera()
end

local function start(x, y)
  state.view = { zoom = state.view and state.view.zoom or 1 }
  camera.zoom = ZOOMS[state.view.zoom]
  look_at(x, y)
end

-- From a position on the screen to one on the map.
local function to_map(x, y) return camera.x + x / camera.zoom, camera.y + y / camera.zoom end

-- Moves the view by so many pixels of the screen.
local function shift(dx, dy) look_at(state.view.x + dx / camera.zoom, state.view.y + dy / camera.zoom) end

local function change_zoom() state.view.zoom = state.view.zoom % #ZOOMS + 1 end

local function update()
  local dx = (input.down("right") and SPEED or 0) - (input.down("left") and SPEED or 0)
  local dy = (input.down("down") and SPEED or 0) - (input.down("up") and SPEED or 0)
  if dx ~= 0 or dy ~= 0 then shift(dx, dy) end
  local wanted = ZOOMS[state.view.zoom]
  if camera.zoom ~= wanted then
    local zoom = camera.zoom + (wanted - camera.zoom) * 0.2
    camera.zoom = abs(zoom - wanted) < 0.01 and wanted or zoom
    move_camera()
  end
end

-- While something is held near an edge of the screen, the view goes on that way.
local EDGE = 26
local function follow_edge(x, y)
  local dx = x < EDGE and -4 or x > screen.w - EDGE and 4 or 0
  local dy = y < BAR_TOP + EDGE and -4 or y > BAR - EDGE and 4 or 0
  if dx ~= 0 or dy ~= 0 then shift(dx, dy) end
end

-- ---- The small map

local LAYER = 2010       -- above the bars
local SCALE = SMALL_MAP.w / WIDTH
local COLORS = { wood = "#2f4d20", food = "#c2486b", gold = "#f5cf45", water = "#2f7f9e", ford = "#8cb9ae", nobody = "#efe6cf" }

local function part(name, more)
  more.fixed, more.layer = true, more.layer or LAYER
  return create(name, more)
end
part("m_back", { layer = LAYER - 1, x = SMALL_MAP.x - 3, y = SMALL_MAP.y - 3, w = SMALL_MAP.w + 6, h = SMALL_MAP.h + 6, sprite = "board" })
part("m_land", { x = SMALL_MAP.x, y = SMALL_MAP.y, w = SMALL_MAP.w, h = SMALL_MAP.h, color = "#71883f" })
local edges, dots = {}, {}
for i = 1, 4 do edges[i] = part("m_view" .. i, { x = 0, y = 0, w = 1, h = 1, color = "#ffffff", layer = LAYER + 4 }) end
local alarm = part("m_alarm", { x = 0, y = 0, w = 7, h = 7, color = "#ffffff", layer = LAYER + 3, visible = false })

local function on_small_map(x, y)
  return x >= SMALL_MAP.x - 3 and x < SMALL_MAP.x + SMALL_MAP.w + 3 and y >= SMALL_MAP.y - 3 and y < SMALL_MAP.y + SMALL_MAP.h + 3
end

local function from_small_map(x, y) return (x - SMALL_MAP.x) / SCALE, (y - SMALL_MAP.y) / SCALE end

local function draw_view()
  local x, y = SMALL_MAP.x + camera.x * SCALE, SMALL_MAP.y + (camera.y + BAR_TOP / camera.zoom) * SCALE
  local w, h = screen.w / camera.zoom * SCALE, 2 * HALF_H / camera.zoom * SCALE
  h = min(h, SMALL_MAP.y + SMALL_MAP.h - y)
  for i, edge in ipairs(edges) do
    edge.x, edge.y = i == 2 and x + w - 1 or x, i == 4 and y + h - 1 or y
    edge.w, edge.h = i <= 2 and 1 or w, i <= 2 and h or 1
  end
end

local function draw_small_map()
  local count = 0
  local function dot(x, y, w, h, color, layer)
    count = count + 1
    local e = dots[count]
    if not e then
      e = part("m" .. count, { x = 0, y = 0, w = 1, h = 1 })
      dots[count] = e
    end
    e.x, e.y, e.w, e.h = SMALL_MAP.x + x * SCALE - w / 2, SMALL_MAP.y + y * SCALE - h / 2, w, h
    e.color, e.layer, e.visible = color, layer, true
  end
  -- The river in pieces of 5 rows, lighter at the fords, and the landing places in their owner's color.
  for row = 3, #state.river, 5 do
    local y, ford = (row - 0.5) * Map.CELL, false
    for _, place in ipairs(state.landings) do ford = ford or abs(place.y - y) < RIVER.ford end
    dot(state.river[row], y, 2 * RIVER.half * SCALE + 0.5, 5 * Map.CELL * SCALE + 0.3, ford and COLORS.ford or COLORS.water, LAYER + 1)
  end
  for _, place in ipairs(state.landings) do
    -- It blinks while somebody takes it.
    local color = place.by and state.tick % 24 < 12 and TEAM_COLORS[place.by] or TEAM_COLORS[place.owner] or COLORS.nobody
    dot(place.x, place.y, 9, 7, "#1a120b", LAYER + 2)
    dot(place.x, place.y, 7, 5, color, LAYER + 2.5)
  end
  for _, node in ipairs(state.nodes) do if not node.single then dot(node.x, node.y, 2, 2, COLORS[node.kind], LAYER + 1) end end
  for _, building in ipairs(state.buildings) do
    local town = building.kind == "town"
    dot(building.x, building.y, town and 7 or 4, town and 5 or 3, TEAM_COLORS[building.team], LAYER + 2)
  end
  for _, unit in ipairs(state.units) do
    local size = unit.kind == "settler" and 1.5 or 2.2
    dot(unit.x, unit.y, size, size, unit.team == PLAYER and "#cfe0ff" or "#ffc4b8", LAYER + 3)
  end
  for i = count + 1, #dots do if dots[i].visible then dots[i].visible = false end end
  -- It blinks where the last attack was.
  local place = state.tick < state.message_until and state.message_place
  alarm.visible = place ~= nil and place ~= false and state.tick % 24 < 12
  if place then alarm.x, alarm.y = SMALL_MAP.x + place.x * SCALE - 3.5, SMALL_MAP.y + place.y * SCALE - 3.5 end
end

return {
  start = start, look_at = look_at, to_map = to_map, shift = shift, change_zoom = change_zoom,
  update = update, follow_edge = follow_edge, on_small_map = on_small_map,
  from_small_map = from_small_map, draw_view = draw_view, draw_small_map = draw_small_map,
}
