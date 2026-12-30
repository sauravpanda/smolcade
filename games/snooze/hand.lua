-- Fingers, mouse and keys. Everything happens when the finger lets go, so a press can be aimed
-- first, or taken back by sliding off. Simulated players use `Hand.BUTTONS` to find the buttons.

local R = require("rules")
local Field = require("field")
local Play = require("play")
local Tape = require("tape")
local Hand = {}

local W, BAR = screen.w, R.BAR
local function box(x, y, w, h) return { x = x, y = y, w = w, h = h } end
local SLOT = W / 6
Hand.BUTTONS = {
  menu = box(356, 0, 44, 42),
  snooze = box(0, BAR + 61, 146, 51), early = box(146, BAR + 61, 170, 51), speed = box(316, BAR + 61, 84, 51),
  path1 = box(0, BAR, 134, 61), path2 = box(134, BAR, 134, 61), sell = box(268, BAR, 66, 61), done = box(334, BAR, 66, 61),
  bed1 = box(30, 196, 340, 78), bed2 = box(30, 280, 340, 78), bed3 = box(30, 364, 340, 78), back = box(90, 452, 220, 50),
  again = box(60, 360, 280, 50), beds = box(60, 418, 280, 50), last = box(60, 302, 280, 50),
}
local B = Hand.BUTTONS
for i = 1, 6 do B["toy" .. i] = box((i - 1) * SLOT, BAR, SLOT, 61) end

-- Which buttons can be pressed now, in order.
function Hand.live()
  if state.page == "menu" then return state.over and { "bed1", "bed2", "bed3" } or { "bed1", "bed2", "bed3", "back" } end
  if state.over then
    if state.over == "slept" then return { "last", "again", "beds" } end
    return Tape.can() and { "last", "again", "beds" } or { "again", "beds" }
  end
  if state.selected then return { "menu", "path1", "path2", "sell", "done", "snooze", "early", "speed" } end
  return { "menu", "toy1", "toy2", "toy3", "toy4", "toy5", "toy6", "snooze", "early", "speed" }
end

function Hand.button_at(x, y)
  for _, name in ipairs(Hand.live()) do
    local b = B[name]
    if x >= b.x and x < b.x + b.w and y >= b.y and y < b.y + b.h then return name end
  end
end

function Hand.say(words, seconds, bad)
  state.message, state.message_until, state.message_bad = words, state.clock + (seconds or 3) * 60, bad or false
end

-- On the first night the toys come one by one.
Hand.OPENS = { jar = 0, sock = 2, globe = 3, jack = 4, fan = 5, box = 6 }
function Hand.open(kind) return state.nights > 0 or state.now.wave >= Hand.OPENS[kind] end

local function try(ok, why)
  if not ok then
    Hand.say(why, 3, true)
    state.shake = state.clock + 14
    emit("refused")
  end
  return ok
end

local ACT = {}
Hand.ACT = ACT
function ACT.menu() state.page = "menu" end
function ACT.back() state.page = nil end
function ACT.beds() state.page = "menu" end
for i = 1, 3 do ACT["bed" .. i] = function() Hand.new_night(i) end end
function ACT.again() Hand.new_night(state.bed) end
function ACT.last()
  if state.over == "slept" then
    state.over, state.endless = nil, true
    Hand.say("Sunday! No alarm will come, only more noise.", 5)
    Play.next_wave()
  else
    ACT.snooze()
  end
end
function ACT.snooze()
  if state.snoozes <= 0 then return try(false, "No snoozes are left tonight.") end
  if not Tape.can() then return try(false, "Too early. There is nothing to dream again.") end
  state.selected, state.press = nil, nil
  state.passed_from = state.now.tick
  Hand.rewind(Tape.snooze())
end
function ACT.early()
  if not state.now.started then return try(false, "First set down a toy.") end
  if not Play.more_waves() then return try(false, "This is the last wave.") end
  Play.next_wave(true)
end
function ACT.speed() state.speed = state.speed % 3 + 1 end
function ACT.done() state.selected = nil end
function ACT.sell()
  Play.sell(state.selected)
  state.selected = nil
end
for path = 1, 2 do ACT["path" .. path] = function() try(Play.better(state.selected, path)) end end
for i, kind in ipairs(R.TOYS) do
  ACT["toy" .. i] = function()
    if not Hand.open(kind) then return try(false, "The " .. R.TOY[kind].name:lower() .. " comes with wave " .. Hand.OPENS[kind] .. ".") end
    state.tool = kind
    Hand.say(R.TOY[kind].name .. ". " .. R.TOY[kind].about, 5)
  end
end

local function let_go(press)
  if press.button then
    if Hand.button_at(press.x, press.y) == press.button then
      emit("button")
      ACT[press.button]()
    end
    return
  end
  local tile = press.tile and Field.at(press.x, press.y)
  if not tile or state.page or state.over then return end
  if state.now.toys[tile] then
    state.selected = state.selected ~= tile and tile or nil
  elseif state.selected and press.moved < 8 and press.selected then
    state.selected = nil -- a tap beside a selected toy only lets go of it
  else
    state.selected = nil
    if try(Play.build(state.tool, tile)) then state.built = (state.built or 0) + 1 end
  end
end

function Hand.read()
  local x, y = input.pointer()
  local press = state.press
  if x then
    if not press then
      press = { x = x, y = y, sx = x, sy = y, moved = 0, button = Hand.button_at(x, y), selected = state.selected ~= nil }
      if not press.button then press.tile = Field.at(x, y) end
      state.press = press
    end
    press.moved = math.max(press.moved, math.abs(x - press.sx) + math.abs(y - press.sy))
    press.x, press.y = x, y
    if press.tile then
      local tile = Field.at(x, y)
      if tile ~= press.over then
        press.over = tile
        press.why, Hand.preview = nil, nil
        if tile and not state.now.toys[tile] then press.why, Hand.preview = Play.refuses(tile) end
      end
    end
  elseif press then
    state.press = nil
    let_go(press)
  end
  if not state.page and not state.over then
    if input.pressed("a") then ACT.early() end
    if input.pressed("b") then ACT.speed() end
  end
end

return Hand
