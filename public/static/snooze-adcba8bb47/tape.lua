-- Turning back time. Twice a second the tape keeps a copy of `state.now`. To snooze is to put back
-- the copy from half a minute ago, and to let all toys of the first try stand there as ghosts.
--
-- The tape is not in `state`: it would be most of what tests and simulated players have to copy.
-- It holds nothing but earlier values of `state.now`, so the same input still gives the same game.

local R = require("rules")
local Play = require("play")
local Tape = {}

local tape = {} -- the oldest first
local LONGEST = R.BACK // R.SNAP + 1

local function copy(value)
  if type(value) ~= "table" then return value end
  local out = {}
  for k, v in pairs(value) do out[k] = copy(v) end
  return out
end

function Tape.clear() tape = {} end
function Tape.count() return #tape end
function Tape.keep()
  local now = state.now
  if now.started and now.tick % R.SNAP == 0 and (#tape == 0 or tape[#tape].tick < now.tick) then
    tape[#tape + 1] = copy(now)
    if #tape > LONGEST then table.remove(tape, 1) end
  end
end

function Tape.can() return state.snoozes > 0 and #tape > 1 and state.over ~= "slept" and state.now.tick - tape[1].tick >= 300 end

-- Goes back. Returns the moments passed on the way, the latest first, for the pictures.
function Tape.snooze()
  local late, passed = state.now, {}
  for i = #tape, 1, -1 do passed[#passed + 1] = tape[i] end
  local now = copy(tape[1])
  local ends = now.tick + (late.tick - now.tick)
  local ghosts = {}
  -- What stood in the first try. If that try had ghosts too, they are dreamed again as well.
  for _, ghost in ipairs(late.ghosts) do ghosts[#ghosts + 1] = copy(ghost) end
  for tile = 1, R.COLUMNS * R.ROWS do
    local toy = late.toys[tile]
    if toy then
      local ghost = copy(toy)
      ghost.ghost, ghost.id = true, 0
      ghosts[#ghosts + 1] = ghost
    end
  end
  for i, ghost in ipairs(ghosts) do
    ghost.id, ghost.ends, ghost.off, ghost.ready, ghost.busy, ghost.frozen = i, ends, 0, i % 10, 0, nil
  end
  now.ghosts = ghosts
  now.last = math.max(now.last, late.last) -- names of pictures stay unique
  state.now = now
  state.over = nil
  state.snoozes, state.dreams = state.snoozes - 1, state.dreams + 1
  tape = { tape[1] }
  Play.find_ways()
  emit("snooze")
  return passed
end

return Tape
