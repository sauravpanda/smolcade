// Plays recorded whole games again, in the real game with its pictures, natively and in the browser build
// run by Node, and compares them: their end, and the hash of their state.
//
//     node experiments/pudding/games.mjs 40 --fast          # records every game that is won, in target/pudding
//     node experiments/pudding/replay.mjs good1 good2 ...
import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { promisify } from "node:util";
import { loadGame } from "../../crates/web/smolcade.js";
import { playGame } from "../games.js";
import { root } from "../native.mjs";

const run = promisify(execFile), folder = "games/pudding", read = (path) => readFileSync(root + path, "utf8");
const files = { [folder]: ["game.json", "main.lua"].map((file) => read(`${folder}/${file}`)) };
const wasm = readFileSync(`${root}target/wasm32-unknown-unknown/web/smolcade_web.wasm`);
for (const name of process.argv.slice(2)) {
  const input = read(`target/pudding/${name}.txt`).trim(), seed = Number(name.match(/\d+$/)[0]);
  const steps = [...input.matchAll(/([^:]+):(\d+),?/g)].map(([, held, count]) => [held, Number(count)]), ticks = steps.reduce((sum, [, count]) => sum + count, 0);
  const native = run(`${root}target/release/smolcade`, ["sim", root + folder, "--seed", seed, "--ticks", ticks, "--input", input, "--json"].map(String), { maxBuffer: 1 << 28 });
  const start = performance.now(), browser = String(await playGame(loadGame, wasm, files, read, { folder, ticks, seed, steps })), took = performance.now() - start;
  const { hash, state } = JSON.parse((await native).stdout);
  const same = browser === String(hash);
  console.log(`${name}: ${ticks} ticks, cherry ${state.won ? `after ${state.won}` : "NOT reached"}, hashes ${same ? "equal" : `DIFFER: ${hash} and ${browser}`}, ${(took / ticks).toFixed(3)} ms a tick in the browser build`);
  if (!same || !state.won) process.exitCode = 1;
}
