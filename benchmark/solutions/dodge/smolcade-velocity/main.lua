-- The engine moves everything here, so `state` trails the picture by one tick.
local player = entities.player
local blocks = { entities.block1, entities.block2, entities.block3 }
local SPEEDS = { 1, 1.5, 2 }

local function start()
  player.x, player.y = 154, 84
  for i, block in ipairs(blocks) do block.x, block.vx = 0, SPEEDS[i] end
  state.ticks, state.over = 0, false
end

start()

function update()
  player.vx, player.vy = 0, 0
  if state.over then
    for _, block in ipairs(blocks) do block.vx = 0 end
    if input.pressed("a") then start() end
  else
    state.ticks = state.ticks + 1
    if input.down("left") and player.x > 0 then player.vx = -2 end
    if input.down("right") and player.x < screen.w - player.w then player.vx = 2 end
    if input.down("up") and player.y > 0 then player.vy = -2 end
    if input.down("down") and player.y < screen.h - player.h then player.vy = 2 end
    for _, block in ipairs(blocks) do
      if block.x <= 0 then block.vx = math.abs(block.vx) end
      if block.x >= screen.w - block.w then block.vx = -math.abs(block.vx) end
      if hit(block, player) then state.over = true end
    end
  end
  state.player_x, state.player_y = player.x, player.y
  state.blocks_x = { blocks[1].x, blocks[2].x, blocks[3].x }
  state.seconds = state.ticks // 60
  entities.seconds.text = state.seconds
end
