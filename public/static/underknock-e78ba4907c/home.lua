-- Above ground: selling, buying, and who goes down next.
local Rules = require("rules")
local Pod = require("pod")
local Echo = require("echo")
local Fx = require("fx")
local Home = {}

function Home.price(n)
  local u = Rules.UPGRADES[n]
  return u.cost[state.has[u.id] + 1]
end

function Home.buy(n)
  local cost = Home.price(n)
  if not cost or cost > state.money then
    emit("cannot")
    state.refused = 14
    return false
  end
  state.money = state.money - cost
  local id = Rules.UPGRADES[n].id
  state.has[id] = state.has[id] + 1
  state.bought = { n = n, time = 30 }
  emit("buy")
  return true
end

local function digger(n)
  local crew = #Rules.CREW
  local round = (n - 1) // crew
  local name = Rules.CREW[(n - 1) % crew + 1] .. (round > 0 and " " .. string.rep("I", math.min(3, round + 1)) or "")
  return { name = name, color = Rules.COLORS[(n - 1) % #Rules.COLORS + 1] }
end

-- The next one of the crew puts on the helmet.
function Home.next_digger()
  if #state.crew > 0 then state.digger = table.remove(state.crew, 1)
  else
    state.hired = state.hired + 1
    state.digger = digger(state.hired)
  end
end

function Home.start()
  state.money, state.earned, state.hired, state.crew = 0, 0, 0, {}
  state.has = {}
  for _, u in ipairs(Rules.UPGRADES) do state.has[u.id] = 0 end
  state.sale, state.bought, state.refused, state.pick = nil, nil, 0, 1
  Home.next_digger()
end

local function sell(load, sale)
  for _, id in ipairs(load) do
    local worth = Rules.FINDS[id].worth
    sale.total = sale.total + worth
    sale.count = sale.count + 1
    if id >= Rules.FIRST_KEEP then state.kept[id - Rules.FIRST_KEEP + 1] = true end
  end
end
local function earn(n) state.money, state.earned = state.money + n, state.earned + n end

-- Everything that came up is sold, and who was rescued is back in the crew.
function Home.arrive()
  local sale = { total = 0, count = 0, thanks = 0, names = "" }
  sell(state.pod.load, sale)
  for _, d in ipairs(state.aboard) do
    sale.thanks = sale.thanks + Rules.THANKS[d.layer]
    sale.names = sale.names .. (sale.names == "" and "" or ", ") .. d.name
    state.crew[#state.crew + 1] = { name = d.name, color = d.color }
    state.saved = state.saved + 1
  end
  state.aboard = {}
  earn(sale.total + sale.thanks)
  state.sale = sale
  state.returns = state.returns + 1
  state.record = math.max(state.record, sale.total)
  Pod.new()
  state.phase, state.phase_time = "shop", 0
  -- Point at the first thing that can be paid.
  for n = 1, #Rules.UPGRADES do
    local cost = Home.price((state.pick + n - 2) % #Rules.UPGRADES + 1)
    if cost and cost <= state.money then state.pick = (state.pick + n - 2) % #Rules.UPGRADES + 1 break end
  end
  emit("home")
end

-- A parcel on its balloon pays when it is up.
function Home.parcel()
  local p = state.parcel
  if not p then return end
  p.time = p.time + 1
  p.y = p.y - math.min(9, 1 + p.time * 0.05)
  if p.y < -60 then
    local sale = { total = 0, count = 0 }
    sell(p.load, sale)
    earn(sale.total)
    Fx.say("The balloon is up: +" .. sale.total, 200)
    state.parcel = nil
    emit("parcel")
  end
end

function Home.go()
  Pod.new()
  state.phase, state.phase_time = "dig", 0
  Echo.start_trip()
  state.sale = nil
  emit("go")
end

return Home
