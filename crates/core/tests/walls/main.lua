-- Random walks among random walls, at positions that binary numbers cannot hold
-- exactly. `move` must never jump, end inside a wall or stop without a reason.
local DECIMALS = 10
state.tick, state.stops = 0, 0
local walls, mover = {}, nil

local function number(lo, hi)
  return math.random(lo * DECIMALS, hi * DECIMALS) / DECIMALS
end

local function inside()
  for _, wall in ipairs(walls) do
    if hit(mover, wall) then return true end
  end
end

local function reset()
  for _, e in pairs(entities) do remove(e) end
  walls = {}
  for i = 1, 12 do
    walls[i] = create("wall" .. i, { x = number(0, 280), y = number(0, 140), w = number(1, 40), h = number(1, 40) })
  end
  repeat
    if mover and exists(mover) then remove(mover) end
    mover = create("wall_walker", { x = number(0, 310), y = number(0, 170), w = number(1, 14), h = number(1, 14) })
  until not inside()
end

-- `at` is where one axis ended after a move by `d` from `from`.
local function check(from, d, at, stop)
  if stop then
    state.stops = state.stops + 1
    assert(at >= math.min(from, from + d) - 1e-9 and at <= math.max(from, from + d) + 1e-9, "jumped")
  else
    assert(at == from + d, "stopped for no reason")
  end
end

function update()
  if state.tick % 100 == 0 then reset() end
  state.tick = state.tick + 1
  for _ = 1, 10 do
    local far = math.random(10) == 1 and 300 or 3
    local dx, dy, x, y = number(-far, far), number(-far, far), mover.x, mover.y
    -- Back to the walls after leaving the screen.
    if x < 0 or x > 310 then dx = x < 0 and math.abs(dx) or -math.abs(dx) end
    if y < 0 or y > 170 then dy = y < 0 and math.abs(dy) or -math.abs(dy) end
    local stop_x, stop_y = move(mover, dx, dy, "wall")
    check(x, dx, mover.x, stop_x)
    check(y, dy, mover.y, stop_y)
    assert(not inside(), "ended inside a wall")
    assert(stop_x ~= mover and stop_y ~= mover, "stopped at itself")
  end
end
