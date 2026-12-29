-- Plays the real game by touch: chooses two bots and an arena, taps FIGHT and watches.
-- `skill` is "left,right,arena" and maybe the ticks to wait first, which changes the seed.
local Bots = require("bots")
local left, right, arena, wait = skill:match("^([%w_]+),([%w_]+),(%d+),?(%d*)$")
local queue = {}

local function tap(name)
  queue[#queue + 1] = function()
    local e = entities[name]
    return "@" .. math.floor(e.x + e.w / 2) .. "," .. math.floor(e.y + e.h / 2), 2
  end
  queue[#queue + 1] = function() return "none", 2 end
end
local function card(id)
  if id == "you" then return "card1" end
  for i, other in ipairs(Bots.files) do if other == id then return "card" .. i + 1 end end
end

queue[1] = function() return "none", 2 + (tonumber(wait) or 0) end
tap(card(left)) -- after this the next card is for the other side
tap(card(right))
for _ = 2, tonumber(arena) do tap("small_top") end
tap("button_fight")

function play()
  local next = table.remove(queue, 1)
  if next then return next() end
  return "none", 60
end
