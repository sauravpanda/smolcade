test("driving right mows the grass in the way", function()
  step(60, "right")
  assert(state.mowed == event_count("mow"))
  assert(state.mowed > 4, "mowed " .. state.mowed)
  assert(exists("grass1") and entities.mower.x == 272)
end)

test("each press of a sows once", function()
  step(1, "a")
  step(1, "a")   -- still held, so not another press
  assert(state.grown == 129)
  step(1)        -- let go
  step(1, "a")
  assert(state.grown == 130)
end)
