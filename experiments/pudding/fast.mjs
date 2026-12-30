// Builds a copy of the game for quick measurements: the same rules and the same player, but the player
// lives in the game and nothing is drawn, so nothing has to be copied for it on every tick.
// It leaves what it pressed in state.input, which replay.mjs plays again in the real game.
import { cpSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";

export function makeFast(copy, player, skill) {
  for (const file of readdirSync(copy)) {
    if (/\.(png|md)$/.test(file) || !file.endsWith(".lua")) continue;
    writeFileSync(`${copy}/${file}`, readFileSync(`${copy}/${file}`, "utf8").replaceAll(/\binput\./g, "fake."));
  }
  const main = readFileSync(`${copy}/main.lua`, "utf8");
  writeFileSync(`${copy}/pilot.lua`, `skill = "${skill}"\n${readFileSync(player, "utf8").replace("function play()", "local function play()")}\nreturn play\n`);
  writeFileSync(`${copy}/main.lua`, `
local fake_held, fake_before, left = {}, {}, 0
fake = {
  down = function(b) return fake_held[b] == true end,
  pressed = function(b) return fake_held[b] == true and not fake_before[b] end,
  pointer = function() if fake_held.x then return fake_held.x, fake_held.y end end,
}
${main.replace("function update()", "local function real()").replace(/  Looks\.begin\(\)[^]*Looks\.finish\(\)\n/, "")}
local play = require("pilot")
local record, landed = {}, 0
function update()
  for i = 1, 60 do
    if state.won then return end
    if left == 0 then
      local what, count = play()
      fake_before, fake_held, left = fake_held, {}, count or 1
      record[#record + 1] = what .. ":" .. left
      for part in what:gmatch("[^+]+") do
        local x, y = part:match("@(%d+),(%d+)")
        if x then fake_held.x, fake_held.y = tonumber(x), tonumber(y) else fake_held[part] = true end
      end
    else fake_before = fake_held end
    left = left - 1
    real()
    if #state.log ~= landed then landed = #state.log; state.input = table.concat(record, ",") end
  end
end
`);
}
