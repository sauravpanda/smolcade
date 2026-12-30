-- What comes when. The plan of a night is made once, at its start, so that a half minute that is
-- dreamed again brings the same noises. `state` holds only which groups each wave has and a seed;
-- `Waves.list` turns that into the noises one by one.

local R = require("rules")
local Waves = {}

-- Groups of { kind, how many, ticks between two, ticks before the first }.
local SETS = {}
SETS.first = {
  { { "drip", 9, 48 } },
  { { "drip", 14, 34 } },
}
SETS.early = {
  { { "tick", 14, 34 } },
  { { "bin", 4, 112 }, { "drip", 8, 40, 60 } },
  { { "chirp", 9, 60 } },
  { { "ringer", 6, 85 }, { "drip", 8, 40, 100 } },
}
SETS.middle = {
  { { "tick", 30, 20 }, { "drip", 10, 60 } },
  { { "bin", 6, 98 }, { "mug", 3, 210, 60 } },
  { { "chirp", 16, 40 }, { "drip", 14, 40 } },
  { { "ringer", 11, 70 }, { "tick", 10, 60, 100 } },
  { { "drip", 40, 18 }, { "mug", 4, 180, 40 } },
  { { "bin", 9, 77 }, { "chirp", 8, 60, 200 } },
}
SETS.late = {
  { { "ringer", 13, 56 }, { "mug", 5, 150, 60 } },
  { { "chirp", 28, 26 }, { "tick", 16, 40, 60 } },
  { { "bin", 13, 59 }, { "tick", 26, 28, 120 } },
  { { "drip", 50, 14 }, { "bin", 7, 98 }, { "mug", 4, 150 } },
  { { "ringer", 14, 55 }, { "bin", 7, 112 }, { "chirp", 12, 55, 60 } },
}
SETS.boss = {
  [7] = { { "rooster", 1, 1, 120 }, { "drip", 16, 40 }, { "tick", 8, 50, 240 } },
  [14] = { { "vacuum", 1, 1, 120 }, { "drip", 26, 28 }, { "bin", 4, 126, 60 } },
  [20] = { { "alarm", 1, 1, 200 }, { "drip", 30, 24 }, { "ringer", 10, 70, 60 }, { "tick", 14, 45, 200 }, { "chirp", 10, 60, 300 } },
}

local function shuffled(count)
  local out = {}
  for i = 1, count do out[i] = i end
  for i = count, 2, -1 do
    local j = math.random(1, i)
    out[i], out[j] = out[j], out[i]
  end
  return out
end

-- One wave as the list of all that comes, in order: { at, kind, door, ox, oy }.
local function lay_out(plan, wave, doors)
  local groups, seed = {}, plan.seed
  local function random(lo, hi)
    seed = seed * 48271 % 2147483647
    return lo + seed % (hi - lo + 1)
  end
  for i, group in ipairs(SETS[plan.set][plan.number]) do groups[i] = group end
  local beyond = wave - R.WAVES
  if beyond > 0 then
    -- After the last wave: more of the same, with a boss in every fifth.
    for i, group in ipairs(groups) do groups[i] = { group[1], math.min(70, group[2] + beyond), math.max(9, group[3] - beyond), group[4] } end
    if wave % 5 == 0 then groups[#groups + 1] = { ({ "rooster", "vacuum", "alarm" })[wave // 5 % 3 + 1], 1, 1, 60 } end
  end
  local list, tight = {}, plan.set == "first" and 1 or R.TIGHT
  for g, group in ipairs(groups) do
    local kind, count, gap, wait = group[1], group[2], group[3], group[4] or 0
    if not R.NOISE[kind].boss then
      local more = R.crowd(wave)
      count, gap = math.max(1, math.floor(count * more * random(90, 112) / 100 + 0.5)), math.max(5, math.floor(gap / more))
    end
    local door = random(1, doors)
    for i = 1, count do
      list[#list + 1] = {
        at = math.floor((wait + (i - 1) * gap + random(0, gap // 3)) * tight), kind = kind, door = (door + i // 4 + g) % doors + 1,
        ox = random(-R.SPREAD, R.SPREAD), oy = random(-R.SPREAD, R.SPREAD), order = #list,
      }
    end
  end
  table.sort(list, function(a, b) if a.at ~= b.at then return a.at < b.at end return a.order < b.order end)
  return list
end

local made = {}
function Waves.list(wave)
  local plan, doors = state.plan[wave], #R.BEDS[state.bed].doors
  local key = plan.set .. plan.number .. "," .. plan.seed .. "," .. doors .. "," .. wave
  if not made[key] then made[key] = lay_out(plan, wave, doors) end
  return made[key]
end

local function entry(set, number) return { set = set, number = number, seed = math.random(1, 2147483646) } end
function Waves.plan()
  local early, middle, late = shuffled(#SETS.early), shuffled(#SETS.middle), shuffled(#SETS.late)
  local plan = {}
  for wave = 1, R.WAVES do
    if SETS.boss[wave] then plan[wave] = entry("boss", wave)
    elseif SETS.first[wave] then plan[wave] = entry("first", wave)
    elseif wave < 7 then plan[wave] = entry("early", early[wave - 2])
    elseif wave < 14 then plan[wave] = entry("middle", middle[wave - 7])
    else plan[wave] = entry("late", late[wave - 14]) end
  end
  return plan
end
function Waves.more() state.plan[#state.plan + 1] = entry("late", math.random(1, #SETS.late)) end

-- The kinds of a wave, a boss first, then by how many there are.
function Waves.kinds(wave)
  local list, count, kinds = Waves.list(wave), {}, {}
  for _, one in ipairs(list) do
    if not count[one.kind] then
      count[one.kind] = 0
      kinds[#kinds + 1] = one.kind
    end
    count[one.kind] = count[one.kind] + 1
  end
  table.sort(kinds, function(a, b)
    local p, q = R.NOISE[a].boss and 1000 or count[a], R.NOISE[b].boss and 1000 or count[b]
    if p ~= q then return p > q end
    return a < b
  end)
  return kinds, count
end

return Waves
