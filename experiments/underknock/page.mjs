// Plays the real page in a headless Chrome: with a thumb on a phone's screen of 375 by 812, and with
// keys at 1280 by 800. Fails if the page reports an error. Build the engine for the browser first.
//
//     node experiments/underknock/page.mjs [folder for screenshots]
//
// Uses Chrome, or another Chromium named in CHROME.
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url)), out = process.argv[2] ?? `${root}target/underknock/page`;
const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".json": "application/json", ".png": "image/png" };
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
mkdirSync(out, { recursive: true });

const server = createServer((request, response) => {
  try {
    const file = join(root, normalize(decodeURIComponent(new URL(request.url, "http://localhost").pathname)));
    const data = readFileSync(file);
    response.setHeader("Content-Type", TYPES[extname(file)] ?? "application/octet-stream");
    response.end(data);
  } catch { response.statusCode = 404; response.end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const page = `http://127.0.0.1:${server.address().port}/crates/web/play.html?game=underknock&seed=1`;
const profile = mkdtempSync(join(tmpdir(), "underknock-"));
const chrome = spawn(CHROME, ["--headless", "--no-first-run", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
const address = await new Promise((done) => { let text = ""; chrome.stderr.on("data", (part) => { text += part; const found = /ws:\/\/\S+/.exec(text); if (found) done(found[0]); }); });

const socket = new WebSocket(address), waiting = new Map();
let count = 0, problems = [];
await new Promise((done) => { socket.onopen = done; });
socket.onmessage = ({ data }) => {
  const { id, result, error, method, params } = JSON.parse(data);
  if (id) { const { done, fail } = waiting.get(id); waiting.delete(id); if (error) fail(new Error(error.message)); else done(result); }
  if (method === "Runtime.exceptionThrown") problems.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
  if (method === "Runtime.consoleAPICalled" && params.type === "error") problems.push(params.args.map((a) => a.value ?? a.description).join(" "));
  if (method === "Log.entryAdded" && params.entry.level === "error" && !/favicon/.test(params.entry.url ?? "")) problems.push(`${params.entry.text} ${params.entry.url ?? ""}`);
};
const call = (method, params = {}, sessionId) => new Promise((done, fail) => { const id = ++count; waiting.set(id, { done, fail }); socket.send(JSON.stringify({ id, method, params, sessionId })); });

async function open(name, width, height, scale, phone) {
  const { targetId } = await call("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await call("Target.attachToTarget", { targetId, flatten: true });
  const tab = (method, params) => call(method, params, sessionId);
  for (const area of ["Page", "Runtime", "Log", "Performance"]) await tab(`${area}.enable`);
  await tab("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: scale, mobile: phone });
  if (phone) await tab("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  await tab("Page.navigate", { url: page });
  const value = async (expression) => (await tab("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result.value;
  for (let i = 0; i < 100 && !(await value('document.title.startsWith("Underknock") && document.querySelector("canvas")?.width > 0')); i++) await wait(100);
  await wait(700);
  let shot = 0;
  return {
    value, tab,
    shoot: async (what) => writeFileSync(join(out, `${name}-${++shot}-${what}.png`), Buffer.from((await tab("Page.captureScreenshot")).data, "base64")),
    touch: (type, ...points) => tab("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) }),
    key: async (key, code, ms) => { await tab("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode: code.length }); await wait(ms); await tab("Input.dispatchKeyEvent", { type: "keyUp", key, code }); },
    place: (selector) => value(`(() => { const b = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return [b.x, b.y, b.width, b.height]; })()`),
    // How long the page works for each picture, and how many it shows in a second.
    cost: async (ms) => {
      const read = async () => Object.fromEntries((await tab("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]));
      const before = await read();
      const frames = await value(`new Promise((done) => { let n = 0; const end = performance.now() + ${ms}; const next = () => { n++; performance.now() < end ? requestAnimationFrame(next) : done(n); }; next(); })`);
      const after = await read();
      return `${((1000 * (after.ScriptDuration - before.ScriptDuration)) / frames).toFixed(1)} ms of script for each of ${Math.round((frames * 1000) / ms)} pictures a second`;
    },
  };
}

let failed = false;
try {
  {
    const p = await open("phone", 375, 812, 3, true);
    const [x, y, w, h] = await p.place("canvas"), at = (u, v) => [x + (u / 360) * w, y + (v / 480) * h];
    await p.shoot("start");
    await p.touch("touchStart", at(180, 420));
    await wait(5000);
    await p.shoot("thumb-below");
    console.log("phone, digging:", await p.cost(2000));
    // The thumb slides to the right, then up.
    for (let i = 1; i <= 8; i++) { await p.touch("touchMove", at(180 + i * 8, 420)); await wait(16); }
    await wait(1500);
    await p.shoot("thumb-right");
    const names = await p.value('[...document.querySelectorAll("#actions *")].map((e) => e.textContent).join()');
    const [bx, by, bw, bh] = await p.value('(() => { const b = [...document.querySelectorAll("#actions *")].find((e) => e.textContent === "Knock").getBoundingClientRect(); return [b.x, b.y, b.width, b.height]; })()');
    await p.touch("touchEnd");
    await p.touch("touchStart", [bx + bw / 2, by + bh / 2]);
    await wait(250);
    await p.touch("touchEnd");
    await p.shoot("knock");
    // Back to the shaft and home with one hold: the thumb slides up and to the left.
    await p.touch("touchStart", at(250, 300));
    for (let i = 1; i <= 8; i++) { await p.touch("touchMove", at(250 - i * 10, 300 - i * 10)); await wait(16); }
    await wait(6500);
    await p.touch("touchEnd");
    await wait(900);
    await p.shoot("home");
    await p.touch("touchStart", at(90, 210)); // the card of the air
    await wait(80);
    await p.touch("touchEnd");
    await wait(150);
    await p.shoot("shop");
    await p.touch("touchStart", at(180, 448));
    await wait(80);
    await p.touch("touchEnd");
    await wait(900);
    await p.shoot("next-trip");
    console.log("phone: buttons", names);
  }
  {
    const p = await open("desk", 1280, 800, 1, false);
    await p.shoot("start");
    await p.key("ArrowDown", "ArrowDown", 6000);
    await p.key("ArrowRight", "ArrowRight", 1200);
    await p.key("z", "KeyZ", 100);
    await wait(150);
    await p.shoot("knock");
    console.log("desk:", await p.cost(1500));
    await p.key("ArrowLeft", "ArrowLeft", 900);
    await p.key("ArrowUp", "ArrowUp", 6000);
    await wait(900);
    await p.shoot("home");
  }
} catch (error) { problems.push(String(error.stack)); }
if (problems.length) { console.log("Errors on the page:\n" + problems.join("\n")); failed = true; } else console.log("No errors on the page.");
chrome.kill(); server.close(); socket.close();
await wait(500);
rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
process.exit(failed ? 1 : 0);
