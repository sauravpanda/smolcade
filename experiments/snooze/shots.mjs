// Takes pictures of chosen moments of a simulated night, for a look at the game.
//
//     node experiments/snooze/shots.mjs good:bed=2 7 3000,9000 target/look/bed2     # skill, seed, ticks, folder
//     node experiments/snooze/shots.mjs - 1 1,40 target/look/start "none:30,@220,388:2"  # with this input instead
//
// WIDTH=960 makes them larger. It lets site/capture.html draw, as site/capture.mjs does.
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { WASM } from "../../crates/web/paths.js";

const root = fileURLToPath(new URL("../..", import.meta.url));
const [skill, seed, list, out, given] = process.argv.slice(2), ticks = list.split(",").map(Number);
const input = given ?? JSON.parse(execFileSync(`${root}target/release/smolcade`, ["sim", "games/snooze", "--player", "experiments/snooze/player.lua", "--skill", skill, "--seed", seed, "--ticks", Math.max(...ticks), "--json"].map(String), { cwd: root, maxBuffer: 1 << 28 })).input;
mkdirSync(out, { recursive: true });
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".wasm": "application/wasm" };
const job = { game: "snooze", seed: Number(seed), input, ticks, width: Number(process.env.WIDTH ?? 600), height: Number(process.env.WIDTH ?? 600) * 1.65, type: "image/jpeg" };
const profile = mkdtempSync(join(tmpdir(), "snooze-"));
let browser;
await new Promise((done, fail) => {
  const server = createServer(async (request, response) => {
    const path = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
    if (request.method === "POST") {
      const parts = [];
      for await (const part of request) parts.push(part);
      response.end();
      if (path === "/failed") fail(new Error(Buffer.concat(parts).toString()));
      else if (path === "/done") { server.close(); server.closeAllConnections(); done(); } else writeFileSync(join(out, `${path.split("/").pop().padStart(6, "0")}.jpg`), Buffer.concat(parts));
    } else if (path === "/job") response.end(JSON.stringify(job));
    else if (path === "/site/capture-paths.js") { response.setHeader("Content-Type", "text/javascript"); response.end(`export const WASM = ${JSON.stringify(join("/crates/web", WASM))};\nexport const GAMES_FOLDER = "/games/";\n`); }
    else try { const file = readFileSync(join(root, normalize(path))); response.setHeader("Content-Type", TYPES[extname(path)] ?? "application/octet-stream"); response.end(file); } catch { response.statusCode = 404; response.end(); }
  }).listen(0, "127.0.0.1", () => {
    browser = spawn(process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless", "--no-first-run", `--user-data-dir=${profile}`, `http://127.0.0.1:${server.address().port}/site/capture.html`], { stdio: "ignore" });
  });
  setTimeout(() => fail(new Error("No picture after two minutes.")), 120_000).unref();
});
await new Promise((gone) => browser.once("exit", gone).kill());
rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
console.log(`${ticks.length} pictures in ${out}`);
