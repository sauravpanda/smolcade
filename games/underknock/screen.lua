-- Rough pictures: boxes only.
local Rules = require("rules")
local Land = require("land")
local Pod = require("pod")
local Home = require("home")
local Dangers = require("dangers")
local Screen = {}
local T, W = Rules.T, Rules.W
local COLS, ROWS = 14, 18
local pool = {}

local function box(name, x, y, w, h, color, more)
  local e = pool[name]
  if not e then
    e = create(name, { x = x, y = y, w = w, h = h, color = color })
    pool[name] = e
    for k, v in pairs(more or {}) do e[k] = v end
  end
  e.x, e.y, e.w, e.h, e.color, e.visible = x, y, w, h, color, true
  return e
end
local function hide(name) if pool[name] then pool[name].visible = false end end
local function text(name, x, y, w, h, color, words, more)
  local e = pool[name]
  if not e then
    e = create(name, { x = x, y = y, w = w, h = h, color = color, text = words, fixed = true, layer = 50 })
    pool[name] = e
  end
  e.x, e.y, e.w, e.h, e.color, e.text, e.visible = x, y, w, h, color, words, words ~= ""
  for k, v in pairs(more or {}) do e[k] = v end
end
local function hex(r, g, b) return string.format("#%02x%02x%02x", math.floor(r), math.floor(g), math.floor(b)) end

function Screen.fresh() end
function Screen.pod_at() return state.pod.x - camera.x, state.pod.y - camera.y end
function Screen.shop_at(x, y)
  if y > 440 then return 0 end
  if y < 240 then return nil end
  local n = math.floor((y - 240) / 50) * 2 + math.floor(x / 180) + 1
  return n >= 1 and n <= 8 and n or nil
end

local EARTH = { { 122, 84, 52 }, { 190, 184, 160 }, { 60, 110, 120 }, { 90, 60, 110 }, { 120, 50, 36 } }

function Screen.draw()
  local pod = state.pod
  camera.x = math.max(0, math.min(W * T - screen.w, pod.x - screen.w / 2)) + math.sin(state.time * 2.1) * 0.5 * state.shake
  camera.y = math.max(-230, pod.y - 210) + math.sin(state.time * 2.9 + 1) * 0.5 * state.shake
  local c0, r0 = Land.cell(camera.x, camera.y)
  local lamps = { { pod.x, pod.y, Rules.LAYERS[Rules.layer(math.max(1, pod.y // T + 1))].lamp } }
  for _, e in ipairs(state.echoes) do lamps[#lamps + 1] = { e.x, e.y, 110 } end
  for _, w in ipairs(state.wrecks) do lamps[#lamps + 1] = { w.x, w.y, 60 } end
  for i = 0, ROWS - 1 do
    for j = 0, COLS - 1 do
      local c, r = c0 + j, r0 + i
      local name = "cell" .. i * COLS + j
      local fname = "find" .. i * COLS + j
      hide(fname)
      if r < 1 then hide(name) else
        local x, y = (c - 1) * T, (r - 1) * T
        local light = math.max(0, 1 - y / 300)
        for _, l in ipairs(lamps) do
          local dx, dy = x + 15 - l[1], y + 15 - l[2]
          light = math.max(light, 1 - math.sqrt(dx * dx + dy * dy) / l[3])
        end
        light = 0.06 + 0.94 * light
        local k = Land.kind(c, r)
        local color = EARTH[Rules.layer(r)]
        if k == Rules.OPEN then color = { color[1] * 0.3, color[2] * 0.3, color[3] * 0.3 }
          if Land.water(c, r) > 0 then color = { 30, 90, 160 + Land.water(c, r) * 8 } end
          if Land.gas(c, r) > 0 then color = { 90, 150, 40 } end
        elseif k == Rules.STONE then color = { 110, 110, 115 } elseif k == Rules.LOOSE then color = { 150, 130, 110 }
        elseif k == Rules.WALL then color = { 60, 60, 70 } elseif k == Rules.EMBER then color = { 255, 120, 30 }
        elseif k == Rules.VENT then color = { 255, 60, 60 } elseif k == Rules.DOOR then color = { 220, 180, 80 } end
        box(name, x, y, T, T, hex(color[1] * light, color[2] * light, color[3] * light))
        if k ~= Rules.OPEN and c >= 1 and c <= W and r <= Rules.DEPTH and Land.find(c, r) > 0 then
          for _, kn in ipairs(state.knocks) do
            local dx, dy = x - kn.x, y - kn.y
            if kn.time < 150 and dx * dx + dy * dy < 195 * 195 then light = 1 end
          end
          box(fname, x + 9, y + 9, 12, 12, hex(255 * light, 230 * light, 120 * light), { layer = 1 })
        end
      end
    end
  end
  for i = 1, 60 do hide("loose" .. i) end
  for i, l in ipairs(state.loose) do if i <= 60 then box("loose" .. i, l.x - 5, l.y - 5, 10, 10, "#ffe678", { layer = 2 }) end end
  for i = 1, 12 do hide("fall" .. i) hide("wreck" .. i) hide("vent" .. i) end
  for i, s in ipairs(state.falling) do if i <= 12 then box("fall" .. i, s.x - 14, s.y - 14, 28, 28, "#b09a80", { layer = 3 }) end end
  for i, w in ipairs(state.wrecks) do if i <= 12 then box("wreck" .. i, w.x - 10, w.y - 12, 20, 24, w.color, { layer = 3 }) end end
  for i, v in ipairs(state.vents) do
    if i <= 12 and Dangers.vent(v) == "fire" then local h = Dangers.flame(v) * T box("vent" .. i, (v.c - 1) * T + 6, (v.r - 1) * T - h, 18, h, "#ff9030", { layer = 3 }) end
  end
  for i = 1, 8 do hide("echo" .. i) end
  for i, e in ipairs(state.echoes) do box("echo" .. i, e.x - 7, e.y - 8, 14, 16, "#bfeaff", { layer = 4 }) end
  for i, w in ipairs(state.worms) do
    for j, p in ipairs(w.trail) do if j % 2 == 1 then box("worm" .. i .. "_" .. j, p.x - 9, p.y - 9, 18, 18, "#e8a0b8", { layer = 4 }) end end
  end
  for i = 1, 70 do
    local b = state.bits[i]
    if b and b.time > 0 then box("bit" .. i, b.x - 2, b.y - 2, 4, 4, b.kind == 10 and "#dddddd" or "#c09060", { layer = 5 }) else hide("bit" .. i) end
  end
  box("pod", pod.x - 11, pod.y - 12, 22, 24, state.digger.color, { layer = 6 })
  local tank = Rules.value("tank")
  box("hud_back", 70, 10, 200, 12, "#333333", { layer = 40, fixed = true })
  box("hud_air", 70, 10, 200 * pod.air / tank, 12, pod.air < Pod.home_air() and "#ff5040" or "#7fe0ff", { layer = 41, fixed = true })
  box("hud_mark", 70 + math.min(200, 200 * Pod.home_air() / tank), 7, 3, 18, "#ffffff", { layer = 42, fixed = true })
  text("t_depth", 4, 8, 60, 16, "#ffffff", math.max(0, pod.y // 10) .. " m")
  text("t_money", 276, 8, 80, 16, "#ffd84d", "$" .. state.money)
  text("t_hold", 4, 28, 120, 14, "#ffffff", #pod.load .. "/" .. Rules.value("hold"))
  text("t_line", 10, 60, 340, 15, "#ffffff", state.line_time > 0 and state.line or "")
  text("t_phase", 60, 100, 240, 26, "#ffffff", state.phase == "lost" and state.digger.name .. " stays below" or state.phase == "wait" and "hold down" or state.phase == "end" and "THE END" or "")
  for i = 1, 5 do
    local p = state.pops[i]
    text("pop" .. i, p and p.x - camera.x - 60 or 0, p and p.y - camera.y or 0, 120, 13, p and p.color or "#ffffff", p and p.text or "")
  end
  for n, u in ipairs(Rules.UPGRADES) do
    local shop = state.phase == "shop"
    local x, y = (n - 1) % 2 * 180, 240 + (n - 1) // 2 * 50
    local cost = Home.price(n)
    if shop then box("shop" .. n, x + 3, y + 3, 174, 44, n == state.pick and "#806040" or "#403020", { layer = 45, fixed = true }) else hide("shop" .. n) end
    text("shopt" .. n, x + 6, y + 14, 168, 16, "#ffffff", shop and u.name .. " " .. state.has[u.id] .. "  " .. (cost and "$" .. cost or "full") or "")
  end
  text("t_go", 100, 446, 160, 24, "#7fe0ff", state.phase == "shop" and "DIG" or "")
end

return Screen
