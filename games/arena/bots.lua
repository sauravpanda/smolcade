-- Runs bots. A bot sees nothing of the game but its view: while it runs, the global table is
-- empty, and unknown names lead to `tools`.
local Rules = require("rules")
local Bots = {}

-- To add a bot, put its file `bot_name.lua` next to this one and its name in this list.
Bots.files = { "simmer", "potlid", "whistler", "drizzle", "percolator", "earl", "teaspoon" }

Bots.LOST_TURNS = 10 -- so many lose the match
local TEXT = 90 -- longest message of a bot, in letters

local G = _G
local real_pcall, real_xpcall, real_require, real_print = pcall, xpcall, require, print
local rawset, rawget, type, tostring, error, pairs, ipairs = rawset, rawget, type, tostring, error, pairs, ipairs
local setmetatable, getmetatable = setmetatable, getmetatable
local floor, huge = math.floor, math.huge
local find, gsub, sub = string.find, string.gsub, string.sub

-- What went wrong, in letters that every font has. The engine wants valid text in `state`.
local function plain(text, longest)
  if type(text) ~= "string" then text = type(text) == "number" and tostring(text) or "an error that is a " .. type(text) end
  text = gsub(gsub(text, "[^ -~]+", " "), "^bot_%w+%.lua:", "line ")
  if #text > (longest or TEXT) then text = sub(text, 1, (longest or TEXT) - 2) .. ".." end
  return text
end

---- What a bot can use

local dice, lines -- of the bot that runs
local function random(lo, hi)
  if not dice then error("math.random() works only in think()", 2) end
  local value = Rules.random(dice)
  if lo == nil then return value end
  if hi == nil then lo, hi = 1, lo end
  if type(lo) ~= "number" or type(hi) ~= "number" then error("math.random(lo, hi) needs numbers", 2) end
  lo, hi = floor(lo), floor(hi)
  if hi < lo then error("math.random(lo, hi) needs lo <= hi", 2) end
  return lo + floor(value * (hi - lo + 1))
end

local show
-- `show` runs while the global table is empty.
do
  local select, concat = select, table.concat
  show = function(...)
    local parts = { ... }
    for i = 1, select("#", ...) do parts[i] = tostring(parts[i]) end
    if lines and #lines < 5 then lines[#lines + 1] = concat(parts, " ") end
  end
end

local function copy(from, without)
  local result = {}
  for name, value in pairs(from) do result[name] = value end
  for _, name in ipairs(without) do result[name] = nil end
  return result
end

-- Left out: what could work for ever inside one call, where the engine does not count.
local SLOW = { "rep", "find", "match", "gmatch", "gsub", "dump", "pack", "unpack", "packsize" }
local texts = copy(string, SLOW)

-- Each bot gets its own copies, so that none can change those of another.
local function tools()
  local own = {
    math = copy(math, { "randomseed" }), string = copy(string, SLOW), table = copy(table, { "move" }), utf8 = copy(utf8, {}),
    pairs = pairs, ipairs = ipairs, type = type, tostring = tostring, tonumber = tonumber, select = select,
    error = error, assert = assert, print = show,
  }
  own.math.random = random
  return own
end

---- Going in and out

local names, values = {}, {}
local inside, outside = {}, getmetatable(G)
local letters = getmetatable("")
local all_texts = letters.__index

-- Which names there are. Finding them takes long, so it is not done each time.
local function look_around()
  names = {}
  for name in pairs(G) do names[#names + 1] = name end
end

local function enter(own)
  for i = 1, #names do values[i] = rawget(G, names[i]) end
  inside.__index = function(_, name)
    local tool = own[name]
    if tool ~= nil then return tool end
    error("a bot has no `" .. tostring(name) .. "`. What it may know is in view, and its own values need `local` or view.memory", 2)
  end
  inside.__newindex = function(_, name)
    error("write `local " .. tostring(name) .. "`, or keep the value in view.memory", 2)
  end
  setmetatable(G, inside)
  letters.__index = texts
  for i = 1, #names do rawset(G, names[i], nil) end
end

-- Can run twice, in case the first time was cut short.
local function leave()
  for i = 1, #names do rawset(G, names[i], values[i]) end
  letters.__index = all_texts
  setmetatable(G, outside)
  dice = nil
end

-- Calls f(...) as a bot. The caller does the rest of its work within another pcall.
local function as_bot(own, f, ...)
  enter(own)
  local ok, result = real_pcall(f, ...)
  leave()
  return ok, result
end

---- Loading

Bots.known = {} -- by id: name, about, look, think, broken
local own_tools = {}

local function accept(id, bot)
  local broken
  if type(bot) ~= "table" then broken = "the file must end with `return { name = ..., think = ... }`"
  elseif type(bot.think) ~= "function" then broken = "it has no function `think`"
  elseif type(bot.name) ~= "string" or bot.name == "" then broken = "it has no `name`" end
  if broken then bot = {} end
  Bots.known[id] = {
    id = id, broken = broken, think = bot.think, name = plain(bot.name or id, 12),
    about = type(bot.about) == "string" and plain(bot.about, 60) or "", look = type(bot.look) == "string" and bot.look or nil,
  }
end

-- For tests: a bot without a file.
function Bots.add(id, bot)
  own_tools[id] = tools()
  accept(id, bot)
end

-- Only possible while the game loads, like every require.
function Bots.load()
  look_around()
  for _, id in ipairs(Bots.files) do
    if not Bots.known[id] then
      own_tools[id] = tools()
      local ok, bot = as_bot(own_tools[id], real_require, "bot_" .. id)
      accept(id, ok and bot or nil)
      if not ok then
        Bots.known[id].broken = plain(bot)
        real_print("bot_" .. id .. ".lua does not work: " .. tostring(bot))
      end
    end
  end
end

---- Thinking

local FIELDS = { move = true, aim = true, act = true }
local ACTS = { shoot = true, shield = true, dash = true }

local function pair(value, name, example)
  if value == nil then return end
  if type(value) ~= "table" then error(name .. " must be a pair like " .. example .. ", got a " .. type(value), 0) end
  local x, y = value[1], value[2]
  if type(x) ~= "number" or type(y) ~= "number" then error(name .. " must have two numbers, like " .. example, 0) end
  if x ~= x or y ~= y or x == huge or y == huge or x == -huge or y == -huge then error(name .. " is not a finite number", 0) end
  return { x + 0.0, y + 0.0 }
end

-- The answer of a bot, checked and copied.
local function checked(answer)
  if type(answer) ~= "table" then error("think() must return a table like { act = \"shoot\" }, got " .. type(answer), 0) end
  for name in pairs(answer) do
    if not FIELDS[name] then error("the answer has an unknown field `" .. tostring(name) .. "`. It can have move, aim and act", 0) end
  end
  if answer.act ~= nil and not ACTS[answer.act] then
    error("act must be \"shoot\", \"shield\" or \"dash\", got " .. tostring(answer.act), 0)
  end
  return { move = pair(answer.move, "move", "{ 1, 0 }"), aim = pair(answer.aim, "aim", "{ 100, 0 }"), act = answer.act }
end

local memories, matches = {}, {} -- by side

local function lost(match, side, message)
  local own = match.sides[side]
  message = plain(message)
  if find(message, "ran too long", 1, true) then
    own.failed = "thought for too long"
  elseif find(message, "overflow", 1, true) or find(message, "of memory", 1, true) then
    message = "used too much memory" -- where exactly differs between computers
  end
  own.lost_turns = own.lost_turns + 1
  own.problem = own.failed or message
  own.next = {}
  if own.lost_turns >= Bots.LOST_TURNS then own.failed = "lost " .. Bots.LOST_TURNS .. " turns" end
  Rules.note(match, "lost turn", side)
  if own.lost_turns == 1 or own.failed then real_print(own.bot .. ": " .. own.problem) end
end

-- Asks the bot of one side what to do next. Must be the last thing in a tick, as in
-- `return Bots.think(match, side)`: a bot that works for ever uses up all of the tick's work.
function Bots.think(match, side)
  local own = match.sides[side]
  local bot = Bots.known[own.bot]
  if own.failed then return end
  if not bot or bot.broken then
    own.problem = bot and bot.broken or "there is no such bot"
    own.failed = "does not work"
    return
  end
  if matches[side] ~= match then
    matches[side], memories[side] = match, {}
    look_around()
  end
  return real_xpcall(function()
    local view = Rules.view(match, side)
    if not view then return end
    view.memory = memories[side]
    dice, lines = own.dice, {}
    local ok, answer = as_bot(own_tools[own.bot], bot.think, view)
    if ok then ok, answer = real_pcall(checked, answer) end
    if type(view.memory) == "table" then memories[side] = view.memory end
    for _, line in ipairs(lines) do real_print(own.bot .. " says: " .. plain(line, 200)) end
    if ok then own.next = answer else lost(match, side, answer) end
  end, function(message)
    leave()
    lost(match, side, message)
  end)
end

return Bots
