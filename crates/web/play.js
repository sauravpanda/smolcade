// Starts the game named in the address, as in play.html?game=pong.

const byId = (id) => document.getElementById(id);

const showError = (error) => {
  byId("error").textContent = error.message;
  byId("error").hidden = false;
};

const get = async (path) => {
  const response = await fetch(new URL(path, import.meta.url));
  if (!response.ok) throw new Error(`Could not load ${path}: HTTP ${response.status}`);
  return response;
};

try {
  // Imported here, not at the top, so a file that fails to load is reported.
  const [{ addButtons }, { ALL_BUTTONS, GAMES }, { GAMES_FOLDER, WASM }, { loadArt, play }, { loadGame }] =
    await Promise.all([
      import("./buttons.js"),
      import("./games.js"),
      import("./paths.js"),
      import("./player.js"),
      import("./smolcade.js"),
    ]);
  const name = new URLSearchParams(location.search).get("game") ?? "pong";
  if (!/^[\w-]+$/.test(name)) throw new Error("?game= must name a folder in games/.");
  const [wasm, json, lua] = await Promise.all([
    get(WASM).then((response) => response.arrayBuffer()),
    get(`${GAMES_FOLDER}${name}/game.json`).then((response) => response.text()),
    get(`${GAMES_FOLDER}${name}/main.lua`).then((response) => response.text()),
  ]);
  const readFile = async (file) => {
    const response = await fetch(new URL(`${GAMES_FOLDER}${name}/${file}`, import.meta.url));
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`Could not load ${file}: HTTP ${response.status}`);
    return response.text();
  };
  const load = () => loadGame(wasm, json, lua, 1n, readFile);
  const game = await load();
  const art = await loadArt(
    JSON.parse(json),
    (file) => new URL(`${GAMES_FOLDER}${name}/${file}`, import.meta.url),
  );
  const title = game.scene().name;
  document.title = `${title} - Smolcade`;
  byId("screen").setAttribute("aria-label", title);
  const buttons = Object.hasOwn(GAMES, name) ? GAMES[name] : ALL_BUTTONS;
  // Not in the iPhone app: its pages have an address that opens nowhere else.
  const guide = buttons.takeOver && location.protocol.startsWith("http")
    ? await (await import("./takeover.js")).setUp({ game, load, wasm, title, rules: buttons.takeOver })
    : null;
  const press = play(game, art, byId("stage"), byId("screen"), showError, guide);
  const mark = addButtons({ pad: byId("pad"), actions: byId("actions") }, buttons, press);
  guide?.start(mark);
} catch (error) {
  showError(error);
}
