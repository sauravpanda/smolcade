-- Creates and removes entities at random, up to the limit, and folds the order
-- in which they are visited into one number. Any difference in order shows.
local STEMS = { "z", "m", "a", "Zed", "é", "shot", "10", "9" }
local extra = {} -- values attached to entities, by handle
state.order, state.created, state.removed, state.errors, state.most = 0, 0, 0, 0, 0
state.watched = {}

local function fold(text)
  for i = 1, #text do state.order = (state.order * 31 + text:byte(i)) % 1000000007 end
end

local function any_name()
  return STEMS[math.random(#STEMS)] .. math.random(1, 999)
end

local function add()
  local name = any_name()
  local ok, e = pcall(create, name, {
    x = math.random(0, 310), y = math.random(0, 170), w = math.random(1, 12), h = 6,
    vx = math.random(-3, 3), vy = math.random(-9, 9) / 7,
    text = math.random(5) == 1 and name or "",
  })
  if ok then
    state.created = state.created + 1
    extra[e] = name
    if #state.watched < 20 then state.watched[#state.watched + 1] = e end
  else -- the name is taken, or the limit is reached
    state.errors = state.errors + 1
    fold("refused")
  end
end

local function drop(e)
  if extra[e] and exists(e) then
    remove(e)
    state.removed = state.removed + 1
  end
end

function update()
  -- Waves, so that the number of entities goes up to the limit and down again.
  state.tick = (state.tick or 0) + 1
  local growing = state.tick % 60 < 40
  for _ = 1, growing and 60 or 5 do add() end
  local last, count = "", 0
  for name, e in pairs(entities) do
    assert(last < name and exists(e) and e == entities[name], "wrong order")
    assert(extra[e] == name or name == "anchor", "a handle changed")
    last, count = name, count + 1
    fold(name)
    if hit(e, entities.anchor) or math.random(growing and 40 or 4) == 1 then drop(e) end
    -- Remove one that the loop has yet to reach, or has passed. Create one too.
    if math.random(50) == 1 then
      local other = any_name()
      if exists(other) then drop(entities[other]) end
      add()
    end
  end
  state.most = math.max(state.most, count)
  if math.random(30) == 1 then state.watched = {} end
end
