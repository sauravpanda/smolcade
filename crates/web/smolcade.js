// Loads the wasm build of the core. Works in a browser and in Node.

const BAD_FILE = 8; // WASI errno "badf"

// What Lua's C library asks of its host. There are no files, the clock stands
// still and random bytes are zero, so a game cannot see the machine it runs on.
function wasi(memory) {
  const bad = () => BAD_FILE;
  return {
    clock_time_get(_id, _precision, out) {
      new DataView(memory().buffer).setBigUint64(out, 0n, true);
      return 0;
    },
    random_get(out, length) {
      new Uint8Array(memory().buffer, out, length).fill(0);
      return 0;
    },
    proc_exit(code) {
      throw new Error(`The engine stopped with exit code ${code}.`);
    },
    fd_close: bad,
    fd_fdstat_get: bad,
    fd_fdstat_set_flags: bad,
    fd_prestat_dir_name: bad,
    fd_prestat_get: bad,
    fd_read: bad,
    fd_renumber: bad,
    fd_seek: bad,
    fd_write: bad,
    path_open: bad,
  };
}

// `wasm` holds the bytes of smolcade_web.wasm. One instance runs one game.
// `readFile` gets the name of another Lua file of the game, such as "units.lua", and
// returns its text, or null if there is none. It may return a promise.
export async function loadGame(wasm, gameJson, mainLua, seed = 1n, readFile = () => null) {
  let core;
  const imports = { wasi_snapshot_preview1: wasi(() => core.memory) };
  core = (await WebAssembly.instantiate(wasm, imports)).instance.exports;
  core._initialize();

  // Memory can move when it grows, so make a new view for every access.
  const text = () =>
    new TextDecoder().decode(new Uint8Array(core.memory.buffer, core.text_ptr(), core.text_len()));
  const check = (ok) => {
    if (!ok) throw new Error(text());
  };

  const encoder = new TextEncoder();
  // Hands two texts to the engine, and returns the length of the first.
  const write = (...texts) => {
    const [first, second] = texts.map((part) => encoder.encode(part));
    const start = core.reserve(first.length + second.length);
    const input = new Uint8Array(core.memory.buffer, start, first.length + second.length);
    input.set(first);
    input.set(second, first.length);
    return first.length;
  };
  // Only a game itself knows which files it needs. So start it, and each time it asks for
  // one that is not there yet, get that one and start it afresh.
  while (!core.load(write(gameJson, mainLua), seed)) {
    const error = new Error(text());
    core.missing_file();
    const name = text();
    const source = name ? await readFile(name) : null;
    if (source === null) throw error;
    check(core.add_file(write(name, source)));
  }

  // The still pictures in the order in which to draw them. Never changed in place.
  let landscape = [];
  let revision = 0;
  return {
    // `buttons` has one bit per button. `pointer` is [x, y] in game pixels, or null.
    tick(buttons = 0, pointer = null) {
      const [x, y] = pointer ?? [0, 0];
      check(core.tick(buttons, pointer !== null, x, y));
    },
    scene() {
      check(core.scene());
      const scene = JSON.parse(text());
      // It can be long and rarely changes, so only the changes are read.
      if (scene.landscape !== revision) {
        revision = scene.landscape;
        check(core.landscape());
        const { removed, placed } = JSON.parse(text());
        const gone = new Set(removed);
        landscape = landscape
          .filter(({ number }) => !gone.has(number))
          .concat(placed.map(([number, picture]) => ({ ...picture, number })))
          .sort((a, b) => a.layer - b.layer || a.number - b.number);
      }
      return { ...scene, landscape };
    },
    hash() {
      check(core.hash());
      return text();
    },
  };
}
