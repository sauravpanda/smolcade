// Runs inside the browser page, before Phaser. It replaces the clock, so one
// call to step() is one 60 Hz frame however fast the computer is, and replaces
// the random numbers, so a seed gives the same game every time.
(seed) => {
  const FRAME = 1000 / 60;
  const EPOCH = 1_700_000_000_000;
  const later = window.setTimeout.bind(window);
  let now = 0, nextId = 1, tick = 0;
  let frames = new Map();
  const timers = new Map();
  const log = [];
  const games = [];
  const tests = [];
  let failure = null;

  // Clock
  performance.now = () => now;
  const RealDate = Date;
  window.Date = class extends RealDate {
    constructor(...args) {
      if (args.length) super(...args);
      else super(EPOCH + now);
    }
    static now() { return EPOCH + now; }
  };
  window.requestAnimationFrame = (callback) => (frames.set(nextId, callback), nextId++);
  window.cancelAnimationFrame = (id) => frames.delete(id);
  const timer = (repeat) => (callback, delay = 0, ...args) => {
    const every = Math.max(1, Number(delay) || 0);
    timers.set(nextId, { at: now + every, every: repeat ? every : 0, run: () => callback(...args) });
    return nextId++;
  };
  window.setTimeout = timer(false);
  window.setInterval = timer(true);
  window.clearTimeout = window.clearInterval = (id) => timers.delete(id);

  // Random numbers (mulberry32)
  let random = seed >>> 0;
  Math.random = () => {
    random = (random + 0x6d2b79f5) | 0;
    let t = Math.imul(random ^ (random >>> 15), 1 | random);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  // Errors and console output
  const describe = (error) => {
    const place = /((?:main|tests)\.js:\d+)/.exec(error?.stack ?? "")?.[1];
    return (place ? `${place}: ` : "") + (error?.message ? `${error.name}: ${error.message}` : String(error));
  };
  const fail = (error) => { failure ??= describe(error); };
  window.addEventListener("error", (e) => fail(e.error ?? e.message));
  window.addEventListener("unhandledrejection", (e) => fail(e.reason));
  const show = (value) => {
    if (typeof value === "string") return value;
    if (value instanceof Error) return describe(value);
    try { return JSON.stringify(value) ?? String(value); } catch { return String(value); }
  };
  for (const level of ["log", "info", "warn", "error"]) {
    console[level] = (...args) => {
      const text = args.map((a) => show(a)).join(" ");
      if (log.length < 500 && !text.includes("Phaser v")) log.push(`[tick ${tick}] ${level === "log" ? "" : level + ": "}${text}`);
    };
  }

  // Keep the drawn picture readable after each frame.
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, options) {
    if (type.includes("webgl")) options = { ...options, preserveDrawingBuffer: true };
    const context = getContext.call(this, type, options);
    if (context && type.includes("webgl") && !painted.has(context)) paintOnlyWhatIsSeen(context);
    return context;
  };

  // Painting without a graphics card is slow, and of many ticks in a row only the last is ever
  // looked at. So the others run in full, but their triangles are not painted on the screen.
  // Pictures that a game paints for itself, and pictures that are not cleared each tick, are always painted.
  let unseen = false;
  const painted = new WeakSet();
  function paintOnlyWhatIsSeen(gl) {
    painted.add(gl);
    let target = null;
    const bind = gl.bindFramebuffer.bind(gl);
    gl.bindFramebuffer = (where, buffer) => { target = buffer; bind(where, buffer); };
    const skip = () => unseen && target === null && games[0]?.config.clearBeforeRender !== false && !games[0]?.renderer.snapshotState?.callback;
    for (const name of ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced"]) {
      const draw = gl[name]?.bind(gl);
      if (draw) gl[name] = (...args) => { if (!skip()) draw(...args); };
    }
  }

  function frame() {
    now += FRAME;
    for (const [id, t] of [...timers].sort((a, b) => a[1].at - b[1].at)) {
      if (t.at > now || !timers.has(id)) continue;
      if (t.every) t.at += t.every;
      else timers.delete(id);
      t.run();
    }
    const due = frames;
    frames = new Map();
    for (const callback of due.values()) callback(now);
  }

  // Input: the same events a keyboard and mouse would send
  const KEYS = {
    up: ["ArrowUp", "ArrowUp", 38], down: ["ArrowDown", "ArrowDown", 40],
    left: ["ArrowLeft", "ArrowLeft", 37], right: ["ArrowRight", "ArrowRight", 39],
    a: [" ", "Space", 32], b: ["x", "KeyX", 88],
  };
  let held = new Set();
  let pointer = null;

  function parse(text) {
    const next = { buttons: new Set(), pointer: null };
    for (const part of text === "none" ? [] : text.split("+")) {
      const at = /^@(-?[\d.]+),(-?[\d.]+)$/.exec(part);
      if (at) next.pointer = [Number(at[1]), Number(at[2])];
      else if (KEYS[part]) next.buttons.add(part);
      else throw new Error(`Unknown input "${part}". Buttons: up down left right a b. A touch looks like @160,90.`);
    }
    return next;
  }
  function key(type, name) {
    const [key, code, keyCode] = KEYS[name];
    (document.activeElement ?? document.body).dispatchEvent(
      new KeyboardEvent(type, { key, code, keyCode, which: keyCode, bubbles: true, cancelable: true }));
  }
  function mouse(types, [x, y], buttons) {
    const canvas = games[0]?.canvas;
    if (!canvas) return;
    const box = canvas.getBoundingClientRect();
    const clientX = box.left + (x * box.width) / games[0].scale.width;
    const clientY = box.top + (y * box.height) / games[0].scale.height;
    for (const type of types) {
      const Kind = type.startsWith("pointer") ? PointerEvent : MouseEvent;
      canvas.dispatchEvent(new Kind(type, {
        clientX, clientY, buttons, button: 0, bubbles: true, cancelable: true, view: window,
        ...(Kind === PointerEvent && { pointerId: 1, pointerType: "mouse", isPrimary: true }),
      }));
    }
  }
  function apply(text) {
    const next = parse(text);
    for (const name of held) if (!next.buttons.has(name)) key("keyup", name);
    for (const name of next.buttons) if (!held.has(name)) key("keydown", name);
    held = next.buttons;
    if (next.pointer) {
      const moved = !pointer || pointer[0] !== next.pointer[0] || pointer[1] !== next.pointer[1];
      if (moved) mouse(["pointerover", "mouseover", "pointermove", "mousemove"], next.pointer, pointer ? 1 : 0);
      if (!pointer) mouse(["pointerdown", "mousedown"], next.pointer, 1);
    } else if (pointer) {
      mouse(["pointerup", "mouseup", "click"], pointer, 0);
    }
    pointer = next.pointer;
  }

  // `state` may be the global we provide or the game's own top-level variable.
  const state = () => {
    const value = (0, eval)("typeof state === 'undefined' ? null : state");
    try {
      return JSON.parse(JSON.stringify(value ?? null));
    } catch (error) {
      throw new Error("state may only hold numbers, strings, booleans, lists and plain objects");
    }
  };
  const check = () => { if (failure) throw new Error(failure); };

  window.state = {};
  // A game may use these names for functions of its own, so nothing here relies on the globals.
  const test = (name, body) => tests.push({ name, body });
  const assert = (value, message) => { if (!value) throw new Error(message ?? "assertion failed"); };
  const step = (n, input = "none", last = true) => {
    apply(input);
    for (let i = 0; i < n; i++) {
      tick++;
      unseen = !last || i < n - 1;
      try { frame(); } catch (error) { fail(error); }
      check();
    }
  };

  Object.assign(window, { test, assert, step: (n, input) => step(n, input) });

  // A picture travels as one text, "colour count" for each run of equal pixels. A list of numbers takes 200 ms.
  const pack = ({ size, pixels }) => {
    const runs = [];
    for (let i = 0, start = 0; i < pixels.length; i++) {
      if (pixels[i + 1] !== pixels[i]) {
        runs.push(pixels[i], i + 1 - start);
        start = i + 1;
      }
    }
    return { size, runs: runs.join(" ") };
  };

  const bench = {
    log, tests, describe,
    helpers: { test, assert, step: (n, input) => step(n, input) },
    now: () => ({ tick, state: state() }),
    watch() {
      const Game = Phaser.Game;
      Phaser.Game = class extends Game {
        constructor(config = {}) {
          super({ ...config, banner: false, audio: { noAudio: true } });
          games.push(this);
        }
      };
    },
    // Loading is done in real time and is not counted as play.
    async boot() {
      const deadline = RealDate.now() + 8000;
      const running = () => games[0]?.scene?.scenes.some((s) => s.sys.settings.status === Phaser.Scenes.RUNNING);
      while (!running()) {
        check();
        if (RealDate.now() > deadline) {
          throw new Error(games.length ? "No scene started within 8 seconds." : "main.js never created a Phaser.Game.");
        }
        try { frame(); } catch (error) { fail(error); }
        await new Promise((done) => later(done, 0));
      }
      check();
    },
    play({ n = 0, input = "none", trace = false, screen = false }) {
      const states = [];
      if (trace) for (let i = 0; i < n; i++) { step(1, input, i === n - 1); states.push(state()); }
      else { if (n) step(n, input); states.push(state()); }
      return { states, screen: screen ? pack(bench.screen()) : null };
    },
    screen() {
      const { width, height } = games[0].scale;
      const { canvas, renderer } = games[0];
      if (renderer?.gl && canvas.width === width && canvas.height === height) {
        // Straight from the drawing buffer, bottom row first. Gives the same pixels as the copy below, only faster.
        const { gl } = renderer;
        const bound = gl.getParameter(gl.FRAMEBUFFER_BINDING);
        const data = new Uint8Array(4 * width * height);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, data);
        gl.bindFramebuffer(gl.FRAMEBUFFER, bound);
        const pixels = [];
        for (let y = height - 1; y >= 0; y--) {
          for (let i = 4 * width * y, end = i + 4 * width; i < end; i += 4) pixels.push((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
        }
        return { size: [width, height], pixels };
      }
      return bench.copied();
    },
    copied() {
      const { width, height } = games[0].scale;
      const copy = document.createElement("canvas");
      copy.width = width;
      copy.height = height;
      const context = copy.getContext("2d");
      context.drawImage(games[0].canvas, 0, 0, width, height);
      const { data } = context.getImageData(0, 0, width, height);
      const pixels = [];
      for (let i = 0; i < data.length; i += 4) pixels.push((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
      return { size: [width, height], pixels };
    },
    objects() {
      const lines = [];
      const visit = (list, indent) => {
        for (const o of list) {
          const text = typeof o.text === "string" ? ` "${o.text}"` : "";
          const box = o.getBounds ? o.getBounds() : null;
          lines.push(`${indent}${o.type}${o.name ? " " + o.name : ""}: at ${round(o.x)},${round(o.y)}` +
            (box ? ` covers ${round(box.x)},${round(box.y)} to ${round(box.right)},${round(box.bottom)}` : "") +
            (o.visible ? "" : " hidden") + text);
          if (o.list) visit(o.list, indent + "  ");
        }
      };
      const round = (v) => Math.round(v * 100) / 100;
      for (const scene of games[0].scene.getScenes(true)) visit(scene.children.list, "  ");
      return lines.slice(0, 80);
    },
  };
  Object.defineProperty(window, "__bench", { value: bench });
}
