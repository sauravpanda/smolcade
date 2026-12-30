-- Underknock: dig down, bring up what was lost, and find out who knocks.
-- rules.lua has the numbers, land.lua the earth, pod.lua the pod, dangers.lua what moves below,
-- echo.lua the trips that the deep remembers, home.lua the shop, screen.lua the pictures.
local Rules = require("rules")
local Land = require("land")
local Pod = require("pod")
local Dangers = require("dangers")
local Echo = require("echo")
local Home = require("home")
local Fx = require("fx")
local Screen = require("screen")
local T = Rules.T

local function start(seed)
  state.time, state.phase, state.phase_time = 0, "wait", 0
  state.fx_luck = 12345
  state.shake, state.bits, state.bit, state.pops = 0, {}, 0, {}
  state.line, state.line_time = "", 0
  state.noise, state.dig, state.parcel, state.told_full, state.shared = nil, nil, nil, 0, false
  state.echoes, state.wrecks, state.aboard, state.kept = {}, {}, {}, {}
  state.trips, state.returns, state.lost, state.saved, state.cells, state.deepest = 0, 0, 0, 0, 0, 0
  state.record, state.layer_seen, state.knocks, state.knock_wait = 0, 1, {}, 0
  state.stick, state.tapped = nil, false
  state.hints = {}
  Land.make(seed)
  Home.start()
  Pod.new()
  Screen.fresh()
end

-- ---- Input: the arrow keys, or one thumb anywhere. A thumb that rests pulls the pod towards it. One
-- that slides steers, like a stick that is wherever the thumb went down.

local function steer()
  local mx = (input.down("right") and 1 or 0) - (input.down("left") and 1 or 0)
  local my = (input.down("down") and 1 or 0) - (input.down("up") and 1 or 0)
  local px, py = input.pointer()
  state.tapped = px ~= nil and not state.stick
  if not px then
    state.stick = nil
    return mx, my
  end
  local s = state.stick
  if not s then
    s = { x0 = px, y0 = py, time = 0, slid = false }
    state.stick = s
  end
  s.x, s.y, s.time = px, py, s.time + 1
  local dx, dy = px - s.x0, py - s.y0
  local far = math.sqrt(dx * dx + dy * dy)
  if far > 11 then s.slid = true end
  if s.slid and far > 30 then
    -- The middle of the stick follows the thumb, so that turning around takes a small move.
    s.x0, s.y0 = px - dx / far * 30, py - dy / far * 30
  elseif not s.slid then
    if s.time < 5 then return mx, my end
    local x, y = Screen.pod_at()
    dx, dy = px - x, py - y
    far = math.sqrt(dx * dx + dy * dy)
  end
  if mx ~= 0 or my ~= 0 or far < 7 then return mx, my end
  if math.abs(dx) > far * 0.4 then mx = dx > 0 and 1 or -1 end
  if math.abs(dy) > far * 0.4 then my = dy > 0 and 1 or -1 end
  -- Down and aside at once is one of them: the pod digs one way at a time.
  if my > 0 and mx ~= 0 then
    if math.abs(dx) > dy then my = 0 else mx = 0 end
  end
  return mx, my
end

-- ---- Knocking: shows what is near, wakes what is alive, and opens doors.

local function near_door()
  for n, door in ipairs(state.doors) do
    if door.shut and math.abs(state.pod.x - (door.c - 0.5) * T) < 100 and state.pod.y > (door.row - 4) * T and state.pod.y < door.row * T then return door, n end
  end
end
Screen.near_door = near_door

local function knock()
  local pod = state.pod
  if state.knock_wait > 0 then return end
  state.knock_wait = 34
  local door, n = near_door()
  if not door then pod.air = math.max(0, pod.air - Rules.KNOCK_AIR) end
  if #state.knocks >= 3 then table.remove(state.knocks, 1) end
  state.knocks[#state.knocks + 1] = { x = pod.x, y = pod.y, time = 0 }
  state.shake = math.max(state.shake, 3)
  state.noise = { x = pod.x, y = pod.y, reach = 15, time = 40 }
  emit("knock")
  if door and door.time == 0 then
    local with = 1
    for _, e in ipairs(state.echoes) do
      if e.door == n and e.trip ~= state.trip.number then with = with + 1 end
    end
    door.heard, door.time, door.opens = math.min(with, door.need), 1, with >= door.need
    if not door.opens and state.trip.kept ~= n then Echo.keep(n) end
    if door.opens then emit("door" .. n) else emit("wants_more") end
  elseif state.has.hard > 0 then
    -- The hard knock breaks the stones around the pod.
    local c, r = Land.cell(pod.x, pod.y)
    for y = r - 2, r + 2 do
      for x = c - 2, c + 2 do
        local k = Land.kind(x, y)
        if (k == Rules.STONE or k == Rules.LOOSE) and math.abs(x - c) + math.abs(y - r) < 4 then
          local find = Land.open(x, y)
          Fx.crumble((x - 0.5) * T, (y - 0.5) * T, Rules.layer(y), 8)
          if find > 0 then Land.drop(find, (x - 0.5) * T, (y - 0.5) * T, 0) end
          state.shake = math.max(state.shake, 7)
          emit("break")
        end
      end
    end
  end
end

-- The door answers each knock, one after the other. Then it opens, or it does not.
local function doors()
  for n, door in ipairs(state.doors) do
    if door.time > 0 then
      door.time = door.time + 1
      if door.time <= door.heard * 26 and door.time % 26 == 2 then
        state.shake = math.max(state.shake, 5)
        state.knocks[#state.knocks + 1] = { x = (door.c - 0.5) * T, y = (door.row - 0.2) * T, time = 0 }
        if #state.knocks > 3 then table.remove(state.knocks, 1) end
      end
      local done = door.heard * 26 + 24
      if door.time == done and not door.opens then
        local more = door.need - door.heard
        Fx.say(more == 1 and "It wants one more knock. Next time, your echo knocks too." or "It wants " .. more .. " more knocks. Your echo will knock too.", 330)
      elseif door.opens and door.time >= done and door.time < done + 60 then
        state.shake = math.max(state.shake, 8)
        if door.time % 6 == 0 then Fx.dust((door.c - 1.5 + door.time % 5 / 2.5) * T, (door.row - 1) * T, 3) end
      elseif door.opens and door.time == done + 60 then
        for r = door.row, door.row + 1 do
          for c = door.c - 1, door.c + 1 do Land.open(c, r) end
        end
        door.shut, door.time = false, 0
        state.shake = 14
        Echo.free(function(e) return e.door == n end)
        Fx.say(n == 1 and "The old floor opens." or "It is open.", 200)
        emit("opened")
      end
      if door.time > done + 70 then door.time = 0 end
    end
  end
end

-- ---- One line of help at the moment when it is of use, each only once.

local function hint(id, text, time)
  if state.hints[id] then return end
  state.hints[id] = true
  Fx.say(text, time or 260)
end
local function hints()
  local pod = state.pod
  local r = pod.y // T + 1
  local n = Rules.layer(math.max(1, r))
  if r > 0 and n > state.layer_seen then
    state.layer_seen = n
    state.title = { text = Rules.LAYERS[n].name, time = 200 }
    emit("layer" .. n)
  end
  if pod.slip == "stone" then hint("stone", "Too hard for the drill. Dig around it.")
  elseif pod.slip == "ceiling" and state.has.crown == 0 then hint("ceiling", "This drill cannot dig up. Go back the way you came.", 300) end
  if state.line_time > 0 then return end
  if near_door() then hint("door", "A door in the floor. Knock.")
  elseif #state.echoes > 0 and state.trip.time > 50 and state.phase == "dig" and state.trips > 1 and state.echoes[1].kind == "lost" then
    hint("echo", "That is " .. state.echoes[1].name .. "'s echo. Air lasts longer in its light.", 330)
  elseif r > 8 and #state.pod.load > 1 then hint("knock", "Knock to hear what is near.")
  elseif pod.air < Pod.home_air() + 6 and r > 6 then hint("home", "The mark on the air bar: what it takes to get home.", 300)
  elseif n == 2 and state.layer_seen == 2 and pod.gassed then hint("gas", "Bad air! It rises and thins out. Wait below it.")
  elseif n == 4 and r > 101 then hint("worm", "Something here listens. It goes where the noise was.", 300)
  end
end

-- ---- The parts of a game

local function lose()
  Echo.lose()
  state.dig = nil
  state.aboard_lost = #state.aboard
  -- Whoever was aboard waits there too, for the next one.
  for _, d in ipairs(state.aboard) do
    state.lost = state.lost + 1
    state.wrecks[#state.wrecks + 1] = { id = state.lost, x = state.pod.x, y = state.pod.y, load = {}, name = d.name, color = d.color }
  end
  state.aboard = {}
  state.phase, state.phase_time = "lost", 0
  emit("lost")
end

local function dig_phase(mx, my)
  local pod, trip = state.pod, state.trip
  trip.time = trip.time + 1
  if input.pressed("a") then knock() end
  if input.pressed("b") then Pod.unload() end
  Pod.fly(mx, my)
  Echo.record()
  local shared = Echo.tick()
  Echo.rescue()
  Dangers.tick()
  doors()
  hints()
  if pod.thrust and state.time % 4 == 0 and not pod.wet then Fx.exhaust(pod.x, pod.y - 13) end
  trip.deepest = math.max(trip.deepest, pod.y)
  state.deepest = math.max(state.deepest, pod.y)
  if pod.y > T then pod.flown = true end
  if pod.y < -6 and pod.flown then
    state.phase, state.phase_time, state.dig = "reel", 0, nil
    trip.margin = pod.air
    return
  end
  if pod.y > (Rules.DOORS[2].row + 7) * T and pod.grounded then
    state.phase, state.phase_time = "end", 0
    emit("end")
    return
  end
  if Pod.breathe(shared) then lose() end
end

function update()
  state.time = state.time + 1
  state.phase_time = state.phase_time + 1
  if state.knock_wait > 0 then state.knock_wait = state.knock_wait - 1 end
  for _, k in ipairs(state.knocks) do k.time = k.time + 1 end
  if state.title then
    state.title.time = state.title.time - 1
    if state.title.time <= 0 then state.title = nil end
  end
  local mx, my = steer()
  local phase = state.phase
  if phase == "wait" then
    if mx ~= 0 or my ~= 0 or input.pressed("a") then
      -- Nobody presses at the same moment, so everybody gets an underground of their own.
      Land.make(state.seed * 31 + state.time * 7919)
      Screen.fresh()
      state.total = 0
      Home.go()
    end
  elseif phase == "dig" then
    dig_phase(mx, my)
  elseif phase == "reel" then
    -- The winch pulls it the last few steps.
    local pod = state.pod
    pod.x = pod.x + (Pod.home_x() - pod.x) * 0.16
    pod.y = pod.y + (-Pod.HH - 22 - pod.y) * 0.14
    pod.vx, pod.vy = 0.0, 0.0
    if state.phase_time >= 34 then Home.arrive() end
  elseif phase == "shop" then
    local tap = state.tapped and Screen.shop_at(input.pointer()) or nil
    local count = #Rules.UPGRADES
    if input.pressed("left") then state.pick = (state.pick - 2) % count + 1 end
    if input.pressed("right") then state.pick = state.pick % count + 1 end
    if input.pressed("a") then Home.buy(state.pick) end
    if tap and tap > 0 then
      state.pick = tap
      Home.buy(tap)
    end
    -- Not right away, so that nobody leaves by holding a key.
    if tap == 0 or state.phase_time > 12 and input.pressed("down") then Home.go() end
  elseif phase == "lost" then
    if state.phase_time >= 210 or state.phase_time > 60 and (state.tapped or input.pressed("a") or input.pressed("down")) then
      Home.next_digger()
      Home.go()
    end
  elseif phase == "end" then
    if state.phase_time > 900 and (state.tapped or input.pressed("a")) then
      start(math.random(1000000))
      return
    end
  end
  if state.refused > 0 then state.refused = state.refused - 1 end
  if state.bought then
    state.bought.time = state.bought.time - 1
    if state.bought.time <= 0 then state.bought = nil end
  end
  if phase ~= "wait" and phase ~= "end" then state.total = state.total + 1 end
  Home.parcel()
  Fx.tick()
  Screen.draw()
end

start(math.random(1000000))
