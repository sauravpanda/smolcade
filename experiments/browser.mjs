// Compares the browser build, run by Node, with the native engine.
// real-browsers.mjs does the same in any browser.
//
//     cargo build --release
//     WASI_SDK_PATH=/path/to/wasi-sdk crates/web/build.sh
//     node experiments/browser.mjs
import { readFileSync } from "node:fs";
import { loadGame } from "../crates/web/smolcade.js";
import { GAMES, playGame } from "./games.js";
import { compare, nativeHashes, root } from "./native.mjs";

const wasm = readFileSync(root + "target/wasm32-unknown-unknown/web/smolcade_web.wasm");
const read = (path) => readFileSync(root + path, "utf8");
const files = {};
for (const { folder } of GAMES) {
  files[folder] ??= ["game.json", "main.lua"].map((f) => read(`${folder}/${f}`));
}

const native = nativeHashes(GAMES);
const browser = [];
for (const game of GAMES) browser.push(await playGame(loadGame, wasm, files, read, game));

const { ok, lines } = compare(GAMES, await native, browser);
console.log(lines.join("\n"));
if (!ok) process.exitCode = 1;
