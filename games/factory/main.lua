-- Wickwork: a small factory game. Dig, melt and join until the lighthouse shines.
--
-- The files, each using only those before it: rules (all numbers), flow (belts and machines),
-- works (the map and building), art and looks (the pictures), screen (bars and words), hand
-- (taps and drags), and here the game itself. All that changes is in `state`.

local R = require("rules")
local Flow = require("flow")
local Works = require("works")
local Looks = require("looks")
local Screen = require("screen")
local Hand = require("hand")

local function new_game()
  Works.start()
  Looks.draw_map()
  Screen.start()
  state.tool = "digger"
end

local WAIT = 45 -- so that the last tap of building does not close the words at once

local function run()
  state.tick = state.tick + 1
  Hand.read()
  local events = Flow.step()
  for _, good in ipairs(events.delivered) do
    Works.deliver(good.kind)
    Screen.pop(good.tile, good.kind)
    emit("deliver")
  end
  local goal = Works.check_goal()
  if goal then
    emit("goal")
    if state.goal > #R.GOALS then
      state.phase, state.wait, state.press, state.stroke, state.selected, state.tool = "won", WAIT, nil, nil, nil, nil
      local count = 0
      for _, kind in ipairs(R.GOODS) do count = count + state.delivered[kind] end
      emit("win")
      Screen.words("THE LIGHT IS LIT", "The fog lifts, and every boat finds its way home.",
        "You did it in " .. Screen.time() .. " and sent " .. count .. " goods.", "Tap to build on.")
    else
      local opens = goal.opens
      local more = opens == "faster" and "You can now make machines FASTER."
        or opens and "New: the " .. R.MACHINES[opens].name:lower() .. "."
        or "A new lamp shines on the water."
      Screen.say("Goal reached! +" .. goal.pays .. " coins. " .. more, 6)
    end
  end
end

-- What tests may use. They cannot see local names.
wickwork = { rules = R, flow = Flow, works = Works, screen = Screen, looks = Looks }

new_game()
state.phase, state.wait, state.idle = "title", 0, 0
Screen.words("WICKWORK", "Fog lies over the bay. Make light!", "Dig wax, sand and ore. Turn them into lamps,",
  "and send them to the pier until the lighthouse shines.", "Drag to lay belts. Tap to build.", "Tap to begin.")

function update()
  if state.phase == "playing" then
    run()
  else
    -- Waiting draws random numbers, so the moment of the first tap decides the map.
    math.random()
    state.idle, state.wait = state.idle + 1, math.max(0, state.wait - 1)
    if input.pointer() and state.wait == 0 then
      state.holding = true
    elseif state.holding and not input.pointer() then
      state.holding = nil
      if state.phase == "title" then new_game() end
      state.phase = "playing"
      Screen.words()
    end
  end
  Looks.draw()
  Screen.draw()
end
