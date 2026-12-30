-- Five More Minutes: morning noises climb onto the bed, and toys keep them from the sleeper.
-- Toys are walls too, so they also decide the way. And a snooze turns back half a minute.
--
-- The files, each using only those before it: rules (all numbers), field (patches and ways), waves
-- (what comes when), play (the night), tape (turning back time), hand (fingers and buttons), art
-- and looks (the pictures), screen (bars and words), and here the game itself.

local R = require("rules")
local Field = require("field")
local Play = require("play")
local Tape = require("tape")
local Hand = require("hand")
local Looks = require("looks")
local Screen = require("screen")

Play.show = Looks.show
function Looks.ways() return Play.ways end

function Hand.new_night(bed)
  state.nights = state.nights + 1
  state.page, state.selected, state.press, state.endless, state.rewind = nil, nil, nil, nil, nil
  Tape.clear()
  Play.start(bed)
  Looks.new_bed()
  Hand.say(R.BEDS[bed].name .. ". " .. R.BEDS[bed].about, 5)
end

local passed -- the moments that a snooze passes on its way back
function Hand.rewind(moments)
  passed = moments
  state.rewind = #moments
end

-- What tests may use. They cannot see local names.
snooze = { rules = R, field = Field, play = Play, tape = Tape, hand = Hand, looks = Looks, screen = Screen }

state.nights, state.clock, state.speed, state.tool = 0, 0, 1, "jar"
state.message, state.message_until = "", 0
Play.start(1)
Looks.new_bed()

function update()
  state.clock = state.clock + 1
  if state.rewind then
    -- Everything runs backwards for a second.
    Looks.draw(passed[#passed - state.rewind + 1], true)
    state.rewind = state.rewind - 1
    if state.rewind <= 0 then
      state.rewind, passed = nil, nil
      Looks.clear()
    end
    Screen.draw()
    return
  end
  -- Waiting draws random numbers, so the moment of the first tap decides the night.
  if not state.now.started and state.nights == 0 then
    math.random()
    if not state.woken and input.pointer() then
      state.woken = true
      state.plan = require("waves").plan()
    end
  end
  Hand.read()
  if state.rewind then return end
  if not state.page then
    for _ = 1, state.speed do
      Play.step()
      Tape.keep()
    end
  end
  Looks.preview = Hand.preview
  Looks.draw(state.now)
  Screen.draw()
end
