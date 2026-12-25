local LAYOUTS = {
  ".........\n.*....*..\n.......*.\n...*....*\n*......*.\n.....*...\n..*....*.",
  "*...*....\n........*\n..*......\n......*..\n.*.......\n....**...\n*......*.",
}

local function neighbours(n)
  local c, r = (n - 1) % 9, (n - 1) // 9
  local list = {}
  for rr = math.max(r - 1, 0), math.min(r + 1, 6) do
    for cc = math.max(c - 1, 0), math.min(c + 1, 8) do
      if rr ~= r or cc ~= c then list[#list + 1] = rr * 9 + cc + 1 end
    end
  end
  return list
end

local function number(n)
  local k = 0
  for _, m in ipairs(neighbours(n)) do
    if state.mines[m] then k = k + 1 end
  end
  return k
end

local function new_game()
  state.game = (state.game or 0) + 1
  local layout = LAYOUTS[(state.game - 1) % 2 + 1]:gsub("\n", "")
  state.cells, state.mines = {}, {}
  for n = 1, 63 do
    state.cells[n] = ""
    state.mines[n] = layout:sub(n, n) == "*"
  end
  state.flag_mode = false
  state.flags_left = 10
  state.opens = 0
  state.result = ""
  state.first = true
end

-- Opens a closed square without a mine, and spreads from zeros.
local function open(n)
  local todo = { n }
  while #todo > 0 do
    local m = table.remove(todo)
    if state.cells[m] == "" then
      local k = number(m)
      state.cells[m] = tostring(k)
      if k == 0 then
        for _, o in ipairs(neighbours(m)) do todo[#todo + 1] = o end
      end
    end
  end
end

-- Opens several closed squares as one touch.
local function open_all(list)
  if #list == 0 then return end
  state.opens = state.opens + 1
  local lost = false
  for _, n in ipairs(list) do
    if state.mines[n] then lost = true else open(n) end
  end
  if lost then
    state.result = "lost"
    for n = 1, 63 do
      if state.mines[n] and state.cells[n] == "" then state.cells[n] = "*" end
    end
    return
  end
  for n = 1, 63 do
    if not state.mines[n] and (state.cells[n] == "" or state.cells[n] == "f") then return end
  end
  state.result = "won"
end

local function touch(n)
  local v = state.cells[n]
  if state.flag_mode then
    if v == "f" then
      state.cells[n] = ""
      state.flags_left = state.flags_left + 1
    elseif v == "" and state.flags_left > 0 then
      state.cells[n] = "f"
      state.flags_left = state.flags_left - 1
    end
  elseif v == "" then
    if state.first and state.mines[n] then
      for m = 1, 63 do
        if m ~= n and not state.mines[m] then
          state.mines[m] = true
          break
        end
      end
      state.mines[n] = false
    end
    state.first = false
    open_all({ n })
  elseif v ~= "f" and v ~= "0" then
    local flags, closed = 0, {}
    for _, m in ipairs(neighbours(n)) do
      if state.cells[m] == "f" then flags = flags + 1
      elseif state.cells[m] == "" then closed[#closed + 1] = m end
    end
    if tostring(flags) == v then open_all(closed) end
  end
end

local function draw()
  for n = 1, 63 do
    local v = state.cells[n]
    local face = entities[string.format("b_face_%02d", n)]
    local mark = entities[string.format("c_mark_%02d", n)]
    local num = entities[string.format("d_number_%02d", n)]
    local is_open = v ~= "" and v ~= "f" and v ~= "*"
    face.color = is_open and "#46525e" or "#4d8fd6"
    mark.visible = v == "f" or v == "*"
    mark.color = v == "f" and "#ffd23f" or "#e5173f"
    num.visible = is_open and v ~= "0"
    if num.visible then num.text = v end
  end
  entities.flags_left.text = tostring(state.flags_left)
end

new_game()
state.touching = false

function update()
  local x, y = input.pointer()
  local started = x ~= nil and not state.touching
  state.touching = x ~= nil

  if input.pressed("a") then new_game() end
  if state.result == "" then
    if input.pressed("b") then state.flag_mode = not state.flag_mode end
    if started and x >= 70 and x < 250 and y >= 30 and y < 170 then
      touch(math.floor((y - 30) / 20) * 9 + math.floor((x - 70) / 20) + 1)
    end
  end
  draw()
end
