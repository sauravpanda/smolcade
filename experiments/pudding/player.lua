-- Plays Second Helping by touch, as `--skill`:
--   idle      flings, never steers, and buys what it can
--   beginner  takes 45 in 100 chances to dive onto something, and lets go of the spoon early
--   good      takes 85 in 100 chances
--   (both judge a dive exactly and need no time to react, which people do not)
--   wild      holds and lets go at random
local Rules = require("rules")
local Course = require("course")
local Screen = require("screen")
local LOOK = { idle = 0, beginner = 0.45, good = 0.85, wild = 0 }
local R = Rules.R
local tap = "@400,120"

-- Dice of its own, so that it plays the same whether it lives in the game (fast.mjs) or not.
local dice
local function random(n)
  if not dice then
    dice = 7
    for i = 1, 60 do dice = (dice * 31 + state.course:byte(i)) % 2147483646 + 1 end
  end
  dice = (dice * 48271) % 2147483647
  if n then return dice % n + 1 end
  return dice / 2147483647
end

local function middle(x, y, w, h) return ("@%d,%d"):format(x + w // 2, y + h // 2) end

-- Would a dive from here land on something?
local tried, tapped = {}, false
local function chance(p)
  local a = Rules.GRAVITY + Rules.DIVE
  local function lands(x, y, vx)
    local below = y - p.y
    if below < 25 then return false end
    local vy = math.max(p.vy, 0)
    local t = (-vy + math.sqrt(vy * vy + 2 * a * below)) / a
    return math.abs(x + vx * t - p.x - p.vx * t) < 26
  end
  for i, g in ipairs(state.ghosts) do
    if not g.used and lands(g.x, g.y - R, g.rests and 0 or g.vx) then return "g" .. i end
  end
  for _, t in ipairs(state.things) do
    if Course.KINDS[t.kind].slam and not t.used and lands(t.x, t.y - t.h / 2, t.vx or 0) then return "t" .. t.id end
  end
end

local order = { "spoon", "wobble", "fridge", "cream", "napkin", "crust" }
function play()
  if state.mode == "ready" then tried = {}; return state.down and "none" or tap, 1 end
  if state.mode == "charge" then
    local goal = skill == "good" and 0.93 or 0.8
    if state.power >= goal then return "none", 1 end
    return tap, 1
  end
  if state.mode == "shop" then
    if state.since < 40 then return "none", 40 end
    local best, price
    for i, item in ipairs(Rules.SHOP) do
      local cost = item.cost[state.has[item.key] + 1]
      if cost and cost <= state.coins and (not best or cost < price) then best, price = i, cost end
    end
    if state.down then return "none", 12 end
    if best then return middle(Screen.row(best)), 3 end
    return middle(Screen.again()), 3
  end
  if state.mode == "won" then return "none", 36000 end
  if skill == "wild" then return random(2) == 1 and tap or "none", random(38) + 2 end
  if skill == "idle" then return "none", 15 end
  local p = state.p
  if tapped then tapped = false; return "none", 2 end
  if state.diving then return tap, 1 end
  if state.wait then return "none", 1 end
  local at = chance(p)
  if at and tried[at] == nil then tried[at] = random() < LOOK[skill] end
  if at and tried[at] then return tap, 2 end
  -- A squirt when it is low and falls onto bare ground.
  if #state.stack > 0 and p.vy >= 0 and p.y > -45 and random() < LOOK[skill] * 0.4 then tapped = true; return tap, 4 end
  if state.cream > 0 and p.vy > 1 and p.y > -60 and random() < LOOK[skill] * 0.5 then
    tapped = true
    return tap, 4
  end
  return "none", 1
end
