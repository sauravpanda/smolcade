// Loads a game with a progress bar, and starts it. The page says what to load.

const byId = (id) => document.getElementById(id);
const setup = JSON.parse(byId("setup").textContent);

function fail(error) {
  console.error(error);
  byId("loading").hidden = false;
  byId("progress").hidden = true;
  byId("go").hidden = true;
  byId("status").setAttribute("role", "alert");
  byId("status").textContent = error.old
    ? "This browser is too old for the game. Update your browser, or your phone's system: iPhones need iOS 18.4 or newer. Current versions of Chrome, Firefox and Safari work."
    : `The game stopped: ${error.message} Reload the page to try again.`;
}

// The smallest module with one of the exception instructions (exnref) that the engine needs.
// Asked before loading, so that nobody waits for a game that cannot start.
const canRun = () =>
  typeof WebAssembly === "object" &&
  WebAssembly.validate(
    new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 4, 1, 96, 0, 0, 3, 2, 1, 0, 10, 8, 1, 6, 0, 31, 64, 0, 11, 11]),
  );

// Safari on iPhones zooms with two fingers whatever the styles say.
document.addEventListener("gesturestart", (event) => event.preventDefault());

const total = setup.wasmBytes + setup.files.reduce((sum, [, bytes]) => sum + bytes, 0);
let loaded = 0;

async function get(address, bytes) {
  const response = await fetch(address);
  if (!response.ok) throw new Error(`${address.split("/").pop()} did not load (HTTP ${response.status}).`);
  const parts = [];
  let got = 0;
  for (const reader = response.body.getReader(); ; ) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    got += value.length;
    loaded += value.length;
    byId("progress").value = loaded / total;
    if (total > 2e6) byId("status").textContent = `Loading ${(loaded / 1e6).toFixed(1)} of ${(total / 1e6).toFixed(1)} MB`;
  }
  if (got !== bytes) throw new Error(`${address.split("/").pop()} is not complete.`);
  return new Blob(parts, { type: response.headers.get("Content-Type") ?? "" });
}

function offerFullScreen() {
  const button = byId("full");
  if (!document.fullscreenEnabled) return;
  button.hidden = false;
  button.addEventListener("click", () => {
    // Without the focus, so that Space is a button of the game again.
    button.blur();
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch(() => {});
  });
  document.addEventListener("fullscreenchange", () => {
    button.textContent = document.fullscreenElement ? "Leave full screen" : "Full screen";
  });
}

try {
  if (!canRun()) throw Object.assign(new Error("No exnref in this browser."), { old: true });
  const load = (file) => import(`${setup.engine}${file}`);
  const [{ addButtons }, { loadArt, play }, { loadGame, pickSeed }, wasm, ...files] = await Promise.all([
    load("buttons.js"),
    load("player.js"),
    load("smolcade.js"),
    get(`${setup.engine}smolcade_web.wasm`, setup.wasmBytes).then((blob) => blob.arrayBuffer()),
    ...setup.files.map(async ([name, bytes]) => [name, await get(setup.at + name, bytes)]),
  ]);
  const blobs = new Map(files);
  const read = (name) => blobs.get(name)?.text() ?? null;
  const json = await read("game.json");
  byId("status").textContent = "Preparing the game";
  const addresses = new Map();
  const lua = await read("main.lua");
  // A new one at each load. ?seed=5 in the address fixes it.
  const seed = pickSeed(location.search);
  byId("screen").dataset.seed = seed;
  const loadOnce = () => loadGame(wasm, json, lua, BigInt(seed), read);
  const [game, art] = await Promise.all([
    loadOnce(),
    loadArt(JSON.parse(json), (file) => {
      if (!addresses.has(file)) addresses.set(file, URL.createObjectURL(blobs.get(file)));
      return addresses.get(file);
    }),
  ]);
  const guide = setup.takeOver
    ? await (await load("takeover.js")).setUp({ game, load: loadOnce, wasm, title: game.scene().name, rules: setup.takeOver })
    : null;

  const start = () => {
    byId("loading").hidden = true;
    const press = play(game, art, byId("stage"), byId("screen"), fail, guide);
    const mark = addButtons({ pad: byId("pad"), actions: byId("actions") }, setup.buttons, press);
    offerFullScreen();
    guide?.start(mark);
  };
  // A link from somebody has its own panel, which waits too.
  if (setup.wait && !guide?.hasLink) {
    byId("progress").hidden = true;
    byId("status").textContent = "Ready. The game begins when you start it.";
    byId("go").hidden = false;
    byId("go").addEventListener("click", start, { once: true });
    byId("go").focus({ preventScroll: true });
  } else start();
} catch (error) {
  fail(error);
}
