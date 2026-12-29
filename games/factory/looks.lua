-- Shows the map: one entity for each belt, good and machine part. It reads `state` and never
-- changes it. Local tables only remember which entity shows what.
--
-- At most 6 entities stand on a tile (a crossing with four goods), so a full map stays below 900.

local R = require("rules")
local Flow = require("flow")
local art = require("art")
local COLUMNS, ROWS, TILE, TOP, DX, DY, GOODS = R.COLUMNS, R.ROWS, R.TILE, R.TOP, R.DX, R.DY, R.GOODS
local BESIDE, back = Flow.BESIDE, Flow.back
local floor = math.floor
local Looks = {}

local BELTS, GOODS_BELOW, BRIDGES, GOODS_ON, MACHINES, BUBBLES, MARKS = 10, 20, 30, 40, 100, 300, 400
Looks.MARKS = MARKS

local CENTER = {}
for tile = 1, COLUMNS * ROWS do
  local column, row = Flow.place_of(tile)
  CENTER[tile] = { x = (column - 0.5) * TILE, y = TOP + (row - 0.5) * TILE }
end
Looks.CENTER = CENTER

local FRAME = {} -- of each good, in the picture that has all of them
for i, kind in ipairs(GOODS) do FRAME[kind] = i - 1 end
Looks.FRAME = FRAME

-- An entity with the anchor of its sprite at x, y.
function Looks.put(name, sprite, x, y, layer, more)
  local a, fields = art[sprite], more or {}
  local size = fields.scale or 1
  fields.scale = nil
  fields.sprite, fields.layer = sprite, layer
  fields.x, fields.y, fields.w, fields.h = x - a.x * size, y - a.y * size, a.w * size, a.h * size
  return create(name, fields)
end
local put = Looks.put
function Looks.set(e, field, value) if e[field] ~= value then e[field] = value end end
local set = Looks.set
function Looks.lay(sprite, x, y, frame)
  local a = art[sprite]
  return place(sprite, { x = x - a.x, y = y - a.y, w = a.w, h = a.h, frame = frame or 0 })
end

-- ---- What stands still

local laid = {}
function Looks.draw_map()
  for _, number in ipairs(laid) do remove(number) end
  laid = {}
  local function lay(...) laid[#laid + 1] = Looks.lay(...) end
  lay("ground", 0, TOP)
  for tile = 1, COLUMNS * ROWS do
    local kind = state.fields[tile]
    if kind then lay("field_" .. kind, CENTER[tile].x, CENTER[tile].y, tile * 7 % 3) end
  end
  for i, tile in ipairs(state.rocks) do lay("rock", CENTER[tile].x, CENTER[tile].y, i % 2) end
  local middle = CENTER[Flow.tile_at(14, 6)]
  lay("pier", middle.x, middle.y)
end

-- ---- Goods

local ARC = {} -- the way around a corner: how far towards the exit, and away from the entry
for p = 0, 64 do
  local angle = p / 64 * math.pi / 2
  ARC[p] = { floor(math.cos(angle) * 1000 + 0.5) / 1000, floor(math.sin(angle) * 1000 + 0.5) / 1000 }
end

-- Where a good is on a tile that leads to `dir`.
local function spot(item, tile, dir)
  local c, p, from = CENTER[tile], item.p, item.from
  if not dir or p < 0 or from == back(dir) then
    if p <= 32 or not dir then return c.x + DX[from] * (32 - p) / 2, c.y + DY[from] * (32 - p) / 2 end
    return c.x + DX[dir] * (p - 32) / 2, c.y + DY[dir] * (p - 32) / 2
  end
  local cx, cy = c.x + 16 * (DX[from] + DX[dir]), c.y + 16 * (DY[from] + DY[dir])
  local arc = ARC[p]
  return cx - 16 * (DX[dir] * arc[1] + DX[from] * arc[2]), cy - 16 * (DY[dir] * arc[1] + DY[from] * arc[2])
end
Looks.spot = spot

local shown, round = {}, 0 -- shown[id] is { e, p, tile, seen }
local function show_goods(items, tile, dir, layer, lift)
  local a = art.good
  for _, item in ipairs(items) do
    local look = shown[item.id]
    if not look then
      look = { e = put("i" .. item.id, "good", 0, 0, layer, { frame = FRAME[item.kind] }) }
      shown[item.id] = look
    end
    if look.p ~= item.p or look.tile ~= tile then
      local x, y = spot(item, tile, dir)
      if lift then y = y - 5 * math.max(0, 1 - math.abs(item.p - 32) / 32) end
      look.e.x, look.e.y = x - a.x, y - a.y
      if look.layer ~= layer then look.e.layer, look.layer = layer, layer end
      look.p, look.tile = item.p, tile
    end
    look.seen = round
  end
end

-- ---- Machines and belts

local parts = {} -- parts[tile] is { kind, body, ... }
local function drop(tile)
  local look = parts[tile]
  if not look then return end
  for _, name in ipairs({ "body", "deck", "chute", "bubble", "good", "pips" }) do
    if look[name] then remove(look[name]) end
  end
  parts[tile] = nil
end

-- Which sides feed a belt, as a number from 1 to 7: 1 from behind, 2 and 4 from the sides.
local function shape_of(thing)
  local mask = 0
  for i, side in ipairs({ back(thing.dir), (thing.dir + 2) % 4 + 1, thing.dir % 4 + 1 }) do
    local from = state.things[BESIDE[thing.tile][side]]
    local feeds = from and (from.kind == "splitter" or from.dir == back(side)
      or from.lanes and from.lanes[side % 2 + 1].dir == back(side))
    if feeds then mask = mask + (i == 1 and 1 or i == 2 and 2 or 4) end
  end
  return mask == 0 and 1 or mask
end

local function belt_frame(look, name, items, base, clock)
  local first = items[1]
  if first and first.p >= R.LENGTH then clock = look[name .. "_clock"] or clock end -- it stands still
  look[name .. "_clock"] = clock
  set(look[name], "frame", base + clock)
end

local BUBBLE = { waits = 0, full = 1, wrong = 2 }
local PATIENCE = 90 -- a machine may stand still this long before it says so
local function show_bubble(look, thing, c)
  local why = thing.still > PATIENCE and thing.why
  local frame = why and (why == "waits" and not thing.what and 3 or BUBBLE[why])
  if not frame then
    if look.bubble then
      remove(look.bubble)
      remove(look.good)
      look.bubble, look.good = nil, nil
    end
    return
  end
  local x, y = c.x + 9, c.y - 12
  if not look.bubble then
    look.bubble = put("b" .. thing.tile, "bubble", x, y, BUBBLES)
    look.good = put("g" .. thing.tile, "good", x, y - 9, BUBBLES + 1, { scale = 0.8 })
  end
  set(look.bubble, "frame", frame)
  set(look.good, "visible", thing.what ~= nil)
  if thing.what then set(look.good, "frame", FRAME[thing.what]) end
end

local function show_thing(thing, tile, clock)
  local look, c = parts[tile], CENTER[tile]
  local kind = thing.kind
  if look and look.kind ~= kind then drop(tile) look = nil end
  if kind == "belt" then
    if not look then
      look = { kind = kind, body = put("t" .. tile, "belt", c.x, c.y, BELTS) }
      parts[tile] = look
    end
    if not look.shape or look.dir ~= thing.dir or (state.tick + tile) % 8 == 0 or state.press then
      look.shape, look.dir = shape_of(thing), thing.dir
    end
    belt_frame(look, "body", thing.items, ((thing.dir - 1) * 7 + look.shape - 1) * 8, clock)
    show_goods(thing.items, tile, thing.dir, GOODS_ON)
  elseif kind == "crossing" then
    local below, above = thing.lanes[1], thing.lanes[2]
    if not look then
      look = { kind = kind, body = put("t" .. tile, "belt", c.x, c.y, BELTS), deck = put("d" .. tile, "bridge", c.x, c.y, BRIDGES) }
      parts[tile] = look
    end
    belt_frame(look, "body", below.items, (below.dir - 1) * 7 * 8, clock)
    belt_frame(look, "deck", above.items, above.dir == 3 and 8 or 0, clock)
    show_goods(below.items, tile, below.dir, GOODS_BELOW)
    show_goods(above.items, tile, above.dir, GOODS_ON, true)
  elseif kind == "splitter" then
    if not look then
      look = { kind = kind, body = put("t" .. tile, "splitter", c.x, c.y, BELTS) }
      parts[tile] = look
    end
    local item = thing.items[1]
    if not (item and item.p >= 32) then set(look.body, "frame", clock) end
    show_goods(thing.items, tile, nil, GOODS_ON)
    show_bubble(look, thing, c)
  elseif kind ~= "pier" then
    local layer = MACHINES + (tile - 1) // COLUMNS * 4
    if not look then
      look = { kind = kind, body = put("t" .. tile, kind, c.x, c.y, layer), chute = put("a" .. tile, "chute", c.x, c.y, layer + 1) }
      parts[tile] = look
    end
    set(look.chute, "frame", thing.dir - 1)
    -- Frame 0 is at rest. A better machine moves faster.
    local frame = 0
    if thing.making then
      look.clock = (look.clock or 0) + R.SPEED[thing.level]
      frame = 1 + look.clock // 10 % 8
    end
    set(look.body, "frame", frame)
    if thing.level > 1 and not look.pips then look.pips = put("p" .. tile, "pips", c.x, c.y, layer + 2) end
    if look.pips then set(look.pips, "frame", thing.level - 2) end
    show_bubble(look, thing, c)
  end
end

function Looks.draw()
  round = round + 1
  local clock = state.tick * R.PACE // 2 % 8 -- the slats go as fast as the goods
  for tile = 1, COLUMNS * ROWS do
    local thing = state.things[tile]
    if thing then show_thing(thing, tile, clock) elseif parts[tile] then drop(tile) end
  end
  for id, look in pairs(shown) do
    if look.seen ~= round then
      remove(look.e)
      shown[id] = nil
    end
  end
end

return Looks
