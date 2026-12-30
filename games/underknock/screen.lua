-- Everything that is seen. It reads `state` and never changes the rules. Entities are made once and
-- then only told what is new, because each change costs time on a phone.
local Rules = require("rules")
local Land = require("land")
local Pod = require("pod")
local Home = require("home")
local Dangers = require("dangers")
local Art = require("art")
local Screen = {}
local T, W, H = Rules.T, Rules.W, Rules.DEPTH
local COLS, ROWS = 14, 18 -- cells that can show at once
local LEVELS = Art.LEVELS
local OPEN = Rules.OPEN
local floor, max, min, sqrt = math.floor, math.max, math.min, math.sqrt

-- ---- Entities that remember what they were told. `was` is not in `state`: it is only a memory of
-- what is on the screen.

-- There may be 1000 entities. What only decorates (`more.extra`) leaves room for the rest.
local pool, was, made = {}, {}, 0
local ROOM = 930
local function sprite(id, name, x, y, frame, layer, more)
  local art = Art[name]
  local e, w = pool[id], was[id]
  x, y = x - art.x, y - art.y
  if not e then
    if more and more.extra and made >= ROOM then return end
    made = made + 1
    e = create(id, { x = x, y = y, w = art.w, h = art.h, sprite = name, frame = frame, layer = layer })
    w = { x = x, y = y, w = art.w, h = art.h, sprite = name, frame = frame, color = "#ffffff", on = true }
    pool[id], was[id] = e, w
    if more and more.fixed then e.fixed = true end
  end
  if w.sprite ~= name then e.sprite, w.sprite, w.frame = name, name, 0 end
  if w.frame ~= frame then e.frame, w.frame = frame, frame end
  if w.x ~= x then e.x, w.x = x, x end
  if w.y ~= y then e.y, w.y = y, y end
  local wide, high = art.w, art.h
  if more then
    if more.scale then
      wide, high = wide * more.scale, high * more.scale
      e.x, e.y = x + art.x * (1 - more.scale), y + art.y * (1 - more.scale)
      w.x, w.y = nil, nil
    end
    wide, high = more.w or wide, more.h or high
    if more.color and w.color ~= more.color then e.color, w.color = more.color, more.color end
  end
  if w.w ~= wide then e.w, w.w = wide, wide end
  if w.h ~= high then e.h, w.h = high, high end
  if not w.on then e.visible, w.on = true, true end
  return e
end
local function hide(id)
  local w = was[id]
  if w and w.on then pool[id].visible, w.on = false, false end
end
local function drop(id)
  if pool[id] then remove(pool[id]) pool[id], was[id], made = nil, nil, made - 1 end
end
-- Hides the rest of a numbered group.
local function hide_from(group, n)
  while was[group .. n] do hide(group .. n) n = n + 1 end
end
local function words(id, text, x, y, w, h, color, layer, world)
  if text == "" then return hide(id) end
  local e, old = pool[id], was[id]
  if not e then
    e = create(id, { x = x, y = y, w = w, h = h, color = color, text = text, layer = layer, fixed = not world })
    old = { x = x, y = y, w = w, h = h, color = color, text = text, on = true }
    made = made + 1
    pool[id], was[id] = e, old
  end
  if old.x ~= x then e.x, old.x = x, x end
  if old.y ~= y then e.y, old.y = y, y end
  if old.w ~= w then e.w, old.w = w, w end
  if old.h ~= h then e.h, old.h = h, h end
  if old.color ~= color then e.color, old.color = color, color end
  if old.text ~= text then e.text, old.text = text, text end
  if not old.on then e.visible, old.on = true, true end
end

-- ---- The earth. Each entity belongs to a place in the window of cells, which moves with the camera.

local drawn = {} -- where the window was, and what the earth was like
function Screen.fresh() drawn = {} end

local function look(r) -- the picture of a row
  for _, door in ipairs(Rules.DOORS) do
    if r == door.row or r == door.row + 1 then return 6 end
  end
  return r > Rules.DOORS[2].row and 6 or Rules.layer(r)
end

local BITS = { { 0, -1, 1 }, { 1, 0, 2 }, { 0, 1, 4 }, { -1, 0, 8 }, { 1, -1, 16 }, { 1, 1, 32 }, { -1, 1, 64 }, { -1, -1, 128 } }
-- Earth is drawn a little larger than its cell. Without that, a fine line shows between two cells
-- wherever their border falls inside a pixel of the real screen.
local WIDER = { w = T + 0.8, h = T + 0.8 }
local THINGS = { [Rules.STONE] = "stone", [Rules.LOOSE] = "loose", [Rules.VENT] = "vent", [Rules.EMBER] = "ember" }
local function earth(c0, r0)
  if drawn.c == c0 and drawn.r == r0 and drawn.changed == state.changed and drawn.seed == state.seed then return end
  drawn = { c = c0, r = r0, changed = state.changed, seed = state.seed }
  local n, m = 0, 0
  for i = 0, ROWS - 1 do
    local r = r0 + i
    for j = 0, COLS - 1 do
      local c = c0 + j
      local cell = "cell" .. (r % ROWS) * COLS + c % COLS
      if r < 1 or r > H or c < 1 or c > W then hide(cell)
      else
        local x, y, k, n_look = (c - 1) * T, (r - 1) * T, Land.kind(c, r), look(r)
        local frame = (r - 1) % 6 * 6 + (c - 1) % 6
        if k == OPEN then
          sprite(cell, "back" .. n_look, x, y, frame, -6)
          pool[cell].layer = -6
          local sides = 0
          for _, b in ipairs(BITS) do
            if Land.kind(c + b[1], r + b[2]) ~= OPEN then sides = sides + b[3] end
          end
          if sides > 0 then n = n + 1 sprite("rim" .. n, "rim" .. n_look, x, y, Art.RIMS[sides + 1], 0) end
        else
          sprite(cell, "earth" .. n_look, x - 0.4, y - 0.4, frame, -5, WIDER)
          pool[cell].layer = -5
          local thing, find = THINGS[k], Land.find(c, r)
          if thing then m = m + 1 sprite("over" .. m, thing, x + 15, y + 15, thing == "stone" and (c * 7 + r * 3) % 3 or 0, 1)
          elseif find > 0 then m = m + 1 sprite("over" .. m, "find", x + 15, y + 15, find - 1, 1) end
          -- The earth of one layer hangs down into the next in ragged tongues.
          if r > 1 and n_look > 1 and n_look < 6 and look(r - 1) == n_look - 1 then
            sprite("seam" .. c % COLS, "seam" .. n_look - 1, x - 0.4, y - 0.4, (c - 1) % 6, -4)
          end
        end
      end
    end
  end
  hide_from("rim", n + 1) hide_from("over", m + 1)
  for j = 0, COLS - 1 do
    local w = was["seam" .. j]
    if w and w.on then
      local c, r = floor((w.x + 1) / T) + 1, floor((w.y + 1) / T) + 1
      if r < r0 or r >= r0 + ROWS or c < c0 or c >= c0 + COLS or Land.kind(c, r) == OPEN then hide("seam" .. j) end
    end
  end
  -- Grass only grows where nobody has dug.
  for j = 0, COLS - 1 do
    local c = c0 + j
    local id = "turf" .. c % COLS
    if r0 <= 1 and c >= 1 and c <= W and Land.kind(c, 1) ~= OPEN then sprite(id, "turf", (c - 1) * T, 0, c * 5 % 8, 2) else hide(id) end
  end
end

local EXTRA = { extra = true }
local function fluids(c0, r0)
  local n = 0
  if r0 + ROWS > 26 and r0 < 140 then
    for i = 0, ROWS - 1 do
      local r = r0 + i
      if r >= 1 and r <= H then
        local water, gas = state.water[r], state.gas[r]
        if water ~= Land.NONE then
          for c = max(1, c0), min(W, c0 + COLS - 1) do
            local much = string.byte(water, c) - 48
            if much > 0 then
              n = n + 1
              if Land.water(c, r - 1) > 0 then much = 8 end
              sprite("flow" .. n, "water", (c - 1) * T, (r - 1) * T, state.time // 12 % 4 * 8 + much - 1, 8, EXTRA)
            end
          end
        end
        if gas ~= Land.NONE then
          for c = max(1, c0), min(W, c0 + COLS - 1) do
            local much = string.byte(gas, c) - 48
            if much > 0 then
              n = n + 1
              sprite("flow" .. n, "gas", (c - 1) * T, (r - 1) * T, (state.time // 10 + c * 2 + r) % 6 + (much > 3 and 6 or 0), 8, EXTRA)
            end
          end
        end
      end
    end
  end
  hide_from("flow", n + 1)
end

-- ---- Light. The dark has squares of its own, a little larger than cells. Each corner gets an amount
-- of light, and one of many small pictures shows the dark between four corners. The pictures reach
-- over their square and fade into each other there, so no line shows between them.

local D = Art.DARK -- the side of a square
local ACROSS, DOWN = math.ceil(360 / D) + 2, math.ceil(480 / D) + 2
local lamps = {}
local function lamp(x, y, reach, bright) lamps[#lamps + 1] = { x, y, 1 / (reach * reach), bright or 1 } end

local function light(left, high)
  local c0, r0 = floor((left - 12) / D), max(0, floor((high - 12) / D))
  local all, top = {}, LEVELS - 1
  for i = 0, DOWN do
    local y = (r0 + i) * D
    local sun = max(0, 1 - y / 420)
    sun = sun * sun
    for j = 0, ACROSS do
      local x = (c0 + j) * D
      local sum = y <= 0 and 1 or sun
      for n = 1, #lamps do
        local l = lamps[n]
        local dx, dy = x - l[1], y - l[2]
        local k = 1 - (dx * dx + dy * dy) * l[3]
        if k > 0 then sum = sum + k * k * l[4] end
      end
      all[i * (ACROSS + 1) + j] = sum >= 1 and top or floor(sum * top + 0.5)
    end
  end
  for i = 0, DOWN - 1 do
    for j = 0, ACROSS - 1 do
      local n = i * (ACROSS + 1) + j
      local frame = all[n] + LEVELS * (all[n + 1] + LEVELS * (all[n + ACROSS + 1] + LEVELS * all[n + ACROSS + 2]))
      local id = "dark" .. ((r0 + i) % DOWN) * ACROSS + (c0 + j) % ACROSS
      if frame == LEVELS * LEVELS * LEVELS * LEVELS - 1 then hide(id)
      else sprite(id, "dark", (c0 + j) * D, (r0 + i) * D, frame, 10) end
    end
  end
end

-- ---- What moves

local AIMS = { down = 0, up = 2, right = 4, left = 5 }
local function pod_frame(pod, digging)
  local aim = AIMS[pod.aim]
  if aim < 4 and pod.face < 0 then aim = aim + 1 end
  return aim * 4 + (digging and state.time // 2 or pod.thrust and state.time // 3 or state.time // 14) % 4
end

local POD = 1.2 -- the pod is drawn a little larger than it is, or it gets lost in its light
local function things(left, top)
  local pod = state.pod
  local bottom, right = top + screen.h + 30, left + screen.w + 30
  local function near(x, y, m) return y > top - m and y < bottom + m and x > left - m and x < right + m end

  local n = 0
  for _, l in ipairs(state.loose) do
    if near(l.x, l.y, 10) then
      n = n + 1
      sprite("loose" .. n, "find", l.x, l.y - 1, l.find - 1, 3)
    end
  end
  hide_from("loose", n + 1)

  n = 0
  for _, s in ipairs(state.falling) do
    if near(s.x, s.y, 20) then
      n = n + 1
      sprite("fall" .. n, "loose", s.x + (s.time > 0 and (state.time // 2 % 2 * 3 - 1.5) or 0), s.y, 0, 3)
    end
  end
  hide_from("fall", n + 1)

  n = 0
  for _, w in ipairs(state.wrecks) do
    if near(w.x, w.y, 30) then
      n = n + 1
      sprite("wreck" .. n, "wreck", w.x, w.y, 0, 4, { color = w.color })
      sprite("wreckglow" .. n, "glow", w.x + 14, w.y + 4, 0, 11, { color = "#ffcf6a", scale = 0.8 + 0.08 * math.sin(state.time * 0.08) })
      words("wreckname" .. n, w.name, w.x - 40, w.y - 32, 80, 11, "#fff0c8", 12, true)
      lamp(w.x, w.y, 110)
    end
  end
  hide_from("wreck", n + 1) hide_from("wreckglow", n + 1) hide_from("wreckname", n + 1)

  for i, e in ipairs(state.echoes) do
    if state.phase ~= "shop" and e.trip ~= state.trip.number and near(e.x, e.y, 90) then
      -- At a door they stand side by side, each by a knocker.
      local x, door = e.x, e.door and state.doors[e.door]
      local lined = door and door.shut and e.y > (door.row - 3.4) * T
      if lined then x = (door.c - 0.5) * T + (i % 2 == 0 and 34 or -34) end
      local blink = 0.92 + 0.08 * math.sin(state.time * 0.11 + i)
      sprite("echo" .. i, "glow", x, e.y, 0, 11, { color = e.color, scale = 3 * blink })
      sprite("echocore" .. i, "ghost", x, e.y + 1.5 * math.sin(state.time * 0.07 + i), state.time // 4 % 4, 11, { color = e.color, scale = POD })
      lamp(x, e.y, 150)
      -- The next steps of the way it goes.
      for k = 1, 6 do
        local p = e.path[floor(e.at) + k * 3]
        local id = "way" .. (i - 1) * 6 + k
        if p then
          local x, y = p // 10000 - 100, p % 10000 - 1000
          sprite(id, "glow", x, y, 0, 11, { color = e.color, scale = 0.3 - k * 0.025 })
        else hide(id) end
      end
      words("echoname" .. i, e.name, x - 40, e.y - 34, 80, 11, e.color, 12, true)
    else
      hide("echo" .. i) hide("echocore" .. i) hide("echoname" .. i)
      for k = 1, 6 do hide("way" .. (i - 1) * 6 + k) end
    end
  end
  for i = #state.echoes + 1, 6 do
    hide("echo" .. i) hide("echocore" .. i) hide("echoname" .. i)
    for k = 1, 6 do hide("way" .. (i - 1) * 6 + k) end
  end

  for i, w in ipairs(state.worms) do
    if near(w.x, w.y, 160) then
      for k = 1, 8 do
        local p, id = w.trail[k * 2], "worm" .. i .. "_" .. k
        if p then sprite(id, "wormbody", p.x, p.y, k < 4 and 0 or k < 7 and 1 or 2, 5) else hide(id) end
      end
      local a = math.atan(w.vy or 0, w.vx or 1) / (2 * math.pi)
      sprite("wormhead" .. i, "wormhead", w.x, w.y, floor(a * 16 + 16.5) % 16, 5)
      if w.mode == "hunt" then lamp(w.x, w.y, 60, 0.5) end
    else
      hide("wormhead" .. i)
      for k = 1, 8 do hide("worm" .. i .. "_" .. k) end
    end
  end

  for i, v in ipairs(state.vents) do
    local id, x, y = "vent" .. i, (v.c - 0.5) * T, (v.r - 1) * T
    hide(id)
    if near(x, y, 170) then
      local now, t = Dangers.vent(v)
      if now == "warn" then
        sprite(id, "warn", x, y, min(3, t // 13), 7)
        lamp(x, y, 80 + t, 0.6)
      elseif now == "fire" then
        local tall = Dangers.flame(v) * T * min(1, (t + 4) / 12, (72 - t) / 14)
        if tall > 4 then sprite(id, "fire", x, y - tall + Art.fire.y, state.time // 4 % 6, 7, { h = tall }) end
        lamp(x, y - 50, 170)
      end
    end
  end

  for i, d in ipairs(state.doors) do
    if d.shut and near(0 + pod.x, d.row * T, 60) then
      sprite("door" .. i, "door", (d.c - 0.5) * T, d.row * T, i - 1 + (d.opens and 2 or 0), 2)
      lamp((d.c - 0.5) * T, (d.row - 1) * T, d.opens and 220 or 110, d.opens and 1 or 0.55)
    else hide("door" .. i) end
  end

  local p = state.parcel
  if p then
    sprite("parcel", "balloon", p.x, p.y, 0, 6, { color = state.digger.color })
    lamp(p.x, p.y, 90)
  else hide("parcel") end

  -- The room at the bottom.
  local last = state.doors[2]
  if pod.y > (last.row - 8) * T and not last.shut then
    local t = state.phase == "end" and state.phase_time or 0
    local seen = t < 330 and 0 or t < 600 and 1 or 2
    sprite("room", "room", (last.c - 0.5) * T, (H - 2) * T - 96, seen, 2, { scale = 1.2 })
    if pod.y > (last.row - 1) * T then lamp((last.c - 0.5) * T + 60, (H - 4) * T, seen == 0 and 170 or 260, seen == 0 and 0.7 or 1) end
  else hide("room") end

  for i = 1, 70 do
    local b, id = state.bits[i], "bit" .. i
    if b and b.time > 0 and near(b.x, b.y, 8) then
      sprite(id, "bit", b.x, b.y, (b.kind - 1) * 4 + min(3, floor((1 - b.time / b.long) * 4)), (b.kind == 7 or b.kind == 8) and 11 or 7, EXTRA)
    else hide(id) end
  end
end

local function above(left, top)
  if top > 30 then
    for _, id in ipairs({ "sky", "hut", "winch", "crew1", "crew2", "crew3", "crew4", "crew5" }) do hide(id) end
    return
  end
  -- The sky moves less than the ground, so it looks far away.
  sprite("sky", "sky", left - 60 - (left - 180) * 0.12, -298 + (top + 230) * 0.25, 0, -10)
  sprite("winch", "winch", Pod.home_x(), -44, 0, -4)
  sprite("hut", "hut", Pod.home_x() + 108, -36, 0, -4)
  for i = 1, 5 do
    local d = state.crew[i]
    if d then sprite("crew" .. i, "crew", Pod.home_x() - 58 - i * 22 + (i % 2) * 5, -11, (state.phase == "reel" or state.phase == "shop") and (state.time // 16 + i) % 2 or 0, -3, { color = d.color }) else hide("crew" .. i) end
  end
end

local function player()
  local pod, dig = state.pod, state.dig
  if state.phase == "lost" then
    -- The light goes out slowly.
    lamp(pod.x, pod.y, max(60, 170 - state.phase_time * 1.4))
    hide("pod") hide("podglow") hide("cracks")
    return
  end
  local shake = dig and (state.time % 2 * 1.6 - 0.8) or 0
  local lift = state.phase == "shop" and 24 + 2 * math.sin(state.time * 0.05) or 0
  if state.phase == "end" then hide("pod")
  else sprite("pod", "pod", pod.x + (dig and (dig.aim == "down" or dig.aim == "up") and shake or 0), pod.y - lift + (dig and shake or 0), pod_frame(pod, dig), 6, { color = state.digger.color, scale = POD }) end
  if dig then
    sprite("cracks", "cracks", (dig.c - 1) * T, (dig.r - 1) * T, min(3, floor(dig.time / dig.need * 4)), 4)
  else hide("cracks") end
  local r = max(1, pod.y // T + 1)
  local reach = Rules.LAYERS[Rules.layer(r)].lamp
  if pod.air <= 0 then reach = 70 + reach * 0.35 * pod.breath / Rules.BREATH + 8 * math.sin(state.time * 0.25) end
  lamp(pod.x, pod.y + 6, reach * 1.12)
  if pod.y > 60 and state.phase ~= "end" then sprite("podglow", "glow", pod.x, pod.y, 0, 5, { color = "#ffdf9a", scale = reach / 58 }) else hide("podglow") end
end

-- What a knock shows glitters through the earth for a moment.
local function knocks(c0, r0)
  local n = 0
  for i = 1, 3 do
    local k = state.knocks[i]
    if k and k.time < 30 then sprite("ring" .. i, "ring", k.x, k.y, min(7, k.time // 4), 11, { scale = 0.3 + 3 * k.time / 30 }) else hide("ring" .. i) end
  end
  local reach = Rules.KNOCK_REACH * T
  for i = 1, ROWS do
    local r = r0 + i - 1
    if r >= 1 and r <= H and state.find[r] ~= Land.NONE then
      for c = max(1, c0), min(W, c0 + COLS - 1) do
        if string.byte(state.find[r], c) ~= 48 then
          for _, k in ipairs(state.knocks) do
            local dx, dy = (c - 0.5) * T - k.x, (r - 0.5) * T - k.y
            local far = sqrt(dx * dx + dy * dy)
            local t = k.time - far / 7
            if far < reach and t > 0 and k.time < 170 and n < 40 then
              n = n + 1
              sprite("glint" .. n, "glint", (c - 0.5) * T, (r - 0.5) * T, k.time > 140 and 5 or floor(t / 7 + c) % 5, 11, EXTRA)
              break
            end
          end
        end
      end
    end
  end
  hide_from("glint", n + 1)
end

-- ---- What stays in place on the screen

local WARNING = { [0] = "#dff8ff", [1] = "#ffe2a8", [2] = "#ffb3a6" }
local function bars()
  local pod = state.pod
  local playing = state.phase == "dig" or state.phase == "lost" or state.phase == "reel"
  if not playing then
    for _, id in ipairs({ "tube0", "tube1", "air", "mark", "depth" }) do hide(id) end
    hide_from("slot", 1) hide_from("held", 1)
  else
    local tank, need = Rules.value("tank"), Pod.home_air()
    local level = pod.air <= need and 2 or pod.air < need * 1.25 + 5 and 1 or 0
    sprite("tube0", "tube", 70, 9, 0, 40, { fixed = true })
    sprite("air", "air", 78, 14, level == 2 and state.time // 8 % 2 == 0 and 0 or level, 41, { fixed = true, w = max(0, 204 * min(1, pod.air / tank)) })
    sprite("tube1", "tube", 70, 9, 1, 42, { fixed = true })
    if pod.y > 90 then sprite("mark", "mark", 78 + 204 * min(1, need / tank), 6, 0, 43, { fixed = true }) else hide("mark") end
    words("depth", max(0, floor(pod.y / 10)) .. " m", 6, 12, 60, 16, WARNING[level], 43)
    local room = Rules.value("hold")
    for i = 1, room do
      local x, y = 6 + (i - 1) % 10 * 21, 36 + (i - 1) // 10 * 21
      local id = pod.load[i]
      sprite("slot" .. i, "slot", x, y, id and 1 or 0, 40, { fixed = true })
      if id then sprite("held" .. i, "find", x + 10, y + 10, id - 1, 41, { fixed = true, scale = 0.78 }) else hide("held" .. i) end
    end
    hide_from("slot", room + 1)
    for i = #pod.load + 1, 20 do hide("held" .. i) end
  end
  if state.phase ~= "wait" and state.phase ~= "end" then
    if state.phase ~= "shop" then sprite("purse", "strip", 284, 6, 0, 43, { fixed = true, w = 74, h = 28 }) else hide("purse") end
    sprite("coin", "coin", 336, 12, 0, 44, { fixed = true })
    words("money", tostring(state.money), 292, 12, 42, 15, "#ffe08a", 44)
  else hide("coin") hide("money") hide("purse") end

  local alarm = state.phase == "dig" and (pod.air <= 0 or pod.hurt > 38 or pod.gassed)
  if alarm and (pod.air > 0 or state.time // 14 % 3 > 0) then sprite("alarm", "alarm", 0, 0, 0, 39, { fixed = true, w = 360, h = 480 }) else hide("alarm") end
end

local function lines()
  local pod = state.pod
  local say = state.line_time > 0 and state.line or ""
  if state.phase == "dig" and pod.air <= 0 then say = "Holding breath: " .. math.ceil(pod.breath / 60) end
  if state.phase == "shop" or state.phase == "lost" then say = "" end
  if say ~= "" then
    sprite("strip", "strip", 10, 84, 0, 44, { fixed = true, w = 340 })
    words("line", say, 22, 88, 316, 14, "#fff3d6", 45)
  else hide("strip") hide("line") end

  local title = state.title
  words("title", title and title.time < 185 and state.phase == "dig" and title.text or "", 40, 124, 280, 27, "#ffe6b0", 45)

  for i = 1, 5 do
    local p = state.pops[i]
    words("pop" .. i, p and p.text or "", p and max(camera.x + 4, min(camera.x + screen.w - 164, p.x - 80)) or 0, p and p.y - 6 or 0, 160, 13, p and p.color or "#ffffff", 13, true)
  end

  local s = state.stick
  if s and s.slid and state.phase == "dig" then
    sprite("stick0", "stick", s.x0, s.y0, 0, 46, { fixed = true })
    sprite("stick1", "stick", s.x, s.y, 1, 46, { fixed = true })
  else hide("stick0") hide("stick1") end

  if state.phase == "wait" then
    words("name", "UNDERKNOCK", 30, 56, 300, 44, "#ffe6b0", 45)
    words("tale", "Three knocks last night. From below.", 30, 108, 300, 16, "#fff3d6", 45)
    sprite("arrow", "arrow", 180, 268 + 5 * math.sin(state.time * 0.1), 0, 45, { fixed = true })
    words("how", "Hold DOWN to dig, or hold a thumb below the pod", 20, 440, 320, 14, "#fff3d6", 45)
  else hide("name") hide("tale") hide("arrow") hide("how") end

  if state.phase == "lost" then
    local t = state.phase_time
    words("lost1", t > 20 and state.digger.name .. " stays below." or "", 30, 150, 300, 28, "#ffe6b0", 45)
    words("lost2", t > 60 and "The deep will walk this trip again." or "", 30, 188, 300, 16, "#cfe8ff", 45)
    words("lost3", t > 100 and "Follow the light. Bring " .. state.digger.name .. " home." or "", 30, 210, 300, 16, "#cfe8ff", 45)
  else hide("lost1") hide("lost2") hide("lost3") end

  local ending = state.phase == "end"
  local t = state.phase_time
  local e1, e2 = "", ""
  if ending then
    if t < 160 then e1 = "A small dark room. Somebody is asleep."
    elseif t < 330 then e1 = "You knock. Three times."
    elseif t < 600 then e1, e2 = "They sit up, and listen.", "Then they look for their helmet."
    elseif t < 800 then e1, e2 = "Far above, somebody starts to dig.", "It was you who knocked."
    else
      e1 = "Everybody is home. " .. state.trips .. " trips, " .. state.lost .. " lost, all found."
      local minutes = state.total // 3600
      e2 = minutes .. " min " .. state.total // 60 % 60 .. " s. Tap or press Z for a new underground."
    end
  end
  words("end1", e1, 20, 70, 320, 18, "#ffe6b0", 45)
  words("end2", e2, 20, 96, 320, 15, "#fff3d6", 45)
  words("end3", ending and t >= 800 and "UNDERKNOCK" or "", 40, 20, 280, 36, "#ffe6b0", 45)
end

-- ---- The shop: eight cards and one large button

local CARD_Y, CARD_H = 182, 60
local function card_place(n) return 14 + (n - 1) % 2 * 168, CARD_Y + (n - 1) // 2 * CARD_H end
-- What is at a place of the screen: the number of a card, 0 for the button, or nil.
function Screen.shop_at(x, y)
  if y >= 424 then return 0 end
  for n = 1, #Rules.UPGRADES do
    local cx, cy = card_place(n)
    if x >= cx and x < cx + 164 and y >= cy and y < cy + 58 then return n end
  end
end

local function shop()
  if state.phase ~= "shop" then
    if was.sheet and was.sheet.on then
      for _, id in ipairs({ "sheet", "button", "go", "sale", "sale2" }) do drop(id) end
      for n = 1, #Rules.UPGRADES do for _, id in ipairs({ "card", "sign", "cname", "csays", "cost" }) do drop(id .. n) end end
    end
    return
  end
  local sale = state.sale
  sprite("sheet", "sheet", 4, 146, 0, 50, { fixed = true })
  local top, below = "Nothing in the hold", ""
  if sale and sale.count > 0 then top = sale.count .. (sale.count == 1 and " find sold: +" or " finds sold: +") .. min(sale.total, sale.total * state.phase_time // 40) end
  if sale and sale.names ~= "" then below = sale.names .. " is home again! +" .. sale.thanks end
  words("sale", top, 16, below == "" and 158 or 152, 328, 17, "#ffe08a", 52)
  words("sale2", below, 16, 168, 328, 13, "#c8f5b0", 52)
  for n, u in ipairs(Rules.UPGRADES) do
    local x, y = card_place(n)
    local level, cost = state.has[u.id], Home.price(n)
    local can = cost and cost <= state.money
    local fresh = state.bought and state.bought.n == n
    local shake = state.refused > 0 and state.pick == n and state.refused % 4 - 2 or 0
    sprite("card" .. n, "card", x + shake, y, fresh and 3 or state.pick == n and 1 or can and 0 or 2, 51, { fixed = true })
    sprite("sign" .. n, "sign", x + 24 + shake, y + 29, n - 1, 52, { fixed = true, scale = fresh and 1.15 or 1 })
    words("cname" .. n, u.name .. (u.now and level > 0 and " " .. level + 1 or ""), x + 48, y + 7, 110, 15, "#fff3d6", 52)
    -- What the next step gives, not what is there.
    local says = u.says
    if u.now then
      local value = u.now[min(#u.now, level + 2)]
      if u.of then value = value / u.of end
      says = string.format(says, value)
    end
    words("csays" .. n, says, x + 48, y + 24, 110, 11, can and "#e8d3dc" or "#b3a0b0", 52)
    words("cost" .. n, cost and tostring(cost) or "Yours", x + 48, y + 39, 110, 15, not cost and "#a9d98a" or can and "#ffe08a" or "#94808f", 52)
  end
  sprite("button", "button", 80, 426, state.time // 24 % 2, 51, { fixed = true })
  words("go", state.digger.name .. ", go!", 90, 438, 180, 21, "#40200c", 52)
end

-- ---- All of it

function Screen.pod_at() return state.pod.x - camera.x, state.pod.y - camera.y end

function Screen.draw()
  local pod = state.pod
  -- The camera looks ahead a little, down when it falls and up when it climbs.
  local ahead = max(-70, min(70, (state.dig and 0 or pod.vy) * 15))
  state.look = (state.look or 0) + (ahead - (state.look or 0)) * 0.06
  local x = max(0, min(W * T - screen.w, pod.x - screen.w / 2))
  local y = max(-262, pod.y - 215 + state.look)
  if state.phase == "wait" or state.phase == "reel" then y = -262 + 0.0 end
  if state.phase == "shop" then y = -150.0 end
  if state.phase == "end" then x, y = (state.doors[2].c - 0.5) * T - 180, H * T - 420 + 0.0 end
  y = min(y, H * T - screen.h + 60)
  -- A trip starts at the crane, so the first moments slide down to the pod.
  local from = state.view_y or y
  local leaving = state.phase == "dig" and state.trip and state.trip.time < 50
  state.view_y = leaving and from + (y - from) * 0.12 or y
  camera.x = floor(x * 2 + 0.5) / 2 + math.sin(state.time * 2.1) * 0.5 * state.shake
  camera.y = floor(state.view_y * 2 + 0.5) / 2 + math.sin(state.time * 2.9 + 1) * 0.5 * state.shake
  local c0, r0 = floor(camera.x / T), floor(camera.y / T)
  lamps = {}
  earth(c0, r0)
  fluids(c0, r0)
  things(camera.x, camera.y)
  above(camera.x, camera.y)
  player()
  knocks(c0, r0)
  light(camera.x, camera.y)
  bars()
  lines()
  shop()
end

return Screen
