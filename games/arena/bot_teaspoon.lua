-- Teaspoon: the example from BOTS.md. Copy it to start a bot of your own.
local function think(view)
  local me, foe, memory = view.me, view.foe, view.memory

  -- Walk to the foe, around the walls, until it is near and in sight.
  local dx, dy, distance = view.way(foe.x, foe.y)
  local in_sight = view.clear(foe.x, foe.y)
  local answer = { aim = { foe.x, foe.y }, move = { dx, dy } }

  if in_sight and distance < 100 then
    -- Near enough: walk around it, and change the direction now and then.
    if not memory.side or math.random(20) == 1 then memory.side = math.random(2) == 1 and 1 or -1 end
    answer.move = { -dy * memory.side, dx * memory.side }
  end

  if foe.state == "shielding" and distance < 80 and me.can_dash then
    answer.move = { dx, dy }
    answer.act = "dash"
  elseif in_sight and me.can_shoot then
    answer.act = "shoot"
  end
  return answer
end

return {
  name = "Teaspoon",
  about = "The example to copy for a bot of your own.",
  look = "teaspoon",
  think = think,
}
