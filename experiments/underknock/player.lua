-- Plays Underknock with the arrow keys and the two buttons. It sees what a person sees: what lies in
-- the light of the lamp and the echoes, and what a knock showed. `skill` is one of
--   careful  turns home early, buys air first, goes for lost diggers
--   greedy   turns home at the last moment, often too late
--   poor     looks only a few cells around, reacts late, sometimes presses the wrong way
--   average  between careful and greedy
local Rules = require("rules")
local T, W, H = Rules.T, Rules.W, Rules.DEPTH

local HOW = {
  careful = { margin = 1.35, spare = 9, sight = 1.0, wrong = 0, knocks = true, rest = 90, slow = 1 },
  average = { margin = 1.18, spare = 5, sight = 0.9, wrong = 0.004, knocks = true, rest = 150, slow = 2 },
  greedy = { margin = 1.02, spare = 1, sight = 1.0, wrong = 0, knocks = true, rest = 40, slow = 1 },
  poor = { margin = 1.12, spare = 1, sight = 0.55, wrong = 0.03, knocks = false, rest = 300, slow = 4 },
}
local how = HOW[skill ~= "" and skill or "average"] or HOW.average
local LIKES = {
  careful = { "tank", "hold", "drill", "rotor", "crown", "cool", "balloon", "hard" },
  average = { "drill", "tank", "hold", "rotor", "crown", "balloon", "cool", "hard" },
  greedy = { "hold", "drill", "tank", "rotor", "balloon", "crown", "hard", "cool" },
  poor = { "hard", "hold", "drill", "tank", "crown", "rotor", "balloon", "cool" },
}
local likes = LIKES[skill ~= "" and skill or "average"] or LIKES.average

local number = 7
local function chance(p)
  number = number * 48271 % 2147483647
  return number / 2147483647 < p
end

local function at(c, r) return (r - 1) * W + c end
local function kind(c, r)
  if c < 1 or c > W or r > H then return Rules.WALL end
  if r < 1 then return Rules.OPEN end
  return string.byte(state.kind[r], c) - 48
end
local function get(rows, i) return string.byte(rows[(i - 1) // W + 1], (i - 1) % W + 1) - 48 end
local function value(id) return Rules.BY_ID[id].now[state.has[id] + 1] end
local function climb() return value("rotor") * (1 - 0.42 * #state.pod.load / 20) end

local seen = {} -- finds that were shown
local seen_seed
local path, step = nil, 1
local mode, resting, last_knock, trip = "down", 0, 0, 0
local target_wreck

local looked = 0
local function look()
  if state.time - looked < 8 and state.time >= looked then return end
  looked = state.time
  if seen_seed ~= state.seed then seen, seen_seed = {}, state.seed end
  local pod = state.pod
  local r = math.max(1, pod.y // T + 1)
  local lamps = { { pod.x, pod.y, Rules.LAYERS[Rules.layer(r)].lamp * 0.8 * how.sight } }
  for _, e in ipairs(state.echoes) do lamps[#lamps + 1] = { e.x, e.y, 100 } end
  if how.knocks then
    for _, k in ipairs(state.knocks) do if k.time < 150 then lamps[#lamps + 1] = { k.x, k.y, Rules.KNOCK_REACH * T } end end
  end
  for _, l in ipairs(lamps) do
    local reach = math.floor(l[3] / T) + 1
    local c0, r0 = l[1] // T + 1, l[2] // T + 1
    for y = math.max(1, r0 - reach), math.min(H, r0 + reach) do
      for x = math.max(1, c0 - reach), math.min(W, c0 + reach) do
        local dx, dy = (x - 0.5) * T - l[1], (y - 0.5) * T - l[2]
        if dx * dx + dy * dy < l[3] * l[3] and get(state.find, at(x, y)) > 0 then seen[at(x, y)] = true end
      end
    end
  end
end

-- The cheapest ways from the pod to the cells around it, in ticks.
local function ways(c0, r0, top, bottom, only_open)
  local cost, from, done = { [at(c0, r0)] = 0 }, {}, {}
  local buckets, most = { [0] = { at(c0, r0) } }, 0
  local dig = Rules.LAYERS[Rules.layer(math.max(1, r0))].hard / value("drill")
  local b = 0
  while b <= most do
    local list = buckets[b]
    while list and #list > 0 do
      local i = table.remove(list)
      if not done[i] then
        done[i] = true
        local c, r = (i - 1) % W + 1, (i - 1) // W + 1
        for d = 1, 4 do
          local x, y = c + (d == 2 and 1 or d == 3 and -1 or 0), r + (d == 1 and 1 or d == 4 and -1 or 0)
          if x >= 1 and x <= W and y >= top and y <= bottom then
            local k = kind(x, y)
            local n
            if k == Rules.OPEN then
              n = 11
              if y >= 1 then
                if get(state.gas, at(x, y)) >= 2 then n = n + 60 end
                if get(state.water, at(x, y)) >= 3 then n = n + 10 end
              end
            elseif not only_open and (k == Rules.EARTH or k == Rules.EMBER) and (d ~= 4 or state.has.crown > 0) then
              n = math.floor(dig) + 6 + (k == Rules.EMBER and 200 or 0)
              -- Bad to dig below a stone that falls, if it can be seen.
              if kind(x, y - 1) == Rules.LOOSE and how.sight > 0.8 then n = n + 25 end
            end
            local j = at(x, y)
            if n and not done[j] and (not cost[j] or b + n < cost[j]) then
              cost[j], from[j] = b + n, i
              buckets[b + n] = buckets[b + n] or {}
              table.insert(buckets[b + n], j)
              if b + n > most then most = b + n end
            end
          end
        end
      end
    end
    b = b + 1
  end
  return cost, from
end

local function trace(from, i)
  local back, way = i, {}
  while back do
    table.insert(way, 1, back)
    back = from[back]
  end
  return way
end

local function home_need()
  local pod = state.pod
  local r = pod.y // T + 1
  local heat = r >= 133 and (state.has.cool > 0 and 1.1 or 1.7) or 1
  return pod.y / climb() / 60 * heat
end

local function worst_in_hold()
  local worst
  for _, id in ipairs(state.pod.load) do
    if id < Rules.FIRST_KEEP then worst = math.min(worst or 99999, Rules.FINDS[id].worth) end
  end
  return worst or 99999
end

local function deepest_open()
  -- Where to go: as deep as leaves enough air to look around and come back.
  local tank = value("tank")
  local share = ({ careful = 0.30, average = 0.36, greedy = 0.42, poor = 0.4 })[skill] or 0.36
  local rows = math.floor(tank * share * 60 * value("rotor") / T)
  return math.max(6, rows)
end

local avoid = {} -- places that led nowhere
local picked, picked_trip = {}, 0 -- how often it set out for a cell on this trip, which makes the cell less attractive
local function plan()
  local pod = state.pod
  if state.trip.number ~= picked_trip then picked, picked_trip = {}, state.trip.number end
  local c, r = pod.x // T + 1, math.max(1, pod.y // T + 1)
  c, r = math.floor(c), math.floor(r)
  local cost, from = ways(c, r, math.max(1, r - 7), math.min(H, r + 9))
  local full = #pod.load >= value("hold")
  local floor_worth = full and worst_in_hold() * 1.3 or 0
  local best, score
  local deep = deepest_open()
  local layer = Rules.layer(r)
  local usual = Rules.FINDS[(layer - 1) * 3 + 1].worth
  local function offer(i, worth)
    if not cost[i] then return end
    if worth <= floor_worth then return end
    for _, a in ipairs(avoid) do
      if math.abs((i - 1) % W + 1 - a[1]) < 5 and math.abs((i - 1) // W + 1 - a[2]) < 5 and worth < 100000 then return end
    end
    -- On the way down, cheap things are left where they are.
    if r < deep - 8 and worth < Rules.FINDS[(Rules.layer(math.min(168, deep)) - 1) * 3 + 1].worth * 0.7 and #state.pod.load >= value("hold") // 2 then return end
    local s = worth / (cost[i] + 45) / (1 + (picked[i] or 0) * 0.3)
    if not score or s > score then best, score = i, s end
  end
  for i in pairs(seen) do
    if get(state.find, i) > 0 then
      local y = (i - 1) // W + 1
      if y >= r - 7 and y <= r + 9 and kind((i - 1) % W + 1, y) ~= Rules.STONE then offer(i, Rules.FINDS[get(state.find, i)].worth) end
    else seen[i] = nil end
  end
  for _, l in ipairs(state.loose) do
    local x, y = math.floor(l.x // T + 1), math.floor(l.y // T + 1)
    if y >= 1 and math.abs(y - r) < 7 and math.abs(x - c) < 7 and (l.wait or 0) <= 0 then offer(at(x, y), Rules.FINDS[l.find].worth) end
  end
  -- A lost digger is worth a detour, and a door more than that.
  for _, w in ipairs(state.wrecks) do
    local x, y = math.floor(w.x // T + 1), math.max(1, math.floor(w.y // T + 1))
    if math.abs(y - r) <= 7 then
      local sum = Rules.THANKS[Rules.layer(y)]
      for _, id in ipairs(w.load) do sum = sum + Rules.FINDS[id].worth end
      offer(at(x, y), sum + 100000)
    end
  end
  if best and (not (score < usual / 900) or full) then picked[best] = (picked[best] or 0) + 1 return trace(from, best) end
  if full then return nil end
  -- Otherwise deeper: towards the door, or a lost digger, or just down.
  local goal_c, goal_r = nil, r + 6
  for _, w in ipairs(state.wrecks) do
    local y = w.y // T + 1
    if y > r and y < deep + 15 then goal_c, goal_r = math.floor(w.x // T + 1), math.min(goal_r, math.floor(y)) end
  end
  for _, d in ipairs(state.doors) do
    if d.shut and r > d.row - 14 and r < d.row then goal_c, goal_r = d.c, d.row - 1 break end
    if not d.shut and r >= d.row - 14 and r < d.row + 3 then goal_c, goal_r = d.c, d.row + 3 break end
  end
  if not goal_c and r >= deep then
    -- Deep enough: look sideways.
    goal_r = r + 1
    goal_c = (state.trips % 2 == 0) and c + 5 or c - 5
    if goal_c < 2 or goal_c > W - 1 then goal_r, goal_c = r + 4, nil end
  end
  local pick, low
  for i, n in pairs(cost) do
    local x, y = (i - 1) % W + 1, (i - 1) // W + 1
    local away = math.abs(y - goal_r) * 40 + (goal_c and math.abs(x - goal_c) * 30 or 0) + n * 0.45 + i * 0.0001 + (picked[i] or 0) * 25
    if not low or away < low then pick, low = i, away end
  end
  if pick == at(c, r) then return nil end
  picked[pick] = (picked[pick] or 0) + 1
  return trace(from, pick)
end

local function way_home()
  local pod = state.pod
  local c, r = math.floor(pod.x // T + 1), math.max(1, math.floor(pod.y // T + 1))
  local cost, from = ways(c, r, 1, math.min(H, r + 6), state.has.crown == 0)
  local best
  for x = 1, W do
    local i = at(x, 1)
    if cost[i] and (not best or cost[i] < cost[best]) then best = i end
  end
  if best then return trace(from, best), cost[best] end
end

-- Holds what brings the pod from its cell to the next one of the path.
local function follow()
  local pod = state.pod
  if state.dig then return ({ down = "down", up = "up", left = "left", right = "right" })[state.dig.aim], math.max(1, state.dig.need - state.dig.time) end
  local c, r = math.floor(pod.x // T + 1), math.floor(pod.y // T + 1)
  if r < 1 then
    if mode == "home" then return "up", 4 end
    local first = path and path[1]
    local x = first and ((first - 1) % W + 1 - 0.5) * T or pod.x
    if math.abs(x - pod.x) > 5 then return x > pod.x and "right" or "left", 1 end
    return "down", 3
  end
  -- Find where on the path it is.
  local here
  for i = math.max(1, step - 2), math.min(#path, step + 4) do if path[i] == at(c, r) then here = i end end
  if not here then path = nil return nil end
  step = here
  local nxt = path[here + 1]
  if not nxt then
    path = nil
    if mode == "home" then return "up", 4 end
    return nil
  end
  local x, y = (nxt - 1) % W + 1, (nxt - 1) // W + 1
  local mid = (c - 0.5) * T
  local off = pod.x - mid
  local keys = {}
  if y ~= r then
    if math.abs(off) > 4.5 then keys[1] = off > 0 and "left" or "right" end
    if y < r then keys[#keys + 1] = "up" elseif math.abs(off) <= 4.5 then keys = { "down" } end
    local far = 2
    if #keys == 1 and math.abs(off) <= 4.5 then far = 4 end
    return table.concat(keys, "+"), far
  end
  keys[1] = x > c and "right" or "left"
  if pod.y > r * T - 12.5 and kind(x, r) == Rules.OPEN and not pod.grounded then keys[2] = "up"
  elseif pod.y < (r - 1) * T + 12 then return "none", 1 end
  if not pod.grounded and pod.vy > 0.8 and pod.y > r * T - 17 then keys[2] = "up" end
  return table.concat(keys, "+"), 1
end

local pressed = false
local function press(button)
  -- A press needs a moment without it before.
  pressed = not pressed
  if pressed then return "none", 2 end
  return button, 2
end

local function shop()
  if resting < how.rest then resting = resting + 4 return "none", 4 end
  local want
  local seen_cost = 1e9
  for rank, id in ipairs(likes) do
    for n, u in ipairs(Rules.UPGRADES) do
      if u.id == id then
        local cost = u.cost[state.has[id] + 1]
        -- What is cheap comes first, and what it likes counts as cheaper.
        if cost and cost <= state.money and cost * (0.55 + rank * 0.15) < seen_cost then want, seen_cost = n, cost * (0.55 + rank * 0.15) end
      end
    end
  end
  if not want then resting = 0 mode = "down" path = nil return press("down") end
  if state.pick == want then return press("a") end
  return press("right")
end

local stuck, sx, sy = 0, 0, 0
local last_new, new_trip, new_time = -1, 0, 0
function play()
  local phase = state.phase
  if phase == "wait" then return "down", 3 end
  if phase == "shop" then return shop() end
  if phase == "lost" then
    path, mode, resting = nil, "down", 0
    if state.phase_time > 90 then return press("down") end
    return "none", 10
  end
  if phase ~= "dig" then return "none", 6 end
  if state.trip.number ~= trip then trip, path, mode, stuck = state.trip.number, nil, "down", 0 end
  look()
  local pod = state.pod
  if chance(how.wrong) then return ({ "left", "right", "down", "up" })[1 + math.floor(number % 4)], 6 + number % 14 end

  -- Nobody goes to and fro for 40 seconds without anything new, or looks at the same place again.
  local now = (state.trip.deepest // 60 * 1000 + state.cells) * 100 + #pod.load
  if now ~= last_new or state.trip.number ~= new_trip then last_new, new_trip, new_time = now, state.trip.number, state.time
  elseif mode == "down" and state.time - new_time > 2400 then
    avoid[#avoid + 1] = { pod.x // T + 1, pod.y // T + 1 }
    mode, path = "home", nil
  end

  -- A door: knock when all echoes are there.
  if state.trip.kept then mode = "home" end
  for n, d in ipairs(state.doors) do
    if d.shut and math.abs(pod.x - (d.c - 0.5) * T) < 80 and pod.y > (d.row - 3) * T and pod.y < d.row * T then
      if d.opens then return "none", 10 end
      if d.time == 0 and state.trip.kept ~= n then return press("a") end
    end
  end
  if state.doors[2].row < pod.y // T then return "down", 5 end

  -- Is it time to go home?
  local shared = state.shared and 0.6 or 1
  local need = home_need()
  if mode ~= "home" and pod.y > 60 and pod.air < need * how.margin * shared + how.spare then mode, path = "home", nil end
  if mode ~= "home" and #pod.load >= value("hold") and not path then
    if pod.balloon and #pod.load > 0 and state.has.balloon > 0 then return press("b") end
  end
  if math.abs(pod.x - sx) + math.abs(pod.y - sy) < 1 and not state.dig then stuck = stuck + 1 else stuck = 0 end
  sx, sy = pod.x, pod.y
  if stuck > 40 then
    stuck, path = 0, nil
    return ({ "left", "right", "up", "down" })[1 + state.time % 4], 15
  end
  if how.knocks and mode ~= "home" and state.time - last_knock > 420 and pod.y > 240 and pod.air > need * 1.5 + 8 and not state.dig then
    last_knock = state.time
    return "a", 2
  end
  -- Out of air soon: throw things out to climb faster.
  if mode == "home" and #pod.load > 0 and pod.air < need * 0.85 and pod.y > 200 then return press("b") end
  if not path then
    if mode == "down" then
      path, step = plan(), 1
      if not path then mode = "home" end
    end
    if mode == "home" then
      path, step = way_home(), 1
      if not path then
        if pod.y < 30 then return "up", 4 end
        return ({ "left", "right" })[1 + (state.time // 40) % 2], 10 -- shut in
      end
    end
  end
  local held, ticks = follow()
  if not held then return "none", 1 end
  if pod.hurt > 45 then path = nil end
  return held, math.max(1, ticks)
end
