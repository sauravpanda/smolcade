// Tests the browser build in browsers that cannot be driven by a script.
//
//     cargo build --release
//     WASI_SDK_PATH=/path/to/wasi-sdk crates/web/build.sh
//     node experiments/real-browsers.mjs [port]
//
// Then open these in a browser on this machine or in a simulator:
//
//     /experiments/hashes.html?name=safari   plays every game in games.js and
//                                            compares the hashes with native
//     /crates/web/play.html?record=safari    the real player. Reports speed, size
//                                            and input every second. Each report's
//                                            input is replayed natively and compared.
//                                            Add &game=shooter for another game, or
//                                            &keys to have the page press keys
//
// The folder made by crates/web/bundle.mjs is served too, at /target/demo/.
//
// Everything is printed here as one JSON object per line.
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { GAMES } from "./games.js";
import { compare, nativeHash, nativeHashes, root } from "./native.mjs";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".json": "application/json",
  ".wasm": "application/wasm",
};
const FOLDERS = [
  "crates/web/", "experiments/", "games/", "target/demo/", "target/wasm32-unknown-unknown/web/",
];

const print = (line) => console.log(JSON.stringify(line));
const native = nativeHashes(GAMES);
const plays = new Map();

const HELD = { 0: "none", 1: "up", 2: "down", 4: "left", 8: "right", 16: "a", 32: "b" };
const held = ([buttons, x, y]) => {
  const parts = Object.keys(HELD).filter((bit) => buttons & bit).map((bit) => HELD[bit]);
  if (x !== undefined) parts.push(`@${x},${y}`);
  return parts.join("+") || "none";
};

// The recorded ticks as `sim --input` steps, with equal neighbours joined.
function toSteps(inputs) {
  const steps = [];
  for (const input of inputs) {
    const name = held(input);
    if (steps.at(-1)?.[0] === name) steps.at(-1)[1]++;
    else steps.push([name, 1]);
  }
  return steps;
}

async function onHashes(name, agent, { hashes, seconds }) {
  const { ok, lines } = compare(GAMES, await native, hashes);
  print({ name, agent, ok, seconds: Math.round(seconds * 10) / 10, results: lines });
  return `${ok ? "All match" : "DIFFERENT"}\n${lines.join("\n")}`;
}

async function onPlay(name, folder, agent, report) {
  const { from, seed, inputs, hash, time, ...rest } = report;
  // A reload starts a new game.
  if (from === 0) plays.set(name, { inputs: [], time: null });
  const play = plays.get(name);
  if (!play || play.inputs.length !== from) return print({ name, lost: true });
  const elapsed = play.time === null ? null : (time - play.time) / 1000;
  play.time = time;
  play.inputs.push(...inputs);
  const ticks = play.inputs.length;
  const game = { folder, ticks, seed, steps: toSteps(play.inputs) };
  print({
    name,
    folder,
    ticks,
    ticksPerSecond: elapsed && Math.round((inputs.length / elapsed) * 10) / 10,
    framesPerSecond: elapsed && Math.round((rest.frames / elapsed) * 10) / 10,
    matchesNative: hash === null ? null : hash === (await nativeHash(game)),
    input: [...new Set(inputs.map(held))].slice(0, 4),
    ...rest,
    ...(from === 0 && { agent }),
  });
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url, "http://localhost");
  const agent = request.headers["user-agent"];
  try {
    if (request.method === "POST") {
      let body = "";
      for await (const chunk of request) body += chunk;
      const name = url.searchParams.get("name") ?? url.searchParams.get("record") ?? "unnamed";
      let answer = "";
      if (url.pathname === "/hashes") answer = await onHashes(name, agent, JSON.parse(body));
      else if (url.pathname === "/play") {
        const game = url.searchParams.get("game") ?? "pong";
        if (!/^[\w-]+$/.test(game)) throw new Error("not a game");
        await onPlay(name, `games/${game}`, agent, JSON.parse(body));
      }
      else print({ name, agent, failed: body });
      return response.end(answer);
    }
    const path = normalize(decodeURIComponent(url.pathname)).slice(1);
    if (!FOLDERS.some((folder) => path.startsWith(folder))) throw new Error("not served");
    let content = await readFile(join(root, path));
    if (path.endsWith("/play.html") && url.searchParams.has("record")) {
      content = String(content).replace("<head>", '<head><script src="/experiments/record.js"></script>');
    }
    response.setHeader("Content-Type", TYPES[extname(path)] ?? "text/plain; charset=utf-8");
    response.setHeader("Cache-Control", "no-store");
    response.end(content);
  } catch (error) {
    response.statusCode = 404;
    response.end(error.message);
  }
});

const port = Number(process.argv[2] ?? 8000);
server.listen(port, "127.0.0.1", () => print({ listening: `http://127.0.0.1:${port}` }));
