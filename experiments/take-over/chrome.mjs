// Drives a headless Chromium through its own protocol, so nothing has to be installed.
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";

const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".mjs": "text/javascript", ".wasm": "application/wasm", ".json": "application/json" };

export async function serve(folder) {
  const server = createServer(async (request, response) => {
    try {
      const path = normalize(decodeURIComponent(request.url.split(/[?#]/)[0]));
      response.setHeader("Content-Type", TYPES[extname(path)] ?? "application/octet-stream");
      response.end(await readFile(join(folder, path)));
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  return { address: `http://127.0.0.1:${server.address().port}`, close: () => (server.close(), server.closeAllConnections()) };
}

export async function startChrome() {
  const profile = await mkdtemp(join(tmpdir(), "smolcade-"));
  const child = spawn(CHROME, ["--headless", "--no-first-run", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  const address = await new Promise((done, failed) => {
    let said = "";
    child.stderr.on("data", (part) => {
      said += part;
      const found = said.match(/ws:\/\/\S+/);
      if (found) done(found[0]);
    });
    child.on("exit", () => failed(new Error(`Chrome stopped: ${said}`)));
  });
  // Chrome's helpers hold this open for a while after the end, and Node would wait for them.
  child.stderr.destroy();
  const socket = new WebSocket(address);
  await new Promise((done, failed) => Object.assign(socket, { onopen: done, onerror: failed }));
  let count = 0;
  const waiting = new Map();
  const listeners = [];
  socket.onmessage = ({ data }) => {
    const { id, result, error, method, params, sessionId } = JSON.parse(data);
    if (!id) return listeners.forEach((listen) => listen(sessionId, method, params));
    const { done, failed } = waiting.get(id);
    waiting.delete(id);
    if (error) failed(new Error(error.message));
    else done(result);
  };
  const send = (method, params = {}, sessionId) =>
    new Promise((done, failed) => {
      waiting.set(++count, { done, failed });
      socket.send(JSON.stringify({ id: count, method, params, sessionId }));
    });

  // A tab with a window size of its own. `errors` collects everything that goes wrong in it.
  async function open(url, { width, height, scale = 1, touch = false }) {
    const { browserContextId } = await send("Target.createBrowserContext");
    const { targetId } = await send("Target.createTarget", { url: "about:blank", browserContextId });
    const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
    const call = (method, params) => send(method, params, sessionId);
    const errors = [];
    listeners.push((from, method, params) => {
      if (from !== sessionId) return;
      if (method === "Runtime.exceptionThrown") errors.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
      if (method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(params.type)) errors.push(params.args.map((a) => a.value ?? a.description).join(" "));
      if (method === "Log.entryAdded" && params.entry.level === "error") errors.push(params.entry.text);
    });
    await Promise.all(["Runtime", "Page", "Log"].map((part) => call(`${part}.enable`)));
    await call("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: scale, mobile: touch });
    await call("Emulation.setFocusEmulationEnabled", { enabled: true });
    if (touch) await call("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
    await send("Browser.grantPermissions", { permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"], browserContextId });

    const run = async (expression) => {
      const { result, exceptionDetails } = await call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
      return result.value;
    };
    const until = async (expression, seconds = 30) => {
      const end = Date.now() + seconds * 1000;
      while (!(await run(expression).catch(() => false))) {
        if (Date.now() > end) throw new Error(`Never true: ${expression}\nOn the page: ${await run("document.body.innerText")}\n${errors.join("\n")}`);
        await sleep(50);
      }
    };
    const middle = (find) => run(`(() => { const e = ${find}; const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; })()`);
    const mouse = (type, x, y) => call("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
    const fingers = (type, points) => call("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
    const page = {
      errors, run, until, middle, mouse, fingers, call,
      key: (type, code, key = code) => call("Input.dispatchKeyEvent", { type: type === "down" ? "rawKeyDown" : "keyUp", code, key, windowsVirtualKeyCode: { Space: 32, Escape: 27, Enter: 13 }[code] ?? 0 }),
      // Presses the button with this text, in the open panel if there is one, by finger or by mouse.
      async press(words) {
        const find = `[...(document.querySelector("dialog[open]") ?? document).querySelectorAll("button")].find((b) => b.checkVisibility({ visibilityProperty: true }) && b.textContent.startsWith(${JSON.stringify(words)}))`;
        await until(`Boolean(${find}) && !document.querySelector(".settling")`);
        await run(`${find}.scrollIntoView({ block: "nearest" })`);
        const at = await middle(find);
        if (touch) {
          await fingers("touchStart", [at]);
          await fingers("touchEnd", []);
        } else {
          await mouse("mousePressed", ...at);
          await mouse("mouseReleased", ...at);
        }
      },
      picture: async (type = "png") => Buffer.from((await call("Page.captureScreenshot", { format: type, ...(type === "jpeg" && { quality: 85 }) })).data, "base64"),
      go: (to) => call("Page.navigate", { url: to }),
      close: () => send("Target.closeTarget", { targetId }),
    };
    if (url) await page.go(url);
    return page;
  }

  return {
    open,
    async close() {
      const gone = new Promise((done) => child.once("exit", done));
      send("Browser.close").catch(() => {});
      const late = setTimeout(() => child.kill("SIGKILL"), 5000);
      await gone;
      clearTimeout(late);
      socket.close();
      await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    },
  };
}

export const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
