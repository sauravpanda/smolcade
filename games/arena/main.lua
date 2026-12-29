-- Kettle Clash: two kettles fight, each driven by a bot or by you. How to write a bot: BOTS.md.
local Rules = require("rules")
local Bots = require("bots")
local Maps = require("maps")
local Screen = require("screen")

state.screen = "menu"
state.chosen = { "simmer", "whistler" } -- the bot of each side, or "you"
state.slot = 1 -- the side that a tap on a card changes
state.arena, state.page = 1, 0
state.luck = 0 -- grows until a match starts, so that each one is new

-- Starts a match. The same seed gives the same match, unless a person plays.
local function start(seed)
  state.seed = seed
  state.match = Rules.new(state.chosen[1], state.chosen[2], state.arena, seed)
  state.person = state.chosen[1] == "you" and 1 or state.chosen[2] == "you" and 2 or nil
  state.screen, state.after = "match", 0
  state.effects, state.count, state.flash, state.warned = {}, 0, { 0, 0 }, { false, false }
  state.line, state.weight, state.line_age, state.line_color = "", 0, 0, nil
  state.dash_wish = 0
  if state.person then
    state.line, state.weight, state.line_age = "Z shoots. X: lid, or a dash while you walk.", 2, -120
  else
    state.line = "Green is health. White is steam, for every move."
  end
  emit("start")
end
local function start_new() start((state.luck * 7919 + math.random(100000)) % 99999 + 1) end

local function choose(id)
  local other = 3 - state.slot
  -- Only one person can play, so the other side goes back to a bot.
  if id == "you" and state.chosen[other] == "you" then state.chosen[other] = state.chosen[state.slot] end
  state.chosen[state.slot] = id
end

-- The next or last bot for the side that is chosen, for the keyboard.
local function step(by)
  local all, at = { "you" }, 1
  for _, id in ipairs(Bots.files) do all[#all + 1] = id end
  for i, id in ipairs(all) do
    if id == state.chosen[state.slot] then at = i end
  end
  choose(all[(at - 1 + by) % #all + 1])
end

local function menu(tapped)
  state.luck = state.luck + 1
  if tapped then
    if tapped == "fight" then return start_new()
    elseif tapped == "slot1" then state.slot = 1
    elseif tapped == "slot2" then state.slot = 2
    elseif tapped == "arena" then state.arena = state.arena % #Maps.list + 1
    elseif tapped == "swap" then state.chosen = { state.chosen[2], state.chosen[1] }
    elseif tapped == "random" then
      local first = math.random(#Bots.files)
      local second = (first + math.random(#Bots.files - 1) - 1) % #Bots.files + 1
      state.chosen, state.arena = { Bots.files[first], Bots.files[second] }, math.random(#Maps.list)
    elseif tapped == "card_more" then state.page = state.page + 1
    else
      choose(string.sub(tapped, 6))
      state.slot = 3 - state.slot -- the next tap is for the other side
    end
  end
  if input.pressed("left") then step(-1) end
  if input.pressed("right") then step(1) end
  if input.pressed("up") then state.arena = (state.arena - 2) % #Maps.list + 1 end
  if input.pressed("down") then state.arena = state.arena % #Maps.list + 1 end
  if input.pressed("b") then state.slot = 3 - state.slot end
  if input.pressed("a") then start_new() end
end

-- What the person does, in the same words as the answer of a bot.
local function person(match, s, px, py)
  local me, foe = match.sides[s], match.sides[3 - s]
  local sign = s == 1 and 1 or -1
  local mx = (input.down("right") and 1 or 0) - (input.down("left") and 1 or 0)
  local my = (input.down("down") and 1 or 0) - (input.down("up") and 1 or 0)
  local moves = mx ~= 0 or my ~= 0
  local plan = { move = { mx * sign + 0.0, my * sign + 0.0 }, aim = { -foe.x, -foe.y } }
  if input.down("a") then plan.act = "shoot" end
  -- A press while walking is a dash. It waits a moment, in case the kettle is not ready.
  if input.pressed("b") and moves then state.dash_wish = 12 end
  if input.down("b") and not moves then plan.act = "shield" end
  if state.dash_wish > 0 then
    state.dash_wish = me.wind > 0 and 0 or state.dash_wish - 1
    plan.act = "dash"
  end
  -- A finger on the table shoots there.
  if px and py > 68 and py < 312 and not plan.act then
    plan.aim, plan.act = { Screen.to_side(s, px, py) }, "shoot"
  end
  me.plan = plan
end

local function to_menu()
  state.screen, state.match = "menu", nil
end

-- Returns the side whose bot has to think now.
local function match_tick(tapped, px, py)
  local match = state.match
  if match.over then state.after = state.after + 1 end
  local shown = state.after > 71 -- the result can be used once it was drawn
  if tapped == "menu" or input.pressed("b") and (shown or not state.person) then return to_menu() end
  if tapped == "replay" then return start(state.seed) end
  if tapped == "again" or shown and input.pressed("a") then
    state.luck = state.luck + state.after
    return start_new()
  end
  if tapped == "fast" or input.pressed("a") and not state.person and not match.over then state.fast = not state.fast end
  -- Never two bots in one tick: one that works for ever must not harm the other.
  for _ = 1, state.fast and not state.person and 4 or 1 do
    if state.person and not match.over then person(match, state.person, px, py) end
    Rules.tick(match)
    Screen.notice(match)
    local s = Rules.turn(match)
    if s then return s end
  end
end

function update()
  local px, py = input.pointer()
  local tapped = px and not state.touching and Screen.at(px, py) or nil
  state.touching = px ~= nil
  local thinks
  if state.screen == "menu" then menu(tapped) else thinks = match_tick(tapped, px, py) end
  if state.screen == "menu" then Screen.menu() else Screen.match(state.match) end
  -- The bot comes last. If it uses up all the work of this tick, nothing else is left to do.
  if thinks then return Bots.think(state.match, thinks) end
end

-- Last, so that a bot whose file never ends cannot keep the game from being read.
Bots.load()
