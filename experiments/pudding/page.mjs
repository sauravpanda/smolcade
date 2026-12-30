// Plays the real page in headless Chrome: by touch on a phone, upright and sideways, and by mouse and
// keys on a screen of 1280 by 800. Reports page errors, what happened, and frames per second.
//
//     node experiments/pudding/page.mjs [folder for screenshots]
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url)), out = process.argv[2] ?? `${root}target/pudding/page`;
const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg" };
mkdirSync(out, { recursive: true });
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const server = createServer((request, response) => {
  try {
    const path = normalize(decodeURIComponent(new URL(request.url, "http://localhost").pathname));
    const body = readFileSync(join(root, path));
    response.setHeader("Content-Type", TYPES[extname(path)] ?? "application/octet-stream");
    response.end(body);
  } catch { response.statusCode = 404; response.end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const page = `http://127.0.0.1:${server.address().port}/crates/web/play.html?game=pudding&seed=1`;
// Each size gets a browser of its own: a page in a tab at the back stands still.
const browsers = [];
async function browser() {
  const profile = mkdtempSync(join(tmpdir(), "pudding-"));
  const chrome = spawn(CHROME, ["--headless", "--no-first-run", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  browsers.push({ chrome, profile });
  return new Promise((done) => { let text = ""; chrome.stderr.on("data", (data) => { text += data; const found = text.match(/ws:\/\/\S+/); if (found) done(found[0]); }); });
}

async function open({ width, height, touch, scale }) {
  const socket = new WebSocket(await browser());
  await new Promise((done) => (socket.onopen = done));
  let id = 0, session;
  const open = new Map(), errors = [];
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) { const { done, fail } = open.get(message.id); message.error ? fail(new Error(message.error.message)) : done(message.result); }
    if (message.method === "Runtime.exceptionThrown") errors.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
    if (message.method === "Runtime.consoleAPICalled" && message.params.type === "error") errors.push(message.params.args.map((a) => a.value ?? a.description).join(" "));
    if (message.method === "Network.responseReceived" && message.params.response.status >= 400 && !message.params.response.url.endsWith("favicon.ico")) errors.push(`${message.params.response.status} ${message.params.response.url}`);
  };
  const send = (method, params = {}) => new Promise((done, fail) => { open.set(++id, { done, fail }); socket.send(JSON.stringify({ id, method, params, sessionId: session })); });
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  session = (await send("Target.attachToTarget", { targetId, flatten: true })).sessionId;
  await send("Runtime.enable"); await send("Network.enable"); await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: scale, mobile: touch });
  if (touch) await send("Emulation.setTouchEmulationEnabled", { enabled: true });
  await send("Page.navigate", { url: page });
  const run = async (expression) => (await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result.value;
  for (let i = 0; i < 100 && !(await run("!!document.querySelector('canvas')?.width && document.querySelector('canvas').width > 300")); i++) await wait(100);
  await wait(700);
  const box = await run("(() => { const b = document.querySelector('canvas').getBoundingClientRect(); return [b.x, b.y, b.width, b.height]; })()");
  // From a place in the game to one on the page.
  const at = (x, y) => ({ x: box[0] + (x / 480) * box[2], y: box[1] + (y / 320) * box[3] });
  const down = (x, y) => touch ? send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [at(x, y)] }) : send("Input.dispatchMouseEvent", { type: "mousePressed", button: "left", buttons: 1, clickCount: 1, ...at(x, y) });
  const up = (x, y) => touch ? send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }) : send("Input.dispatchMouseEvent", { type: "mouseReleased", button: "left", clickCount: 1, ...at(x, y) });
  const press = async (x, y, ms) => { await down(x, y); await wait(ms); await up(x, y); };
  const key = async (code, name, ms) => { await send("Input.dispatchKeyEvent", { type: "keyDown", code, key: name }); await wait(ms); await send("Input.dispatchKeyEvent", { type: "keyUp", code, key: name }); };
  const shot = async (name) => { const { data } = await send("Page.captureScreenshot", { format: "jpeg", quality: 88 }); writeFileSync(`${out}/${name}.jpg`, Buffer.from(data, "base64")); };
  const frames = (ms) => run(`new Promise((done) => { const times = []; const start = performance.now(); const next = (t) => { times.push(t); if (performance.now() - start < ${ms}) requestAnimationFrame(next); else { const gaps = times.slice(1).map((v, i) => v - times[i]).sort((a, b) => a - b); done([Math.round(1000 * gaps.length / (times.at(-1) - times[0])), Math.round(gaps.at(-1))]); } }; requestAnimationFrame(next); })`);
  return { press, key, shot, frames, errors, box, run };
}

let failed = false;
try {
  await Promise.all([["phone", { width: 390, height: 844, touch: true, scale: 3 }], ["sideways", { width: 844, height: 390, touch: true, scale: 3 }], ["desktop", { width: 1280, height: 800, touch: false, scale: 1 }]].map(async ([name, size]) => {
    const p = await open(size);
    await p.shot(`${name}-1-start`);
    const rates = [];
    for (let round = 1; round <= 2; round++) {
      if (name === "desktop" && round === 2) await p.key("Space", " ", 640); else await p.press(240, 200, 640);
      await wait(300);
      if (round === 1) await p.shot(`${name}-2-flight`);
      const flight = p.frames(5000);
      for (let i = 0; i < 6; i++) { await wait(500); if (name === "desktop" && round === 2) await p.key("Space", " ", 250); else await p.press(240, 200, 250); }
      rates.push(await flight);
      await wait(round === 1 ? 14000 : 9000);
      if (round === 1) { await p.shot(`${name}-3-shop`); await p.press(150, 79, 80); await wait(250); await p.shot(`${name}-4-bought`); await p.press(392, 246, 80); await wait(500); await p.shot(`${name}-5-again`); }
    }
    const shown = await p.run("document.getElementById('error').hidden ? '' : document.getElementById('error').textContent");
    if (shown) p.errors.push(shown);
    console.log(`${name}, ${size.width} by ${size.height}: game shown ${Math.round(p.box[2])} by ${Math.round(p.box[3])}; frames a second and longest frame in ms: ${rates.map((r) => r.join(", ")).join("; ")}; errors: ${p.errors.length ? p.errors.join(" | ") : "none"}`);
    if (p.errors.length) failed = true;
  }));
} finally {
  for (const { chrome } of browsers) chrome.kill();
  server.close(); server.closeAllConnections();
  await wait(500);
  for (const { profile } of browsers) rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
process.exit(failed ? 1 : 0);
