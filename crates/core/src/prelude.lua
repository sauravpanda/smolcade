-- Replaces the parts of Lua whose behavior can differ between runs or platforms.
local raw_next, raw_type, raw_tostring = next, type, tostring
local floor = math.floor

local function key_less(a, b)
  local ta, tb = raw_type(a), raw_type(b)
  if ta ~= tb then return ta < tb end
  if ta == "number" or ta == "string" then return a < b end
  return false
end

-- Stable merge sort. Lua's own sort picks random pivots for large tables.
local function sort(list, less)
  less = less or function(a, b) return a < b end
  local n = #list
  local from, to = list, {}
  local width = 1
  while width < n do
    for start = 1, n, width * 2 do
      local mid = math.min(start + width, n + 1)
      local stop = math.min(start + width * 2, n + 1)
      local i, j = start, mid
      for k = start, stop - 1 do
        if i < mid and (j >= stop or not less(from[j], from[i])) then
          to[k] = from[i]; i = i + 1
        else
          to[k] = from[j]; j = j + 1
        end
      end
    end
    from, to = to, from
    width = width * 2
  end
  if from ~= list then for i = 1, n do list[i] = from[i] end end
end
table.sort = sort

-- Lua's table order depends on a per-process hash seed, so visit keys sorted.
local entity_list, exists = __entity_list, exists
function pairs(t)
  if raw_type(t) == "userdata" then
    -- A copy of the list, so that the loop may create and remove entities.
    local names, handles = entity_list(t)
    if not names then error("pairs() needs a table or `entities`, got one entity", 2) end
    local i = 0
    return function()
      i = i + 1
      while handles[i] ~= nil and not exists(handles[i]) do i = i + 1 end
      return names[i], handles[i]
    end
  end
  local keys = {}
  for k in raw_next, t do
    local kind = raw_type(k)
    if kind ~= "number" and kind ~= "string" then
      error("pairs() only supports number and string keys, got a " .. kind .. " key", 2)
    end
    keys[#keys + 1] = k
  end
  sort(keys, key_less)
  local i = 0
  return function()
    i = i + 1
    while keys[i] ~= nil and t[keys[i]] == nil do i = i + 1 end
    if keys[i] ~= nil then return keys[i], t[keys[i]] end
  end
end

-- Default tostring() leaks memory addresses for tables and functions.
function tostring(v)
  local kind = raw_type(v)
  if kind == "table" or kind == "function" or kind == "userdata" then return "<" .. kind .. ">" end
  return raw_tostring(v)
end

-- An engine error is an object. Scripts get its text, as an uncaught one shows it.
local raw_pcall, raw_xpcall, error_text = pcall, xpcall, __error_text
local function with_text(ok, ...)
  if ok then return ok, ... end
  return ok, error_text((...))
end
function pcall(f, ...) return with_text(raw_pcall(f, ...)) end
function xpcall(f, handler, ...)
  return raw_xpcall(f, function(e) return handler(error_text(e)) end, ...)
end

local random_float = __random_float
function math.random(lo, hi)
  if lo == nil then return random_float() end
  if hi == nil then lo, hi = 1, lo end
  lo, hi = floor(lo), floor(hi)
  if hi < lo then error("math.random(lo, hi) needs lo <= hi, got " .. lo .. ", " .. hi, 2) end
  return lo + floor(random_float() * (hi - lo + 1))
end
function math.randomseed()
  error("math.randomseed() is not needed: the engine seeds math.random(). Use `smolcade sim --seed N`.", 2)
end

-- Runs another file of the game, the first time that any file asks for it.
local compile_file = __compile_file
local results, running = {}, {}
function require(name)
  if results[name] ~= nil then return results[name] end
  for i, other in ipairs(running) do
    if other == name then
      local circle = table.concat(running, ".lua, ", i) .. ".lua"
      if i == #running then error(circle .. " requires itself", 2) end
      error("require(\"" .. name .. "\") goes round in a circle: " .. circle .. " wait for each other. "
        .. "Move what they share into another file.", 2)
    end
  end
  local run = compile_file(name)
  running[#running + 1] = name
  local ok, result = raw_pcall(run)
  running[#running] = nil
  if not ok then error(result, 0) end
  if result == nil then result = true end
  results[name] = result
  return result
end

-- Both show when garbage is collected, which depends on object sizes.
local raw_setmetatable = setmetatable
function setmetatable(t, meta)
  if raw_type(meta) == "table" then
    for _, field in ipairs({ "__gc", "__mode" }) do
      if rawget(meta, field) ~= nil then
        error(field .. " is not available: garbage collection differs between platforms.", 2)
      end
    end
  end
  return raw_setmetatable(t, meta)
end

-- Binary data shows the platform: type sizes, byte order, the sign of nan.
for _, name in ipairs({ "pack", "unpack", "packsize", "dump" }) do
  string[name] = function()
    error("string." .. name .. "() is not available: its result depends on the platform.", 2)
  end
end

for _, name in ipairs({ "next", "load", "loadfile", "dofile", "collectgarbage", "__random_float", "__entity_list", "__error_text", "__compile_file" }) do
  _G[name] = nil
end
