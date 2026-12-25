// Compares the browser build with the native engine on 200 Pong games.
//
//     cargo build --release
//     WASI_SDK_PATH=/path/to/wasi-sdk crates/web/build.sh
//     node experiments/browser.mjs
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { loadGame } from "../crates/web/smolcade.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path, encoding) => readFileSync(root + path, encoding);
const wasm = read("target/wasm32-unknown-unknown/web/smolcade_web.wasm");
const json = read("games/pong/game.json", "utf8");
const lua = read("games/pong/main.lua", "utf8");

const GAMES = 200;
const TICKS = 5000;
const BITS = { none: 0, up: 1, down: 2 };
let state = 1;
const random = (n) => (state = (state * 48271) % 2147483647) % n;

const results = new Set();
let different = 0;
for (let seed = 1; seed <= GAMES; seed++) {
  const script = Array.from({ length: 60 }, () => [Object.keys(BITS)[random(3)], 1 + random(90)]);
  const held = script.flatMap(([button, ticks]) => Array(ticks).fill(BITS[button]));
  const game = await loadGame(wasm, json, lua, BigInt(seed));
  for (let t = 0; t < TICKS; t++) game.tick(held[t] ?? 0);

  const input = script.map((part) => part.join(":")).join(",");
  const args = ["sim", root + "games/pong", "--ticks", TICKS, "--seed", seed, "--input", input, "--json"];
  const native = JSON.parse(execFileSync(root + "target/release/smolcade", args.map(String))).hash;
  results.add(native);
  if (game.hash() !== native) {
    different++;
    console.log(`seed ${seed}: native ${native}, browser build ${game.hash()}`);
  }
}
console.log(`${different} of ${GAMES} games differed (${results.size} distinct results)`);
if (different > 0) process.exitCode = 1;
