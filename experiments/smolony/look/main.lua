-- Smolony in its new look, to look at. Nothing to win here. Drag to look around, `a` comes
-- closer, `b` shows the buttons, `up` makes a new large map and `down` goes back to the sample.
state.tick = 0
local P = require("pictures")
local Land, People, B, F = require("land"), require("people"), require("buildings"), require("field")
local PLACES = { sample = require("scene"), large = require("large") }
local ZOOMS = { 2, 3, 1.6 }
local here

local function go(name)
  for _, e in pairs(entities) do remove(e) end
  Land.clear()
  P.start() People.start() B.start() F.start_bars()
  here, state.place, state.builders = PLACES[name], name, {}
  state.camera = { x = 170, y = 190, zoom = 1, view = 1, stay = 420, rest = 0 }
  camera.zoom = ZOOMS[1]
  here.start()
  create("hint", { x = 120, y = 336, w = 400, h = 13, text = "Drag to look around. Space comes closer, X shows the buttons, up makes a new map.", color = "#fff6dc", fixed = true, layer = 990 })
  state.hint_until = state.tick + 480
end

-- ---- The camera: looks at one place after the other, until someone drags it

local function look()
  local c = state.camera
  if input.pressed("a") then c.zoom = c.zoom % #ZOOMS + 1 end
  if input.pressed("b") then F.next_panel() end
  local zoom = camera.zoom + (ZOOMS[c.zoom] - camera.zoom) * 0.12
  if math.abs(zoom - ZOOMS[c.zoom]) < 0.002 then zoom = ZOOMS[c.zoom] end
  local x, y = input.pointer()
  local w, h = screen.w / zoom / 2, screen.h / zoom / 2
  if x then
    if c.from_x then c.x, c.y = c.x - (x - c.from_x) / zoom, c.y - (y - c.from_y) / zoom end
    c.from_x, c.from_y, c.rest = x, y, 300
    entities.hint.visible = false
  else
    c.from_x, c.from_y = nil, nil
    if c.rest > 0 then
      c.rest = c.rest - 1
    else
      local view = here.views[c.view]
      local dx, dy = math.max(w, math.min(here.w - w, view[1])) - c.x, math.max(h, math.min(here.h - h, view[2])) - c.y
      local far = math.sqrt(dx * dx + dy * dy)
      if far < 3 then
        c.stay = c.stay - 1
        if c.stay <= 0 then c.view, c.stay = c.view % #here.views + 1, 400 end
      else
        local step = math.min(0.6, far * 0.012)
        c.x, c.y = c.x + dx / far * step, c.y + dy / far * step
      end
    end
  end
  c.x, c.y = math.max(w, math.min(here.w - w, c.x)), math.max(h, math.min(here.h - h, c.y))
  camera.zoom, camera.x, camera.y = zoom, c.x - w, c.y - h
end

go("sample")

function update()
  state.tick = state.tick + 1
  if input.pressed("up") then go("large") elseif input.pressed("down") and state.place ~= "sample" then go("sample") end
  here.update()
  People.update()
  B.update()
  P.update_puffs()
  if state.tick == state.hint_until then entities.hint.visible = false end
  look()
  Land.update()
end
