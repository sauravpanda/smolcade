-- Takes the place of fx.lua when many games are measured. See blind.lua.
local Fx = {}
local function nothing() end
for _, name in ipairs({ "crumble", "dust", "spark", "flame", "splash", "exhaust", "pop" }) do Fx[name] = nothing end
function Fx.say(text, time) state.line, state.line_time = text, time or 170 end
function Fx.tick()
  if state.line_time > 0 then state.line_time = state.line_time - 1 end
  state.shake = 0
end
return Fx
