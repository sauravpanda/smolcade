// Builds the website: plain files for any web server. Build the engine first
// (crates/web/build.sh), and take the pictures if they changed (capture.mjs).
//
//     node site/build.mjs [folder]     default: target/site, which is replaced
//
// Needs avifenc and cwebp, for the pictures of the games. In the folder:
//
//     index.html, games/NAME, games/NAME/play, notices   the pages
//     static/NAME-HASH/                                  everything else. The address changes with
//                                                        the content, so it can be kept for ever
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, extname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { GAMES } from "../crates/web/games.js";
import { SITE_GAMES } from "./games.mjs";
import { gamePage, homePage, missingPage, noticesPage, playPage, SITE } from "./pages.mjs";

const run = promisify(execFile);
const here = fileURLToPath(new URL(".", import.meta.url));
const root = resolve(here, "..");
const out = resolve(process.argv[2] ?? join(root, "target/site"));
const ENGINE = [
  "buttons.js", "input.js", "player.js", "recolor.js", "smolcade.js", "text.js", "webgl.js", "smolcade_web.wasm",
  "tape.js", "takeover.js", "takeover.css",
];

const without = Object.keys(GAMES).filter((name) => !SITE_GAMES[name]);
if (without.length) {
  throw new Error(`Every game gets a page. Add ${without.join(", ")} to site/games.mjs, as docs/website.md says.`);
}

const work = await mkdtemp(join(tmpdir(), "smolcade-site-"));
const bundle = join(work, "bundle");
await run(process.execPath, [join(root, "crates/web/bundle.mjs"), bundle]);

if (process.argv[2] && (await readdir(out).catch(() => [])).length) throw new Error(`${out} is not empty.`);
await rm(out, { recursive: true, force: true });

async function save(path, content) {
  const file = join(out, path);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, content);
}

// Puts files into a folder with a name that changes with them, and returns its address.
async function publish(name, files) {
  const hash = createHash("sha256");
  for (const [file, content] of Object.entries(files)) hash.update(file).update("\0").update(content).update("\0");
  const folder = `static/${name}-${hash.digest("hex").slice(0, 10)}`;
  await Promise.all(Object.entries(files).map(([file, content]) => save(`${folder}/${file}`, content)));
  return `/${folder}/`;
}

const readAll = async (folder, names) =>
  Object.fromEntries(await Promise.all(names.map(async (name) => [name, await readFile(join(folder, name))])));

async function filesIn(folder) {
  const entries = await readdir(folder, { recursive: true, withFileTypes: true });
  return entries.filter((entry) => entry.isFile()).map((entry) => relative(folder, join(entry.parentPath, entry.name)));
}

// Packs a PNG file. That takes long, so the results are kept in target/site-cache.
async function pack(content, type, command) {
  const line = command("from", "to");
  const key = createHash("sha256").update(line.join(" ")).update(content).digest("hex").slice(0, 24);
  const kept = join(root, "target/site-cache", `${key}.${type}`);
  const old = await readFile(kept).catch(() => null);
  if (old) return old;
  const [from, to] = [join(work, `${key}.png`), join(work, `${key}.${type}`)];
  await writeFile(from, content);
  const [program, ...args] = command(from, to);
  await run(program, args);
  const packed = await readFile(to);
  await mkdir(dirname(kept), { recursive: true });
  await writeFile(kept, packed);
  return packed;
}

// Smaller pictures for a game. The ones that take a team's color are AVIF with full color
// (4:4:4): the player replaces exact shades of magenta, which JPEG and lossy WebP smear.
async function packPictures(json, files) {
  const scene = JSON.parse(json);
  const recolored = new Set(
    Object.values(scene.sprites ?? {}).filter((sprite) => sprite.recolor).map((sprite) => sprite.image ?? scene.image),
  );
  const names = {};
  await Promise.all(
    Object.keys(files).filter((name) => extname(name) === ".png").map(async (name) => {
      const base = basename(name, ".png");
      const [small, exact] = await Promise.all([
        pack(files[name], "avif", (from, to) => ["avifenc", "-y", "444", "-q", "70", "--qalpha", "95", "-s", "6", "-j", "2", from, to]),
        pack(files[name], "webp", (from, to) => ["cwebp", "-quiet", "-lossless", "-z", "6", from, "-o", to]),
      ]);
      // Small sheets, such as buttons, stay exact.
      const keep = !recolored.has(name) && exact.length < 500_000;
      delete files[name];
      names[name] = `${base}.${keep ? "webp" : "avif"}`;
      files[names[name]] = keep ? exact : small;
    }),
  );
  if (scene.image) scene.image = names[scene.image];
  for (const sprite of Object.values(scene.sprites ?? {})) if (sprite.image) sprite.image = names[sprite.image];
  files["game.json"] = Buffer.from(JSON.stringify(scene));
}

const engineFiles = await readAll(bundle, ENGINE);
const shared = await readAll(join(here, "pages"), ["site.css", "home.js", "play.js", "play.css", "copy.js"]);
const [engine, pages] = await Promise.all([publish("engine", engineFiles), publish("pages", shared)]);

const notices = (await readFile(join(bundle, "notices.html"), "utf8")).match(/<h1>[\s\S]*(?=<\/main>)/)[0];

const games = await Promise.all(
  Object.entries(SITE_GAMES).map(async ([name, entry]) => {
    const folder = join(bundle, "games", name);
    const files = await readAll(folder, await filesIn(folder));
    const lua = Object.entries(files).filter(([file]) => file.endsWith(".lua"));
    const lines = lua.reduce((sum, [, text]) => sum + text.toString().trimEnd().split("\n").length, 0);
    const pictures = await readAll(
      join(here, "pictures", name),
      [...entry.shots.flatMap((_, i) => [`${i + 1}.webp`, `${i + 1}-small.webp`]), "share.jpg"],
    ).catch((error) => {
      throw new Error(`No picture ${error.path}. Take them with: node site/capture.mjs ${name}`);
    });
    // `hold` may move to games.js, for all who show the games. Then that one counts.
    const { size, background } = JSON.parse(files["game.json"]);
    const game = { name, size, background, ...GAMES[name], ...entry, hold: GAMES[name].hold ?? entry.hold, lines };
    if (entry.painted) await packPictures(files["game.json"], files);
    const order = Object.keys(files).sort();
    game.files = order.map((file) => [file, files[file].length]);
    game.bytes = Object.values(files).reduce((sum, { length }) => sum + length, 0);
    [game.at, game.pictures] = await Promise.all([
      publish(name, Object.fromEntries(order.map((file) => [file, files[file]]))),
      publish(`${name}-pictures`, pictures),
    ]);
    return game;
  }),
);

const site = { engine, pages, games, wasmBytes: engineFiles["smolcade_web.wasm"].length };
await Promise.all([
  save("index.html", homePage(site)),
  save("404.html", missingPage(site)),
  save("notices/index.html", noticesPage(site, notices)),
  ...games.flatMap((game) => [
    save(`games/${game.name}/index.html`, gamePage(site, game)),
    save(`games/${game.name}/play/index.html`, playPage(site, game)),
  ]),
  save("robots.txt", `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`),
  save(
    "sitemap.xml",
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${["/", ...games.map(({ name }) => `/games/${name}`)].map((path) => `  <url><loc>${SITE}${path}</loc></url>`).join("\n")}\n</urlset>\n`,
  ),
]);
await rm(work, { recursive: true, force: true });
for (const { name, bytes } of games) console.log(`${name}: ${(bytes / 1e6).toFixed(2)} MB`);
console.log(`${games.length} games in ${out}`);
