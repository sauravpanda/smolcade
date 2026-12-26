// Puts the start page, the player and the games into one folder of static files
// that works from any path of any web server. Build the engine first.
//
//     node crates/web/bundle.mjs [--draft] [folder]     default: target/demo
//
// The default folder is replaced. Any other has to be new or empty. Stops if a
// licence notice is missing. With --draft it goes on, for testing only, and the
// notices page says what is missing.
import { copyFile, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { GAMES } from "./games.js";
import { collectNotices } from "./notices.mjs";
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

const args = process.argv.slice(2);
const draft = args.includes("--draft");
const folder = args.find((arg) => arg !== "--draft");
const { html: notices, problems } = await collectNotices();
if (problems.length) {
  const list = `Licence notices are missing:\n- ${problems.join("\n- ")}`;
  if (!draft) throw new Error(`${list}\nTo test without them, add --draft. Do not publish that folder.`);
  console.warn(`${list}\nDraft only. Do not publish this folder.`);
}

const out = folder ? resolve(folder) : join(root, "target/demo");
if (folder) {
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
  'export const WASM = "smolcade_web.wasm";\nexport const GAMES_FOLDER = "games/";\nexport const NOTICES = "notices.html";\n',
);
await writeFile(join(out, "notices.html"), notices);
for (const name of folders) {
  await mkdir(join(out, "games", name), { recursive: true });
  const { image } = JSON.parse(await readFile(join(root, "games", name, "game.json"), "utf8"));
  for (const file of ["game.json", "main.lua", ...(image ? [image] : [])]) {
    await copyFile(join(root, "games", name, file), join(out, "games", name, file));
  }
}
console.log(`${folders.length} games in ${out}`);
