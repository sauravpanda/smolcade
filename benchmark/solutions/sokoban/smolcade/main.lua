local LEVEL = {
  "##########",
  "#........#",
  "#........#",
  "#....#...#",
  "#........#",
  "#........#",
  "##########",
}

local function start()
  state.player = { 1, 3 }
  state.boxes = { { 3, 2 }, { 3, 4 } }
  state.moves, state.won = 0, false
end

local function is_wall(c, r)
  return LEVEL[r + 1]:sub(c + 1, c + 1) == "#"
end

local function box_at(c, r)
  for _, box in ipairs(state.boxes) do
    if box[1] == c and box[2] == r then return box end
  end
end

local function on_target(box)
  return box[1] == 6 and (box[2] == 2 or box[2] == 4)
end

local function move(dc, dr)
  if state.won then return end
  local c, r = state.player[1] + dc, state.player[2] + dr
  if is_wall(c, r) then return end
  local box = box_at(c, r)
  if box then
    if is_wall(c + dc, r + dr) or box_at(c + dc, r + dr) then return end
    box[1], box[2] = c + dc, r + dr
  end
  state.player = { c, r }
  state.moves = state.moves + 1
  state.won = on_target(state.boxes[1]) and on_target(state.boxes[2])
end

local function put(entity, square)
  entity.x = 60 + 20 * square[1] + (20 - entity.w) / 2
  entity.y = 20 + 20 * square[2] + (20 - entity.h) / 2
end

start()

function update()
  if input.pressed("b") then start() end
  if input.pressed("up") then move(0, -1) end
  if input.pressed("down") then move(0, 1) end
  if input.pressed("left") then move(-1, 0) end
  if input.pressed("right") then move(1, 0) end
  put(entities.d_player, state.player)
  put(entities.c_box1, state.boxes[1])
  put(entities.c_box2, state.boxes[2])
  entities.moves.text = state.moves
end
