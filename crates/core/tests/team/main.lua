-- Two teams of walkers from the same pictures. Arrows drive the first one of the blue team.
-- A walker that touches one of the other team may win it over, and the flag shows who leads.
local BLUE, RED = "#2f5fd0", "#c03030"
local walkers = {}
state.blue, state.won_over = 8, 0

for i = 1, 16 do
  local side = i <= 8 and 0 or 1
  walkers[i] = create("walker" .. i, {
    x = 10 + side * 90 + math.random(0, 40), y = math.random(18, 78), w = 10, h = 11,
    sprite = "walker", color = side == 0 and BLUE or RED,
  })
end
for i = 1, 5 do
  create("tree" .. i, { x = i * 28 - 10, y = math.random(12, 70), w = 16, h = 16, sprite = "tree" })
end

local function wander(e)
  if math.random(20) == 1 then e.vx, e.vy = math.random(-1, 1) / 2, math.random(-1, 1) / 2 end
end

local function drive(e)
  e.vx = (input.down("right") and 1 or 0) - (input.down("left") and 1 or 0)
  e.vy = (input.down("down") and 1 or 0) - (input.down("up") and 1 or 0)
end

function update()
  state.tick = (state.tick or 0) + 1
  for i, e in ipairs(walkers) do
    if i == 1 then drive(e) else wander(e) end
    e.x, e.y = math.max(0, math.min(150, e.x)), math.max(12, math.min(79, e.y))
    e.layer = e.y + e.h
    e.frame = (e.vx ~= 0 or e.vy ~= 0) and state.tick // 8 % 4 or 0
  end
  for i = 1, #walkers do
    for j = i + 1, #walkers do
      local a, b = walkers[i], walkers[j]
      if a.color ~= b.color and hit(a, b) and math.random(30) == 1 then
        if math.random(2) == 1 then b.color = a.color else a.color = b.color end
        state.won_over = state.won_over + 1
        emit("won over")
      end
    end
  end
  state.blue = 0
  for _, e in ipairs(walkers) do
    if e.color == BLUE then state.blue = state.blue + 1 end
  end
  entities.flag.color = state.blue >= 8 and BLUE or RED
  entities.flag.frame = state.tick // 15 % 2
end
