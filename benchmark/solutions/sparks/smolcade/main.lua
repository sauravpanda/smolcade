local TICKS_PER_STEP = 10
local TOP = 20
local LEVELS = {
  { kinds = "pbpsphpdpbpspphpspbd", start = 14, goal = 10, touches = 3 },
  { kinds = "psdpbhpsdpbphspdphbpspdp", start = 17, goal = 15, touches = 3 },
  { kinds = "hpsbdphspdbphsdpbshpdpsbhpdp", start = 20, goal = 21, touches = 4 },
}
local DOT_SPEEDS = { [0] = { 3, 2 }, { -2, 3 }, { 4, -1 }, { -3, -2 }, { 2, -4 } }
local SPARK_SPEEDS = { { -5, -8 }, { 0, -11 }, { 5, -8 } }
local TOUCH = { 9, 18, 27, 27, 18, 9 }
local SMALL = { 7, 14, 21, 21, 14, 7 }
local BIG = { 12, 24, 36, 36, 24, 12 }
local COLORS = {
  p = "#4cc9f0", b = "#ff9f1c", s = "#ffff66", d = "#c77dff", l = "#ffffff", h = "#8d99ae", c = "#80ed99",
}

-- Every dot, burst and spark is a table with its centre x, y and the entity `view` that shows it.
local dots, bursts, sparks = {}, {}, {}
local made, ticks, level_steps, extra_given = 0, 0, 0, false
local touching = false

-- Adds a thing to a list, with a view. Names start with a letter that puts bursts below dots below sparks.
local function add(list, letter, thing, size, color)
  made = made + 1
  thing.view = create(letter .. made, { x = 0, y = 0, w = size, h = size, color = color })
  list[#list + 1] = thing
end

-- Gives the things for which `stays` is true, and removes the views of the others
local function keep(list, stays)
  local left = {}
  for _, thing in ipairs(list) do
    if stays(thing) then left[#left + 1] = thing else remove(thing.view) end
  end
  return left
end

local function add_dot(i, late)
  local kind = LEVELS[state.level].kinds:sub(i, i)
  local speed = DOT_SPEEDS[i % 5]
  add(dots, "dot", {
    kind = kind, timer = 0, number = 0, vx = speed[1], vy = speed[2],
    x = late and 4 or 20 + (i * 67 + state.level * 31) % 280,
    y = 30 + (i * 43 + state.level * 17) % 140,
  }, 8, COLORS[kind])
end

local function add_burst(x, y, reaches, number)
  add(bursts, "burst", { x = x, y = y, reaches = reaches, stage = 1, number = number }, 1, "#b5344a")
end

local function start_level(level)
  local function none() return false end
  dots, bursts, sparks = keep(dots, none), keep(bursts, none), keep(sparks, none)
  level_steps = 0
  extra_given = false
  state.level = level
  state.touches = LEVELS[level].touches
  state.count = 0
  state.clock = 40
  for i = 1, LEVELS[level].start do add_dot(i, false) end
end

local function new_game()
  ticks = 0
  state.steps = 0
  state.score = 0
  state.chain = 0
  state.over = false
  state.won = false
  start_level(1)
end

local function touch(x, y)
  if y < TOP or state.touches == 0 then return end
  state.touches = state.touches - 1
  add_burst(x, y, TOUCH, 0)
end

local function set_off(dot, number)
  dots = keep(dots, function(other) return other ~= dot end)
  state.count = state.count + 1
  state.score = state.score + 10 * number
  state.chain = math.max(state.chain, number)
  if number >= 5 and not extra_given then
    extra_given = true
    state.touches = state.touches + 1
  end
  if dot.kind == "s" then
    for _, speed in ipairs(SPARK_SPEEDS) do
      add(sparks, "spark", { x = dot.x, y = dot.y, vx = speed[1], vy = speed[2], number = number }, 6, "#ff66cc")
    end
  else
    add_burst(dot.x, dot.y, dot.kind == "b" and BIG or SMALL, number)
  end
end

local function move_dots()
  for _, dot in ipairs(dots) do
    if dot.kind ~= "l" then
      local x, y = dot.x + dot.vx, dot.y + dot.vy
      dot.x = math.max(4, math.min(316, x))
      dot.y = math.max(24, math.min(176, y))
      if dot.x ~= x then dot.vx = -dot.vx end
      if dot.y ~= y then dot.vy = -dot.vy end
    end
  end
end

local function move_sparks()
  for _, spark in ipairs(sparks) do
    spark.x = spark.x + spark.vx
    spark.y = spark.y + spark.vy
    spark.vy = spark.vy + 2
  end
  sparks = keep(sparks, function(s) return s.x >= 0 and s.x <= 320 and s.y >= TOP and s.y <= 180 end)
end

local function run_timers()
  for _, dot in ipairs(dots) do -- `keep` makes a new list, so this one stays whole
    if dot.timer > 0 then
      dot.timer = dot.timer - 1
      if dot.timer == 0 and dot.kind == "l" then set_off(dot, dot.number) end
    end
  end
end

local function near(thing, dot, distance)
  return math.abs(thing.x - dot.x) < distance and math.abs(thing.y - dot.y) < distance
end

local function hit_dot(dot, number)
  if dot.kind == "d" then
    dot.kind = "l"
    dot.timer = 7
    dot.number = number
  elseif dot.kind == "h" then
    dot.kind = "c"
    dot.timer = 8
    dot.vx = -dot.vx
    dot.vy = -dot.vy
  else
    set_off(dot, number)
  end
end

local function hit_dots()
  -- What appears from here on hits nothing before the next step.
  local old_bursts, old_sparks = table.move(bursts, 1, #bursts, 1, {}), table.move(sparks, 1, #sparks, 1, {})
  local function find_hitter(dot)
    for _, burst in ipairs(old_bursts) do
      if near(burst, dot, burst.reaches[burst.stage] + 4) then return burst end
    end
    for i, spark in ipairs(old_sparks) do
      if near(spark, dot, 7) then
        table.remove(old_sparks, i)
        sparks = keep(sparks, function(other) return other ~= spark end)
        return spark
      end
    end
    return nil
  end
  for _, dot in ipairs(dots) do
    if dot.timer == 0 then
      local hitter = find_hitter(dot)
      if hitter then hit_dot(dot, hitter.number + 1) end
    end
  end
end

local function finish_step()
  if #bursts > 0 or #sparks > 0 then return end
  for _, dot in ipairs(dots) do
    if dot.kind == "l" then return end
  end
  if state.count >= LEVELS[state.level].goal then
    state.score = state.score + 50 * state.touches
    if state.level == #LEVELS then state.won = true else start_level(state.level + 1) end
  elseif state.touches == 0 then
    state.over = true
  else
    state.clock = state.clock - 1
    if state.clock == 0 then state.over = true end
  end
end

local function step_game()
  state.steps = state.steps + 1
  level_steps = level_steps + 1
  move_dots()
  move_sparks()
  for _, burst in ipairs(bursts) do burst.stage = burst.stage + 1 end
  bursts = keep(bursts, function(burst) return burst.stage <= #burst.reaches end)
  run_timers()
  hit_dots()
  if level_steps % 8 == 0 then
    local i = LEVELS[state.level].start + level_steps // 8
    if i <= #LEVELS[state.level].kinds then add_dot(i, true) end
  end
  finish_step()
end

-- Puts a view in its place, and gives the text for `state`
local function show_all(list, values)
  local texts = {}
  for i, thing in ipairs(list) do
    thing.view.x = thing.x - thing.view.w / 2
    thing.view.y = thing.y - thing.view.h / 2
    texts[i] = table.concat(values(thing), ",")
  end
  return table.concat(texts, " ")
end

local function show()
  for _, dot in ipairs(dots) do dot.view.color = COLORS[dot.kind] end
  for _, burst in ipairs(bursts) do
    burst.view.w = 2 * burst.reaches[burst.stage]
    burst.view.h = burst.view.w
  end
  state.dots = show_all(dots, function(d) return { d.kind, d.x, d.y, d.timer } end)
  state.bursts = show_all(bursts, function(b) return { b.x, b.y, b.reaches[b.stage] } end)
  state.sparks = show_all(sparks, function(s) return { s.x, s.y } end)
  entities.score_text.text = "SCORE " .. state.score
  entities.touches_text.text = "TOUCHES " .. state.touches
  entities.count_text.text = "DOTS " .. state.count .. "/" .. LEVELS[state.level].goal
end

new_game()
show()

function update()
  local x, y = input.pointer()
  local started = x ~= nil and not touching
  touching = x ~= nil
  if state.over or state.won then
    if input.pressed("a") then new_game() end
  else
    if started then touch(math.floor(x + 0.5), math.floor(y + 0.5)) end
    ticks = ticks + 1
    if ticks % TICKS_PER_STEP == 0 then step_game() end
  end
  show()
end
