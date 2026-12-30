-- Echoes. The deep keeps the last trip of every digger who stays below, and walks it again: a light
-- that goes the way they went. Close to it, air lasts longer. It ends where they are, with all they
-- carried. The deep also keeps the trip of someone who knocks at a door, and knocks along next time.
local Rules = require("rules")
local Land = require("land")
local Pod = require("pod")
local Fx = require("fx")
local Echo = {}
local T = Rules.T
local STEP = 10 -- pixels between two points of a path
local MOST = 3 -- lost trips that are walked. Older diggers still wait where they are

-- A point is one number, so that a long trip stays small.
local function pack(x, y) return (math.floor(x) + 100) * 10000 + math.floor(y) + 1000 end
local function unpack_point(p) return p // 10000 - 100, p % 10000 - 1000 end
Echo.point = unpack_point

function Echo.start_trip()
  state.trips = state.trips + 1
  state.trip = { number = state.trips, path = { pack(state.pod.x, state.pod.y) }, time = 0, deepest = 0 }
  for _, e in ipairs(state.echoes) do
    e.at, e.there = 1, false
    e.x, e.y = unpack_point(e.path[1])
  end
end

function Echo.record()
  local path, pod = state.trip.path, state.pod
  local x, y = unpack_point(path[#path])
  if math.abs(pod.x - x) + math.abs(pod.y - y) >= STEP and #path < 6000 then path[#path + 1] = pack(pod.x, pod.y) end
end

local function add(kind, extra)
  local path = {}
  for i, p in ipairs(state.trip.path) do path[i] = p end
  local x, y = unpack_point(path[1])
  local e = { kind = kind, trip = state.trip.number, name = state.digger.name, color = state.digger.color, path = path, at = 1, x = x, y = y, there = false }
  for key, value in pairs(extra) do e[key] = value end
  state.echoes[#state.echoes + 1] = e
end

-- The digger stays below with the load.
function Echo.lose()
  local pod = state.pod
  state.lost = state.lost + 1
  local wreck = { id = state.lost, x = pod.x, y = pod.y, load = pod.load, name = state.digger.name, color = state.digger.color }
  state.wrecks[#state.wrecks + 1] = wreck
  local own = 0
  for _, e in ipairs(state.echoes) do own = own + (e.kind == "lost" and 1 or 0) end
  if own >= MOST then
    for i, e in ipairs(state.echoes) do
      if e.kind == "lost" then table.remove(state.echoes, i) break end
    end
  end
  add("lost", { wreck = wreck.id })
end

-- Someone knocked at a door that wants more knocks.
function Echo.keep(door)
  state.trip.kept = door
  add("knock", { door = door })
end

function Echo.free(match)
  for i = #state.echoes, 1, -1 do
    if match(state.echoes[i]) then table.remove(state.echoes, i) end
  end
end

-- Moves the echoes. Each stays a little ahead of you on its way, and waits if you leave it.
-- Returns true if you are close enough to one to share its air.
function Echo.tick()
  local pod, shared = state.pod, false
  for _, e in ipairs(state.echoes) do
    if e.trip == state.trip.number then goto next end -- not yet: this is you
    local path = e.path
    local door = e.door and state.doors[e.door]
    if door and math.abs(pod.y - (door.row - 2) * T) < 120 and math.abs(pod.x - (door.c - 0.5) * T) < 200 then
      -- It is there when you are there, whichever way you came.
      e.at = math.max(e.at, #path - 40)
      e.goal = #path
    else
      -- The point of its way that is closest to you, and not far behind or ahead of it.
      local best, close = nil, 150 * 150
      for i = math.max(1, e.at // 1 - 30), math.min(#path, e.at // 1 + 45) do
        local x, y = unpack_point(path[i])
        local d = (x - pod.x) * (x - pod.x) + (y - pod.y) * (y - pod.y)
        if d <= close then best, close = i, d end
      end
      e.goal = best and math.min(#path, best + 6) or e.at
    end
    if e.goal > e.at then e.at = math.min(e.goal, e.at + 0.62) end
    e.there = e.at >= #path
    local i = e.at // 1
    local x, y = unpack_point(path[i])
    if i < #path then
      local x2, y2 = unpack_point(path[i + 1])
      local k = e.at - i
      x, y = x + (x2 - x) * k, y + (y2 - y) * k
    end
    e.x, e.y = x + 0.0, y + 0.0
    local dx, dy = e.x - pod.x, e.y - pod.y
    if dx * dx + dy * dy < Rules.ECHO_REACH * Rules.ECHO_REACH then shared = true end
    ::next::
  end
  if shared and not state.shared then emit("share") end
  state.shared = shared
  return shared
end

-- Finds a lost digger: they climb in, and their load comes along as far as there is room.
function Echo.rescue()
  local pod = state.pod
  for i = #state.wrecks, 1, -1 do
    local w = state.wrecks[i]
    if math.abs(w.x - pod.x) < 24 and math.abs(w.y - pod.y) < 26 then
      table.remove(state.wrecks, i)
      Echo.free(function(e) return e.wreck == w.id end)
      state.aboard[#state.aboard + 1] = { name = w.name, color = w.color, layer = Rules.layer(math.max(1, math.floor(w.y / T) + 1)) }
      pod.air = math.min(Rules.value("tank") + 0.0, pod.air + 20)
      for k, find in ipairs(w.load) do
        if not Pod.take(find, w.x, w.y) then Land.drop(find, w.x, w.y - 4, (k % 5 - 2) * 0.7) end
      end
      Fx.say(w.name .. " climbs in, with 20 seconds of air.", 200)
      Fx.spark(w.x, w.y, 14)
      emit("rescue")
    end
  end
end

return Echo
