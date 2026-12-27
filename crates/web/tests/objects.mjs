// Compares the browser build with the native engine on games that create and
// remove entities, on the text of caught errors and on several files. experiments/browser.mjs
// does the same for other games.
//
//     cargo build --release
//     WASI_SDK_PATH=/path/to/wasi-sdk crates/web/build.sh
//     node crates/web/tests/objects.mjs [folder ...]
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { loadGame } from "../smolcade.js";

const SEEDS = 100;
const root = fileURLToPath(new URL("../../..", import.meta.url));
const wasm = readFileSync(root + "target/wasm32-unknown-unknown/web/smolcade_web.wasm");

const BITS = { none: 0, up: 1, down: 2, left: 4, right: 8, a: 16, "right+a": 24, "up+left": 5, "@40,30": 0, "@200.5,150": 0 };
const pointer = (held) => (held.startsWith("@") ? held.slice(1).split(",").map(Number) : null);
const BUTTONS = Object.keys(BITS);
let state = 1;
const random = (n) => (state = (state * 48271) % 2147483647) % n;

async function compare(folder, ticks) {
  if (process.argv.length > 2 && !process.argv.includes(folder)) return;
  const json = readFileSync(`${root}${folder}/game.json`, "utf8");
  const lua = readFileSync(`${root}${folder}/main.lua`, "utf8");
  const results = new Set();
  let different = 0;
  for (let seed = 1; seed <= SEEDS; seed++) {
    const script = Array.from({ length: 20 }, () => [BUTTONS[random(BUTTONS.length)], 1 + random(60)]);
    const held = script.flatMap(([button, count]) => Array(count).fill(button));
    const read = (file) => readFileSync(`${root}${folder}/${file}`, "utf8");
    const game = await loadGame(wasm, json, lua, BigInt(seed), read);
    for (let t = 0; t < ticks; t++) game.tick(BITS[held[t] ?? "none"], pointer(held[t] ?? "none"));

    const input = script.map((part) => part.join(":")).join(",");
    const args = ["sim", root + folder, "--ticks", ticks, "--seed", seed, "--input", input, "--json"];
    const native = JSON.parse(execFileSync(root + "target/release/smolcade", args.map(String))).hash;
    results.add(native);
    if (game.hash() !== native) different++;
  }
  console.log(`${folder}: ${different} of ${SEEDS} games differed (${results.size} distinct results)`);
  if (different > 0) process.exitCode = 1;
}

// A page that draws often gets the still pictures in small changes. In the end it must have
// the same as one that draws for the first time.
async function compareLandscape(folder, ticks) {
  if (process.argv.length > 2 && !process.argv.includes(folder)) return;
  const [json, lua] = ["game.json", "main.lua"].map((file) => readFileSync(`${root}${folder}/${file}`, "utf8"));
  const [often, once] = [await loadGame(wasm, json, lua), await loadGame(wasm, json, lua)];
  const start = JSON.stringify(often.scene().landscape);
  for (let t = 0; t < ticks; t++) {
    const held = BITS[["right", "down", "left", "up"][Math.floor(t / 90) % 4]];
    for (const game of [often, once]) game.tick(held);
    if (t % 3 === 0) often.scene();
  }
  const [a, b] = [often, once].map((game) => JSON.stringify(game.scene().landscape));
  const ok = a === b && a !== start;
  console.log(`${folder}: the landscape after ${ticks} ticks is ${ok ? "the same" : "WRONG"} when read in changes`);
  if (!ok) process.exitCode = 1;
}

await compare("games/lawn", 600);
await compare("games/platformer", 600);
await compare("games/shooter", 600);
await compare("games/smolony", 1500);
await compare("crates/core/tests/walls", 100);
await compare("crates/core/tests/objects", 60);
await compare("crates/core/tests/errors", 40);
await compare("crates/core/tests/sprites", 100);
await compare("crates/core/tests/files", 100);
await compare("crates/core/tests/camera", 600);
await compare("crates/core/tests/team", 600);
await compare("crates/core/tests/landscape", 600);
await compareLandscape("crates/core/tests/landscape", 1500);
