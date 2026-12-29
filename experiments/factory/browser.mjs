// Plays recorded games of Wickwork in the browser build, run by Node, and natively, and compares them.
//
//     node experiments/factory/games.mjs 5 quick              # records them in target/factory
//     node experiments/factory/browser.mjs quick1 quick2 ...
import { readFileSync } from "node:fs";
import { loadGame } from "../../crates/web/smolcade.js";
import { playGame } from "../games.js";
import { compare, nativeHashes, root } from "../native.mjs";

const read = (path) => readFileSync(root + path, "utf8");
const folder = "games/factory", files = { [folder]: ["game.json", "main.lua"].map((file) => read(`${folder}/${file}`)) };
const wasm = readFileSync(`${root}target/wasm32-unknown-unknown/web/smolcade_web.wasm`);
const games = process.argv.slice(2).map((name) => {
  const steps = read(`target/factory/${name}.txt`).trim().split(/,(?=[a-z@])/).map((step) => {
    const at = step.lastIndexOf(":");
    return [step.slice(0, at), Number(step.slice(at + 1))];
  });
  return { kind: "Wickwork, whole games", folder, seed: Number(name.match(/\d+$/)[0]), steps, ticks: steps.reduce((sum, [, count]) => sum + count, 0) };
});
const native = nativeHashes(games), browser = [];
for (const game of games) browser.push(await playGame(loadGame, wasm, files, read, game));
const { ok, lines } = compare(games, await native, browser);
console.log(lines.join("\n"), `\n${games.map((game) => game.ticks).join(", ")} ticks`);
if (!ok || !games.length) process.exitCode = 1;
