// Compares the browser build with the native engine on Pong, on a script that is
// all maths, and on games that create and remove entities.
//
//     cargo build --release
//     WASI_SDK_PATH=/path/to/wasi-sdk crates/web/build.sh
//     node experiments/browser.mjs [folder ...]
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { loadGame } from "../crates/web/smolcade.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path, encoding) => readFileSync(root + path, encoding);
const wasm = read("target/wasm32-unknown-unknown/web/smolcade_web.wasm");

const BITS = { none: 0, up: 1, down: 2, left: 4, right: 8, a: 16 };
let state = 1;
const random = (n) => (state = (state * 48271) % 2147483647) % n;

async function compare(folder, games, ticks, buttons = ["none", "up", "down"]) {
  if (process.argv.length > 2 && !process.argv.includes(folder)) return;
  const json = read(`${folder}/game.json`, "utf8");
  const lua = read(`${folder}/main.lua`, "utf8");
  const results = new Set();
  let different = 0;
  for (let seed = 1; seed <= games; seed++) {
    const script = Array.from({ length: 60 }, () => [buttons[random(buttons.length)], 1 + random(90)]);
    const held = script.flatMap(([button, count]) => Array(count).fill(BITS[button]));
    const game = await loadGame(wasm, json, lua, BigInt(seed));
    for (let t = 0; t < ticks; t++) game.tick(held[t] ?? 0);

    const input = script.map((part) => part.join(":")).join(",");
    const args = ["sim", root + folder, "--ticks", ticks, "--seed", seed, "--input", input, "--json"];
    const native = JSON.parse(execFileSync(root + "target/release/smolcade", args.map(String))).hash;
    results.add(native);
    if (game.hash() !== native) different++;
  }
  console.log(`${folder}: ${different} of ${games} games differed (${results.size} distinct results)`);
  if (different > 0) process.exitCode = 1;
}

await compare("games/pong", 200, 5000);
await compare("experiments/maths", 100, 1000);
await compare("games/lawn", 100, 600, Object.keys(BITS));
await compare("experiments/objects", 100, 60);
