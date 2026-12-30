// Plays Five More Minutes on the real page in headless Chrome, once by touch on a phone's size and once
// by mouse at 1280x800. Fails if the page reports an error, or if a tap does not do what it should.
// Then it times a crowd: a finished maze and as many noises as may come.
//
//     node experiments/snooze/page.mjs [folder for the pictures]
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url)), out = process.argv[2] ?? `${root}target/snooze-page`;
mkdirSync(out, { recursive: true });
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".png": "image/png", ".jpg": "image/jpeg", ".json": "application/json" };
// For the crowd: the last wave again and again, on the first bed with a full maze.
const CROWD = `
Hand.new_night(1)
state.nights = 2
for _, wall in ipairs({ { 9, 10 }, { 7, 1 }, { 5, 10 }, { 3, 1 } }) do
  for column = 1, 10 do
    if column ~= wall[2] then
      local tile = Field.tile(column, wall[1])
      state.now.toys[tile] = { kind = R.TOYS[(column + wall[1]) % 6 + 1], tile = tile, path = column % 2 + 1, level = 3, paid = 0, ready = 0, busy = 0, off = 0 }
    end
  end
end
Play.find_ways()
R.hp = function() return 60 end
state.now.started, state.now.wave, state.now.wait, state.now.sleep = true, 18, 1, 100000
local update_once = update
function update() state.now.wait = math.min(state.now.wait, 240) update_once() end
`;
const server = createServer((request, response) => {
  const url = new URL(request.url, "http://localhost"), path = normalize(decodeURIComponent(url.pathname));
  try {
    let file = readFileSync(join(root, path));
    // Lets this script look at the game that the page runs.
    if (path.endsWith("/play.js")) file = file.toString().replace("const art = await", "globalThis.theGame = game;\n  const art = await");
    if (path.endsWith("/snooze/main.lua") && server.crowd) file += CROWD;
    response.setHeader("Content-Type", TYPES[extname(path)] ?? "text/plain");
    response.end(file);
  } catch { response.statusCode = path === "/favicon.ico" ? 204 : 404; response.end(); }
});
await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
const profile = mkdtempSync(join(tmpdir(), "snooze-page-"));
const chrome = spawn(process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ["--headless", "--no-first-run", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
const address = await new Promise((found, fail) => {
  let text = "";
  chrome.stderr.on("data", (part) => { const match = (text += part).match(/ws:\/\/\S+/); if (match) found(match[0]); });
  setTimeout(() => fail(new Error("Chrome did not start.")), 60_000).unref();
});
const pages = await (await fetch(`http://${new URL(address).host}/json`)).json();
const socket = new WebSocket(pages.find((page) => page.type === "page").webSocketDebuggerUrl), waiting = new Map(), errors = [];
await new Promise((open) => (socket.onopen = open));
let last = 0;
const send = (method, params = {}) => new Promise((done, fail) => { waiting.set(++last, { done, fail }); socket.send(JSON.stringify({ id: last, method, params })); });
socket.onmessage = ({ data }) => {
  const { id, result, error, method, params } = JSON.parse(data);
  if (id) { const { done, fail } = waiting.get(id); if (error) fail(new Error(error.message)); else done(result); }
  else if (method === "Runtime.exceptionThrown") errors.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
  else if (method === "Runtime.consoleAPICalled" && params.type === "error") errors.push(params.args.map((arg) => arg.value ?? arg.description).join(" "));
  else if (method === "Log.entryAdded" && params.entry.level === "error") errors.push(`${params.entry.text} ${params.entry.url ?? ""}`);
};
for (const name of ["Page", "Runtime", "Log"]) await send(`${name}.enable`);
const look = async (expression) => {
  const { result, exceptionDetails } = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
  return result.value;
};
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const words = () => look("theGame.scene().entities.filter((e) => e.text).map((e) => e.text).join(' | ')");
async function until(what, test, seconds = 60) {
  for (const start = Date.now(); Date.now() - start < seconds * 1000; await sleep(100)) if (await test()) return (Date.now() - start) / 1000;
  await picture("stuck");
  throw new Error(`Waited in vain: ${what}. The screen says: ${await words()}`);
}
const picture = async (name) => writeFileSync(join(out, `${name}.jpg`), Buffer.from((await send("Page.captureScreenshot", { format: "jpeg", quality: 85 })).data, "base64"));
let touch = false;
async function tap(x, y) {
  const [cx, cy] = await look(`(() => { const b = document.getElementById("screen").getBoundingClientRect(); return [b.left + ${x} / 400 * b.width, b.top + ${y} / 660 * b.height]; })()`);
  if (touch) {
    await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: cx, y: cy }] });
    await sleep(80);
    await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } else {
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: cx, y: cy });
    await send("Input.dispatchMouseEvent", { type: "mousePressed", x: cx, y: cy, button: "left", clickCount: 1 });
    await sleep(80);
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: cx, y: cy, button: "left", clickCount: 1 });
  }
  await sleep(150);
}
const patch = (column, row) => tap((column - 0.5) * 40, 88 + (row - 0.5) * 40);
async function open(size) {
  await send("Emulation.setDeviceMetricsOverride", { ...size, deviceScaleFactor: size.mobile ? 3 : 1 });
  await send("Emulation.setTouchEmulationEnabled", { enabled: !!size.mobile });
  touch = !!size.mobile;
  await send("Page.navigate", { url: `http://127.0.0.1:${server.address().port}/crates/web/play.html?game=snooze&seed=1` });
  await until("the game", () => look("!!globalThis.theGame && document.getElementById('screen').width > 0"));
  const patchSize = await look("document.getElementById('screen').getBoundingClientRect().width / 10");
  console.log(`${size.width}x${size.height}: a patch is ${patchSize.toFixed(0)} pixels wide`);
}
try {
  for (const size of [{ width: 390, height: 844, mobile: true }, { width: 1280, height: 800, mobile: false }]) {
    const name = size.mobile ? "phone" : "desktop";
    await open(size);
    await picture(`${name}-1-open`);
    const before = await words();
    await patch(6, 8);
    if ((await words()) === before) throw new Error("The first tap changed nothing.");
    await patch(4, 8); await patch(5, 6); await patch(7, 6); await patch(3, 6);
    await tap(358, 634); await tap(358, 634); // three times as fast
    await sleep(9000);
    await picture(`${name}-2-first-wave`);
    await patch(6, 8); // choose the first jar
    await until("the panel of a toy", async () => /Swarm/.test(await words()), 5);
    await picture(`${name}-3-panel`);
    await tap(366, 578); // done
    await until("the panel to close", async () => !/Swarm/.test(await words()), 5);
    await tap(378, 21); // the menu
    await until("the menu", async () => /TEDDY'S BED/.test(await words()), 5);
    await picture(`${name}-4-menu`);
    await tap(200, 403); // the third bed
    await until("the third bed", async () => !/THE CAT'S BED/.test(await words()), 5);
    await patch(8, 8); await patch(7, 8); await patch(9, 7);
    await sleep(14000);
    await tap(73, 634); // snooze
    await sleep(400);
    await picture(`${name}-5-snooze`);
    await sleep(3000);
    await picture(`${name}-6-ghosts`);
    if (await look("!document.getElementById('error').hidden")) throw new Error(await look("document.getElementById('error').textContent"));
  }
  server.crowd = true;
  await open({ width: 390, height: 844, mobile: true });
  await sleep(12000);
  const times = await look(`(async () => {
    const tick = theGame.tick, list = [], gaps = [];
    let most = 0, before = performance.now();
    theGame.tick = (...held) => { const start = performance.now(); tick(...held); list.push(performance.now() - start); };
    for (let i = 0; i < 600; i++) {
      await new Promise(requestAnimationFrame);
      const now = performance.now(); gaps.push(now - before); before = now;
      if (i % 20 === 0) most = Math.max(most, theGame.scene().entities.length);
    }
    theGame.tick = tick;
    const at = (list, share) => list.sort((a, b) => a - b)[Math.floor((list.length - 1) * share)].toFixed(1);
    return "a crowd, " + most + " things on the screen. One tick: median " + at(list, 0.5) + " ms, 99% " + at(list, 0.99) + " ms. Between frames: median " + at(gaps, 0.5) + " ms, 99% " + at(gaps, 0.99) + " ms";
  })()`);
  console.log(times);
  await picture("crowd");
  if (await look("!document.getElementById('error').hidden")) throw new Error(await look("document.getElementById('error').textContent"));
} catch (error) { console.log(error.message); process.exitCode = 1; }
console.log(errors.length ? `Errors on the page:\n${errors.join("\n")}` : "No errors on the page.");
if (errors.length) process.exitCode = 1;
socket.close(); server.close(); server.closeAllConnections();
await new Promise((gone) => chrome.once("exit", gone).kill());
rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
