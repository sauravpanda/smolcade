// How long a tick of a whole game takes in the browser build, run by Node: the rules, the screen and the
// list of what to draw. Drawing itself is not part of it.
//
//     smolcade sim games/underknock --player experiments/underknock/player.lua --skill average --seed 3 --ticks 60000 --json > game.json
//     node experiments/underknock/speed.mjs game.json
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { loadGame } from "../../crates/web/smolcade.js";

const root = fileURLToPath(new URL("../..", import.meta.url)), read = (path) => readFileSync(root + path, "utf8");
const { input, hash } = JSON.parse(readFileSync(process.argv[2], "utf8"));
const wasm = readFileSync(`${root}target/wasm32-unknown-unknown/web/smolcade_web.wasm`), folder = "games/underknock/";
const game = await loadGame(wasm, read(`${folder}game.json`), read(`${folder}main.lua`), 3n, (file) => read(folder + file));
const BUTTONS = { up: 1, down: 2, left: 4, right: 8, a: 16, b: 32, none: 0 };
const rules = [], lists = [];
for (const step of input.split(",")) {
  const [held, count = "1"] = step.split(":"), buttons = held.split("+").reduce((sum, name) => sum | BUTTONS[name], 0);
  for (let i = 0; i < Number(count); i++) {
    let start = performance.now();
    game.tick(buttons, null);
    rules.push(performance.now() - start);
    start = performance.now();
    game.scene();
    lists.push(performance.now() - start);
  }
}
const at = (list, share) => [...list].sort((a, b) => a - b)[Math.floor((list.length - 1) * share)].toFixed(1);
for (const [name, list] of [["rules and screen", rules], ["list to draw", lists]]) console.log(`${name}: median ${at(list, 0.5)} ms, 99% ${at(list, 0.99)} ms, worst ${at(list, 1)} ms, over ${list.length} ticks`);
console.log(game.hash() === hash ? "The result is the same as in the native game." : `Another result than native: ${game.hash()} and ${hash}`);
