// Takes the pictures of the games for the website, by letting a simulated player play them.
// Build the engine for the browser and the command first.
//
//     node site/capture.mjs                          every picture that games.mjs lists
//     node site/capture.mjs pong                     those of one game
//     node site/capture.mjs pong --look 300 [folder]  one every 300 ticks, to choose from
//
// Needs Chrome, or another Chromium named in CHROME, and cwebp.
import { execFile, spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { GAMES } from "../crates/web/games.js";
import { WASM } from "../crates/web/paths.js";
import { SITE_GAMES } from "./games.mjs";

const run = promisify(execFile);
const root = fileURLToPath(new URL("..", import.meta.url));
const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const TYPES = { ".mjs": "text/javascript", ".html": "text/html", ".js": "text/javascript", ".wasm": "application/wasm" };

// Plays without a screen, and returns what the player held.
async function record(game, { player, skill, seed }, ticks) {
  const args = ["sim", `games/${game}`, "--player", player, "--seed", seed, "--ticks", ticks, "--json"];
  if (skill) args.push("--skill", skill);
  const { stdout } = await run("target/release/smolcade", args.map(String), { cwd: root, maxBuffer: 1 << 28 });
  return JSON.parse(stdout).input;
}

// Plays the same in a browser, and calls `save` with a picture of each of the `ticks`, and with
// the preview for shared links if the job has a title.
async function film(job, save) {
  const profile = await mkdtemp(join(tmpdir(), "smolcade-"));
  let browser;
  let server;
  try {
    await new Promise((done, failed) => {
      server = createServer(async (request, response) => {
        try {
          const path = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
          if (request.method === "POST") {
            const parts = [];
            for await (const part of request) parts.push(part);
            const body = Buffer.concat(parts);
            if (path === "/failed") failed(new Error(body.toString()));
            else if (path === "/done") done();
            else await save(path.split("/").pop(), body);
            response.end();
          } else if (path === "/job") response.end(JSON.stringify(job));
          else if (path === "/site/capture-paths.js") {
            response.setHeader("Content-Type", "text/javascript");
            response.end(`export const WASM = ${JSON.stringify(join("/crates/web", WASM))};\nexport const GAMES_FOLDER = "/games/";\n`);
          } else {
            const file = join(root, normalize(path));
            response.setHeader("Content-Type", TYPES[extname(file)] ?? "application/octet-stream");
            response.end(await readFile(file));
          }
        } catch (error) {
          response.statusCode = 404;
          response.end();
          if (request.method === "POST") failed(error);
        }
      });
      server.listen(0, "127.0.0.1", () => {
        browser = spawn(
          CHROME,
          ["--headless", "--no-first-run", `--user-data-dir=${profile}`, `http://127.0.0.1:${server.address().port}/site/capture.html`],
          { stdio: "ignore" },
        );
        browser.on("error", failed);
        browser.on("exit", () => failed(new Error("The browser stopped.")));
      });
      setTimeout(() => failed(new Error("No picture after three minutes.")), 180_000).unref();
    });
  } finally {
    server?.close();
    server?.closeAllConnections();
    if (browser?.exitCode === null) {
      await new Promise((gone) => browser.once("exit", gone).kill());
    }
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

const args = process.argv.slice(2);
const look = args.indexOf("--look");
const [every, folder] = look < 0 ? [] : args.splice(look).slice(1);
const names = args.length ? args : Object.keys(SITE_GAMES);

for (const name of names) {
  const { play, shots } = SITE_GAMES[name];
  const ticks = every ? Array.from({ length: 24 }, (_, i) => (i + 1) * Number(every)) : shots.map((shot) => shot.tick);
  const input = await record(name, play, Math.max(...ticks));
  const out = every ? folder ?? join(root, "target/look", name) : join(root, "site/pictures", name);
  await mkdir(out, { recursive: true });
  const [wide, high] = JSON.parse(await readFile(join(root, "games", name, "game.json"), "utf8")).size;
  const width = every ? 640 : 1280;
  const size = { width, height: Math.round((width * high) / wide) };
  const job = { game: name, seed: play.seed, input, ticks, ...size, type: every ? "image/jpeg" : "image/png" };
  if (!every) Object.assign(job, { title: GAMES[name].title, color: SITE_GAMES[name].color, focus: SITE_GAMES[name].focus ?? 0 });
  await film(job, async (tick, picture) => {
    if (every) return writeFile(join(out, `${tick.padStart(6, "0")}.jpg`), picture);
    if (tick === "share") return writeFile(join(out, "share.jpg"), picture);
    const shot = ticks.indexOf(Number(tick)) + 1;
    const png = join(out, `${shot}.png`);
    await writeFile(png, picture);
    // Flat colors stay sharp and small without loss. Painted pictures do not.
    const how = SITE_GAMES[name].painted ? ["-q", "82", "-m", "6"] : ["-lossless", "-z", "9"];
    const pack = (to, ...more) => run("cwebp", ["-quiet", ...how, ...more, png, "-o", join(out, to)]);
    await Promise.all([pack(`${shot}.webp`), pack(`${shot}-small.webp`, "-resize", "640", "0")]);
    await rm(png);
  });
  console.log(`${name}: ${ticks.length} pictures in ${out}`);
}
