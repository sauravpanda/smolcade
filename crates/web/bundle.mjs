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
import { loadGame } from "./smolcade.js";

const here = fileURLToPath(new URL(".", import.meta.url));
const root = resolve(here, "../..");
const FILES = [
  "index.html", "play.html", "style.css",
  "start.js", "games.js", "play.js", "player.js", "text.js", "webgl.js", "recolor.js", "input.js", "buttons.js", "smolcade.js",
  "tape.js", "takeover.js", "takeover.css",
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
const wasm = await readFile(join(here, WASM));
for (const name of folders) {
  await mkdir(join(out, "games", name), { recursive: true });
  const read = (file) => readFile(join(root, "games", name, file), "utf8");
  const [json, lua] = await Promise.all([read("game.json"), read("main.lua")]);
  const { image, sprites = {} } = JSON.parse(json);
  const images = new Set([image, ...Object.values(sprites).map((sprite) => sprite.image)]);
  const files = ["game.json", "main.lua", ...[...images].filter(Boolean)];
  // Loading the game shows which other Lua files it needs.
  await loadGame(wasm, json, lua, 1n, (file) => {
    files.push(file);
    return read(file);
  });
  for (const file of files) {
    await copyFile(join(root, "games", name, file), join(out, "games", name, file));
  }
}
await mkdir(join(out, "pictures"));
for (const [name, { picture }] of Object.entries(GAMES)) {
  if (picture) await copyFile(join(here, "pictures", picture), join(out, "pictures", picture));
  else console.warn(`${name} has no picture in crates/web/games.js.`);
}
// The list of games for programs that cannot read games.js, such as the iPhone app.
const list = Object.entries(GAMES).map(([name, game]) => ({ name, ...game }));
await writeFile(join(out, "games.json"), `${JSON.stringify(list, null, 2)}\n`);
console.log(`${folders.length} games in ${out}`);
