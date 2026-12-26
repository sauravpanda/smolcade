-- Random sprites, frames and layers. There is no image file, because the engine never
-- opens it and no result may depend on it.
state.tick, state.frames, state.refused = 0, 0, 0

for i = 1, 30 do
  create("e" .. i, { x = math.random(0, 190), y = math.random(0, 90), w = 10, h = 10, sprite = "walker" })
end

function update()
  state.tick = state.tick + 1
  for _ = 1, 10 do
    local e = entities["e" .. math.random(30)]
    local choice = math.random(5)
    if choice == 1 then
      e.sprite = e.sprite == "" and "walker" or ""
    elseif choice == 2 and e.sprite ~= "" then
      e.frame = (e.frame + math.random(11)) % 12
      state.frames = state.frames + e.frame
    elseif choice == 3 then
      e.layer = math.random(-30, 30) / 10
    elseif choice == 4 then
      e.text = e.text == "" and state.tick or ""
    elseif not pcall(function() e.frame = math.random(10, 14) end) then
      state.refused = state.refused + 1
    end
  end
end
