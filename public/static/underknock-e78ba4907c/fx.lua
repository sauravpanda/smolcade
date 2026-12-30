-- Dust, sparks and words. They only decorate: no rule looks at them.
local Fx = {}
local MOST = 70

-- Random numbers of their own, so that a spark more or less does not change the game.
local function luck()
  state.fx_luck = state.fx_luck * 48271 % 2147483647
  return state.fx_luck / 2147483647
end

local function add(kind, x, y, vx, vy, time)
  local bits = state.bits
  state.bit = state.bit % MOST + 1
  bits[state.bit] = { kind = kind, x = x, y = y, vx = vx, vy = vy, time = time, long = time }
end
local function wide(n) return (luck() - 0.5) * 2 * n end

function Fx.crumble(x, y, layer, n)
  for _ = 1, n do add(layer, x + wide(12), y + wide(12), wide(1.5), -luck() * 1.8, 22 + math.floor(luck() * 18)) end
end
function Fx.dust(x, y, n) for i = 1, n do add(6, x + wide(8), y - 2, wide(1.8), -luck() * 0.6, 24 + i) end end
function Fx.spark(x, y, n) for i = 1, n do add(7, x + wide(5), y + wide(5), wide(1.4), wide(1.4), 18 + i) end end
function Fx.flame(x, y, n) for i = 1, n do add(8, x + wide(9), y + wide(9), wide(1.1), -luck() * 2, 20 + i) end end
function Fx.splash(x, y, n) for i = 1, n do add(9, x + wide(9), y, wide(1.6), -1 - luck(), 20 + i) end end
function Fx.exhaust(x, y) add(10, x + wide(3), y, wide(0.4), 1.2 + luck(), 16) end

function Fx.pop(x, y, text, color)
  local pops = state.pops
  if #pops >= 5 then table.remove(pops, 1) end
  -- Two at once must not cover each other.
  for _, p in ipairs(pops) do if math.abs(p.y - y) < 12 and p.time > 40 then y = p.y - 13 end end
  pops[#pops + 1] = { x = x, y = y, text = text, color = color, time = 60 }
end
function Fx.say(text, time) state.line, state.line_time = text, time or 170 end

function Fx.tick()
  for i = 1, MOST do
    local b = state.bits[i]
    if b and b.time > 0 then
      b.time = b.time - 1
      b.x, b.y = b.x + b.vx, b.y + b.vy
      if b.kind ~= 7 and b.kind ~= 8 and b.kind ~= 6 then b.vy = b.vy + 0.13 end
      b.vx = b.vx * 0.96
    end
  end
  for i = #state.pops, 1, -1 do
    local p = state.pops[i]
    p.time, p.y = p.time - 1, p.y - 0.45
    if p.time <= 0 then table.remove(state.pops, i) end
  end
  if state.line_time > 0 then state.line_time = state.line_time - 1 end
  state.shake = state.shake > 0.3 and state.shake * 0.86 or 0
end

return Fx
