-- The load for measuring movement: 60 units, which is as many as both colonies may have
-- together, change sides (out of reach of the towns) for ever, both groups at once.
--
--     mkdir -p target/smolony && cp -R games/smolony target/smolony/crowd
--     cat experiments/smolony/crowd.lua >> target/smolony/crowd/main.lua
do
  local Rules, Colony = require("rules"), require("colony")
  state.phase = "playing"
  require("screen").show_words()
  state.rival_awake = false
  local groups, side = { {}, {} }, 1
  for i = 0, 29 do
    for g = 1, 2 do
      groups[g][i + 1] = Colony.add_unit(Rules.PLAYER, Rules.UNIT_ORDER[i % 4 + 1], (g == 1 and 420 or 720) + i % 6 * 14, 460 + i // 6 * 14)
    end
  end
  local real_update = update
  function update()
    if state.tick % 600 == 0 then
      for g = 1, 2 do require("orders").send(groups[g], "move", (g == 1) == (side == 1) and 760 or 440, 500) end
      side = -side
    end
    real_update()
  end
end
