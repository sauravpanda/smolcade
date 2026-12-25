-- Not a real game. Every tick feeds rounding differences back in, so one
-- different bit anywhere changes the final result.
state.a = math.random()
state.text = ""

function update()
  local x = 0.5 + state.a * 3
  local y = 0.37 ^ 0.4 + x ^ (state.a + 0.1) + math.exp(state.a) + math.sinh(state.a) + math.log(x, 3)
  state.a = (y * 1000 + math.random()) % 1
  entities.dot.x = x ^ 1.7
  state.text = string.format("%.14g %a", y, state.a) .. " " .. y
end
