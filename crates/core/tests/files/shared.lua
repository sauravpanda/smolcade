-- Both walk.lua and trail.lua use this, and see the same table.
state.loads = (state.loads or 0) + 1
return { ticks = 0, speed = math.random(1, 3) }
