local player = entities.player
local blocks = { entities.block1, entities.block2, entities.block3 }
local SPEEDS = { 1, 1.5, 2 }

local function start()
  player.x, player.y = 154, 84
  for i, block in ipairs(blocks) do block.x = 0 end
  state.speeds = { SPEEDS[1], SPEEDS[2], SPEEDS[3] }
  state.ticks, state.over = 0, false
end

local function report()
  state.player_x, state.player_y = player.x, player.y
  state.blocks_x = { blocks[1].x, blocks[2].x, blocks[3].x }
  state.seconds = state.ticks // 60
  entities.seconds.text = state.seconds
end

local function axis(minus, plus)
  return (input.down(plus) and 2 or 0) - (input.down(minus) and 2 or 0)
end

start()

function update()
  if state.over then
    if input.pressed("a") then start() end
    return report()
  end
  state.ticks = state.ticks + 1
  player.x = math.max(0, math.min(screen.w - 12, player.x + axis("left", "right")))
  player.y = math.max(0, math.min(screen.h - 12, player.y + axis("up", "down")))
  for i, block in ipairs(blocks) do
    block.x = block.x + state.speeds[i]
    if block.x >= screen.w - 16 or block.x <= 0 then
      block.x = math.max(0, math.min(screen.w - 16, block.x))
      state.speeds[i] = -state.speeds[i]
    end
    if hit(block, player) then state.over = true end
  end
  report()
end
