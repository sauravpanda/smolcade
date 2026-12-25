// Puts the start page, the player and the games into one folder of static files
// that works from any path of any web server. Build the engine first.
//
//     node crates/web/bundle.mjs [folder]     default: target/demo
//
// The default folder is replaced. Any other has to be new or empty.
import { copyFile, mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { GAMES } from "./games.js";
import { WASM } from "./paths.js";

const here = fileURLToPath(new URL(".", import.meta.url));
const root = resolve(here, "../..");
const FILES = [
  "index.html", "play.html", "style.css",
  "start.js", "games.js", "play.js", "player.js", "input.js", "buttons.js", "smolcade.js",
];

const folders = (await readdir(join(root, "games"), { withFileTypes: true }))
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);
const missing = folders.filter((name) => !Object.hasOwn(GAMES, name));
const extra = Object.keys(GAMES).filter((name) => !folders.includes(name));
if (missing.length || extra.length) {
  throw new Error(
    `crates/web/games.js and games/ differ. Not listed: ${missing.join(", ") || "none"}. ` +
      `No such folder: ${extra.join(", ") || "none"}.`,
  );
}

const out = process.argv[2] ? resolve(process.argv[2]) : join(root, "target/demo");
if (process.argv[2]) {
  const old = await readdir(out).catch(() => []);
  if (old.length) throw new Error(`${out} is not empty.`);
} else {
  await rm(out, { recursive: true, force: true });
}

await mkdir(out, { recursive: true });
for (const file of FILES) await copyFile(join(here, file), join(out, file));
await copyFile(join(here, WASM), join(out, "smolcade_web.wasm"));
await writeFile(
  join(out, "paths.js"),
  'export const WASM = "smolcade_web.wasm";\nexport const GAMES_FOLDER = "games/";\n',
);
for (const name of folders) {
  await mkdir(join(out, "games", name), { recursive: true });
  for (const file of ["game.json", "main.lua"]) {
    await copyFile(join(root, "games", name, file), join(out, "games", name, file));
  }
}
console.log(`${folders.length} games in ${out}`);
