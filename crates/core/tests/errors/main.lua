-- Catches errors of every kind and keeps their text, which must be the same on
-- every platform.
local mistakes = {
  function() entities.bal.x = 1 end,
  function() entities.ball.colr = 1 end,
  function() entities.ball.x = 0 / 0 end,
  function() create("ball", { x = 1, y = 1, w = 1, h = 1 }) end,
  function() create("shot", { x = 1 }) end,
  function() remove("ball") end,
  function() input.down("jump") end,
  function() hit(1, 2) end,
  function() unknown() end,
  function() local x = {} .. "a" end,
  function() return #entities.ball end,
  function() error("mine " .. math.random(100)) end,
  function() string.rep() end,
  function() string.format("%d", 1.5) end,
}
state.texts = {}
state.slow = select(2, pcall(function() while true do end end))

function update()
  local mistake = mistakes[math.random(#mistakes)]
  local _, text = pcall(mistake)
  local _, same = xpcall(mistake, function(e) return e end)
  state.texts[#state.texts + 1] = text .. " | " .. same
end
